import axios from 'axios'
import { config } from '@/config/env'
import type { PublicDecisionResponse, PublicQuote, RejectQuotePayload } from '@/features/quotes/types'
import { reportUnreachableApi } from './rollbar'

export const publicApi = axios.create({
  baseURL: config.apiBaseUrl,
})
publicApi.interceptors.response.use((r) => r, reportUnreachableApi)

export async function getPublicQuote(token: string): Promise<PublicQuote> {
  const { data } = await publicApi.get<PublicQuote>(`/public/quotes/${encodeURIComponent(token)}`)
  return data
}

export async function acceptPublicQuote(token: string): Promise<PublicDecisionResponse> {
  const { data } = await publicApi.post<PublicDecisionResponse>(`/public/quotes/${encodeURIComponent(token)}/accept`)
  return data
}

export async function rejectPublicQuote(token: string, payload: RejectQuotePayload): Promise<PublicDecisionResponse> {
  const { data } = await publicApi.post<PublicDecisionResponse>(`/public/quotes/${encodeURIComponent(token)}/reject`, payload)
  return data
}

// One click from the trial e-mail footer: stop the trial e-mails for this account.
export async function unsubscribeTrialEmails(o: string, t: string): Promise<void> {
  await publicApi.post('/public/trial-emails/unsubscribe', { o, t })
}
