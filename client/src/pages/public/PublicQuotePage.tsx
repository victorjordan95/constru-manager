import { useState, useEffect } from 'react'
import { useParams } from '@tanstack/react-router'
import { publicApi } from '@/lib/publicApi'
import { formatCurrency } from '@/lib/format'

// ── Typography scale (4 levels) ────────────────────────────────────────────
const FS_META    = '0.75rem'   // labels, eyebrows, footer
const FS_BODY    = '0.875rem'  // table cells, clauses, greeting, meta
const FS_SUB     = '1rem'      // section headers, accept button
const FS_DISPLAY = '1.5rem'    // quote number

interface PublicQuoteItem {
  id: string
  quantity: number
  unitPrice: number
  lineTotal: number
  productId: string | null
  kitId: string | null
  product: { id: string; name: string; unit: string | null } | null
  kit: { id: string; name: string } | null
}

interface PublicQuoteSection {
  id: string
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: PublicQuoteItem[]
}

interface PublicQuoteVersion {
  id: string
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: PublicQuoteItem[]
  sections: PublicQuoteSection[]
}

interface PublicQuote {
  id: string
  quoteNumber: number
  name: string | null
  status: string
  createdAt: string
  customClausesText: string | null
  client: { id: string; name: string }
  organization: { id: string; name: string; logoUrl: string | null; address: string | null; email: string | null; phone: string | null } | null
  activeVersion: PublicQuoteVersion | null
  selectedClauses: Array<{
    id: string
    order: number
    clause: { id: string; title: string; body: string; order: number }
  }>
}

const mobileCSS = `
  @media (max-width: 600px) {
    .pq-outer { padding: 0 !important; background: #fff !important; }
    .pq-doc {
      max-width: 100% !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      padding: 20px 16px 24px !important;
    }
    .pq-header { flex-direction: column !important; align-items: flex-start !important; gap: 10px !important; }
    .pq-header-logo { flex: unset !important; }
    .pq-header-info { text-align: left !important; font-size: 0.875rem !important; }
    .pq-header-info-name { font-size: 1rem !important; }
    .pq-meta { flex-direction: row !important; align-items: center !important; }
    .pq-quote-number { font-size: 1.5rem !important; }
    .pq-greeting { font-size: 0.875rem !important; padding: 8px 12px !important; }
    .pq-table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 0 -2px; }
    .pq-table-scroll table { min-width: 420px; }
    .pq-section-footer { font-size: 0.875rem !important; gap: 8px !important; flex-wrap: wrap !important; }
    .pq-totals-wrap { justify-content: stretch !important; }
    .pq-totals { width: 100% !important; }
    .pq-accept-area { padding: 16px 0 8px !important; }
    .pq-accept-btn { width: 100% !important; padding: 15px 16px !important; font-size: 1rem !important; border-radius: 8px !important; max-width: 100% !important; }
    .pq-accepted-box { display: block !important; width: 100% !important; box-sizing: border-box !important; }
    .pq-clauses-body { padding: 12px 14px !important; }
    .pq-confirm-btns { flex-direction: column !important; }
    .pq-confirm-btns button { width: 100% !important; justify-content: center !important; }
  }
  @keyframes shimmer {
    0%   { background-position: -400px 0; }
    100% { background-position:  400px 0; }
  }
  .pq-skeleton {
    background: linear-gradient(90deg, #e5e7eb 25%, #f3f4f6 50%, #e5e7eb 75%);
    background-size: 800px 100%;
    animation: shimmer 1.4s infinite linear;
    border-radius: 4px;
  }
`

