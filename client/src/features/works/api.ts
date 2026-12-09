import { api } from '@/lib/axios'
import { compressImage, compressImages } from '@/lib/compressImage'
import type {
  CreateStagePayload,
  WorkDiaryEntry,
  WorkFile,
  WorkFileCategory,
  TemplatePayload,
  UpdateStagePayload,
  UpdateWorkPayload,
  WorkDetail,
  WorkListItem,
  WorkTemplate,
  WorkUser,
} from './types'
import type { WorkStatus } from './works.utils'

export async function listWorks(filters: { status?: WorkStatus; search?: string } = {}): Promise<WorkListItem[]> {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  const query = params.toString()
  const { data } = await api.get<WorkListItem[]>(`/works${query ? `?${query}` : ''}`)
  return data
}

export async function getWork(id: string): Promise<WorkDetail> {
  const { data } = await api.get<WorkDetail>(`/works/${id}`)
  return data
}

export async function createWork(payload: UpdateWorkPayload): Promise<WorkDetail> {
  return (await api.post<WorkDetail>('/works', payload)).data
}

export async function updateWork(id: string, payload: UpdateWorkPayload): Promise<WorkDetail> {
  const { data } = await api.put<WorkDetail>(`/works/${id}`, payload)
  return data
}

export async function createStage(workId: string, payload: CreateStagePayload): Promise<WorkDetail['stages'][number]> {
  const { data } = await api.post<WorkDetail['stages'][number]>(`/works/${workId}/stages`, payload)
  return data
}

export async function updateStage(workId: string, stageId: string, payload: UpdateStagePayload): Promise<WorkDetail['stages'][number]> {
  const { data } = await api.patch<WorkDetail['stages'][number]>(`/works/${workId}/stages/${stageId}`, payload)
  return data
}

export async function reorderStages(workId: string, stageIds: string[]): Promise<void> {
  await api.patch(`/works/${workId}/stages/reorder`, { stageIds })
}

export async function deleteStage(workId: string, stageId: string): Promise<void> {
  await api.delete(`/works/${workId}/stages/${stageId}`)
}

export async function applyTemplate(workId: string, templateId: string): Promise<void> {
  await api.post(`/works/${workId}/templates/${templateId}/apply`)
}

export async function addWorkNote(workId: string, body: string): Promise<WorkDetail['notes'][number]> {
  const { data } = await api.post<WorkDetail['notes'][number]>(`/works/${workId}/notes`, { body })
  return data
}

export async function listWorkFiles(workId: string, filters: { category?: WorkFileCategory; search?: string } = {}): Promise<WorkFile[]> {
  const params = new URLSearchParams()
  if (filters.category) params.set('category', filters.category)
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  const query = params.toString()
  const { data } = await api.get<WorkFile[]>(`/works/${workId}/files${query ? `?${query}` : ''}`)
  return data
}

export async function uploadWorkFile(workId: string, file: File, category: WorkFileCategory, description: string): Promise<WorkFile> {
  const formData = new FormData()
  formData.append('file', await compressImage(file))
  formData.append('category', category)
  if (description.trim()) formData.append('description', description.trim())
  const { data } = await api.post<WorkFile>(`/works/${workId}/files`, formData)
  return data
}

export async function deleteWorkFile(workId: string, fileId: string): Promise<void> {
  await api.delete(`/works/${workId}/files/${fileId}`)
}

export async function revokeFileLink(workId: string, fileId: string): Promise<{ id: string; shareToken: string }> {
  const { data } = await api.post<{ id: string; shareToken: string }>(`/works/${workId}/files/${fileId}/revoke-link`)
  return data
}

export async function listWorkDiary(workId: string): Promise<WorkDiaryEntry[]> {
  const { data } = await api.get<WorkDiaryEntry[]>(`/works/${workId}/diary`)
  return data
}

export async function createWorkDiary(workId: string, body: string, happenedAt: string, photos: File[]): Promise<WorkDiaryEntry> {
  const formData = new FormData()
  formData.append('body', body)
  formData.append('happenedAt', happenedAt)
  const compressed = await compressImages(photos)
  compressed.forEach((photo) => formData.append('photos', photo))
  const { data } = await api.post<WorkDiaryEntry>(`/works/${workId}/diary`, formData)
  return data
}

export async function listTemplates(): Promise<WorkTemplate[]> {
  const { data } = await api.get<WorkTemplate[]>('/works/templates')
  return data
}

export async function listWorkUsers(): Promise<WorkUser[]> {
  const { data } = await api.get<WorkUser[]>('/works/people')
  return data
}

export async function createTemplate(payload: TemplatePayload): Promise<WorkTemplate> {
  const { data } = await api.post<WorkTemplate>('/works/templates', payload)
  return data
}

export async function updateTemplate(id: string, payload: TemplatePayload): Promise<WorkTemplate> {
  const { data } = await api.put<WorkTemplate>(`/works/templates/${id}`, payload)
  return data
}

export async function deactivateTemplate(id: string): Promise<void> {
  await api.delete(`/works/templates/${id}`)
}

export async function linkWorkCostReceipt(workId: string, costId: string, receiptFileId: string) {
  return (await api.patch<{ id: string; receiptFileId: string }>(`/works/${workId}/costs/${costId}/receipt`, { receiptFileId })).data
}
