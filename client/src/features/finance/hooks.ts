import { invalidatePending } from '@/features/pending/invalidation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFinanceSummary,
  updateBalance,
  payInstallment,
  payExpenseLog,
  getCashflow,
  getOverdueInstallments,
  getUpcomingInstallments,
  getDRE,
  recordInstallmentPayment,
  recordSalePayment,
  getReceivables,
} from './api';
import type { PaymentInput } from './types';

export function useFinanceSummary(month: number, year: number) {
  return useQuery({
    queryKey: ['finance', 'summary', month, year],
    queryFn: () => getFinanceSummary(month, year),
  });
}

export function useFinanceCashflow(months = 6) {
  return useQuery({
    queryKey: ['finance', 'cashflow', months],
    queryFn: () => getCashflow(months),
  });
}

export function useOverdueInstallments(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['finance', 'overdue'],
    queryFn: getOverdueInstallments,
    enabled: options?.enabled ?? true,
  });
}

export function useUpcomingInstallments(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['finance', 'upcoming'],
    queryFn: getUpcomingInstallments,
    enabled: options?.enabled ?? true,
  });
}

export function useUpdateOpeningBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (openingBalance: number) => updateBalance(openingBalance),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'summary'] }),
  });
}

export function usePayInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payInstallment(id),
    onSuccess: () => {
      void invalidatePending(qc);
      void qc.invalidateQueries({ queryKey: ['finance'] });
      void qc.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function usePayExpenseLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payExpenseLog(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance'] }),
  });
}

export function useRecordInstallmentPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentInput }) => recordInstallmentPayment(id, input),
    onSuccess: () => {
      void invalidatePending(qc);
      void qc.invalidateQueries({ queryKey: ['finance'] });
      void qc.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useRecordSalePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentInput }) => recordSalePayment(id, input),
    onSuccess: () => {
      void invalidatePending(qc);
      void qc.invalidateQueries({ queryKey: ['finance'] });
      void qc.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useReceivables(
  status: 'OPEN' | 'PAID' | 'OVERDUE' | 'ALL' = 'OPEN',
  filters: { from?: string; to?: string; clientName?: string } = {},
) {
  return useQuery({
    queryKey: ['finance', 'receivables', status, filters.from ?? '', filters.to ?? '', filters.clientName ?? ''],
    queryFn: () => getReceivables(status, filters),
  });
}

export function useFinanceDRE(month: number, year: number) {
  return useQuery({
    queryKey: ['finance', 'dre', month, year],
    queryFn: () => getDRE(month, year),
  });
}
