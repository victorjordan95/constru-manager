import type { PendingMission } from './types'
export function nextFocusItem(queue: PendingMission[], excluded: string[]) { return queue.find(mission => !excluded.includes(mission.item.id))?.item.id ?? null }
