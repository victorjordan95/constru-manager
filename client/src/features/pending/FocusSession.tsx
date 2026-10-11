import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { getPendingItemState } from './api'
import { useFocusSessionStore } from './focusSessionStore'
import { PendingItemCard } from './PendingItemCard'
import type { PendingRole } from './types'
export function FocusSession({ role, returnTo }: { role: PendingRole; returnTo: string }) {
  const { queue, currentId, skippedIds, skip, resolve, restart } = useFocusSessionStore()
  const mission = queue.find(m => m.item.id === currentId)
  const user = useAuthStore(state => state.user)
  const qc = useQueryClient()
  const [notice, setNotice] = useState('')
  const state = useQuery({ queryKey: ['pending', user?.organizationId, role, 'item', currentId], queryFn: () => getPendingItemState(mission!.item.type, mission!.item.id.slice(mission!.item.type.length + 1)), enabled: Boolean(mission), retry: false, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: 'always' })
  /* eslint-disable react-hooks/set-state-in-effect -- announce an exact server-confirmed resolution */
  useEffect(() => {
    if (!state.isFetching && state.isSuccess && state.data?.state === 'RESOLVED' && currentId) { setNotice('Pendência resolvida. A origem foi conferida.'); resolve(currentId); void qc.invalidateQueries({ queryKey: ['pending'] }) }
  }, [state.data, state.isFetching, state.isSuccess, currentId, resolve, qc])
  /* eslint-enable react-hooks/set-state-in-effect */
  const unavailable = (state.error as { response?: { status?: number } })?.response?.status === 404
  return <section className="pending-focus" aria-label="Modo foco"><h2>Uma ação por vez</h2><p>As ações puladas continuam no Radar. {skippedIds.length} pulada(s) nesta sessão.</p><p role="status" aria-live="polite">{notice}</p>
    {!mission ? <><p>{queue.length ? 'Você percorreu as ações desta sessão.' : 'Nenhuma ação sugerida para este recorte e seu papel.'}</p><button className="pending-button" onClick={restart}>Revisitar ações puladas</button></> : <>
      <h3>{mission.headline}</h3><p>{mission.whyNow}</p><ol>{mission.steps.map(step => <li key={step}>{step}</li>)}</ol>
      {state.isError ? <p role="alert">{unavailable ? 'Registro indisponível. Isso não confirma resolução.' : 'Não foi possível verificar a origem.'} {!unavailable && <button className="pending-button" onClick={() => void state.refetch()}>Tentar novamente</button>}</p> : state.isFetching ? <p role="status">Conferindo a origem…</p> : state.data?.state === 'OPEN' && <PendingItemCard item={state.data.item} role={role} returnTo={returnTo} />}
      <button className="pending-button" onClick={skip}>Pular por enquanto</button>
    </>}
  </section>
}
