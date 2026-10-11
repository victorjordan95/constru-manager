import type { CSSProperties } from 'react'
import { Helmet } from 'react-helmet-async'
import { LandingBuild, type Chapter } from './LandingBuild'
import './LandingPage.css'

const contactNumber = (import.meta.env.VITE_CONTACT_WHATSAPP ?? '5512982153860').replace(/\D/g, '')
const whatsappUrl = /^55[1-9]\d{9,10}$/.test(contactNumber) ? `https://wa.me/${contactNumber}` : null

const ledger = [
  {
    before: 'Orçamento no Excel, refeito do zero a cada pedido do cliente',
    after: 'Orçamento com kits e mão de obra, versões guardadas e link para o cliente aprovar',
  },
  {
    before: 'Só descobre no fim se a obra deu lucro ou prejuízo',
    after: 'Custo realizado contra previsto, etapa por etapa, enquanto a obra anda',
  },
  {
    before: 'Material controlado no grupo do WhatsApp',
    after: 'Estoque que baixa sozinho quando o orçamento é aprovado',
  },
  {
    before: 'Conta da empresa misturada com a conta pessoal',
    after: 'Livro caixa, despesas fixas e DRE da empresa, mês a mês',
  },
  {
    before: 'Cliente ligando toda semana para saber da obra',
    after: 'Portal do cliente com etapas, fotos do diário e parcelas em Pix',
  },
]

const roles = [
  { name: 'Administração', text: 'Catálogo, equipe, modelos de obra e cláusulas de contrato. Vê tudo.' },
  { name: 'Vendas', text: 'Clientes, orçamentos e obras. O caixa da empresa fica fora da tela.' },
  { name: 'Financeiro', text: 'Fluxo de caixa, livro caixa, despesas e DRE, além dos custos de cada obra.' },
]

function Mark() {
  return (
    <svg className="lp-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h5v13h13v5H3z" fill="currentColor" />
      <path d="M11 3h2v2h-2zM15 3h2v2h-2zM19 3h2v2h-2zM19 7h2v2h-2zM19 11h2v2h-2z" fill="currentColor" opacity=".55" />
    </svg>
  )
}

function Wordmark() {
  return (
    <span className="lp-wordmark">
      <Mark />
      Cantrus
    </span>
  )
}

function HeroBlueprint() {
  return (
    <svg className="lp-hero__plan" viewBox="40 80 580 540" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="7 6">
        <path d="M66 192 300 100 534 192" />
        <rect x="88" y="192" width="424" height="12" />
        <rect x="100" y="204" width="400" height="180" />
        <rect x="88" y="384" width="424" height="14" />
        <rect x="100" y="398" width="400" height="180" />
        <rect x="90" y="578" width="420" height="22" />
        <rect x="129.5" y="249" width="62" height="87" />
        <rect x="253.5" y="249" width="93" height="87" />
        <rect x="408.5" y="249" width="62" height="87" />
        <rect x="129.5" y="443" width="62" height="72" />
        <rect x="253.5" y="443" width="93" height="132" />
        <rect x="408.5" y="443" width="62" height="72" />
      </g>
      <path d="M40 600h580" stroke="currentColor" strokeWidth="2" />
      <g fill="currentColor" fontSize="15" fontWeight="600">
        <text x="546" y="384" dy="5">+3,00</text>
        <text x="546" y="192" dy="5">+6,00</text>
        <text x="546" y="578" dy="5">+0,00</text>
      </g>
    </svg>
  )
}

function QuoteFragment() {
  return (
    <div className="lp-frag lp-frag--quote" aria-hidden="true">
      <div className="lp-frag__top">
        <span>Orçamento nº 0142 · <b>v3</b></span>
        <span className="lp-pill lp-pill--ok">Aprovado pelo cliente</span>
      </div>
      <table>
        <tbody>
          <tr><td>Kit alvenaria bloco 14</td><td>120 m²</td><td>R$ 18.960,00</td></tr>
          <tr><td>Kit contrapiso</td><td>85 m²</td><td>R$ 6.375,00</td></tr>
          <tr><td>Mão de obra, pedreiro</td><td>22 dias</td><td>R$ 7.040,00</td></tr>
          <tr><td>Mão de obra, servente</td><td>22 dias</td><td>R$ 3.520,00</td></tr>
        </tbody>
        <tfoot>
          <tr><td colSpan={2}>Total</td><td>R$ 35.895,00</td></tr>
        </tfoot>
      </table>
    </div>
  )
}

