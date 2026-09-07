import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import type { WorkDetail } from './types'
import { WorkIcon } from './WorkIcon'

const today = () => new Date().toISOString().slice(0, 10)

const COST_CATEGORIES = ['Material', 'Mão de obra', 'Serviço', 'Equipamento', 'Transporte', 'Outros']

type Props = {
  mode: 'cost' | 'budget'
  work: WorkDetail
  isPending: boolean
  error?: ReactNode
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onReceiptChange: (file: File | null) => void
  onClose: () => void
}

export function WorkCostDialog({ mode, work, isPending, error, onSubmit, onReceiptChange, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="works-cost-dialog"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <form className="works-cost-dialog__form" onSubmit={onSubmit}>
        <header className="works-cost-dialog__header">
          <div className="works-cost-dialog__title">
            <p className="works-dialog__eyebrow">{mode === 'cost' ? 'Compromisso financeiro' : 'Planejamento'}</p>
            <h2 id={titleId}>{mode === 'cost' ? 'Registrar custo' : 'Orçar custo'}</h2>
          </div>
          <button type="button" className="works-dialog__close" aria-label="Fechar formulário" onClick={onClose}><WorkIcon name="close" /></button>
          <p className="works-cost-dialog__hint">
            {mode === 'cost' ? 'Um gasto real da obra. Entra no custo apurado assim que salvar.' : 'Um valor planejado. Serve de referência contra o que for gasto de fato.'}
          </p>
        </header>

        <div className="works-cost-dialog__fields">
          <label className="works-cost-dialog__field--wide">Descrição<input name="description" required maxLength={160} autoFocus /></label>
          <label>
            Valor total (R$)
            {mode === 'cost' && <small>Opcional se preencher quantidade e valor unitário</small>}
            <input name="amount" placeholder="1.250,50" inputMode="decimal" required={mode === 'budget'} />
          </label>
          <label>Etapa<select name="stageId"><option value="">Sem etapa</option>{work.stages.map(stage => <option value={stage.id} key={stage.id}>{stage.name}</option>)}</select></label>
          {mode === 'cost' && (
            <>
              <label>
                Categoria
                <select name="category" required defaultValue="">
                  <option value="" disabled>Selecione a categoria</option>
                  {COST_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
              <label>Fornecedor ou profissional<input name="supplierName" maxLength={160} placeholder="Nome do fornecedor" /></label>
              <label>Quantidade<input name="quantity" inputMode="decimal" placeholder="10,5" /></label>
              <label>Unidade<input name="unit" maxLength={40} placeholder="m², un., hora…" /></label>
              <label>Valor unitário (R$)<input name="unitAmount" inputMode="decimal" placeholder="14,29" /></label>
              <label>Data do gasto<input type="date" name="incurredAt" defaultValue={today()} /></label>
              <label>Vencimento<input type="date" name="dueDate" /></label>
              <label>Comprovante existente<select name="receiptFileId"><option value="">Sem comprovante existente</option>{work.files.map(file => <option key={file.id} value={file.id}>{file.originalName}</option>)}</select></label>
              <label>Novo comprovante<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={event => onReceiptChange(event.target.files?.[0] ?? null)} /></label>
            </>
          )}
          {error && <p className="commercial-error works-cost-dialog__field--wide" role="alert">{error}</p>}
        </div>

        <footer className="works-cost-dialog__actions">
          <button type="button" className="works-action-button" onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={isPending} className="works-action-button works-action-button--primary">
            {isPending ? 'Salvando…' : 'Salvar registro'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
