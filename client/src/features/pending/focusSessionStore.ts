import { create } from 'zustand'
import type { PendingMission } from './types'
import { nextFocusItem } from './focus-session'
type State = {
  context: string | null; queue: PendingMission[]; currentId: string | null; skippedIds: string[]
  start: (context: string, queue: PendingMission[]) => void; skip: () => void
  newSession: (context: string, queue: PendingMission[]) => void
  resolve: (id: string) => void; restart: () => void; reset: () => void
}
const empty = { context: null, queue: [], currentId: null, skippedIds: [] }
export const useFocusSessionStore = create<State>((set, get) => ({
  ...empty,
  start: (context, queue) => { if (get().context !== context) set({ context, queue, currentId: nextFocusItem(queue, []), skippedIds: [] }) },
  newSession: (context, queue) => set({ context, queue, currentId: nextFocusItem(queue, []), skippedIds: [] }),
  skip: () => set(state => { const skippedIds = state.currentId ? [...state.skippedIds, state.currentId] : state.skippedIds; return { skippedIds, currentId: nextFocusItem(state.queue, skippedIds) } }),
  resolve: id => set(state => { const queue = state.queue.filter(m => m.item.id !== id); return { queue, currentId: state.currentId === id ? nextFocusItem(queue, state.skippedIds) : state.currentId } }),
  restart: () => set(state => ({ skippedIds: [], currentId: nextFocusItem(state.queue, []) })),
  reset: () => set(empty),
}))
