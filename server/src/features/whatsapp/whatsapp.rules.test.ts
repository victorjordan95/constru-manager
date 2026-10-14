import { createHmac } from 'node:crypto'
import { classifyMessage, verifyWebhookSignature, requestNeedsReply, parseConnections } from './whatsapp.rules'

const message = { type: 'DOCUMENT', text: 'Segue boleto', mediaName: 'cobranca.pdf', hasMedia: true, fromMe: false, status: 'DELIVERED' }
describe('sinais determinísticos do WhatsApp', () => {
  it('identifica documento candidato sem afirmar pagamento ou validar boleto', () => {
    expect(classifyMessage(message)).toBe('BILL')
    expect(classifyMessage({ ...message, text: 'Segue comprovante', type: 'IMAGE', mediaName: null })).toBe('PROOF')
    expect(classifyMessage({ ...message, fromMe: true })).toBe('BILL')
    expect(classifyMessage({ ...message, text: 'Projeto atualizado', mediaName: 'planta.pdf' })).toBeNull()
    expect(classifyMessage({ ...message, hasMedia: false })).toBeNull()
    expect(classifyMessage({ ...message, status: 'DELETED' })).toBeNull()
  })
  it('seleciona solicitações explícitas recebidas e ignora agradecimentos ou mensagens enviadas', () => {
    expect(classifyMessage({ ...message, type: 'TEXT', hasMedia: false, text: 'Pode confirmar a entrega?' })).toBe('REQUEST')
    expect(classifyMessage({ ...message, type: 'TEXT', hasMedia: false, text: 'Obrigado!' })).toBeNull()
    expect(classifyMessage({ ...message, type: 'TEXT', hasMedia: false, text: 'Pode confirmar?', fromMe: true })).toBeNull()
  })
  it('só sinaliza ausência de envio posterior depois do prazo, independente de leitura', () => {
    const at = new Date('2026-10-01T10:00:00Z')
    expect(requestNeedsReply(at, null, 24, new Date('2026-10-02T09:59:59Z'))).toBe(false)
    expect(requestNeedsReply(at, null, 24, new Date('2026-10-02T10:00:00Z'))).toBe(true)
    expect(requestNeedsReply(at, new Date('2026-10-01T11:00:00Z'), 24, new Date('2026-10-03T10:00:00Z'))).toBe(false)
    expect(requestNeedsReply(at, new Date('2026-09-30T11:00:00Z'), 24, new Date('2026-10-03T10:00:00Z'))).toBe(true)
    expect(requestNeedsReply(at, at, 24, new Date('2026-10-03T10:00:00Z'))).toBe(true)
  })
})
describe('assinatura e provisionamento', () => {
  const secret = 'test-webhook-secret-32-characters-minimum'
  const body = Buffer.from('{"event":"message.received"}')
  const now = new Date('2026-10-01T10:00:00Z')
  const ts = Math.floor(now.getTime() / 1000)
  const signature = (t = ts) => 't=' + t + ',v1=' + createHmac('sha256', secret).update(String(t) + '.').update(body).digest('hex')
  it('valida corpo bruto, rejeita alterações e replay antigo ou futuro', () => {
    expect(verifyWebhookSignature(body, signature(), secret, now)).toBe(true)
    expect(verifyWebhookSignature(Buffer.from('{}'), signature(), secret, now)).toBe(false)
    expect(verifyWebhookSignature(body, signature(ts - 301), secret, now)).toBe(false)
    expect(verifyWebhookSignature(body, signature(ts + 301), secret, now)).toBe(false)
    expect(verifyWebhookSignature(body, 't=1,v1=bad', secret, now)).toBe(false)
  })
  it('normaliza origens e rejeita duas empresas na mesma linha remota', () => {
    const connection = { baseUrl: 'https://dash.example/', sessionId: 'line1', apiKey: 'key', webhookSecret: secret }
    expect(parseConnections(JSON.stringify({ org: connection })).org.baseUrl).toBe('https://dash.example')
    expect(() => parseConnections(JSON.stringify({ a: connection, b: connection }))).toThrow()
    expect(() => parseConnections(JSON.stringify({ org: { ...connection, baseUrl: 'https://user:password@dash.example' } }))).toThrow()
  })
})
