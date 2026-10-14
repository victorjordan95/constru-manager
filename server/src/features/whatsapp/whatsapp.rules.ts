import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export type MessageInput = { type: string; text?: string | null; mediaName?: string | null; hasMedia: boolean; fromMe: boolean; status: string }
export type SignalKind = 'BILL' | 'PROOF' | 'REQUEST'
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function classifyMessage(message: MessageInput): SignalKind | null {
  if (message.status === 'DELETED' || message.status === 'FAILED') return null
  const text = plain([message.text, message.mediaName].filter(Boolean).join(' '))
  if (message.hasMedia && ['DOCUMENT', 'IMAGE'].includes(message.type)) {
    if (/\bcomprovante\b/.test(text)) return 'PROOF'
    if (/\bboleto\b/.test(text)) return 'BILL'
  }
  if (!message.fromMe && message.type === 'TEXT' && /\b(pode confirmar|poderia|preciso de|aguardo (seu )?retorno|me envia|consegue)\b/.test(text)) return 'REQUEST'
  return null
}
export function requestNeedsReply(at: Date, lastOutbound: Date | null, hours: number, now: Date) {
  return now.getTime() >= at.getTime() + hours * 3600000 && (!lastOutbound || lastOutbound <= at)
}
export function verifyWebhookSignature(body: Buffer, signature: string | undefined, secret: string, now = new Date()) {
  const parts = /^t=(\d{1,12}),v1=([a-f0-9]{64})$/.exec(signature ?? '')
  if (!parts || Math.abs(now.getTime() / 1000 - Number(parts[1])) > 300) return false
  const expected = createHmac('sha256', secret).update(parts[1] + '.').update(body).digest()
  return timingSafeEqual(expected, Buffer.from(parts[2], 'hex'))
}
const connectionSchema = z.object({
  baseUrl: z.string().url().transform(value => {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid dash origin')
    return url.origin
  }),
  sessionId: z.string().min(1).max(100),
  apiKey: z.string().min(1),
  webhookSecret: z.string().min(32),
}).strict()
export type DashConnection = z.infer<typeof connectionSchema>
export function parseConnections(raw: string): Record<string, DashConnection> {
  const connections = z.record(z.string().min(1), connectionSchema).parse(JSON.parse(raw))
  const sessions = new Set<string>()
  for (const c of Object.values(connections)) {
    const key = c.baseUrl + '/' + c.sessionId
    if (sessions.has(key)) throw new Error('A dash session cannot belong to multiple organizations')
    sessions.add(key)
  }
  return connections
}
