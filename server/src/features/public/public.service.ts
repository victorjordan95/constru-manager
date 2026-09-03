import crypto from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { lockQuoteForUpdate } from '../../lib/quote-lock'

const PUBLIC_TOKEN_MAX_LENGTH = 200
const PUBLIC_DECISION_STATUSES = ['SENT', 'VIEWED'] as const

const publicItemSelect = {
  id: true,
  quantity: true,
  unitPrice: true,
  lineTotal: true,
  productId: true,
  kitId: true,
  product: { select: { id: true, name: true, unit: true } },
  kit: { select: { id: true, name: true } },
} as const

const publicVersionSelect = {
  id: true,
  version: true,
  subtotal: true,
  laborCost: true,
  discount: true,
  total: true,
  createdAt: true,
  items: { select: publicItemSelect },
  sections: {
    select: {
      id: true,
      name: true,
      laborCost: true,
      subtotal: true,
      order: true,
      items: { select: publicItemSelect },
    },
    orderBy: { order: 'asc' as const },
  },
} as const

const publicQuoteSelect = {
  id: true,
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
      id: true,
      order: true,
      clause: { select: { id: true, title: true, body: true, order: true } },
    },
    orderBy: { order: 'asc' as const },
  },
} as const

const publicLinkSelect = {
  id: true,
  quoteId: true,
  versionId: true,
  firstViewedAt: true,
  lastViewedAt: true,
  snapshot: true,
  quote: { select: publicQuoteSelect },
  version: { select: publicVersionSelect },
} as const

export const publicShareSelect = {
  ...publicQuoteSelect,
  activeVersion: { select: publicVersionSelect },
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

type PublicQuoteSnapshot = Omit<PublicQuoteRecord, 'validUntil' | 'createdAt'> & {
  validUntil: string | null
  createdAt: string
  activeVersion: PublicVersionSnapshot | null
}

type PublicVersionSnapshot = Omit<PublicVersionRecord, 'createdAt'> & {
  createdAt: string
}

function serializePublicVersion(version: PublicVersionRecord): PublicVersionSnapshot {
  return {
    ...version,
    createdAt: version.createdAt.toISOString(),
  }
}

export function serializePublicSnapshot(
  quote: PublicQuoteRecord,
  activeVersion: PublicVersionRecord | null,
): PublicQuoteSnapshot {
  return {
    ...quote,
    validUntil: quote.validUntil?.toISOString() ?? null,
    createdAt: quote.createdAt.toISOString(),
    activeVersion: activeVersion ? serializePublicVersion(activeVersion) : null,
  }
}

function snapshotFromLink(
  link: Prisma.QuotePublicLinkGetPayload<{ select: typeof publicLinkSelect }>,
): PublicQuoteSnapshot {
  if (link.snapshot && typeof link.snapshot === 'object' && !Array.isArray(link.snapshot)) {
    return link.snapshot as unknown as PublicQuoteSnapshot
  }
  return serializePublicSnapshot(link.quote, link.version)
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

export function isQuoteExpired(validUntil: Date | null, now = new Date()): boolean {
  return validUntil !== null && validUntil.getTime() <= now.getTime()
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
    await tx.quote.updateMany({
      where: { id: legacyQuote.id, status: 'PENDING_REVIEW' },
      data: { status: 'SENT' },
    })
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
        OR: [{ validUntil: null }, { validUntil: { gt: now } }],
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
