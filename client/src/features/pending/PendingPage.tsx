import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearch } from '@tanstack/react-router'
import { PageLoading } from '@/components/PageLoading'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { usePending } from './hooks'
import { useFocusSessionStore } from './focusSessionStore'
import { PendingItemCard } from './PendingItemCard'
import { RadarBriefing } from './RadarBriefing'
import { NextMoves } from './NextMoves'
import { WorkSignalsTable } from './WorkSignalsTable'
import { FocusSession } from './FocusSession'
import { pendingLabels } from './pending.utils'
import type { PendingPriority, PendingQuery, PendingRole, PendingType } from './types'
import './pending.css'

export type PendingSearch = { type?: PendingType; priority?: PendingPriority; workId?: string; q?: string; page?: number; view?: 'radar' | 'focus' | 'all' }
export function validatePendingSearch(search: Record<string, unknown>): PendingSearch {
  return { type: typeof search.type === 'string' && search.type in pendingLabels ? search.type as PendingType : undefined, priority: search.priority === 'URGENT' || search.priority === 'ATTENTION' ? search.priority : undefined, workId: typeof search.workId === 'string' && search.workId.length <= 100 ? search.workId : undefined, q: typeof search.q === 'string' ? search.q.trim().slice(0, 100) : undefined, page: Number.isInteger(Number(search.page)) && Number(search.page) > 0 && Number(search.page) <= 100000 ? Number(search.page) : 1, view: search.view === 'all' || search.view === 'focus' ? search.view : 'radar' }
}
export function PendingPage() {
  usePageTitle('Radar da Obra')
  const search = useSearch({ strict: false }) as PendingSearch
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore(state => state.user)
  const role = user!.role as PendingRole
  const view = search.view ?? 'radar'
  const query: PendingQuery = { type: search.type, priority: search.priority, workId: search.workId, q: search.q, page: search.page ?? 1, pageSize: 25 }
  const { data, isPending, isError, isFetching, refetch } = usePending(query)
  const start = useFocusSessionStore(state => state.start)
  const reset = useFocusSessionStore(state => state.reset)
  const scope = JSON.stringify([user?.userId, user?.organizationId, role, search.type, search.priority, search.workId, search.q])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (data) start(scope, data.radar.missions); else if (useFocusSessionStore.getState().context !== scope) reset() }, [data, scope, start, reset])
  function change(values: Partial<PendingSearch>) { void navigate({ to: '/pending', search: { ...search, page: 1, ...values } }) }
  const filtered = Boolean(search.type || search.priority || search.workId || search.q)
  if (isPending) return <PageLoading />
  if (!data) return <main className="pending-page"><h1>Radar da Obra</h1><p role="alert">Não foi possível carregar as pendências. {search.type === 'RECEIVABLE_OVERDUE' && role === 'SALES' ? 'Seu papel não permite consultar recebíveis.' : 'Tente novamente.'}</p><button className="pending-button" onClick={() => void refetch()}>Tentar novamente</button><button className="pending-button" onClick={() => change({ type: undefined, priority: undefined, workId: undefined, q: undefined })}>Limpar filtros</button></main>
  return <main className="pending-page"><header className="pending-header"><div><h1>Radar da Obra</h1><p>Prazos, dinheiro e evidências que precisam da sua atenção.</p></div><span className="pending-total">{data.total} pendência(s)</span></header>
    <div role="status" aria-live="polite" className="pending-update">{isFetching ? 'Atualizando Radar…' : `Atualizado às ${new Date(data.generatedAt).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}`}</div>
    {isError && <p className="pending-warning" role="alert">Não foi possível atualizar. Os dados anteriores continuam visíveis. <button className="pending-button" onClick={() => void refetch()}>Tentar novamente</button></p>}
    <div className="pending-filters"><label>Buscar<input key={search.q ?? ''} type="search" placeholder="Obra, cliente ou pendência" defaultValue={search.q ?? ''} maxLength={100} onChange={event => { const q = event.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => change({ q: q.trim() || undefined }), 300) }} /></label>
      <label>Tipo<select value={search.type ?? ''} onChange={event => change({ type: event.target.value as PendingType || undefined })}><option value="">Todos os tipos</option>{data.availableTypes.map(type => <option key={type} value={type}>{pendingLabels[type]}</option>)}</select></label>
      <label>Prioridade<select value={search.priority ?? ''} onChange={event => change({ priority: event.target.value as PendingPriority || undefined })}><option value="">Todas</option><option value="URGENT">Urgente</option><option value="ATTENTION">Atenção</option></select></label>
      {filtered && <button className="pending-button" onClick={() => change({ type: undefined, priority: undefined, workId: undefined, q: undefined })}>Limpar filtros</button>}
      {search.workId && <button className="pending-button" onClick={() => change({ workId: undefined })}>Obra selecionada ×</button>}
    </div>
    <nav className="pending-views" aria-label="Visualização de pendências">{([['radar', 'Radar'], ['focus', 'Foco'], ['all', 'Lista completa']] as const).map(([value, label]) => <button key={value} className="pending-button" aria-current={view === value ? 'page' : undefined} onClick={() => change({ view: value, page: query.page })}>{label}</button>)}</nav>
    <RadarBriefing data={data} role={role} filtered={filtered} />
    {!data.total ? <section className="pending-empty"><h2>{filtered ? 'Nenhum resultado neste recorte' : 'Tudo conferido por aqui'}</h2><p>{filtered ? 'Ajuste os filtros para encontrar outros registros.' : 'Nenhuma das quatro condições de pendência foi encontrada nos registros disponíveis.'}</p></section> : view === 'radar' ? <><NextMoves missions={data.radar.missions} role={role} returnTo={location.href} onFocus={() => change({ view: 'focus' })} /><WorkSignalsTable radar={data.radar} onWork={workId => change({ workId })} /></> : view === 'focus' ? <FocusSession role={role} returnTo={location.href} /> : <section><h2>Consulta completa</h2><ul className="pending-list" aria-label="Pendências">{data.items.map(item => <li key={item.id}><PendingItemCard item={item} role={role} returnTo={location.href} /></li>)}</ul>{!data.items.length && <p>Esta página não tem registros. Volte à primeira página.</p>}<div className="pending-pagination"><button className="pending-button" disabled={query.page <= 1} onClick={() => change({ page: query.page - 1 })}>Anterior</button><span>Página {query.page} · {data.total} resultado(s)</span><button className="pending-button" disabled={!data.hasMore} onClick={() => change({ page: query.page + 1 })}>Próxima</button></div></section>}
  </main>
}
