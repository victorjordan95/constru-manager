export type QuoteStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'SENT'
  | 'VIEWED'
  | 'CLIENT_ACCEPTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'NO_RESPONSE'
  | 'EXPIRED'
  | 'CANCELLED'

// ─── List shape ───────────────────────────────────────────────────────────────

export interface QuoteListItem {
  id: string
  quoteNumber: number
  name: string | null
  status: QuoteStatus
  cashDiscountPercent: number
  createdAt: string
  updatedAt: string
  client: { id: string; name: string }
  activeVersion: {
    id: string
    version: number
    subtotal: number
    laborCost: number
    discount: number
    total: number
    createdAt: string
  } | null
  sale: { total: number; cashDiscountAmount: number } | null
}

// ─── Detail shape ─────────────────────────────────────────────────────────────

export interface QuoteItem {
  id: string
  quantity: number
  unitPrice: number
  lineTotal: number
  productId: string | null
  kitId: string | null
  product: { id: string; name: string; unit: string | null; basePrice: number } | null
  kit: { id: string; name: string } | null
}

export interface QuoteSection {
  id: string
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: QuoteItem[]
}

export interface QuoteVersion {
  id: string
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: QuoteItem[]
  sections: QuoteSection[]
}

export interface Installment {
  id: string
  dueDate: string
  amount: number
  status: 'PENDING' | 'PAID' | 'OVERDUE'
  paidAt: string | null
}

export interface Sale {
  id: string
  paymentType: 'LUMP_SUM' | 'INSTALLMENTS'
  downPayment: number
  total: number
  cashDiscountAmount: number
  installments: Installment[]
}

export interface Quote {
  id: string
  quoteNumber: number
  name: string | null
  serviceType: string | null
  cashDiscountPercent: number
  maxInstallments: number
  validUntil: string | null
  status: QuoteStatus
  createdAt: string
  updatedAt: string
  publicToken: string | null
  lastFollowUpAt?: string | null
  publicLinks?: Array<{ sentAt: string; firstViewedAt: string | null; lastViewedAt: string | null }>
  client: { id: string; name: string; phone: string | null }
  activeVersion: QuoteVersion | null
  versions: QuoteVersion[]
  sale: Sale | null
  selectedClauses: Array<{
    id: string
    order: number
    clause: { id: string; title: string; body: string; order: number }
  }>
  customClausesText: string | null
  decisions: QuoteDecision[]
}

// ─── Request payloads ─────────────────────────────────────────────────────────

export interface QuoteItemPayload {
  productId?: string
  kitId?: string
  quantity: number
}

export interface SectionPayload {
  name: string
  laborCost: number
  items: QuoteItemPayload[]
}

export interface CreateQuotePayload {
  name?: string
  clientId: string
  sections: SectionPayload[]
  discount: number
  serviceType?: string
  cashDiscountPercent: number
  maxInstallments: number
  validUntil?: string
  selectedClauseIds: string[]
  customClausesText?: string
}

export interface AddVersionPayload {
  sections?: SectionPayload[]
  items?: QuoteItemPayload[]
  laborCost?: number
  discount: number
}

export interface UpdateStatusPayload {
  status: Exclude<QuoteStatus, 'DRAFT' | 'ACCEPTED' | 'CLIENT_ACCEPTED'>
}



export interface InstallmentPayload {
  dueDate: string
  amount: number
}

export interface AcceptQuotePayload {
  paymentType: 'LUMP_SUM' | 'INSTALLMENTS'
  downPayment: number
  applyCashDiscount: boolean
  installments?: InstallmentPayload[]
}

export interface StockWarning {
  productId: string
  productName: string
  stockQty: number
  minStock: number | null
}

export interface AcceptQuoteResponse {
  quote: Quote
  stockWarnings: StockWarning[]
}

export interface UpdateClausesPayload {
  clauseIds: string[]
  customClausesText?: string
}

export interface ShareQuoteResponse {
  publicToken: string
  versionId: string
}

export type PublicDecision = 'ACCEPTED' | 'REJECTED'

export interface QuoteDecision {
  id: string
  versionId: string
  decision: PublicDecision
  reason: string | null
  source: string
  decidedAt: string
}

// ─── Public quote shape ──────────────────────────────────────────────────────

export interface PublicQuoteItem {
  quantity: number
  unitPrice: number
  lineTotal: number
  product: { name: string; unit: string | null } | null
  kit: { name: string } | null
}

export interface PublicQuoteSection {
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: PublicQuoteItem[]
}

export interface PublicQuoteVersion {
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: PublicQuoteItem[]
  sections: PublicQuoteSection[]
}

export interface PublicQuote {
  quoteNumber: number
  name: string | null
  serviceType: string | null
  cashDiscountPercent: number
  maxInstallments: number
  validUntil: string | null
  status: QuoteStatus
  createdAt: string
  customClausesText: string | null
  client: { name: string }
  organization: {
    name: string
    logoUrl: string | null
    address: string | null
    email: string | null
    phone: string | null
  } | null
  activeVersion: PublicQuoteVersion | null
  selectedClauses: Array<{
    order: number
    clause: { title: string; body: string; order: number }
  }>
}

export interface RejectQuotePayload {
  reason?: string
}

export interface PublicDecisionResponse {
  ok: true
  status: 'CLIENT_ACCEPTED' | 'REJECTED'
  decisionAt: string
}
