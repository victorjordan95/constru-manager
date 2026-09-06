import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageLoading } from '@/components/PageLoading'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency } from '@/lib/format'
import { useWorks } from './hooks'
import type { WorkListItem, WorkStatus } from './types'
import { filterWorks, formatWorkDate } from './works.utils'
import { WorkStatusBadge } from './WorkStatusBadge'
import { WorkCreateForm } from './WorkCreateForm'
import { useAuthStore } from '@/stores/authStore'
import './works.css'

const WORK_STATUSES: Array<{ value: WorkStatus; label: string }> = [
  { value: 'PLANNING', label: 'Planejamento' },
  { value: 'IN_PROGRESS', label: 'Em andamento' },
  { value: 'PAUSED', label: 'Pausadas' },
  { value: 'COMPLETED', label: 'Concluídas' },
  { value: 'CANCELLED', label: 'Canceladas' },
]

const WORK_ICON = 'M4 5h16M4 12h16M4 19h16M7 3v4M17 10v4M10 17v4'

function Progress({ value }: { value: number }) {
  return (
    <div className="works-progress" aria-label={`${value}% concluído`}>
      <div className="works-progress__track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="works-progress__fill" style={{ width: `${value}%` }} />
      </div>
      <strong>{value}%</strong>
    </div>
  )
}

function WorkRow({ work }: { work: WorkListItem }) {
  return (
    <article className="works-list__row">
      <div>
        <span className="works-list__label">{work.code}</span>
        <Link className="works-list__name" to={'/works/$id' as never} params={{ id: work.id } as never}>
          {work.name}
        </Link>
        <div className="works-list__muted">{work.clientName}{work.quoteNumber !== null ? ` · orçamento #${work.quoteNumber}` : ''}</div>
        {work.overdue && <div className="works-overdue"><span aria-hidden="true">!</span> Atrasada</div>}
      </div>
      <div>
        <span className="works-list__label">Status</span>
        <WorkStatusBadge status={work.status} />
      </div>
      <div>
        <span className="works-list__label">Progresso</span>
        <Progress value={work.progress} />
        <div className="works-list__muted">
          Próxima: {work.nextStage ? `${work.nextStage.name}${work.nextStage.dueDate ? ` · ${formatWorkDate(work.nextStage.dueDate)}` : ''}` : 'nenhuma'}
        </div>
      </div>
      <div>
        <span className="works-list__label">Prazo final</span>
        <strong>{formatWorkDate(work.plannedEndAt)}</strong>
        <div className="works-list__muted">{work.total === null ? 'Sem contrato vinculado' : formatCurrency(work.total)}</div>
      </div>
      <div className="works-list__actions">
        <Link to={'/works/$id' as never} params={{ id: work.id } as never}>
          <button className="works-action-button" type="button">Abrir</button>
        </Link>
      </div>
    </article>
  )
}

export function WorksListPage() {
  usePageTitle('Obras')
  const role = useAuthStore(state => state.user?.role)
  const canCreate = role === 'ADMIN' || role === 'SALES'
  const [creating, setCreating] = useState(false)
  const { data: works, isLoading, error } = useWorks()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<WorkStatus | ''>('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)

  const filteredWorks = useMemo(
    () => filterWorks(works ?? [], { search, status: status || undefined, onlyOverdue }),
    [works, search, status, onlyOverdue],
  )
  const metrics = useMemo(() => {
    const rows = works ?? []
    return {
      inProgress: rows.filter((work) => work.status === 'IN_PROGRESS').length,
      overdue: rows.filter((work) => work.overdue).length,
      completed: rows.filter((work) => work.status === 'COMPLETED').length,
      averageProgress: rows.length ? Math.round(rows.reduce((total, work) => total + work.progress, 0) / rows.length) : 0,
    }
  }, [works])

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Não foi possível carregar as obras.</p>

  return (
    <div className="works-page">
      <header className="works-page__header">
        <div>
          <h1>Obras</h1>
          <p className="works-page__eyebrow">Acompanhe prazos, etapas e o próximo passo de cada execução.</p>
        </div>
        {canCreate && <button className="works-action-button works-action-button--primary" type="button" aria-expanded={creating} onClick={() => setCreating(value => !value)}>{creating ? 'Fechar cadastro' : '+ Nova obra'}</button>}
      </header>

      {creating && <WorkCreateForm onClose={() => setCreating(false)} />}

      <section className="works-metrics" aria-label="Resumo das obras">
        <button className="works-metric" type="button" onClick={() => { setStatus('IN_PROGRESS'); setOnlyOverdue(false) }}>
          <span className="works-metric__label">Em andamento</span>
          <strong className="works-metric__value">{metrics.inProgress}</strong>
        </button>
        <button className={`works-metric${metrics.overdue > 0 ? ' works-metric--attention' : ''}`} type="button" onClick={() => setOnlyOverdue((value) => !value)}>
          <span className="works-metric__label">Atrasadas</span>
          <strong className="works-metric__value">{metrics.overdue}</strong>
        </button>
        <button className="works-metric" type="button" onClick={() => { setStatus('COMPLETED'); setOnlyOverdue(false) }}>
          <span className="works-metric__label">Concluídas</span>
          <strong className="works-metric__value">{metrics.completed}</strong>
        </button>
        <div className="works-metric">
          <span className="works-metric__label">Progresso médio</span>
          <strong className="works-metric__value">{metrics.averageProgress}%</strong>
        </div>
      </section>

      <section className="works-panel" aria-label="Lista de obras">
        <div className="works-filter-bar">
          <input aria-label="Buscar obra ou cliente" placeholder="Buscar obra ou cliente" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="Filtrar por status" value={status} onChange={(event) => setStatus(event.target.value as WorkStatus | '')}>
            <option value="">Todos os status</option>
            {WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <label className="works-filter-bar__toggle">
            <input type="checkbox" checked={onlyOverdue} onChange={(event) => setOnlyOverdue(event.target.checked)} />
            Mostrar atrasadas
          </label>
          {(search || status || onlyOverdue) && (
            <button className="works-action-button" type="button" onClick={() => { setSearch(''); setStatus(''); setOnlyOverdue(false) }}>Limpar filtros</button>
          )}
        </div>

        {!works || works.length === 0 ? (
          <EmptyState iconPath={WORK_ICON} title="Nenhuma obra criada" description="Cadastre uma obra para acompanhar gastos, prazos e execução. Orçamentos aceitos também geram obras automaticamente." action={canCreate && !creating ? <button className="works-action-button works-action-button--primary" type="button" onClick={() => setCreating(true)}>Criar primeira obra</button> : undefined} />
        ) : filteredWorks.length === 0 ? (
          <EmptyState iconPath={WORK_ICON} title="Nenhuma obra encontrada" description="Tente outro termo ou limpe os filtros para ver todas as obras." action={<button className="works-action-button" type="button" onClick={() => { setSearch(''); setStatus(''); setOnlyOverdue(false) }}>Limpar filtros</button>} />
        ) : (
          <div className="works-list">
            {filteredWorks.map((work) => <WorkRow key={work.id} work={work} />)}
          </div>
        )}
      </section>
    </div>
  )
}
