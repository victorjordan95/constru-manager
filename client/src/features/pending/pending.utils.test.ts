import { describe, it, expect } from 'vitest'
import { pendingTargetUrl, pendingActionLabel } from './pending.utils'
import { nextFocusItem } from './focus-session'
import { useFocusSessionStore } from './focusSessionStore'
import type { PendingMission } from './types'
const mission = (id: string): PendingMission => ({ item: { id, type: 'MISSING_RECEIPT', priority: 'ATTENTION', title: id, description: '', work: null, client: null, dueDate: null, referenceDate: null, daysOverdue: null, amountCents: null, target: { kind: 'WORK_RECEIPT', workId: 'w', costId: id } }, headline: id, whyNow: '', steps: [], relatedCount: 0 })
describe('pending navigation and focus session', () => {
  it('abre somente a evidência selecionada para conferência, sem abrir uma inbox', () => {
    expect(pendingTargetUrl({ kind: 'WHATSAPP_SIGNAL', messageId: 'a/b' })).toBe('/pending/whatsapp/a%2Fb')
    expect(pendingActionLabel('WHATSAPP_DOCUMENT', 'FINANCE')).toBe('Conferir documento')
    expect(pendingActionLabel('WHATSAPP_REPLY', 'SALES')).toBe('Conferir solicitação')
  })
  it('encodes source IDs and preserves role actions', () => {
    expect(pendingTargetUrl({ kind: 'WORK_STAGE', workId: 'a/b', stageId: 's&1' })).toBe('/works/a%2Fb?stageId=s%261')
    expect(pendingActionLabel('MISSING_RECEIPT', 'FINANCE')).toBe('Consultar custo')
  })
  it('skips without deleting items, preserves order on refresh, resets context and permits restart', () => {
    const store = useFocusSessionStore
    store.getState().reset(); store.getState().start('org:ADMIN:filters', [mission('a'), mission('b')])
    store.getState().skip()
    expect(store.getState().queue).toHaveLength(2)
    expect(store.getState().currentId).toBe('b')
    store.getState().start('org:ADMIN:filters', [mission('c')])
    expect(store.getState().currentId).toBe('b')
    store.getState().skip(); expect(store.getState().currentId).toBeNull()
    store.getState().restart(); expect(store.getState().currentId).toBe('a')
    store.getState().start('other:FINANCE:filters', [mission('c')]); expect(store.getState().currentId).toBe('c')
    store.getState().reset(); expect(store.getState().queue).toEqual([])
    expect(nextFocusItem([mission('a')], ['a'])).toBeNull()
  })
  it('starts an explicit new session with current suggestions after exhaustion', () => {
    const store = useFocusSessionStore
    store.getState().reset(); store.getState().start('same', [mission('a')])
    store.getState().resolve('a')
    store.getState().start('same', [mission('b')])
    expect(store.getState().currentId).toBeNull()
    store.getState().newSession('same', [mission('b')])
    expect(store.getState().currentId).toBe('b')
  })
})
