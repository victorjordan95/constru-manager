/** wa.me needs the country code; numbers saved here are usually DDD + number. */
export function whatsappPhone(phone: string | null | undefined): string {
  const digits = phone?.replace(/\D/g, '') ?? ''
  if (digits.length < 10) return ''
  return digits.length <= 11 ? `55${digits}` : digits
}
