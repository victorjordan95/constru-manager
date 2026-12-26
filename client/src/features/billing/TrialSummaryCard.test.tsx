import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { dismissTrialSummary, type TrialSummary } from './trialSummaryState'

const authState: { user: { organizationId: string | null; role: string } | null } = {
  user: { organizationId: 'org-1', role: 'ADMIN' },
}
vi.mock('@/stores/authStore', () => {
  const useAuthStore = ((selector: (s: unknown) => unknown) => selector(authState)) as {
    (selector: (s: unknown) => unknown): unknown
    getState: () => { user: null }
    subscribe: () => () => void
  }
  useAuthStore.getState = () => ({ user: null })
  useAuthStore.subscribe = () => () => {}
  return { useAuthStore }
})

const queryState: { data?: TrialSummary } = {}
vi.mock('./hooks', () => ({ useTrialSummary: () => queryState }))

function memorySessionStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  }
}

import { TrialSummaryCard } from './TrialSummaryCard'

const TRIALING: TrialSummary = {
  subscriptionStatus: 'trialing',
  canViewBilling: true,
  trialEndsAt: '2026-12-29T15:00:00.000Z',
  firstChargeAt: '2026-12-29T15:00:00.000Z',
  daysLeft: 3,
  monthlyPrice: { amountCents: 14900, currency: 'BRL' },
  counts: { works: 1, quotes: 0, cashEntries: 2, users: 1 },
}

/** Real #28 shape for SALES/FINANCE: canViewBilling false, Stripe never called, counts normal. */
const NON_ADMIN_TRIALING: TrialSummary = {
  subscriptionStatus: 'trialing',
  canViewBilling: false,
  trialEndsAt: null,
  firstChargeAt: null,
  daysLeft: null,
  monthlyPrice: null,
  counts: { works: 1, quotes: 0, cashEntries: 2, users: 1 },
}

describe('TrialSummaryCard', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', memorySessionStorage())
    authState.user = { organizationId: 'org-1', role: 'ADMIN' }
    queryState.data = undefined
  })

  it('não renderiza nada fora do período de teste', () => {
    queryState.data = { ...TRIALING, subscriptionStatus: 'active' }
    expect(renderToStaticMarkup(<TrialSummaryCard />)).toBe('')
  })

  it('não renderiza nada sem organização (ex.: SUPER_ADMIN) ou sem dado ainda', () => {
    authState.user = { organizationId: null, role: 'SUPER_ADMIN' }
    queryState.data = TRIALING
    expect(renderToStaticMarkup(<TrialSummaryCard />)).toBe('')
  })

  it('mostra dias restantes, contagens, próximo passo, preço, data e como cancelar', () => {
    queryState.data = TRIALING
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).toContain('3 dias restantes')
    expect(html).toContain('1 obra cadastrada')
    expect(html).toContain('0 orçamentos ativos')
    expect(html).toContain('Crie um orçamento.')
    expect(html).toContain('149,00')
    expect(html).toContain('29/12/2026')
    expect(html).toContain('Gerenciar assinatura')
    expect(html).toContain('Configurações')
  })

  it('ADMIN com cobrança nula por falha da Stripe: sem data/preço/dias, nunca "null"/"NaN"/"0 dias"', () => {
    queryState.data = { ...TRIALING, trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null }
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).toContain('Você está no período de teste')
    expect(html).not.toContain('R$')
    expect(html).not.toContain('a partir de')
    expect(html).not.toContain('null')
    expect(html).not.toContain('NaN')
    expect(html).not.toContain('0 dia')
    expect(html).toContain('1 obra cadastrada')
    expect(html).toContain('Gerenciar assinatura')
  })

  it('nunca esconde a cobrança quando ela existe', () => {
    queryState.data = TRIALING
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).toContain('149,00')
  })

  it('para quem não é ADMIN, mostra texto em vez do botão de gerenciar assinatura', () => {
    authState.user = { organizationId: 'org-1', role: 'SALES' }
    queryState.data = NON_ADMIN_TRIALING
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).not.toContain('>Gerenciar assinatura<')
    expect(html).toContain('peça a um administrador')
  })

  it('não-admin (contrato real do #28, canViewBilling false e tudo nulo): só contagens e próximo passo, sem dias restantes nem "null"/"NaN"', () => {
    authState.user = { organizationId: 'org-1', role: 'SALES' }
    queryState.data = NON_ADMIN_TRIALING
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).toContain('Você está no período de teste')
    expect(html).not.toContain('dias restantes')
    expect(html).not.toContain('dia restante')
    expect(html).not.toContain('null')
    expect(html).not.toContain('NaN')
    expect(html).not.toContain('0 dia')
    expect(html).not.toContain('149,00')
    expect(html).not.toContain('a partir de')
    expect(html).not.toContain('Configurações')
    expect(html).toContain('1 obra cadastrada')
    expect(html).toContain('Crie um orçamento.')
  })

  it('para quem não é ADMIN, esconde preço, data e dias de cobrança mesmo que a API os envie por engano (não depende só da API)', () => {
    authState.user = { organizationId: 'org-1', role: 'SALES' }
    queryState.data = TRIALING
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).not.toContain('149,00')
    expect(html).not.toContain('a partir de')
    expect(html).not.toContain('Configurações')
    expect(html).not.toContain('dias restantes')
    expect(html).toContain('Você está no período de teste')
    expect(html).toContain('1 obra cadastrada')
  })

  it('dispensar remove contagens e próximo passo, mas mantém cobrança e como cancelar', () => {
    queryState.data = TRIALING
    dismissTrialSummary('org-1')
    const html = renderToStaticMarkup(<TrialSummaryCard />)
    expect(html).not.toContain('1 obra cadastrada')
    expect(html).not.toContain('Crie um orçamento.')
    expect(html).toContain('149,00')
    expect(html).toContain('29/12/2026')
    expect(html).toContain('Gerenciar assinatura')
  })

  it('dispensar para quem não tem permissão de assinatura oculta o cartão inteiro (nada financeiro para mostrar)', () => {
    authState.user = { organizationId: 'org-1', role: 'SALES' }
    queryState.data = TRIALING
    dismissTrialSummary('org-1')
    expect(renderToStaticMarkup(<TrialSummaryCard />)).toBe('')
  })
})
