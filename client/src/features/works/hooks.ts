import { invalidatePending } from '@/features/pending/invalidation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addWorkNote,
  createWork,
  applyTemplate,
  createWorkDiary,
  createStage,
  createTemplate,
  deactivateTemplate,
  deleteStage,
  deleteWorkFile,
  getWork,
  revokeFileLink,
  uploadWorkFile,
  listTemplates,
  listWorks,
  listWorkUsers,
  reorderStages,
  updateStage,
  updateTemplate,
  updateWork,
} from './api'
import type {
  CreateStagePayload,
  WorkFileCategory,
  TemplatePayload,
  UpdateStagePayload,
  UpdateWorkPayload,
} from './types'
import type { WorkStatus } from './works.utils'

export function useWorks(filters: { status?: WorkStatus; search?: string } = {}) {
  return useQuery({
    queryKey: ['works', filters.status ?? '', filters.search ?? ''],
    queryFn: () => listWorks(filters),
  })
}

export function useWork(id: string) {
  return useQuery({ queryKey: ['works', id], queryFn: () => getWork(id), enabled: Boolean(id) })
}

export function useCreateWork() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: createWork, onSuccess: () => invalidateWorkQueries(queryClient) })
}

function invalidateWorkQueries(queryClient: ReturnType<typeof useQueryClient>, id?: string) {
  void invalidatePending(queryClient)
  void queryClient.invalidateQueries({ queryKey: ['works'] })
  if (id) void queryClient.invalidateQueries({ queryKey: ['works', id] })
}

export function useUpdateWork() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateWorkPayload }) => updateWork(id, payload),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useCreateStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateStagePayload }) => createStage(id, payload),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useUpdateStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, stageId, payload }: { id: string; stageId: string; payload: UpdateStagePayload }) => updateStage(id, stageId, payload),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useReorderStages() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, stageIds }: { id: string; stageIds: string[] }) => reorderStages(id, stageIds),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useDeleteStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, stageId }: { id: string; stageId: string }) => deleteStage(id, stageId),
    onSuccess: (_data, variables) => {
      invalidateWorkQueries(queryClient, variables.id)
      void queryClient.invalidateQueries({ queryKey: ['work-costs', variables.id] })
    },
  })
}

export function useApplyTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, templateId }: { id: string; templateId: string }) => applyTemplate(id, templateId),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useAddWorkNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => addWorkNote(id, body),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useUploadWorkFile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, file, category, description }: { id: string; file: File; category: WorkFileCategory; description: string }) => uploadWorkFile(id, file, category, description),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useDeleteWorkFile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, fileId }: { id: string; fileId: string }) => deleteWorkFile(id, fileId),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useRevokeFileLink() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, fileId }: { id: string; fileId: string }) => revokeFileLink(id, fileId),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useCreateWorkDiary() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body, happenedAt, photos }: { id: string; body: string; happenedAt: string; photos: File[] }) => createWorkDiary(id, body, happenedAt, photos),
    onSuccess: (_data, variables) => invalidateWorkQueries(queryClient, variables.id),
  })
}

export function useWorkTemplates(options?: { enabled?: boolean }) {
  return useQuery({ queryKey: ['works', 'templates'], queryFn: listTemplates, enabled: options?.enabled ?? true })
}

export function useWorkUsers() {
  return useQuery({ queryKey: ['works', 'people'], queryFn: listWorkUsers })
}

export function useCreateTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TemplatePayload) => createTemplate(payload),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['works', 'templates'] }) },
  })
}

export function useUpdateTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TemplatePayload }) => updateTemplate(id, payload),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['works', 'templates'] }) },
  })
}

export function useDeactivateTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deactivateTemplate(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['works', 'templates'] }) },
  })
}
