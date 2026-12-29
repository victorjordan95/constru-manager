import { prisma } from '../../lib/prisma'
import {
  CreateQuoteInput,
  AddVersionInput,
  UpdateStatusInput,
  AcceptQuoteInput,
  QuoteItemInput,
  UpdateQuoteNameInput,
  UpdateClausesInput,
} from './quotes.types'
import {
  createPublicToken,
  hashPublicToken,
  isQuoteExpired,
  publicShareSelect,
  serializePublicSnapshot,
} from '../public/public.service'
import { lockQuoteForUpdate } from '../../lib/quote-lock'
import { lockSaleForUpdate } from '../finance/finance-lock'
import { recordAuditEvent } from '../../lib/audit'
import { addQuantities, adjustProductStock, lineTotalCents, multiplyQuantities } from '../../lib/quantity'
import { businessDay } from '../../lib/business-date'
import { Page, pageArgs } from '../../lib/pagination'

export type StockWarning = {
  productId: string
  productName: string
  stockQty: number
  minStock: number | null
}

// ─── Pure helper ──────────────────────────────────────────────────────────────

export function computeVersionTotals(
  lineTotals: number[],
  laborCost: number,
  discount: number,
): { subtotal: number; total: number } {
  const subtotal = lineTotals.reduce((s, t) => s + t, 0)
  return { subtotal, total: subtotal + laborCost - discount }
}

function hasFinalDecision(status: string): boolean {
  return status === 'ACCEPTED' || status === 'CLIENT_ACCEPTED'
}

function isQuoteLocked(status: string): boolean {
  return hasFinalDecision(status) || status === 'CANCELLED'
}

