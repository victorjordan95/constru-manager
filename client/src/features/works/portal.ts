import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/axios'

export type PortalStatus = { active: false } | { active: true; showFinancial: boolean; createdAt: string; lastViewedAt: string | null }

export function portalUrl(token: string, origin = window.location.origin): string {
  return `${origin}/acompanhar/${token}`
}

export function portalShareWhatsAppUrl(input: { companyName: string; workName: string; url: string }): string {
  const text = `Olá! Acompanhe a obra ${input.workName} pela ${input.companyName}: etapas, fotos e pagamentos neste link:\n${input.url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function revokeFileLinkConfirmMessage(originalName: string): string {
  return `Os links já enviados de "${originalName}" (inclusive em relatórios PDF) deixarão de funcionar. O próximo relatório vai sair com um link novo. Revogar o link atual?`
}

export function countVisible(work: { files: Array<{ clientVisible: boolean; diaryEntryId?: string | null }>; diaryEntries: Array<{ clientVisible: boolean }> }) {
  return {
    entries: work.diaryEntries.filter((entry) => entry.clientVisible).length,
    documents: work.files.filter((file) => file.clientVisible && !file.diaryEntryId).length,
  }
}

const statusKey = (workId: string) => ['works', workId, 'portal'] as const

export function usePortalStatus(workId: string) {
  return useQuery({ queryKey: statusKey(workId), queryFn: async () => (await api.get<PortalStatus>(`/works/${workId}/portal`)).data })
}
export function useCreatePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (workId: string) => (await api.post<{ token: string }>(`/works/${workId}/portal`)).data,
    onSuccess: (_d, workId) => qc.invalidateQueries({ queryKey: statusKey(workId) }),
  })
}
export function useUpdatePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, showFinancial }: { workId: string; showFinancial: boolean }) => (await api.patch(`/works/${workId}/portal`, { showFinancial })).data,
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: statusKey(v.workId) }),
  })
}
export function useRevokePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (workId: string) => { await api.delete(`/works/${workId}/portal`) },
    onSuccess: (_d, workId) => qc.invalidateQueries({ queryKey: statusKey(workId) }),
  })
}
export function useSetDiaryVisibility() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, entryId, clientVisible }: { workId: string; entryId: string; clientVisible: boolean }) => (await api.patch(`/works/${workId}/diary/${entryId}`, { clientVisible })).data,
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['works', v.workId] }),
  })
}
export function useSetFileVisibility() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, fileId, clientVisible }: { workId: string; fileId: string; clientVisible: boolean }) => (await api.patch(`/works/${workId}/files/${fileId}`, { clientVisible })).data,
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['works', v.workId] }),
  })
}
