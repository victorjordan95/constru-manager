import { useState } from 'react'
import type { CreateStagePayload, UpdateStagePayload, WorkStage, WorkUser } from './types'

export function WorkStageEditor({
  stage,
  users,
  onSave,
  onCancel,
  isPending = false,
}: {
  stage?: WorkStage
  users: WorkUser[]
  onSave: (payload: CreateStagePayload | UpdateStagePayload) => Promise<void>
  onCancel?: () => void
  isPending?: boolean
}) {
  const [name, setName] = useState(stage?.name ?? '')
  const [responsibleUserId, setResponsibleUserId] = useState(stage?.responsibleUser?.id ?? '')
  const [dueDate, setDueDate] = useState(stage?.dueDate ? formatWorkDateInput(stage.dueDate) : '')
  const [status, setStatus] = useState(stage?.status ?? 'PENDING')

  return (
    <form
      className="works-inline-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave({
          name: name.trim(),
          responsibleUserId: responsibleUserId || null,
          dueDate: dueDate ? `${dueDate}T00:00:00.000Z` : null,
          ...(stage ? { status } : {}),
        } as CreateStagePayload | UpdateStagePayload)
      }}
    >
      <div className="works-inline-form__grid">
        <label>
          Nome da etapa
          <input aria-label="Nome da etapa" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} />
        </label>
        <label>
          Responsável
          <select aria-label="Responsável da etapa" value={responsibleUserId} onChange={(event) => setResponsibleUserId(event.target.value)}>
            <option value="">Sem responsável</option>
            {users.map((user) => <option key={user.id} value={user.id}>{user.email}</option>)}
          </select>
        </label>
        <label>
          Prazo
          <input aria-label="Prazo da etapa" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        {stage && (
          <label>
            Situação
            <select aria-label="Situação da etapa" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
              <option value="PENDING">Pendente</option>
              <option value="IN_PROGRESS">Em andamento</option>
              <option value="COMPLETED">Concluída</option>
              <option value="CANCELLED">Cancelada</option>
            </select>
          </label>
        )}
      </div>
      <div className="works-stage__actions">
        <button className="works-action-button works-action-button--primary" type="submit" disabled={isPending || !name.trim()}>{isPending ? 'Salvando…' : stage ? 'Salvar etapa' : 'Adicionar etapa'}</button>
        {onCancel && <button className="works-action-button" type="button" onClick={onCancel} disabled={isPending}>Cancelar</button>}
      </div>
    </form>
  )
}

function formatWorkDateInput(value: string): string {
  return value.slice(0, 10)
}