async function revokePublicLinks(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], quoteId: string) {
  await tx.quotePublicLink.updateMany({
    where: { quoteId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

// ─── Shared Prisma includes ────────────────────────────────────────────────────

const quoteItemInclude = {
  product: { select: { id: true, name: true, unit: true, basePrice: true } },
  kit: { select: { id: true, name: true } },
} as const

const quoteVersionInclude = {
  items: { include: quoteItemInclude },
  sections: {
    include: { items: { include: quoteItemInclude } },
    orderBy: { order: 'asc' as const },
  },
} as const

const quoteDetailInclude = {
  client: { select: { id: true, name: true, phone: true } },
  activeVersion: { include: quoteVersionInclude },
  versions: {
    include: quoteVersionInclude,
    orderBy: { version: 'asc' as const },
  },
  sale: {
    include: {
      installments: { orderBy: { dueDate: 'asc' as const } },
    },
  },
  selectedClauses: {
    include: { clause: { select: { id: true, title: true, body: true, order: true } } },
    orderBy: { order: 'asc' as const },
  },
  publicLinks: {
    where: { revokedAt: null },
    orderBy: { sentAt: 'desc' as const },
    take: 1,
    select: { sentAt: true, firstViewedAt: true, lastViewedAt: true },
  },
  decisions: {
    select: {
      id: true,
      versionId: true,
      decision: true,
      reason: true,
      source: true,
      decidedAt: true,
    },
    orderBy: { decidedAt: 'desc' as const },
  },
} as const

const quoteListInclude = {
  client: { select: { id: true, name: true } },
  // name is a scalar on Quote — selected automatically via findMany
  activeVersion: {
    select: {
      id: true,
      version: true,
      subtotal: true,
      laborCost: true,
      discount: true,
      total: true,
      createdAt: true,
    },
  },
  sale: { select: { id: true, total: true, cashDiscountAmount: true } },
} as const

/** Total da venda com o desconto à vista (centavos), com a fórmula acordada com o frontend. */
export function applyCashDiscount(versionTotal: number, cashDiscountPercent: number): number {
  return Math.round((versionTotal * (100 - cashDiscountPercent)) / 100)
}

// ─── Item price resolver ───────────────────────────────────────────────────────

type ResolvedItem = {
  productId: string | null
  kitId: string | null
  quantity: number
  unitPrice: number
  lineTotal: number
}

async function resolveItemPrices(
  items: QuoteItemInput[],
  organizationId: string,
): Promise<{ resolved: ResolvedItem[]; error?: 'INVALID_ITEM' }> {
  const productIds = items.filter((i) => i.productId).map((i) => i.productId!)
  const kitIds = items.filter((i) => i.kitId).map((i) => i.kitId!)

  const [products, kits] = await Promise.all([
    productIds.length > 0
      ? prisma.product.findMany({
          where: { id: { in: productIds }, isActive: true, organizationId },
          select: { id: true, finalPrice: true },
        })
      : Promise.resolve([]),
    kitIds.length > 0
      ? prisma.kit.findMany({
          where: { id: { in: kitIds }, isActive: true, organizationId },
          select: { id: true, totalPrice: true },
        })
      : Promise.resolve([]),
  ])

  const productPriceMap = new Map(products.map((p) => [p.id, p.finalPrice]))
  const kitPriceMap = new Map(
    (kits as { id: string; totalPrice: number }[]).map((k) => [k.id, k.totalPrice]),
  )

  if (
    productIds.some((id) => !productPriceMap.has(id)) ||
    kitIds.some((id) => !kitPriceMap.has(id))
  ) {
    return { resolved: [], error: 'INVALID_ITEM' }
  }

  const resolved = items.map((item) => {
    const unitPrice = item.productId
      ? productPriceMap.get(item.productId)!
      : kitPriceMap.get(item.kitId!)!
    return {
      productId: item.productId ?? null,
      kitId: item.kitId ?? null,
      quantity: item.quantity,
      unitPrice,
      lineTotal: lineTotalCents(item.quantity, unitPrice),
    }
  })

  return { resolved }
}

// ─── Service functions ─────────────────────────────────────────────────────────

export async function createQuote(data: CreateQuoteInput & { organizationId: string }) {
  const client = await prisma.client.findFirst({
    where: { id: data.clientId, isActive: true, organizationId: data.organizationId },
  })
  if (!client) return { error: 'CLIENT_NOT_FOUND' as const }

  // Resolve prices for all sections
  const resolvedSections: {
    name: string
    laborCost: number
    items: ResolvedItem[]
  }[] = []

  for (const section of data.sections) {
    const { resolved, error } = await resolveItemPrices(section.items, data.organizationId)
    if (error) return { error: 'INVALID_ITEM' as const }
    resolvedSections.push({ name: section.name, laborCost: section.laborCost, items: resolved })
  }

  const sectionSubtotals = resolvedSections.map(
    (s) => s.items.reduce((sum, i) => sum + i.lineTotal, 0) + s.laborCost,
  )
  const versionSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
  const versionTotal = versionSubtotal - (data.discount ?? 0)
  if ((data.discount ?? 0) > versionSubtotal) return { error: 'INVALID_DISCOUNT' as const }

  const result = await prisma.$transaction(async (tx) => {
    const selectedClauseIds = [...new Set(data.selectedClauseIds)]
    const clauses = selectedClauseIds.length > 0
      ? await tx.clause.findMany({
          where: { id: { in: selectedClauseIds }, organizationId: data.organizationId, isActive: true },
          select: { id: true, order: true },
        })
      : []
    if (clauses.length !== selectedClauseIds.length) return { error: 'INVALID_CLAUSE' as const }

    const updatedOrg = await tx.organization.update({
      where: { id: data.organizationId },
      data: { nextQuoteNumber: { increment: 1 } },
      select: { nextQuoteNumber: true },
    })
    const quoteNumber = updatedOrg.nextQuoteNumber - 1

    const newQuote = await tx.quote.create({
      data: {
        clientId: data.clientId,
        organizationId: data.organizationId,
        quoteNumber,
        name: data.name ?? null,
        serviceType: data.serviceType ?? null,
        cashDiscountPercent: data.cashDiscountPercent ?? 5,
        maxInstallments: data.maxInstallments ?? 3,
        validUntil: data.validUntil ?? null,
      },
    })

    const version = await tx.quoteVersion.create({
      data: {
        quoteId: newQuote.id,
        version: 1,
        subtotal: versionSubtotal,
        laborCost: 0,
        discount: data.discount ?? 0,
        total: versionTotal,
        sections: {
          create: resolvedSections.map((s, idx) => ({
            name: s.name,
            laborCost: s.laborCost,
            subtotal: sectionSubtotals[idx],
            order: idx,
          })),
        },
      },
      include: { sections: { orderBy: { order: 'asc' } } },
    })

    // Create items with explicit quoteVersionId + sectionId
    for (let i = 0; i < version.sections.length; i++) {
      await tx.quoteItem.createMany({
        data: resolvedSections[i].items.map((item) => ({
          ...item,
          sectionId: version.sections[i].id,
          quoteVersionId: version.id,
        })),
      })
    }

    const updatedQuote = await tx.quote.update({
      where: { id: newQuote.id, organizationId: data.organizationId },
      data: {
        activeVersionId: version.id,
        customClausesText: data.customClausesText ?? null,
      },
    })

    if (clauses.length > 0) {
      await tx.quoteSelectedClause.createMany({
        data: clauses.map((c) => ({
          quoteId: updatedQuote.id,
          clauseId: c.id,
          order: c.order,
        })),
      })
    }

    return tx.quote.findUnique({
      where: { id: updatedQuote.id, organizationId: data.organizationId },
      include: quoteDetailInclude,
    })
  })

  if (!result) return { error: 'NOT_FOUND' as const }
  if ('error' in result) return result
  return { quote: result }
}

export async function listQuotes(organizationId: string, page?: Page | null) {
  return prisma.quote.findMany({
    where: { organizationId, isActive: true },
    include: quoteListInclude,
    ...pageArgs(page, { createdAt: 'desc' as const }),
  })
}

export function countQuotes(organizationId: string) {
  return prisma.quote.count({ where: { organizationId, isActive: true } })
}

export async function updateQuoteName(id: string, organizationId: string, data: UpdateQuoteNameInput) {
  const quote = await prisma.quote.findFirst({ where: { id, organizationId, isActive: true } })
  if (!quote) return { error: 'NOT_FOUND' as const }
  if (isQuoteLocked(quote.status)) return { error: 'QUOTE_IMMUTABLE' as const }
  const updated = await prisma.quote.update({
    where: { id, organizationId },
    data: { name: data.name },
    select: { id: true, name: true },
  })
  return { quote: updated }
}

export async function getQuote(id: string, organizationId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId, isActive: true },
    include: quoteDetailInclude,
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  return { quote }
}

export async function addVersion(id: string, organizationId: string, data: AddVersionInput) {
  const existing = await prisma.quote.findFirst({
    where: { id, organizationId },
    select: { status: true },
  })
  if (!existing) return { error: 'NOT_FOUND' as const }
  if (isQuoteLocked(existing.status)) return { error: 'QUOTE_IMMUTABLE' as const }

  // ── Multi-section path ────────────────────────────────────────────────────────
  if (data.sections && data.sections.length > 0) {
    const resolvedSections: {
      name: string
      laborCost: number
      items: ResolvedItem[]
    }[] = []

    for (const section of data.sections) {
      const { resolved, error } = await resolveItemPrices(section.items, organizationId)
      if (error) return { error: 'INVALID_ITEM' as const }
      resolvedSections.push({ name: section.name, laborCost: section.laborCost, items: resolved })
    }

    const sectionSubtotals = resolvedSections.map(
      (s) => s.items.reduce((sum, i) => sum + i.lineTotal, 0) + s.laborCost,
    )
    const versionSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
    const versionTotal = versionSubtotal - data.discount
    if (data.discount > versionSubtotal) return { error: 'INVALID_DISCOUNT' as const }

    const result = await prisma.$transaction(async (tx) => {
      if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }
      const lockedQuote = await tx.quote.findFirst({
        where: { id, organizationId },
        include: { versions: { select: { version: true }, orderBy: { version: 'desc' } } },
      })
      if (!lockedQuote) return { error: 'NOT_FOUND' as const }
      if (isQuoteLocked(lockedQuote.status)) return { error: 'QUOTE_IMMUTABLE' as const }
      const nextVersionNum = (lockedQuote.versions[0]?.version ?? 0) + 1

      const version = await tx.quoteVersion.create({
        data: {
          quoteId: id,
          version: nextVersionNum,
          subtotal: versionSubtotal,
          laborCost: 0,
          discount: data.discount,
          total: versionTotal,
          sections: {
            create: resolvedSections.map((s, idx) => ({
              name: s.name,
              laborCost: s.laborCost,
              subtotal: sectionSubtotals[idx],
              order: idx,
            })),
          },
        },
        include: { sections: { orderBy: { order: 'asc' } } },
      })

      for (let i = 0; i < version.sections.length; i++) {
        await tx.quoteItem.createMany({
          data: resolvedSections[i].items.map((item) => ({
            ...item,
            sectionId: version.sections[i].id,
            quoteVersionId: version.id,
          })),
        })
      }

      await revokePublicLinks(tx, id)

      const quote = await tx.quote.update({
        where: { id, organizationId },
        data: { activeVersionId: version.id, publicToken: null, status: 'PENDING_REVIEW' },
        include: quoteDetailInclude,
      })
      return { quote }
    })

    return result
  }

  // ── Legacy path (flat items) ──────────────────────────────────────────────────
  const items = data.items ?? []
  const { resolved, error } = await resolveItemPrices(items, organizationId)
  if (error) return { error: 'INVALID_ITEM' as const }

  const { subtotal, total } = computeVersionTotals(
    resolved.map((i) => i.lineTotal),
    data.laborCost,
    data.discount,
  )
  if (data.discount > subtotal + data.laborCost) return { error: 'INVALID_DISCOUNT' as const }

  const result = await prisma.$transaction(async (tx) => {
    if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }
    const lockedQuote = await tx.quote.findFirst({
      where: { id, organizationId },
      include: { versions: { select: { version: true }, orderBy: { version: 'desc' } } },
    })
    if (!lockedQuote) return { error: 'NOT_FOUND' as const }
    if (isQuoteLocked(lockedQuote.status)) return { error: 'QUOTE_IMMUTABLE' as const }
    const nextVersionNum = (lockedQuote.versions[0]?.version ?? 0) + 1

    const version = await tx.quoteVersion.create({
      data: {
        quoteId: id,
        version: nextVersionNum,
        subtotal,
        laborCost: data.laborCost,
        discount: data.discount,
        total,
        items: { create: resolved },
      },
    })
    await revokePublicLinks(tx, id)
    const quote = await tx.quote.update({
      where: { id, organizationId },
      data: { activeVersionId: version.id, publicToken: null, status: 'PENDING_REVIEW' },
      include: quoteDetailInclude,
    })
    return { quote }
  })

  return result
}

export async function updateStatus(id: string, organizationId: string, data: UpdateStatusInput) {
  return prisma.$transaction(async (tx) => {
    if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }
    const existing = await tx.quote.findFirst({ where: { id, organizationId } })
    if (!existing) return { error: 'NOT_FOUND' as const }
    if (hasFinalDecision(existing.status)) return { error: 'QUOTE_IMMUTABLE' as const }
    if (existing.status === 'CANCELLED' && data.status !== 'CANCELLED') return { error: 'QUOTE_IMMUTABLE' as const }

    if (data.status === 'PENDING_REVIEW') {
      await revokePublicLinks(tx, id)
      const quote = await tx.quote.update({
        where: { id, organizationId },
        data: { status: data.status, publicToken: null },
        include: quoteDetailInclude,
      })
      return { quote }
    }

    const quote = await tx.quote.update({
      where: { id, organizationId },
      data: { status: data.status },
      include: quoteDetailInclude,
    })
    return { quote }
  })
}

