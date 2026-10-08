import crypto from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { lockQuoteForUpdate } from '../../lib/quote-lock'
import { businessDay } from '../../lib/business-date'

const PUBLIC_TOKEN_MAX_LENGTH = 200
const PUBLIC_DECISION_STATUSES = ['SENT', 'VIEWED'] as const

const publicItemSelect = {
  quantity: true,
  unitPrice: true,
  lineTotal: true,
  product: { select: { name: true, unit: true } },
  kit: { select: { name: true } },
} as const

const publicSectionSelect = {
  name: true,
  laborCost: true,
  subtotal: true,
  order: true,
  items: { select: publicItemSelect },
} as const

const publicVersionSelect = {
  version: true,
  subtotal: true,
  laborCost: true,
  discount: true,
  total: true,
  createdAt: true,
  items: { select: publicItemSelect },
  sections: {
    select: publicSectionSelect,
    orderBy: { order: 'asc' as const },
  },
} as const

const publicShareVersionSelect = {
  id: true,
  ...publicVersionSelect,
} as const

const publicQuoteSelect = {
  quoteNumber: true,
  name: true,
  serviceType: true,
  cashDiscountPercent: true,
  maxInstallments: true,
  validUntil: true,
  status: true,
  createdAt: true,
  customClausesText: true,
  client: { select: { name: true } },
  organization: {
    select: { name: true, logoUrl: true, address: true, email: true, phone: true },
  },
  selectedClauses: {
    select: {
      order: true,
      clause: { select: { title: true, body: true, order: true } },
    },
    orderBy: { order: 'asc' as const },
  },
} as const

const publicDocumentQuoteSelect = {
  id: true,
  ...publicQuoteSelect,
} as const

const publicLinkSelect = {
  id: true,
  quoteId: true,
  versionId: true,
  firstViewedAt: true,
  lastViewedAt: true,
  snapshot: true,
  quote: { select: publicDocumentQuoteSelect },
  version: { select: publicVersionSelect },
} as const

export const publicShareSelect = {
  ...publicQuoteSelect,
  activeVersion: { select: publicShareVersionSelect },
} as const

const publicActionLinkSelect = {
  id: true,
  quoteId: true,
  versionId: true,
  revokedAt: true,
  quote: {
    select: {
      id: true,
      isActive: true,
      status: true,
      validUntil: true,
    },
  },
} as const

type TransactionClient = Prisma.TransactionClient

type PublicQuoteRecord = Prisma.QuoteGetPayload<{ select: typeof publicQuoteSelect }>
type PublicVersionRecord = Prisma.QuoteVersionGetPayload<{ select: typeof publicVersionSelect }>
type PublicItemRecord = Prisma.QuoteItemGetPayload<{ select: typeof publicItemSelect }>
type PublicSectionRecord = Prisma.QuoteSectionGetPayload<{ select: typeof publicSectionSelect }>

type PublicItemSnapshot = {
  quantity: number
  unitPrice: number
  lineTotal: number
  product: { name: string; unit: string | null } | null
  kit: { name: string } | null
}

type PublicSectionSnapshot = {
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: PublicItemSnapshot[]
}

type PublicVersionSnapshot = {
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: PublicItemSnapshot[]
  sections: PublicSectionSnapshot[]
}

type PublicQuoteSnapshot = Omit<PublicQuoteRecord, 'validUntil' | 'createdAt'> & {
  validUntil: string | null
  createdAt: string
  activeVersion: PublicVersionSnapshot | null
}

function serializePublicItem(item: PublicItemRecord): PublicItemSnapshot {
  return {
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    product: item.product ? { name: item.product.name, unit: item.product.unit } : null,
    kit: item.kit ? { name: item.kit.name } : null,
  }
}

function serializePublicSection(section: PublicSectionRecord): PublicSectionSnapshot {
  return {
    name: section.name,
    laborCost: section.laborCost,
    subtotal: section.subtotal,
    order: section.order,
    items: section.items.map(serializePublicItem),
  }
}

