import { useToastStore } from '@/stores/toastStore'

const colors = {
  success: { bg: '#16a34a', icon: '✓' },
  error:   { bg: '#dc2626', icon: '✕' },
  info:    { bg: '#2563eb', icon: 'ℹ' },
}

export function Toaster() {
  const { toasts, remove } = useToastStore()
  if (toasts.length === 0) return null

  return (
    <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 9999, display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => remove(t.id)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 16px',
            borderRadius: 8,
            background: colors[t.type].bg,
            color: '#fff',
            fontSize: '0.875rem',
            fontWeight: 500,
            boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
            minWidth: 260,
            maxWidth: 380,
            cursor: 'pointer',
            pointerEvents: 'auto',
            animation: 'toast-in 0.2s ease',
          }}
        >
          <span style={{ fontSize: '1rem', flexShrink: 0 }}>{colors[t.type].icon}</span>
          {t.message}
        </div>
      ))}
      <style>{`@keyframes toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>
  )
}
