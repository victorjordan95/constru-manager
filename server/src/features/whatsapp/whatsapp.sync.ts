import { z } from 'zod'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { parseConnections } from './whatsapp.rules'
import { connectionFor, waError } from './whatsapp.config'
import { dashJson } from './whatsapp.remote'
import { ingestMessage, integrationFor, messageSchema } from './whatsapp.service'

const pageSchema = z.object({ data: z.array(messageSchema).max(200), nextCursor: z.string().max(1000).nullable(), until: z.string().datetime() })
export async function syncOrganization(org: string) {
  const configured = await integrationFor(org)
  if (!configured) throw waError(409, 'WHATSAPP_DISABLED', 'Habilite uma conexão configurada antes de sincronizar.')
  const id = configured.integration.id
  let lease = new Date(Date.now() + 120000)
  const claimed = await prisma.whatsappIntegration.updateMany({ where: { id, enabled: true, OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }] }, data: { leaseUntil: lease } })
  if (!claimed.count) return { busy: true, imported: 0 }
  let imported = 0
  try {
    const chats = await prisma.whatsappChat.findMany({ where: { integrationId: id, active: true, work: { organizationId: org, status: { not: 'CANCELLED' } } } })
    for (const chat of chats) {
      // Use source update time, not message send time: history can arrive late.
      const since = new Date(Math.max(chat.startedAt.getTime(), (chat.syncedAt?.getTime() ?? chat.startedAt.getTime()) - 300000))
      const until = new Date().toISOString()
      let cursor: string | null = null
      const seen = new Set<string>()
      do {
        const params = new URLSearchParams({ chatJid: chat.chatJid, since: since.toISOString(), until, limit: '20' })
        if (cursor) params.set('after', cursor)
        const remote = await dashJson(configured.connection, 'sessions/' + encodeURIComponent(configured.connection.sessionId) + '/sync?' + params)
        const parsed = pageSchema.safeParse(remote)
        if (!parsed.success || parsed.data.until !== until) throw waError(502, 'WHATSAPP_SYNC_CONTRACT', 'Atualize o dash para habilitar a recuperação de mensagens.')
        const nextLease = new Date(Date.now() + 120000)
        const renewed = await prisma.whatsappIntegration.updateMany({ where: { id, leaseUntil: lease, enabled: true }, data: { leaseUntil: nextLease } })
        if (!renewed.count) throw waError(409, 'WHATSAPP_SYNC_INTERRUPTED', 'A sincronização foi interrompida. Tente novamente.')
        lease = nextLease
        for (const message of parsed.data.data) {
          if (message.chatJid !== chat.chatJid || message.sessionId !== configured.connection.sessionId || !message.updatedAt) throw waError(502, 'WHATSAPP_SYNC_CONTRACT', 'A conexão retornou mensagens fora do vínculo.')
          await prisma.$transaction(db => ingestMessage(db, id, message))
          imported++
        }
        cursor = parsed.data.nextCursor
        if (cursor && seen.has(cursor)) throw waError(502, 'WHATSAPP_SYNC_CONTRACT', 'A conexão repetiu o cursor de sincronização.')
        if (cursor) seen.add(cursor)
      } while (cursor)
      await prisma.whatsappChat.update({ where: { id: chat.id }, data: { syncedAt: new Date(until) } })
    }
    await prisma.whatsappIntegration.updateMany({ where: { id, leaseUntil: lease }, data: { lastSyncedAt: new Date(), lastError: null } })
    return { busy: false, imported }
  } catch (error) {
    await prisma.whatsappIntegration.updateMany({ where: { id, leaseUntil: lease }, data: { lastError: 'A última recuperação falhou. As evidências já recebidas foram preservadas; tente sincronizar novamente.' } })
    throw error
  } finally {
    await prisma.whatsappIntegration.updateMany({ where: { id, leaseUntil: lease }, data: { leaseUntil: null } })
  }
}
export function startWhatsappSync() {
  // Keep an unprovisioned integration inert, including on hosts that sleep at idle.
  if (!Object.keys(parseConnections(env.WHATSAPP_DASH_CONNECTIONS)).length) return () => {}
  let running = false
  const run = async () => {
    if (running) return
    running = true
    try {
      const integrations = await prisma.whatsappIntegration.findMany({ where: { enabled: true }, select: { organizationId: true } })
      for (const { organizationId } of integrations) {
        try { if (connectionFor(organizationId)) await syncOrganization(organizationId) }
        catch { console.error('WhatsApp: recuperação pendente; consulte o status da integração.') }
      }
    } catch { console.error('WhatsApp: não foi possível executar a recuperação periódica.') }
    finally { running = false }
  }
  void run()
  const timer = setInterval(() => void run(), 60000)
  timer.unref()
  return () => clearInterval(timer)
}