function StagesFragment() {
  const stages: Array<[string, number, string, string]> = [
    ['Fundação', 1, 'R$ 61.200', 'R$ 58.740'],
    ['Estrutura', 1, 'R$ 112.400', 'R$ 117.905'],
    ['Alvenaria', 0.72, 'R$ 84.300', 'R$ 62.118'],
    ['Cobertura', 0, 'R$ 48.900', '—'],
  ]
  return (
    <div className="lp-frag lp-frag--stages" aria-hidden="true">
      <div className="lp-frag__cols"><span>Etapa</span><span>Previsto</span><span>Realizado</span></div>
      {stages.map(([name, v, plan, real]) => (
        <div className="lp-stage" key={name}>
          <span className="lp-stage__name">{name}</span>
          <span>{plan}</span>
          <span className={name === 'Estrutura' ? 'is-over' : undefined}>{real}</span>
          <div className="lp-bar lp-bar--thin"><i style={{ '--v': v } as CSSProperties} /></div>
        </div>
      ))}
      <p className="lp-frag__note">Estrutura passou 4,9% do previsto. Você vê agora, não na entrega.</p>
    </div>
  )
}

function DreFragment() {
  return (
    <div className="lp-frag lp-frag--dre" aria-hidden="true">
      <div className="lp-frag__top"><span>DRE · Setembro 2026</span></div>
      <dl>
        <div><dt>Receita bruta</dt><dd>R$ 214.380,00</dd></div>
        <div><dt>(−) Custos de obra</dt><dd>R$ 151.022,40</dd></div>
        <div><dt>(−) Despesas fixas</dt><dd>R$ 18.640,00</dd></div>
        <div className="is-total"><dt>Resultado</dt><dd>R$ 44.717,60</dd></div>
      </dl>
    </div>
  )
}

function PortalFragment() {
  return (
    <div className="lp-frag lp-frag--phone" aria-hidden="true">
      <div className="lp-phone__bar" />
      <p className="lp-phone__company">Construtora Andrade</p>
      <p className="lp-phone__work">Casa Vila Nova</p>
      <div className="lp-bar lp-bar--thin lp-bar--ink"><i style={{ '--v': 0.58 } as CSSProperties} /></div>
      <p className="lp-phone__meta">58% concluída · Alvenaria</p>
      <div className="lp-phone__entry">
        <span>12/10 · Diário</span>
        Alvenaria do 2º pavimento fechada. Amanhã começam as vergas.
      </div>
      <div className="lp-phone__pay">
        <span>Parcela 4 de 10</span>
        <strong>R$ 48.620,00</strong>
        <span className="lp-phone__btn">Copiar código Pix</span>
      </div>
    </div>
  )
}

function ClosingFragment() {
  return (
    <div className="lp-frag lp-frag--close" aria-hidden="true">
      <div className="lp-frag__top">
        <span>Fechamento · Casa Vila Nova</span>
        <span className="lp-pill lp-pill--ok">Entregue</span>
      </div>
      <dl>
        <div><dt>Contrato com aditivo</dt><dd>R$ 486.200,00</dd></div>
        <div><dt>Custo final</dt><dd>R$ 395.281,40</dd></div>
        <div className="is-total"><dt>Lucro</dt><dd>R$ 90.918,60</dd></div>
      </dl>
      <p className="lp-frag__note lp-frag__note--ok">Margem real de 18,7% contra 19,5% projetada. Sem surpresa no fim.</p>
    </div>
  )
}

