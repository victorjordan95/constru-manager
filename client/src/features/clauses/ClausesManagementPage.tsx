import { useState } from 'react'
import { useClauses, useCreateClause, useUpdateClause, useDeleteClause } from './hooks'
import { PageLoading } from '@/components/PageLoading'
import { useConfirm } from '@/components/useConfirm'
import type { Clause } from './types'

type FormState = { title: string; body: string; order: string }
const emptyForm: FormState = { title: '', body: '', order: '0' }

export function ClausesManagementPage() {
  const { data: clauses, isLoading } = useClauses()
  const createMutation = useCreateClause()
  const updateMutation = useUpdateClause()
  const deleteMutation = useDeleteClause()
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editing, setEditing] = useState<Clause | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { confirm, modal } = useConfirm()

  async function handleDelete(clause: Clause) {
    const ok = await confirm({
      title: 'Excluir cláusula',
      message: `Você deseja mesmo excluir "${clause.title}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    })
    if (ok) deleteMutation.mutate(clause.id)
  }

  function startEdit(clause: Clause) {
    setEditing(clause)
    setForm({ title: clause.title, body: clause.body, order: String(clause.order) })
    setServerError(null)
  }

  function cancelEdit() {
    setEditing(null)
    setForm(emptyForm)
    setServerError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError(null)
    const payload = { title: form.title, body: form.body, order: Number(form.order) || 0 }
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload })
      } else {
        await createMutation.mutateAsync(payload)
      }
      cancelEdit()
    } catch {
      setServerError('Erro ao salvar cláusula. Tente novamente.')
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending
  const inputStyle: React.CSSProperties = {
    display: 'block', width: '100%', padding: 'var(--space-1)', borderRadius: 4,
    border: '1px solid var(--color-neutral-300)', fontSize: '1rem', boxSizing: 'border-box',
  }

  return (
    <div className="app-page--wide">
      {modal}
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Cláusulas</h1>

      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-2)', color: 'var(--color-neutral-700)' }}>
          {editing ? 'Editar Cláusula' : 'Nova Cláusula'}
        </h2>
        {serverError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-1)' }}>{serverError}</p>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Título *</span>
            <input style={inputStyle} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Texto *</span>
            <textarea
              rows={5}
              style={{ ...inputStyle, resize: 'vertical' }}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 140 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Ordem de exibição</span>
            <input type="number" min={0} style={inputStyle} value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
          </label>
          <div className="no-print" style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
            <button type="submit" disabled={isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1 }}>
              {isPending ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Adicionar Cláusula'}
            </button>
            {editing && (
              <button type="button" onClick={cancelEdit} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : clauses?.length === 0 ? (
        <p style={{ color: 'var(--color-neutral-600)' }}>Nenhuma cláusula cadastrada ainda.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {clauses?.map((clause) => (
            <div key={clause.id} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2) var(--space-3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 600, marginBottom: 4 }}>{clause.order}. {clause.title}</p>
                  <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{clause.body}</p>
                </div>
                <div className="no-print" style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                  <button onClick={() => startEdit(clause)} style={{ background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}>
                    Editar
                  </button>
                  <button
                    onClick={() => void handleDelete(clause)}
                    style={{ background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
