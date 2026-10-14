import { Router, type Request, type RequestHandler } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import { authorize } from '../../middlewares/authorize'
import type { AuthenticatedRequest } from '../auth/auth.types'
import type { PendingRole } from '../pending/pending.types'
import { waError } from './whatsapp.config'
import { verifyWebhookSignature } from './whatsapp.rules'
import { getEvidence, ingestMessage, integrationFor, integrationStatus, messageSchema, reviewEvidence, setIntegration } from './whatsapp.service'
import { dashJson, dashResponse, limitedBody } from './whatsapp.remote'
import { syncOrganization } from './whatsapp.sync'
import { hasWhatsappAccess } from './whatsapp.access'
import { pairingRequest, remoteConnection } from './whatsapp.connection'

const run = (handler: RequestHandler): RequestHandler => (req, res, next) => { Promise.resolve(handler(req, res, next)).catch(next) }
const user = (req: Request) => (req as unknown as AuthenticatedRequest).user
const org = (req: Request) => user(req).organizationId!
const id = (req: Request) => String(req.params.id)
export const whatsappWebhookLimiter = rateLimit({ windowMs: 60000, limit: 600, standardHeaders: true, legacyHeaders: false })
const envelope = z.object({ event: z.string().max(50), sessionId: z.string().max(100), data: z.unknown() })
export const receiveWhatsappWebhook = run(async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw waError(400, 'INVALID_BODY', 'Corpo bruto obrigatório.')
  const configured = await integrationFor(String(req.params.organizationId))
  if (!configured || !verifyWebhookSignature(req.body, req.get('x-wa-signature'), configured.connection.webhookSecret)) throw waError(401, 'INVALID_SIGNATURE', 'Webhook não autorizado.')
  let parsed
  try { parsed = envelope.safeParse(JSON.parse(req.body.toString('utf8'))) } catch { throw waError(400, 'INVALID_BODY', 'Evento inválido.') }
  if (!parsed.success) throw waError(400, 'INVALID_BODY', 'Evento inválido.')
  if (parsed.data.sessionId !== configured.connection.sessionId) throw waError(403, 'WRONG_SESSION', 'Sessão não autorizada.')
  if (['message.received', 'message.sent', 'message.updated'].includes(parsed.data.event)) {
    const message = messageSchema.safeParse(parsed.data.data)
    if (!message.success) throw waError(400, 'INVALID_MESSAGE', 'Mensagem inválida.')
    if (message.data.sessionId && message.data.sessionId !== configured.connection.sessionId) throw waError(403, 'WRONG_SESSION', 'Sessão não autorizada.')
    await prisma.$transaction(db => ingestMessage(db, configured.integration.id, message.data))
  }
  res.sendStatus(202)
})

