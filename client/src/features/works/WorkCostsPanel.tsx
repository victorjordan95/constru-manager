import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/axios'
import { formatCurrency } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import type { WorkDetail } from './types'
import { uploadWorkFile } from './api'
import { WorkCostCharts } from './WorkCostCharts'
import { commercialMessage } from './commercial-error'
import { closingBlockerLabel, costAmountFromForm, parseQuantity, type ClosingBlocker } from './work-financial'
import { downloadCsv, parseBudgetCsv, parseMoney, type BudgetRow } from './work-csv'
import './work-commercial.css'

type CostPayment = { id: string; amount: number; paidAt: string; createdAt: string }
export type Cost = BudgetRow & {
  id: string
  category: string
  status: 'COMMITTED' | 'PAID' | 'CANCELLED'
  supplierName: string | null
  quantity: string | null
  unit: string | null
  unitAmount: number | null
  incurredAt: string | null
  dueDate: string | null
  receiptFileId: string | null
  paidAt: string | null
  paidAmount: number
  remainingAmount: number
  payments: CostPayment[]
}
type BudgetRevision = { id: string; version: number; note: string | null; total: number; createdAt: string }
type FinancialClosure = { id: string; snapshot: { closedAt?: string; baselineBudget: number; currentBudget: number }; createdAt: string }
export type CostData = {
  budgetLines: (BudgetRow & { id: string })[]
  costs: Cost[]
  budgetRevisions: BudgetRevision[]
  financialClosures: FinancialClosure[]
  closingCheck: { ready: boolean; blockers: ClosingBlocker[] }
  summary: { revenue: number | null; budget: number; paid: number; committed: number; cancelled: number; recorded: number; forecast: number; margin: number | null; marginPercent: number | null }
}
type LinkableSale = { id: string; total: number; quoteNumber: number; quoteName: string | null; clientName: string }

const toDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/')
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const costStatusName = (status: Cost['status']) => status === 'PAID' ? 'Pago' : status === 'CANCELLED' ? 'Cancelado' : 'Comprometido'

