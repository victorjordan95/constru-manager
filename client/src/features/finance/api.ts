import { api } from '@/lib/axios';
import type {
  FinanceSummary,
  CashflowMonth,
  OverdueInstallment,
  UpcomingInstallment,
  DREResponse,
  PaymentInput,
  PaymentResponse,
  Receivable,
} from './types';

export async function getFinanceSummary(month: number, year: number): Promise<FinanceSummary> {
  const { data } = await api.get<FinanceSummary>(`/finance/summary?month=${month}&year=${year}`);
  return data;
}

export async function getBalance(): Promise<{ openingBalance: number }> {
  const { data } = await api.get<{ openingBalance: number }>('/finance/balance');
  return data;
}

export async function updateBalance(openingBalance: number): Promise<{ openingBalance: number }> {
  const { data } = await api.put<{ openingBalance: number }>('/finance/balance', { openingBalance });
  return data;
}

export async function payInstallment(id: string): Promise<void> {
  await api.patch(`/finance/installments/${id}/pay`);
}

export async function payExpenseLog(id: string): Promise<void> {
  await api.patch(`/finance/expense-logs/${id}/pay`);
}

export function newIdempotencyKey(): string {
  return typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID() : `payment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function recordInstallmentPayment(id: string, input: PaymentInput): Promise<PaymentResponse> {
  const { idempotencyKey, ...body } = input;
  const { data } = await api.post<PaymentResponse>(
    `/finance/installments/${id}/payments`,
    body,
    { headers: { 'Idempotency-Key': idempotencyKey ?? newIdempotencyKey() } },
  );
  return data;
}

export async function recordSalePayment(id: string, input: PaymentInput): Promise<PaymentResponse> {
  const { idempotencyKey, ...body } = input;
  const { data } = await api.post<PaymentResponse>(
    `/finance/sales/${id}/payments`,
    body,
    { headers: { 'Idempotency-Key': idempotencyKey ?? newIdempotencyKey() } },
  );
  return data;
}

export async function getReceivables(
  status: 'OPEN' | 'PAID' | 'OVERDUE' | 'ALL' = 'OPEN',
  filters: { from?: string; to?: string; clientName?: string } = {},
): Promise<Receivable[]> {
  const params = new URLSearchParams({ status });
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.clientName) params.set('clientName', filters.clientName);
  const { data } = await api.get<Receivable[]>(`/finance/receivables?${params.toString()}`);
  return data;
}

export async function getCashflow(months = 6): Promise<CashflowMonth[]> {
  const { data } = await api.get<CashflowMonth[]>(`/finance/cashflow?months=${months}`);
  return data;
}

export async function getOverdueInstallments(): Promise<OverdueInstallment[]> {
  const { data } = await api.get<OverdueInstallment[]>('/finance/overdue');
  return data;
}

export async function getUpcomingInstallments(): Promise<UpcomingInstallment[]> {
  const { data } = await api.get<UpcomingInstallment[]>('/finance/upcoming');
  return data;
}

export async function getDRE(month: number, year: number): Promise<DREResponse> {
  const { data } = await api.get<DREResponse>(`/finance/dre?month=${month}&year=${year}`);
  return data;
}

export type ReceivablePix = { kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; amount: number; payload: string; merchantName: string; merchantCity: string; clientName: string };

export async function getReceivablePix(kind: 'sale' | 'installment', id: string): Promise<ReceivablePix> {
  const { data } = await api.get<ReceivablePix>(`/finance/receivables/${kind}/${id}/pix`);
  return data;
}
