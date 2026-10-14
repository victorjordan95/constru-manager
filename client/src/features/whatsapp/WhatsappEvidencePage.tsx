import { useState } from 'react'
import { useParams, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { api } from '@/lib/axios'
import { formatCurrency } from '@/lib/format'
import { PendingReturnLink, SourceLink } from '@/features/pending/SourceLink'
import { getEvidence, errorMessage } from './api'
import '@/features/pending/pending.css'
import './whatsapp.css'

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
  return <main className="pending-page wa-page"><PendingReturnLink returnTo={returnTo} />
    <header className="pending-header"><div><h1>Conferir mensagem</h1><p>Mensagem original vinculada à obra, para você decidir a próxima ação.</p></div></header>
    {query.isPending ? <p role="status">Carregando evidência…</p> : query.isError ? <p role="alert">{errorMessage(query.error)} <button className="pending-button" onClick={() => void query.refetch()}>Tentar novamente</button></p> : message && <>
      <section className="wa-section"><h2>{message.work.name}</h2><p>{message.chatName} · {message.fromMe ? 'Enviada' : 'Recebida'} em {new Date(message.sentAt).toLocaleString('pt-BR')}</p>
        <blockquote className="wa-message">{message.text || 'Documento sem legenda.'}</blockquote>
        {message.mediaName && <p className="wa-filename">{message.mediaName}</p>}
        <div className="wa-actions">{message.hasMedia && <button className="pending-button" disabled={downloading} onClick={() => void download()}>{downloading ? 'Baixando…' : 'Baixar documento'}</button>}<SourceLink className="pending-button" href={'/works/' + encodeURIComponent(message.work.id) + (message.kind !== 'REQUEST' ? '/costs' : '')}>Consultar obra</SourceLink></div>
        {downloadError && <p role="alert">{downloadError}</p>}
      </section>
      <section className="wa-section" aria-labelledby="wa-review"><h2 id="wa-review">Sua conferência</h2>
        <p>{message.kind === 'REQUEST' ? 'Este sinal indica uma expressão de solicitação sem envio posterior no prazo configurado. A regra não interpreta se o assunto foi resolvido por outro meio.' : 'O nome ou a legenda sugere um documento financeiro. Confira o conteúdo e os dados antes de lançar ou pagar.'}</p>
        {message.reviewStatus !== 'OPEN' ? <p role="status">{message.reviewStatus === 'DISMISSED' ? 'Sinal descartado.' : 'Conferência registrada.'}{message.linkedCostId && ' Vinculado a um custo desta obra.'}</p> : <>
          {message.snoozedUntil && new Date(message.snoozedUntil) > new Date() && <p>Adiado até {new Date(message.snoozedUntil).toLocaleString('pt-BR')}.</p>}
          <div className="wa-actions"><button className="pending-button pending-button--primary" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'REVIEW' })}>Marcar como conferido</button><button className="pending-button" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'SNOOZE', until: new Date(Date.now() + 86400000).toISOString() })}>Adiar por 24 horas</button><button className="pending-button" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'DISMISS' })}>Descartar sinal</button></div>
          {message.kind !== 'REQUEST' && <form className="wa-form" onSubmit={event => { event.preventDefault(); mutation.mutate({ action: 'LINK', costId }) }}><label>Vincular a custo existente<select value={costId} required onChange={event => setCostId(event.target.value)}><option value="">Escolha um custo desta obra</option>{costs.data?.map(cost => <option key={cost.id} value={cost.id}>{cost.description} · {formatCurrency(cost.amount)}</option>)}</select></label><button className="pending-button" disabled={!costId || mutation.isPending}>Vincular e registrar conferência</button>{costs.isError && <p role="alert">{errorMessage(costs.error)}</p>}{costs.data?.length === 0 && <p>Nenhum custo disponível nesta obra. Você pode conferir o documento e cadastrar o custo na obra.</p>}</form>}
        </>}
        {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
    </>}
  </main>
}
