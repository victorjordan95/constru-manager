import { api } from '@/lib/axios'
import type {
  QuoteListItem,
  Quote,
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  AcceptQuoteResponse,
  UpdateClausesPayload,
  ShareQuoteResponse,
} from './types'

export async function listQuotes(): Promise<QuoteListItem[]> {
  const { data } = await api.get<QuoteListItem[]>('/quotes')
  return data
}

export async function getQuote(id: string): Promise<Quote> {
  const { data } = await api.get<Quote>(`/quotes/${id}`)
  return data
}

export async function createQuote(payload: CreateQuotePayload): Promise<Quote> {
  const { data } = await api.post<Quote>('/quotes', payload)
  return data
}

export async function addVersion(id: string, payload: AddVersionPayload): Promise<Quote> {
  const { data } = await api.post<Quote>(`/quotes/${id}/versions`, payload)
  return data
}

export async function updateStatus(id: string, payload: UpdateStatusPayload): Promise<Quote> {
  const { data } = await api.patch<Quote>(`/quotes/${id}/status`, payload)
  return data
}

export async function acceptQuote(id: string, payload: AcceptQuotePayload): Promise<AcceptQuoteResponse> {
  const { data } = await api.post<AcceptQuoteResponse>(`/quotes/${id}/accept`, payload)
  return data
}

export async function recordFollowUp(id: string): Promise<void> {
  await api.post(`/quotes/${id}/follow-up`)
}

export async function duplicateQuote(id: string): Promise<{ id: string }> {
  const { data } = await api.post<{ id: string }>(`/quotes/${id}/duplicate`)
  return data
}

export async function deleteQuote(id: string): Promise<void> {
  await api.delete(`/quotes/${id}`)
}

export async function updateQuoteName(id: string, name: string | null): Promise<{ id: string; name: string | null }> {
  const { data } = await api.patch<{ id: string; name: string | null }>(`/quotes/${id}/name`, { name })
  return data
}

export async function updateQuoteClauses(id: string, payload: UpdateClausesPayload): Promise<Quote> {
  const { data } = await api.put<Quote>(`/quotes/${id}/clauses`, payload)
  return data
}

export async function shareQuote(id: string): Promise<ShareQuoteResponse> {
  const { data } = await api.post<ShareQuoteResponse>(`/quotes/${id}/share`)
  return data
}

export type QuotePix = { configured: boolean; items: Array<{ kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; payload: string }> }

export async function getQuotePix(id: string): Promise<QuotePix> {
  const { data } = await api.get<QuotePix>(`/quotes/${id}/pix`)
  return data
}
