import { prisma } from '../../lib/prisma'

const publicQuoteSelect = {
  id: true,
  quoteNumber: true,
  name: true,
  status: true,
  createdAt: true,
  customClausesText: true,
  client: { select: { id: true, name: true } },
  organization: { select: { id: true, name: true, logoUrl: true, address: true, email: true, phone: true } },
  activeVersion: {
    select: {
      id: true,
      version: true,
      subtotal: true,
      laborCost: true,
      discount: true,
      total: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          quantity: true,
          unitPrice: true,
          lineTotal: true,
          productId: true,
          kitId: true,
          product: { select: { id: true, name: true, unit: true } },
          kit: { select: { id: true, name: true } },
        },
      },
      sections: {
        select: {
          id: true,
          name: true,
          laborCost: true,
          subtotal: true,
          order: true,
          items: {
            select: {
              id: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
              productId: true,
              kitId: true,
              product: { select: { id: true, name: true, unit: true } },
              kit: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { order: 'asc' as const },
      },
    },
  },
  selectedClauses: {
    select: {
      id: true,
      order: true,
      clause: { select: { id: true, title: true, body: true, order: true } },
    },
    orderBy: { order: 'asc' as const },
  },
} as const

export async function getPublicQuote(token: string) {
  const quote = await prisma.quote.findFirst({
    where: { publicToken: token, isActive: true },
    select: publicQuoteSelect,
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  return { quote }
}

export async function clientAcceptQuote(token: string) {
  const quote = await prisma.quote.findUnique({
    where: { publicToken: token },
    select: { id: true, status: true, activeVersionId: true, isActive: true },
  })
  if (!quote || !quote.isActive) return { error: 'NOT_FOUND' as const }
  if (quote.status === 'ACCEPTED' || quote.status === 'CLIENT_ACCEPTED') {
    return { error: 'ALREADY_ACCEPTED' as const }
  }
  if (!quote.activeVersionId) return { error: 'NO_ACTIVE_VERSION' as const }

  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: 'CLIENT_ACCEPTED' },
  })
  return { ok: true }
}