export async function updateClauses(id: string, organizationId: string, data: UpdateClausesInput) {
  const result = await prisma.$transaction(async (tx) => {
    // Checked under the quote lock so a concurrent acceptance cannot slip in between.
    if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }
    const existing = await tx.quote.findFirst({ where: { id, organizationId, isActive: true } })
    if (!existing) return { error: 'NOT_FOUND' as const }
    if (isQuoteLocked(existing.status)) return { error: 'QUOTE_IMMUTABLE' as const }

    const clauseIds = [...new Set(data.clauseIds)]
    let clauses: Array<{ id: string; order: number }> = []

    if (clauseIds.length > 0) {
      const foundClauses = await tx.clause.findMany({
        where: { id: { in: clauseIds }, organizationId, isActive: true },
      })
      if (foundClauses.length !== clauseIds.length) {
        return { error: 'INVALID_CLAUSE' as const }
      }
      clauses = foundClauses.map((clause) => ({ id: clause.id, order: clause.order }))
    }

    await tx.quoteSelectedClause.deleteMany({ where: { quoteId: id } })

    if (clauses.length > 0) {
      await tx.quoteSelectedClause.createMany({
        data: clauses.map((clause) => ({ quoteId: id, clauseId: clause.id, order: clause.order })),
      })
    }

    return tx.quote.update({
      where: { id, organizationId },
      data: { customClausesText: data.customClausesText ?? null },
      include: quoteDetailInclude,
    })
  })

  if (!result) return { error: 'NOT_FOUND' as const }
  if ('error' in result) return result
  return { quote: result }
}

