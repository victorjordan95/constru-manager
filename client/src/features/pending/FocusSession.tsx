import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getPendingItemState } from './api'
import { useFocusSessionStore } from './focusSessionStore'
import { PendingItemCard } from './PendingItemCard'
import type { PendingItemState, PendingRole } from './types'
import { plural } from '@/lib/format'
import { PageLoading } from '@/components/PageLoading'
type Verification = { status: 'loading' } | { status: 'verified'; id: string; result: PendingItemState } | { status: 'error'; id: string; unavailable: boolean }
export function FocusSession({ role, returnTo, onNewSession }: { role: PendingRole; returnTo: string; onNewSession: () => void }) {
  const { queue, currentId, skippedIds, skip, resolve, restart } = useFocusSessionStore()
  const mission = queue.find(m => m.item.id === currentId)
  const qc = useQueryClient()
  const [attempt, setAttempt] = useState(0)
  const [verification, setVerification] = useState<Verification>({ status: 'loading' })
  // Fresh verification is independent of the list/cache. Offline cached success
  // cannot complete a mission, and a resolution notice never advances it.
  useEffect(() => {
    if (!mission) return
    let active = true
    let controller: AbortController | undefined
    async function check() {
      controller?.abort(); controller = new AbortController()
      const signal = controller.signal
      setVerification({ status: 'loading' })
      try {
        const result = await getPendingItemState(mission!.item.type, mission!.item.id.slice(mission!.item.type.length + 1), signal)
        if (active && !signal.aborted) {
          setVerification({ status: 'verified', id: mission!.item.id, result })
          if (result.state === 'RESOLVED') void qc.invalidateQueries({ queryKey: ['pending'] })
        }
      } catch (error) {
        if (active && !signal.aborted) setVerification({ status: 'error', id: mission!.item.id, unavailable: (error as { response?: { status?: number } })?.response?.status === 404 })
      }
    }
    const visible = () => { if (document.visibilityState === 'visible') void check() }
    const focused = () => { void check() }
    void check()
    window.addEventListener('focus', focused); document.addEventListener('visibilitychange', visible)
    return () => { active = false; controller?.abort(); window.removeEventListener('focus', focused); document.removeEventListener('visibilitychange', visible) }
  }, [mission, attempt, qc])
  return <section className="pending-focus" aria-label="Modo foco"><h2>Uma ação por vez</h2><p>As ações puladas continuam no Radar. {plural(skippedIds.length, 'pulada', 'puladas')} nesta sessão.</p>
    {!mission ? <><p>{queue.length ? 'Você percorreu as ações desta sessão.' : 'Nenhuma ação sugerida nesta sessão.'}</p>{queue.length > 0 && <button className="pending-button" onClick={restart}>Revisitar ações puladas</button>}<button className="pending-button" onClick={onNewSession}>Iniciar nova sessão</button></> : <>
      <h3>{mission.headline}</h3><p>{mission.whyNow}</p><ol>{mission.steps.map(step => <li key={step}>{step}</li>)}</ol>
      {verification.status !== 'loading' && verification.id !== currentId ? <PageLoading /> : verification.status === 'error' ? <p role="alert">{verification.unavailable ? 'Registro indisponível. Isso não confirma resolução.' : 'Não foi possível verificar a origem.'} {!verification.unavailable && <button className="pending-button" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>}</p> : verification.status === 'loading' ? <PageLoading /> : verification.result.state === 'OPEN' ? <PendingItemCard item={verification.result.item} role={role} returnTo={returnTo} /> : <><p role="status" aria-live="polite">{mission.item.type.startsWith('WHATSAPP_') ? 'Sinal retirado do Radar. Isso não comprova pagamento ou conclusão do assunto.' : 'Pendência resolvida. A origem foi conferida.'}</p><button className="pending-button pending-button--primary" onClick={() => resolve(mission.item.id)}>Próxima ação</button></>}
      <button className="pending-button" onClick={skip}>Pular por enquanto</button>
    </>}
  </section>
}
