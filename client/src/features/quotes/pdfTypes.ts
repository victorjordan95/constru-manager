import type { CurrentOrganization } from '@/features/organizations/types'
import type { PublicQuote, PublicQuoteItem, PublicQuoteVersion, Quote, QuoteItem, QuoteSection, QuoteVersion, Sale } from './types'

export interface QuotePdfOrganization {
  name: string
  logoUrl: string | null
  address: string | null
  email: string | null
  phone: string | null
}

export type QuotePdfItem = {
  quantity: number
  unitPrice: number
  lineTotal: number
  product: { name: string; unit: string | null; basePrice?: number } | null
  kit: { name: string } | null
}

export type QuotePdfSection = {
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: QuotePdfItem[]
}

export type QuotePdfVersion = {
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: QuotePdfItem[]
  sections: QuotePdfSection[]
}

export interface QuotePdfClauseSelection {
  order: number
  clause: { title: string; body: string; order: number }
}

export interface QuotePdfInput {
  quoteNumber: number
  name: string | null
  serviceType: string | null
  cashDiscountPercent: number
  maxInstallments: number
  validUntil: string | null
  createdAt: string
  client: { name: string }
  organization: QuotePdfOrganization | null
  activeVersion: QuotePdfVersion
  sale: Sale | null
  selectedClauses: QuotePdfClauseSelection[]
  customClausesText: string | null
}

function mapItem(item: PublicQuoteItem | QuoteItem): QuotePdfItem {
  return {
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    product: item.product
      ? { name: item.product.name, unit: item.product.unit, ...('basePrice' in item.product ? { basePrice: item.product.basePrice } : {}) }
      : null,
    kit: item.kit ? { name: item.kit.name } : null,
  }
}

function mapVersion(version: PublicQuoteVersion | QuoteVersion): QuotePdfVersion {
  return {
    version: version.version,
    subtotal: version.subtotal,
    laborCost: version.laborCost,
    discount: version.discount,
    total: version.total,
    createdAt: version.createdAt,
    items: version.items.map(mapItem),
    sections: version.sections.map((section) => ({
      name: section.name,
      laborCost: section.laborCost,
      subtotal: section.subtotal,
      order: section.order,
      items: section.items.map(mapItem),
    })),
  }
}

function requireActiveVersion(version: PublicQuoteVersion | QuoteVersion | null): QuotePdfVersion {
  if (!version) throw new Error('An active version is required to generate the quote PDF')
  return mapVersion(version)
}

function mapOrganization(org: CurrentOrganization | null | undefined): QuotePdfOrganization | null {
  if (!org) return null
  return {
    name: org.name,
    logoUrl: org.logoUrl,
    address: org.address,
    email: org.email,
    phone: org.phone,
  }
}

export function toQuotePdfInput(quote: Quote, organization?: CurrentOrganization | null): QuotePdfInput {
  return {
    quoteNumber: quote.quoteNumber,
    name: quote.name,
    serviceType: quote.serviceType,
    cashDiscountPercent: quote.cashDiscountPercent,
    maxInstallments: quote.maxInstallments,
    validUntil: quote.validUntil,
    createdAt: quote.createdAt,
    client: { name: quote.client.name },
    organization: mapOrganization(organization),
    activeVersion: requireActiveVersion(quote.activeVersion),
    sale: quote.sale,
    selectedClauses: quote.selectedClauses,
    customClausesText: quote.customClausesText,
  }
}

export function toPublicQuotePdfInput(quote: PublicQuote): QuotePdfInput {
  return {
    quoteNumber: quote.quoteNumber,
    name: quote.name,
    serviceType: quote.serviceType,
    cashDiscountPercent: quote.cashDiscountPercent,
    maxInstallments: quote.maxInstallments,
    validUntil: quote.validUntil,
    createdAt: quote.createdAt,
    client: { name: quote.client.name },
    organization: quote.organization,
    activeVersion: requireActiveVersion(quote.activeVersion),
    sale: null,
    selectedClauses: quote.selectedClauses,
    customClausesText: quote.customClausesText,
  }
}
