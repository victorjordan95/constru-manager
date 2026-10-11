import { PendingReturnLink } from '@/features/pending/SourceLink'
import { validateSourceSearch } from '@/features/pending/source-search'
import '@/features/pending/pending.css'
import { WorkReceiptForm } from './WorkReceiptForm'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useSearch } from '@tanstack/react-router'
import { api } from '@/lib/axios'
import { Breadcrumb } from '@/components/Breadcrumb'
import { PageLoading } from '@/components/PageLoading'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency, todayInputValue } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { uploadWorkFile } from './api'
import { commercialMessage } from './commercial-error'
import { useWork } from './hooks'
import { useWorkCosts, workCostsKey, type Cost, type LinkableSale } from './costs.types'
import { analyzeWorkCosts, filterByStage, type StageFilter } from './work-cost-analytics'
import { CategoryComposition, LargestCosts, SpendingTimeline, StageComparison } from './WorkCostCharts'
import { WorkCostDialog } from './WorkCostDialog'
import { WorkIcon } from './WorkIcon'
import { WorkSection } from './WorkSection'
import { WorkTabs } from './WorkTabs'
import { closingBlockerLabel, costAmountFromForm, parseQuantity } from './work-financial'
import { downloadCsv, parseBudgetCsv, parseMoney, type BudgetRow } from './work-csv'
import { useQuery } from '@tanstack/react-query'
import './works.css'
import './work-commercial.css'

const toDate = (value: string) => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
const costStatusName = (status: Cost['status']) => status === 'PAID' ? 'Pago' : status === 'CANCELLED' ? 'Cancelado' : 'Comprometido'
type StatusFilter = 'ALL' | 'OPEN' | 'PAID' | 'CANCELLED'

