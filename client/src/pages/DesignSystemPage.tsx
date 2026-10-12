import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { BrandFonts, CantrusMark } from '@/components/Brand'
import { Breadcrumb } from '@/components/Breadcrumb'
import { EmptyState } from '@/components/EmptyState'
import { PageLoading, SkeletonText } from '@/components/PageLoading'
import { Pagination } from '@/components/Pagination'
import { PixDialog, type PixDialogData } from '@/components/PixDialog'
import { Tooltip } from '@/components/Tooltip'
import '@/components/ui.css'
import './DesignSystemPage.css'

/* Internal, unlisted reference. Every swatch, value and contrast ratio below is read
   from the live stylesheets (styles/brand.css, styles/tokens.scss), so the page cannot
   drift from what ships. */

// ── Live readers ─────────────────────────────────────────────────────────────

function useToken(name: string) {
  const [value, setValue] = useState('')
  useEffect(() => {
    setValue(getComputedStyle(document.documentElement).getPropertyValue(name).trim())
  }, [name])
  return value
}

let canvasCtx: CanvasRenderingContext2D | null = null
function toRgb(cssColor: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = cssColor
  document.body.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  canvasCtx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!canvasCtx) return [0, 0, 0]
  canvasCtx.clearRect(0, 0, 1, 1)
  canvasCtx.fillStyle = computed
  canvasCtx.fillRect(0, 0, 1, 1)
  const [r, g, b] = canvasCtx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function luminance([r, g, b]: [number, number, number]) {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(fg: string, bg: string) {
  const [a, b] = [luminance(toRgb(fg)), luminance(toRgb(bg))].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

function level(ratio: number) {
  if (ratio >= 7) return { label: 'AAA', tone: 'ok' }
  if (ratio >= 4.5) return { label: 'AA', tone: 'ok' }
  if (ratio >= 3) return { label: 'AA grande', tone: 'wait' }
  return { label: 'Falha', tone: 'over' }
}

// ── Small building blocks ───────────────────────────────────────────────────

function CopyToken({ name }: { name: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="ds-token"
      onClick={() => {
        void navigator.clipboard?.writeText(`var(${name})`).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1400)
        })
      }}
      aria-label={`Copiar var(${name})`}
    >
      {copied ? 'copiado' : name}
    </button>
  )
}

type Swatch = { name: string; label: string; use: string }

function SwatchCard({ name, label, use }: Swatch) {
  const value = useToken(name)
  return (
    <li className="ds-swatch">
      <span className="ds-swatch__chip" style={{ background: `var(${name})` }} />
      <div className="ds-swatch__text">
        <strong>{label}</strong>
        <CopyToken name={name} />
        <code>{value}</code>
        <p>{use}</p>
      </div>
    </li>
  )
}

function Pair({ fg, bg, note }: { fg: string; bg: string; note: string }) {
  const [ratio, setRatio] = useState<number | null>(null)
  useEffect(() => { setRatio(contrast(`var(${fg})`, `var(${bg})`)) }, [fg, bg])
  const lv = ratio === null ? null : level(ratio)
  return (
    <tr>
      <td>
        <span className="ds-pair__sample" style={{ color: `var(${fg})`, background: `var(${bg})` }}>Aa R$ 1.234,56</span>
      </td>
      <td><code>{fg}</code><br /><code>{bg}</code></td>
      <td className="ds-num">{ratio ? `${ratio.toFixed(2)}:1` : '…'}</td>
      <td>{lv && <span className={`b-pill b-pill--${lv.tone}`}>{lv.label}</span>}</td>
      <td className="ds-muted">{note}</td>
    </tr>
  )
}

function Section({ id, n, title, intro, children }: { id: string; n: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="ds-section" aria-labelledby={`${id}-t`}>
      <header className="ds-section__head">
        <span className="ds-section__n" aria-hidden="true">{n}</span>
        <h2 id={`${id}-t`}>{title}</h2>
        {intro && <p>{intro}</p>}
      </header>
      {children}
    </section>
  )
}

function Block({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="ds-block">
      <h3>{title}</h3>
      {note && <p className="ds-block__note">{note}</p>}
      {children}
    </div>
  )
}

function Replay({ className, children }: { className: string; children: ReactNode }) {
  const [run, setRun] = useState(0)
  return (
    <div className="ds-motion">
      <div key={run} className={className}>{children}</div>
      <button type="button" className="b-btn b-btn--ghost b-btn--sm" onClick={() => setRun((r) => r + 1)}>Reproduzir</button>
    </div>
  )
}

// ── Content ──────────────────────────────────────────────────────────────────

const NAV = [
  ['fundamentos', 'Fundamentos'],
  ['cor', 'Cor'],
  ['tipografia', 'Tipografia'],
  ['espaco', 'Espaço e forma'],
  ['motivos', 'Motivos da marca'],
  ['componentes', 'Componentes'],
  ['movimento', 'Movimento'],
  ['voz', 'Voz e texto'],
  ['acessibilidade', 'Acessibilidade'],
  ['debito', 'Débito conhecido'],
] as const

