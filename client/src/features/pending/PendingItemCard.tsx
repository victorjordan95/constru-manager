import { formatCurrency, plural } from '@/lib/format'
import { pendingActionLabel, pendingAmountLabel, pendingLabels, pendingTargetUrl } from './pending.utils'
import { SourceLink } from './SourceLink'
import type { PendingItem, PendingRole } from './types'
export function PendingItemCard({ item, role, returnTo }: { item: PendingItem; role: PendingRole; returnTo: string }) {
  const url = pendingTargetUrl(item.target)
  return <article className="pending-item" data-pending-id={item.id}>
    <div className="pending-item__body"><span className={`pending-priority pending-priority--${item.priority.toLowerCase()}`}>{item.priority === 'URGENT' ? 'Urgente' : 'Atenção'}</span><span className="pending-kind">{pendingLabels[item.type]}</span>
      <h3>{item.title}</h3><p>{item.work ? `${item.work.code} · ${item.work.name}` : item.client?.name ?? 'Sem obra vinculada'}</p><p>{item.description}</p>
      {item.dueDate && item.type !== 'QUOTE_FOLLOWUP' && <p>Prazo: {new Date(item.dueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })} · {plural(item.daysOverdue ?? 0, 'dia', 'dias')} de atraso</p>}
      {item.amountCents !== null && <p className="pending-amount">{pendingAmountLabel(item.type)}: <strong>{formatCurrency(item.amountCents)}</strong></p>}
    </div><SourceLink className="pending-button" href={`${url}${url.includes('?') ? '&' : '?'}returnTo=${encodeURIComponent(returnTo)}`}>{pendingActionLabel(item.type, role)}</SourceLink>
  </article>
}
