import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ActivationData } from './types'

const state: { data?: ActivationData; isError: boolean } = { isError: false }
vi.mock('./hooks', () => ({ useActivation: () => state }))

import { ActivationByWeek } from './ActivationByWeek'

const DATA: ActivationData = {
  weeks: 2,
  timezone: 'America/Sao_Paulo',
  cohorts: [
    { week: '2020-03-02', signups: 4, firstWork: 3, sentQuote: 1, secondUser: 1, paying: 1, trialComplete: true, medianHoursToFirstWork: 2.5, medianHoursToFirstSentQuote: null },
    { week: '2020-03-09', signups: 2, firstWork: 0, sentQuote: 0, secondUser: 0, paying: 0, trialComplete: false, medianHoursToFirstWork: null, medianHoursToFirstSentQuote: null },
  ],
  excluded: { testAccounts: 1 },
  notMeasured: { quoteSentWithoutLink: 'Orçamento só em PDF não conta.' },
  limitations: [],
}

describe('ActivationByWeek', () => {
  beforeEach(() => { state.data = DATA; state.isError = false })

  it('shows each week with conversion percentages and medians', () => {
    const html = renderToStaticMarkup(<ActivationByWeek />)
    expect(html).toContain('02/03')
    expect(html).toContain('3 (75%)')
    expect(html).toContain('2.5 h')
    expect(html.indexOf('09/03')).toBeLessThan(html.indexOf('02/03')) // newest first
  })

  it('flags weeks whose trial is still open and says what is not measured', () => {
    const html = renderToStaticMarkup(<ActivationByWeek />)
    expect(html).toContain('title="Teste de 7 dias ainda aberto"')
    expect(html).toContain('Não medido: Orçamento só em PDF não conta.')
    expect(html).toContain('1 conta(s) de teste fora da contagem')
  })

  it('shows an alert when loading fails', () => {
    state.data = undefined
    state.isError = true
    expect(renderToStaticMarkup(<ActivationByWeek />)).toContain('Não foi possível carregar a ativação.')
  })
})
