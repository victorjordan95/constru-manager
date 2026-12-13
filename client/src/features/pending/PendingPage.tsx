import type { PendingSearch } from './pending-search'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearch } from '@tanstack/react-router'
import { PageLoading, SkeletonText } from '@/components/PageLoading'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { usePending } from './hooks'
import { useFocusSessionStore } from './focusSessionStore'
import { PendingItemCard } from './PendingItemCard'
import { RadarBriefing } from './RadarBriefing'
import { NextMoves } from './NextMoves'
import { WorkSignalsTable } from './WorkSignalsTable'
import { FocusSession } from './FocusSession'
import { SourceLink } from './SourceLink'
import { pendingLabels } from './pending.utils'
import type { PendingPriority, PendingQuery, PendingRole, PendingType } from './types'
import { plural } from '@/lib/format'
import './pending.css'
import { useWhatsappAccess } from '@/features/whatsapp/access'

export function PendingPage() {
  usePageTitle('Radar da Obra')
  const search = useSearch({ strict: false }) as PendingSearch
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore(state => state.user)
  const role = user!.role as PendingRole
  const whatsappAccess = useWhatsappAccess()
  const view = search.view ?? 'radar'
  const query: PendingQuery = { type: search.type, priority: search.priority, workId: search.workId, q: search.q, page: search.page ?? 1, pageSize: 25 }
  const { data, isError, isFetching, refetch } = usePending(query)
  const [draft, setDraft] = useState(search.q ?? '')
  const newSession = useFocusSessionStore(state => state.newSession)
  const start = useFocusSessionStore(state => state.start)
  const reset = useFocusSessionStore(state => state.reset)
  const scope = JSON.stringify([user?.userId, user?.organizationId, role, search.type, search.priority, search.workId, search.q])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronize browser navigation with the search draft
  useEffect(() => { setDraft(search.q ?? '') }, [search.q])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (data) start(scope, data.radar.missions); else if (useFocusSessionStore.getState().context !== scope) reset() }, [data, scope, start, reset])
  function change(values: Partial<PendingSearch>) { void navigate({ to: '/pending', search: { ...search, page: 1, ...values } }) }
  const filtered = Boolean(search.type || search.priority || search.workId || search.q)
  if (!data && isError) return <main className="pending-page"><h1>Radar da Obra</h1><p role="alert">Não foi possível carregar as pendências. {search.type === 'RECEIVABLE_OVERDUE' && role === 'SALES' ? 'Seu papel não permite consultar recebíveis.' : 'Tente novamente.'}</p><button className="pending-button" onClick={() => void refetch()}>Tentar novamente</button><button className="pending-button" onClick={() => change({ type: undefined, priority: undefined, workId: undefined, q: undefined })}>Limpar filtros</button></main>
  return <main className="pending-page"><header className="pending-header"><div><h1>Radar da Obra</h1><p>Prazos, dinheiro e evidências que precisam da sua atenção.</p></div><span className="pending-total">{data ? plural(data.total, 'pendência', 'pendências') : <SkeletonText width={96} />}</span></header>
    <div role="status" aria-live="polite" className="pending-update">{isFetching ? 'Atualizando Radar…' : data ? `Atualizado às ${new Date(data.generatedAt).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}` : null}</div>
    {isError && <p className="pending-warning" role="alert">Não foi possível atualizar. Os dados anteriores continuam visíveis. <button className="pending-button" onClick={() => void refetch()}>Tentar novamente</button></p>}
    <div className="pending-filters"><label>Buscar<input type="search" placeholder="Obra, cliente ou pendência" value={draft} maxLength={100} onChange={event => { const q = event.target.value; setDraft(q); clearTimeout(timer.current); timer.current = setTimeout(() => change({ q: q.trim() || undefined }), 300) }} /></label>
      <label>Tipo<select value={search.type ?? ''} onChange={event => change({ type: event.target.value as PendingType || undefined })}><option value="">Todos os tipos</option>{(data?.availableTypes ?? (Object.keys(pendingLabels) as PendingType[]).filter(type => role === 'SALES' ? !['RECEIVABLE_OVERDUE', 'WHATSAPP_DOCUMENT'].includes(type) : role === 'FINANCE' ? !['WHATSAPP_REPLY', 'QUOTE_FOLLOWUP'].includes(type) : true)).filter(type => whatsappAccess || !type.startsWith('WHATSAPP_')).map(type => <option key={type} value={type}>{pendingLabels[type]}</option>)}</select></label>
      <label>Prioridade<select value={search.priority ?? ''} onChange={event => change({ priority: event.target.value as PendingPriority || undefined })}><option value="">Todas</option><option value="URGENT">Urgente</option><option value="ATTENTION">Atenção</option></select></label>
      {filtered && <button className="pending-button" onClick={() => change({ type: undefined, priority: undefined, workId: undefined, q: undefined })}>Limpar filtros</button>}
      {search.workId && <button className="pending-button" onClick={() => change({ workId: undefined })}>Obra selecionada ×</button>}
    </div>
    <div className="pending-actions"><button className="pending-button" disabled={isFetching} onClick={() => void refetch()}>Atualizar</button>{role === 'ADMIN' && whatsappAccess && <SourceLink className="pending-button" href="/pending/whatsapp">Acompanhar WhatsApp</SourceLink>}</div>
    <nav className="pending-views" aria-label="Visualização de pendências">{([['radar', 'Radar'], ['focus', 'Foco'], ['all', 'Lista completa']] as const).map(([value, label]) => <button key={value} className="pending-button" aria-current={view === value ? 'page' : undefined} onClick={() => change({ view: value, page: query.page })}>{label}</button>)}</nav>
    {data ? <>
    <RadarBriefing data={data} role={role} filtered={filtered} />
    {view === 'focus' ? <FocusSession role={role} returnTo={location.href} onNewSession={() => newSession(scope, data.radar.missions)} /> : !data.total ? <section className="pending-empty"><h2>{filtered ? 'Nenhum resultado neste recorte' : 'Tudo conferido por aqui'}</h2><p>{filtered ? 'Ajuste os filtros para encontrar outros registros.' : 'Nenhuma condição de pendência foi encontrada nos registros disponíveis.'}</p></section> : view === 'radar' ? <><NextMoves missions={data.radar.missions} role={role} returnTo={location.href} onFocus={() => { newSession(scope, data.radar.missions); change({ view: 'focus' }) }} /><WorkSignalsTable radar={data.radar} onWork={workId => change({ workId })} /></> : <section><h2>Consulta completa</h2><ul className="pending-list" aria-label="Pendências">{data.items.map(item => <li key={item.id}><PendingItemCard item={item} role={role} returnTo={location.href} /></li>)}</ul>{!data.items.length && <p>Esta página não tem registros. Volte à primeira página.</p>}<div className="pending-pagination"><button className="pending-button" disabled={query.page <= 1} onClick={() => change({ page: query.page - 1 })}>Anterior</button><span>Página {query.page} · {plural(data.total, 'resultado', 'resultados')}</span><button className="pending-button" disabled={!data.hasMore} onClick={() => change({ page: query.page + 1 })}>Próxima</button></div></section>}
    </> : <PageLoading />}
  </main>
}