export async function duplicateQuote(id: string, organizationId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId },
    include: {
      activeVersion: {
        include: {
          items: true,
          sections: { include: { items: true }, orderBy: { order: 'asc' } },
        },
      },
      selectedClauses: true,
    },
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  if (!quote.activeVersion) return { error: 'NO_ACTIVE_VERSION' as const }

  const sourceVersion = quote.activeVersion
  const isMultiSection = sourceVersion.sections.length > 0

  const newQuote = await prisma.$transaction(async (tx) => {
    const selectedClauseIds = [...new Set(quote.selectedClauses.map((selected) => selected.clauseId))]
    if (selectedClauseIds.length > 0) {
      const clauses = await tx.clause.findMany({
        where: { id: { in: selectedClauseIds }, organizationId },
        select: { id: true },
      })
      if (clauses.length !== selectedClauseIds.length) return { error: 'INVALID_CLAUSE' as const }
    }

    const updatedOrg = await tx.organization.update({
      where: { id: organizationId },
      data: { nextQuoteNumber: { increment: 1 } },
      select: { nextQuoteNumber: true },
    })
    const quoteNumber = updatedOrg.nextQuoteNumber - 1

    const created = await tx.quote.create({
      data: {
        clientId: quote.clientId,
        organizationId,
        quoteNumber,
        name: quote.name,
        serviceType: quote.serviceType,
        cashDiscountPercent: quote.cashDiscountPercent,
        maxInstallments: quote.maxInstallments,
        validUntil: quote.validUntil,
      },
    })

    if (isMultiSection) {
      const version = await tx.quoteVersion.create({
        data: {
          quoteId: created.id,
          version: 1,
          subtotal: sourceVersion.subtotal,
          laborCost: 0,
          discount: sourceVersion.discount,
          total: sourceVersion.total,
          sections: {
            create: sourceVersion.sections.map((s) => ({
              name: s.name,
              laborCost: s.laborCost,
              subtotal: s.subtotal,
              order: s.order,
            })),
          },
        },
        include: { sections: { orderBy: { order: 'asc' } } },
      })

      for (let i = 0; i < version.sections.length; i++) {
        const srcSection = sourceVersion.sections[i]
        await tx.quoteItem.createMany({
          data: srcSection.items.map((item) => ({
            productId: item.productId,
            kitId: item.kitId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            sectionId: version.sections[i].id,
            quoteVersionId: version.id,
          })),
        })
      }

      const updatedCreated = await tx.quote.update({
        where: { id: created.id, organizationId },
        data: { activeVersionId: version.id, customClausesText: quote.customClausesText ?? null },
      })
      if (quote.selectedClauses.length > 0) {
        await tx.quoteSelectedClause.createMany({
          data: quote.selectedClauses.map((sc) => ({
            quoteId: created.id,
            clauseId: sc.clauseId,
            order: sc.order,
          })),
        })
      }
      return updatedCreated
    }

    // Legacy
    const version = await tx.quoteVersion.create({
      data: {
        quoteId: created.id,
        version: 1,
        subtotal: sourceVersion.subtotal,
        laborCost: sourceVersion.laborCost,
        discount: sourceVersion.discount,
        total: sourceVersion.total,
        items: {
          create: sourceVersion.items.map((item) => ({
            productId: item.productId,
            kitId: item.kitId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          })),
        },
      },
    })
    const updatedCreated = await tx.quote.update({
      where: { id: created.id, organizationId },
      data: { activeVersionId: version.id, customClausesText: quote.customClausesText ?? null },
    })
    if (quote.selectedClauses.length > 0) {
      await tx.quoteSelectedClause.createMany({
        data: quote.selectedClauses.map((sc) => ({
          quoteId: created.id,
          clauseId: sc.clauseId,
          order: sc.order,
        })),
      })
    }
    return updatedCreated
  })

  if ('error' in newQuote) return newQuote
  return { id: newQuote.id }
}

