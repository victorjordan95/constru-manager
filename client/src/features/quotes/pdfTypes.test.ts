import { describe, expect, it } from 'vitest'
import type { PublicQuote } from './types'
import { toPublicQuotePdfInput } from './pdfTypes'

const publicQuote: PublicQuote = {
  quoteNumber: 42,
  name: 'Reforma da cozinha',
  serviceType: 'Reforma',
  cashDiscountPercent: 5,
  maxInstallments: 6,
  validUntil: '2026-09-30T00:00:00.000Z',
  status: 'VIEWED',
  createdAt: '2026-09-03T00:00:00.000Z',
  customClausesText: 'Prazo estimado: 30 dias.',
  client: { name: 'Cliente público' },
  organization: {
    name: 'Cantrus Obras',
    logoUrl: 'https://example.com/logo.png',
    address: 'Rua A, 10',
    email: 'contato@example.com',
    phone: '(11) 99999-0000',
  },
  activeVersion: {
    version: 2,
    subtotal: 10000,
    laborCost: 2000,
    discount: 500,
    total: 11500,
    createdAt: '2026-09-03T00:00:00.000Z',
    items: [{
      quantity: 1,
      unitPrice: 10000,
      lineTotal: 10000,
      product: { name: 'Bancada', unit: 'un' },
      kit: null,
    }],
    sections: [],
  },
  selectedClauses: [{
    order: 1,
    clause: { title: 'Garantia', body: 'Texto da garantia.', order: 1 },
  }],
}

describe('quote PDF adapters', () => {
  it('converts the public snapshot without exposing token or internal identifiers', () => {
    const input = toPublicQuotePdfInput(publicQuote)

    expect(input.quoteNumber).toBe(42)
    expect(input.client.name).toBe('Cliente público')
    expect(input.organization?.name).toBe('Cantrus Obras')
    expect(input.activeVersion).not.toHaveProperty('id')
    expect(input.activeVersion.items[0]).not.toHaveProperty('productId')
    expect(input).not.toHaveProperty('publicToken')
    expect(input).not.toHaveProperty('organizationId')
  })

  it('requires an active version before creating a document input', () => {
    expect(() => toPublicQuotePdfInput({ ...publicQuote, activeVersion: null })).toThrow('active version')
  })
})
