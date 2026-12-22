import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FirstWorkGuide } from './FirstWorkGuide'
import { GUIDE_VERSION, saveGuideState, type GuideState } from './firstWorkGuideState'

function memoryLocalStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  }
}

function render(userId: string, workId: string) {
  return renderToStaticMarkup(
    <FirstWorkGuide userId={userId} workId={workId} onOpenBudgets={() => {}} onOpenStage={() => {}} onOpenCashBook={() => {}} />,
  )
}

describe('FirstWorkGuide (markup only — no form field, client or work data in the DOM)', () => {
  it('shows the intro title, text and the two entry actions when never started', () => {
    vi.stubGlobal('localStorage', memoryLocalStorage())
    const html = render('u1', 'w1')
    expect(html).toContain('Quer configurar esta obra?')
    expect(html).toContain('Se quiser, siga estes passos no seu ritmo. Você também pode explorar a obra e voltar depois.')
    expect(html).toContain('Começar')
    expect(html).toContain('Concluir depois')
    expect(html).not.toContain('Abrir orçamentos')
  })

  it('shows the three steps, the progress summary and per-step actions once started', () => {
    vi.stubGlobal('localStorage', memoryLocalStorage())
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'novo', stage: 'novo', cashbook: 'novo' } }
    saveGuideState('u1', 'w1', state)
    const html = render('u1', 'w1')
    expect(html).toContain('0 de 3 passos concluídos')
    expect(html).toContain('Abrir orçamentos')
    expect(html).toContain('Adicionar etapa')
    expect(html).toContain('Abrir livro caixa')
    expect(html).toContain('Marcar como concluído')
  })

  it('only shows the "Retomar configuração" link when dismissed with steps still pending', () => {
    vi.stubGlobal('localStorage', memoryLocalStorage())
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: true, steps: { budget: 'concluido', stage: 'novo', cashbook: 'novo' } }
    saveGuideState('u1', 'w1', state)
    const html = render('u1', 'w1')
    expect(html).toContain('Retomar configuração')
    expect(html).not.toContain('Quer configurar esta obra?')
  })

  it('shows "Roteiro concluído." and "Ver novamente" once all three steps are concluido', () => {
    vi.stubGlobal('localStorage', memoryLocalStorage())
    const state: GuideState = { version: GUIDE_VERSION, started: true, dismissed: false, steps: { budget: 'concluido', stage: 'concluido', cashbook: 'concluido' } }
    saveGuideState('u1', 'w1', state)
    const html = render('u1', 'w1')
    expect(html).toContain('Roteiro concluído.')
    expect(html).toContain('Ver novamente')
    expect(html).not.toContain('Concluir depois')
  })

  it('never renders work id, client name or any form field in the markup', () => {
    vi.stubGlobal('localStorage', memoryLocalStorage())
    const html = render('user-secret-id', 'work-secret-id')
    expect(html).not.toContain('user-secret-id')
    expect(html).not.toContain('work-secret-id')
    expect(html).not.toMatch(/<input|<textarea|<form/)
  })
})
