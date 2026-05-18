interface EmptyStateProps {
  iconPath: string
  title: string
  description?: string
  action?: React.ReactNode
}

export function EmptyState({ iconPath, title, description, action }: EmptyStateProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 24px', color: 'var(--color-neutral-400)' }}>
      <svg width={48} height={48} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 16, opacity: 0.45 }}>
        <path d={iconPath} />
      </svg>
      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--color-neutral-600)', marginBottom: 6 }}>{title}</h3>
      {description && (
        <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)', marginBottom: 20, textAlign: 'center', maxWidth: 320, lineHeight: 1.5 }}>{description}</p>
      )}
      {action}
    </div>
  )
}