export function PublicQuotePage() {
  const params = useParams({ strict: false }) as { token: string }
  const [quote, setQuote] = useState<PublicQuote | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [acceptError, setAcceptError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  useEffect(() => {
    publicApi
      .get<PublicQuote>(`/public/quotes/${params.token}`)
      .then((res) => {
        setQuote(res.data)
        if (res.data.status === 'CLIENT_ACCEPTED' || res.data.status === 'ACCEPTED') {
          setAccepted(true)
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false))
  }, [params.token])

  async function handleAccept() {
    setAccepting(true)
    setAcceptError(null)
    try {
      await publicApi.post(`/public/quotes/${params.token}/accept`)
      setAccepted(true)
    } catch {
      setAcceptError('Não foi possível confirmar o aceite. Tente novamente.')
    } finally {
      setAccepting(false)
    }
  }

  if (loading) {
    return (
      <div className="pq-outer" style={outerStyle}>
        <style>{mobileCSS}</style>
        <div className="pq-doc" style={documentStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
            <div className="pq-skeleton" style={{ width: 140, height: 36 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
              <div className="pq-skeleton" style={{ width: 80, height: 12 }} />
              <div className="pq-skeleton" style={{ width: 120, height: 12 }} />
            </div>
          </div>
          <div style={{ height: 2, background: 'var(--color-doc-border)', marginBottom: 20 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="pq-skeleton" style={{ width: 80, height: 11 }} />
              <div className="pq-skeleton" style={{ width: 160, height: 13 }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
              <div className="pq-skeleton" style={{ width: 60, height: 11 }} />
              <div className="pq-skeleton" style={{ width: 80, height: 24 }} />
            </div>
          </div>
          {[100, 80, 90, 70].map((w, i) => (
            <div key={i} className="pq-skeleton" style={{ width: `${w}%`, height: 14, marginBottom: 12 }} />
          ))}
        </div>
      </div>
    )
  }

  if (notFound || !quote) {
    return (
      <div className="pq-outer" style={outerStyle}>
        <style>{mobileCSS}</style>
        <div className="pq-doc" style={documentStyle}>
          <div style={{ textAlign: 'center', padding: '32px 0 16px' }}>
            <svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="var(--color-doc-border)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 12, display: 'block', margin: '0 auto 12px' }} aria-hidden>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="9" y1="13" x2="15" y2="13" />
            </svg>
            <p style={{ fontSize: FS_SUB, fontWeight: 700, color: 'var(--color-doc-heading)', margin: '0 0 8px' }}>
              Orçamento não encontrado
            </p>
            <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', lineHeight: 1.6, margin: 0 }}>
              Este link não é válido ou o orçamento foi removido.
              <br />
              Se você recebeu este link por engano, entre em contato com o contratante.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const isMultiSection = (quote.activeVersion?.sections.length ?? 0) > 0
  const isExpiredOrRejected = quote.status === 'REJECTED' || quote.status === 'EXPIRED'
  const org = quote.organization
  const hasClauses = quote.selectedClauses.length > 0 || Boolean(quote.customClausesText?.trim())

  return (
    <>
      <style>{mobileCSS}</style>
      <div className="pq-outer" style={outerStyle}>
        <div className="pq-doc" style={documentStyle}>

          {/* ── Cabeçalho da empresa ── */}
          <div className="pq-header" style={headerStyle}>
            <div className="pq-header-logo" style={{ flex: 1 }}>
              {org?.logoUrl ? (
                <img
                  src={org.logoUrl}
                  alt={org.name}
                  style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain', display: 'block', marginBottom: 4 }}
                />
              ) : (
                <div style={{ fontSize: FS_DISPLAY, fontWeight: 800, color: 'var(--color-doc-heading)', letterSpacing: '-0.5px' }}>
                  {org?.name ?? 'Constru Manager'}
                </div>
              )}
            </div>
            {org && (
              <div className="pq-header-info" style={{ textAlign: 'right', fontSize: FS_META, color: 'var(--color-doc-muted)', lineHeight: 1.7 }}>
                {org.logoUrl && (
                  <div className="pq-header-info-name" style={{ fontSize: FS_SUB, fontWeight: 700, color: 'var(--color-doc-heading)', marginBottom: 2 }}>{org.name}</div>
                )}
                {org.address && <div>{org.address}</div>}
                {org.email && <div>{org.email}</div>}
                {org.phone && <div>{org.phone}</div>}
              </div>
            )}
          </div>

          {/* ── Linha divisória ── */}
          <div style={{ height: 2, background: 'var(--color-doc-heading)', margin: '0 0 20px' }} />

          {/* ── Metadados ── */}
          <div className="pq-meta" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
            <div>
              <div style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', marginBottom: 2 }}>
                Data: {new Date(quote.createdAt).toLocaleDateString('pt-BR')}
              </div>
              <div style={{ fontSize: FS_BODY, color: 'var(--color-doc-body)' }}>
                <span style={{ fontWeight: 600 }}>Cliente:</span> {quote.client.name}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: FS_META, color: 'var(--color-doc-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
                Orçamento
              </div>
              <div className="pq-quote-number" style={{ fontSize: FS_DISPLAY, fontWeight: 800, color: 'var(--color-doc-heading)', lineHeight: 1 }}>
                Nº {quote.quoteNumber}
              </div>
            </div>
          </div>

          {/* ── Saudação ── */}
          <div className="pq-greeting" style={{ background: 'var(--color-primary-bg)', border: '1px solid var(--color-primary-light)', borderRadius: 6, padding: '10px 16px', marginBottom: 24, fontSize: FS_BODY, color: 'var(--color-doc-body)' }}>
            Olá, <strong>{quote.client.name}</strong>. Segue o orçamento referente a{' '}
            <strong>{quote.name ?? 'sua solicitação'}</strong> para sua análise.
          </div>

          {/* ── Tabela de itens ── */}
          {quote.activeVersion && (
            <div style={{ marginBottom: 24 }}>
              {isMultiSection
                ? quote.activeVersion.sections.map((section) => (
                    <div key={section.id} style={{ marginBottom: 16 }}>
                      <div style={sectionHeaderStyle}>{section.name.toUpperCase()}</div>
                      <div className="pq-table-scroll">
                        <ItemTable items={section.items} />
                      </div>
                      <div className="pq-section-footer" style={sectionFooterStyle}>
                        {section.laborCost > 0 && (
                          <span style={{ color: 'var(--color-doc-muted)', marginRight: 16 }}>
                            M.O.: {formatCurrency(section.laborCost)}
                          </span>
                        )}
                        <span style={{ fontWeight: 700, color: 'var(--color-doc-heading)' }}>
                          Subtotal: {formatCurrency(section.subtotal)}
                        </span>
                      </div>
                    </div>
                  ))
                : (
                  <div>
                    <div style={sectionHeaderStyle}>ITENS DO ORÇAMENTO</div>
                    <div className="pq-table-scroll">
                      <ItemTable items={quote.activeVersion.items} />
                    </div>
                  </div>
                )
              }

              {/* Totais */}
              <div className="pq-totals-wrap" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                <div className="pq-totals" style={{ width: 260 }}>
                  {!isMultiSection && quote.activeVersion.subtotal !== quote.activeVersion.total && (
                    <TotalsRow label="Subtotal" value={formatCurrency(quote.activeVersion.subtotal)} />
                  )}
                  {quote.activeVersion.laborCost > 0 && (
                    <TotalsRow label="Mão de obra" value={`+ ${formatCurrency(quote.activeVersion.laborCost)}`} />
                  )}
                  {quote.activeVersion.discount > 0 && (
                    <TotalsRow label="Desconto" value={`- ${formatCurrency(quote.activeVersion.discount)}`} />
                  )}
                  <div style={{ borderTop: '2px solid var(--color-doc-heading)', marginTop: 6, paddingTop: 6, display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: FS_SUB, color: 'var(--color-doc-heading)' }}>
                    <span>TOTAL</span>
                    <span>{formatCurrency(quote.activeVersion.total)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Cláusulas ── */}
          {hasClauses && (
            <div style={{ marginBottom: 24 }}>
              <div style={sectionHeaderStyle}>CLÁUSULAS E CONDIÇÕES</div>
              <div className="pq-clauses-body" style={{ border: '1px solid var(--color-doc-border)', borderTop: 'none', borderRadius: '0 0 6px 6px', padding: '16px 20px' }}>
                {quote.selectedClauses.length > 0 && (
                  <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {[...quote.selectedClauses]
                      .sort((a, b) => a.clause.order - b.clause.order)
                      .map((sc) => (
                        <li key={sc.id}>
                          <div style={{ fontSize: FS_BODY, fontWeight: 700, color: 'var(--color-doc-heading)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 3 }}>
                            {sc.clause.order}. {sc.clause.title}
                          </div>
                          <p style={{ margin: 0, fontSize: FS_BODY, color: 'var(--color-doc-body)', lineHeight: 1.6 }}>
                            {sc.clause.body}
                          </p>
                        </li>
                      ))}
                  </ol>
                )}
                {quote.customClausesText?.trim() && (
                  <div style={{ borderTop: quote.selectedClauses.length > 0 ? '1px solid var(--color-doc-border)' : undefined, paddingTop: quote.selectedClauses.length > 0 ? 12 : 0, marginTop: quote.selectedClauses.length > 0 ? 12 : 0 }}>
                    <div style={{ fontSize: FS_BODY, fontWeight: 700, color: 'var(--color-doc-heading)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 8 }}>
                      Disposições Adicionais
                    </div>
                    <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {quote.customClausesText
                        .split('\n')
                        .filter((line) => line.trim())
                        .map((line, i) => (
                          <li key={i} style={{ fontSize: FS_BODY, color: 'var(--color-doc-body)', lineHeight: 1.6 }}>
                            {line.trim()}
                          </li>
                        ))}
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Botão de aceite ── */}
          <div className="pq-accept-area" style={{ textAlign: 'center', padding: '20px 0 8px' }}>
            {accepted ? (
              <div className="pq-accepted-box" style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', borderRadius: 8, padding: '20px 32px', display: 'inline-block' }}>
                <p style={{ fontSize: FS_SUB, fontWeight: 700, color: 'var(--color-success)', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Orçamento aceito!
                </p>
                <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', margin: '6px 0 0' }}>
                  Sua confirmação foi registrada. Em breve entraremos em contato.
                </p>
              </div>
            ) : isExpiredOrRejected ? (
              <div style={{ textAlign: 'center' }}>
                <p style={{ color: 'var(--color-doc-muted)', fontSize: FS_BODY, margin: '0 0 8px' }}>
                  Este orçamento não está disponível para aceite.
                </p>
                {(org?.phone || org?.email) && (
                  <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', margin: 0 }}>
                    Dúvidas?{' '}
                    {org?.phone && <strong style={{ color: 'var(--color-doc-body)' }}>{org.phone}</strong>}
                    {org?.phone && org?.email && ' · '}
                    {org?.email && <strong style={{ color: 'var(--color-doc-body)' }}>{org.email}</strong>}
                  </p>
                )}
              </div>
            ) : (
              <>
                {acceptError && (
                  <p style={{ color: 'var(--color-danger)', fontSize: FS_BODY, marginBottom: 12 }}>{acceptError}</p>
                )}
                {isConfirming ? (
                  <div style={{
                    border: '1px solid var(--color-doc-border)',
                    borderRadius: 8,
                    padding: '20px 24px',
                    background: 'var(--color-primary-bg)',
                    maxWidth: 400,
                    margin: '0 auto',
                    textAlign: 'left',
                  }}>
                    <p style={{ fontWeight: 700, fontSize: FS_SUB, color: 'var(--color-doc-heading)', margin: '0 0 4px' }}>
                      Confirmar aceite
                    </p>
                    <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-body)', margin: '0 0 16px', lineHeight: 1.5 }}>
                      <strong>{quote.name ?? 'Orçamento'}</strong>
                      {quote.activeVersion && (
                        <>: <strong>{formatCurrency(quote.activeVersion.total)}</strong></>
                      )}
                      <br />
                      Ao confirmar, registramos seu aceite e notificamos o contratante.
                    </p>
                    <div className="pq-confirm-btns" style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setIsConfirming(false)}
                        style={{
                          background: 'none',
                          border: '1px solid var(--color-doc-border)',
                          borderRadius: 6,
                          padding: '9px 20px',
                          fontSize: FS_BODY,
                          cursor: 'pointer',
                          color: 'var(--color-doc-muted)',
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        className="pq-accept-btn"
                        onClick={() => void handleAccept()}
                        disabled={accepting}
                        style={{
                          background: 'var(--color-success)',
                          color: 'var(--color-surface)',
                          border: 'none',
                          borderRadius: 6,
                          padding: '9px 20px',
                          fontSize: FS_BODY,
                          fontWeight: 700,
                          cursor: accepting ? 'wait' : 'pointer',
                          letterSpacing: '0.02em',
                          opacity: accepting ? 0.7 : 1,
                        }}
                      >
                        {accepting ? 'Confirmando...' : 'Confirmar aceite →'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="pq-accept-btn"
                    onClick={() => setIsConfirming(true)}
                    style={{
                      background: 'var(--color-success)',
                      color: 'var(--color-surface)',
                      border: 'none',
                      borderRadius: 6,
                      padding: '12px 36px',
                      fontSize: FS_SUB,
                      fontWeight: 700,
                      cursor: 'pointer',
                      letterSpacing: '0.02em',
                    }}
                  >
                    Aceitar este orçamento
                  </button>
                )}
              </>
            )}
          </div>

          {/* ── Rodapé / Branding ── */}
          <div style={footerStyle}>
            <div style={{ width: '100%', height: 1, background: 'var(--color-doc-border)', marginBottom: 16 }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <div style={{ width: 18, height: 18, background: 'var(--color-doc-heading)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ color: 'var(--color-surface)', fontWeight: 800, lineHeight: 1 }}>C</span>
              </div>
              <span style={{ fontSize: FS_META, color: 'var(--color-doc-faint)' }}>
                Gerado pelo{' '}
                <a
                  href="https://constru-manager-theta.vercel.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-doc-heading)', textDecoration: 'none' }}
                >
                  Cantrus
                </a>
              </span>
            </div>
          </div>

        </div>
      </div>
    </>
  )
}

const outerStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: 'var(--color-neutral-100)',
  padding: '32px 16px 48px',
  fontFamily: "'Inter', system-ui, sans-serif",
}

const documentStyle: React.CSSProperties = {
  maxWidth: 760,
  margin: '0 auto',
  background: 'var(--color-surface)',
  borderRadius: 10,
  boxShadow: '0 4px 24px rgba(0,0,0,0.08), 0 1px 4px rgba(0,0,0,0.04)',
  padding: '32px 36px 28px',
}

const headerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  marginBottom: 20,
  gap: 16,
}

const sectionHeaderStyle: React.CSSProperties = {
  background: 'var(--color-doc-heading)',
  color: 'var(--color-surface)',
  fontSize: FS_META,
  fontWeight: 700,
  letterSpacing: '0.06em',
  padding: '7px 14px',
  borderRadius: '6px 6px 0 0',
}

const sectionFooterStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  alignItems: 'center',
  padding: '7px 14px',
  background: 'var(--color-primary-bg)',
  border: '1px solid var(--color-doc-border)',
  borderTop: 'none',
  fontSize: FS_BODY,
  borderRadius: '0 0 6px 6px',
}

const footerStyle: React.CSSProperties = {
  marginTop: 32,
  textAlign: 'center',
}

function TotalsRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: FS_BODY, color: 'var(--color-doc-muted)', paddingBottom: 4 }}>
      <span>{label}:</span>
      <span>{value}</span>
    </div>
  )
}

function ItemTable({ items }: { items: PublicQuoteItem[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: FS_BODY, border: '1px solid var(--color-doc-border)', borderTop: 'none' }}>
      <thead>
        <tr style={{ background: 'var(--color-doc-heading)' }}>
          <th style={thStyle('left', 30)}>#</th>
          <th style={thStyle('left')}>Descrição</th>
          <th style={thStyle('right', 52)}>Qtd</th>
          <th style={thStyle('right', 80)}>Unit.</th>
          <th style={thStyle('right', 90)}>Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, i) => {
          const name = item.product
            ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
            : item.kit?.name ?? '—'
          return (
            <tr key={item.id} style={{ background: i % 2 === 0 ? 'var(--color-surface)' : 'var(--color-doc-row-alt)', borderTop: '1px solid var(--color-doc-border)' }}>
              <td style={{ padding: '7px 14px', color: 'var(--color-doc-faint)' }}>{i + 1}</td>
              <td style={{ padding: '7px 14px', color: 'var(--color-doc-body)' }}>
                {name}
                </td>
              <td style={{ padding: '7px 14px', textAlign: 'right', color: 'var(--color-doc-body)' }}>{item.quantity}</td>
              <td style={{ padding: '7px 14px', textAlign: 'right', color: 'var(--color-doc-body)' }}>{formatCurrency(item.unitPrice)}</td>
              <td style={{ padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--color-doc-heading)' }}>{formatCurrency(item.lineTotal)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function thStyle(align: 'left' | 'right', width?: number): React.CSSProperties {
  return {
    background: 'var(--color-doc-heading)',
    color: 'var(--color-surface)',
    padding: '6px 14px',
    textAlign: align,
    fontWeight: 600,
    fontSize: FS_META,
    letterSpacing: '0.04em',
    ...(width ? { width } : {}),
  }
}
