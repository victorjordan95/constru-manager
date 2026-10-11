import { useState, useRef, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useWork } from './hooks'
import { linkWorkCostReceipt, uploadWorkFile } from './api'
import { commercialMessage } from './commercial-error'

export function WorkReceiptForm({ workId, costId, onSaved }: { workId: string; costId: string; onSaved: () => void }) {
  const { data: work } = useWork(workId)
  const qc = useQueryClient()
  const [existing, setExisting] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const uploaded = useRef<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      let receiptId = existing
      if (file) {
        if (!uploaded.current) uploaded.current = (await uploadWorkFile(workId, file, 'RECEIPT', '')).id
        receiptId = uploaded.current
      }
      if (!receiptId) { setError('Escolha um comprovante ou envie um arquivo.'); return }
      await linkWorkCostReceipt(workId, costId, receiptId)
      await Promise.all([qc.invalidateQueries({ queryKey: ['works'] }), qc.invalidateQueries({ queryKey: ['work-costs', workId] }), qc.invalidateQueries({ queryKey: ['pending'] })])
      onSaved()
    } catch (caught) { setError(commercialMessage(caught)) } finally { setBusy(false) }
  }
  return <form className="commercial-payment-form" aria-label="Vincular comprovante" onSubmit={event => void save(event)}>
    <label>Comprovante da obra<select value={existing} disabled={busy || Boolean(file)} onChange={event => setExisting(event.target.value)}><option value="">Selecione um arquivo</option>{work?.files.filter(f => f.category === 'RECEIPT').map(f => <option key={f.id} value={f.id}>{f.originalName}</option>)}</select></label>
    <label>Ou enviar novo comprovante<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={event => { setFile(event.target.files?.[0] ?? null); uploaded.current = null }} /></label>
    {error && <p role="alert">{error}</p>}
    <button className="works-action-button works-action-button--primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar comprovante'}</button>
  </form>
}