function serializePublicVersion(version: PublicVersionRecord): PublicVersionSnapshot {
  return {
    version: version.version,
    subtotal: version.subtotal,
    laborCost: version.laborCost,
    discount: version.discount,
    total: version.total,
    createdAt: version.createdAt.toISOString(),
    items: version.items.map(serializePublicItem),
    sections: version.sections.map(serializePublicSection),
  }
}

export function serializePublicSnapshot(
  quote: PublicQuoteRecord,
  activeVersion: PublicVersionRecord | null,
): PublicQuoteSnapshot {
  return {
    quoteNumber: quote.quoteNumber,
    name: quote.name,
    serviceType: quote.serviceType,
    cashDiscountPercent: quote.cashDiscountPercent,
    maxInstallments: quote.maxInstallments,
    status: quote.status,
    customClausesText: quote.customClausesText,
    client: { name: quote.client.name },
    organization: {
      name: quote.organization.name,
      logoUrl: quote.organization.logoUrl,
      address: quote.organization.address,
      email: quote.organization.email,
      phone: quote.organization.phone,
    },
    selectedClauses: quote.selectedClauses.map((selection) => ({
      order: selection.order,
      clause: {
        title: selection.clause.title,
        body: selection.clause.body,
        order: selection.clause.order,
      },
    })),
    validUntil: quote.validUntil?.toISOString() ?? null,
    createdAt: quote.createdAt.toISOString(),
    activeVersion: activeVersion ? serializePublicVersion(activeVersion) : null,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function sanitizePublicItem(value: unknown): PublicItemSnapshot | null {
  if (!isRecord(value) || typeof value.quantity !== 'number' || typeof value.unitPrice !== 'number' || typeof value.lineTotal !== 'number') {
    return null
  }
  const product = isRecord(value.product) && typeof value.product.name === 'string'
    ? { name: value.product.name, unit: nullableString(value.product.unit) }
    : null
  const kit = isRecord(value.kit) && typeof value.kit.name === 'string'
    ? { name: value.kit.name }
    : null
  return { quantity: value.quantity, unitPrice: value.unitPrice, lineTotal: value.lineTotal, product, kit }
}

function sanitizePublicVersion(value: unknown): PublicVersionSnapshot | null {
  if (!isRecord(value) || typeof value.version !== 'number' || typeof value.subtotal !== 'number' || typeof value.laborCost !== 'number' || typeof value.discount !== 'number' || typeof value.total !== 'number' || typeof value.createdAt !== 'string') {
    return null
  }
  const items = Array.isArray(value.items) ? value.items.map(sanitizePublicItem).filter((item): item is PublicItemSnapshot => item !== null) : []
  const sections = Array.isArray(value.sections)
    ? value.sections.flatMap((section): PublicSectionSnapshot[] => {
        if (!isRecord(section) || typeof section.name !== 'string' || typeof section.laborCost !== 'number' || typeof section.subtotal !== 'number' || typeof section.order !== 'number') return []
        const sectionItems = Array.isArray(section.items) ? section.items.map(sanitizePublicItem).filter((item): item is PublicItemSnapshot => item !== null) : []
        return [{ name: section.name, laborCost: section.laborCost, subtotal: section.subtotal, order: section.order, items: sectionItems }]
      })
    : []
  return { version: value.version, subtotal: value.subtotal, laborCost: value.laborCost, discount: value.discount, total: value.total, createdAt: value.createdAt, items, sections }
}

function sanitizePublicSnapshot(value: unknown): PublicQuoteSnapshot | null {
  if (!isRecord(value) || typeof value.quoteNumber !== 'number' || typeof value.cashDiscountPercent !== 'number' || typeof value.maxInstallments !== 'number' || typeof value.status !== 'string' || typeof value.createdAt !== 'string' || !isRecord(value.client) || typeof value.client.name !== 'string') {
    return null
  }
  const activeVersion = value.activeVersion === null ? null : sanitizePublicVersion(value.activeVersion)
  if (value.activeVersion !== null && activeVersion === null) return null
  const organization = isRecord(value.organization) && typeof value.organization.name === 'string'
    ? {
        name: value.organization.name,
        logoUrl: nullableString(value.organization.logoUrl),
        address: nullableString(value.organization.address),
        email: nullableString(value.organization.email),
        phone: nullableString(value.organization.phone),
      }
    : null
  if (!organization) return null
  const selectedClauses = Array.isArray(value.selectedClauses)
    ? value.selectedClauses.flatMap((selection): PublicQuoteSnapshot['selectedClauses'] => {
        if (!isRecord(selection) || typeof selection.order !== 'number' || !isRecord(selection.clause) || typeof selection.clause.title !== 'string' || typeof selection.clause.body !== 'string' || typeof selection.clause.order !== 'number') return []
        return [{ order: selection.order, clause: { title: selection.clause.title, body: selection.clause.body, order: selection.clause.order } }]
      })
    : []
  return {
    quoteNumber: value.quoteNumber,
    name: nullableString(value.name),
    serviceType: nullableString(value.serviceType),
    cashDiscountPercent: value.cashDiscountPercent,
    maxInstallments: value.maxInstallments,
    validUntil: nullableString(value.validUntil),
    status: value.status as PublicQuoteRecord['status'],
    createdAt: value.createdAt,
    customClausesText: nullableString(value.customClausesText),
    client: { name: value.client.name },
    organization,
    activeVersion,
    selectedClauses,
  }
}

function snapshotFromLink(
  link: Prisma.QuotePublicLinkGetPayload<{ select: typeof publicLinkSelect }>,
): PublicQuoteSnapshot {
  return sanitizePublicSnapshot(link.snapshot) ?? serializePublicSnapshot(link.quote, link.version)
}

export type PublicDecisionMetadata = {
  ipAddress?: string | null
  userAgent?: string | null
}

export function hashPublicToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function createPublicToken(): string {
  return crypto.randomBytes(32).toString('base64url')
}

// validUntil is a calendar day: the quote stays valid through that whole day.
export function isQuoteExpired(validUntil: Date | null, now = new Date()): boolean {
  return validUntil !== null && validUntil < businessDay(now)
}

export function normalizeRejectionReason(
  reason?: unknown,
): { reason?: string } | { error: 'INVALID_REJECTION_REASON' } {
  if (reason === undefined || reason === null) return { reason: undefined }
  if (typeof reason !== 'string') return { error: 'INVALID_REJECTION_REASON' }

  const normalized = reason.trim()
  if (normalized.length > 1000) return { error: 'INVALID_REJECTION_REASON' }
  return { reason: normalized || undefined }
}

function normalizePublicToken(token: string): string | null {
  const normalized = token.trim()
  if (!normalized || normalized.length > PUBLIC_TOKEN_MAX_LENGTH) return null
  return normalized
}

function isPublicDecisionStatus(status: string): status is (typeof PUBLIC_DECISION_STATUSES)[number] {
  return PUBLIC_DECISION_STATUSES.includes(status as (typeof PUBLIC_DECISION_STATUSES)[number])
}

function isExpirableStatus(status: string): boolean {
  return status === 'PENDING_REVIEW' || isPublicDecisionStatus(status)
}

async function findPublicLinkByToken(
  tx: TransactionClient,
  rawToken: string,
): Promise<Prisma.QuotePublicLinkGetPayload<{ select: typeof publicActionLinkSelect }> | null> {
  const token = normalizePublicToken(rawToken)
  if (!token) return null

  const tokenHash = hashPublicToken(token)
  const knownLink = await tx.quotePublicLink.findUnique({
    where: { tokenHash },
    select: { id: true, quoteId: true, revokedAt: true },
  })

  if (knownLink) {
    if (knownLink.revokedAt) return null
    if (!(await lockQuoteForUpdate(tx, knownLink.quoteId))) return null
    return tx.quotePublicLink.findFirst({
      where: { id: knownLink.id, revokedAt: null, quote: { isActive: true } },
      select: publicActionLinkSelect,
    })
  }

  // Compatibility path for quotes created before QuotePublicLink existed.
  const initialLegacyQuote = await tx.quote.findFirst({
    where: { publicToken: token, isActive: true },
    select: { id: true, activeVersionId: true, status: true },
  })
  if (!initialLegacyQuote?.activeVersionId) return null
  if (!(await lockQuoteForUpdate(tx, initialLegacyQuote.id))) return null

  const legacyQuote = await tx.quote.findFirst({
    where: { id: initialLegacyQuote.id, publicToken: token, isActive: true },
    select: { id: true, activeVersionId: true, status: true },
  })
  if (!legacyQuote?.activeVersionId) return null

  let link: Prisma.QuotePublicLinkGetPayload<{ select: typeof publicActionLinkSelect }>
  try {
    const created = await tx.quotePublicLink.create({
      data: {
        quoteId: legacyQuote.id,
        versionId: legacyQuote.activeVersionId,
        tokenHash,
      },
      select: { id: true },
    })
    link = (await tx.quotePublicLink.findUnique({
      where: { id: created.id },
      select: publicActionLinkSelect,
    })) as typeof link
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error
    link = (await tx.quotePublicLink.findFirst({
      where: { tokenHash, revokedAt: null, quote: { isActive: true } },
      select: publicActionLinkSelect,
    })) as typeof link
  }

  if (legacyQuote.status === 'PENDING_REVIEW') {
    const updated = await tx.quote.updateMany({
      where: { id: legacyQuote.id, status: 'PENDING_REVIEW' },
      data: { status: 'SENT' },
    })
    if (updated.count > 0) {
      const refreshed = await tx.quotePublicLink.findFirst({
        where: { id: link.id, revokedAt: null, quote: { isActive: true } },
        select: publicActionLinkSelect,
      })
      return refreshed ?? null
    }
  }
  return link ?? null
}

async function findPublicDocumentLink(tx: TransactionClient, token: string) {
  const actionLink = await findPublicLinkByToken(tx, token)
  if (!actionLink) return null
  return tx.quotePublicLink.findUnique({ where: { id: actionLink.id }, select: publicLinkSelect })
}

export async function getPublicQuote(token: string) {
  return prisma.$transaction(async (tx) => {
    const link = await findPublicDocumentLink(tx, token)
    if (!link) return { error: 'NOT_FOUND' as const }

    const now = new Date()
    if (isQuoteExpired(link.quote.validUntil, now) && isExpirableStatus(link.quote.status)) {
      await tx.quote.updateMany({
        where: { id: link.quote.id, status: { in: ['PENDING_REVIEW', 'SENT', 'VIEWED'] } },
        data: { status: 'EXPIRED' },
      })
    } else if (link.quote.status === 'SENT') {
      await tx.quote.updateMany({
        where: { id: link.quote.id, status: 'SENT' },
        data: { status: 'VIEWED' },
      })
    }

    await tx.quotePublicLink.update({
      where: { id: link.id },
      data: {
        firstViewedAt: link.firstViewedAt ?? now,
        lastViewedAt: now,
      },
    })

    const refreshed = await tx.quotePublicLink.findUnique({ where: { id: link.id }, select: publicLinkSelect })
    if (!refreshed) return { error: 'NOT_FOUND' as const }

    const snapshot = snapshotFromLink(refreshed)
    if (!refreshed.snapshot) {
      await tx.quotePublicLink.update({
        where: { id: refreshed.id },
        data: { snapshot: snapshot as unknown as Prisma.InputJsonValue },
      })
    }

    return {
      quote: {
        ...snapshot,
        // Lifecycle state remains live so expiry/cancellation is reflected
        // without allowing mutable client/product data to rewrite the document.
        status: refreshed.quote.status,
        validUntil: refreshed.quote.validUntil?.toISOString() ?? null,
      },
    }
  })
}

type PublicDecision = 'ACCEPTED' | 'REJECTED'

async function recordPublicDecision(
  token: string,
  decision: PublicDecision,
  reason: string | undefined,
  metadata: PublicDecisionMetadata,
) {
  return prisma.$transaction(async (tx) => {
    const link = await findPublicLinkByToken(tx, token)
    if (!link) return { error: 'NOT_FOUND' as const }

    const existingDecision = await tx.quoteDecision.findUnique({
      where: { quoteId_versionId: { quoteId: link.quoteId, versionId: link.versionId } },
      select: { decision: true, decidedAt: true },
    })
    if (existingDecision) {
      if (existingDecision.decision !== decision) return { error: 'DECISION_ALREADY_RECORDED' as const }
      return {
        ok: true as const,
        status: decision === 'ACCEPTED' ? 'CLIENT_ACCEPTED' as const : 'REJECTED' as const,
        decisionAt: existingDecision.decidedAt.toISOString(),
      }
    }

    const now = new Date()
    if (!link.quote.isActive) return { error: 'NOT_FOUND' as const }
    if (isQuoteExpired(link.quote.validUntil, now)) {
      if (isExpirableStatus(link.quote.status)) {
        await tx.quote.updateMany({
          where: { id: link.quote.id, status: { in: ['PENDING_REVIEW', 'SENT', 'VIEWED'] } },
          data: { status: 'EXPIRED' },
        })
      }
      return { error: 'QUOTE_EXPIRED' as const }
    }
    if (link.quote.status === 'CANCELLED') return { error: 'QUOTE_CANCELLED' as const }
    if (!isPublicDecisionStatus(link.quote.status)) return { error: 'QUOTE_NOT_DECIDABLE' as const }

    const updated = await tx.quote.updateMany({
      where: {
        id: link.quote.id,
        isActive: true,
        status: { in: ['SENT', 'VIEWED'] },
        OR: [{ validUntil: null }, { validUntil: { gte: businessDay(now) } }],
      },
      data: { status: decision === 'ACCEPTED' ? 'CLIENT_ACCEPTED' : 'REJECTED' },
    })

    if (updated.count === 0) {
      const racedDecision = await tx.quoteDecision.findUnique({
        where: { quoteId_versionId: { quoteId: link.quoteId, versionId: link.versionId } },
        select: { decision: true, decidedAt: true },
      })
      if (racedDecision?.decision === decision) {
        return {
          ok: true as const,
          status: decision === 'ACCEPTED' ? 'CLIENT_ACCEPTED' as const : 'REJECTED' as const,
          decisionAt: racedDecision.decidedAt.toISOString(),
        }
      }
      if (racedDecision) return { error: 'DECISION_ALREADY_RECORDED' as const }
      return { error: 'QUOTE_NOT_DECIDABLE' as const }
    }

    const createdDecision = await tx.quoteDecision.create({
      data: {
        quoteId: link.quoteId,
        versionId: link.versionId,
        decision,
        reason: reason ?? null,
        source: 'PUBLIC_LINK',
        ipAddress: metadata.ipAddress ?? null,
        userAgent: metadata.userAgent ?? null,
      },
      select: { decidedAt: true },
    })

    return {
      ok: true as const,
      status: decision === 'ACCEPTED' ? 'CLIENT_ACCEPTED' as const : 'REJECTED' as const,
      decisionAt: createdDecision.decidedAt.toISOString(),
    }
  })
}

export async function clientAcceptQuote(token: string, metadata: PublicDecisionMetadata = {}) {
  return recordPublicDecision(token, 'ACCEPTED', undefined, metadata)
}

export async function clientRejectQuote(
  token: string,
  rawReason: unknown,
  metadata: PublicDecisionMetadata = {},
) {
  const normalized = normalizeRejectionReason(rawReason)
  if ('error' in normalized) return normalized
  return recordPublicDecision(token, 'REJECTED', normalized.reason, metadata)
}
