export interface Organization {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  logoUrl?: string | null
}

export type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'
export interface PixSettings { pixKeyType: PixKeyType; pixKey: string; pixMerchantName: string; pixMerchantCity: string }

export interface CurrentOrganization {
  id: string
  name: string
  logoUrl: string | null
  address: string | null
  email: string | null
  phone: string | null
  nextQuoteNumber: number
  pixKeyType: PixKeyType | null
  pixKey: string | null
  pixMerchantName: string | null
  pixMerchantCity: string | null
}

export interface UpdateOrgSettingsPayload {
  name?: string
  address?: string
  email?: string
  phone?: string
  nextQuoteNumber?: number
  pix?: PixSettings | null
}

export type FunnelCounts = { signups: number; trialStarted: number; firstWork: number; firstQuote: number; sentQuote: number; secondUser: number; paying: number }
export type SignupFunnelData = { days: number; total: FunnelCounts; sources: Array<FunnelCounts & { source: string }> }
export type ActivationCohort = {
  week: string; signups: number; firstWork: number; sentQuote: number; secondUser: number; paying: number
  trialComplete: boolean; medianHoursToFirstWork: number | null; medianHoursToFirstSentQuote: number | null
}
export type ActivationData = {
  weeks: number; timezone: string; cohorts: ActivationCohort[]
  excluded: { testAccounts: number }; notMeasured: Record<string, string>; limitations: string[]
}
