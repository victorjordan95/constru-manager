import { useEffect, useId, useRef, useState } from 'react'
import { formatCurrency } from '@/lib/format'
import { brDate, pixQrDataUrl, pixWhatsAppUrl } from '@/lib/pix'

export type PixDialogData = { payload: string; label: string; amount: number; dueDate: string | null; companyName: string }

/** Native <dialog> like ConfirmModal: focus trap, Escape and top layer for free. */
function PixDialogBody({ pix, onClose, showWhatsApp }: { pix: PixDialogData; onClose: () => void; showWhatsApp: boolean }) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [qr, setQr] = useState('')
  const [qrFailed, setQrFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog?.open) dialog?.showModal()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    let active = true
    pixQrDataUrl(pix.payload).then((url) => { if (active) setQr(url) }, () => { if (active) setQrFailed(true) })
    return () => { active = false }
  }, [pix.payload])

  async function copy() {
    try {
      await navigator.clipboard.writeText(pix.payload)
      setCopied(true)
      setCopyFailed(false)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog pix-dialog no-print"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="confirm-dialog__body">
        <h2 id={titleId} className="pix-dialog__title">Pix · {pix.label}</h2>
        <p className="pix-dialog__amount">
          {formatCurrency(pix.amount)}{pix.dueDate ? ` · vence ${brDate(pix.dueDate)}` : ''}
        </p>
        <div className="pix-dialog__qr">
          {qr ? <img src={qr} alt="QR Code Pix" width={240} height={240} /> : <p>{qrFailed ? 'Não foi possível gerar o QR Code. Use o código abaixo.' : 'Gerando QR Code…'}</p>}
        </div>
        <label className="pix-dialog__code">
          <span>Pix copia e cola</span>
          <textarea readOnly rows={4} value={pix.payload} onFocus={(event) => event.currentTarget.select()} />
        </label>
        <div className="pix-dialog__actions">
          <button type="button" className="pix-dialog__btn pix-dialog__btn--primary" onClick={() => void copy()}>
            {copied ? 'Código copiado' : 'Copiar código'}
          </button>
          {showWhatsApp && (
            <a className="pix-dialog__btn" href={pixWhatsAppUrl(pix)} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
          )}
          <button type="button" className="pix-dialog__btn" onClick={onClose}>Fechar</button>
        </div>
        <p role="status" className={copyFailed ? 'pix-dialog__error' : 'sr-only'}>
          {copyFailed ? 'Não foi possível copiar. Selecione o código e copie manualmente.' : copied ? 'Código Pix copiado' : ''}
        </p>
      </div>
    </dialog>
  )
}

export function PixDialog({ pix, onClose, showWhatsApp = true }: { pix: PixDialogData | null; onClose: () => void; showWhatsApp?: boolean }) {
  if (!pix) return null
  return <PixDialogBody pix={pix} onClose={onClose} showWhatsApp={showWhatsApp} />
}
