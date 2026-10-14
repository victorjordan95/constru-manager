import { useState } from 'react'
import { useParams, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { api } from '@/lib/axios'
import { formatCurrency } from '@/lib/format'
import { PageLoading } from '@/components/PageLoading'
import { PendingReturnLink, SourceLink } from '@/features/pending/SourceLink'
import { getEvidence, errorMessage, formatWhen, isForbidden, type Evidence } from './api'
import '@/components/ui.css'
import '@/features/pending/pending.css'
import './whatsapp.css'

const kindLabel: Record<Evidence['kind'], string> = { BILL: 'Possível boleto', PROOF: 'Possível comprovante', REQUEST: 'Solicitação sem retorno' }

function reviewBadge(message: Evidence): { label: string; tone: string } {
  if (message.reviewStatus === 'DISMISSED') return { label: 'Descartado', tone: '' }
  if (message.reviewStatus !== 'OPEN') return { label: 'Conferido', tone: 'p-badge--ok' }
  if (message.snoozedUntil && new Date(message.snoozedUntil) > new Date()) return { label: 'Adiado', tone: '' }
  return { label: 'Aguardando conferência', tone: 'p-badge--warn' }
}

export function WhatsappEvidencePage() {
  usePageTitle('Conferir mensagem')
  const { id } = useParams({ strict: false }) as { id: string }
  const { returnTo } = useSearch({ strict: false }) as { returnTo?: string }
  const user = useAuthStore(state => state.user)
  const key = ['whatsapp', user?.organizationId, user?.role, 'message', id]
  const qc = useQueryClient()
  const query = useQuery({ queryKey: key, queryFn: () => getEvidence(id), refetchOnWindowFocus: true })
  const message = query.data
  const [costId, setCostId] = useState('')
  const [notice, setNotice] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const costs = useQuery({ queryKey: [...key, 'costs'], enabled: Boolean(message && message.kind !== 'REQUEST'), queryFn: async () => (await api.get<{ id: string; description: string; amount: number }[]>('/integrations/whatsapp/messages/' + encodeURIComponent(id) + '/costs')).data })
  const mutation = useMutation({
    mutationFn: (body: { action: 'REVIEW' | 'DISMISS' | 'SNOOZE' | 'LINK'; until?: string; costId?: string }) => api.patch('/integrations/whatsapp/messages/' + encodeURIComponent(id), body),
    onSuccess: (_data, body) => {
      setNotice(body.action === 'LINK' ? 'Documento vinculado ao custo. Nenhum pagamento foi registrado.' : body.action === 'SNOOZE' ? 'Adiado por 24 horas. A pendência voltará se continuar aberta.' : body.action === 'DISMISS' ? 'Sinal descartado.' : 'Conferência registrada.')
      void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ['pending'] })
    },
  })
  async function download() {
    setDownloading(true); setDownloadError('')
    try {
      const response = await api.get<Blob>('/integrations/whatsapp/messages/' + encodeURIComponent(id) + '/media', { responseType: 'blob' })
      const url = URL.createObjectURL(response.data), anchor = document.createElement('a')
      anchor.href = url; anchor.download = (message?.mediaName ?? 'documento').replace(/[^a-zA-Z0-9._-]/g, '_')
      anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { setDownloadError('Não foi possível baixar o documento. Confira a conexão e tente novamente.') }
    finally { setDownloading(false) }
  }
  const badge = message && reviewBadge(message)
  return <main className="pending-page wa-page"><PendingReturnLink returnTo={returnTo} />
    <header className="p-page-head"><div><h1>Conferir mensagem</h1><p className="p-page-head__sub">Mensagem original vinculada à obra, para você decidir a próxima ação.</p></div></header>
    {query.isPending ? <PageLoading /> : query.isError ? <section className="p-card p-card__body wa-problem" role="alert"><p>{errorMessage(query.error)}</p>{!isForbidden(query.error) && <button type="button" className="p-btn p-btn--secondary" onClick={() => void query.refetch()}>Tentar novamente</button>}</section> : message && <div className="wa-evidence">
      <section className="p-card" aria-labelledby="wa-origin">
        <header className="p-card__head"><h2 id="wa-origin" className="p-card__title">{message.work.name}</h2><span className="p-badge">{kindLabel[message.kind]}</span></header>
        <div className="p-card__body">
          <p className="wa-meta"><strong>{message.chatName}</strong> · {message.fromMe ? 'Enviada' : 'Recebida'} em {formatWhen(message.sentAt)}</p>
          <blockquote className="wa-message">{message.text || 'Documento sem legenda.'}</blockquote>
          {message.mediaName && <div className="wa-file">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></svg>
            <span className="wa-file__name">{message.mediaName}</span>
            {message.hasMedia && <button type="button" className="p-btn p-btn--secondary p-btn--sm" disabled={downloading} onClick={() => void download()}>{downloading ? 'Baixando…' : 'Baixar documento'}</button>}
          </div>}
          {!message.mediaName && message.hasMedia && <div className="wa-actions"><button type="button" className="p-btn p-btn--secondary" disabled={downloading} onClick={() => void download()}>{downloading ? 'Baixando…' : 'Baixar documento'}</button></div>}
          {downloadError && <p className="wa-error" role="alert">{downloadError}</p>}
          <div className="wa-actions"><SourceLink className="p-btn p-btn--secondary" href={'/works/' + encodeURIComponent(message.work.id) + (message.kind !== 'REQUEST' ? '/costs' : '')}>Consultar obra</SourceLink></div>
        </div>
      </section>
      <section className="p-card" aria-labelledby="wa-review">
        <header className="p-card__head"><h2 id="wa-review" className="p-card__title">Sua conferência</h2>{badge && <span className={'p-badge ' + badge.tone}>{badge.label}</span>}</header>
        <div className="p-card__body">
          <p className="wa-lead">{message.kind === 'REQUEST' ? 'Este sinal indica uma expressão de solicitação sem envio posterior no prazo configurado. A regra não interpreta se o assunto foi resolvido por outro meio.' : 'O nome ou a legenda sugere um documento financeiro. Confira o conteúdo e os dados antes de lançar ou pagar.'}</p>
          {message.reviewStatus !== 'OPEN' ? <p className="wa-success" role="status">{notice || (message.reviewStatus === 'DISMISSED' ? 'Sinal descartado.' : 'Conferência registrada.') + (message.linkedCostId ? ' Vinculado a um custo desta obra.' : '')}</p> : <>
            {message.snoozedUntil && new Date(message.snoozedUntil) > new Date() && <p className="wa-meta">Adiado até {formatWhen(message.snoozedUntil)}.</p>}
            <div className="wa-actions wa-actions--review">
              <button type="button" className="p-btn p-btn--primary" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'REVIEW' })}>Marcar como conferido</button>
              <button type="button" className="p-btn p-btn--secondary" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'SNOOZE', until: new Date(Date.now() + 86400000).toISOString() })}>Adiar por 24 horas</button>
              <button type="button" className="p-btn p-btn--ghost" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'DISMISS' })}>Descartar sinal</button>
            </div>
            {message.kind !== 'REQUEST' && <form className="wa-link-cost" onSubmit={event => { event.preventDefault(); mutation.mutate({ action: 'LINK', costId }) }}>
              <label className="wa-field">Vincular a custo existente<select value={costId} required onChange={event => setCostId(event.target.value)}><option value="">Escolha um custo desta obra</option>{costs.data?.map(cost => <option key={cost.id} value={cost.id}>{cost.description} · {formatCurrency(cost.amount)}</option>)}</select></label>
              <button className="p-btn p-btn--secondary" disabled={!costId || mutation.isPending}>Vincular e registrar conferência</button>
              {costs.isError && <p className="wa-error" role="alert">{errorMessage(costs.error)}</p>}
              {costs.data?.length === 0 && <p className="wa-meta">Nenhum custo disponível nesta obra. Você pode conferir o documento e cadastrar o custo na obra.</p>}
              <p className="wa-meta">Vincular não registra pagamento nem substitui o comprovante do custo.</p>
            </form>}
          </>}
          {mutation.isPending && <p className="wa-meta" role="status">Salvando…</p>}
          {mutation.isError && <p className="wa-error" role="alert">{errorMessage(mutation.error)}</p>}
          {notice && message.reviewStatus === 'OPEN' && <p className="wa-success" role="status">{notice}</p>}
        </div>
      </section>
    </div>}
  </main>
}
