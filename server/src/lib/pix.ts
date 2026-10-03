export type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'
export type PixConfig = { pixKeyType: PixKeyType; pixKey: string; pixMerchantName: string; pixMerchantCity: string }

export function crc16(input: string): string {
  let crc = 0xffff
  for (const byte of Buffer.from(input, 'utf8')) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function sanitizePixText(value: string, max: number): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, max).trimEnd()
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

export function buildPixPayload(input: { key: string; merchantName: string; merchantCity: string; amountCents?: number; txid?: string }): string {
  if (input.amountCents !== undefined && (!Number.isInteger(input.amountCents) || input.amountCents <= 0)) throw new Error('PIX_INVALID_AMOUNT')
  const txid = input.txid === undefined ? '***' : input.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const body = [
    field('00', '01'),
    field('26', field('00', 'br.gov.bcb.pix') + field('01', input.key)),
    field('52', '0000'),
    field('53', '986'),
    input.amountCents !== undefined ? field('54', (input.amountCents / 100).toFixed(2)) : '',
    field('58', 'BR'),
    field('59', sanitizePixText(input.merchantName, 25)),
    field('60', sanitizePixText(input.merchantCity, 15)),
    field('62', field('05', txid)),
    '6304',
  ].join('')
  return body + crc16(body)
}

function validCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  const check = (len: number) => {
    const sum = digits.slice(0, len).split('').reduce((acc, d, i) => acc + Number(d) * (len + 1 - i), 0)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}

function validCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false
  const check = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, w, i) => acc + w * Number(digits[i]), 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13])
}

export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const value = raw.trim()
  if (type === 'CPF') { const d = value.replace(/\D/g, ''); return validCpf(d) ? d : null }
  if (type === 'CNPJ') { const d = value.replace(/\D/g, ''); return validCnpj(d) ? d : null }
  if (type === 'EMAIL') { const e = value.toLowerCase(); return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null }
  if (type === 'PHONE') {
    let d = value.replace(/\D/g, '')
    if (!value.startsWith('+') && (d.length === 10 || d.length === 11)) d = `55${d}`
    return /^55\d{10,11}$/.test(d) ? `+${d}` : null
  }
  const evp = value.toLowerCase()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(evp) ? evp : null
}

export function pixConfigFrom(org: { pixKeyType: PixKeyType | null; pixKey: string | null; pixMerchantName: string | null; pixMerchantCity: string | null }): PixConfig | null {
  if (!org.pixKeyType || !org.pixKey || !org.pixMerchantName || !org.pixMerchantCity) return null
  return { pixKeyType: org.pixKeyType, pixKey: org.pixKey, pixMerchantName: org.pixMerchantName, pixMerchantCity: org.pixMerchantCity }
}
