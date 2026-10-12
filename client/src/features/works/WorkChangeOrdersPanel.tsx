import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/axios'
import { formatCurrency, todayInputValue } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { parseMoney } from './work-csv'
import { commercialMessage } from './commercial-error'
import { WorkSection } from './WorkSection'
import { WorkIcon } from './WorkIcon'
import './work-commercial.css'
import { PageLoading } from '@/components/PageLoading'

type Order = { id: string; title: string; scope: string; amount: number; additionalDays: number; status: string; decidedBy: string | null; dueDate: string; validUntil: string }
const statusName: Record<string, string> = { DRAFT: 'Rascunho', SHARED: 'Aguardando decisão', ACCEPTED: 'Aceito', REJECTED: 'Recusado', CANCELLED: 'Cancelado' }
export function WorkChangeOrdersPanel({ workId }: { workId: string }) {
  const role = useAuthStore(s => s.user?.role)
  const canEdit = role === 'ADMIN' || role === 'SALES'
  const qc = useQueryClient()
  const key = ['work-change-orders', workId]
  const { data, isError, isLoading, refetch } = useQuery({ queryKey: key, queryFn: async () => (await api.get<Order[]>(`/works/${workId}/change-orders`)).data })
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [shared, setShared] = useState<{ id: string; url: string } | null>(null)
  const mutation = useMutation({ mutationFn: async ({ path, body }: { path: string; body?: unknown }) => (await api.post(`/works/${workId}/change-orders${path}`, body)).data as { token?: string }, onSuccess: async () => { setError(''); await qc.invalidateQueries({ queryKey: key }) }, onError: err => setError(commercialMessage(err)) })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    try { await mutation.mutateAsync({ path: '', body: { title: form.get('title'), scope: form.get('scope'), amount: parseMoney(String(form.get('amount'))), additionalDays: Number(form.get('additionalDays')), dueDate: form.get('dueDate'), validUntil: form.get('validUntil') } }); setShowForm(false) }
    catch (err) { setError(commercialMessage(err)) }
  }
  async function share(id: string) {
    try { const result = await mutation.mutateAsync({ path: `/${id}/share` }); if (result.token) setShared({ id, url: `${window.location.origin}/p/change-orders/${result.token}` }) } catch { /* mutation reports errors */ }
  }
  return <WorkSection
    name="change-orders"
    title="Aditivos"
    description="Serviços extras e prazo combinados com o cliente antes de aumentar o contrato."
    summary={data ? `${data.length} ${data.length === 1 ? 'aditivo' : 'aditivos'}` : undefined}
    actions={canEdit ? <button className="works-action-button works-action-button--primary" onClick={() => setShowForm(true)}><WorkIcon name="plus" />Criar aditivo</button> : undefined}
  >
    {isLoading && <PageLoading />}{isError && <p role="alert">Não foi possível carregar os aditivos. <button onClick={() => void refetch()}>Tentar novamente</button></p>}{error && <p role="alert" className="commercial-error">{error}</p>}
    {showForm && <form className="commercial-form" onSubmit={event => void submit(event)}><h3>Novo aditivo</h3><label>Título do aditivo<input name="title" required maxLength={160} /></label><label>Valor adicional (R$)<input name="amount" inputMode="decimal" required placeholder="1.250,50" /></label><label className="commercial-wide">Escopo do serviço<textarea name="scope" required maxLength={5000} rows={4} /></label><label>Dias adicionais<input name="additionalDays" type="number" min={0} max={365} defaultValue={0} required /></label><label>Vencimento do adicional<input name="dueDate" type="date" required /></label><label>Cliente pode decidir até<input name="validUntil" type="date" min={todayInputValue()} required /></label><p className="commercial-wide commercial-explanation">Ao aceitar, o valor será somado ao contrato e criará um recebível. O pagamento é registrado separadamente no financeiro. Dias adicionais exigem um prazo final na obra.</p><div className="commercial-actions"><button className="works-action-button works-action-button--primary" disabled={mutation.isPending}>Salvar rascunho</button><button type="button" className="works-action-button" disabled={mutation.isPending} onClick={() => setShowForm(false)}>Fechar aditivo</button></div></form>}
    {data?.length === 0 && <p className="works-list__muted">Nenhum aditivo. Registre mudanças de escopo para evitar serviços extras sem acordo.</p>}
    <ul className="commercial-list">{data?.map(order => <li key={order.id}><div><strong>{order.title} · {formatCurrency(order.amount)}</strong><span>{statusName[order.status]} · +{order.additionalDays} dias{order.decidedBy ? ` · decisão de ${order.decidedBy}` : ''}</span><p>{order.scope}</p><span>Vencimento: {order.dueDate.slice(0, 10).split('-').reverse().join('/')} · link válido até {order.validUntil.slice(0, 10).split('-').reverse().join('/')}</span>{shared?.id === order.id && <><p>Link pronto. Compartilhe com o cliente:</p><a className="commercial-share" href={shared.url} target="_blank" rel="noreferrer">{shared.url}</a></>}</div>{canEdit && ['DRAFT', 'SHARED'].includes(order.status) && <div className="commercial-actions"><button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => { if (order.status === 'DRAFT' || window.confirm('Gerar um novo link? O link anterior deixará de funcionar.')) void share(order.id) }}>{order.status === 'DRAFT' ? 'Gerar link de aprovação' : 'Renovar link'}</button><button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Cancelar este aditivo e invalidar seu link?')) void mutation.mutateAsync({ path: `/${order.id}/cancel` }).then(() => setShared(null)).catch(() => {}) }}>Cancelar aditivo</button></div>}</li>)}</ul>
  </WorkSection>
}