export async function hardDeleteQuote(id: string, organizationId: string): Promise<boolean> {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId },
    include: {
      activeVersion: {
        include: {
          items: {
            include: {
              kit: { include: { items: true } },
            },
          },
          sections: {
            include: {
              items: {
                include: {
                  kit: { include: { items: true } },
                },
              },
            },
          },
        },
      },
      versions: { select: { id: true } },
      sale: {
        include: {
          installments: { select: { id: true } },
        },
      },
    },
  })
  if (!quote) return false

  await prisma.$transaction(async (tx) => {
    // Reverse sale + financial data
    if (quote.sale) {
      await lockSaleForUpdate(tx, quote.sale.id, organizationId)
      const work = await tx.work.findUnique({ where: { saleId: quote.sale.id }, select: { id: true } })
      if (work) {
        await tx.$queryRaw`SELECT id FROM "Work" WHERE id = ${work.id} FOR UPDATE`
        // A sale-backed work is operational evidence. Deleting its quote would
        // cascade the work and hide schedule, cost and customer decisions.
        throw Object.assign(new Error('WORK_HAS_RECORDS'), { code: 'WORK_HAS_RECORDS', statusCode: 409 })
      }
      const installmentIds = quote.sale.installments.map((i) => i.id)
      await tx.cashTransaction.deleteMany({ where: { installmentId: { in: installmentIds } } })
      await tx.installment.deleteMany({ where: { saleId: quote.sale.id } })
      await tx.sale.delete({ where: { id: quote.sale.id } })
    }

    // Restore stock if quote was accepted
    if (quote.status === 'ACCEPTED') {
      const productQtyMap = new Map<string, number>()
      const isMultiSection = (quote.activeVersion?.sections.length ?? 0) > 0
      const allItems = isMultiSection
        ? quote.activeVersion!.sections.flatMap((s) => s.items)
        : quote.activeVersion?.items ?? []

      for (const item of allItems) {
        if (item.productId) {
          productQtyMap.set(item.productId, addQuantities(productQtyMap.get(item.productId) ?? 0, item.quantity))
        } else if (item.kitId && item.kit) {
          for (const kitItem of item.kit.items) {
            productQtyMap.set(
              kitItem.productId,
              addQuantities(productQtyMap.get(kitItem.productId) ?? 0, multiplyQuantities(kitItem.quantity, item.quantity)),
            )
          }
        }
      }

      // Recorded outflows are authoritative even if a kit or quote version changed.
      // Busca pela coluna quoteId (indexada); as saídas antigas foram preenchidas pela migração.
      const outflows = await tx.stockMovement.findMany({ where: { type: 'OUTFLOW', quoteId: id, product: { organizationId } } })
      if (outflows.length) {
        productQtyMap.clear()
        for (const movement of outflows) productQtyMap.set(movement.productId, addQuantities(productQtyMap.get(movement.productId) ?? 0, movement.quantity))
      }
      for (const [productId, qty] of productQtyMap) {
        const updated = await adjustProductStock(tx, productId, organizationId, qty)
        if (updated !== 1) {
          throw new Error(`Product ${productId} does not belong to organization ${organizationId}`)
        }
        await tx.stockMovement.create({
          data: {
            productId,
            type: 'INFLOW',
            quantity: qty,
            reason: `Exclusão do orçamento #${quote.quoteNumber}`,
          },
        })
      }
    }

    // Break circular FK before deleting versions
    await tx.quote.update({ where: { id, organizationId }, data: { activeVersionId: null } })

    const versionIds = quote.versions.map((v) => v.id)
    await tx.quoteItem.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await tx.quoteSection.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await tx.quoteVersion.deleteMany({ where: { quoteId: id } })
    await tx.quoteSelectedClause.deleteMany({ where: { quoteId: id } })
    await tx.quote.delete({ where: { id, organizationId } })
  })

  return true
}

