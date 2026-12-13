import { invalidatePending } from '@/features/pending/invalidation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listQuotes,
  getQuote,
  createQuote,
  addVersion,
  updateStatus,
  acceptQuote,
  duplicateQuote,
  deleteQuote,
  updateQuoteName,
  updateQuoteClauses,
  shareQuote,
  recordFollowUp,
} from './api'
import type {
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  UpdateClausesPayload,
} from './types'


export function useQuotes(options?: { enabled?: boolean }) {
  return useQuery({ queryKey: ['quotes'], queryFn: listQuotes, enabled: options?.enabled ?? true })
}

export function useQuote(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['quotes', id],
    queryFn: () => getQuote(id),
    enabled: (options?.enabled ?? true) && Boolean(id),
  })
}

export function useCreateQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateQuotePayload) => createQuote(payload),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['quotes'] }) },
  })
}

export function useAddVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AddVersionPayload }) =>
      addVersion(id, payload),
    onSuccess: (_data, { id }) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
      void qc.invalidateQueries({ queryKey: ['quotes'] })
    },
  })
}

export function useUpdateStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateStatusPayload }) =>
      updateStatus(id, payload),
    onSuccess: (_data, { id }) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
      void qc.invalidateQueries({ queryKey: ['quotes'] })
    },
  })
}

export function useAcceptQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AcceptQuotePayload }) =>
      acceptQuote(id, payload),
    onSuccess: (_data, { id }) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
      void qc.invalidateQueries({ queryKey: ['quotes'] })
      void qc.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

export function useDuplicateQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => duplicateQuote(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['quotes'] }) },
  })
}

export function useDeleteQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteQuote(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['quotes'] }) },
  })
}

export function useUpdateQuoteName() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string | null }) => updateQuoteName(id, name),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['quotes'] }) },
  })
}

export function useUpdateQuoteClauses() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateClausesPayload }) =>
      updateQuoteClauses(id, payload),
    onSuccess: (_data, { id }) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
    },
  })
}

export function useShareQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => shareQuote(id),
    onSuccess: (_data, id) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
    },
  })
}

export function useRecordFollowUp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => recordFollowUp(id),
    onSuccess: (_data, id) => {
      void invalidatePending(qc)
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
    },
  })
}
