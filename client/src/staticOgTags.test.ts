import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

// Instagram/WhatsApp/Twitter link-preview crawlers don't execute JS, so the
// react-helmet-async tags alone (checked by LandingPage.test.tsx /
// LinksPage.test.tsx) never reach them. This test builds the real static
// output and reads the HTML straight off disk — no JS execution — to make
// sure the crawlable tags are actually there for both entry points.

const clientRoot = resolve(import.meta.dirname, '..')

let indexHtml: string
let linksHtml: string

function normalize(html: string) {
  return html.replace(/\s+/g, ' ')
}

beforeAll(() => {
  execSync('npx vite build', { cwd: clientRoot, stdio: 'pipe' })
  indexHtml = normalize(readFileSync(resolve(clientRoot, 'dist/index.html'), 'utf8'))
  linksHtml = normalize(readFileSync(resolve(clientRoot, 'dist/links.html'), 'utf8'))
}, 60_000)

describe('tags og:/twitter: estáticas no HTML gerado (dist), sem executar JS', () => {
  it('index.html (/) tem título, descrição, imagem absoluta e twitter:card', () => {
    expect(indexHtml).toContain('<title>Cantrus · Gestão de obras para construção civil</title>')
    expect(indexHtml).toContain(
      'property="og:description" content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil." />',
    )
    expect(indexHtml).toContain('property="og:image" content="https://cantrus.vercel.app/og-image.png"')
    expect(indexHtml).toContain('name="twitter:card" content="summary_large_image"')
  })

  it('links.html (/links) tem título, descrição e imagem próprios, absolutos', () => {
    expect(linksHtml).toContain('<title>Checklist gratuito e links · Cantrus</title>')
    expect(linksHtml).toContain(
      'property="og:description" content="Checklist gratuito, produto e contato. Orçamento, obra e caixa no mesmo lugar."',
    )
    expect(linksHtml).toContain('property="og:image" content="https://cantrus.vercel.app/og-image.png"')
    expect(linksHtml).toContain('name="twitter:card" content="summary_large_image"')
  })

  it('og:image e og:url são sempre URLs absolutas (necessário para os crawlers de preview)', () => {
    for (const html of [indexHtml, linksHtml]) {
      const ogImage = html.match(/property="og:image" content="([^"]+)"/)?.[1]
      const ogUrl = html.match(/property="og:url" content="([^"]+)"/)?.[1]
      expect(ogImage).toMatch(/^https:\/\/cantrus\.vercel\.app\//)
      expect(ogUrl).toMatch(/^https:\/\/cantrus\.vercel\.app\//)
    }
  })
})
