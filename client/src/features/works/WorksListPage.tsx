import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageLoading } from '@/components/PageLoading'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency, plural } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { useWorks } from './hooks'
import type { WorkListItem, WorkStatus } from './types'
import { filterWorks, formatWorkDate } from './works.utils'
import { businessToday, receivedShare, sortWorks, triageWork, type SortKey, type Triage, type TriageGroup } from './works-triage'
import type { WorksSearch } from './works-search'
import { WorkCreateForm } from './WorkCreateForm'
import { PlusIcon } from '@/components/PlusIcon'
import './works.css'
import './works-list.css'

const WORK_STATUSES: Array<{ value: WorkStatus; label: string }> = [
  { value: 'IN_PROGRESS', label: 'Em andamento' },
  { value: 'PLANNING', label: 'Planejamento' },
  { value: 'PAUSED', label: 'Pausadas' },
  { value: 'COMPLETED', label: 'Concluídas' },
  { value: 'CANCELLED', label: 'Canceladas' },
]

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: 'action', label: 'O que pede ação' },
  { value: 'deadline', label: 'Prazo final' },
  { value: 'contract', label: 'Maior contrato' },
  { value: 'name', label: 'Nome' },
]

const GROUPS: Array<{ id: TriageGroup; label: string }> = [
  { id: 'attention', label: 'Precisa de atenção' },
  { id: 'active', label: 'Em execução' },
  { id: 'planning', label: 'Planejamento' },
  { id: 'closed', label: 'Encerradas' },
]

const FOCUS: Array<{ id: NonNullable<WorksSearch['foco']>; one: string; many: string }> = [
  { id: 'late', one: 'atrasada', many: 'atrasadas' },
  { id: 'soon', one: 'etapa vence em 7 dias', many: 'etapas vencem em 7 dias' },
  { id: 'ready', one: 'pronta para encerrar', many: 'prontas para encerrar' },
]

const WORK_ICON = 'M2 21h20M5 21V9l7-5 7 5v12M9 21v-5h6v5M9 11h.01M15 11h.01'

type Row = { work: WorkListItem; triage: Triage }

const MAX_COURSES = 10

/** One course per stage in the brand's language: solid tijolo = feita, half = em andamento, dashed = projeto.
    Past ten stages the courses stand for shares of the obra instead of single stages. */
function Courses({ counts, progress }: { counts: WorkListItem['stageCounts']; progress: number }) {
  const total = counts.done + counts.doing + counts.planned
  if (total === 0) {
    return (
      <div className="wl-courses">
        <span className="wl-courses__empty">Sem etapas</span>
        <span className="wl-courses__pct">{progress}%</span>
      </div>
    )
  }
  const slots = Math.min(total, MAX_COURSES)
  const scale = slots / total
  const done = Math.round(counts.done * scale)
  const doing = Math.min(slots - done, Math.round(counts.doing * scale) || (counts.doing > 0 ? 1 : 0))
  const bricks = Array.from({ length: slots }, (_, i) => (i < done ? 'done' : i < done + doing ? 'doing' : 'planned'))
  return (
    <div className="wl-courses">
      <div className="wl-courses__bricks" role="img" aria-label={`${counts.done} de ${total} etapas feitas${counts.doing ? `, ${counts.doing} em andamento` : ''}`}>
        {bricks.map((state, i) => <i key={i} className={`is-${state}`} />)}
      </div>
      <span className="wl-courses__pct">
        {counts.done} de {total} · {progress}%
      </span>
    </div>
  )
}

function WorkRow({ row, onOpen }: { row: Row; onOpen: (id: string) => void }) {
  const { work, triage } = row
  const share = receivedShare(work)
  const hasContract = work.total !== null && work.total > 0
  const lateDeadline = triage.tone === 'late' && work.plannedEndAt
  // The name is the link (keyboard and screen readers); the rest of the row is a mouse shortcut to it.
  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest('a, button')) return
    if (window.getSelection()?.toString()) return
    onOpen(work.id)
  }
  return (
    <tr className={`works-list__row wl-row wl-row--${triage.tone}`} onClick={open}>
      <th scope="row" className="wl-cell wl-cell--work">
        <Link className="works-list__name wl-name" to={'/works/$id' as never} params={{ id: work.id } as never}>
          {work.name}
        </Link>
        <small>{work.clientName} · {work.code}</small>
      </th>
      <td className="wl-cell wl-cell--why">
        <span className="wl-why">
          {(triage.tone === 'late' || triage.tone === 'soon') && (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" /></svg>
          )}
          {triage.tone === 'ready' && (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          )}
          {triage.reason}
        </span>
        {triage.detail && <small>{triage.detail}</small>}
      </td>
      <td className="wl-cell wl-cell--stages"><Courses counts={work.stageCounts} progress={work.progress} /></td>
      <td className={`wl-cell wl-cell--date${lateDeadline ? ' is-late' : ''}${work.plannedEndAt ? '' : ' is-empty'}`}>
        {work.plannedEndAt ? <><span className="wl-mobile-label">Prazo </span>{formatWorkDate(work.plannedEndAt)}</> : 'Sem prazo'}
      </td>
      <td className="wl-cell wl-cell--money">
        {hasContract ? (
          <>
            <b>{formatCurrency(work.total!)}</b>
            <small>{share}% recebido</small>
          </>
        ) : (
          <span className="wl-muted">Sem contrato</span>
        )}
      </td>
    </tr>
  )
}

