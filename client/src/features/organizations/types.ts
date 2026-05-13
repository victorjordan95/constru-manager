export interface Organization {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  logoUrl?: string | null
}

export interface CurrentOrganization {
  id: string
  name: string
  logoUrl: string | null
  address: string | null
  email: string | null
  phone: string | null
  nextQuoteNumber: number
}

export interface UpdateOrgSettingsPayload {
  address?: string
  email?: string
  phone?: string
  nextQuoteNumber?: number
}
