import { Prisma, type WhatsappChat, type WhatsappMessage } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import { connectionFor, connectionKey, waError } from './whatsapp.config'
import { classifyMessage, requestNeedsReply } from './whatsapp.rules'
import type { PendingItem, PendingRole } from '../pending/pending.types'

export const messageSchema = z.object({
  id: z.string().min(1).max(100), sessionId: z.string().max(100).optional(),
  keyId: z.string().min(1).max(200), chatJid: z.string().min(1).max(150),
  timestamp: z.string().datetime(), updatedAt: z.string().datetime().optional(),
  fromMe: z.boolean(), type: z.string().max(30), text: z.string().transform(value => value.slice(0, 12000)).nullable().optional(),
  mediaName: z.string().max(1000).nullable().optional(), hasMedia: z.boolean(),
  status: z.string().max(30),
})
export type RemoteMessage = z.infer<typeof messageSchema>
type Db = Prisma.TransactionClient
type Evidence = WhatsappMessage & { chat: WhatsappChat & { work: { id: string; name: string; workNumber: number; organizationId: string; status: string } } }
export async function integrationFor(org: string, enabled = true) {
  const connection = connectionFor(org)
  const integration = await prisma.whatsappIntegration.findUnique({ where: { organizationId: org }, include: { organization: true } })
  if (!connection || !integration || (enabled && !integration.enabled) || integration.connectionKey !== connectionKey(connection) ||
    !integration.organization.isActive || !['active', 'trialing'].includes(integration.organization.subscriptionStatus ?? '')) return null
  return { integration, connection }
}
export async function integrationStatus(org: string) {
  const connection = connectionFor(org)
  const integration = await prisma.whatsappIntegration.findUnique({ where: { organizationId: org } })
  return {
    configured: Boolean(connection), enabled: Boolean(connection && integration?.enabled && integration.connectionKey === connectionKey(connection)),
    connectionChanged: Boolean(connection && integration && integration.connectionKey !== connectionKey(connection)),
    lastSyncedAt: integration?.lastSyncedAt ?? null, lastError: integration?.lastError ?? null,
    webhookPath: '/integrations/whatsapp/webhook/' + encodeURIComponent(org),
  }
}
export async function setIntegration(org: string, userId: string, enabled: boolean) {
  const connection = connectionFor(org)
  if (!connection) throw waError(409, 'WHATSAPP_NOT_CONFIGURED', 'Solicite ao operador a configuração da conexão desta empresa.')
  const current = await prisma.whatsappIntegration.findUnique({ where: { organizationId: org } })
  if (current && current.connectionKey !== connectionKey(connection)) throw waError(409, 'WHATSAPP_CONNECTION_CHANGED', 'A linha mudou. O operador precisa revisar os vínculos antes de reativar.')
  await prisma.$transaction(async db => {
    const integration = await db.whatsappIntegration.upsert({ where: { organizationId: org }, create: { organizationId: org, connectionKey: connectionKey(connection), enabled }, update: { enabled } })
    await recordAuditEvent(db, { organizationId: org, actorUserId: userId, action: enabled ? 'WHATSAPP_ENABLED' : 'WHATSAPP_DISABLED', entityType: 'WhatsappIntegration', entityId: integration.id })
  })
  return integrationStatus(org)
}
export async function ingestMessage(db: Db, integrationId: string, message: RemoteMessage) {
  const integration = await db.whatsappIntegration.findUnique({ where: { id: integrationId } })
  if (!integration?.enabled) return
  const chat = await db.whatsappChat.findUnique({ where: { integrationId_chatJid: { integrationId, chatJid: message.chatJid } }, include: { work: true } })
  if (!chat?.active || chat.work.organizationId !== integration.organizationId || chat.work.status === 'CANCELLED' || new Date(message.timestamp) < chat.startedAt) return
  // Serialize webhook and recovery imports per chat, including out-of-order sends.
  await db.$queryRaw`SELECT id FROM "WhatsappChat" WHERE id = ${chat.id} FOR UPDATE`
  const previous = await db.whatsappMessage.findUnique({ where: { integrationId_keyId: { integrationId, keyId: message.keyId } } })
  if (previous?.remoteUpdatedAt && (!message.updatedAt || new Date(message.updatedAt) < previous.remoteUpdatedAt)) return
  const deleted = message.status === 'DELETED'
  const classified = classifyMessage(message)
  const kind = classified !== 'REQUEST' && !chat.financialDocuments ? null : classified
  const data = {
    chatId: chat.id, remoteId: message.id, sentAt: new Date(message.timestamp), fromMe: message.fromMe,
    text: deleted || !kind ? null : message.text?.slice(0, 12000) ?? null, mediaName: deleted || !kind ? null : message.mediaName ?? null,
    hasMedia: !deleted && !!kind && message.hasMedia, type: message.type, remoteStatus: message.status,
    remoteUpdatedAt: message.updatedAt ? new Date(message.updatedAt) : null,
    kind,
  }
  if (previous) {
    // A transport retry never resets the human's decision.
    await db.whatsappMessage.update({ where: { id: previous.id }, data })
  } else if (data.kind || message.fromMe) {
    await db.whatsappMessage.create({ data: { ...data, integrationId, keyId: message.keyId } })
  }
  if (message.fromMe || previous?.fromMe) {
    const latest = await db.whatsappMessage.aggregate({
      where: { chatId: chat.id, fromMe: true, remoteStatus: { in: ['SENT', 'DELIVERED', 'READ'] }, sentAt: { gte: chat.startedAt } },
      _max: { sentAt: true },
    })
    await db.whatsappChat.update({ where: { id: chat.id }, data: { lastOutboundAt: latest._max.sentAt } })
  }
}
export function canReadKind(role: PendingRole, kind: string | null) {
  return role === 'ADMIN' || (kind === 'REQUEST' ? role === 'SALES' : role === 'FINANCE')
}
export function evidencePending(message: Evidence, now = new Date()): PendingItem | null {
  const chat = message.chat
  if (!message.kind || message.reviewStatus !== 'OPEN' || (message.snoozedUntil && message.snoozedUntil > now) ||
    !chat.active || chat.work.status === 'CANCELLED' || message.sentAt < chat.startedAt) return null
  if (message.kind === 'REQUEST' && (!requestNeedsReply(message.sentAt, chat.lastOutboundAt, chat.followUpHours, now) || chat.chatJid.endsWith('@g.us'))) return null
  if (message.kind !== 'REQUEST' && !chat.financialDocuments) return null
  const type = message.kind === 'REQUEST' ? 'WHATSAPP_REPLY' : 'WHATSAPP_DOCUMENT'
  return {
    id: type + ':' + message.id, type, priority: 'ATTENTION',
    title: message.kind === 'REQUEST' ? 'Solicitação sem resposta posterior' : message.kind === 'BILL' ? 'Possível boleto para conferir' : 'Possível comprovante para conferir',
    description: chat.name + ' · ' + (message.fromMe ? 'Enviado' : 'Recebido') + ' em ' + message.sentAt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) +
      (message.kind === 'REQUEST' ? '. Regra por expressão; confira o contexto.' : '. Documento ainda não conferido; nenhum pagamento foi confirmado.'),
    work: { id: chat.work.id, name: chat.work.name, code: 'OBR-' + String(chat.work.workNumber).padStart(6, '0') },
    client: null, dueDate: null, referenceDate: message.sentAt.toISOString().slice(0, 10), daysOverdue: null, amountCents: null,
    target: { kind: 'WHATSAPP_SIGNAL', messageId: message.id },
  }
}
const evidenceInclude = { chat: { include: { work: true } } } as const
export async function whatsappPending(db: Db, org: string, role: PendingRole, now = new Date()) {
  const connection = connectionFor(org)
  if (!connection) return []
  const rows = await db.whatsappMessage.findMany({
    where: { integration: { organizationId: org, enabled: true, connectionKey: connectionKey(connection), organization: { isActive: true, subscriptionStatus: { in: ['active', 'trialing'] } } }, reviewStatus: 'OPEN',
      kind: role === 'SALES' ? 'REQUEST' : role === 'FINANCE' ? { in: ['BILL', 'PROOF'] } : { not: null }, chat: { active: true, work: { organizationId: org, status: { not: 'CANCELLED' } } },
      OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }] }, include: evidenceInclude,
  })
  return rows.map(row => evidencePending(row, now)).filter((item): item is PendingItem => item !== null)
}
export async function getEvidence(org: string, id: string, role: PendingRole) {
  const configured = await integrationFor(org)
  if (!configured) return null
  const message = await prisma.whatsappMessage.findFirst({
    where: { id, integrationId: configured.integration.id, chat: { active: true, work: { organizationId: org, status: { not: 'CANCELLED' } } } }, include: evidenceInclude,
  })
  if (!message || !message.kind || (message.kind !== 'REQUEST' && !message.chat.financialDocuments)) return null
  if (!canReadKind(role, message.kind)) throw waError(403, 'FORBIDDEN', 'Seu papel não permite consultar esta evidência.')
  return message
}
export async function reviewEvidence(org: string, userId: string, role: PendingRole, id: string, input: { action: 'REVIEW' | 'DISMISS' | 'SNOOZE' | 'LINK'; until?: string; costId?: string }) {
  return prisma.$transaction(async db => {
    const message = await db.whatsappMessage.findFirst({ where: { id, integration: { organizationId: org, enabled: true }, chat: { active: true, work: { organizationId: org, status: { not: 'CANCELLED' } } } }, include: evidenceInclude })
    if (!message || !message.kind) throw waError(404, 'NOT_FOUND', 'Evidência indisponível.')
    if (!canReadKind(role, message.kind)) throw waError(403, 'FORBIDDEN', 'Seu papel não permite conferir esta evidência.')
    if (input.action === 'LINK') {
      if (message.kind === 'REQUEST') throw waError(400, 'INVALID_ACTION', 'Vincule somente documentos financeiros.')
      const cost = await db.workCost.findFirst({ where: { id: input.costId ?? '', workId: message.chat.workId, work: { organizationId: org }, status: { not: 'CANCELLED' } } })
      if (!cost) throw waError(404, 'NOT_FOUND', 'Custo não encontrado nesta obra.')
    }
    await db.whatsappMessage.update({ where: { id }, data: {
      reviewStatus: input.action === 'SNOOZE' ? 'OPEN' : input.action === 'DISMISS' ? 'DISMISSED' : 'REVIEWED',
      snoozedUntil: input.action === 'SNOOZE' ? new Date(input.until!) : null,
      ...(input.action === 'LINK' && { linkedCostId: input.costId }),
      reviewedById: userId, reviewedAt: new Date(),
    } })
    await recordAuditEvent(db, { organizationId: org, actorUserId: userId, action: 'WHATSAPP_' + input.action, entityType: 'WhatsappMessage', entityId: id, metadata: { ...(input.costId && { costId: input.costId }), ...(input.until && { until: input.until }) } })
  })
}
