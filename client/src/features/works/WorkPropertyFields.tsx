import type { UpdateWorkPayload } from './types'
import { useClients } from '@/features/clients/hooks'

import { propertyTypes } from './works.utils'

export function WorkClientField({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const clients = useClients()
  return <label>Cliente (opcional)<select aria-label="Cliente da obra" value={value ?? ''} disabled={clients.isLoading || clients.isError} onChange={event => onChange(event.target.value || null)}><option value="">Sem cliente vinculado</option>{clients.data?.filter(client => client.isActive || client.id === value).map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select>{clients.isError && <span>Não foi possível carregar clientes.</span>}</label>
}

export function WorkPropertyFields({ value, onChange }: { value: Pick<UpdateWorkPayload, 'propertyType' | 'areaM2' | 'description'>; onChange: (patch: Partial<UpdateWorkPayload>) => void }) {
  return <>
    <div className="works-detail-form__grid">
      <label>Tipo de imóvel<select aria-label="Tipo de imóvel" value={value.propertyType ?? ''} onChange={event => onChange({ propertyType: event.target.value || null })}><option value="">Não informado</option>{propertyTypes.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Metragem (m²)<input aria-label="Metragem (m²)" type="number" inputMode="decimal" min="0.01" max="100000000" step="0.01" value={value.areaM2 ?? ''} onChange={event => onChange({ areaM2: event.target.value === '' ? null : Number(event.target.value) })} placeholder="Ex.: 120" /></label>
    </div>
    <label>Características da obra<textarea aria-label="Características da obra" rows={4} maxLength={4000} value={value.description ?? ''} onChange={event => onChange({ description: event.target.value || null })} placeholder="Ex.: reforma de loja, dois pavimentos, troca do piso e adequação elétrica…" /></label>
  </>
}