export const whatsappRouter = Router()
whatsappRouter.use(authorize('ADMIN', 'SALES', 'FINANCE'))
whatsappRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  if (!org(req)) { res.status(403).json({ code: 'NO_ORGANIZATION' }); return }
  next()
})
whatsappRouter.get('/access', run(async (req, res) => { res.json({ allowed: await hasWhatsappAccess(user(req).userId) }) }))
whatsappRouter.use(run(async (req, _res, next) => {
  if (!await hasWhatsappAccess(user(req).userId)) throw waError(403, 'FORBIDDEN', 'Recurso indisponível para esta conta.')
  next()
}))
whatsappRouter.get('/', run(async (req, res) => { res.json(await integrationStatus(org(req))) }))
whatsappRouter.get('/connection', authorize('ADMIN'), run(async (req, res) => {
  if ((await integrationStatus(org(req))).connectionChanged) throw waError(409, 'WHATSAPP_CONNECTION_CHANGED', 'A linha mudou. Revise os vínculos antes de conectar.')
  res.json(await remoteConnection(org(req)))
}))
whatsappRouter.post('/connection', authorize('ADMIN'), run(async (req, res) => {
  const body = pairingRequest.safeParse(req.body)
  if (!body.success) throw waError(400, 'VALIDATION_ERROR', 'Informe o número com DDI e DDD, ou escolha o QR Code.')
  if ((await integrationStatus(org(req))).connectionChanged) throw waError(409, 'WHATSAPP_CONNECTION_CHANGED', 'A linha mudou. Revise os vínculos antes de conectar.')
  const state = await remoteConnection(org(req), { method: 'POST', body: body.data })
  await recordAuditEvent(prisma, { organizationId: org(req), actorUserId: user(req).userId, action: 'WHATSAPP_PAIRING_STARTED', entityType: 'Organization', entityId: org(req), metadata: { mode: body.data.mode } })
  res.json(state)
}))
whatsappRouter.delete('/connection', authorize('ADMIN'), run(async (req, res) => {
  const status = await integrationStatus(org(req))
  if (status.connectionChanged) throw waError(409, 'WHATSAPP_CONNECTION_CHANGED', 'A linha mudou. Revise os vínculos antes de desconectar.')
  const state = await remoteConnection(org(req), { method: 'DELETE' })
  if (status.enabled) await setIntegration(org(req), user(req).userId, false)
  await recordAuditEvent(prisma, { organizationId: org(req), actorUserId: user(req).userId, action: 'WHATSAPP_DISCONNECTED', entityType: 'Organization', entityId: org(req) })
  res.json(state)
}))
whatsappRouter.put('/', authorize('ADMIN'), run(async (req, res) => {
  const body = z.object({ enabled: z.boolean() }).strict().safeParse(req.body)
  if (!body.success) throw waError(400, 'VALIDATION_ERROR', 'Informe se deseja habilitar a integração.')
  res.json(await setIntegration(org(req), user(req).userId, body.data.enabled))
}))
whatsappRouter.get('/chats', authorize('ADMIN'), run(async (req, res) => {
  const configured = await integrationFor(org(req))
  if (!configured) throw waError(409, 'WHATSAPP_DISABLED', 'Habilite a integração primeiro.')
  const query = z.object({ q: z.string().max(100).optional() }).strict().safeParse(req.query)
  if (!query.success) throw waError(400, 'VALIDATION_ERROR', 'Busca inválida.')
  const params = new URLSearchParams({ limit: '200', ...(query.data.q && { q: query.data.q }) })
  const response = await dashJson(configured.connection, 'sessions/' + encodeURIComponent(configured.connection.sessionId) + '/chats?' + params)
  const data = z.object({ data: z.array(z.object({ jid: z.string().max(150), name: z.string().nullable(), isGroup: z.boolean() })).max(200) }).safeParse(response)
  if (!data.success) throw waError(502, 'WHATSAPP_SOURCE_RESPONSE', 'A lista de conversas não pôde ser consultada.')
  res.json({ data: data.data.data, limited: data.data.data.length === 200 })
}))
whatsappRouter.get('/bindings', authorize('ADMIN'), run(async (req, res) => {
  const integration = await prisma.whatsappIntegration.findUnique({ where: { organizationId: org(req) } })
  const chats = integration ? await prisma.whatsappChat.findMany({ where: { integrationId: integration.id, active: true, work: { organizationId: org(req) } }, include: { work: { select: { id: true, name: true } } }, orderBy: { startedAt: 'desc' } }) : []
  res.json(chats.map(({ id, chatJid, name, work, followUpHours, financialDocuments, syncedAt }) => ({ id, chatJid, name, work, followUpHours, financialDocuments, syncedAt })))
}))
const bindingSchema = z.object({
  chatJid: z.string().regex(/^\d+(?:-\d+)?@(s\.whatsapp\.net|g\.us)$/).max(150),
  name: z.string().trim().min(1).max(100), workId: z.string().min(1).max(100),
  followUpHours: z.number().int().min(1).max(168).default(24), financialDocuments: z.boolean().default(true),
}).strict()
whatsappRouter.post('/bindings', authorize('ADMIN'), run(async (req, res) => {
  const body = bindingSchema.safeParse(req.body)
  if (!body.success) throw waError(400, 'VALIDATION_ERROR', 'Confira a conversa, obra e prazo de 1 a 168 horas.')
  const configured = await integrationFor(org(req))
  if (!configured) throw waError(409, 'WHATSAPP_DISABLED', 'Habilite a integração primeiro.')
  const chat = await prisma.$transaction(async db => {
    const work = await db.work.findFirst({ where: { id: body.data.workId, organizationId: org(req), status: { not: 'CANCELLED' } } })
    if (!work) throw waError(404, 'NOT_FOUND', 'Obra não encontrada.')
    const existing = await db.whatsappChat.findUnique({ where: { integrationId_chatJid: { integrationId: configured.integration.id, chatJid: body.data.chatJid } } })
    if (existing && existing.workId !== work.id) throw waError(409, 'CHAT_ALREADY_BOUND', 'Esta conversa já pertence a outra obra. Use uma conversa específica por obra.')
    const chat = await db.whatsappChat.upsert({
      where: { integrationId_chatJid: { integrationId: configured.integration.id, chatJid: body.data.chatJid } },
      create: { ...body.data, integrationId: configured.integration.id },
      update: { name: body.data.name, followUpHours: body.data.followUpHours, financialDocuments: body.data.financialDocuments, active: true, ...(!existing?.active && { startedAt: new Date(), syncedAt: null, lastOutboundAt: null }) },
    })
    await recordAuditEvent(db, { organizationId: org(req), actorUserId: user(req).userId, action: 'WHATSAPP_CHAT_BOUND', entityType: 'WhatsappChat', entityId: chat.id, metadata: { workId: work.id } })
    return chat
  })
  res.status(201).json({ id: chat.id })
}))
whatsappRouter.delete('/bindings/:id', authorize('ADMIN'), run(async (req, res) => {
  await prisma.$transaction(async db => {
    const updated = await db.whatsappChat.updateMany({ where: { id: id(req), integration: { organizationId: org(req) } }, data: { active: false } })
    if (!updated.count) throw waError(404, 'NOT_FOUND', 'Vínculo não encontrado.')
    await recordAuditEvent(db, { organizationId: org(req), actorUserId: user(req).userId, action: 'WHATSAPP_CHAT_UNBOUND', entityType: 'WhatsappChat', entityId: id(req) })
  })
  res.sendStatus(204)
}))
whatsappRouter.post('/sync', authorize('ADMIN'), run(async (req, res) => { res.json(await syncOrganization(org(req))) }))
whatsappRouter.get('/messages/:id', run(async (req, res) => {
  const message = await getEvidence(org(req), id(req), user(req).role as PendingRole)
  if (!message) throw waError(404, 'NOT_FOUND', 'Evidência indisponível.')
  res.json({ id: message.id, kind: message.kind, text: message.text, mediaName: message.mediaName, hasMedia: message.hasMedia, sentAt: message.sentAt, fromMe: message.fromMe,
    reviewStatus: message.reviewStatus, snoozedUntil: message.snoozedUntil, linkedCostId: message.linkedCostId, chatName: message.chat.name,
    work: { id: message.chat.work.id, name: message.chat.work.name } })
}))
whatsappRouter.get('/messages/:id/costs', run(async (req, res) => {
  const message = await getEvidence(org(req), id(req), user(req).role as PendingRole)
  if (!message) throw waError(404, 'NOT_FOUND', 'Evidência indisponível.')
  if (message.kind === 'REQUEST') throw waError(403, 'FORBIDDEN', 'Seu papel não permite consultar estes custos.')
  res.json(await prisma.workCost.findMany({
    where: { workId: message.chat.workId, work: { organizationId: org(req) }, status: { not: 'CANCELLED' } },
    select: { id: true, description: true, amount: true }, orderBy: { createdAt: 'desc' },
  }))
}))
whatsappRouter.patch('/messages/:id', run(async (req, res) => {
  const body = z.discriminatedUnion('action', [
    z.object({ action: z.literal('REVIEW') }).strict(), z.object({ action: z.literal('DISMISS') }).strict(),
    z.object({ action: z.literal('LINK'), costId: z.string().min(1).max(100) }).strict(),
    z.object({ action: z.literal('SNOOZE'), until: z.string().datetime().refine(value => new Date(value).getTime() > Date.now() && new Date(value).getTime() <= Date.now() + 30 * 86400000) }).strict(),
  ]).safeParse(req.body)
  if (!body.success) throw waError(400, 'VALIDATION_ERROR', 'Escolha uma ação válida; adiamentos devem estar nos próximos 30 dias.')
  // Fail closed if the operator removed/replaced the provisioned connection.
  if (!await getEvidence(org(req), id(req), user(req).role as PendingRole)) throw waError(404, 'NOT_FOUND', 'Evidência indisponível.')
  await reviewEvidence(org(req), user(req).userId, user(req).role as PendingRole, id(req), body.data)
  res.json({ ok: true })
}))
whatsappRouter.get('/messages/:id/media', run(async (req, res) => {
  const message = await getEvidence(org(req), id(req), user(req).role as PendingRole)
  const configured = await integrationFor(org(req))
  if (!message?.hasMedia || !configured) throw waError(404, 'NOT_FOUND', 'Documento indisponível.')
  const response = await dashResponse(configured.connection, 'media/' + encodeURIComponent(message.remoteId))
  const body = await limitedBody(response, 25 * 1024 * 1024)
  const filename = (message.mediaName ?? 'documento').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 150)
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="' + filename + '"', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" })
  res.send(body)
}))
