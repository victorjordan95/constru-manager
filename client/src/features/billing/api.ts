import { api } from '@/lib/axios'
import type { TrialSummary } from './trialSummaryState'

export async function signup(data: {
  companyName: string
  email: string
  password: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
}): Promise<{ checkoutUrl: string }> {
  const res = await api.post('/auth/signup', data)
  return res.data
}

export async function getBillingPortalUrl(): Promise<{ portalUrl: string }> {
  const res = await api.post('/billing/portal')
  return res.data
}

/** Cache-Control: no-store on the server; scope comes from the token, no org id to send. */
export async function getTrialSummary(): Promise<TrialSummary> {
  const res = await api.get('/organizations/current/trial-summary')
  return res.data
}

/** Finish a signup whose Stripe checkout was closed before paying. */
export async function getResumeCheckoutUrl(): Promise<{ checkoutUrl: string }> {
  const res = await api.post('/billing/checkout')
  return res.data
}

/** True when the organization never got a subscription (signup checkout abandoned). */
export function needsCheckout(subscriptionStatus: string | null | undefined): boolean {
  return !subscriptionStatus
}

/**
 * Where the "assinatura necessária" button sends an admin. A company that never
 * subscribed has nothing in the billing portal, so it goes back to checkout. If
 * the server says a subscription already exists (paid in the meantime), the
 * portal is the right place.
 */
export async function subscriptionActionUrl(
  subscriptionStatus: string | null | undefined,
  deps: { checkout: () => Promise<{ checkoutUrl: string }>; portal: () => Promise<{ portalUrl: string }> } = {
    checkout: getResumeCheckoutUrl,
    portal: getBillingPortalUrl,
  },
): Promise<string> {
  if (needsCheckout(subscriptionStatus)) {
    try {
      return (await deps.checkout()).checkoutUrl
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } }).response?.data?.code
      if (code !== 'SUBSCRIPTION_EXISTS') throw err
    }
  }
  return (await deps.portal()).portalUrl
}
