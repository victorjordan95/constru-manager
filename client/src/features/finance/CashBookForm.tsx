import { useId, useState } from 'react'
import { centsToMasked, maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import type {
  CashBookTransaction,
  CashBookTransactionPayload,
  CashBookTransactionType,
} from './cashBook.types'
import { formatLocalDateInputValue } from './cashBook.utils'

interface CashBookFormProps {
  open: boolean
  transaction: CashBookTransaction | null
  isPending: boolean
  serverError: string | null
  onClose: () => void
  onSubmit: (payload: CashBookTransactionPayload) => Promise<void>
}

type FormState = {
  type: CashBookTransactionType
  amount: string
  date: string
  description: string
  category: string
}

const emptyForm: FormState = {
  type: 'INCOME',
  amount: '',
  date: formatLocalDateInputValue(),
  description: '',
  category: '',
}

function getInitialFormState(transaction: CashBookTransaction | null): FormState {
  if (!transaction) {
    return {
      ...emptyForm,
      date: formatLocalDateInputValue(),
    }
  }

  return {
    type: transaction.type,
    amount: centsToMasked(transaction.amount),
    date: transaction.date,
    description: transaction.description ?? '',
    category: transaction.category ?? '',
  }
}

export function CashBookForm({
  open,
  transaction,
  isPending,
  serverError,
  onClose,
  onSubmit,
}: CashBookFormProps) {
  const [form, setForm] = useState<FormState>(() => getInitialFormState(transaction))
  const titleId = useId()
  const [localError, setLocalError] = useState<string | null>(null)

  if (!open) {
    return null
  }

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)

    const amount = parseCurrencyInput(form.amount)
    if (amount <= 0) {
      setLocalError('Informe um valor maior que zero.')
      return
    }

    const description = form.description.trim()
    if (!description) {
      setLocalError('Descrição é obrigatória.')
      return
    }

    if (!form.date) {
      setLocalError('Data é obrigatória.')
      return
    }

    await onSubmit({
      type: form.type,
      amount,
      date: form.date,
      description,
      category: form.category.trim() || undefined,
    })
  }

  return (
    <div className="no-print" style={overlayStyle}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div>
            <h2 id={titleId} style={{ margin: 0, fontSize: '1.1rem' }}>
              {transaction ? 'Editar lançamento' : 'Novo lançamento'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--color-neutral-600)' }}>
              Lançamentos automáticos continuam visíveis, mas só os manuais podem ser alterados aqui.
            </p>
          </div>
          <button type="button" onClick={onClose} style={closeButtonStyle} aria-label="Fechar formulário">
            ✕
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)}>
          <div style={gridStyle}>
            <div style={fieldStyle}>
              <label htmlFor="cash-book-type" style={labelStyle}>Tipo</label>
              <select
                id="cash-book-type"
                value={form.type}
                onChange={(event) => setField('type', event.target.value as CashBookTransactionType)}
                style={inputStyle}
              >
                <option value="INCOME">Entrada</option>
                <option value="EXPENSE">Saída</option>
              </select>
            </div>

            <div style={fieldStyle}>
              <label htmlFor="cash-book-amount" style={labelStyle}>Valor (R$)</label>
              <input
                id="cash-book-amount"
                inputMode="numeric"
                value={form.amount}
                onChange={(event) => setField('amount', maskCurrency(event.target.value))}
                placeholder="0,00"
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label htmlFor="cash-book-date" style={labelStyle}>Data</label>
              <input
                id="cash-book-date"
                type="date"
                value={form.date}
                onChange={(event) => setField('date', event.target.value)}
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label htmlFor="cash-book-category" style={labelStyle}>Categoria</label>
              <input
                id="cash-book-category"
                value={form.category}
                onChange={(event) => setField('category', event.target.value)}
                placeholder="Ex: Materiais"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={fieldStyle}>
            <label htmlFor="cash-book-description" style={labelStyle}>Descrição</label>
            <textarea
              id="cash-book-description"
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
              rows={4}
              style={{ ...inputStyle, resize: 'vertical', minHeight: 108 }}
            />
          </div>

          {(localError || serverError) && (
            <p style={{ color: 'var(--color-danger)', marginTop: 0, marginBottom: 16 }}>
              {localError ?? serverError}
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" onClick={onClose} style={secondaryButtonStyle}>
              Cancelar
            </button>
            <button type="submit" disabled={isPending} style={{ ...primaryButtonStyle, opacity: isPending ? 0.7 : 1 }}>
              {isPending ? 'Salvando...' : transaction ? 'Salvar alterações' : 'Criar lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15, 23, 42, 0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  zIndex: 1000,
}

const modalStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: 720,
  background: 'var(--color-surface)',
  borderRadius: 12,
  border: '1px solid var(--color-neutral-300)',
  padding: 20,
  boxShadow: '0 20px 45px rgba(15, 23, 42, 0.18)',
}

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: 12,
}

const fieldStyle: React.CSSProperties = {
  marginBottom: 16,
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: 6,
  fontSize: '0.85rem',
  fontWeight: 600,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 6,
  padding: '10px 12px',
  fontSize: '0.95rem',
  background: 'var(--color-surface)',
  color: 'var(--color-neutral-900)',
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
  padding: '10px 14px',
  background: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-900)',
  fontWeight: 600,
}

const closeButtonStyle: React.CSSProperties = {
  border: '1px solid var(--color-neutral-300)',
  background: 'var(--color-surface)',
  color: 'var(--color-neutral-700)',
  width: 34,
  height: 34,
  borderRadius: 999,
  cursor: 'pointer',
}
