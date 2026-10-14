import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { api } from '@/lib/axios'
import { listWorks } from '@/features/works/api'
import { PendingReturnLink } from '@/features/pending/SourceLink'
import { getIntegration, getBindings, getChatChoices, errorMessage } from './api'
import '@/features/pending/pending.css'
import './whatsapp.css'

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
    mutationFn: async (task: { action: 'toggle' | 'bind' | 'remove' | 'sync'; id?: string }) => {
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
      setNotice(task.action === 'sync' ? (response.data?.busy ? 'Já existe uma sincronização em andamento.' : 'Recuperação concluída. Confira o Radar.') : 'Alteração salva.')
      if (task.action === 'bind') setChatJid('')
      void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ['pending'] })
    },
    onError: () => { void qc.invalidateQueries({ queryKey: [...key, 'status'] }) },
  })
  return <main className="pending-page wa-page">
    <PendingReturnLink />
    <header className="pending-header"><div><h1>WhatsApp nas obras</h1><p>Escolha o que acompanhar. A conversa continua no seu WhatsApp.</p></div></header>
    {status.isPending ? <p role="status">Consultando conexão…</p> : status.isError ? <p role="alert">{errorMessage(status.error)} <button className="pending-button" onClick={() => void status.refetch()}>Tentar novamente</button></p> : <>
      <section className="wa-section" aria-labelledby="wa-connection"><h2 id="wa-connection">Conexão da empresa</h2>
        <p>{status.data.connectionChanged ? 'A linha foi alterada. Solicite ao operador a revisão dos vínculos.' : !status.data.configured ? 'A conexão ainda não foi configurada. Solicite ao responsável técnico a vinculação do número empresarial.' : status.data.enabled ? 'Acompanhamento habilitado para as conversas escolhidas abaixo.' : 'Conexão configurada. Habilite para escolher as conversas.'}</p>
        {status.data.configured && !status.data.connectionChanged && <div className="wa-actions"><button className="pending-button" disabled={mutation.isPending} onClick={() => { setNotice(''); mutation.mutate({ action: 'toggle' }) }}>{status.data.enabled ? 'Pausar acompanhamento' : 'Habilitar acompanhamento'}</button>{status.data.enabled && <button className="pending-button" disabled={mutation.isPending} onClick={() => { setNotice(''); mutation.mutate({ action: 'sync' }) }}>Recuperar mensagens agora</button>}</div>}
        <p className="wa-meta">{status.data.lastSyncedAt ? 'Última recuperação: ' + new Date(status.data.lastSyncedAt).toLocaleString('pt-BR') : 'Nenhuma recuperação concluída ainda.'}</p>
        {status.data.lastError && <p className="pending-warning" role="alert">{status.data.lastError}</p>}
      </section>
      {status.data.enabled && <section className="wa-section" aria-labelledby="wa-add"><h2 id="wa-add">Vincular uma conversa à obra</h2>
        <p>O acompanhamento começa ao vincular. Boletos e comprovantes são candidatos para conferência. Grupos acompanham apenas documentos; retornos sem resposta são avaliados em conversas individuais.</p>
        <form className="wa-search" onSubmit={event => { event.preventDefault(); setChatJid(''); setSubmittedSearch(search.trim()); void choices.refetch() }}>
          <label>Buscar conversa<input value={search} maxLength={100} onChange={event => setSearch(event.target.value)} placeholder="Nome ou telefone" /></label><button className="pending-button" disabled={choices.isFetching} type="submit">{choices.isFetching ? 'Buscando…' : 'Buscar conversas'}</button>
        </form>
        {choices.isError && <p role="alert">{errorMessage(choices.error)}</p>}
        {choices.data && <form className="wa-form" onSubmit={event => { event.preventDefault(); setNotice(''); mutation.mutate({ action: 'bind' }) }}>
          {choices.data.limited && <p>Exibindo até 200 conversas. Refine a busca pelo nome ou telefone.</p>}
          {!choices.data.data.length ? <p>Nenhuma conversa encontrada. Tente outro nome ou confira a conexão do número.</p> : <>
            <label>Conversa<select aria-label="Conversa" required value={chatJid} onChange={event => setChatJid(event.target.value)}><option value="">Escolha uma conversa</option>{choices.data.data.filter(chat => !bindings.data?.some(bound => bound.chatJid === chat.jid)).map(chat => <option key={chat.jid} value={chat.jid}>{chat.name ?? chat.jid.split('@')[0]}{chat.isGroup ? ' · Grupo' : ''}</option>)}</select></label>
            <label>Obra<select aria-label="Obra" required value={workId} onChange={event => setWorkId(event.target.value)}><option value="">Escolha uma obra</option>{works.data?.filter(work => work.status !== 'CANCELLED').map(work => <option key={work.id} value={work.id}>{work.name}</option>)}</select></label>
            <label>Prazo para conferir retorno (horas)<input type="number" min={1} max={168} required value={hours} onChange={event => setHours(Number(event.target.value))} /></label>
            <label className="wa-check"><input type="checkbox" checked={documents} onChange={event => setDocuments(event.target.checked)} /> Acompanhar possíveis boletos e comprovantes</label>
            <button className="pending-button pending-button--primary" disabled={mutation.isPending || !chatJid || !workId || works.isError}>Acompanhar conversa</button>
          </>}
        </form>}
        {works.isError && <p role="alert">Não foi possível carregar as obras. <button className="pending-button" onClick={() => void works.refetch()}>Tentar novamente</button></p>}
      </section>}
    </>}
    {mutation.isError && <p className="pending-warning" role="alert">{errorMessage(mutation.error)}</p>}
    {mutation.isPending && <p role="status">Salvando ou recuperando mensagens…</p>}
    {notice && <p role="status">{notice}</p>}
    <section className="wa-section" aria-labelledby="wa-bound"><h2 id="wa-bound">Conversas acompanhadas</h2>
      {bindings.isError ? <p role="alert">{errorMessage(bindings.error)} <button className="pending-button" onClick={() => void bindings.refetch()}>Tentar novamente</button></p> : bindings.isPending ? <p>Carregando vínculos…</p> : !bindings.data.length ? <p>Nenhuma conversa vinculada. Mensagens de outras conversas não são armazenadas no Cantrus.</p> : <ul className="wa-bindings">{bindings.data.map(chat => <li key={chat.id}><div><h3>{chat.name}</h3><p>{chat.work.name}</p><p className="wa-meta">{chat.financialDocuments ? 'Documentos financeiros' : 'Sem documentos financeiros'}{!chat.chatJid.endsWith('@g.us') && ' · Retorno após ' + chat.followUpHours + 'h'}</p></div><button className="pending-button" disabled={mutation.isPending} onClick={() => { setNotice(''); mutation.mutate({ action: 'remove', id: chat.id }) }}>Parar de acompanhar</button></li>)}</ul>}
    </section>
  </main>
}
