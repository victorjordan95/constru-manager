import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageLoading } from '@/components/PageLoading'
import { PrintButton } from '@/components/PrintButton'
import { useConfirm } from '@/components/useConfirm'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency, plural } from '@/lib/format'
import { useToast } from '@/stores/toastStore'
import { CashBookForm } from './CashBookForm'
import { getCashBookRequestErrorMessage } from './cashBook.errors'
import {
  useCashBookTransactions,
  useCreateCashBookTransaction,
  useDeleteCashBookTransaction,
  useUpdateCashBookTransaction,
} from './cashBook.hooks'
import type {
  CashBookFilters,
  CashBookOriginFilter,
  CashBookTransaction,
  CashBookTransactionPayload,
  CashBookTypeFilter,
} from './cashBook.types'
import {
  calculateCashBookTotals,
  canManageCashBookTransaction,
  filterCashBookTransactions,
  formatCashBookDate,
  getCashBookPrintRows,
  getCurrentMonthCashBookFilters,
} from './cashBook.utils'
import { PlusIcon } from '@/components/PlusIcon'
import './cash-book.css'

const ICON_CASH_BOOK = 'M4 4h16v16H4zM8 2v4M16 2v4M4 10h16M8 14h3M8 18h8'

const ORIGIN_LABEL: Record<CashBookTransaction['origin'], string> = {
  MANUAL: 'Manual',
  INSTALLMENT: 'Parcela',
  FIXED_EXPENSE: 'Despesa fixa',
  SALE_PAYMENT: 'Recebimento de venda',
  WORK_COST: 'Custo de obra',
}

const TYPE_LABEL: Record<CashBookTransaction['type'], string> = {
  INCOME: 'Entrada',
  EXPENSE: 'Saída',
}

// Money in reads green, recurring cost amber; obra cost and manual entries stay neutral
// (the signed amount already says "saída"; obra cost carries the obra icon instead).
// A coluna `origin` é texto livre no banco: uma origem nova cai no badge neutro.
const ORIGIN_BADGE: Record<CashBookTransaction['origin'], string> = {
  MANUAL: 'p-badge',
  INSTALLMENT: 'p-badge p-badge--ok',
  FIXED_EXPENSE: 'p-badge p-badge--warn',
  SALE_PAYMENT: 'p-badge p-badge--ok',
  WORK_COST: 'p-badge',
}

