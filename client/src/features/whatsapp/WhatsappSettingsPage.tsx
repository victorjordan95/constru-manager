import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { api } from '@/lib/axios'
import { plural } from '@/lib/format'
import { PageLoading } from '@/components/PageLoading'
import { EmptyState } from '@/components/EmptyState'
import { listWorks } from '@/features/works/api'
import { PendingReturnLink } from '@/features/pending/SourceLink'
import { getIntegration, getBindings, getChatChoices, errorMessage, formatWhen, type IntegrationStatus } from './api'
import '@/components/ui.css'
import '@/features/pending/pending.css'
import './whatsapp.css'
import { WhatsappConnection } from './WhatsappConnection'

type Task = { action: 'toggle' | 'bind' | 'remove' | 'sync'; id?: string }
type Area = 'connection' | 'bind' | 'list'
const areaOf = (task?: Task): Area | null => !task ? null : task.action === 'bind' ? 'bind' : task.action === 'remove' ? 'list' : 'connection'
const ICON_CHAT = 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 20.5l1.5-4.6A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z'

function connectionState(status: IntegrationStatus): { badge: string; tone: string; text: string } {
  if (status.connectionChanged) return { badge: 'Linha alterada', tone: 'p-badge--danger', text: 'A linha foi alterada. Solicite ao operador a revisão dos vínculos.' }
  if (!status.configured) return { badge: 'Em preparação', tone: 'p-badge--warn', text: 'O serviço do WhatsApp ainda não está disponível para esta empresa.' }
  if (status.enabled) return { badge: 'Acompanhamento ativo', tone: 'p-badge--ok', text: 'Acompanhamento habilitado para as conversas escolhidas abaixo.' }
  return { badge: 'Pausado', tone: '', text: 'Conecte seu número e habilite o acompanhamento para escolher as conversas.' }
}