// A client acceptance recorded within the validity period keeps the deal valid:
// the owner may convert it into a sale later. Only the decision on the version
// that is still active counts, so accepting an old version never unlocks a new one.
async function wasAcceptedByClientInTime(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  quote: { id: string; status: string; activeVersionId: string | null; validUntil: Date | null },
): Promise<boolean> {
  if (quote.status !== 'CLIENT_ACCEPTED' || !quote.activeVersionId) return false
  const decision = await tx.quoteDecision.findUnique({
    where: { quoteId_versionId: { quoteId: quote.id, versionId: quote.activeVersionId } },
    select: { decision: true, decidedAt: true },
  })
  if (decision?.decision !== 'ACCEPTED') return false
  return quote.validUntil === null || businessDay(decision.decidedAt) <= quote.validUntil
}

export async function acceptQuote(id: string, organizationId: string, data: AcceptQuoteInput, actorUserId?: string | null) {
  const result = await prisma.$transaction(async (tx) => {
    if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }

    const quote = await tx.quote.findFirst({
      where: { id, organizationId },
      include: {
        activeVersion: {
          include: {
            items: {
              include: {
                kit: { include: { items: { include: { product: { select: { id: true, name: true } } } } } },
                product: { select: { id: true, name: true } },
              },
            },
            sections: {
              include: {
                items: {
                  include: {
                    kit: { include: { items: { include: { product: { select: { id: true, name: true } } } } } },
                    product: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    })
    if (!quote) return { error: 'NOT_FOUND' as const }
    if (quote.status === 'CANCELLED') return { error: 'QUOTE_CANCELLED' as const }
    if (quote.status === 'EXPIRED') return { error: 'QUOTE_EXPIRED' as const }
    if (isQuoteExpired(quote.validUntil) && !(await wasAcceptedByClientInTime(tx, quote))) {
      return { error: 'QUOTE_EXPIRED' as const }
    }
    if (quote.status === 'ACCEPTED') return { error: 'ALREADY_ACCEPTED' as const }
    if (!quote.activeVersion) return { error: 'NO_ACTIVE_VERSION' as const }

    if (data.applyCashDiscount && data.paymentType !== 'LUMP_SUM') {
      return { error: 'INVALID_CASH_DISCOUNT' as const }
    }
    const versionTotal = quote.activeVersion.total
    const total = data.applyCashDiscount ? applyCashDiscount(versionTotal, quote.cashDiscountPercent) : versionTotal
    const cashDiscountAmount = versionTotal - total
    const installments = data.installments ?? []
    if (data.downPayment > total) return { error: 'INVALID_DOWN_PAYMENT' as const }
    if (data.paymentType === 'LUMP_SUM' && installments.length > 0) {
      return { error: 'INVALID_INSTALLMENTS' as const }
    }
    if (data.paymentType === 'INSTALLMENTS' && installments.length === 0) {
      return { error: 'INVALID_INSTALLMENTS' as const }
    }
    if (
      data.paymentType === 'INSTALLMENTS' &&
      data.downPayment + installments.reduce((sum, installment) => sum + installment.amount, 0) !== total
    ) {
      return { error: 'INVALID_INSTALLMENTS_TOTAL' as const }
    }

    // Collect all items (flat for legacy, from sections for multi-section).
    const isMultiSection = quote.activeVersion.sections.length > 0
    const allItems = isMultiSection
      ? quote.activeVersion.sections.flatMap((s) => s.items)
      : quote.activeVersion.items

    // Build map of productId → quantity across direct and kit-expanded items.
    const productQtyMap = new Map<string, number>()
    for (const item of allItems) {
      if (item.productId && item.product) {
        productQtyMap.set(item.productId, addQuantities(productQtyMap.get(item.productId) ?? 0, item.quantity))
      } else if (item.kitId && item.kit) {
        for (const kitItem of item.kit.items) {
          productQtyMap.set(
            kitItem.productId,
            addQuantities(productQtyMap.get(kitItem.productId) ?? 0, multiplyQuantities(kitItem.quantity, item.quantity)),
          )
        }
      }
    }

    const sale = await tx.sale.create({
      data: {
        quoteId: id,
        paymentType: data.paymentType,
        downPayment: data.downPayment,
        total,
        cashDiscountAmount,
        ...(installments.length > 0
          ? {
              installments: {
                create: installments.map((inst) => ({
                  dueDate: new Date(inst.dueDate),
                  amount: inst.amount,
                })),
              },
            }
          : {}),
      },
    })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'SALE_CREATED',
      entityType: 'Sale',
      entityId: sale.id,
      metadata: { quoteId: id, paymentType: data.paymentType, total, versionTotal, cashDiscountAmount, cashDiscountPercent: data.applyCashDiscount ? quote.cashDiscountPercent : 0 },
    })
    const work = await tx.work.create({
      data: {
        organizationId,
        saleId: sale.id,
        clientId: quote.clientId,
        name: quote.name ?? `Obra #${quote.quoteNumber}`,
        status: 'PLANNING',
      },
    })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_CREATED',
      entityType: 'Work',
      entityId: work.id,
      metadata: { saleId: sale.id, quoteId: id },
    })
    await tx.quote.update({ where: { id, organizationId }, data: { status: 'ACCEPTED' } })

    for (const [productId, qty] of productQtyMap) {
      const updated = await adjustProductStock(tx, productId, organizationId, -qty)
      if (updated === 0) {
        throw new Error(`Product ${productId} does not belong to organization ${organizationId}`)
      }
      await tx.stockMovement.create({
        data: {
          productId,
          type: 'OUTFLOW',
          quantity: qty,
          reason: `Aprovação do orçamento ${id}`,
          quoteId: id,
        },
      })
    }

    return { productIds: [...productQtyMap.keys()] }
  })

  if (!('productIds' in result)) return result

  const updatedQuote = await prisma.quote.findUnique({
    where: { id, organizationId },
    include: quoteDetailInclude,
  })

  const stockWarnings: StockWarning[] = []
  const productIds = result.productIds ?? []
  if (productIds.length > 0) {
    const updatedProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, organizationId },
      select: { id: true, name: true, stockQty: true, minStock: true },
    })
    for (const p of updatedProducts) {
      if (p.stockQty < 0 || (p.minStock !== null && p.stockQty < p.minStock)) {
        stockWarnings.push({
          productId: p.id,
          productName: p.name,
          stockQty: p.stockQty,
          minStock: p.minStock,
        })
      }
    }
  }

  return { quote: updatedQuote, stockWarnings }
}

