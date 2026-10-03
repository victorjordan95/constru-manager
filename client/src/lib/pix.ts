import QRCode from 'qrcode'
import { formatCurrency } from '@/lib/format'

export function pixQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2, width: 320 })
}

export const brDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export function pixWhatsAppUrl(input: { companyName: string; label: string; amount: number; dueDate: string | null; payload: string }): string {
  const lines = [
    `Olá! Segue o Pix de ${input.companyName}.`,
    `${input.label}: ${formatCurrency(input.amount)}${input.dueDate ? ` (vencimento ${brDate(input.dueDate)})` : ''}`,
    '',
    'Pix copia e cola:',
    input.payload,
  ]
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
}