export function WorkCostsPage() {
  const { costId, action, returnTo } = useSearch({ strict: false }) as ReturnType<typeof validateSourceSearch>
  const { id } = useParams({ strict: false }) as { id: string }
  const { data: work, isLoading: workLoading } = useWork(id)
  const { data, isLoading, isError, refetch } = useWorkCosts(id)
  const role = useAuthStore(state => state.user?.role)
  const canBudget = role === 'ADMIN' || role === 'SALES'
  const canRecordCost = canBudget || role === 'FINANCE'
  const canPay = role === 'ADMIN' || role === 'FINANCE'
  const openClosure = data?.financialClosures.find(closure => !closure.reopenedAt)
  const qc = useQueryClient()
  const key = workCostsKey(id)

  const { data: linkableSales = [] } = useQuery({
    queryKey: ['works', 'linkable-sales'],
    queryFn: async () => (await api.get<LinkableSale[]>('/works/linkable-sales')).data,
    enabled: canBudget && Boolean(work) && !work?.saleId,
  })

  const [receiptCostId, setReceiptCostId] = useState<string | null>(null)
  const [mode, setMode] = useState<'cost' | 'budget' | null>(null)
  const [payingCostId, setPayingCostId] = useState<string | null>(null)
  const [receiptUpload, setReceiptUpload] = useState<File | null>(null)
  const [linkSaleId, setLinkSaleId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState<BudgetRow[] | null>(null)
  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [categoryFilter, setCategoryFilter] = useState('')
  const requestKey = useRef(crypto.randomUUID())
  const paymentKey = useRef(crypto.randomUUID())
  const importKey = useRef(crypto.randomUUID())

  usePageTitle(work ? `Custos · ${work.name}` : 'Custos e margem')

  const stages = useMemo(() => work?.stages ?? [], [work?.stages])
  const knownStageIds = useMemo(() => new Set(stages.map(stage => stage.id)), [stages])

  const scoped = useMemo(() => {
    if (!data) return null
    const costs = filterByStage(data.costs, stageFilter, knownStageIds)
    const budgetLines = filterByStage(data.budgetLines, stageFilter, knownStageIds)
    return { costs, budgetLines, analytics: analyzeWorkCosts(costs, budgetLines, stages) }
  }, [data, knownStageIds, stageFilter, stages])

  const categories = useMemo(() => [...new Set((data?.costs ?? []).map(cost => cost.category))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [data?.costs])

  const visibleCosts = useMemo(() => (scoped?.costs ?? []).filter(cost => {
    if (categoryFilter && cost.category !== categoryFilter) return false
    if (statusFilter === 'ALL') return true
    if (statusFilter === 'PAID') return cost.status === 'PAID'
    if (statusFilter === 'CANCELLED') return cost.status === 'CANCELLED'
    return cost.status === 'COMMITTED'
  }), [categoryFilter, scoped?.costs, statusFilter])

  const closingRows = useMemo(() => {
    const rows = new Map<string, { category: string; paid: number; committed: number; cancelled: number }>()
    for (const cost of scoped?.costs ?? []) {
      const row = rows.get(cost.category) ?? { category: cost.category, paid: 0, committed: 0, cancelled: 0 }
      row.paid += cost.paidAmount
      row.committed += cost.remainingAmount
      if (cost.status === 'CANCELLED') row.cancelled += cost.amount
      rows.set(cost.category, row)
    }
    return [...rows.values()].sort((a, b) => b.paid + b.committed - a.paid - a.committed)
  }, [scoped?.costs])

  const mutation = useMutation({
    mutationFn: async ({ path, body, method = 'post' }: { path: string; body?: unknown; method?: 'post' | 'delete' }) =>
      method === 'delete' ? api.delete(`/works/${id}/${path}`) : api.post(`/works/${id}/${path}`, body),
    onSuccess: async () => {
      setError('')
      setNotice('Registro salvo.')
      await Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['works'] }), qc.invalidateQueries({ queryKey: ['finance'] }), qc.invalidateQueries({ queryKey: ['pending'] })])
    },
    onError: caught => setError(commercialMessage(caught)),
  })

  useEffect(() => {
    if (costId) { setStageFilter('ALL'); setStatusFilter('ALL'); setCategoryFilter(''); if (action === 'receipt') setReceiptCostId(costId) }
  }, [costId, action])
  useEffect(() => { if (costId && data) { const node = document.getElementById(`cost-${costId}`); node?.focus(); node?.scrollIntoView({ block: 'center' }) } }, [costId, data, stageFilter, statusFilter, categoryFilter])

  const stageName = (stageId: string | null) => stages.find(stage => stage.id === stageId)?.name ?? 'Sem etapa'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!work) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setError('')
    try {
      const stageId = String(form.get('stageId')) || null
      if (mode === 'budget') {
        await mutation.mutateAsync({ path: 'budget', body: { lines: [{ description: String(form.get('description')), amount: parseMoney(String(form.get('amount'))), stageId }], requestKey: requestKey.current } })
      } else {
        const quantityText = String(form.get('quantity'))
        const unitAmountText = String(form.get('unitAmount'))
        let receiptFileId = String(form.get('receiptFileId')) || null
        if (receiptUpload) {
          const uploaded = await uploadWorkFile(work.id, receiptUpload, 'RECEIPT', `Comprovante de ${String(form.get('description'))}`)
          receiptFileId = uploaded.id
          await qc.invalidateQueries({ queryKey: ['works', work.id] })
        }
        await mutation.mutateAsync({ path: 'costs', body: {
          description: String(form.get('description')),
          amount: costAmountFromForm(String(form.get('amount')), quantityText, unitAmountText),
          stageId,
          category: String(form.get('category')),
          supplierName: String(form.get('supplierName')) || null,
          quantity: quantityText ? parseQuantity(quantityText) : null,
          unit: String(form.get('unit')) || null,
          unitAmount: unitAmountText ? parseMoney(unitAmountText) : null,
          incurredAt: String(form.get('incurredAt')) || null,
          dueDate: String(form.get('dueDate')) || null,
          receiptFileId,
          requestKey: requestKey.current,
        } })
      }
      requestKey.current = crypto.randomUUID()
      setReceiptUpload(null)
      setMode(null)
      formElement.reset()
    } catch (caught) { setError(commercialMessage(caught)) }
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>, cost: Cost) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await mutation.mutateAsync({ path: `costs/${cost.id}/payments`, body: { amount: parseMoney(String(form.get('amount'))), paidAt: String(form.get('paidAt')), requestKey: paymentKey.current } })
      paymentKey.current = crypto.randomUUID()
      setPayingCostId(null)
    } catch (caught) { setError(commercialMessage(caught)) }
  }

  function openForm(next: 'cost' | 'budget') {
    requestKey.current = crypto.randomUUID()
    setMode(next)
    setReceiptUpload(null)
    setError('')
    setNotice('')
  }

  async function saveBudgetRevision() {
    const note = window.prompt('Motivo desta versão do orçamento (opcional):', '')
    if (note === null) return
    await mutation.mutateAsync({ path: 'budget/revisions', body: { note: note || null, requestKey: crypto.randomUUID() } })
  }

  async function linkSale() {
    if (!linkSaleId) return
    await mutation.mutateAsync({ path: 'link-sale', body: { saleId: linkSaleId } })
    setLinkSaleId('')
  }

  if (workLoading || isLoading) return <PageLoading />
  if (!work) return <p style={{ color: 'var(--color-danger)' }}>Obra não encontrada.</p>

  const wholeWork = stageFilter === 'ALL'
  const analytics = scoped?.analytics
  const scopeLabel = stageFilter === 'ALL' ? 'toda a obra' : stageFilter === 'NONE' ? 'gastos sem etapa' : `etapa ${stageName(stageFilter)}`

  return (
    <div className="works-page works-costs-page" role="region" aria-label="Custos e margem">
      <Breadcrumb items={[{ label: 'Obras', to: '/works' }, { label: work.name, to: '/works/$id', params: { id: work.id } }, { label: 'Custos e margem' }]} />

      <header className="works-detail__header">
        <div className="works-detail__identity">
          <h1>Custos e margem</h1>
          <p className="works-detail__client">{work.code} · {work.name}</p>
        </div>
        {(canRecordCost || canBudget) && (
          <div className="works-detail__header-tools">
            {canRecordCost && <button className="works-action-button works-action-button--primary" type="button" onClick={() => openForm('cost')}>
              <WorkIcon name="plus" />Registrar custo
            </button>}
            {canBudget && <button className="works-action-button" type="button" onClick={() => openForm('budget')}>Orçar custo</button>}
          </div>
        )}
      </header>

      <WorkTabs workId={work.id} />

      {isError && <p role="alert" className="commercial-error">Não foi possível carregar os custos. <button className="works-action-button" onClick={() => void refetch()}>Tentar novamente</button></p>}
      {error && <p className="commercial-error" role="alert">{error}</p>}
      {notice && <p className="commercial-notice" role="status">{notice}</p>}

      {!work.saleId && canBudget && linkableSales.length > 0 && (
        <div className="commercial-link-card">
          <div><strong>Este orçamento chegou depois?</strong><span>Vincule uma venda aceita sem perder o histórico desta obra.</span></div>
          <select aria-label="Venda para vincular" value={linkSaleId} onChange={event => setLinkSaleId(event.target.value)}>
            <option value="">Selecione uma venda</option>
            {linkableSales.map(sale => <option key={sale.id} value={sale.id}>#{sale.quoteNumber} · {sale.clientName} · {formatCurrency(sale.total)}</option>)}
          </select>
          <button className="works-action-button" disabled={!linkSaleId || mutation.isPending} onClick={() => void linkSale()}>Vincular orçamento</button>
        </div>
      )}

      {data && analytics && (
        <>
          <div className="works-costs-filters" role="group" aria-label="Filtros de custo">
            <label>
              Etapa
              <select value={stageFilter} onChange={event => setStageFilter(event.target.value as StageFilter)}>
                <option value="ALL">Todas as etapas</option>
                {stages.map(stage => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
                <option value="NONE">Sem etapa</option>
              </select>
            </label>
            <label>
              Categoria
              <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
                <option value="">Todas as categorias</option>
                {categories.map(category => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label>
              Situação
              <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as StatusFilter)}>
                <option value="ALL">Todas</option>
                <option value="OPEN">A pagar</option>
                <option value="PAID">Pagos</option>
                <option value="CANCELLED">Cancelados</option>
              </select>
            </label>
            {(stageFilter !== 'ALL' || categoryFilter || statusFilter !== 'ALL') && (
              <button type="button" className="works-action-button works-costs-filters__reset" onClick={() => { setStageFilter('ALL'); setCategoryFilter(''); setStatusFilter('ALL') }}>Limpar filtros</button>
            )}
          </div>

          <div className="works-costs-metrics">
            {wholeWork && (
              <div className="works-costs-metric">
                <span>Contrato</span>
                <strong>{data.summary.revenue === null ? 'Não vinculado' : formatCurrency(data.summary.revenue)}</strong>
              </div>
            )}
            <div className="works-costs-metric">
              <span>Custo previsto</span>
              <strong>{formatCurrency(wholeWork ? data.summary.forecast : Math.max(analytics.budget, analytics.recorded))}</strong>
            </div>
            <div className="works-costs-metric">
              <span>Pago</span>
              <strong>{formatCurrency(wholeWork ? data.summary.paid : analytics.paid)}</strong>
            </div>
            <div className="works-costs-metric">
              <span>A pagar</span>
              <strong>{formatCurrency(wholeWork ? data.summary.committed : analytics.committed)}</strong>
            </div>
            {wholeWork ? (
              <div className={`works-costs-metric works-costs-metric--result${data.summary.margin !== null && data.summary.margin < 0 ? ' commercial-negative' : ''}`}>
                <span>Margem prevista</span>
                <strong>{data.summary.margin === null ? 'Não definida' : formatCurrency(data.summary.margin)}</strong>
                {data.summary.marginPercent !== null && <small>{data.summary.marginPercent.toFixed(1).replace('.', ',')}% do contrato</small>}
              </div>
            ) : (
              <div className="works-costs-metric works-costs-metric--result">
                <span>Orçado para a etapa</span>
                <strong>{analytics.budget ? formatCurrency(analytics.budget) : 'Sem orçamento'}</strong>
                {analytics.budget > 0 && <small>{formatCurrency(analytics.budget - analytics.recorded)} de saldo</small>}
              </div>
            )}
          </div>

          <p className="commercial-explanation">
            {wholeWork
              ? data.summary.marginPercent === null
                ? 'Sem contrato vinculado, a margem ainda não está definida. Os gastos são acompanhados normalmente.'
                : 'O previsto por etapa usa o maior valor entre orçamento e compromissos.'
              : `Números de ${scopeLabel}. Contrato e margem são da obra inteira e voltam ao limpar o filtro.`}
            {wholeWork && work.areaM2 ? ` Custo apurado por m²: ${formatCurrency(Math.round(data.summary.recorded / work.areaM2))} em ${work.areaM2.toLocaleString('pt-BR')} m².` : ''}
          </p>

          <div className="works-costs-charts">
            <SpendingTimeline data={analytics} budget={analytics.budget} />
            <CategoryComposition data={analytics} order={categories} />
            <LargestCosts data={analytics} />
            <StageComparison data={analytics} />
          </div>

          {(work.status === 'COMPLETED' || openClosure) && (
            <WorkSection name="closing" title="Fechamento financeiro" description="Conferência do custo final e versões preservadas." summary={openClosure ? `Fechado em ${toDate(openClosure.createdAt)}` : data.financialClosures.length ? 'Reaberto para ajustes' : 'Aguardando conferência'}>
              <div className="works-costs-metrics works-costs-metrics--compact">
                <div className="works-costs-metric"><span>Total apurado</span><strong>{formatCurrency(data.summary.recorded)}</strong></div>
                <div className="works-costs-metric"><span>Pago</span><strong>{formatCurrency(data.summary.paid)}</strong></div>
                <div className="works-costs-metric"><span>Pendente</span><strong>{formatCurrency(data.summary.committed)}</strong></div>
                <div className="works-costs-metric"><span>Cancelado</span><strong>{formatCurrency(data.summary.cancelled)}</strong></div>
                <div className="works-costs-metric"><span>Orçamento atual</span><strong>{data.summary.budget ? formatCurrency(data.summary.budget) : 'Sem orçamento'}</strong></div>
                <div className="works-costs-metric"><span>Diferença</span><strong className={data.summary.budget > 0 && data.summary.budget - data.summary.recorded < 0 ? 'commercial-negative' : ''}>{data.summary.budget ? formatCurrency(data.summary.budget - data.summary.recorded) : 'Sem orçamento'}</strong></div>
              </div>
              {openClosure && <p className="commercial-explanation">Gastos, pagamentos, orçamento e aditivos ficam bloqueados enquanto o fechamento estiver em vigor.</p>}
              {openClosure && canPay && <button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Reabrir o fechamento financeiro para ajustes? O fechamento atual fica preservado no histórico.')) mutation.mutate({ path: 'financial-closures/reopen' }) }}>Reabrir fechamento</button>}
              {!openClosure && !data.closingCheck.ready && <div className="commercial-check"><strong>Antes de fechar:</strong><ul>{data.closingCheck.blockers.map(blocker => <li key={blocker.code}>{closingBlockerLabel(blocker)}</li>)}</ul></div>}
              {!openClosure && canPay && data.closingCheck.ready && <button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => mutation.mutate({ path: 'financial-closures', body: { requestKey: crypto.randomUUID() } })}>{data.financialClosures.length ? 'Salvar novo fechamento' : 'Concluir fechamento financeiro'}</button>}
              <div className="works-costs-table">
                <table>
                  <caption>Fechamento por categoria · {scopeLabel}</caption>
                  <thead><tr><th>Categoria</th><th>Pago</th><th>Pendente</th><th>Cancelado</th><th>Apurado</th></tr></thead>
                  <tbody>{closingRows.map(row => <tr key={row.category}><th>{row.category}</th><td>{formatCurrency(row.paid)}</td><td>{formatCurrency(row.committed)}</td><td>{formatCurrency(row.cancelled)}</td><td><strong>{formatCurrency(row.paid + row.committed)}</strong></td></tr>)}</tbody>
                </table>
              </div>
            </WorkSection>
          )}

          {returnTo && <PendingReturnLink returnTo={returnTo} />}
          {costId && !data.costs.some(cost => cost.id === costId) && <p role="status">Custo indisponível nesta obra.</p>}
          <WorkSection
            name="costs-list"
            forceOpen={Boolean(costId)}
            title="Compromissos e pagamentos"
            description={`Materiais, mão de obra e serviços de ${scopeLabel}.`}
            summary={`${visibleCosts.length} ${visibleCosts.length === 1 ? 'registro' : 'registros'}`}
          >
            {!visibleCosts.length ? (
              <p className="works-list__muted works-empty-copy">{scoped?.costs.length ? 'Nenhum gasto corresponde aos filtros atuais.' : 'Registre materiais, mão de obra e serviços para acompanhar o custo final.'}</p>
            ) : (
              <ul className="commercial-list commercial-cost-list">
                {visibleCosts.map(cost => (
                  <li key={cost.id} id={`cost-${cost.id}`} tabIndex={-1} data-source-focus={costId === cost.id}>
                    <div className="commercial-cost">
                      <strong>{cost.description} · {formatCurrency(cost.amount)}</strong>
                      <span>{stageName(cost.stageId)} · {cost.category} · {costStatusName(cost.status)}{cost.supplierName ? ` · ${cost.supplierName}` : ''}</span>
                      {cost.quantity && <span>{Number(cost.quantity).toLocaleString('pt-BR')} {cost.unit ?? 'un.'}{cost.unitAmount ? ` × ${formatCurrency(cost.unitAmount)}` : ''}</span>}
                      <div className="commercial-cost__balance">
                        <span>Pago <b>{formatCurrency(cost.paidAmount)}</b></span>
                        <span>Saldo <b>{formatCurrency(cost.remainingAmount)}</b></span>
                        {cost.incurredAt && <span>Gasto em {toDate(cost.incurredAt)}</span>}
                        {cost.dueDate && <span>Vence {toDate(cost.dueDate)}</span>}
                      </div>
                      {cost.receiptFileId && work.files.find(file => file.id === cost.receiptFileId) && <a href={work.files.find(file => file.id === cost.receiptFileId)!.downloadUrl} target="_blank" rel="noreferrer">Ver comprovante</a>}
                      {cost.payments.length > 0 && (
                        <details>
                          <summary>{cost.payments.length} {cost.payments.length === 1 ? 'pagamento' : 'pagamentos'}</summary>
                          <ul className="commercial-payments">
                            {cost.payments.map(payment => (
                              <li key={payment.id}>
                                <span>{toDate(payment.paidAt)} · {formatCurrency(payment.amount)}</span>
                                {canPay && cost.status !== 'CANCELLED' && <button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Estornar este pagamento do Livro Caixa?')) mutation.mutate({ path: `costs/${cost.id}/payments/${payment.id}`, method: 'delete' }) }}>Estornar</button>}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                    {canPay && cost.status !== 'CANCELLED' && (
                      <div className="commercial-cost__actions">
                        {cost.remainingAmount > 0 && <button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => { paymentKey.current = crypto.randomUUID(); setPayingCostId(cost.id) }}>Registrar pagamento</button>}
                        {cost.payments.length === 0 && <button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Cancelar este custo?')) mutation.mutate({ path: `costs/${cost.id}/cancel` }) }}>Cancelar custo</button>}
                      </div>
                    )}
                    {canBudget && !openClosure && cost.status !== 'CANCELLED' && <button className="works-action-button" onClick={() => setReceiptCostId(receiptCostId === cost.id ? null : cost.id)}>{cost.receiptFileId ? 'Trocar comprovante' : 'Vincular comprovante'}</button>}
                    {receiptCostId === cost.id && canBudget && !openClosure && cost.status !== 'CANCELLED' && <WorkReceiptForm workId={id} costId={cost.id} onSaved={() => { setReceiptCostId(null); setNotice('Comprovante vinculado.') }} />}
                    {payingCostId === cost.id && (
                      <form className="commercial-payment-form" onSubmit={event => void submitPayment(event, cost)}>
                        <label>Valor<input name="amount" inputMode="decimal" defaultValue={(cost.remainingAmount / 100).toFixed(2).replace('.', ',')} required /></label>
                        <label>Data<input name="paidAt" type="date" defaultValue={todayInputValue()} required /></label>
                        <button className="works-action-button works-action-button--primary" disabled={mutation.isPending}>Confirmar</button>
                        <button type="button" className="works-action-button" onClick={() => setPayingCostId(null)}>Fechar</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </WorkSection>

          <WorkSection
            name="budget-list"
            title="Orçamento de custo"
            description="O que estava planejado gastar, linha a linha."
            summary={formatCurrency(analytics.budget)}
            defaultOpen={false}
          >
            {!scoped?.budgetLines.length ? <p className="works-list__muted works-empty-copy">Ainda não há orçamento de custo para {scopeLabel}.</p> : (
              <ul className="commercial-list">
                {scoped.budgetLines.map(row => (
                  <li key={row.id}>
                    <div><strong>{row.description}</strong><span>{stageName(row.stageId)} · {formatCurrency(row.amount)}</span></div>
                    {canBudget && <button className="works-action-button" disabled={mutation.isPending} onClick={() => mutation.mutate({ path: `budget/${row.id}`, method: 'delete' })}>Remover</button>}
                  </li>
                ))}
              </ul>
            )}
            {data.budgetRevisions.length > 0 && (
              <div className="commercial-versions">
                <strong>Versões preservadas</strong>
                {data.budgetRevisions.map(revision => <span key={revision.id}>v{revision.version} · {formatCurrency(revision.total)} · {toDate(revision.createdAt)}{revision.note ? ` · ${revision.note}` : ''}</span>)}
              </div>
            )}
          </WorkSection>

          <WorkSection name="costs-data" title="Planilhas e versões" description="Importe o orçamento de uma planilha ou exporte os dados desta obra." defaultOpen={false}>
            <div className="commercial-actions">
              {canBudget && (
                <>
                  <button className="works-action-button" disabled={!data.budgetLines.length || mutation.isPending} onClick={() => void saveBudgetRevision()}>Salvar versão do orçamento</button>
                  <label className="works-action-button commercial-file">
                    Importar orçamento CSV
                    <input type="file" accept=".csv,text/csv" aria-label="Importar orçamento CSV" disabled={mutation.isPending} onChange={async event => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      setPreview(null)
                      if (!file) return
                      try {
                        if (file.size > 1_000_000) throw new Error('O arquivo deve ter até 1 MB.')
                        setPreview(parseBudgetCsv(await file.text(), stages))
                        importKey.current = crypto.randomUUID()
                        setError('')
                      } catch (caught) { setError(commercialMessage(caught)) }
                    }} />
                  </label>
                </>
              )}
              <button className="works-action-button" onClick={() => downloadCsv('modelo-orcamento.csv', [['descricao', 'valor', 'etapa'], ['Material de pintura', '1250,50', '']])}>Baixar modelo CSV</button>
              <button className="works-action-button" onClick={() => downloadCsv('orcamento-obra.csv', [['descricao', 'valor', 'etapa'], ...data.budgetLines.map(row => [row.description, (row.amount / 100).toFixed(2).replace('.', ','), row.stageId ? stageName(row.stageId) : ''])])}>Exportar orçamento</button>
              <button className="works-action-button" onClick={() => downloadCsv('custos-obra.csv', [['descricao', 'fornecedor', 'quantidade', 'unidade', 'valor unitario', 'valor total', 'pago', 'saldo', 'etapa', 'categoria', 'competencia', 'vencimento', 'status'], ...data.costs.map(row => [row.description, row.supplierName ?? '', row.quantity ?? '', row.unit ?? '', row.unitAmount ? (row.unitAmount / 100).toFixed(2) : '', (row.amount / 100).toFixed(2), (row.paidAmount / 100).toFixed(2), (row.remainingAmount / 100).toFixed(2), stageName(row.stageId), row.category, row.incurredAt?.slice(0, 10) ?? '', row.dueDate?.slice(0, 10) ?? '', row.status])])}>Exportar custos</button>
            </div>
            {preview && (
              <div className="commercial-preview">
                <h3>Prévia da importação</h3>
                <p>{preview.length} linhas · {formatCurrency(preview.reduce((sum, row) => sum + row.amount, 0))}. Serão adicionadas ao orçamento existente.</p>
                <ol>{preview.map((row, index) => <li key={index}>{row.description} · {stageName(row.stageId)} · {formatCurrency(row.amount)}</li>)}</ol>
                <div className="commercial-actions">
                  <button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => void mutation.mutateAsync({ path: 'budget', body: { lines: preview, requestKey: importKey.current } }).then(() => setPreview(null)).catch(() => {})}>Confirmar importação</button>
                  <button className="works-action-button" onClick={() => setPreview(null)}>Descartar prévia</button>
                </div>
              </div>
            )}
          </WorkSection>
        </>
      )}

      {mode && (
        <WorkCostDialog
          mode={mode}
          work={work}
          isPending={mutation.isPending}
          error={error || undefined}
          onSubmit={event => void submit(event)}
          onReceiptChange={setReceiptUpload}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  )
}
