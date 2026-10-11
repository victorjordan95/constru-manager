import { PendingItemCard } from './PendingItemCard'
import type { PendingMission, PendingRole } from './types'
import { plural } from '@/lib/format'
export function NextMoves({ missions, role, returnTo, onFocus }: { missions: PendingMission[]; role: PendingRole; returnTo: string; onFocus: () => void }) {
  return <section className="radar-next" aria-label="Próximas ações"><div className="pending-section-heading"><h2>Seu próximo movimento</h2>{missions.length > 0 && <button className="pending-button pending-button--primary" onClick={onFocus}>Entrar no modo foco</button>}</div>
    {!missions.length ? <p>Nenhuma ação sugerida para este recorte e seu papel. Você pode consultar os registros na lista completa.</p> : missions.map(mission => <div className="radar-mission" key={mission.item.id}><h3>{mission.headline}</h3><p>{mission.whyNow}</p><PendingItemCard item={mission.item} role={role} returnTo={returnTo} />{mission.relatedCount > 0 && <p className="pending-related">Mais {plural(mission.relatedCount, 'pendência', 'pendências')} neste contexto.</p>}</div>)}
  </section>
}
