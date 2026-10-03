import { describe, expect, it } from 'vitest'
import { countVisible, portalShareWhatsAppUrl, portalUrl } from './portal'

describe('portal helpers', () => {
  it('builds the public portal url', () => {
    expect(portalUrl('abc_123', 'https://app.cantrus.com.br')).toBe('https://app.cantrus.com.br/acompanhar/abc_123')
  })
  it('builds a WhatsApp share link', () => {
    const text = decodeURIComponent(portalShareWhatsAppUrl({ companyName: 'Reformas X', workName: 'Casa Ana', url: 'https://x/acompanhar/t' }).split('text=')[1])
    expect(text).toContain('Casa Ana')
    expect(text).toContain('https://x/acompanhar/t')
  })
  it('counts visible entries and standalone documents', () => {
    expect(countVisible({
      diaryEntries: [{ clientVisible: true }, { clientVisible: false }],
      files: [{ clientVisible: true, diaryEntryId: null }, { clientVisible: true, diaryEntryId: 'd1' }, { clientVisible: false, diaryEntryId: null }],
    })).toEqual({ entries: 1, documents: 1 })
  })
})
