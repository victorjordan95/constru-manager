import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useFixedExpenses, useDeleteFixedExpense } from './hooks'
import { formatCurrency } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/ConfirmModal'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'

const ICON_EXPENSES = 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'

export function FixedExpensesListPage() {
  usePageTitle('Despesas Fixas')
  const { data: expenses, isLoading, error } = useFixedExpenses()
  const deleteMutation = useDeleteFixedExpense()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Desativar despesa', message: `Desativar "${name}"?`, confirmLabel: 'Desativar', danger: true })
    if (!ok) return
    setDeletingId(id)
    try {
      await deleteMutation.mutateAsync(id)
      toast.success('Despesa desativada.')
    } catch {
      toast.error('Erro ao desativar despesa.')
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar despesas fixas.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Despesas Fixas</h1>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Link to={'/fixed-expenses/new' as any}>
          <button style={btnPrimary}>+ Nova Despesa</button>
        </Link>
      </div>
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        {expenses?.length === 0 ? (
          <EmptyState iconPath={ICON_EXPENSES} title="Nenhuma despesa fixa cadastrada" description="Registre despesas recorrentes para incluir no DRE."
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            action={<Link to={'/fixed-expenses/new' as any}><button style={btnPrimary}>+ Nova Despesa</button></Link>} />
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                {['Nome', 'Valor', 'Categoria', 'Dia Venc.', 'Ações'].map((h) => (
                  <th key={h} style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {expenses?.map((e, i) => (
                <tr key={e.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                  <td style={{ padding: '8px 12px' }}>{e.name}</td>
                  <td style={{ padding: '8px 12px' }}>{formatCurrency(e.amount)}</td>
                  <td style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{e.category ?? '—'}</td>
                  <td style={{ padding: '8px 12px' }}>Dia {e.dueDay}</td>
                  <td style={{ padding: '8px 12px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      <Link to={'/fixed-expenses/$id/edit' as any} params={{ id: e.id } as any}>
                        <button style={btnEdit}>Editar</button>
                      </Link>
                      <button
                        style={{ ...btnDelete, opacity: deletingId === e.id ? 0.6 : 1 }}
                        disabled={deletingId === e.id}
                        onClick={() => void handleDelete(e.id, e.name)}
                      >
                        Desativar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger)', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
