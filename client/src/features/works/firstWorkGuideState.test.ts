import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GUIDE_VERSION,
  completedStepCount,
  defaultGuideState,
  guideProgressLabel,
  guideStorageKey,
  isFirstEligibleWork,
  isGuideComplete,
  loadGuideState,
  saveGuideState,
  trackGuideEvent,
  type GuideState,
} from './firstWorkGuideState'

function memoryLocalStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryLocalStorage())
})

describe('guideStorageKey', () => {
  it('namespaces by user and work, never by work data', () => {
    expect(guideStorageKey('u1', 'w1')).toBe('cantrus:first-work-guide:u1:w1')
  })
})

describe('loadGuideState / saveGuideState', () => {
  it('starts with every step novo and nothing dismissed', () => {
    expect(loadGuideState('u1', 'w1')).toEqual(defaultGuideState())
  })

  it('persists and reloads the same state', () => {
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'concluido', stage: 'em_andamento', cashbook: 'novo' } }
    saveGuideState('u1', 'w1', state)
    expect(loadGuideState('u1', 'w1')).toEqual(state)
  })

  it('keeps state scoped per user and per work (no bleed between obras or contas)', () => {
    saveGuideState('u1', 'w1', { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'concluido', stage: 'novo', cashbook: 'novo' } })
    expect(loadGuideState('u1', 'w2')).toEqual(defaultGuideState())
    expect(loadGuideState('u2', 'w1')).toEqual(defaultGuideState())
  })

  it('resets to default (never throws) when a future guide version is seen', () => {
    localStorage.setItem(guideStorageKey('u1', 'w1'), JSON.stringify({ version: GUIDE_VERSION + 1, started: true, dismissed: true, steps: { budget: 'concluido', stage: 'concluido', cashbook: 'concluido' } }))
    expect(loadGuideState('u1', 'w1')).toEqual(defaultGuideState())
  })

  it('falls back to in-memory default without throwing when storage is corrupted', () => {
    localStorage.setItem(guideStorageKey('u1', 'w1'), 'not json')
    expect(loadGuideState('u1', 'w1')).toEqual(defaultGuideState())
  })

  it('falls back silently when localStorage.getItem/setItem throw (private mode, quota)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    })
    expect(loadGuideState('u1', 'w1')).toEqual(defaultGuideState())
    expect(() => saveGuideState('u1', 'w1', defaultGuideState())).not.toThrow()
  })
})

describe('completedStepCount / isGuideComplete / guideProgressLabel', () => {
  it('counts only concluido steps', () => {
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'concluido', stage: 'em_andamento', cashbook: 'novo' } }
    expect(completedStepCount(state)).toBe(1)
    expect(isGuideComplete(state)).toBe(false)
    expect(guideProgressLabel(state)).toBe('1 de 3 passos concluídos')
  })

  it('is complete only when all three steps are concluido', () => {
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'concluido', stage: 'concluido', cashbook: 'concluido' } }
    expect(isGuideComplete(state)).toBe(true)
    expect(guideProgressLabel(state)).toBe('3 de 3 passos concluídos')
  })
})

describe('isFirstEligibleWork', () => {
  it('is true for the work with the lowest OBR number in the list', () => {
    const works = [
      { id: 'a', code: 'OBR-000003' },
      { id: 'b', code: 'OBR-000001' },
      { id: 'c', code: 'OBR-000002' },
    ]
    expect(isFirstEligibleWork(works, 'b')).toBe(true)
    expect(isFirstEligibleWork(works, 'a')).toBe(false)
  })

  it('is true when it is the only work in the list', () => {
    expect(isFirstEligibleWork([{ id: 'only', code: 'OBR-000007' }], 'only')).toBe(true)
  })

  it('is false for an empty or malformed list', () => {
    expect(isFirstEligibleWork([], 'a')).toBe(false)
    expect(isFirstEligibleWork([{ id: 'a', code: 'not-a-code' }], 'a')).toBe(false)
  })
})

describe('trackGuideEvent', () => {
  it('is a no-op that never throws when window.gtag does not exist', () => {
    vi.stubGlobal('window', {})
    expect(() => trackGuideEvent('first_work_guide_view')).not.toThrow()
  })

  it('calls gtag with only the guide version and the allowed step properties — no work/client data', () => {
    const gtag = vi.fn()
    vi.stubGlobal('window', { gtag })
    trackGuideEvent('first_work_guide_step_done', { step: 'budget', stepPosition: 1 })
    expect(gtag).toHaveBeenCalledWith('event', 'first_work_guide_step_done', { guide_version: GUIDE_VERSION, step: 'budget', stepPosition: 1 })
  })
})