const BRAND_COLORS: Array<{ group: string; items: Swatch[] }> = [
  {
    group: 'Superfícies',
    items: [
      { name: '--brand-paper', label: 'Papel', use: 'Fundo de leitura, cartões, campos.' },
      { name: '--brand-concrete', label: 'Concreto', use: 'Fundo de seção com prancheta, trilhos de barra, hover de linha.' },
      { name: '--brand-line', label: 'Linha', use: 'Bordas de 1px, divisórias, borda de campo em repouso.' },
    ],
  },
  {
    group: 'Tinta',
    items: [
      { name: '--brand-ink', label: 'Tinta', use: 'Texto principal, títulos, regra de 2px, foco.' },
      { name: '--brand-ink-2', label: 'Tinta 2', use: 'Texto corrido longo e links de navegação.' },
      { name: '--brand-muted', label: 'Apagado', use: 'Metadados, legendas, datas. Nunca para ação.' },
    ],
  },
  {
    group: 'Tijolo',
    items: [
      { name: '--brand-brick', label: 'Tijolo', use: 'Superfície encharcada (hero, parede do login) e botão principal.' },
      { name: '--brand-brick-2', label: 'Tijolo escuro', use: 'Texto sobre creme dentro de área tijolo.' },
      { name: '--brand-brick-text', label: 'Tijolo texto', use: 'Tijolo usado como texto ou detalhe sobre papel: links, números de etapa.' },
    ],
  },
  {
    group: 'Sobre tijolo',
    items: [
      { name: '--brand-cream', label: 'Creme', use: 'Texto e botão claro sobre tijolo.' },
      { name: '--brand-cream-dim', label: 'Creme apagado', use: 'Texto secundário sobre tijolo.' },
      { name: '--brand-amber', label: 'Âmbar', use: 'Acento raro: risco do "achismo", foco sobre tijolo, etapa em andamento.' },
    ],
  },
  {
    group: 'Estados do dinheiro',
    items: [
      { name: '--brand-good', label: 'Lucro', use: 'Pago, concluído, margem positiva.' },
      { name: '--brand-over', label: 'Estouro', use: 'Vencido, acima do previsto, erro.' },
      { name: '--brand-wait', label: 'Espera', use: 'Aguardando decisão do cliente.' },
    ],
  },
]

const PRODUCT_COLORS: Array<{ group: string; items: Swatch[] }> = [
  {
    group: 'Primária (navy): só o que se clica',
    items: [
      { name: '--color-primary', label: 'Primária', use: 'Botão principal, link, item selecionado e foco. Nunca cabeçalho de tabela, valor em R$ ou status.' },
      { name: '--color-primary-bg', label: 'Concreto de apoio', use: 'Cabeçalho de tabela, hover de linha, chip neutro. Era azul-claro; virou concreto para o azul não aparecer como enfeite.' },
      { name: '--color-primary-light', label: 'Primária clara', use: 'Só proposta pública e portal. Não usar no app.' },
    ],
  },
  {
    group: 'Acento (tijolo)',
    items: [
      { name: '--color-accent', label: 'Tijolo', use: 'Avatar e marca. Nunca como cor de botão no app.' },
      { name: '--color-accent-soft', label: 'Tijolo claro', use: 'Ícone do item ativo no menu e foco sobre a barra lateral.' },
      { name: '--color-accent-bg', label: 'Tijolo fundo', use: 'Etapa em andamento, origem "custo de obra" no livro caixa.' },
    ],
  },
  {
    group: 'Status',
    items: [
      { name: '--color-success', label: 'Sucesso', use: 'Com --color-success-bg atrás.' },
      { name: '--color-warning-text', label: 'Atenção', use: 'Texto sobre --color-warning-bg. --color-warning fica para ícone e barra.' },
      { name: '--color-danger', label: 'Perigo', use: 'Erro, exclusão, vencido. Com --color-danger-bg.' },
    ],
  },
]

const NEUTRALS = ['900', '800', '700', '600', '500', '400', '300', '200', '100']
const CHARTS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-other']

const BRAND_PAIRS: Array<[string, string, string]> = [
  ['--brand-ink', '--brand-paper', 'Texto principal'],
  ['--brand-ink-2', '--brand-paper', 'Texto corrido'],
  ['--brand-muted', '--brand-paper', 'Metadados'],
  ['--brand-muted', '--brand-concrete', 'Metadados sobre concreto'],
  ['--brand-brick-text', '--brand-paper', 'Link, número de etapa'],
  ['--brand-cream', '--brand-brick', 'Texto sobre tijolo'],
  ['--brand-cream-dim', '--brand-brick', 'Texto secundário sobre tijolo'],
  ['--brand-brick-2', '--brand-cream', 'Botão claro'],
  ['--brand-cream', '--brand-ink', 'Botão tinta'],
  ['--brand-good', '--brand-good-bg', 'Pill e alerta de sucesso'],
  ['--brand-over', '--brand-over-bg', 'Pill e alerta de erro'],
  ['--brand-wait', '--brand-wait-bg', 'Pill de espera'],
]

const PRODUCT_PAIRS: Array<[string, string, string]> = [
  ['--color-neutral-900', '--color-surface', 'Texto principal do app'],
  ['--color-neutral-600', '--color-surface', 'Rótulos de campo'],
  ['--color-neutral-500', '--color-surface', 'Texto auxiliar'],
  ['--color-neutral-400', '--color-surface', 'Só ícone decorativo'],
  ['--color-primary', '--color-surface', 'Link do app'],
  ['--color-surface', '--color-primary', 'Botão primário'],
  ['--color-accent', '--color-surface', 'Progresso de obra, percentual'],
  ['--color-neutral-700', '--color-primary-bg', 'Cabeçalho de tabela'],
  ['--color-success', '--color-success-bg', 'Badge de sucesso'],
  ['--color-warning-text', '--color-warning-bg', 'Badge de atenção'],
  ['--color-danger-text', '--color-danger-bg', 'Badge de erro (texto pequeno)'],
  ['--color-neutral-600', '--color-neutral-100', 'Texto auxiliar sobre o fundo do app'],
  ['--color-danger', '--color-danger-bg', 'Badge de erro'],
]

