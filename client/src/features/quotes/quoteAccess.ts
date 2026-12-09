import type { QuoteStatus } from './types'

const NEVER_ACCEPTABLE: QuoteStatus[] = ['ACCEPTED', 'CANCELLED', 'EXPIRED', 'DRAFT']

/**
 * Whether the "Aceitar" (convert to sale) action should be available.
 * A quote already accepted by the client (CLIENT_ACCEPTED) still needs this action to
 * actually create the sale/payment plan — including when it became overdue in the meantime,
 * since the server now allows converting an overdue quote.
 */
export function canAcceptQuote(status: QuoteStatus, isAdmin: boolean, hasActiveVersion: boolean): boolean {
  return isAdmin && hasActiveVersion && !NEVER_ACCEPTABLE.includes(status)
}
