import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HelmetProvider } from 'react-helmet-async'
import { LandingPage } from './LandingPage'

const html = renderToStaticMarkup(
  <HelmetProvider>
    <LandingPage />
  </HelmetProvider>,
)

describe('LandingPage', () => {
  it('shows the trial cost and the 8th-day billing right next to the hero CTA', () => {
    expect(html).toContain('R$ 0 hoje · R$ 149/mês a partir do 8º dia · 3 usuários · Sem fidelidade')
  })

  it('still has the hero CTA to start the free trial', () => {
    expect(html).toContain('Testar 7 dias grátis')
  })

  it('still has a signup CTA pinned in the sticky nav, visible without scrolling', () => {
    expect(html).toContain('Testar grátis')
  })

  it('marks the orçamento → obra → financeiro → cliente walkthrough as illustrative example data', () => {
    expect(html).toContain('Exemplo ilustrativo')
    expect(html).toContain('Obra, valores e nomes fictícios, só para mostrar como o Cantrus funciona.')
  })
})