const BRAND_TYPE: Array<{ role: string; spec: string; style: CSSProperties; sample: string }> = [
  { role: 'Display', spec: '860 · wdth 62 · lh 0.84 · clamp(3.5rem, min(12.6vw, 17vh), 12.5rem)', style: { fontSize: 'clamp(3rem, 7vw, 6rem)', fontWeight: 860, lineHeight: 0.84, letterSpacing: '-0.025em', fontVariationSettings: "'wdth' 62" }, sample: 'Pare de perder dinheiro.' },
  { role: 'Título de seção', spec: '800 · wdth 72 · lh 0.98 · clamp(2rem, 4.2vw, 3.5rem)', style: { fontSize: 'clamp(2rem, 4.2vw, 3.5rem)', fontWeight: 800, lineHeight: 0.98, fontVariationSettings: "'wdth' 72" }, sample: 'Um plano. Tudo dentro.' },
  { role: 'Título de bloco', spec: '800 · wdth 72 · lh 1.02 · clamp(1.75rem, 2.6vw, 2.375rem)', style: { fontSize: 'clamp(1.75rem, 2.6vw, 2.375rem)', fontWeight: 800, lineHeight: 1.02, fontVariationSettings: "'wdth' 72" }, sample: 'O caixa acompanha a obra.' },
  { role: 'Número de destaque', spec: '860 · wdth 62 · tabular-nums', style: { fontSize: '4rem', fontWeight: 860, lineHeight: 0.8, fontVariationSettings: "'wdth' 62", fontVariantNumeric: 'tabular-nums' }, sample: '18,7%' },
  { role: 'Abertura (lead)', spec: '400 · lh 1.5 · clamp(1.125rem, 1.6vw, 1.375rem) · máx. 40ch', style: { fontSize: 'clamp(1.125rem, 1.6vw, 1.375rem)', lineHeight: 1.5, maxWidth: '40ch' }, sample: 'Você sabe quanto cada obra vai deixar no caixa enquanto ela sobe.' },
  { role: 'Corpo', spec: '400 · lh 1.55 · 1.0625rem · máx. 44ch', style: { fontSize: '1.0625rem', lineHeight: 1.55, maxWidth: '44ch', color: 'var(--brand-ink-2)' }, sample: 'Previsto e realizado lado a lado, etapa por etapa. Aditivos registrados e diário com fotos.' },
  { role: 'Rótulo', spec: '700 · 0.9375rem', style: { fontSize: '0.9375rem', fontWeight: 700 }, sample: 'Entrega prevista' },
  { role: 'Meta', spec: '600 · 0.8125rem · apagado', style: { fontSize: '0.8125rem', fontWeight: 600, color: 'var(--brand-muted)' }, sample: 'Concluída em 07/09/2026' },
]

const PRODUCT_TYPE: Array<{ role: string; size: string; weight: number; sample: string }> = [
  { role: 'Título de página (wdth 75)', size: '2rem', weight: 800, sample: 'Orçamentos' },
  { role: 'Título de seção', size: '1.25rem', weight: 700, sample: 'Custos da obra' },
  { role: 'Corpo e campos', size: '1rem', weight: 400, sample: 'Casa Jardim Satélite, Rua Ipanema, 293' },
  { role: 'Tabela e secundário', size: '0.875rem', weight: 400, sample: 'Kit alvenaria bloco 14 · 120 m² · R$ 18.960,00' },
  { role: 'Legenda e meta', size: '0.75rem', weight: 500, sample: 'Atualizado em 11/10/2026 às 14:32' },
]

const SPACES = ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6', '--space-8']

const PIX_SAMPLE: PixDialogData = {
  payload: '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913CANTRUS DEMO6009SAO PAULO62070503***6304ABCD',
  label: 'Parcela 2 de 6',
  amount: 2000000, // cents
  dueDate: '2026-10-08',
  companyName: 'Construtora Exemplo',
}

