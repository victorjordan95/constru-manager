import { useState, useEffect } from 'react'
import { Outlet, Link, useNavigate, useLocation } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { queryClient } from '@/lib/queryClient'
import { logout as apiLogout } from '@/features/auth/api'
import { useCurrentOrganization } from '@/features/organizations/hooks'

export function AppLayout() {
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: currentOrg } = useCurrentOrganization()
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    setIsOpen(false)
  }, [location.href])

  async function handleLogout() {
    try {
      await apiLogout()
    } catch {
      // ignore — still clear local auth
    }
    queryClient.clear()
    clearAuth()
    void navigate({ to: '/login' })
  }

  const linkStyle: React.CSSProperties = {
    color: 'inherit',
    textDecoration: 'none',
    display: 'block',
    padding: '6px 8px',
    borderRadius: 4,
  }

  const close = () => setIsOpen(false)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', fontFamily: 'var(--font-family)' }}>
      {/* Mobile topbar — hidden on desktop via CSS */}
      <div className="app-topbar">
        <button
          className="hamburger"
          onClick={() => setIsOpen((v) => !v)}
          aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={isOpen}
        >
          {isOpen ? '✕' : '☰'}
        </button>
        <span style={{ fontWeight: 700, fontSize: '1rem' }}>
          {currentOrg?.name ?? 'Constru Manager'}
        </span>
      </div>

      <div style={{ display: 'flex', flex: 1 }}>
        {/* Sidebar */}
        <nav
          className={`sidebar${isOpen ? ' sidebar--open' : ''}`}
          style={{
            width: 'var(--sidebar-width)',
            flexShrink: 0,
            background: 'var(--color-primary)',
            color: 'var(--color-surface)',
            padding: 'var(--space-3)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ marginBottom: 'var(--space-3)' }}>
            {currentOrg?.logoUrl ? (
              <img
                src={currentOrg.logoUrl}
                alt={currentOrg.name}
                style={{ maxHeight: 40, maxWidth: '100%', objectFit: 'contain', display: 'block' }}
              />
            ) : (
              <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Constru Manager</p>
            )}
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
            {user?.role === 'SUPER_ADMIN' ? (
              <>
                <li><Link to="/organizations" style={linkStyle} onClick={close}>Organizações</Link></li>
                <li><Link to="/users" style={linkStyle} onClick={close}>Usuários</Link></li>
              </>
            ) : (
              <>
                {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                  <li><Link to="/clients" style={linkStyle} onClick={close}>Clientes</Link></li>
                )}
                {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                  <li><Link to="/products" style={linkStyle} onClick={close}>Produtos</Link></li>
                )}
                {user?.role === 'ADMIN' && (
                  <li><Link to="/kits" style={linkStyle} onClick={close}>Kits</Link></li>
                )}
                {user?.role === 'ADMIN' && (
                  <li><Link to="/clauses" style={linkStyle} onClick={close}>Cláusulas</Link></li>
                )}
                {user?.role === 'ADMIN' && (
                  <li><Link to="/users" style={linkStyle} onClick={close}>Usuários</Link></li>
                )}
                {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                  <li><Link to="/quotes" style={linkStyle} onClick={close}>Orçamentos</Link></li>
                )}
                {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                  <li><Link to="/finance" style={linkStyle} onClick={close}>Financeiro</Link></li>
                )}
                {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                  <li><Link to="/dre" style={linkStyle} onClick={close}>DRE</Link></li>
                )}
                {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                  <li><Link to="/fixed-expenses" style={linkStyle} onClick={close}>Despesas Fixas</Link></li>
                )}
                {user?.role === 'ADMIN' && (
                  <li><Link to="/settings" style={linkStyle} onClick={close}>Configurações</Link></li>
                )}
              </>
            )}
          </ul>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 'var(--space-2)' }}>
            <p style={{ fontSize: '0.75rem', marginBottom: 4, opacity: 0.7 }}>{user?.role}</p>
            <button
              onClick={() => void handleLogout()}
              style={{
                background: 'none',
                border: '1px solid rgba(255,255,255,0.5)',
                color: 'var(--color-surface)',
                padding: '6px var(--space-1)',
                borderRadius: 4,
                cursor: 'pointer',
                width: '100%',
                fontSize: '0.875rem',
              }}
            >
              Sair
            </button>
          </div>
        </nav>

        {/* Backdrop — closes menu when tapped */}
        {isOpen && (
          <div className="sidebar-backdrop" onClick={close} />
        )}

        <main
          style={{
            flex: 1,
            padding: 'var(--space-4)',
            overflow: 'auto',
            background: 'var(--color-neutral-100)',
          }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
