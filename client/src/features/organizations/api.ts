import { api } from '@/lib/axios'
import { compressImage } from '@/lib/compressImage'
import type { Organization, CurrentOrganization, UpdateOrgSettingsPayload, SignupFunnelData, ActivationData } from './types'

export async function listOrganizations(): Promise<Organization[]> {
  const { data } = await api.get<Organization[]>('/organizations')
  return data
}

export async function getSignupFunnel(days: number): Promise<SignupFunnelData> {
  const { data } = await api.get<SignupFunnelData>('/organizations/funnel', { params: { days } })
  return data
}

export async function getActivation(weeks: number): Promise<ActivationData> {
  const { data } = await api.get<ActivationData>('/organizations/activation', { params: { weeks } })
  return data
}

export async function createOrganization(name: string): Promise<Organization> {
  const { data } = await api.post<Organization>('/organizations', { name })
  return data
}

export async function createAdminForOrg(orgId: string, email: string, password: string): Promise<void> {
  await api.post(`/organizations/${orgId}/admin`, { email, password })
}

export async function getCurrentOrganization(): Promise<CurrentOrganization> {
  const { data } = await api.get<CurrentOrganization>('/organizations/current')
  return data
}

export async function updateOrgSettings(payload: UpdateOrgSettingsPayload): Promise<CurrentOrganization> {
  const { data } = await api.patch<CurrentOrganization>('/organizations/current/settings', payload)
  return data
}

export async function uploadOrgLogo(id: string, file: File): Promise<{ logoUrl: string }> {
  const formData = new FormData()
  formData.append('logo', await compressImage(file))
  const { data } = await api.post<{ logoUrl: string }>(`/organizations/${id}/logo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}
