import { useEffect, useId, useRef } from 'react'
import './ui.css'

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
        <h3 id={titleId} className="confirm-dialog__title">{title}</h3>
        <p id={messageId} className="confirm-dialog__message">{message}</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="p-btn p-btn--secondary" ref={danger ? initialFocusRef : null} onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className={`p-btn ${danger ? 'p-btn--danger' : 'p-btn--primary'}`} ref={danger ? null : initialFocusRef} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
