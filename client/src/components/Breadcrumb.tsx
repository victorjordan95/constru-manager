import { Link } from '@tanstack/react-router'

interface BreadcrumbItem {
  label: string
  to?: string
  params?: Record<string, string>
}

export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 20, fontSize: '0.825rem' }}>
      {items.map((item, i) => (
        <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {i > 0 && <span style={{ color: 'var(--color-neutral-400)' }}>/</span>}
          {item.to ? (
            <Link
              to={item.to}
              params={item.params}
              style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}
            >
              {item.label}
            </Link>
          ) : (
            <span style={{ color: 'var(--color-neutral-600)', fontWeight: 500 }}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
