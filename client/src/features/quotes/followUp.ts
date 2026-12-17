import { brDate } from '@/lib/pix'
import { whatsappPhone } from '@/lib/whatsapp'

export function followUpMessage(input: { clientName: string; quoteNumber: number; url: string; validUntil: string | null }): string {
  return [
    `Olá, ${input.clientName}! Tudo bem?`,
    `Passando para saber se você conseguiu ver o orçamento nº ${input.quoteNumber}: ${input.url}`,
    ...(input.validUntil ? [`Ele vale até ${brDate(input.validUntil)}.`] : []),
    'Ficou alguma dúvida que eu possa esclarecer?',
  ].join('\n')
}

/** Without a saved phone, WhatsApp asks which contact should receive the message. */
export function followUpUrl(phone: string | null, message: string): string {
  return `https://wa.me/${whatsappPhone(phone)}?text=${encodeURIComponent(message)}`
}

export function awaitsClient(quote: { status: string; publicToken: string | null; validUntil: string | null }, now = new Date()): boolean {
  if (quote.status !== 'SENT' && quote.status !== 'VIEWED') return false
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)
  return Boolean(quote.publicToken) && (!quote.validUntil || quote.validUntil.slice(0, 10) >= today)
}