export function WorksListPage() {
  usePageTitle('Obras')
  const role = useAuthStore((state) => state.user?.role)
  const canCreate = role === 'ADMIN' || role === 'SALES'
  const [creating, setCreating] = useState(false)
  const { data: works, isLoading, error, refetch, isFetching } = useWorks()
  const search = useSearch({ strict: false }) as WorksSearch
  const navigate = useNavigate()
  const sort = search.ordem ?? 'action'

  const setSearch = (patch: Partial<WorksSearch>) => {
    void navigate({ to: '/works' as never, search: ((prev: WorksSearch) => ({ ...prev, ...patch })) as never, replace: true })
  }
  const clear = () => void navigate({ to: '/works' as never, search: {} as never, replace: true })
  const openWork = (id: string) => void navigate({ to: '/works/$id' as never, params: { id } as never })

  const rows = useMemo<Row[]>(() => {
    const today = businessToday()
    return (works ?? []).map((work) => ({ work, triage: triageWork(work, today) }))
  }, [works])

  const counts = useMemo(() => ({
    late: rows.filter((r) => r.triage.tone === 'late').length,
    soon: rows.filter((r) => r.triage.tone === 'soon').length,
    ready: rows.filter((r) => r.triage.tone === 'ready').length,
    attention: rows.filter((r) => r.triage.group === 'attention').length,
    receivable: rows
      .filter((r) => r.work.total !== null && r.work.status !== 'CANCELLED')
      .reduce((sum, r) => sum + Math.max(0, (r.work.total ?? 0) - r.work.paidAmount), 0),
  }), [rows])

  const visible = useMemo(() => {
    const byText = new Set(filterWorks(rows.map((r) => r.work), { search: search.q, status: search.situacao }).map((w) => w.id))
    const filtered = rows.filter((r) => byText.has(r.work.id) && (!search.foco || r.triage.tone === search.foco))
    return sortWorks(filtered, sort)
  }, [rows, search.q, search.situacao, search.foco, sort])

  const filtering = Boolean(search.q || search.situacao || search.foco)

  if (isLoading) return <PageLoading />
  if (error) {
    return (
      <div className="works-page">
        <div className="wl-error" role="alert">
          <p><strong>Não foi possível carregar as obras.</strong> Verifique a conexão e tente de novo.</p>
          <button className="p-btn p-btn--secondary" type="button" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? 'Carregando…' : 'Tentar novamente'}
          </button>
        </div>
      </div>
    )
  }

  const total = works?.length ?? 0
  const onFocusKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && search.q) setSearch({ q: undefined })
  }

  return (
    <div className="works-page wl-page">
      <header className="wl-head">
        <div>
          <h1>Obras</h1>
          <p className="wl-head__count" aria-live="polite">
            {filtering ? `${visible.length} de ${plural(total, 'obra', 'obras')}` : plural(total, 'obra', 'obras')}
            {counts.attention > 0 && !filtering && <> · {plural(counts.attention, 'precisa', 'precisam')} de atenção</>}
            {counts.receivable > 0 && <span className="wl-head__receivable"> · {formatCurrency(counts.receivable)} a receber</span>}
          </p>
        </div>
        {canCreate && (
          <button className="p-btn p-btn--primary" type="button" aria-expanded={creating} onClick={() => setCreating((value) => !value)}>
            {creating ? 'Fechar cadastro' : <><PlusIcon />Nova obra</>}
          </button>
        )}
      </header>

      {creating && <WorkCreateForm onClose={() => setCreating(false)} />}

      {total > 0 && (
        <div className="wl-attention" role="group" aria-label="Precisa de atenção">
          {FOCUS.map((focus) => {
            const n = counts[focus.id]
            const on = search.foco === focus.id
            return (
              <button
                key={focus.id}
                type="button"
                className={`wl-chip wl-chip--${focus.id}${on ? ' is-on' : ''}${n === 0 ? ' is-zero' : ''}`}
                aria-pressed={on}
                disabled={n === 0 && !on}
                onClick={() => setSearch({ foco: on ? undefined : focus.id })}
              >
                <b>{n}</b> {n === 1 ? focus.one : focus.many}
              </button>
            )
          })}
          {counts.receivable > 0 && (
            <span className="wl-receivable"><b>{formatCurrency(counts.receivable)}</b> a receber nos contratos</span>
          )}
        </div>
      )}

      {total > 0 && (
        <div className="wl-tools">
          <label className="wl-search">
            <span className="sr-only">Buscar obra</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z" /></svg>
            <input
              type="search"
              placeholder="Buscar obra, cliente, código ou endereço"
              value={search.q ?? ''}
              onChange={(event) => setSearch({ q: event.target.value || undefined })}
              onKeyDown={onFocusKey}
            />
          </label>
          <label className="wl-select">
            <span>Situação</span>
            <select value={search.situacao ?? ''} onChange={(event) => setSearch({ situacao: (event.target.value || undefined) as WorkStatus | undefined })}>
              <option value="">Todas</option>
              {WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="wl-select">
            <span>Ordenar</span>
            <select value={sort} onChange={(event) => setSearch({ ordem: event.target.value === 'action' ? undefined : event.target.value as SortKey })}>
              {SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {filtering && <button className="p-btn p-btn--ghost p-btn--sm" type="button" onClick={clear}>Limpar filtros</button>}
        </div>
      )}

      {total === 0 ? (
        <section className="wl-panel">
          <EmptyState
            iconPath={WORK_ICON}
            title="Nenhuma obra ainda"
            description="Orçamentos aceitos viram obras automaticamente. Você também pode cadastrar uma obra direto aqui para acompanhar etapas, prazos e gastos."
            action={canCreate && !creating ? <button className="p-btn p-btn--primary" type="button" onClick={() => setCreating(true)}>Cadastrar primeira obra</button> : undefined}
          />
        </section>
      ) : visible.length === 0 ? (
        <section className="wl-panel">
          {search.foco === 'late' && !search.q && !search.situacao ? (
            <div className="wl-calm" role="status">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              <div><strong>Nenhuma obra atrasada.</strong> Todas as etapas estão dentro do prazo.</div>
              <button className="p-btn p-btn--secondary p-btn--sm" type="button" onClick={clear}>Ver todas as obras</button>
            </div>
          ) : (
            <EmptyState
              iconPath={WORK_ICON}
              title="Nenhuma obra com esses filtros"
              description="Tente outro termo ou limpe os filtros para ver todas as obras."
              action={<button className="p-btn p-btn--secondary" type="button" onClick={clear}>Limpar filtros</button>}
            />
          )}
        </section>
      ) : (
        <WorksTable rows={visible} grouped={sort === 'action'} showClosed={Boolean(search.encerradas) || search.situacao === 'COMPLETED' || search.situacao === 'CANCELLED'} onToggleClosed={(value) => setSearch({ encerradas: value || undefined })} onOpen={openWork} />
      )}
    </div>
  )
}

function WorksTable({ rows, grouped, showClosed, onToggleClosed, onOpen }: {
  rows: Row[]
  grouped: boolean
  showClosed: boolean
  onToggleClosed: (value: boolean) => void
  onOpen: (id: string) => void
}) {
  const head = (
    <thead>
      <tr>
        <th scope="col">Obra</th>
        <th scope="col">O que pede</th>
        <th scope="col">Etapas</th>
        <th scope="col">Prazo final</th>
        <th scope="col" className="wl-num">Contrato · recebido</th>
      </tr>
    </thead>
  )

  if (!grouped) {
    return (
      <section className="wl-panel">
        <table className="wl-table">
          {head}
          <tbody>{rows.map((row) => <WorkRow key={row.work.id} row={row} onOpen={onOpen} />)}</tbody>
        </table>
      </section>
    )
  }

  return (
    <section className="wl-panel">
      <table className="wl-table">
        {head}
        {GROUPS.map((group) => {
          const groupRows = rows.filter((row) => row.triage.group === group.id)
          if (groupRows.length === 0) return null
          const collapsed = group.id === 'closed' && !showClosed
          return (
            <tbody key={group.id} className={`wl-group wl-group--${group.id}`}>
              <tr className="wl-group__head">
                <th scope="rowgroup" colSpan={5}>
                  <span>{group.label}</span>
                  <span className="wl-group__count">{groupRows.length}</span>
                  {group.id === 'closed' && (
                    <button className="p-btn p-btn--ghost p-btn--sm" type="button" aria-expanded={!collapsed} onClick={() => onToggleClosed(collapsed)}>
                      {collapsed ? 'Mostrar' : 'Ocultar'}
                    </button>
                  )}
                </th>
              </tr>
              {!collapsed && groupRows.map((row) => <WorkRow key={row.work.id} row={row} onOpen={onOpen} />)}
            </tbody>
          )
        })}
      </table>
    </section>
  )
}
