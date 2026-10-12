import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageLoading } from '@/components/PageLoading'
import { PrintButton } from '@/components/PrintButton'
import { useConfirm } from '@/components/useConfirm'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency } from '@/lib/format'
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
import { btnRowDanger } from '@/components/actionStyles'
import { PlusIcon } from '@/components/PlusIcon'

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

const ORIGIN_TONE: Record<CashBookTransaction['origin'], { bg: string; color: string }> = {
  // Money in reads green, recurring cost amber; obra cost and manual entries stay neutral
  // (the red amount already says "saída"; obra cost carries the obra icon instead).
  MANUAL: { bg: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)' },
  INSTALLMENT: { bg: 'var(--color-success-bg)', color: 'var(--color-success)' },
  FIXED_EXPENSE: { bg: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' },
  SALE_PAYMENT: { bg: 'var(--color-success-bg)', color: 'var(--color-success)' },
  WORK_COST: { bg: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)' },
}

// A coluna `origin` é texto livre no banco: uma origem nova não pode derrubar a página.
const UNKNOWN_ORIGIN_TONE = { bg: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)' }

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
      <section style={errorCardStyle}>
        <h1 style={{ marginTop: 0, fontSize: '1.4rem' }}>Livro caixa</h1>
        <p style={{ color: 'var(--color-danger)', marginBottom: 16 }}>
          Erro ao carregar lançamentos.
        </p>
        <button type="button" onClick={() => void refetch()} style={primaryButtonStyle}>
          Tentar novamente
        </button>
      </section>
    )
  }

  return (
    <div>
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

      <div style={headerStyle}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Livro caixa</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-neutral-600)' }}>
            Entradas e saídas consolidadas do financeiro, com edição liberada apenas para lançamentos manuais.
          </p>
        </div>
        <div className="page-actions no-print" style={{ gap: 8 }}>
          <PrintButton label="Baixar / imprimir" style={secondaryButtonStyle} />
          <button type="button" onClick={openCreateForm} style={primaryButtonStyle}>
            <PlusIcon />Novo lançamento
          </button>
        </div>
      </div>

      <section className="no-print" style={filterCardStyle}>
        <div style={filterGridStyle}>
          <div>
            <label htmlFor="cash-book-start-date" style={labelStyle}>De</label>
            <input
              id="cash-book-start-date"
              type="date"
              value={filters.from}
              onChange={(event) => handleFilterChange('from', event.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="cash-book-end-date" style={labelStyle}>Até</label>
            <input
              id="cash-book-end-date"
              type="date"
              value={filters.to}
              onChange={(event) => handleFilterChange('to', event.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="cash-book-type-filter" style={labelStyle}>Tipo</label>
            <select
              id="cash-book-type-filter"
              value={filters.type}
              onChange={(event) => handleFilterChange('type', event.target.value as CashBookTypeFilter)}
              style={inputStyle}
            >
              <option value="ALL">Todos</option>
              <option value="INCOME">Entradas</option>
              <option value="EXPENSE">Saídas</option>
            </select>
          </div>

          <div>
            <label htmlFor="cash-book-origin-filter" style={labelStyle}>Origem</label>
            <select
              id="cash-book-origin-filter"
              value={filters.origin}
              onChange={(event) => handleFilterChange('origin', event.target.value as CashBookOriginFilter)}
              style={inputStyle}
            >
              <option value="ALL">Todas</option>
              <option value="MANUAL">Manual</option>
              <option value="INSTALLMENT">Parcela</option>
              <option value="FIXED_EXPENSE">Despesa fixa</option>
              <option value="SALE_PAYMENT">Recebimento de venda</option>
              <option value="WORK_COST">Custo de obra</option>
            </select>
          </div>
        </div>
      </section>

      <section className="cash-book-summary" style={summaryGridStyle}>
        <SummaryCard
          label="Entradas"
          value={formatCurrency(totals.income)}
          tone="var(--color-success)"
          help="Total filtrado de recebimentos"
        />
        <SummaryCard
          label="Saídas"
          value={formatCurrency(totals.expense)}
          tone="var(--color-danger)"
          help="Total filtrado de pagamentos"
        />
        <SummaryCard
          label="Saldo do período"
          value={formatCurrency(totals.balance)}
          tone={totals.balance >= 0 ? 'var(--color-primary)' : 'var(--color-danger)'}
          help={`${transactions.length} lançamento${transactions.length === 1 ? '' : 's'} no recorte`}
        />
      </section>

      {transactions.length === 0 ? (
        <div className="cash-book-screen-list" style={listCardStyle}>
          <EmptyState
            iconPath={ICON_CASH_BOOK}
            title="Nenhum lançamento encontrado"
            description="Ajuste os filtros ou registre um lançamento manual para começar."
            action={<button className="no-print" type="button" onClick={openCreateForm} style={primaryButtonStyle}><PlusIcon />Novo lançamento</button>}
          />
        </div>
      ) : (
        <section className="cash-book-screen-list" style={listGridStyle}>
          {transactions.map((transaction) => {
            const manageable = canManageCashBookTransaction(transaction)
            const isDeleting = deletingId === transaction.id

            return (
              <article key={transaction.id} style={transactionCardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <strong style={{ fontSize: '1rem' }}>
                        {transaction.description ?? 'Sem descrição'}
                      </strong>
                      <span
                        style={{
                          ...badgeStyle,
                          background: (ORIGIN_TONE[transaction.origin] ?? UNKNOWN_ORIGIN_TONE).bg,
                          color: (ORIGIN_TONE[transaction.origin] ?? UNKNOWN_ORIGIN_TONE).color,
                        }}
                      >
                        {transaction.origin === 'WORK_COST' && (
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 4, verticalAlign: '-2px' }}>
                            <path d="M2 21h20M5 21V9l7-5 7 5v12M9 21v-5h6v5" />
                          </svg>
                        )}
                        {ORIGIN_LABEL[transaction.origin] ?? transaction.origin}
                      </span>
                    </div>
                    <p style={{ margin: '6px 0 0', color: 'var(--color-neutral-600)', fontSize: '0.9rem' }}>
                      {formatCashBookDate(transaction.date)}
                      {transaction.category ? ` · ${transaction.category}` : ''}
                    </p>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        fontSize: '1.15rem',
                        fontWeight: 700,
                        color: transaction.type === 'INCOME' ? 'var(--color-success)' : 'var(--color-danger)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {`${transaction.type === 'INCOME' ? '+' : '-'}${formatCurrency(transaction.amount)}`}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--color-neutral-500)' }}>
                      {TYPE_LABEL[transaction.type]}
                    </div>
                  </div>
                </div>

                <div style={metaGridStyle}>
                  <MetaItem label="Criado em" value={new Date(transaction.createdAt).toLocaleDateString('pt-BR')} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-neutral-600)' }}>
                    {manageable ? 'Lançamento manual: pode ser editado.' : 'Gerado automaticamente; edite na origem.'}
                  </span>

                  {manageable ? (
                    <div className="no-print" style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => openEditForm(transaction)} style={secondaryButtonStyle}>
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(transaction)}
                        disabled={isDeleting}
                        style={{ ...dangerButtonStyle, opacity: isDeleting ? 0.7 : 1 }}
                      >
                        {isDeleting ? 'Excluindo...' : 'Excluir'}
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}
        </section>
      )}

      <section className="cash-book-print-only" aria-label="Impressão do Livro caixa">
        <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>Livro caixa</h2>
        <p style={{ margin: '0 0 14px', color: 'var(--color-neutral-600)', fontSize: '0.9rem' }}>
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

      <div className="no-print" style={{ marginTop: 18 }}>
        <Link to="/finance" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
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
    <div style={summaryCardStyle}>
      <p style={{ margin: 0, color: 'var(--color-neutral-600)', fontSize: '0.82rem' }}>{label}</p>
      <p style={{ margin: '8px 0 4px', fontSize: '1.45rem', fontWeight: 700, color: tone }}>{value}</p>
      <p style={{ margin: 0, color: 'var(--color-neutral-500)', fontSize: '0.78rem' }}>{help}</p>
    </div>
  )
}

function MetaItem({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div style={metaItemStyle}>
      <span style={{ color: 'var(--color-neutral-500)', fontSize: '0.78rem' }}>{label}</span>
      <strong style={{ fontSize: '0.9rem', fontFamily: mono ? 'monospace' : 'inherit' }}>{value}</strong>
    </div>
  )
}

const headerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 16,
  flexWrap: 'wrap',
  marginBottom: 20,
}

const filterCardStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 10,
  padding: 16,
  marginBottom: 16,
}

const filterGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
  gap: 12,
}

const summaryGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
  marginBottom: 16,
}

const summaryCardStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 10,
  padding: 16,
}

const listCardStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 10,
  overflow: 'hidden',
}

const listGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
  gap: 14,
}

const transactionCardStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 10,
  padding: 16,
}

const metaGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
  gap: 10,
}

const metaItemStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
}

const badgeStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  borderRadius: 999,
  padding: '4px 10px',
  fontSize: '0.75rem',
  fontWeight: 700,
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: 6,
  fontSize: '0.83rem',
  fontWeight: 600,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 6,
  padding: '10px 12px',
  fontSize: '0.92rem',
  background: 'var(--color-surface)',
}

const primaryButtonStyle: React.CSSProperties = {
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  padding: '10px 14px',
  background: 'var(--color-primary)',
  color: 'var(--color-surface)',
  fontWeight: 600,
}

const secondaryButtonStyle: React.CSSProperties = {
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 6,
  cursor: 'pointer',
  padding: '8px 12px',
  background: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-900)',
  fontWeight: 600,
}

const dangerButtonStyle: React.CSSProperties = { ...btnRowDanger, minHeight: 36 }

const errorCardStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 10,
  padding: 20,
}
