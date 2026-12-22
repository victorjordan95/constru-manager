import { useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { BrandFonts, CantrusMark } from '@/components/Brand'
import { shareChecklist } from './linksShare'
import './LinksPage.css'

const contactNumber = (import.meta.env.VITE_CONTACT_WHATSAPP ?? '5512982153860').replace(/\D/g, '')
const contactUrl = /^55[1-9]\d{9,10}$/.test(contactNumber)
  ? `https://wa.me/${contactNumber}?text=${encodeURIComponent('Olá, vim pelos links do Cantrus e quero conhecer o produto para minha empresa de obras.')}`
  : 'mailto:cantrus.obras@gmail.com?subject=Conhecer%20o%20Cantrus'

function Arrow() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ShareChecklistButton() {
  const [copied, setCopied] = useState(false)

  async function handleClick() {
    const result = await shareChecklist()
    if (result === 'copied') {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <button type="button" className="bio-links__share" onClick={() => void handleClick()}>
      {copied ? 'Copiado!' : 'Compartilhar'}
    </button>
  )
}

export function LinksPage() {
  return (
    <div className="bio-links">
      <BrandFonts />
      <Helmet>
        <title>Checklist gratuito e links · Cantrus</title>
        <meta name="description" content="Abra o checklist gratuito de orçamento, execução e caixa. Conheça o Cantrus e converse sobre a gestão da sua próxima obra." />
        <link rel="canonical" href="https://cantrus.vercel.app/links" />
        <meta property="og:title" content="Sua próxima obra começa aqui · Cantrus" />
        <meta property="og:description" content="Checklist gratuito, produto e contato. Orçamento, obra e caixa no mesmo lugar." />
        <meta property="og:url" content="https://cantrus.vercel.app/links" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://cantrus.vercel.app/og-image.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Sua próxima obra começa aqui · Cantrus" />
        <meta name="twitter:description" content="Checklist gratuito, produto e contato. Orçamento, obra e caixa no mesmo lugar." />
        <meta name="twitter:image" content="https://cantrus.vercel.app/og-image.png" />
      </Helmet>
      <a className="bio-links__skip" href="#caminhos">Pular para os links</a>
      <div className="bio-links__shell">
        <header className="bio-links__intro">
          <a className="bio-links__brand" href="/" aria-label="Cantrus, página inicial"><CantrusMark />Cantrus</a>
          <h1>Sua próxima obra começa aqui.</h1>
          <p>Orçamento, obra e caixa no mesmo lugar. Comece pelo combinado, antes da equipe entrar.</p>
        </header>
        <main id="caminhos" className="bio-links__choices" tabIndex={-1}>
          <a className="bio-links__checklist" href="/materiais/checklist-obra.html">
            <span className="bio-links__checklist-title">Abrir checklist gratuito <Arrow /></span>
            <span>Escopo, custos e recebimentos.<br />Para usar na sua próxima obra, sem cadastro.</span>
          </a>
          <div className="bio-links__share-row">
            <ShareChecklistButton />
          </div>
          <nav aria-label="Conheça o Cantrus" className="bio-links__nav">
            <a href="/"><span><strong>Conhecer o Cantrus</strong><span>Veja como orçamento, obra e caixa se conectam.</span></span><Arrow /></a>
            <a href="/signup"><span><strong>Começar no app</strong><span>Crie sua conta e conheça o funcionamento.</span></span><Arrow /></a>
            <a href={contactUrl} target="_blank" rel="noopener noreferrer"><span><strong>Conversar sobre uma demonstração</strong><span>Conte como você controla suas obras hoje.</span></span><Arrow /></a>
          </nav>
        </main>
        <footer className="bio-links__footer">
          <a href="https://www.instagram.com/cantrus.obras/" target="_blank" rel="noopener noreferrer">@cantrus.obras</a>
          <a href="mailto:cantrus.obras@gmail.com">cantrus.obras@gmail.com</a>
        </footer>
      </div>
    </div>
  )
}
