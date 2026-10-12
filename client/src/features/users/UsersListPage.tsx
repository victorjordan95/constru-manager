import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useUsers, useDeactivateUser } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'
import { PlusIcon } from '@/components/PlusIcon'

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Admin',
  SALES: 'Vendas',
  FINANCE: 'Financeiro',
}
const ICON_USERS = 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'

export function UsersListPage() {
  usePageTitle('Usuários')
  const { data: users, isLoading, error } = useUsers()
  const deactivateMutation = useDeactivateUser()
  const { user: me } = useAuthStore()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null)

  async function handleDeactivate(id: string, email: string) {
    const ok = await confirm({ title: 'Desativar usuário', message: `Desativar "${email}"? O usuário perderá acesso ao sistema.`, confirmLabel: 'Desativar', danger: true })
    if (!ok) return
    setDeactivatingId(id)
    deactivateMutation.mutate(id, {
      onSuccess: () => toast.success('Usuário desativado.'),
      onError: () => toast.error('Erro ao desativar usuário.'),
      onSettled: () => setDeactivatingId(null),
    })
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar usuários.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Usuários</h1>
        <div className="page-actions">
          <Link to="/users/new">
            <button style={btnPrimary}><PlusIcon />Novo usuário</button>
          </Link>
        </div>
      </div>
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        {users?.length === 0 ? (
          <EmptyState iconPath={ICON_USERS} title="Nenhum usuário cadastrado"
            action={<Link to="/users/new"><button style={btnPrimary}><PlusIcon />Novo usuário</button></Link>} />
        ) : (
          <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--color-primary-bg)' }}>
                {['Email', 'Papel', 'Status', 'Cadastrado em', 'Ações'].map((h) => (
                  <th key={h} className={h === 'Ações' ? 'no-print' : undefined} style={thStyle}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users?.map((u, i) => {
                const isMe = u.id === me?.userId
                const canDeactivate = u.isActive && !isMe
                const isDeactivating = deactivatingId === u.id

                return (
                  <tr key={u.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td data-label="Email" data-mobile-title style={tdStyle}>{u.email}</td>
                    <td data-label="Papel" data-mobile-summary style={tdStyle}>{ROLE_LABEL[u.role] ?? u.role}</td>
                    <td data-label="Status" data-mobile-summary style={tdStyle}>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, background: u.isActive ? 'var(--color-success-bg, #dcfce7)' : 'var(--color-neutral-200)', color: u.isActive ? 'var(--color-success, #16a34a)' : 'var(--color-neutral-500)' }}>
                        {u.isActive ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td data-label="Cadastrado em" style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>
                      {new Date(u.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                    <td data-label="Ações" className="responsive-table__actions no-print" style={tdStyle}>
                      <button
                        disabled={!canDeactivate || isDeactivating}
                        onClick={() => void handleDeactivate(u.id, u.email)}
                        style={{ background: canDeactivate ? 'var(--color-danger-bg)' : 'var(--color-neutral-100)', color: canDeactivate ? 'var(--color-danger)' : 'var(--color-neutral-400)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: canDeactivate && !isDeactivating ? 'pointer' : 'not-allowed', fontSize: '0.875rem', opacity: isDeactivating ? 0.6 : 1 }}
                      >
                        {isDeactivating ? 'Desativando...' : 'Desativar'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
