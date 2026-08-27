import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

interface ConfirmOptions {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
}
interface ConfirmModalProps extends ConfirmOptions {
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm, onCancel }: ConfirmModalProps) {
  const titleId = useId()
  const messageId = useId()
  const initialFocusRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    // Destructive dialogs open on Cancel, so a stray Enter can't confirm them.
    initialFocusRef.current?.focus()

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      previouslyFocused?.focus()
    }
  }, [onCancel])

  return createPortal(
    <div
      className="no-print"
      onClick={(event) => { if (event.target === event.currentTarget) onCancel() }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        style={{ background: 'var(--color-surface)', borderRadius: 12, padding: '24px 28px', maxWidth: 420, width: '100%', boxShadow: '0 12px 40px rgba(15,23,42,0.25)' }}
      >
        <h3 id={titleId} style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 8, color: 'var(--color-neutral-900)' }}>{title}</h3>
        <p id={messageId} style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', marginBottom: 24, lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button
            type="button"
            ref={danger ? initialFocusRef : null}
            onClick={onCancel}
            style={{ background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)', border: '1px solid var(--color-neutral-300)', padding: '10px 18px', borderRadius: 8, cursor: 'pointer', fontSize: '0.875rem', fontWeight: 500 }}
          >
            Cancelar
          </button>
          <button
            type="button"
            ref={danger ? null : initialFocusRef}
            onClick={onConfirm}
            style={{
              background: danger ? 'var(--color-danger)' : 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: '10px 18px',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