export function WorkCostsPanel({ work }: { work: WorkDetail }) {
  const role = useAuthStore(state => state.user?.role)
  const canBudget = role === 'ADMIN' || role === 'SALES'
  const canPay = role === 'ADMIN' || role === 'FINANCE'
  const qc = useQueryClient()
  const key = ['work-costs', work.id]
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: key, queryFn: async () => (await api.get<CostData>(`/works/${work.id}/costs`)).data })
  const { data: linkableSales = [] } = useQuery({ queryKey: ['works', 'linkable-sales'], queryFn: async () => (await api.get<LinkableSale[]>('/works/linkable-sales')).data, enabled: canBudget && !work.saleId })
  const [mode, setMode] = useState<'cost' | 'budget' | null>(null)
  const [payingCostId, setPayingCostId] = useState<string | null>(null)
  const [receiptUpload, setReceiptUpload] = useState<File | null>(null)
  const [actionsOpen, setActionsOpen] = useState(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 600px)').matches)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const syncActionsVisibility = () => setActionsOpen(!media.matches)
    media.addEventListener('change', syncActionsVisibility)
    syncActionsVisibility()
    return () => media.removeEventListener('change', syncActionsVisibility)
  }, [])
  const [linkSaleId, setLinkSaleId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState<BudgetRow[] | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dialogTitleId = useId()
  const requestKey = useRef(crypto.randomUUID())
  const paymentKey = useRef(crypto.randomUUID())
  const importKey = useRef(crypto.randomUUID())

  useEffect(() => {
    const dialog = dialogRef.current
    if (mode && dialog && !dialog.open) dialog.showModal()
    if (!mode && dialog?.open) dialog.close()
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [mode])

  const closingRows = useMemo(() => {
    if (!data) return []
    const rows = new Map<string, { category: string; paid: number; committed: number; cancelled: number }>()
    for (const cost of data.costs) {
      const row = rows.get(cost.category) ?? { category: cost.category, paid: 0, committed: 0, cancelled: 0 }
      row.paid += cost.paidAmount
      row.committed += cost.remainingAmount
      if (cost.status === 'CANCELLED') row.cancelled += cost.amount
      rows.set(cost.category, row)
    }
    return [...rows.values()].sort((a, b) => b.paid + b.committed - a.paid - a.committed)
  }, [data])

  const mutation = useMutation({
    mutationFn: async ({ path, body, method = 'post' }: { path: string; body?: unknown; method?: 'post' | 'delete' }) => method === 'delete' ? api.delete(`/works/${work.id}/${path}`) : api.post(`/works/${work.id}/${path}`, body),
    onSuccess: async () => {
      setError('')
      setNotice('Registro salvo.')
      await Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['works'] }), qc.invalidateQueries({ queryKey: ['finance'] })])
    },
    onError: caught => setError(commercialMessage(caught)),
  })

  const stageName = (id: string | null) => work.stages.find(stage => stage.id === id)?.name ?? 'Sem etapa'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
    const note = window.prompt('Motivo desta versÃ£o do orÃ§amento (opcional):', '')
    if (note === null) return
    await mutation.mutateAsync({ path: 'budget/revisions', body: { note: note || null, requestKey: crypto.randomUUID() } })
  }

  async function linkSale() {
    if (!linkSaleId) return
    await mutation.mutateAsync({ path: 'link-sale', body: { saleId: linkSaleId } })
    setLinkSaleId('')
  }

  return <section className="works-panel commercial-panel" aria-labelledby="work-costs-heading">
    <div className="works-panel__header"><div><h2 id="work-costs-heading">Custos e margem</h2><p className="works-list__muted">Resultado previsto da obra, atualizado a cada compromisso e pagamento.</p></div><button className="works-action-button works-action-button--primary" type="button" aria-label="+ Registrar custo" onClick={() => openForm('cost')}><span className="works-button-icon" aria-hidden="true">ï¼‹</span>Registrar custo</button></div>
    {isLoading && <p>Carregando custosâ€¦</p>}
    {isError && <p role="alert">NÃ£o foi possÃ­vel carregar os custos. <button onClick={() => void refetch()}>Tentar novamente</button></p>}
    {error && <p className="commercial-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!work.saleId && canBudget && linkableSales.length > 0 && <div className="commercial-link-card"><div><strong>Este orÃ§amento chegou depois?</strong><span>Vincule uma venda aceita sem perder o histÃ³rico desta obra.</span></div><select aria-label="Venda para vincular" value={linkSaleId} onChange={event => setLinkSaleId(event.target.value)}><option value="">Selecione uma venda</option>{linkableSales.map(sale => <option key={sale.id} value={sale.id}>#{sale.quoteNumber} Â· {sale.clientName} Â· {formatCurrency(sale.total)}</option>)}</select><button className="works-action-button" disabled={!linkSaleId || mutation.isPending} onClick={() => void linkSale()}>Vincular orÃ§amento</button></div>}
    {data && <>
      <div className="commercial-metrics">{([['Contrato', data.summary.revenue], ['Custo previsto', data.summary.forecast], ['Pago', data.summary.paid], ['A pagar', data.summary.committed], ['Margem prevista', data.summary.margin]] as const).map(([label, value]) => <div key={label} className={value !== null && value < 0 ? 'commercial-negative' : ''}><span>{label}</span><strong>{value === null ? (label === 'Contrato' ? 'NÃ£o vinculado' : 'NÃ£o definida') : formatCurrency(value)}</strong></div>)}</div>
      <p className="commercial-explanation">{data.summary.marginPercent === null ? 'Sem contrato vinculado, a margem ainda nÃ£o estÃ¡ definida. Os gastos sÃ£o acompanhados normalmente.' : `Margem: ${data.summary.marginPercent.toFixed(1).replace('.', ',')}%.`} O previsto por etapa usa o maior valor entre orÃ§amento e compromissos.</p>
      {work.areaM2 && <p className="commercial-explanation">Custo apurado por mÂ²: <strong>{formatCurrency(Math.round(data.summary.recorded / work.areaM2))}</strong> Â· {work.areaM2.toLocaleString('pt-BR')} mÂ².</p>}
      <WorkCostCharts costs={data.costs} budget={data.budgetLines} stages={work.stages} />

      {work.status === 'COMPLETED' && <section className="work-closing" aria-labelledby="work-closing-heading">
        <div className="works-panel__header"><div><h3 id="work-closing-heading">Fechamento financeiro</h3><p className="works-list__muted">ConferÃªncia do custo final e versÃµes preservadas.</p></div><span className="work-closing__status">{data.financialClosures.length ? `Fechado em ${toDate(data.financialClosures[0].createdAt)}` : 'Aguardando conferÃªncia'}</span></div>
        <div className="commercial-metrics work-closing__metrics"><div><span>Total apurado</span><strong>{formatCurrency(data.summary.recorded)}</strong></div><div><span>Pago</span><strong>{formatCurrency(data.summary.paid)}</strong></div><div><span>Pendente</span><strong>{formatCurrency(data.summary.committed)}</strong></div><div><span>Cancelado</span><strong>{formatCurrency(data.summary.cancelled)}</strong></div><div><span>OrÃ§amento atual</span><strong>{data.summary.budget ? formatCurrency(data.summary.budget) : 'Sem orÃ§amento'}</strong></div><div><span>DiferenÃ§a</span><strong className={data.summary.budget > 0 && data.summary.budget - data.summary.recorded < 0 ? 'commercial-negative' : ''}>{data.summary.budget ? formatCurrency(data.summary.budget - data.summary.recorded) : 'Sem orÃ§amento'}</strong></div></div>
        {!data.closingCheck.ready && <div className="commercial-check"><strong>Antes de fechar:</strong><ul>{data.closingCheck.blockers.map(blocker => <li key={blocker.code}>{closingBlockerLabel(blocker)}</li>)}</ul></div>}
        {canPay && data.closingCheck.ready && <button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => mutation.mutate({ path: 'financial-closures', body: { requestKey: crypto.randomUUID() } })}>{data.financialClosures.length ? 'Salvar novo fechamento' : 'Concluir fechamento financeiro'}</button>}
        <div className="work-closing__table"><table><caption>Fechamento por categoria</caption><thead><tr><th>Categoria</th><th>Pago</th><th>Pendente</th><th>Cancelado</th><th>Apurado</th></tr></thead><tbody>{closingRows.map(row => <tr key={row.category}><th>{row.category}</th><td>{formatCurrency(row.paid)}</td><td>{formatCurrency(row.committed)}</td><td>{formatCurrency(row.cancelled)}</td><td><strong>{formatCurrency(row.paid + row.committed)}</strong></td></tr>)}</tbody></table></div>
      </section>}

      <details className="commercial-actions-menu" open={actionsOpen} onToggle={event => setActionsOpen(event.currentTarget.open)}>
        <summary aria-label="Mais ações financeiras" title="Mais ações financeiras">•••</summary>
        <div className="commercial-actions">{canBudget && <><button className="works-action-button" onClick={() => openForm('budget')}>+ OrÃ§ar custo</button><button className="works-action-button" disabled={!data.budgetLines.length || mutation.isPending} onClick={() => void saveBudgetRevision()}>Salvar versÃ£o do orÃ§amento</button><label className="works-action-button commercial-file">Importar orÃ§amento CSV<input type="file" accept=".csv,text/csv" aria-label="Importar orÃ§amento CSV" disabled={mutation.isPending} onChange={async event => { const file = event.target.files?.[0]; event.target.value = ''; setPreview(null); if (!file) return; try { if (file.size > 1_000_000) throw new Error('O arquivo deve ter atÃ© 1 MB.'); setPreview(parseBudgetCsv(await file.text(), work.stages)); importKey.current = crypto.randomUUID(); setError('') } catch (caught) { setError(commercialMessage(caught)) } }} /></label></>}<button className="works-action-button" onClick={() => downloadCsv('modelo-orcamento.csv', [['descricao', 'valor', 'etapa'], ['Material de pintura', '1250,50', '']])}>Baixar modelo CSV</button><button className="works-action-button" onClick={() => downloadCsv('orcamento-obra.csv', [['descricao', 'valor', 'etapa'], ...data.budgetLines.map(row => [row.description, (row.amount / 100).toFixed(2).replace('.', ','), row.stageId ? stageName(row.stageId) : ''])])}>Exportar orÃ§amento</button><button className="works-action-button" onClick={() => downloadCsv('custos-obra.csv', [['descricao', 'fornecedor', 'quantidade', 'unidade', 'valor unitario', 'valor total', 'pago', 'saldo', 'etapa', 'categoria', 'competencia', 'vencimento', 'status'], ...data.costs.map(row => [row.description, row.supplierName ?? '', row.quantity ?? '', row.unit ?? '', row.unitAmount ? (row.unitAmount / 100).toFixed(2) : '', (row.amount / 100).toFixed(2), (row.paidAmount / 100).toFixed(2), (row.remainingAmount / 100).toFixed(2), stageName(row.stageId), row.category, row.incurredAt?.slice(0, 10) ?? '', row.dueDate?.slice(0, 10) ?? '', row.status])])}>Exportar custos</button>        </div>
      </details>

      {data.budgetRevisions.length > 0 && <div className="commercial-versions"><strong>VersÃµes preservadas</strong>{data.budgetRevisions.map(revision => <span key={revision.id}>v{revision.version} Â· {formatCurrency(revision.total)} Â· {toDate(revision.createdAt)}{revision.note ? ` Â· ${revision.note}` : ''}</span>)}</div>}
      {preview && <div className="commercial-preview"><h3>PrÃ©via da importaÃ§Ã£o</h3><p>{preview.length} linhas Â· {formatCurrency(preview.reduce((sum, row) => sum + row.amount, 0))}. SerÃ£o adicionadas ao orÃ§amento existente.</p><ol>{preview.map((row, index) => <li key={index}>{row.description} Â· {stageName(row.stageId)} Â· {formatCurrency(row.amount)}</li>)}</ol><button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => void mutation.mutateAsync({ path: 'budget', body: { lines: preview, requestKey: importKey.current } }).then(() => setPreview(null)).catch(() => {})}>Confirmar importaÃ§Ã£o</button> <button className="works-action-button" onClick={() => setPreview(null)}>Descartar prÃ©via</button></div>}

      {mode && <dialog ref={dialogRef} className="works-cost-dialog" aria-labelledby={dialogTitleId} onCancel={(event) => { event.preventDefault(); setMode(null) }} onClick={(event) => { if (event.target === event.currentTarget) setMode(null) }}>
        <form className="commercial-form" onSubmit={event => void submit(event)}>
          <div className="works-cost-dialog__header"><div><p className="works-dialog__eyebrow">{mode === 'cost' ? 'Compromisso financeiro' : 'Planejamento'}</p><h3 id={dialogTitleId}>{mode === 'cost' ? 'Registrar custo' : 'OrÃ§ar custo'}</h3><p className="works-list__muted">Preencha os dados para acompanhar esse valor na obra.</p></div><button type="button" className="works-dialog__close" aria-label="Fechar formulÃ¡rio" onClick={() => setMode(null)}>Ã—</button></div>
          <div className="works-cost-dialog__fields">
            <label>DescriÃ§Ã£o<input name="description" required maxLength={160} autoFocus /></label>
            <label>Valor total (R$){mode === 'cost' && <small>Opcional se preencher quantidade e valor unitÃ¡rio</small>}<input name="amount" placeholder="1.250,50" inputMode="decimal" required={mode === 'budget'} /></label>
            <label>Etapa<select name="stageId"><option value="">Sem etapa</option>{work.stages.map(stage => <option value={stage.id} key={stage.id}>{stage.name}</option>)}</select></label>
            {mode === 'cost' && <>
              <label>Categoria<input name="category" list="work-cost-categories" required maxLength={160} placeholder="Material, mÃ£o de obra, serviÃ§oâ€¦" /><datalist id="work-cost-categories">{['Material', 'MÃ£o de obra', 'ServiÃ§o', 'Equipamento', 'Transporte', 'Outros'].map(category => <option key={category} value={category} />)}</datalist></label>
              <label>Fornecedor ou profissional<input name="supplierName" maxLength={160} placeholder="Nome do fornecedor" /></label>
              <label>Quantidade<input name="quantity" inputMode="decimal" placeholder="10,5" /></label>
              <label>Unidade<input name="unit" maxLength={40} placeholder="mÂ², un., horaâ€¦" /></label>
              <label>Valor unitÃ¡rio (R$)<input name="unitAmount" inputMode="decimal" placeholder="14,29" /></label>
              <label>Data do gasto<input type="date" name="incurredAt" defaultValue={today()} /></label>
              <label>Vencimento<input type="date" name="dueDate" /></label>
              <label>Comprovante existente<select name="receiptFileId"><option value="">Sem comprovante existente</option>{work.files.map(file => <option key={file.id} value={file.id}>{file.originalName}</option>)}</select></label>
              <label>Novo comprovante<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={event => setReceiptUpload(event.target.files?.[0] ?? null)} /></label>
            </>}
          </div>
          <div className="commercial-actions works-cost-dialog__actions"><button type="submit" aria-label="Salvar" disabled={mutation.isPending} className="works-action-button works-action-button--primary"><span className="works-button-icon" aria-hidden="true">âœ“</span>{mutation.isPending ? 'Salvandoâ€¦' : 'Salvar registro'}</button><button type="button" className="works-action-button" onClick={() => setMode(null)}>Cancelar</button></div>
        </form>
      </dialog>}

      <h3>OrÃ§amento de custo Â· {formatCurrency(data.summary.budget)}</h3>{!data.budgetLines.length && <p className="works-list__muted">Ainda nÃ£o hÃ¡ orÃ§amento de custo.</p>}<ul className="commercial-list">{data.budgetLines.map(row => <li key={row.id}><div><strong>{row.description}</strong><span>{stageName(row.stageId)} Â· {formatCurrency(row.amount)}</span></div>{canBudget && <button className="works-action-button" disabled={mutation.isPending} onClick={() => mutation.mutate({ path: `budget/${row.id}`, method: 'delete' })}>Remover</button>}</li>)}</ul>

      <h3>Compromissos e pagamentos</h3>{!data.costs.length && <p className="works-list__muted">Registre materiais, mÃ£o de obra e serviÃ§os para acompanhar o custo final.</p>}
      <ul className="commercial-list commercial-cost-list">{data.costs.map(cost => <li key={cost.id}><div className="commercial-cost"><strong>{cost.description} Â· {formatCurrency(cost.amount)}</strong><span>{stageName(cost.stageId)} Â· {cost.category} Â· {costStatusName(cost.status)}{cost.supplierName ? ` Â· ${cost.supplierName}` : ''}</span>{cost.quantity && <span>{Number(cost.quantity).toLocaleString('pt-BR')} {cost.unit ?? 'un.'}{cost.unitAmount ? ` Ã— ${formatCurrency(cost.unitAmount)}` : ''}</span>}<div className="commercial-cost__balance"><span>Pago <b>{formatCurrency(cost.paidAmount)}</b></span><span>Saldo <b>{formatCurrency(cost.remainingAmount)}</b></span>{cost.incurredAt && <span>Gasto em {toDate(cost.incurredAt)}</span>}{cost.dueDate && <span>Vence {toDate(cost.dueDate)}</span>}</div>{cost.receiptFileId && work.files.find(file => file.id === cost.receiptFileId) && <a href={work.files.find(file => file.id === cost.receiptFileId)!.downloadUrl} target="_blank" rel="noreferrer">Ver comprovante</a>}{cost.payments.length > 0 && <details><summary>{cost.payments.length} {cost.payments.length === 1 ? 'pagamento' : 'pagamentos'}</summary><ul className="commercial-payments">{cost.payments.map(payment => <li key={payment.id}><span>{toDate(payment.paidAt)} Â· {formatCurrency(payment.amount)}</span>{canPay && cost.status !== 'CANCELLED' && <button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Estornar este pagamento do Livro Caixa?')) mutation.mutate({ path: `costs/${cost.id}/payments/${payment.id}`, method: 'delete' }) }}>Estornar</button>}</li>)}</ul></details>}</div>{canPay && cost.status !== 'CANCELLED' && <div className="commercial-cost__actions">{cost.remainingAmount > 0 && <button className="works-action-button works-action-button--primary" disabled={mutation.isPending} onClick={() => { paymentKey.current = crypto.randomUUID(); setPayingCostId(cost.id) }}>Registrar pagamento</button>}<button className="works-action-button" disabled={mutation.isPending} onClick={() => { if (window.confirm('Cancelar este custo e estornar seus pagamentos?')) mutation.mutate({ path: `costs/${cost.id}/cancel` }) }}>Cancelar custo</button></div>}{payingCostId === cost.id && <form className="commercial-payment-form" onSubmit={event => void submitPayment(event, cost)}><label>Valor<input name="amount" inputMode="decimal" defaultValue={(cost.remainingAmount / 100).toFixed(2).replace('.', ',')} required /></label><label>Data<input name="paidAt" type="date" defaultValue={today()} required /></label><button className="works-action-button works-action-button--primary" disabled={mutation.isPending}>Confirmar</button><button type="button" className="works-action-button" onClick={() => setPayingCostId(null)}>Fechar</button></form>}</li>)}</ul>
    </>}
  </section>
}
