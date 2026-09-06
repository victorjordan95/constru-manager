import { Helmet } from 'react-helmet-async'
import './LandingPage.css'

const contactNumber = (import.meta.env.VITE_CONTACT_WHATSAPP ?? '5512982153860').replace(/\D/g, '')
const whatsappUrl = /^55[1-9]\d{9,10}$/.test(contactNumber) ? `https://wa.me/${contactNumber}` : null

export function LandingPage() {
  return (
    <div data-page="landing">
      <Helmet>
        <title>Cantrus — Gestão de Obras para Construção Civil</title>
        <meta
          name="description"
          content="Gerencie orçamentos, financeiro e estoque da sua construtora num só lugar. Pare de perder dinheiro no achismo."
        />
        <meta property="og:title" content="Cantrus — Gestão de Obras" />
        <meta
          property="og:description"
          content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
        />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Cantrus — Gestão de Obras" />
        <meta
          name="twitter:description"
          content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
        />
      </Helmet>
      {/* Navbar */}
      <nav className="lp-nav">
        <span className="lp-nav__logo">CANTRUS</span>
        <div className="lp-nav__links">
          <a href="#features">Funcionalidades</a>
          <a href="#how">Como funciona</a>
          <a href="#pricing">Preços</a>
          <a href="/login" className="lp-nav__cta">Entrar →</a>
        </div>
      </nav>

      {/* Hero */}
      <section className="lp-hero" aria-label="Apresentação">
        <span className="lp-hero__label">Gestão para construção civil</span>
        <h1 className="lp-hero__headline">Pare de perder dinheiro no achismo.</h1>
        <p className="lp-hero__sub">Gerencie obras como um profissional.</p>
        <p className="lp-hero__body">
          Orçamentos, financeiro e estoque num sistema feito para quem vive na obra.
        </p>
        <div className="lp-hero__actions">
          <a href="/signup" className="lp-btn lp-btn--primary">
            Começar grátis →
          </a>
          <a href="#features" className="lp-btn lp-btn--ghost">Ver funcionalidades ↓</a>
        </div>
      </section>

      {/* Problema */}
      <section className="lp-problem" aria-label="Problemas do setor">
        <h2 className="lp-section-label">Você reconhece isso?</h2>
        <div className="lp-problem__grid">
          <div className="lp-problem__card">❌ Orçamento feito no Excel ou no caderno</div>
          <div className="lp-problem__card">❌ Não sabe se a obra deu lucro ou prejuízo</div>
          <div className="lp-problem__card">❌ Controle de estoque no WhatsApp</div>
          <div className="lp-problem__card">❌ Financeiro misturado com conta pessoal</div>
        </div>
      </section>

      {/* Funcionalidades */}
      <section className="lp-features" id="features" aria-label="Funcionalidades">
        <h2 className="lp-section-label">O que o Cantrus faz</h2>
        <div className="lp-features__grid">
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">📋</span>
            <h3>Orçamentos</h3>
            <p>Monte orçamentos profissionais com produtos, kits e mão de obra</p>
          </div>
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">💰</span>
            <h3>Financeiro</h3>
            <p>Fluxo de caixa, DRE e despesas fixas em tempo real</p>
          </div>
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">📦</span>
            <h3>Estoque</h3>
            <p>Controle de materiais com baixa automática ao aprovar orçamento</p>
          </div>
          <div className="lp-feature-card">
            <span className="lp-feature-card__icon">👥</span>
            <h3>Clientes</h3>
            <p>Histórico de orçamentos e relacionamento com cada cliente</p>
          </div>
          <div className="lp-feature-card">
            <span className="lp-feature-card__icon">🏢</span>
            <h3>Multi-usuário</h3>
            <p>Vendas, financeiro e administração com acessos separados</p>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="lp-how" id="how" aria-label="Como funciona">
        <h2 className="lp-section-label">Como funciona</h2>
        <div className="lp-how__steps">
          <div className="lp-step">
            <div className="lp-step__number">1</div>
            <h3>Cadastre sua empresa</h3>
            <p>Crie sua conta em minutos</p>
          </div>
          <div className="lp-step">
            <div className="lp-step__number">2</div>
            <h3>Cadastre produtos e kits</h3>
            <p>Monte sua lista de materiais e serviços</p>
          </div>
          <div className="lp-step">
            <div className="lp-step__number">3</div>
            <h3>Crie orçamentos e gerencie</h3>
            <p>Do primeiro orçamento ao financeiro</p>
          </div>
        </div>
      </section>

      {/* Preços */}
      <section className="lp-pricing" id="pricing" aria-label="Preços">
        <h2 className="lp-section-label">Preço simples, sem surpresa</h2>
        <div className="lp-pricing__card">
          <div className="lp-pricing__badge">7 dias grátis, sem cartão</div>
          <div className="lp-pricing__price">
            <span className="lp-pricing__currency">R$</span>
            <span className="lp-pricing__amount">149</span>
            <span className="lp-pricing__period">/mês</span>
          </div>
          <p className="lp-pricing__desc">Tudo incluso. 3 usuários incluídos.</p>
          <ul className="lp-pricing__list">
            <li>✓ Orçamentos profissionais com kits</li>
            <li>✓ Fluxo de caixa e DRE</li>
            <li>✓ Controle de estoque automático</li>
            <li>✓ Gestão de clientes</li>
            <li>✓ Multi-usuário com perfis de acesso</li>
            <li>✓ Suporte via WhatsApp</li>
            <li className="lp-pricing__list-extra">+ R$ 30 por usuário adicional</li>
          </ul>
          <a href="/signup" className="lp-btn lp-btn--primary lp-pricing__cta">
            Começar 7 dias grátis →
          </a>
          <p className="lp-pricing__fine">Sem fidelidade. Cancele quando quiser.</p>
        </div>
      </section>

      {/* CTA Final */}
      <section className="lp-cta" aria-label="Contato">
        <h2 className="lp-cta__headline">Pronto para parar de perder dinheiro?</h2>
        <p className="lp-cta__sub">{whatsappUrl ? 'Fale com a gente e veja o Cantrus em ação.' : 'Crie sua conta e veja o Cantrus em ação.'}</p>
        <div className="lp-hero__actions">
          <a href="/signup" className="lp-btn lp-btn--primary">
            Criar conta grátis →
          </a>
          {whatsappUrl && <a
            href={whatsappUrl}
            className="lp-btn lp-btn--ghost"
            target="_blank"
            rel="noopener noreferrer"
          >
            Falar com a gente
          </a>}
        </div>
      </section>

      {/* Footer */}
      <footer className="lp-footer">
        <span className="lp-footer__logo">CANTRUS</span>
        <span className="lp-footer__copy">© 2026 Cantrus. Todos os direitos reservados.</span>
      </footer>
    </div>
  )
}
