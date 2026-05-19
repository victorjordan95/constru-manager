import { useState } from 'react'
import { useClauses } from '@/features/clauses/hooks'
import { useUpdateQuoteClauses } from './hooks'
import { useToast } from '@/stores/toastStore'
import type { Quote } from './types'

interface Props {
  quote: Quote
  onClose: () => void
}

export function EditClausesModal({ quote, onClose }: Props) {
  const { data: clauses } = useClauses()
  const updateMutation = useUpdateQuoteClauses()
  const toast = useToast()

  const [selectedIds, setSelectedIds] = useState<string[]>(
    quote.selectedClauses.map((sc) => sc.clause.id),
  )
  const [customText, setCustomText] = useState(quote.customClausesText ?? '')

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  async function handleSave() {
    await updateMutation.mutateAsync(
      { id: quote.id, payload: { clauseIds: selectedIds, customClausesText: customText.trim() || undefined } },
      {
        onSuccess: () => { toast.success('Cláusulas atualizadas.'); onClose() },
        onError: () => toast.error('Erro ao atualizar cláusulas.'),
      },
    )
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
      onClick={(e) => { if (e.target === e.currentTarget && !updateMutation.isPending) onClose() }}
    >
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: 'var(--space-3)', width: '100%', maxWidth: 560, maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Editar cláusulas</h2>

        <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!clauses || clauses.length === 0 ? (
            <p style={{ color: 'var(--color-neutral-500)', fontSize: '0.875rem' }}>Nenhuma cláusula cadastrada.</p>
          ) : (
            clauses.map((clause) => (
              <label
                key={clause.id}
                style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', padding: '8px 10px', borderRadius: 6, border: `1px solid ${selectedIds.includes(clause.id) ? 'var(--color-primary)' : 'var(--color-neutral-300)'}`, background: selectedIds.includes(clause.id) ? 'var(--color-primary-bg)' : 'transparent' }}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(clause.id)}
                  onChange={() => toggle(clause.id)}
                  style={{ marginTop: 3, flexShrink: 0 }}
                />
                <div>
                  <strong style={{ fontSize: '0.875rem' }}>{clause.order}. {clause.title}</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--color-neutral-600)', lineHeight: 1.4 }}>
                    {clause.body.length > 120 ? `${clause.body.slice(0, 120)}…` : clause.body}
                  </p>
                </div>
              </label>
            ))
          )}

          <div style={{ marginTop: 4 }}>
            <label style={{ fontSize: '0.875rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Disposições adicionais
            </label>
            <textarea
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              rows={4}
              placeholder="Texto livre de condições adicionais..."
              style={{ width: '100%', resize: 'vertical', padding: 8, borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.875rem', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4, borderTop: '1px solid var(--color-neutral-200)' }}>
          <button
            onClick={onClose}
            disabled={updateMutation.isPending}
            style={{ padding: '6px 16px', borderRadius: 4, border: '1px solid var(--color-neutral-300)', background: 'none', cursor: 'pointer', fontSize: '0.875rem' }}
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={updateMutation.isPending}
            style={{ padding: '6px 16px', borderRadius: 4, border: 'none', background: 'var(--color-primary)', color: 'var(--color-surface)', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, opacity: updateMutation.isPending ? 0.6 : 1 }}
          >
            {updateMutation.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