const TOASTS = [
  ['success', 'm5 12.5 4.5 4.5L19 7.5', 'Orçamento salvo.'],
  ['error', 'M12 7v6m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'Não foi possível salvar. Tente de novo.'],
  ['info', 'M12 11v6m0-10h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'Link copiado.'],
] as const

const DEBT: Array<[string, string, string]> = [
  ['Estilos inline no app', 'Cerca de 1.100 style={{}} em telas antigas; metade está em cinco arquivos: QuoteDetailPage (124), PublicQuotePage (119), FinanceDashboardPage (87), OrganizationSettingsPage (69) e QuotesListPage (66). Já herdam cor, fonte e foco dos tokens, mas não tamanho nem raio.', 'Ao tocar uma tela, trocar por .p-btn, .p-card e .p-badge (components/ui.css). Livro caixa e Obras são o modelo.'],
  ['Ações de linha em objeto de estilo', 'Oito telas ainda importam btnRow/btnRowDanger/btnRowSuccess de components/actionStyles.ts.', 'Trocar por .p-btn--secondary.p-btn--sm e .p-btn--quiet-danger; apagar actionStyles.ts quando o último sair.'],
  ['Formulário do Livro caixa', 'CashBookForm.tsx ainda monta rótulos, campos e botões com style={{}} (26 ocorrências); a página ao redor já usa as classes.', 'Migrar junto com o próximo ajuste no formulário.'],
]

// Closed in the 2026-10-11 debt pass; kept so the next reader knows what not to reintroduce.
const RESOLVED: Array<[string, string]> = [
  ['Livro caixa em grade de cartões', 'Tabela no desktop (Data, Descrição, Origem, Valor) e um cartão compacto por lançamento só no celular. Estilos em features/finance/cash-book.css.'],
  ['Escala de texto do app solta', '0.78, 0.8, 0.82, 0.85, 0.9, 1.1, 1.15 e 1.4rem arredondados para 0.75, 0.875, 1, 1.25 ou 1.5rem. 0.8125, 0.9375, 1.0625 e 1.125 ficam: são passos do DESIGN.md.'],
  ['Plural com (s) no servidor', 'O único caso, "dia(s) de atraso" no radar de pendências, agora pluraliza na API. No app, plural()/pluralWord() de lib/format.'],
  ['Tokens de marca com apelidos', 'LandingPage.css e o portal usam --brand-* direto; --lp-* e --wp-* ficaram só para gutter e largura máxima de cada página.'],
  ['Excluir de linha sem classe', 'Nova variante .p-btn--quiet-danger: texto vermelho sem fundo, para ações destrutivas que se repetem por linha.'],
]

// ── Page ─────────────────────────────────────────────────────────────────────

export function DesignSystemPage() {
  const [pix, setPix] = useState<PixDialogData | null>(null)
  const [page, setPage] = useState(2)
  const [showPw, setShowPw] = useState(false)

  return (
    <div className="ds">
      <Helmet>
        <title>Design system · Cantrus</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <BrandFonts />

      <header className="ds-hero">
        <div className="ds-hero__inner">
          <p className="ds-hero__kicker">
            <CantrusMark className="ds-hero__mark" />
            Cantrus · referência interna · v{__APP_VERSION__}
          </p>
          <h1 className="ds-hero__title">Design system</h1>
          <p className="ds-hero__lead">
            Tudo que uma tela nova precisa: cor, tipo, medida, componente e o jeito de falar. Os valores desta página
            são lidos ao vivo de <code>styles/brand.css</code> e <code>styles/tokens.scss</code>.
          </p>
        </div>
      </header>

      <div className="ds-layout">
        <nav className="ds-nav" aria-label="Seções do design system">
          <ol>
            {NAV.map(([id, label], i) => (
              <li key={id}><a href={`#${id}`}><span>{String(i + 1).padStart(2, '0')}</span>{label}</a></li>
            ))}
          </ol>
        </nav>

        <main className="ds-main">
          {/* ── 01 Fundamentos ── */}
          <Section id="fundamentos" n="01" title="Fundamentos" intro="O Cantrus fala em dois registros que dividem a mesma tinta navy. Antes de desenhar, decida em qual a tela está.">
            <div className="ds-registers">
              <article className="ds-register ds-register--brand">
                <h3>Marca</h3>
                <p className="ds-register__where">Landing, login e cadastro, portal do cliente, páginas públicas.</p>
                <ul>
                  <li>Tijolo encharcado como superfície, não como enfeite.</li>
                  <li>Archivo variável, larguras condensadas no display.</li>
                  <li>Tipo grande, ritmo longo, uma ideia por dobra.</li>
                  <li>Entrada coreografada permitida (0,5 a 1,1 s).</li>
                </ul>
              </article>
              <article className="ds-register ds-register--product">
                <h3>Produto</h3>
                <p className="ds-register__where">Tudo depois do login: painel, orçamentos, obras, financeiro.</p>
                <ul>
                  <li>Contido: neutros + navy em ação e seleção; tijolo só no “você está aqui”.</li>
                  <li>Archivo em largura normal; títulos de página condensados. Escala fixa em rem.</li>
                  <li>Densidade é virtude: tabelas cheias, rótulos curtos.</li>
                  <li>Movimento só para estado, 150 a 250 ms.</li>
                </ul>
              </article>
            </div>

            <Block title="Princípios">
              <ol className="ds-principles">
                <li><b>01</b><div><strong>Número é cidadão de primeira classe.</strong><p>Valores, quantidades e datas mandam no layout. Algarismos tabulares sempre.</p></div></li>
                <li><b>02</b><div><strong>Velocidade antes de cerimônia.</strong><p>Sem confirmação para ação de baixo risco, sem tour de boas-vindas. Toda tela já opera.</p></div></li>
                <li><b>03</b><div><strong>Profissional, não corporativo.</strong><p>Bonito o bastante para mostrar ao cliente, firme o bastante para o canteiro.</p></div></li>
                <li><b>04</b><div><strong>Cada papel vê o que é dele.</strong><p>Administração, Vendas e Financeiro têm telas pensadas para o trabalho de cada um.</p></div></li>
                <li><b>05</b><div><strong>Brasil primeiro.</strong><p>R$ 1.234,56, 11/10/2026, CPF e CNPJ são o padrão, não exceção.</p></div></li>
              </ol>
            </Block>
          </Section>

          {/* ── 02 Cor ── */}
          <Section id="cor" n="02" title="Cor" intro={<>Toda cor em OKLCH, neutros puxados para o azul da tinta. Clique no nome do token para copiar <code>var(--…)</code>.</>}>
            <Block title="Marca" note="Estratégia: encharcada. O tijolo É a superfície no topo das telas de marca; o resto é papel e concreto.">
              {BRAND_COLORS.map((g) => (
                <div key={g.group} className="ds-swatch-group">
                  <h4>{g.group}</h4>
                  <ul className="ds-swatches">{g.items.map((s) => <SwatchCard key={s.name} {...s} />)}</ul>
                </div>
              ))}
            </Block>

            <Block title="Produto" note="Estratégia: contida. Navy só em ação principal, seleção e foco. Status sempre com o fundo claro correspondente.">
              {PRODUCT_COLORS.map((g) => (
                <div key={g.group} className="ds-swatch-group">
                  <h4>{g.group}</h4>
                  <ul className="ds-swatches">{g.items.map((s) => <SwatchCard key={s.name} {...s} />)}</ul>
                </div>
              ))}
              <div className="ds-swatch-group">
                <h4>Neutros</h4>
                <ul className="ds-ramp">
                  {NEUTRALS.map((n) => (
                    <li key={n} style={{ background: `var(--color-neutral-${n})`, color: Number(n) >= 500 ? 'var(--color-surface)' : 'var(--color-neutral-900)' }}>
                      <b>{n}</b>
                      <CopyToken name={`--color-neutral-${n}`} />
                    </li>
                  ))}
                </ul>
              </div>
            </Block>

            <Block title="Gráficos" note="Categorias em ordem fixa, nunca em ciclo: tinta, tijolo, verde-água, âmbar, rosa, oliva. Da 7ª em diante tudo vira --chart-other. Paleta aprovada no validador de dataviz (faixa de luminosidade, croma, separação para daltonismo e 3:1 sobre a superfície). Previsto x realizado usa um tom só em duas intensidades.">
              <ul className="ds-chart">
                {CHARTS.map((c) => (
                  <li key={c}><span style={{ background: `var(${c})` }} /><CopyToken name={c} /></li>
                ))}
              </ul>
              <div className="ds-planreal">
                <div><span style={{ background: 'var(--chart-plan)', width: '82%' }} /><small>Previsto · --chart-plan</small></div>
                <div><span style={{ background: 'var(--chart-actual)', width: '64%' }} /><small>Realizado · --chart-actual</small></div>
              </div>
            </Block>

            <Block title="Contraste" note="Meta do produto: AAA (7:1) para texto corrido. Razões calculadas agora, no seu navegador.">
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Amostra</th><th>Tokens</th><th>Razão</th><th>Nível</th><th>Uso</th></tr></thead>
                  <tbody>
                    {BRAND_PAIRS.map(([fg, bg, note]) => <Pair key={fg + bg} fg={fg} bg={bg} note={note} />)}
                    {PRODUCT_PAIRS.map(([fg, bg, note]) => <Pair key={fg + bg} fg={fg} bg={bg} note={note} />)}
                  </tbody>
                </table>
              </div>
            </Block>
          </Section>

          {/* ── 03 Tipografia ── */}
          <Section id="tipografia" n="03" title="Tipografia" intro="Marca usa uma família só, Archivo variável, e tira o contraste da largura e do peso. Produto usa a fonte do sistema.">
            <Block title="Archivo · eixo de largura">
              <div className="ds-axis">
                {[62, 72, 100, 125].map((w) => (
                  <div key={w}>
                    <span style={{ fontVariationSettings: `'wdth' ${w}` }}>Achismo</span>
                    <small>wdth {w}{w === 62 ? ' · display' : w === 72 ? ' · títulos' : w === 100 ? ' · texto' : ' · não usar'}</small>
                  </div>
                ))}
              </div>
              <div className="ds-weights">
                {[400, 600, 700, 800, 860].map((w) => <span key={w} style={{ fontWeight: w }}>{w}</span>)}
              </div>
            </Block>

            <Block title="Escala da marca" note="Títulos fluidos com clamp(). Degraus de pelo menos 1,25x.">
              <ul className="ds-type">
                {BRAND_TYPE.map((t) => (
                  <li key={t.role}>
                    <div className="ds-type__meta"><strong>{t.role}</strong><code>{t.spec}</code></div>
                    <p style={t.style}>{t.sample}</p>
                  </li>
                ))}
              </ul>
            </Block>

            <Block title="Escala do produto" note="Archivo, rem fixo. O título de página é o único elemento condensado do app; o resto fica em largura 100. Estes cinco tamanhos bastam.">
              <ul className="ds-type ds-type--product">
                {PRODUCT_TYPE.map((t) => (
                  <li key={t.role}>
                    <div className="ds-type__meta"><strong>{t.role}</strong><code>{t.size} · {t.weight}</code></div>
                    <p style={{ fontSize: t.size, fontWeight: t.weight }}>{t.sample}</p>
                  </li>
                ))}
              </ul>
            </Block>

            <Block title="Números" note="font-variant-numeric: tabular-nums em todo valor que aparece em coluna. Valor alinhado à direita, rótulo à esquerda.">
              <table className="ds-money">
                <tbody>
                  <tr><td>Contrato com aditivo</td><td>R$ 486.200,00</td></tr>
                  <tr><td>Custo final</td><td>R$ 395.281,40</td></tr>
                  <tr className="is-over"><td>Estrutura (acima do previsto)</td><td>R$ 117.905,00</td></tr>
                  <tr className="is-total"><td>Lucro</td><td>R$ 90.918,60</td></tr>
                </tbody>
              </table>
            </Block>
          </Section>

          {/* ── 04 Espaço e forma ── */}
          <Section id="espaco" n="04" title="Espaço e forma" intro="Grade de 8px. Varie o espaço para criar ritmo: grupos apertados, separações generosas.">
            <Block title="Espaçamento">
              <ul className="ds-spaces">
                {SPACES.map((s) => <SpaceRow key={s} name={s} />)}
              </ul>
            </Block>

            <Block title="Raios">
              <div className="ds-radii">
                <div style={{ borderRadius: 2 }}><b>2px</b><small>barras</small></div>
                <div style={{ borderRadius: 4 }}><b>4px</b><small>produto</small></div>
                <div style={{ borderRadius: 6 }}><b>6px</b><small>controles de marca</small></div>
                <div style={{ borderRadius: 8 }}><b>8px</b><small>cartões</small></div>
                <div style={{ borderRadius: 999 }}><b>999</b><small>pills</small></div>
              </div>
            </Block>

            <Block title="Bordas e elevação" note="A marca é plana: separa com linha, não com sombra. Sombra só em camada que flutua (diálogo, toast).">
              <div className="ds-borders">
                <div className="ds-borders__line"><span />1px linha · divisória</div>
                <div className="ds-borders__rule"><span />2px tinta · abre lista ou total</div>
                <div className="ds-borders__dash"><span />2px tracejado · projeto, ainda não feito</div>
                <div className="ds-borders__shadow">Sombra de diálogo<br /><code>0 12px 40px rgb(15 23 42 / .25)</code></div>
              </div>
            </Block>

            <Block title="Larguras">
              <table className="ds-table ds-table--compact">
                <tbody>
                  <tr><td>Respiro lateral (marca)</td><td><code>clamp(16px, 5vw, 72px)</code></td></tr>
                  <tr><td>Coluna da landing</td><td><code>1240px</code></td></tr>
                  <tr><td>Coluna do portal</td><td><code>880px</code></td></tr>
                  <tr><td>Formulário de login</td><td><code>400px</code></td></tr>
                  <tr><td>Linha de texto</td><td><code>40 a 75ch</code></td></tr>
                  <tr><td>Menu lateral do app</td><td><code>var(--sidebar-width) · 240px</code></td></tr>
                  <tr><td>Alvo de toque mínimo</td><td><code>44px</code></td></tr>
                </tbody>
              </table>
            </Block>
          </Section>

          {/* ── 05 Motivos ── */}
          <Section id="motivos" n="05" title="Motivos da marca" intro="Poucos elementos, repetidos com intenção. Todos vêm da obra.">
            <Block title="Marca e logotipo" note="Um L sólido e cinco blocos menores em linha. Sobre papel em tijolo texto; sobre tijolo em âmbar; sobre tinta em tijolo. Componente: CantrusMark.">
              <div className="ds-logos">
                <div className="ds-logos__paper"><CantrusMark className="ds-logo-mark" /><span>Cantrus</span></div>
                <div className="ds-logos__brick"><CantrusMark className="ds-logo-mark" /><span>Cantrus</span></div>
                <div className="ds-logos__ink"><CantrusMark className="ds-logo-mark" /><span>Cantrus</span></div>
              </div>
            </Block>

            <div className="ds-motifs">
              <Block title="Juntas de tijolo" note="--brand-joints sobre --brand-brick. Assentamento em amarração, 7% de opacidade.">
                <div className="ds-tex ds-tex--joints" />
              </Block>
              <Block title="Prancheta" note="--brand-blueprint sobre --brand-concrete. Grade de 32px.">
                <div className="ds-tex ds-tex--blueprint" />
              </Block>
            </div>

            <Block title="Projeto × realizado" note="A metáfora central. Tracejado é o que foi orçado; sólido é o que foi feito. Meio preenchido é o que está em andamento. Use em etapas, barras e ilustrações.">
              <div className="ds-metaphor">
                <div><span className="ds-brick ds-brick--done" /><b>Feito</b><small>sólido</small></div>
                <div><span className="ds-brick ds-brick--doing" /><b>Em andamento</b><small>meio</small></div>
                <div><span className="ds-brick ds-brick--plan" /><b>Projeto</b><small>tracejado</small></div>
              </div>
              <div className="ds-courses" role="img" aria-label="Exemplo: 1 de 3 etapas concluída, 1 em andamento">
                <i className="is-done" /><i className="is-doing" /><i className="is-plan" />
              </div>
            </Block>

            <Block title="Risco do achismo" note="Âmbar riscando a palavra do problema. Uma vez por tela, no máximo.">
              <p className="ds-strike-demo">Pare de perder dinheiro no <span>achismo</span>.</p>
            </Block>
          </Section>

          {/* ── 06 Componentes ── */}
          <Section id="componentes" n="06" title="Componentes" intro={<>Primitivas de marca vêm prontas em <code>styles/brand.css</code> (classes <code>.b-*</code>). Telas de acesso usam <code>AuthLayout</code>, <code>AuthAlert</code> e <code>PasswordInput</code> de <code>features/auth</code>. Os componentes do produto abaixo são os reais, importados do app.</>}>
            <Block title="Botões da marca" note="52px de altura, raio 6, peso 700. Um botão tijolo por tela. Texto diz o que acontece: verbo + objeto.">
              <div className="ds-row">
                <button type="button" className="b-btn b-btn--brick">Começar o teste</button>
                <button type="button" className="b-btn b-btn--ink">Testar grátis</button>
                <button type="button" className="b-btn b-btn--ghost">Ver a obra subir</button>
                <button type="button" className="b-btn b-btn--brick b-btn--sm">Pequeno</button>
                <button type="button" className="b-btn b-btn--brick" disabled>Entrando…</button>
              </div>
              <div className="ds-row ds-row--brick">
                <button type="button" className="b-btn b-btn--light">Testar 7 dias grátis</button>
                <button type="button" className="b-btn b-btn--outline-light">Conversar no WhatsApp</button>
              </div>
              <pre className="ds-code">{'<button className="b-btn b-btn--brick">Começar o teste</button>'}</pre>
            </Block>

            <Block title="Botões do produto" note={<>Classes <code>.p-btn</code> em <code>components/ui.css</code>. 40px, raio 6, peso 700. No máximo um botão sólido por tela (a ação do cabeçalho ou o envio do formulário). Ações que se repetem por linha usam contorno pequeno (<code>.p-btn--secondary.p-btn--sm</code>); excluir na linha é <code>.p-btn--quiet-danger</code>, texto vermelho sem fundo.</>}>
              <div className="ds-row ds-row--product">
                <button type="button" className="p-btn p-btn--primary">Salvar orçamento</button>
                <button type="button" className="p-btn p-btn--secondary">Cancelar</button>
                <button type="button" className="p-btn p-btn--ghost">Ver todos</button>
                <button type="button" className="p-btn p-btn--danger">Excluir</button>
                <button type="button" className="p-btn p-btn--quiet-danger p-btn--sm">Excluir na linha</button>
                <button type="button" className="p-btn p-btn--primary p-btn--sm">Pequeno</button>
                <button type="button" className="p-btn p-btn--primary" disabled>Salvando…</button>
              </div>
              <div className="ds-row ds-row--product">
                <span className="p-badge">Rascunho</span>
                <span className="p-badge p-badge--info">Enviado</span>
                <span className="p-badge p-badge--ok">Aceito</span>
                <span className="p-badge p-badge--warn">Em análise</span>
                <span className="p-badge p-badge--danger">Rejeitado</span>
              </div>
              <pre className="ds-code">{'<Link to="/quotes/new" className="p-btn p-btn--primary">Novo orçamento</Link>'}</pre>
            </Block>

            <Block title="Campos" note="Rótulo visível sempre em cima, nunca só placeholder. Erro diz o que fazer, abaixo do campo.">
              <div className="ds-fields">
                <label className="b-field">
                  <span className="b-field__label">Nome da obra</span>
                  <input className="b-input" defaultValue="Casa Jardim Satélite" />
                </label>
                <label className="b-field">
                  <span className="b-field__label">CNPJ</span>
                  <input className="b-input" placeholder="00.000.000/0000-00" inputMode="numeric" />
                  <span className="b-field__hint">Só números; a máscara entra sozinha.</span>
                </label>
                <label className="b-field">
                  <span className="b-field__label">Email</span>
                  <input className="b-input" defaultValue="contato@obra" aria-invalid="true" aria-describedby="ds-err" />
                  <span className="b-field__error" id="ds-err">Falta o domínio. Exemplo: contato@obra.com.br</span>
                </label>
                <label className="b-field">
                  <span className="b-field__label">Plano</span>
                  <input className="b-input" defaultValue="Cantrus completo" disabled />
                </label>
                <div className="b-field">
                  <label className="b-field__label" htmlFor="ds-pw">Senha</label>
                  <div className="b-input-wrap">
                    <input id="ds-pw" className="b-input" type={showPw ? 'text' : 'password'} defaultValue="obra2026" />
                    <button type="button" className="b-input-wrap__btn" aria-label={showPw ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                    </button>
                  </div>
                </div>
                <label className="b-field">
                  <span className="b-field__label">Etapa</span>
                  <select className="b-input" defaultValue="Alvenaria">
                    <option>Fundação</option><option>Alvenaria</option><option>Cobertura</option>
                  </select>
                </label>
                <label className="b-field ds-fields__wide">
                  <span className="b-field__label">Diário de obra</span>
                  <textarea className="b-input" defaultValue="Alvenaria do 2º pavimento fechada. Amanhã começam as vergas." />
                </label>
              </div>
            </Block>

            <Block title="Alertas" note="Dentro do fluxo, perto do que causou. role=alert para erro, role=status para sucesso.">
              <div className="ds-stack">
                <p className="b-alert b-alert--ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>Cadastro feito. Entre com o email e a senha que você criou.</p>
                <p className="b-alert b-alert--error"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v6m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" /></svg>Email ou senha inválidos.</p>
                <p className="b-alert b-alert--wait"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" /></svg>Aditivo aguardando a decisão do cliente.</p>
              </div>
            </Block>

            <Block title="Pills de status" note="Cor nunca sozinha: a pill sempre tem o texto do estado.">
              <div className="ds-row">
                <span className="b-pill">Em aberto</span>
                <span className="b-pill b-pill--ok">Paga</span>
                <span className="b-pill b-pill--over">Vencida</span>
                <span className="b-pill b-pill--wait">Aguardando sua decisão</span>
                <span className="ds-row--brick-inline"><span className="b-pill b-pill--on-brick">Em andamento</span></span>
              </div>
              <table className="ds-table ds-table--compact">
                <tbody>
                  <tr><td><span className="b-pill b-pill--ok">ok</span></td><td>Paga, Concluída, Aceito, Aprovado pelo cliente, Entregue</td></tr>
                  <tr><td><span className="b-pill b-pill--over">over</span></td><td>Vencida, Recusado, Acima do previsto</td></tr>
                  <tr><td><span className="b-pill b-pill--wait">wait</span></td><td>Aguardando decisão, Pendente de aprovação</td></tr>
                  <tr><td><span className="b-pill">neutra</span></td><td>Em aberto, A fazer, Em planejamento, Pausada</td></tr>
                </tbody>
              </table>
            </Block>

            <Block title="Recibo e linha" note="Recibo para valor a pagar (borda superior indica estado). Linha para lista navegável; a linha inteira é o alvo.">
              <div className="ds-receipt-demo">
                <div className="ds-receipt is-over">
                  <div className="ds-receipt__head"><span>Parcela 2 de 6</span><span className="b-pill b-pill--over">Vencida</span></div>
                  <p className="ds-receipt__amount">R$ 20.000,00</p>
                  <p className="ds-receipt__meta">Vencimento 08/10/2026 · de R$ 48.620,00</p>
                  <button type="button" className="b-btn b-btn--brick b-btn--block" onClick={() => setPix(PIX_SAMPLE)}>Pagar com Pix</button>
                </div>
                <ul className="ds-rows">
                  <li><div><strong>Projeto arquitetônico rev. 2.pdf</strong><small>Projeto · 01/10/2026</small></div><span aria-hidden="true">↗</span></li>
                  <li><div><strong>Ampliação da garagem</strong><small>R$ 18.400,00 · +12 dias</small></div><span className="b-pill b-pill--wait">Aguardando</span></li>
                </ul>
              </div>
            </Block>

            <Block title="Componentes do produto (reais)" note="Importados de src/components. O botão Pagar com Pix acima abre o PixDialog de verdade.">
              <div className="ds-product">
                <div className="ds-product__cell">
                  <h4>Breadcrumb</h4>
                  <Breadcrumb items={[{ label: 'Obras', to: '/design-system' }, { label: 'Casa Jardim Satélite', to: '/design-system' }, { label: 'Custos' }]} />
                </div>
                <div className="ds-product__cell">
                  <h4>Tooltip</h4>
                  <Tooltip text="Margem projetada no fechamento"><span className="ds-pill-target">Passe o mouse</span></Tooltip>
                </div>
                <div className="ds-product__cell">
                  <h4>Paginação</h4>
                  <Pagination total={137} page={page} pageSize={20} onPageChange={setPage} />
                </div>
                <div className="ds-product__cell">
                  <h4>Carregando (skeleton)</h4>
                  <PageLoading />
                  <p>Valor isolado: <SkeletonText width={96} /></p>
                </div>
                <div className="ds-product__cell ds-product__cell--wide">
                  <h4>Estado vazio</h4>
                  <EmptyState
                    iconPath="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"
                    title="Nenhuma obra ainda"
                    description="Aprove um orçamento e a obra aparece aqui com as etapas do modelo."
                    action={<button type="button" className="p-btn p-btn--primary">Criar orçamento</button>}
                  />
                </div>
                <div className="ds-product__cell ds-product__cell--wide">
                  <h4>Toasts</h4>
                  <div className="ds-toasts">
                    {TOASTS.map(([type, d, msg]) => (
                      <div key={type} className={`toast toast--${type}`}>
                        <svg className="toast__icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        <span className="toast__msg">{msg}</span>
                      </div>
                    ))}
                  </div>
                  <p className="ds-muted">Fundo tinta, ícone na cor do estado, botão de fechar. A região é aria-live e fica sempre montada.</p>
                </div>
              </div>
            </Block>
          </Section>

          {/* ── 07 Movimento ── */}
          <Section id="movimento" n="07" title="Movimento" intro="Uma curva só: sai rápido, assenta devagar, como um bloco pousando na argamassa. Sem quique, sem elástico.">
            <Block title="Curva" note={<><code>--brand-ease: cubic-bezier(0.22, 1, 0.36, 1)</code>. Anime só transform e opacity.</>}>
              <svg className="ds-curve" viewBox="-8 -8 216 136" aria-hidden="true">
                <path d="M0 120h200M0 0v120" className="ds-curve__axis" />
                <path d="M0 120C44 0 72 0 200 0" className="ds-curve__line" />
              </svg>
            </Block>
            <div className="ds-motions">
              <Block title="Subir · 0,9 s" note="Entrada de títulos e blocos (marca)."><Replay className="ds-anim-rise"><span className="ds-anim-box">Pare de perder</span></Replay></Block>
              <Block title="Riscar · 0,7 s" note="O risco âmbar do achismo."><Replay className="ds-anim-strike"><span className="ds-strike-demo ds-strike-demo--sm"><span>achismo</span></span></Replay></Block>
              <Block title="Encher · 1,1 s" note="Barra de progresso chegando no valor."><Replay className="ds-anim-fill"><span className="ds-anim-bar"><i /></span></Replay></Block>
              <Block title="Assentar · 0,5 s + 14 ms/bloco" note="Tijolos da parede do login."><Replay className="ds-anim-lay">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</Replay></Block>
            </div>
            <table className="ds-table ds-table--compact">
              <tbody>
                <tr><td>Produto: hover, foco, troca de estado</td><td><code>150 a 250 ms</code></td></tr>
                <tr><td>Marca: entrada de página</td><td><code>0,5 a 1,1 s, escalonado 70 ms</code></td></tr>
                <tr><td>prefers-reduced-motion</td><td>Tudo desligado. Conteúdo aparece direto no estado final.</td></tr>
              </tbody>
            </table>
          </Section>

          {/* ── 08 Voz ── */}
          <Section id="voz" n="08" title="Voz e texto" intro="Um colega competente que conhece obra. Fala de dinheiro sem rodeio, nunca dá sermão.">
            <div className="ds-dodont">
              <div className="ds-do"><h4>Assim</h4><ul>
                <li>Estrutura passou 4,9% do previsto.</li>
                <li>Começar o teste</li>
                <li>Falta o domínio. Exemplo: contato@obra.com.br</li>
                <li>Combine o pagamento com a Construtora Andrade.</li>
              </ul></div>
              <div className="ds-dont"><h4>Assim não</h4><ul>
                <li>Ops! Parece que algo deu errado com seu orçamento 😕</li>
                <li>Clique aqui</li>
                <li>Email inválido</li>
                <li>Revolucione a gestão da sua construtora com IA</li>
              </ul></div>
            </div>
            <table className="ds-table ds-table--compact">
              <tbody>
                <tr><td>Travessão (—)</td><td>Não usar. Vírgula, dois-pontos, ponto ou parênteses.</td></tr>
                <tr><td>Moeda</td><td><code>R$ 1.234,56</code> · Intl.NumberFormat('pt-BR', BRL)</td></tr>
                <tr><td>Data</td><td><code>11/10/2026</code>; hora <code>14:32</code>; mês <code>Setembro 2026</code></td></tr>
                <tr><td>Documentos</td><td>CPF <code>000.000.000-00</code> · CNPJ <code>00.000.000/0000-00</code></td></tr>
                <tr><td>Botões</td><td>Verbo + objeto: Salvar orçamento, Gerar link, Pagar com Pix.</td></tr>
                <tr><td>Erros</td><td>O que houve + o que fazer. Sem culpar a pessoa.</td></tr>
                <tr><td>Maiúsculas</td><td>Só na primeira palavra e em nomes próprios. Nada de CAIXA ALTA em texto.</td></tr>
              </tbody>
            </table>
          </Section>

          {/* ── 09 Acessibilidade ── */}
          <Section id="acessibilidade" n="09" title="Acessibilidade" intro="Meta AAA. O público usa notebook antigo, tela suja e luz ruim de escritório de obra.">
            <ul className="ds-a11y">
              <li><strong>Contraste 7:1</strong> para texto corrido. A tabela de contraste acima mostra o que passa.</li>
              <li><strong>Foco visível</strong>: anel de 3px em tinta (âmbar sobre tijolo), afastado 3px. Teste com Tab: <button type="button" className="b-btn b-btn--ghost b-btn--sm">Foco aqui</button></li>
              <li><strong>Alvo de 44px</strong> no mínimo para tudo que se toca.</li>
              <li><strong>Rótulo de verdade</strong> em todo campo. Botão só com ícone leva aria-label.</li>
              <li><strong>Estado em texto</strong>, nunca só em cor.</li>
              <li><strong>Movimento reduzido</strong> respeitado em toda animação.</li>
              <li><strong>Teclado</strong>: diálogos com &lt;dialog&gt; nativo (foco preso e Esc de graça).</li>
            </ul>
          </Section>

          {/* ── 10 Débito ── */}
          <Section id="debito" n="10" title="Débito conhecido" intro="O que ainda não segue este sistema. Corrija quando tocar no arquivo.">
            <Block title="Em aberto">
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Item</th><th>Situação</th><th>Correção</th></tr></thead>
                  <tbody>
                    {DEBT.map(([item, now, fix]) => (
                      <tr key={item}><td><strong>{item}</strong></td><td>{now}</td><td>{fix}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Block>
            <Block title="Resolvido em 11/10/2026" note="Não reintroduza.">
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Item</th><th>O que mudou</th></tr></thead>
                  <tbody>
                    {RESOLVED.map(([item, change]) => (
                      <tr key={item}><td><strong>{item}</strong></td><td>{change}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Block>
          </Section>
        </main>
      </div>

      <footer className="ds-footer">
        <CantrusMark className="ds-footer__mark" />
        Página interna, fora do menu e dos buscadores. Endereço: /design-system
      </footer>

      <PixDialog pix={pix} onClose={() => setPix(null)} />
    </div>
  )
}

function SpaceRow({ name }: { name: string }) {
  const value = useToken(name)
  return (
    <li>
      <CopyToken name={name} />
      <span className="ds-spaces__bar" style={{ width: `var(${name})` }} />
      <code>{value}</code>
    </li>
  )
}
