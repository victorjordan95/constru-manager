import { useState, useEffect, type ReactNode } from 'react'
import { Outlet, Link, useNavigate, useLocation } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { queryClient } from '@/lib/queryClient'
import { logout as apiLogout } from '@/features/auth/api'
import { useCurrentOrganization } from '@/features/organizations/hooks'
import { canAccessRoute, type AppRole } from '@/router/permissions'
import { Toaster } from '@/components/Toaster'
import { MobileRowSheet } from '@/components/MobileRowSheet'
import { TrialSummaryCard } from '@/features/billing/TrialSummaryCard'
import { BrandFonts, CantrusMark } from '@/components/Brand'
import './app-shell.css'

// ── Icons (24px grid, 1.75 stroke) ───────────────────────────────────────────
function Icon({ d }: { d: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const icons = {
  home:      'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  radar:     'M12 12 19 5M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12h.01',
  clients:   'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  quotes:    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5',
  products:  'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12',
  kits:      'M3 7h18v13H3zM8 7V4h8v3M3 12h18',
  works:     'M2 21h20M5 21V9l7-5 7 5v12M9 21v-5h6v5M9 11h.01M15 11h.01',
  templates: 'M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  finance:   'M3 3v18h18M7 15l4-4 3 3 5-6',
  cashBook:  'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M9 7h7M9 11h5',
  dre:       'M18 20V10M12 20V4M6 20v-6',
  expenses:  'M21 12V7H5a2 2 0 0 1 0-4h14v4M3 5v14a2 2 0 0 0 2 2h16v-5M18 12a2 2 0 0 0 0 4h4v-4z',
  clauses:   'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4',
  users:     'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  settings:  'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  orgs:      'M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9h.01M9 13h.01M9 17h.01',
  logout:    'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  menu:      'M4 6h16M4 12h16M4 18h16',
  close:     'M18 6 6 18M6 6l12 12',
}

type NavLinkDef = { to: string; label: string; icon: keyof typeof icons }
type NavGroupDef = { id: string; label: string; links: NavLinkDef[] }

// Visibility comes from the same role matrix the router enforces (router/permissions.ts).
const TOP_LINKS: NavLinkDef[] = [
  { to: '/home', label: 'Início', icon: 'home' },
  { to: '/pending', label: 'Radar da Obra', icon: 'radar' },
]

const GROUPS: NavGroupDef[] = [
  { id: 'commercial', label: 'Comercial', links: [
    { to: '/clients', label: 'Clientes', icon: 'clients' },
    { to: '/quotes', label: 'Orçamentos', icon: 'quotes' },
    { to: '/products', label: 'Produtos', icon: 'products' },
    { to: '/kits', label: 'Kits', icon: 'kits' },
  ] },
  { id: 'works', label: 'Obras', links: [
    { to: '/works', label: 'Obras', icon: 'works' },
    { to: '/works/templates', label: 'Modelos de obra', icon: 'templates' },
  ] },
  { id: 'finance', label: 'Financeiro', links: [
    { to: '/finance', label: 'Painel', icon: 'finance' },
    { to: '/cash-book', label: 'Livro caixa', icon: 'cashBook' },
    { to: '/dre', label: 'DRE', icon: 'dre' },
    { to: '/expenses', label: 'Despesas', icon: 'expenses' },
  ] },
  { id: 'admin', label: 'Administração', links: [
    { to: '/clauses', label: 'Cláusulas', icon: 'clauses' },
    { to: '/users', label: 'Usuários', icon: 'users' },
    { to: '/settings', label: 'Configurações', icon: 'settings' },
  ] },
]

const ROLE_LABEL: Record<AppRole, string> = {
  SUPER_ADMIN: 'Suporte Cantrus',
  ADMIN: 'Administração',
  SALES: 'Vendas',
  FINANCE: 'Financeiro',
}

function isActive(to: string, path: string) {
  if (path === to) return true
  if (to === '/home') return false
  return path.startsWith(`${to}/`) && !(to === '/works' && path.startsWith('/works/templates'))
}

function routeGroup(path: string, role: AppRole | undefined) {
  const owner = GROUPS.find((g) => g.links.some((l) => isActive(l.to, path)))
  if (owner) return owner.id
  return role === 'FINANCE' ? 'finance' : role === 'ADMIN' || role === 'SALES' ? 'commercial' : 'works'
}

function NavItem({ link, path, onNavigate }: { link: NavLinkDef; path: string; onNavigate: () => void }) {
  const active = isActive(link.to, path)
  return (
    <li>
      <Link to={link.to} className="nav-link" aria-current={active ? 'page' : undefined} onClick={onNavigate}>
        <Icon d={icons[link.icon]} />
        <span>{link.label}</span>
      </Link>
    </li>
  )
}

function NavGroup({ group, open, toggle, active, children }: { group: NavGroupDef; open: boolean; toggle: () => void; active: boolean; children: ReactNode }) {
  return (
    <li className="sidebar-group">
      <button
        className={`sidebar-group__toggle${active ? ' is-current' : ''}`}
        type="button"
        aria-expanded={open}
        aria-controls={`nav-${group.id}`}
        onClick={toggle}
      >
        <span>{group.label}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <ul id={`nav-${group.id}`} className="sidebar-group__links" hidden={!open}>{children}</ul>
    </li>
  )
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? 'C') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

// ── AppLayout ─────────────────────────────────────────────────────────────────
export function AppLayout() {
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: currentOrg } = useCurrentOrganization()
  const [isOpen, setIsOpen] = useState(false)
  const path = location.pathname
  const role = user?.role
  const [expanded, setExpanded] = useState<{ path: string; group: string | null } | null>(null)

  /* eslint-disable react-hooks/set-state-in-effect -- close the mobile menu when navigation changes */
  useEffect(() => { setIsOpen(false) }, [location.href])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!isOpen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen])

  // Signing out loses nothing and is one click to undo, so no confirmation dialog.
  async function handleLogout() {
    try { await apiLogout() } catch { /* ignore */ }
    queryClient.clear()
    clearAuth()
    void navigate({ to: '/login' })
  }

  const close = () => setIsOpen(false)
  const openGroup = expanded?.path === path ? expanded.group : routeGroup(path, role)
  const toggleGroup = (group: string) => setExpanded({ path, group: openGroup === group ? null : group })
  const visible = (link: NavLinkDef) => canAccessRoute(link.to, role)
  const orgName = currentOrg?.name ?? 'Cantrus'

  return (
    <div className="app-shell">
      <BrandFonts />
      <a href="#conteudo" className="app-skip">Pular para o conteúdo</a>

      {/* Mobile topbar */}
      <header className="app-topbar app-shell__topbar no-print">
        <button className="hamburger" onClick={() => setIsOpen((v) => !v)} aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={isOpen} aria-controls="app-sidebar">
          <Icon d={isOpen ? icons.close : icons.menu} />
        </button>
        <CantrusMark className="app-topbar__mark" />
        <span className="app-topbar__org">{orgName}</span>
      </header>

      <div className="app-shell__body">
        <nav id="app-sidebar" aria-label="Menu principal" className={`sidebar app-shell__sidebar no-print${isOpen ? ' sidebar--open' : ''}`}>
          <Link to="/home" className="sidebar__brand" onClick={close}>
            {currentOrg?.logoUrl ? (
              <span className="sidebar__logo"><img src={currentOrg.logoUrl} alt="" /></span>
            ) : (
              <CantrusMark className="sidebar__mark" />
            )}
            <span className="sidebar__org">
              <strong>{orgName}</strong>
              <small>Cantrus</small>
            </span>
          </Link>

          <ul className="sidebar__nav">
            {role === 'SUPER_ADMIN' ? (
              <NavItem link={{ to: '/organizations', label: 'Organizações', icon: 'orgs' }} path={path} onNavigate={close} />
            ) : (
              <>
                {TOP_LINKS.filter(visible).map((link) => <NavItem key={link.to} link={link} path={path} onNavigate={close} />)}
                {GROUPS.map((group) => {
                  const links = group.links.filter(visible)
                  if (links.length === 0) return null
                  return (
                    <NavGroup
                      key={group.id}
                      group={group}
                      open={openGroup === group.id}
                      active={links.some((l) => isActive(l.to, path))}
                      toggle={() => toggleGroup(group.id)}
                    >
                      {links.map((link) => <NavItem key={link.to} link={link} path={path} onNavigate={close} />)}
                    </NavGroup>
                  )
                })}
              </>
            )}
          </ul>

          <div className="sidebar__footer">
            <Link to="/account" className="sidebar__user" aria-current={path === '/account' ? 'page' : undefined} onClick={close}>
              <span className="sidebar__avatar" aria-hidden="true">{initials(orgName)}</span>
              <span className="sidebar__who">
                <strong>Minha conta</strong>
                <small>{role ? ROLE_LABEL[role] : ''}</small>
              </span>
            </Link>
            <button type="button" className="sidebar__logout" onClick={() => void handleLogout()}>
              <Icon d={icons.logout} />
              Sair
            </button>
            <span className="sidebar__version">v{__APP_VERSION__}</span>
          </div>
        </nav>

        {isOpen && <div className="sidebar-backdrop app-shell__backdrop no-print" onClick={close} />}

        <main id="conteudo" className="app-shell__main" tabIndex={-1}>
          <TrialSummaryCard />
          <Outlet />
        </main>
      </div>
      <Toaster />
      <MobileRowSheet />
    </div>
  )
}