const chapters: Chapter[] = [
  {
    level: 'Fundação · Orçamento',
    title: 'Toda obra começa num orçamento que fecha.',
    text: (
      <p>
        Monte com produtos, kits e mão de obra do seu catálogo. Cada alteração vira uma nova versão, e o cliente
        aprova a proposta pelo celular. Aprovou, o estoque já dá baixa no material.
      </p>
    ),
    aside: <QuoteFragment />,
  },
  {
    level: 'Térreo · Obra',
    title: 'Cada nota lançada na etapa certa, enquanto a parede sobe.',
    text: (
      <p>
        Previsto e realizado lado a lado, etapa por etapa. Aditivos registrados, diário com fotos e todos os
        arquivos da obra num lugar só.
      </p>
    ),
    aside: <StagesFragment />,
  },
  {
    level: '1º pavimento · Financeiro',
    title: 'O caixa da empresa acompanha a obra, não o contrário.',
    text: (
      <p>
        Fluxo de caixa, livro caixa e despesas fixas lançadas uma vez só. No fim do mês, a DRE mostra se a empresa
        ganhou dinheiro e de onde ele veio.
      </p>
    ),
    aside: <DreFragment />,
  },
  {
    level: 'Telhado · Cliente',
    title: 'O cliente acompanha pelo celular, sem ligar para você.',
    text: (
      <p>
        Mande um link pelo WhatsApp. Ele vê as etapas, as fotos que você escolheu mostrar e paga as parcelas com Pix
        copia e cola. Relatório da obra em PDF quando ele pedir.
      </p>
    ),
    aside: <PortalFragment />,
  },
  {
    level: 'Entrega · Chave na mão',
    title: 'Obra entregue, conta fechada, lucro conhecido.',
    text: (
      <p>
        Você soube de cada real no caminho. O fechamento só confirma o que o painel já mostrava.
      </p>
    ),
    aside: <ClosingFragment />,
  },
]