export function CashBookPage() {
  usePageTitle('Livro caixa')

  const [filters, setFilters] = useState<CashBookFilters>(() => getCurrentMonthCashBookFilters())
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<CashBookTransaction | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const { data, isLoading, error, refetch } = useCashBookTransactions(filters)
  const createMutation = useCreateCashBookTransaction()
  const updateMutation = useUpdateCashBookTransaction()
  const deleteMutation = useDeleteCashBookTransaction()

  const transactions = useMemo(
    () => filterCashBookTransactions(data ?? [], filters),
    [data, filters],
  )
  const totals = useMemo(
    () => calculateCashBookTotals(transactions),
    [transactions],
  )
  const printRows = useMemo(
    () => getCashBookPrintRows(transactions),
    [transactions],
  )

  const isSubmitting = createMutation.isPending || updateMutation.isPending

  function handleFilterChange<K extends keyof CashBookFilters>(
    field: K,
    value: CashBookFilters[K],
  ) {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  function openCreateForm() {
    setEditingTransaction(null)
    setFormError(null)
    setIsFormOpen(true)
  }

  function openEditForm(transaction: CashBookTransaction) {
    setEditingTransaction(transaction)
    setFormError(null)
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setEditingTransaction(null)
    setFormError(null)
  }

  async function handleSubmit(payload: CashBookTransactionPayload) {
    setFormError(null)

    try {
      if (editingTransaction) {
        await updateMutation.mutateAsync({ id: editingTransaction.id, payload })
        toast.success('Lançamento atualizado.')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Lançamento criado.')
      }

      closeForm()
    } catch (submitError) {
      setFormError(getCashBookRequestErrorMessage(submitError))
    }
  }

  async function handleDelete(transaction: CashBookTransaction) {
    const confirmed = await confirm({
      title: 'Excluir lançamento',
      message: `Excluir "${transaction.description ?? 'Lançamento sem descrição'}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    })

    if (!confirmed) {
      return
    }

    setDeletingId(transaction.id)

    try {
      await deleteMutation.mutateAsync(transaction.id)
      toast.success('Lançamento removido.')
    } catch (deleteError) {
      toast.error(getCashBookRequestErrorMessage(deleteError))
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) {
    return <PageLoading />
  }

  if (error) {
    return (
      <section className="p-card cb-error" role="alert">
        <h1>Livro caixa</h1>
        <p>Erro ao carregar lançamentos.</p>
        <button type="button" className="p-btn p-btn--secondary" onClick={() => void refetch()}>
          Tentar novamente
        </button>
      </section>
    )
  }

  return (
    <div className="cb-page">
      {modal}
      <CashBookForm
        key={`${editingTransaction?.id ?? 'new'}-${isFormOpen ? 'open' : 'closed'}`}
        open={isFormOpen}
        transaction={editingTransaction}
        isPending={isSubmitting}
        serverError={formError}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />

      <header className="p-page-head">
        <div>
          <h1>Livro caixa</h1>
          <p className="p-page-head__sub">
            Entradas e saídas consolidadas do financeiro, com edição liberada apenas para lançamentos manuais.
          </p>
        </div>
        <div className="page-actions no-print">
          <PrintButton label="Baixar / imprimir" className="p-btn p-btn--secondary" />
          <button type="button" className="p-btn p-btn--primary" onClick={openCreateForm}>
            <PlusIcon />Novo lançamento
          </button>
        </div>
      </header>

      <section className="p-card cb-filters no-print">
        <div>
          <label htmlFor="cash-book-start-date">De</label>
          <input
            id="cash-book-start-date"
            type="date"
            value={filters.from}
            onChange={(event) => handleFilterChange('from', event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="cash-book-end-date">Até</label>
          <input
            id="cash-book-end-date"
            type="date"
            value={filters.to}
            onChange={(event) => handleFilterChange('to', event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="cash-book-type-filter">Tipo</label>
          <select
            id="cash-book-type-filter"
            value={filters.type}
            onChange={(event) => handleFilterChange('type', event.target.value as CashBookTypeFilter)}
          >
            <option value="ALL">Todos</option>
            <option value="INCOME">Entradas</option>
            <option value="EXPENSE">Saídas</option>
          </select>
        </div>

        <div>
          <label htmlFor="cash-book-origin-filter">Origem</label>
          <select
            id="cash-book-origin-filter"
            value={filters.origin}
            onChange={(event) => handleFilterChange('origin', event.target.value as CashBookOriginFilter)}
          >
            <option value="ALL">Todas</option>
            <option value="MANUAL">Manual</option>
            <option value="INSTALLMENT">Parcela</option>
            <option value="FIXED_EXPENSE">Despesa fixa</option>
            <option value="SALE_PAYMENT">Recebimento de venda</option>
            <option value="WORK_COST">Custo de obra</option>
          </select>
        </div>
      </section>

      <section className="cash-book-summary cb-summary">
        <SummaryCard label="Entradas" value={formatCurrency(totals.income)} tone="is-in" help="Total filtrado de recebimentos" />
        <SummaryCard label="Saídas" value={formatCurrency(totals.expense)} tone="is-out" help="Total filtrado de pagamentos" />
        <SummaryCard
          label="Saldo do período"
          value={formatCurrency(totals.balance)}
          tone={totals.balance >= 0 ? '' : 'is-out'}
          help={`${plural(transactions.length, 'lançamento', 'lançamentos')} no recorte`}
        />
      </section>

      {transactions.length === 0 ? (
        <div className="p-card cash-book-screen-list">
          <EmptyState
            iconPath={ICON_CASH_BOOK}
            title="Nenhum lançamento encontrado"
            description="Ajuste os filtros ou registre um lançamento manual para começar."
            action={<button className="p-btn p-btn--primary no-print" type="button" onClick={openCreateForm}><PlusIcon />Novo lançamento</button>}
          />
        </div>
      ) : (
        <div className="p-card cash-book-screen-list">
          <table className="cb-table">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Descrição</th>
                <th scope="col">Origem</th>
                <th scope="col" className="cb-num">Valor</th>
                <th scope="col"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => {
                const manageable = canManageCashBookTransaction(transaction)
                const isDeleting = deletingId === transaction.id
                const income = transaction.type === 'INCOME'

                return (
                  <tr key={transaction.id} className="cb-row">
                    <td className="cb-cell cb-cell--date">{formatCashBookDate(transaction.date)}</td>
                    <td className="cb-cell cb-cell--desc">
                      <strong>{transaction.description ?? 'Sem descrição'}</strong>
                      {transaction.category && <small>{transaction.category}</small>}
                    </td>
                    <td className="cb-cell cb-cell--origin">
                      <span className={ORIGIN_BADGE[transaction.origin] ?? 'p-badge'}>
                        {transaction.origin === 'WORK_COST' && (
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 21h20M5 21V9l7-5 7 5v12M9 21v-5h6v5" />
                          </svg>
                        )}
                        {ORIGIN_LABEL[transaction.origin] ?? transaction.origin}
                      </span>
                    </td>
                    <td className={`cb-cell cb-cell--amount cb-num ${income ? 'is-in' : 'is-out'}`}>
                      <span className="sr-only">{TYPE_LABEL[transaction.type]} </span>
                      {`${income ? '+' : '-'}${formatCurrency(transaction.amount)}`}
                    </td>
                    <td className="cb-cell cb-cell--actions no-print">
                      {manageable ? (
                        <div>
                          <button type="button" className="p-btn p-btn--secondary p-btn--sm" onClick={() => openEditForm(transaction)}>
                            Editar
                          </button>
                          <button
                            type="button"
                            className="p-btn p-btn--quiet-danger p-btn--sm"
                            onClick={() => void handleDelete(transaction)}
                            disabled={isDeleting}
                          >
                            {isDeleting ? 'Excluindo...' : 'Excluir'}
                          </button>
                        </div>
                      ) : (
                        <small title="Gerado automaticamente; edite na origem.">Automático</small>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="cash-book-print-only" aria-label="Impressão do Livro caixa">
        <h2>Livro caixa</h2>
        <p>
          Período: {filters.from || '—'} a {filters.to || '—'} · Tipo: {filters.type === 'ALL' ? 'Todos' : TYPE_LABEL[filters.type]} · Origem: {filters.origin === 'ALL' ? 'Todas' : ORIGIN_LABEL[filters.origin]}
        </p>
        <table className="cash-book-print-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Tipo</th>
              <th>Descrição</th>
              <th>Categoria</th>
              <th>Origem</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {printRows.map((row, index) => (
              <tr key={`${row.date}-${row.description}-${index}`}>
                <td>{row.date}</td>
                <td>{row.type}</td>
                <td>{row.description}</td>
                <td>{row.category}</td>
                <td>{row.origin}</td>
                <td className="cash-book-print-table__amount">{row.amount}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th colSpan={5}>Entradas</th><td>{formatCurrency(totals.income)}</td></tr>
            <tr><th colSpan={5}>Saídas</th><td>{formatCurrency(totals.expense)}</td></tr>
            <tr><th colSpan={5}>Saldo do período</th><td>{formatCurrency(totals.balance)}</td></tr>
          </tfoot>
        </table>
      </section>

      <div className="no-print cb-back">
        <Link to="/finance" className="p-link">
          ← Voltar ao painel financeiro
        </Link>
      </div>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  tone,
  help,
}: {
  label: string
  value: string
  tone: string
  help: string
}) {
  return (
    <div className="p-card cb-stat">
      <p className="cb-stat__label">{label}</p>
      <p className={`cb-stat__value ${tone}`}>{value}</p>
      <p className="cb-stat__help">{help}</p>
    </div>
  )
}