export async function shareQuote(id: string, organizationId: string) {
  return prisma.$transaction(async (tx) => {
    if (!(await lockQuoteForUpdate(tx, id))) return { error: 'NOT_FOUND' as const }

    const quote = await tx.quote.findFirst({
      where: { id, organizationId, isActive: true },
      select: { ...publicShareSelect, publicToken: true },
    })
    if (!quote) return { error: 'NOT_FOUND' as const }
    if (!quote.activeVersion) return { error: 'NO_ACTIVE_VERSION' as const }

    const { publicToken, ...publicQuote } = quote
    const snapshot = serializePublicSnapshot(publicQuote, quote.activeVersion)

    if (publicToken && (quote.status === 'SENT' || quote.status === 'VIEWED')) {
      const currentLink = await tx.quotePublicLink.findFirst({
        where: {
          quoteId: id,
          versionId: quote.activeVersion.id,
          tokenHash: hashPublicToken(publicToken),
          revokedAt: null,
        },
        select: { id: true, snapshot: true },
      })
      if (currentLink) {
        if (!currentLink.snapshot) {
          await tx.quotePublicLink.update({
            where: { id: currentLink.id },
            data: { snapshot },
          })
        }
        return { publicToken, versionId: quote.activeVersion.id }
      }
    }

    if (isQuoteLocked(quote.status) || quote.status === 'EXPIRED') {
      return { error: 'QUOTE_NOT_SHAREABLE' as const }
    }

    await revokePublicLinks(tx, id)
    const token = createPublicToken()
    await tx.quotePublicLink.create({
      data: {
        quoteId: id,
        versionId: quote.activeVersion.id,
        tokenHash: hashPublicToken(token),
        snapshot,
      },
    })
    await tx.quote.update({
      where: { id, organizationId },
      data: { publicToken: token, status: 'SENT' },
    })
    return { publicToken: token, versionId: quote.activeVersion.id }
  })
}

/** Records that the company nudged the client, which silences the Radar alert for a few days. */
export async function recordFollowUp(id: string, organizationId: string) {
  const { count } = await prisma.quote.updateMany({
    where: { id, organizationId, isActive: true, status: { in: ['SENT', 'VIEWED'] } },
    data: { lastFollowUpAt: new Date() },
  })
  if (count) return { ok: true as const }
  const exists = await prisma.quote.findFirst({ where: { id, organizationId, isActive: true }, select: { id: true } })
  return { error: exists ? 'QUOTE_NOT_AWAITING' as const : 'NOT_FOUND' as const }
}
