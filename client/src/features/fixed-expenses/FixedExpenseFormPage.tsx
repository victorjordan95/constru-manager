import { useState, useEffect } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useFixedExpense, useCreateFixedExpense, useUpdateFixedExpense } from './hooks';
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput';
import { FIXED_EXPENSE_CATEGORIES, isOtherCategory } from './categories';

type FormState = {
  name: string;
  amountBrl: string;
  dueDay: string;
  categorySelect: string;
  categoryOther: string;
  endsAt: string;
};

const empty: FormState = {
  name: '',
  amountBrl: '',
  dueDay: '1',
  categorySelect: '',
  categoryOther: '',
  endsAt: '',
};

export function FixedExpenseFormPage() {
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { id?: string };
  const id = params.id;
  const isEdit = Boolean(id);

  const { data: existing } = useFixedExpense(id ?? '', { enabled: isEdit });
  const createMutation = useCreateFixedExpense();
  const updateMutation = useUpdateFixedExpense();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const [form, setForm] = useState<FormState>(empty);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) {
      const cat = existing.category ?? '';
      const other = isOtherCategory(cat);
      setForm({
        name: existing.name,
        amountBrl: centsToMasked(existing.amount),
        dueDay: String(existing.dueDay),
        categorySelect: cat === '' ? '' : other ? 'Outros' : cat,
        categoryOther: other ? cat : '',
        endsAt: existing.endsAt ? existing.endsAt.slice(0, 10) : '',
      });
    } else if (!isEdit) {
      setForm(empty);
      setServerError(null);
    }
  }, [existing, isEdit, id]);

  function set(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const amount = parseCurrencyInput(form.amountBrl);
    const dueDay = parseInt(form.dueDay, 10);
    if (isNaN(amount) || amount <= 0) {
      setServerError('Valor inválido.');
      return;
    }
    if (isNaN(dueDay) || dueDay < 1 || dueDay > 28) {
      setServerError('Dia de vencimento deve ser entre 1 e 28.');
      return;
    }
    const categoryValue =
      form.categorySelect === 'Outros'
        ? form.categoryOther.trim() || undefined
        : form.categorySelect || undefined;
    const payload = {
      name: form.name.trim(),
      amount,
      dueDay,
      ...(categoryValue !== undefined && { category: categoryValue }),
      endsAt: form.endsAt ? new Date(form.endsAt + 'T12:00:00').toISOString() : null,
    };
    try {
      if (isEdit && id) {
        await updateMutation.mutateAsync({ id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void navigate({ to: '/fixed-expenses' as any });
    } catch {
      setServerError('Erro ao salvar. Verifique os dados.');
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: 'var(--space-1) var(--space-2)',
    border: '1px solid var(--color-neutral-300)',
    borderRadius: 4,
    fontSize: '1rem',
    boxSizing: 'border-box',
  };
  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: 4,
    fontWeight: 600,
    fontSize: '0.875rem',
  };
  const fieldStyle: React.CSSProperties = { marginBottom: 'var(--space-3)' };

  return (
    <div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>
        {isEdit ? 'Editar Despesa Fixa' : 'Nova Despesa Fixa'}
      </h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div style={fieldStyle}>
          <label htmlFor="fe-name" style={labelStyle}>Nome *</label>
          <input
            id="fe-name"
            style={inputStyle}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            required
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-amount" style={labelStyle}>Valor (R$) *</label>
          <input
            id="fe-amount"
            inputMode="numeric"
            style={inputStyle}
            value={form.amountBrl}
            onChange={(e) => set('amountBrl', maskCurrency(e.target.value))}
            required
            placeholder="0,00"
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-dueDay" style={labelStyle}>Dia de Vencimento (1–28) *</label>
          <input
            id="fe-dueDay"
            style={inputStyle}
            type="number"
            min="1"
            max="28"
            value={form.dueDay}
            onChange={(e) => set('dueDay', e.target.value)}
            required
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-category" style={labelStyle}>Categoria</label>
          <select
            id="fe-category"
            style={inputStyle}
            value={form.categorySelect}
            onChange={(e) => set('categorySelect', e.target.value)}
          >
            <option value="">Sem categoria</option>
            {FIXED_EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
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
        <div style={fieldStyle}>
          <label htmlFor="fe-endsAt" style={labelStyle}>Válida até (opcional)</label>
          <input
            id="fe-endsAt"
            style={inputStyle}
            type="date"
            value={form.endsAt}
            onChange={(e) => set('endsAt', e.target.value)}
          />
          <p style={{ fontSize: '0.78rem', color: 'var(--color-neutral-500)', marginTop: 4 }}>
            Deixe em branco para despesa recorrente sem data limite.
          </p>
        </div>
        {serverError && (
          <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>
            {serverError}
          </p>
        )}
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-3)',
              borderRadius: 4,
              cursor: isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
          </button>
          <button
            type="button"
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onClick={() => void navigate({ to: '/fixed-expenses' as any })}
            style={{
              background: 'var(--color-neutral-200)',
              color: 'var(--color-neutral-900)',
              border: 'none',
              padding: 'var(--space-1) var(--space-3)',
              borderRadius: 4,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