export function LandingPage() {
  return (
    <div data-page="landing">
      <Helmet>
        <title>Cantrus · Gestão de obras para construção civil</title>
        <meta
          name="description"
          content="Orçamento, obra e financeiro da sua construtora num só lugar. Saiba quanto cada obra vai deixar no caixa antes de terminar. Pare de perder dinheiro no achismo."
        />
        <meta property="og:title" content="Cantrus · Gestão de obras" />
        <meta
          property="og:description"
          content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
        />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Cantrus · Gestão de obras" />
        <meta
          name="twitter:description"
          content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap"
        />
      </Helmet>

      <a href="#conteudo" className="lp-skip">Pular para o conteúdo</a>

      <header className="lp-nav">
        <a href="/" className="lp-nav__brand" aria-label="Cantrus, página inicial"><Wordmark /></a>
        <nav className="lp-nav__links" aria-label="Seções">
          <a href="#obra">A obra</a>
          <a href="#equipe">Equipe</a>
          <a href="#preco">Preço</a>
        </nav>
        <div className="lp-nav__actions">
          <a href="/login" className="lp-nav__login">Entrar</a>
          <a href="/signup" className="lp-btn lp-btn--ink lp-btn--sm">Testar grátis</a>
        </div>
      </header>

      <main id="conteudo">
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <HeroBlueprint />
          <div className="lp-hero__inner">
            <h1 id="lp-hero-title" className="lp-hero__title">
              <span className="lp-hero__line">Pare de perder</span>
              <span className="lp-hero__line">dinheiro no</span>
              <span className="lp-hero__line"><span className="lp-strike">achismo</span>.</span>
            </h1>
            <div className="lp-hero__foot">
              <p className="lp-hero__lead">
                Orçamento, obra e financeiro no mesmo lugar. Você sabe quanto cada obra vai deixar no caixa enquanto
                ela sobe, não depois da entrega.
              </p>
              <div>
                <div className="lp-hero__actions">
                  <a href="/signup" className="lp-btn lp-btn--light">Testar 7 dias grátis</a>
                  <a href="#obra" className="lp-btn lp-btn--outline-light">Ver a obra subir</a>
                </div>
                <p className="lp-hero__terms">R$ 149/mês depois do teste · 3 usuários · Sem fidelidade</p>
              </div>
            </div>
          </div>
          <a href="#obra" className="lp-hero__cue" aria-hidden="true" tabIndex={-1}>
            <span className="lp-hero__cue-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v15M5.5 12.5 12 19l6.5-6.5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Role para levantar a obra
          </a>
        </section>

        <LandingBuild chapters={chapters} />

        <section className="lp-ledger" aria-labelledby="lp-ledger-title">
          <div className="lp-ledger__intro">
            <h2 id="lp-ledger-title" className="lp-h2">O achismo tem custo. Só não aparece na planilha.</h2>
            <p>
              Quem migra para o Cantrus geralmente vem do Excel, do caderno e do WhatsApp. Não por gosto: porque a
              conta não fechava.
            </p>
          </div>
          <div className="lp-ledger__table" role="table" aria-label="Antes e depois do Cantrus">
            <div className="lp-ledger__row lp-ledger__row--head" role="row">
              <span role="columnheader">Hoje</span>
              <span role="columnheader">Com o Cantrus</span>
            </div>
            {ledger.map((row) => (
              <div className="lp-ledger__row" role="row" key={row.before}>
                <span role="cell" className="lp-ledger__before">{row.before}</span>
                <span role="cell" className="lp-ledger__after">{row.after}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-roles" id="equipe" aria-labelledby="lp-roles-title">
          <h2 id="lp-roles-title" className="lp-h2">Cada pessoa da equipe abre o que é dela.</h2>
          <ul className="lp-roles__list">
            {roles.map((role) => (
              <li key={role.name}>
                <h3>{role.name}</h3>
                <p>{role.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="lp-price" id="preco" aria-labelledby="lp-price-title">
          <div className="lp-price__copy">
            <h2 id="lp-price-title" className="lp-h2">Um plano. Tudo dentro.</h2>
            <p>
              Sem módulo extra, sem tabela de recursos para decifrar. Do empreiteiro sozinho à construtora com
              vendas e financeiro separados, o preço é o mesmo.
            </p>
          </div>
          <div className="lp-receipt">
            <p className="lp-receipt__head">
              <Wordmark />
              <span>Orçamento do plano</span>
            </p>
            <table>
              <tbody>
                <tr><td>Plano Cantrus completo</td><td>R$ 149,00<small>/mês</small></td></tr>
                <tr><td>Usuários incluídos</td><td>3</td></tr>
                <tr><td>Usuário adicional</td><td>R$ 30,00<small>/mês</small></td></tr>
                <tr><td>Período de teste</td><td>7 dias</td></tr>
                <tr><td>Fidelidade</td><td>Nenhuma</td></tr>
                <tr><td>Suporte</td><td>WhatsApp</td></tr>
              </tbody>
            </table>
            <p className="lp-receipt__total">
              <span>Você paga hoje</span>
              <strong>R$ 0,00</strong>
            </p>
            <a href="/signup" className="lp-btn lp-btn--brick lp-receipt__cta">Começar o teste</a>
            <p className="lp-receipt__fine">A primeira cobrança acontece no 8º dia. Cancele antes e não paga nada.</p>
          </div>
        </section>

        <section className="lp-close" aria-labelledby="lp-close-title">
          <h2 id="lp-close-title" className="lp-close__title">Feche a próxima obra sabendo quanto sobra.</h2>
          <div className="lp-hero__actions">
            <a href="/signup" className="lp-btn lp-btn--light">Criar conta</a>
            {whatsappUrl && (
              <a href={whatsappUrl} className="lp-btn lp-btn--outline-light" target="_blank" rel="noopener noreferrer">
                Conversar no WhatsApp
              </a>
            )}
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <Wordmark />
        <nav aria-label="Rodapé">
          <a href="/login">Entrar</a>
          <a href="/signup">Criar conta</a>
        </nav>
        <span className="lp-footer__copy">© 2026 Cantrus</span>
      </footer>
    </div>
  )
}
