import { api } from '@/lib/axios'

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
