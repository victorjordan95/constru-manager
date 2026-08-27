import { useEffect, useId, useRef } from 'react'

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

/**
 * Built on the native <dialog>: showModal() gives us the focus trap, the inert
 * background, Escape-to-close and the top layer (no z-index bidding) for free.
 * We only add backdrop-click and the initial focus target.
 */
export function ConfirmModal({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm, onCancel }: ConfirmModalProps) {
  const titleId = useId()
  const messageId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const initialFocusRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog?.open) dialog?.showModal()
    // Destructive dialogs open on Cancel, so a stray Enter can't confirm them.
    initialFocusRef.current?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog no-print"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      // Escape fires `cancel`, which would close the dialog behind React's back.
      onCancel={(event) => { event.preventDefault(); onCancel() }}
      onClick={(event) => { if (event.target === event.currentTarget) onCancel() }}
    >
      <div className="confirm-dialog__body">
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
    </dialog>
  )
}
