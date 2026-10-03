import { describe, expect, it } from 'vitest'
import { pixQrDataUrl, pixWhatsAppUrl } from './pix'

describe('pixWhatsAppUrl', () => {
  it('builds a wa.me link with amount, due date and code', () => {
    const url = pixWhatsAppUrl({ companyName: 'Reformas X', label: 'Parcela 1 de 3', amount: 150007, dueDate: '2030-01-10', payload: '000201ABC' })
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    const text = decodeURIComponent(url.slice('https://wa.me/?text='.length))
    expect(text).toContain('Reformas X')
    expect(text).toContain('Parcela 1 de 3')
    expect(text).toMatch(/R\$\s1\.500,07/)
    expect(text).toContain('10/01/2030')
    expect(text).toContain('000201ABC')
  })

  it('omits due date when absent', () => {
    const text = decodeURIComponent(pixWhatsAppUrl({ companyName: 'X', label: 'Entrada', amount: 100, dueDate: null, payload: 'P' }).split('text=')[1])
    expect(text).not.toContain('vencimento')
  })
})

describe('pixQrDataUrl', () => {
  it('returns a PNG data URL', async () => {
    expect(await pixQrDataUrl('000201')).toMatch(/^data:image\/png;base64,/)
  })
})
