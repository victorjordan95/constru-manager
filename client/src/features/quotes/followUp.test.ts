import { expect, it } from 'vitest'
import { awaitsClient, followUpMessage, followUpUrl } from './followUp'

it('builds a ready message with the link and validity', () => {
  const message = followUpMessage({ clientName: 'Maria', quoteNumber: 401, url: 'https://x.test/p/quotes/abc', validUntil: '2026-12-20T00:00:00.000Z' })
  expect(message).toContain('orçamento nº 401: https://x.test/p/quotes/abc')
  expect(message).toContain('vale até 20/12/2026')
  expect(followUpUrl('(11) 98765-4321', message)).toMatch(/^https:\/\/wa\.me\/5511987654321\?text=Ol%C3%A1/)
  expect(followUpUrl(null, 'oi')).toBe('https://wa.me/?text=oi')
})

it('only offers the reminder while the quote waits for the client', () => {
  const now = new Date('2026-12-13T12:00:00Z')
  const quote = { status: 'SENT', publicToken: 't', validUntil: '2026-12-13T00:00:00.000Z' }
  expect(awaitsClient(quote, now)).toBe(true)
  expect(awaitsClient({ ...quote, status: 'VIEWED', validUntil: null }, now)).toBe(true)
  expect(awaitsClient({ ...quote, validUntil: '2026-12-12T00:00:00.000Z' }, now)).toBe(false)
  expect(awaitsClient({ ...quote, status: 'REJECTED' }, now)).toBe(false)
  expect(awaitsClient({ ...quote, publicToken: null }, now)).toBe(false)
})
