import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { api } from '@/lib/axios'
import { formatCurrency } from '@/lib/format'
import { PendingReturnLink } from '@/features/pending/SourceLink'
import type { Receivable } from './types'
import { PageLoading } from '@/components/PageLoading'
export function ReceivableSource({ id, returnTo, onReceive }: { id: string; returnTo?: string; onReceive: (row: Receivable) => void }) {
  const user = useAuthStore(state => state.user)
  const row = useQuery({ queryKey: ['finance', 'receivable', user?.organizationId, user?.role, id], queryFn: async () => (await api.get<Receivable>(`/finance/receivables/installment/${encodeURIComponent(id)}`)).data, refetchOnMount: 'always' })
  const missing = (row.error as { response?: { status?: number } })?.response?.status === 404
  return <section className="works-panel" aria-label="Recebível selecionado"><h2>Recebível selecionado</h2><PendingReturnLink returnTo={returnTo} />
    {row.isPending ? <PageLoading /> : row.isError ? <p role="alert">{missing ? 'Recebível indisponível.' : 'Não foi possível carregar a parcela.'} {!missing && <button onClick={() => void row.refetch()}>Tentar novamente</button>}</p> : row.data && <><p>{row.data.clientName} · Prazo {new Date(row.data.dueDate!).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</p><p>Saldo em aberto: <strong>{formatCurrency(row.data.remainingAmount)}</strong></p>{row.data.remainingAmount === 0 ? <p role="status">Este recebível já foi quitado.</p> : <button className="works-action-button" onClick={() => onReceive(row.data)}>Registrar recebimento desta parcela</button>}</>}
  </section>
}
