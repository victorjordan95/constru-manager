import { useToastStore } from '@/stores/toastStore'
import './ui.css'

const ICON = {
  success: 'm5 12.5 4.5 4.5L19 7.5',
  error: 'M12 7v6m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  info: 'M12 11v6m0-10h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
}

/** The live region is always mounted so screen readers announce the first toast too. */
export function Toaster() {
  const { toasts, remove } = useToastStore()

  return (
    <div className="toaster no-print" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.type}`}>
          <svg className="toast__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICON[t.type]} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="toast__msg">{t.message}</span>
          <button type="button" className="toast__close" onClick={() => remove(t.id)} aria-label="Fechar aviso">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
      ))}
    </div>
  )
}
