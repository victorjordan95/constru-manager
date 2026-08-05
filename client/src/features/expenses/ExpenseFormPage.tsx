import { useState, useEffect } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useExpense, useCreateExpense, useUpdateExpense } from './hooks'
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput'
import { EXPENSE_CATEGORIES, isOtherCategory } from './categories'
import { usePageTitle } from '@/hooks/usePageTitle'

type FormState = {
  name: string
  amountBrl: string
  isRecurring: boolean
  dueDay: string
  dueDate: string
  categorySelect: string
  categoryOther: string
  endsAt: string
}

const emptyRecurring: FormState = {
  name: '', amountBrl: '', isRecurring: true,
  dueDay: '1', dueDate: '', categorySelect: '', categoryOther: '', endsAt: '',
}

export function ExpenseFormPage() {
  usePageTitle('Despesas')
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { id?: string }
  const id = params.id
  const isEdit = Boolean(id)

  const { data: existing } = useExpense(id ?? '', { enabled: isEdit })
  const createMutation = useCreateExpense()
  const updateMutation = useUpdateExpense()
  const isPending = createMutation.isPending || updateMutation.isPending

  const [form, setForm] = useState<FormState>(emptyRecurring)
  const [serverError, setServerError] = useState<string | null>(null)

  /* eslint-disable react-hooks/set-state-in-effect -- hydrate the local form after the async expense loads */
  useEffect(() => {
    if (existing) {
      const cat = existing.category ?? ''
      const other = isOtherCategory(cat)
      setForm({
        name: existing.name,
        amountBrl: centsToMasked(existing.amount),
        isRecurring: existing.isRecurring,
        dueDay: existing.dueDay != null ? String(existing.dueDay) : '1',
        dueDate: existing.dueDate ? existing.dueDate.slice(0, 10) : '',
        categorySelect: cat === '' ? '' : other ? 'Outros' : cat,
        categoryOther: other ? cat : '',
        endsAt: existing.endsAt ? existing.endsAt.slice(0, 10) : '',
      })
    } else if (!isEdit) {
      setForm(emptyRecurring)
      setServerError(null)
    }
  }, [existing, isEdit, id])
  /* eslint-enable react-hooks/set-state-in-effect */

  function set(field: keyof FormState, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError(null)
    const amount = parseCurrencyInput(form.amountBrl)
    if (isNaN(amount) || amount <= 0) { setServerError('Valor inválido.'); return }

    const categoryValue =
      form.categorySelect === 'Outros'
        ? form.categoryOther.trim() || undefined
        : form.categorySelect || undefined

    if (form.isRecurring) {
      const dueDay = parseInt(form.dueDay, 10)
      if (isNaN(dueDay) || dueDay < 1 || dueDay > 28) {
        setServerError('Dia de vencimento deve ser entre 1 e 28.')
        return
      }
      const payload = {
        isRecurring: true as const,
        name: form.name.trim(),
        amount,
        dueDay,
        ...(categoryValue !== undefined && { category: categoryValue }),
        endsAt: form.endsAt ? new Date(form.endsAt + 'T12:00:00').toISOString() : null,
      }
      try {
        if (isEdit && id) {
          await updateMutation.mutateAsync({ id, payload })
        } else {
          await createMutation.mutateAsync(payload)
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        void navigate({ to: '/expenses' as any })
      } catch { setServerError('Erro ao salvar. Verifique os dados.') }
    } else {
      if (!form.dueDate) { setServerError('Data de vencimento obrigatória.'); return }
      const payload = {
        isRecurring: false as const,
        name: form.name.trim(),
        amount,
        dueDate: new Date(form.dueDate + 'T12:00:00').toISOString(),
        ...(categoryValue !== undefined && { category: categoryValue }),
      }
      try {
        if (isEdit && id) {
          await updateMutation.mutateAsync({ id, payload })
        } else {
          await createMutation.mutateAsync(payload)
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        void navigate({ to: '/expenses' as any })
      } catch { setServerError('Erro ao salvar. Verifique os dados.') }
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: 'var(--space-1) var(--space-2)',
    border: '1px solid var(--color-neutral-300)', borderRadius: 4,
    fontSize: '1rem', boxSizing: 'border-box',
  }
  const labelStyle: React.CSSProperties = { display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.875rem' }
  const fieldStyle: React.CSSProperties = { marginBottom: 'var(--space-3)' }

  return (
    <div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>
        {isEdit ? 'Editar Despesa' : 'Nova Despesa'}
      </h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        {/* Type toggle */}
        <div style={fieldStyle}>
          <label style={labelStyle}>Tipo</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {[{ label: 'Recorrente', value: true }, { label: 'Avulsa', value: false }].map(({ label, value }) => (
              <button
                key={label}
                type="button"
                onClick={() => set('isRecurring', value)}
                style={{
                  padding: '6px 16px', borderRadius: 4, cursor: 'pointer', fontWeight: 600,
                  fontSize: '0.875rem', border: '1px solid',
                  background: form.isRecurring === value ? 'var(--color-primary)' : 'transparent',
                  color: form.isRecurring === value ? 'var(--color-surface)' : 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={fieldStyle}>
          <label htmlFor="exp-name" style={labelStyle}>Nome *</label>
          <input id="exp-name" style={inputStyle} value={form.name} onChange={(e) => set('name', e.target.value)} required />
        </div>

        <div style={fieldStyle}>
          <label htmlFor="exp-amount" style={labelStyle}>Valor (R$) *</label>
          <input
            id="exp-amount" inputMode="numeric" style={inputStyle}
            value={form.amountBrl} onChange={(e) => set('amountBrl', maskCurrency(e.target.value))}
            required placeholder="0,00"
          />
        </div>

        {form.isRecurring ? (
          <div style={fieldStyle}>
            <label htmlFor="exp-dueDay" style={labelStyle}>Dia de Vencimento (1–28) *</label>
            <input
              id="exp-dueDay" style={inputStyle} type="number" min="1" max="28"
              value={form.dueDay} onChange={(e) => set('dueDay', e.target.value)} required
            />
          </div>
        ) : (
          <div style={fieldStyle}>
            <label htmlFor="exp-dueDate" style={labelStyle}>Data de Vencimento *</label>
            <input
              id="exp-dueDate" style={inputStyle} type="date"
              value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} required
            />
          </div>
        )}

        <div style={fieldStyle}>
          <label htmlFor="exp-category" style={labelStyle}>Categoria</label>
          <select id="exp-category" style={inputStyle} value={form.categorySelect} onChange={(e) => set('categorySelect', e.target.value)}>
            <option value="">Sem categoria</option>
            {EXPENSE_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            <option value="Outros">Outros (digitar)</option>
          </select>
          {form.categorySelect === 'Outros' && (
            <input
              style={{ ...inputStyle, marginTop: 6 }}
              placeholder="Digite a categoria..."
              value={form.categoryOther}
              onChange={(e) => set('categoryOther', e.target.value)}
            />
          )}
        </div>

        {form.isRecurring && (
          <div style={fieldStyle}>
            <label htmlFor="exp-endsAt" style={labelStyle}>Válida até (opcional)</label>
            <input id="exp-endsAt" style={inputStyle} type="date" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
            <p style={{ fontSize: '0.78rem', color: 'var(--color-neutral-500)', marginTop: 4 }}>
              Deixe em branco para despesa recorrente sem data limite.
            </p>
          </div>
        )}

        {serverError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>{serverError}</p>}

        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="submit" disabled={isPending}
            style={{
              background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none',
              padding: 'var(--space-1) var(--space-3)', borderRadius: 4,
              cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
          </button>
          <button
            type="button"
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onClick={() => void navigate({ to: '/expenses' as any })}
            style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: 'var(--space-1) var(--space-3)', borderRadius: 4, cursor: 'pointer' }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}
