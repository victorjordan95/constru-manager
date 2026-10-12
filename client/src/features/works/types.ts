import type { WorkStageStatus, WorkStatus } from './works.utils'

export type { WorkStageStatus, WorkStatus }

export type ResponsibleUser = { id: string; email: string } | null
export type WorkFileCategory = 'CONTRACT' | 'PROJECT' | 'RECEIPT' | 'PHOTO' | 'INVOICE' | 'OTHER'

export interface WorkStage {
  id: string
  name: string
  order: number
  status: WorkStageStatus
  dueDate: string | null
  completedAt: string | null
  responsibleUser: ResponsibleUser
  overdue: boolean
}

export interface NextWorkStage {
  id: string | null
  name: string
  order: number
  status: WorkStageStatus
  dueDate: string | null
  overdue: boolean
}

export interface WorkListItem {
  id: string
  code: string
  propertyType: string | null
  areaM2: number | null
  description: string | null
  name: string
  address: string | null
  status: WorkStatus
  plannedStartAt: string | null
  plannedEndAt: string | null
  responsibleUser: ResponsibleUser
  clientId: string | null
  clientName: string
  quoteNumber: number | null
  saleId: string | null
  total: number | null
  paidAmount: number
  progress: number
  /** Active stages by state (cancelled excluded), for the list's per-stage courses. */
  stageCounts: { done: number; doing: number; planned: number }
  overdue: boolean
  nextStage: NextWorkStage | null
}

export interface WorkNote {
  id: string
  body: string
  authorUser: ResponsibleUser
  createdAt: string
}

export interface WorkFile {
  id: string
  originalName: string
  category: WorkFileCategory
  description: string | null
  mimeType: string
  sizeBytes: number
  uploadedByUser: ResponsibleUser
  createdAt: string
  downloadUrl: string
  shareToken: string
  clientVisible: boolean
  diaryEntryId?: string | null
}

export interface WorkDiaryEntry {
  id: string
  body: string
  happenedAt: string
  authorUser: ResponsibleUser
  createdAt: string
  clientVisible: boolean
  files: WorkFile[]
}

export interface WorkHistoryEvent {
  id: string
  action: string
  entityType: string
  entityId: string
  metadata: unknown
  actorUser: ResponsibleUser
  createdAt: string
}

export interface WorkDetail extends WorkListItem {
  stages: WorkStage[]
  notes: WorkNote[]
  files: WorkFile[]
  diaryEntries: WorkDiaryEntry[]
  history: WorkHistoryEvent[]
}

export interface WorkTemplateStage {
  id: string
  name: string
  order: number
  defaultDays: number | null
}

export interface WorkTemplate {
  id: string
  name: string
  isActive: boolean
  stages: WorkTemplateStage[]
}

export interface WorkUser {
  id: string
  email: string
}

export interface UpdateWorkPayload {
  clientId?: string | null
  propertyType?: string | null
  areaM2?: number | null
  description?: string | null
  name: string
  address: string | null
  responsibleUserId: string | null
  plannedStartAt: string | null
  plannedEndAt: string | null
  status: WorkStatus
}

export interface CreateStagePayload {
  name: string
  responsibleUserId?: string | null
  dueDate?: string | null
}

export interface UpdateStagePayload {
  name: string
  responsibleUserId: string | null
  dueDate: string | null
  status: WorkStageStatus
}

export interface TemplatePayload {
  name: string
  stages: Array<{ name: string; defaultDays: number | null }>
}
