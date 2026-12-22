import { z } from 'zod'
import { connectionFor, waError } from './whatsapp.config'
import { dashJson } from './whatsapp.remote'

export const pairingRequest = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('qr') }).strict(),
  z.object({ mode: z.literal('code'), phone: z.string().regex(/^[1-9]\d{9,14}$/) }).strict(),
])
const connectionResponse = z.object({ data: z.object({
  status: z.enum(['STOPPED', 'CONNECTING', 'QR', 'CONNECTED', 'LOGGED_OUT']),
  phone: z.string().max(30).nullable(),
  qr: z.string().max(131072).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).nullable(),
  pairingCode: z.string().max(20).regex(/^[A-Z0-9-]+$/).nullable(),
}) })

export async function remoteConnection(org: string, request: { method?: 'POST' | 'DELETE'; body?: z.infer<typeof pairingRequest> } = {}) {
  const connection = connectionFor(org)
  if (!connection) throw waError(503, 'WHATSAPP_NOT_CONFIGURED', 'O serviço de conexão ainda não foi ativado para esta empresa.')
  const response = await dashJson(connection, 'sessions/' + encodeURIComponent(connection.sessionId) + '/connection', { method: request.method, ...(request.body && { body: JSON.stringify(request.body) }) })
  const parsed = connectionResponse.safeParse(response)
  if (!parsed.success) throw waError(502, 'WHATSAPP_SOURCE_RESPONSE', 'A conexão retornou uma resposta inválida.')
  const data = parsed.data.data
  // Pairing material is ephemeral and disappears as soon as pairing ends.
  return { ...data, qr: data.status === 'QR' ? data.qr : null, pairingCode: data.status === 'QR' ? data.pairingCode : null }
}
