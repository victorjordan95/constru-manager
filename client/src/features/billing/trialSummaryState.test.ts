import { describe, expect, it, vi } from 'vitest'
import {
  configuredSoFar,
  dismissTrialSummary,
  formatFirstCharge,
  formatMonthlyPrice,
  isTrialSummaryDismissed,
  nextStepLabel,
} from './trialSummaryState'

function memorySessionStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  }
}

describe('formatação de cobrança (mesma fonte do e-mail D5)', () => {
  it('formata a data no fuso de Brasília, dd/mm/aaaa', () => {
    expect(formatFirstCharge('2026-12-29T15:00:00.000Z')).toBe('29/12/2026')
  })

  it('formata o preço a partir de amountCents/currency', () => {
    expect(formatMonthlyPrice({ amountCents: 14900, currency: 'BRL' })).toBe('R$\u00A0149,00')
  })
})

describe('o que já foi configurado', () => {
  it('lista as quatro contagens, no singular ou plural conforme o número', () => {
    const list = configuredSoFar({ works: 1, quotes: 0, cashEntries: 3, users: 2 })
    expect(list).toEqual([
      '1 obra cadastrada',
      '0 orçamentos ativos',
      '3 lançamentos no caixa',
      '2 pessoas na equipe',
    ])
  })
})

describe('próximo passo (só com dados que o backend já manda)', () => {
  it('sugere a primeira obra quando não há nenhuma', () => {
    expect(nextStepLabel({ works: 0, quotes: 0, cashEntries: 0, users: 1 })).toBe('Cadastre sua primeira obra.')
  })

  it('sugere um orçamento depois da primeira obra', () => {
    expect(nextStepLabel({ works: 1, quotes: 0, cashEntries: 0, users: 1 })).toBe('Crie um orçamento.')
  })

  it('sugere o livro caixa depois do orçamento', () => {
    expect(nextStepLabel({ works: 1, quotes: 1, cashEntries: 0, users: 1 })).toBe('Registre uma movimentação no livro caixa.')
  })

  it('sugere convidar a equipe quando só há uma pessoa', () => {
    expect(nextStepLabel({ works: 1, quotes: 1, cashEntries: 1, users: 1 })).toBe('Convide o resto da equipe.')
  })

  it('cai no texto genérico quando os quatro passos já têm dado', () => {
    expect(nextStepLabel({ works: 2, quotes: 1, cashEntries: 3, users: 2 })).toBe('Continue usando o Cantrus normalmente.')
  })
})

describe('dispensar o cartão: só dura a sessão, nunca esconde a cobrança para sempre', () => {
  it('fica marcado como dispensado só depois do clique', () => {
    vi.stubGlobal('sessionStorage', memorySessionStorage())
    expect(isTrialSummaryDismissed('org-1')).toBe(false)
    dismissTrialSummary('org-1')
    expect(isTrialSummaryDismissed('org-1')).toBe(true)
  })

  it('não mistura organizações diferentes', () => {
    vi.stubGlobal('sessionStorage', memorySessionStorage())
    dismissTrialSummary('org-1')
    expect(isTrialSummaryDismissed('org-2')).toBe(false)
  })

  it('não trava quando o storage lança (modo restrito)', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('restrito') },
      setItem: () => { throw new Error('restrito') },
    })
    expect(() => dismissTrialSummary('org-1')).not.toThrow()
    expect(isTrialSummaryDismissed('org-1')).toBe(false)
  })
})