export function WhatsappSettingsPage() {
  usePageTitle('WhatsApp nas obras')
  const user = useAuthStore(state => state.user)
  const qc = useQueryClient()
  const key = ['whatsapp', user?.organizationId, user?.role]
  const status = useQuery({ queryKey: [...key, 'status'], queryFn: getIntegration, refetchInterval: 60000 })
  const bindings = useQuery({ queryKey: [...key, 'bindings'], queryFn: getBindings })
  const works = useQuery({ queryKey: [...key, 'works'], queryFn: () => listWorks() })
  const [search, setSearch] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState<string | null>(null)
  const [chatJid, setChatJid] = useState('')
  const [workId, setWorkId] = useState('')
  const [hours, setHours] = useState(24)
  const [documents, setDocuments] = useState(true)
  const [notice, setNotice] = useState('')
  const choices = useQuery({ queryKey: [...key, 'choices', submittedSearch], queryFn: () => getChatChoices(submittedSearch ?? ''), enabled: status.data?.enabled === true && submittedSearch !== null })
  const mutation = useMutation({
    mutationFn: async (task: Task) => {
      if (task.action === 'toggle') return api.put('/integrations/whatsapp', { enabled: !status.data?.enabled })
      if (task.action === 'remove') return api.delete('/integrations/whatsapp/bindings/' + encodeURIComponent(task.id!))
      if (task.action === 'sync') {
        const response = await api.post<{ busy: boolean }>('/integrations/whatsapp/sync')
        if (response.data.busy) return { data: { busy: true } }
        return response
      }
      const choice = choices.data?.data.find(chat => chat.jid === chatJid)
      return api.post('/integrations/whatsapp/bindings', { chatJid, name: (choice?.name ?? chatJid).slice(0, 100), workId, followUpHours: hours, financialDocuments: documents })
    },
    onSuccess: (response, task) => {
      setNotice(task.action === 'sync' ? (response.data?.busy ? 'Já existe uma sincronização em andamento.' : 'Recuperação concluída. Confira o Radar.') : task.action === 'bind' ? 'Conversa vinculada. O acompanhamento começa agora.' : task.action === 'remove' ? 'Conversa removida do acompanhamento.' : 'Alteração salva.')
      if (task.action === 'bind') setChatJid('')
      void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ['pending'] })
    },
    onError: () => { void qc.invalidateQueries({ queryKey: [...key, 'status'] }) },
  })
  const run = (task: Task) => { setNotice(''); mutation.mutate(task) }
  // Feedback appears next to the control that caused it, not at the end of the page.
  const feedback = (area: Area) => areaOf(mutation.variables) !== area ? null : <div className="wa-feedback">
    {mutation.isPending && <p role="status">{mutation.variables?.action === 'sync' ? 'Recuperando mensagens…' : 'Salvando…'}</p>}
    {mutation.isError && <p className="wa-error" role="alert">{errorMessage(mutation.error)}</p>}
    {notice && <p className="wa-success" role="status">{notice}</p>}
  </div>
  const selected = choices.data?.data.find(chat => chat.jid === chatJid)
  const available = choices.data?.data.filter(chat => !bindings.data?.some(bound => bound.chatJid === chat.jid)) ?? []
  const state = status.data && connectionState(status.data)
  return <main className="pending-page wa-page">
    <PendingReturnLink />
    <header className="p-page-head"><div><h1>WhatsApp nas obras</h1><p className="p-page-head__sub">Escolha o que acompanhar. A conversa continua no seu WhatsApp.</p></div></header>
    <div className="wa-stack">
      <section className="p-card" aria-labelledby="wa-connection" aria-busy={status.isPending || undefined}>
        <header className="p-card__head"><h2 id="wa-connection" className="p-card__title">Conexão da empresa</h2>{state && <span className={'p-badge ' + state.tone}>{state.badge}</span>}</header>
        <div className="p-card__body">
          {status.isPending ? <PageLoading /> : status.isError ? <div className="wa-problem" role="alert"><p>{errorMessage(status.error)}</p><button type="button" className="p-btn p-btn--secondary" onClick={() => void status.refetch()}>Tentar novamente</button></div> : <>
            <div className="wa-connection">
              <div>
                <p>{state!.text}</p>
                {status.data.configured && <p className="wa-meta">{status.data.lastSyncedAt ? 'Última recuperação: ' + formatWhen(status.data.lastSyncedAt) : 'Nenhuma recuperação concluída ainda.'}</p>}
              </div>
              {status.data.configured && !status.data.connectionChanged && status.data.enabled && <div className="wa-actions">
                {status.data.enabled && <button type="button" className="p-btn p-btn--secondary" disabled={mutation.isPending} onClick={() => run({ action: 'sync' })}>Recuperar mensagens agora</button>}
                <button type="button" className={'p-btn ' + (status.data.enabled ? 'p-btn--ghost' : 'p-btn--primary')} disabled={mutation.isPending} onClick={() => run({ action: 'toggle' })}>{status.data.enabled ? 'Pausar acompanhamento' : 'Habilitar acompanhamento'}</button>
              </div>}
            </div>
            {feedback('connection')}
            <WhatsappConnection ready={status.data.configured && !status.data.connectionChanged} trackingEnabled={status.data.enabled} trackingBusy={mutation.isPending} onEnableTracking={() => run({ action: 'toggle' })} />
            {status.data.lastError && <p className="pending-warning wa-warning" role="alert">{status.data.lastError}</p>}
          </>}
        </div>
      </section>

      {status.data?.enabled && <section className="p-card" aria-labelledby="wa-add">
        <header className="p-card__head"><h2 id="wa-add" className="p-card__title">Vincular uma conversa à obra</h2></header>
        <div className="p-card__body">
          <p className="wa-lead">O acompanhamento começa ao vincular. Boletos e comprovantes são candidatos para conferência. Grupos acompanham apenas documentos; retornos sem resposta são avaliados em conversas individuais.</p>
          <form className="wa-search" role="search" onSubmit={event => { event.preventDefault(); setChatJid(''); setSubmittedSearch(search.trim()); void choices.refetch() }}>
            <label className="wa-field">Buscar conversa<input type="search" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} placeholder="Nome ou telefone" /></label>
            <button className="p-btn p-btn--secondary" disabled={choices.isFetching} type="submit">{choices.isFetching ? 'Buscando…' : 'Buscar conversas'}</button>
          </form>
          {choices.isError && <p className="wa-error" role="alert">{errorMessage(choices.error)}</p>}
          {works.isError && <div className="wa-problem" role="alert"><p>Não foi possível carregar as obras.</p><button type="button" className="p-btn p-btn--secondary" onClick={() => void works.refetch()}>Tentar novamente</button></div>}
          {choices.data && <form className="wa-form" onSubmit={event => { event.preventDefault(); run({ action: 'bind' }) }}>
            {choices.data.limited && <p className="wa-meta">Exibindo até 200 conversas. Refine a busca pelo nome ou telefone.</p>}
            {!choices.data.data.length ? <p className="wa-meta">Nenhuma conversa encontrada. Tente outro nome ou confira a conexão do número.</p> : !available.length ? <p className="wa-meta">Todas as conversas encontradas já estão acompanhadas. Busque por outro nome ou telefone.</p> : <>
              <div className="wa-form__grid">
                <label className="wa-field">Conversa<select aria-label="Conversa" required value={chatJid} onChange={event => setChatJid(event.target.value)}><option value="">Escolha uma conversa</option>{available.map(chat => <option key={chat.jid} value={chat.jid}>{chat.name ?? chat.jid.split('@')[0]}{chat.isGroup ? ' · Grupo' : ''}</option>)}</select></label>
                <label className="wa-field">Obra<select aria-label="Obra" required value={workId} onChange={event => setWorkId(event.target.value)}><option value="">Escolha uma obra</option>{works.data?.filter(work => work.status !== 'CANCELLED').map(work => <option key={work.id} value={work.id}>{work.name}</option>)}</select></label>
                {!selected?.isGroup && <label className="wa-field wa-field--hours">Prazo para conferir retorno (horas)<input type="number" inputMode="numeric" min={1} max={168} required value={hours} onChange={event => setHours(Number(event.target.value))} /></label>}
                <label className="wa-check"><input type="checkbox" checked={documents} onChange={event => setDocuments(event.target.checked)} /> Acompanhar possíveis boletos e comprovantes</label>
              </div>
              <div className="wa-actions wa-actions--form"><button className="p-btn p-btn--primary" disabled={mutation.isPending || !chatJid || !workId || works.isError}>Acompanhar conversa</button></div>
            </>}
          </form>}
          {feedback('bind')}
        </div>
      </section>}

      <section className="p-card" aria-labelledby="wa-bound" aria-busy={bindings.isPending || undefined}>
        <header className="p-card__head"><h2 id="wa-bound" className="p-card__title">Conversas acompanhadas</h2>{bindings.data && bindings.data.length > 0 && <span className="p-badge">{plural(bindings.data.length, 'conversa', 'conversas')}</span>}</header>
        {bindings.isError ? <div className="p-card__body wa-problem" role="alert"><p>{errorMessage(bindings.error)}</p><button type="button" className="p-btn p-btn--secondary" onClick={() => void bindings.refetch()}>Tentar novamente</button></div>
          : bindings.isPending ? <div className="p-card__body"><PageLoading /></div>
          : !bindings.data.length ? <EmptyState iconPath={ICON_CHAT} title="Nenhuma conversa acompanhada" description="Nenhuma conversa vinculada. Mensagens de outras conversas não são armazenadas no Cantrus." />
          : <ul className="wa-bindings">{bindings.data.map(chat => {
            const group = chat.chatJid.endsWith('@g.us')
            return <li key={chat.id}>
              <div className="wa-binding__name"><h3>{chat.name}</h3><span className="p-badge">{group ? 'Grupo' : 'Individual'}</span></div>
              <p className="wa-binding__work">{chat.work.name}</p>
              <p className="wa-meta">{chat.financialDocuments ? 'Documentos financeiros' : 'Sem documentos financeiros'}{!group && ' · Retorno após ' + chat.followUpHours + 'h'}</p>
              <button type="button" className="p-btn p-btn--quiet-danger p-btn--sm" disabled={mutation.isPending} onClick={() => run({ action: 'remove', id: chat.id })}>Parar de acompanhar</button>
            </li>
          })}</ul>}
        {feedback('list') && <div className="p-card__body wa-list-feedback">{feedback('list')}</div>}
      </section>
    </div>
  </main>
}
