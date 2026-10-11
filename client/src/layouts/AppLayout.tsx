import { useState, useEffect, type ReactNode } from 'react'
import { Outlet, Link, useNavigate, useLocation } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { queryClient } from '@/lib/queryClient'
import { logout as apiLogout } from '@/features/auth/api'
import { useCurrentOrganization } from '@/features/organizations/hooks'
import { Toaster } from '@/components/Toaster'
import { MobileRowSheet } from '@/components/MobileRowSheet'
import { useConfirm } from '@/components/useConfirm'

// ── Inline SVG icons ─────────────────────────────────────────────────────────
function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={d} />
    </svg>
  )
}

const icons = {
  clients:      'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  products:     'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z',
  kits:         'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  clauses:      'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  users:        'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  quotes:       'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M12 12h.01M12 16h.01M8 12h.01M8 16h.01M16 12h.01',
  works:         'M4 19h16M6 16V8M10 16V4M14 16v-6M18 16V6',
  finance:      'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  cashBook:     'M4 4h16v16H4zM8 2v4M16 2v4M4 10h16M8 14h3M8 18h8',
  dre:          'M18 20V10M12 20V4M6 20v-6',
  expenses:     'M2 17 12 2l10 15H2zM12 12v4M12 17v.01',
  settings:     'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  orgs:         'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10',
  account:      'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
}

// ── NavItem ──────────────────────────────────────────────────────────────────
function NavItem({
  to,
  label,
  iconPath,
  onClick,
  currentPath,
}: {
  to: string
  label: string
  iconPath: string
  onClick: () => void
  currentPath: string
}) {
  const active = currentPath === to || (to !== '/home' && currentPath.startsWith(`${to}/`) && !(to === '/works' && currentPath.startsWith('/works/templates')))
  const [hovered, setHovered] = useState(false)

  return (
    <li>
      <Link
        to={to}
        aria-current={active ? 'page' : undefined}
        onClick={onClick}
        className={!active && hovered ? 'sidebar-nav-link' : undefined}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '7px 10px',
          borderRadius: 6,
          textDecoration: 'none',
          fontSize: '0.875rem',
          fontWeight: active ? 600 : 400,
          color: active ? 'var(--color-surface)' : 'rgba(255,255,255,0.72)',
          background: active ? 'rgba(255,255,255,0.15)' : 'transparent',
          transition: 'background 0.15s, color 0.15s',
        }}
      >
        <Icon d={iconPath} size={15} />
        {label}
      </Link>
    </li>
  )
}

function NavGroup({ id, label, open, toggle, children }: { id: string; label: string; open: boolean; toggle: () => void; children: ReactNode }) {
  return <li className="sidebar-group">
    <button className="sidebar-group__toggle" type="button" aria-expanded={open} aria-controls={`nav-${id}`} onClick={toggle}><span>{label}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: open ? 'rotate(180deg)' : undefined }}><path d="m6 9 6 6 6-6" /></svg></button>
    <ul id={`nav-${id}`} className="sidebar-group__links" hidden={!open}>{children}</ul>
  </li>
}

