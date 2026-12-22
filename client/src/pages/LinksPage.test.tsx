import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HelmetProvider } from 'react-helmet-async'
import { LinksPage } from './LinksPage'
import { shareChecklist } from './linksShare'

const html = renderToStaticMarkup(
  <HelmetProvider>
    <LinksPage />
  </HelmetProvider>,
)

describe('LinksPage Open Graph / Twitter Card tags', () => {
  it('has an absolute og:image for the preview banner', () => {
    expect(html).toContain('property="og:image" content="https://cantrus.vercel.app/og-image.png"')
  })

  it('adds twitter:card=summary_large_image plus title/description/image for consistency with the home page', () => {
    expect(html).toContain('name="twitter:card" content="summary_large_image"')
    expect(html).toContain('name="twitter:title" content="Sua próxima obra começa aqui · Cantrus"')
    expect(html).toContain('name="twitter:description" content="Checklist gratuito, produto e contato. Orçamento, obra e caixa no mesmo lugar."')
    expect(html).toContain('name="twitter:image" content="https://cantrus.vercel.app/og-image.png"')
  })
})

describe('LinksPage checklist share button has a "Compartilhar" affordance', () => {
  it('renders a share button next to the checklist link', () => {
    expect(html).toContain('Compartilhar')
    expect(html).toContain('bio-links__share')
  })
})

const checklistUrl = 'https://cantrus.vercel.app/materiais/checklist-obra.html'

describe('shareChecklist (pure logic behind the "Compartilhar" button)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('usa navigator.share com o link quando disponível', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })

    const result = await shareChecklist()

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: checklistUrl }))
    expect(result).toBe('shared')
  })

  it('cai para copiar quando navigator.share não existe', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    const result = await shareChecklist()

    expect(writeText).toHaveBeenCalledWith(checklistUrl)
    expect(result).toBe('copied')
  })

  it('cai para copiar quando navigator.share falha por um motivo que não é cancelamento', async () => {
    const share = vi.fn().mockRejectedValue(new Error('share failed'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })

    const result = await shareChecklist()

    expect(writeText).toHaveBeenCalledWith(checklistUrl)
    expect(result).toBe('copied')
  })

  it('não cai para copiar quando o usuário cancela o compartilhamento (AbortError)', async () => {
    const abortError = Object.assign(new Error('cancelled'), { name: 'AbortError' })
    const share = vi.fn().mockRejectedValue(abortError)
    const writeText = vi.fn()
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })

    const result = await shareChecklist()

    expect(writeText).not.toHaveBeenCalled()
    expect(result).toBe('cancelled')
  })

  it('dispara o evento de GA checklist_share_clicked quando gtag está disponível (hoje não está carregado no app)', async () => {
    const gtag = vi.fn()
    vi.stubGlobal('window', { gtag })
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })

    await shareChecklist()

    expect(gtag).toHaveBeenCalledWith('event', 'checklist_share_clicked')
  })

  it('não quebra quando gtag não existe (estado atual do app, sem analytics carregado)', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })

    await expect(shareChecklist()).resolves.toBe('copied')
  })
})
