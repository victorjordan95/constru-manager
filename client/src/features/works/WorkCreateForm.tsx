import { useState, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useClients } from '@/features/clients/hooks'
import { useCreateWork, useWorkUsers } from './hooks'
import { WorkPropertyFields } from './WorkPropertyFields'
import { commercialMessage } from './commercial-error'
import type { UpdateWorkPayload } from './types'

export function WorkCreateForm({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const create = useCreateWork()
  const clients = useClients()
  const users = useWorkUsers()
  const [value, setValue] = useState<UpdateWorkPayload>({ name: '', address: null, clientId: null, responsibleUserId: null, plannedStartAt: null, plannedEndAt: null, status: 'PLANNING', propertyType: null, areaM2: null, description: null })
  const patch = (next: Partial<UpdateWorkPayload>) => setValue(current => ({ ...current, ...next }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      const work = await create.mutateAsync(value)
      void navigate({ to: '/works/$id', params: { id: work.id } })
    } catch { /* error shown in the form */ }
  }
  return <section className="works-panel works-create" aria-labelledby="new-work-title">
    <div className="works-panel__header"><div><h2 id="new-work-title">Nova obra</h2><p className="works-list__muted">Comece pelo nome. Você pode completar as informações durante a execução.</p></div></div>
    <form className="works-detail-form" onSubmit={event => void submit(event)}>
      <label>Nome da obra<input autoFocus aria-label="Nome da obra" required maxLength={120} value={value.name} onChange={event => patch({ name: event.target.value })} placeholder="Ex.: Reforma da loja Centro" /></label>
      <div className="works-detail-form__grid">
        <label>Cliente (opcional)<select aria-label="Cliente da obra" value={value.clientId ?? ''} onChange={event => patch({ clientId: event.target.value || null })}><option value="">Sem cliente vinculado</option>{clients.data?.filter(client => client.isActive).map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
        <label>Responsável<select value={value.responsibleUserId ?? ''} onChange={event => patch({ responsibleUserId: event.target.value || null })}><option value="">Não definido</option>{users.data?.map(user => <option key={user.id} value={user.id}>{user.email}</option>)}</select></label>
      </div>
      {(clients.isError || users.isError) && <p role="status">Não foi possível carregar clientes ou responsáveis. Você pode cadastrar a obra e completar esses vínculos depois.</p>}
      <label>Endereço<input aria-label="Endereço da obra" maxLength={240} value={value.address ?? ''} onChange={event => patch({ address: event.target.value || null })} /></label>
      <WorkPropertyFields value={value} onChange={patch} />
      <div className="works-detail-form__grid">
        <label>Data de início<input type="date" value={value.plannedStartAt?.slice(0, 10) ?? ''} onChange={event => patch({ plannedStartAt: event.target.value || null })} /></label>
        <label>Prazo final<input type="date" min={value.plannedStartAt?.slice(0, 10)} value={value.plannedEndAt?.slice(0, 10) ?? ''} onChange={event => patch({ plannedEndAt: event.target.value || null })} /></label>
      </div>
      {create.isError && <p role="alert" className="commercial-error">{commercialMessage(create.error)}</p>}
      <div className="works-create__actions"><button className="works-action-button works-action-button--primary" disabled={create.isPending}>{create.isPending ? 'Criando…' : 'Criar obra'}</button><button className="works-action-button" type="button" disabled={create.isPending} onClick={onClose}>Cancelar</button><span className="works-list__muted">O código da obra será gerado ao salvar.</span></div>
    </form>
  </section>
}