// ── AppLayout ─────────────────────────────────────────────────────────────────
export function AppLayout() {
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: currentOrg } = useCurrentOrganization()
  const [isOpen, setIsOpen] = useState(false)
  const { confirm, modal: confirmModal } = useConfirm()

  /* eslint-disable react-hooks/set-state-in-effect -- close the mobile menu when navigation changes */
  useEffect(() => { setIsOpen(false) }, [location.href])
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleLogout() {
    const ok = await confirm({ title: 'Sair da conta', message: 'Você deseja mesmo encerrar a sessão?', confirmLabel: 'Sair' })
    if (!ok) return
    try { await apiLogout() } catch { /* ignore */ }
    queryClient.clear()
    clearAuth()
    void navigate({ to: '/login' })
  }

  const close = () => setIsOpen(false)
  const path = location.pathname
  const [expanded, setExpanded] = useState<{ path: string; group: string | null } | null>(null)
  const routeGroup = path.startsWith('/works') ? 'works' : ['/finance', '/cash-book', '/dre', '/expenses'].some(route => path.startsWith(route)) ? 'finance' : ['/clauses', '/users', '/settings'].some(route => path.startsWith(route)) ? 'admin' : user?.role === 'FINANCE' ? 'finance' : 'commercial'
  const openGroup = expanded?.path === path ? expanded.group : routeGroup
  const toggleGroup = (group: string) => setExpanded({ path, group: openGroup === group ? null : group })

  return (
    <div className="app-shell" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', fontFamily: 'var(--font-family)' }}>
      {confirmModal}
      {/* Mobile topbar */}
      <div className="app-topbar app-shell__topbar no-print">
        <button className="hamburger" onClick={() => setIsOpen((v) => !v)} aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={isOpen}>
          {isOpen ? '✕' : '☰'}
        </button>
        <span style={{ fontWeight: 700, fontSize: '1rem' }}>
          {currentOrg?.name ?? 'Cantrus'}
        </span>
      </div>

      <div className="app-shell__body" style={{ display: 'flex', flex: 1 }}>
        {/* Sidebar */}
        <nav
          className={`sidebar app-shell__sidebar no-print${isOpen ? ' sidebar--open' : ''}`}
          style={{ width: 'var(--sidebar-width)', flexShrink: 0, background: 'var(--color-primary)', color: 'var(--color-surface)', padding: 'var(--space-3)', display: 'flex', flexDirection: 'column' }}
        >
          {/* Logo / org name */}
          <div style={{ marginBottom: 'var(--space-3)' }}>
            {currentOrg?.logoUrl ? (
              <img src={currentOrg.logoUrl} alt={currentOrg.name} style={{ maxHeight: 40, maxWidth: '100%', objectFit: 'contain', display: 'block' }} />
            ) : (
              <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>{currentOrg?.name ?? 'Cantrus'}</p>
            )}
          </div>

          {/* Nav items */}
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
            {user?.role === 'SUPER_ADMIN' ? (
              <>
                <NavItem to="/organizations" label="Organizações" iconPath={icons.orgs} onClick={close} currentPath={path} />
              </>
            ) : (
              <>
                <NavItem to="/pending" label="Radar da Obra" iconPath={icons.works} onClick={close} currentPath={path} />
                {(user?.role === 'SALES' || user?.role === 'ADMIN') && <NavGroup id="commercial" label="Comercial" open={openGroup === 'commercial'} toggle={() => toggleGroup('commercial')}>
                  <NavItem to="/clients" label="Clientes" iconPath={icons.clients} onClick={close} currentPath={path} />
                  <NavItem to="/quotes" label="Orçamentos" iconPath={icons.quotes} onClick={close} currentPath={path} />
                  <NavItem to="/products" label="Produtos" iconPath={icons.products} onClick={close} currentPath={path} />
                  {user?.role === 'ADMIN' && <NavItem to="/kits" label="Kits" iconPath={icons.kits} onClick={close} currentPath={path} />}
                </NavGroup>}
                <NavGroup id="works" label="Obras" open={openGroup === 'works'} toggle={() => toggleGroup('works')}>
                  <NavItem to="/works" label="Acompanhamento de obras" iconPath={icons.works} onClick={close} currentPath={path} />
                  {user?.role === 'ADMIN' && <NavItem to="/works/templates" label="Modelos de obra" iconPath={icons.works} onClick={close} currentPath={path} />}
                </NavGroup>
                {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && <NavGroup id="finance" label="Financeiro" open={openGroup === 'finance'} toggle={() => toggleGroup('finance')}>
                  <NavItem to="/finance" label="Painel" iconPath={icons.finance} onClick={close} currentPath={path} />
                  <NavItem to="/cash-book" label="Livro caixa" iconPath={icons.cashBook} onClick={close} currentPath={path} />
                  <NavItem to="/dre" label="DRE" iconPath={icons.dre} onClick={close} currentPath={path} />
                  <NavItem to="/expenses" label="Despesas" iconPath={icons.expenses} onClick={close} currentPath={path} />
                </NavGroup>}
                {user?.role === 'ADMIN' && <NavGroup id="admin" label="Administração" open={openGroup === 'admin'} toggle={() => toggleGroup('admin')}>
                  <NavItem to="/clauses" label="Cláusulas" iconPath={icons.clauses} onClick={close} currentPath={path} />
                  <NavItem to="/users" label="Usuários" iconPath={icons.users} onClick={close} currentPath={path} />
                  <NavItem to="/settings" label="Configurações" iconPath={icons.settings} onClick={close} currentPath={path} />
                </NavGroup>}
              </>
            )}
          </ul>

          {/* Footer: account + role + version + logout */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 var(--space-1) 0', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <NavItem to="/account" label="Minha conta" iconPath={icons.account} onClick={close} currentPath={path} />
            </ul>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <p style={{ fontSize: '0.72rem', margin: 0, opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{user?.role}</p>
              <span style={{ fontSize: '0.68rem', opacity: 0.35, letterSpacing: '0.03em' }}>v{__APP_VERSION__}</span>
            </div>
            <button
              onClick={() => void handleLogout()}
              style={{ background: 'none', border: '1px solid rgba(255,255,255,0.3)', color: 'var(--color-surface)', padding: '6px var(--space-1)', borderRadius: 4, cursor: 'pointer', width: '100%', fontSize: '0.875rem', opacity: 0.8 }}
            >
              Sair
            </button>
          </div>
        </nav>

        {isOpen && <div className="sidebar-backdrop app-shell__backdrop no-print" onClick={close} />}

        <main
          className="app-shell__main"
          style={{ flex: 1, minWidth: 0, width: '100%', padding: 'var(--space-4)', overflow: 'auto', background: 'var(--color-neutral-100)' }}
        >
          <Outlet />
        </main>
      </div>
      <Toaster />
      <MobileRowSheet />
    </div>
  )
}
