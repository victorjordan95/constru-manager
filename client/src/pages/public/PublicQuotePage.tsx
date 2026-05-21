import { useState, useEffect } from 'react'
import { useParams } from '@tanstack/react-router'
import { publicApi } from '@/lib/publicApi'
import { formatCurrency } from '@/lib/format'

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
  activeVersion: PublicQuoteVersion | null
  selectedClauses: Array<{
    id: string
    order: number
    clause: { id: string; title: string; body: string; order: number }
  }>
}

export function PublicQuotePage() {
  const params = useParams({ strict: false }) as { token: string }
  const [quote, setQuote] = useState<PublicQuote | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [acceptError, setAcceptError] = useState<string | null>(null)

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
      <div style={pageStyle}>
        <p style={{ color: '#6b7280' }}>Carregando orçamento...</p>
      </div>
    )
  }

  if (notFound || !quote) {
    return (
      <div style={pageStyle}>
        <p style={{ color: '#dc2626' }}>Orçamento não encontrado ou link inválido.</p>
      </div>
    )
  }

  const isMultiSection = (quote.activeVersion?.sections.length ?? 0) > 0
  const isExpiredOrRejected = quote.status === 'REJECTED' || quote.status === 'EXPIRED'

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div style={{ marginBottom: 24 }}>
          <p style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: 4 }}>
            Orçamento #{quote.quoteNumber} · {new Date(quote.createdAt).toLocaleDateString('pt-BR')}
          </p>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 4px' }}>
            {quote.name ?? quote.client.name}
          </h1>
          <p style={{ fontSize: '0.95rem', color: '#374151' }}>
            Olá, <strong>{quote.client.name}</strong>. Segue seu orçamento para análise.
          </p>
        </div>

        {quote.activeVersion && (
          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', marginBottom: 24 }}>
            {isMultiSection
              ? quote.activeVersion.sections.map((section) => (
                  <div key={section.id}>
                    <div style={{ background: '#1e3a5f', color: '#fff', padding: '8px 16px', fontWeight: 600, fontSize: '0.875rem' }}>
                      {section.name}
                    </div>
                    <ItemTable items={section.items} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 16px', background: '#f9fafb', fontSize: '0.875rem', borderTop: '1px solid #e5e7eb' }}>
                      {section.laborCost > 0 && (
                        <span style={{ color: '#6b7280', marginRight: 12 }}>
                          M.O.: {formatCurrency(section.laborCost)} ·{' '}
                        </span>
                      )}
                      <strong>Subtotal: {formatCurrency(section.subtotal)}</strong>
                    </div>
                  </div>
                ))
              : <ItemTable items={quote.activeVersion.items} />
            }
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 16px', background: '#f3f4f6', borderTop: '2px solid #e5e7eb', fontWeight: 700, fontSize: '1rem' }}>
              Total: {formatCurrency(quote.activeVersion.total)}
            </div>
          </div>
        )}

        {quote.selectedClauses.length > 0 && (
          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '16px 20px', marginBottom: 24 }}>
            <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
              Cláusulas
            </h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[...quote.selectedClauses]
                .sort((a, b) => a.clause.order - b.clause.order)
                .map((sc) => (
                  <li key={sc.id} style={{ fontSize: '0.875rem', color: '#374151' }}>
                    <span style={{ fontWeight: 700 }}>{sc.clause.title}</span>
                    <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#6b7280', lineHeight: 1.5 }}>
                      {sc.clause.body}
                    </p>
                  </li>
                ))}
            </ol>
          </div>
        )}

        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          {accepted ? (
            <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '20px 32px', display: 'inline-block' }}>
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: '#16a34a', margin: 0 }}>
                ✓ Orçamento aceito!
              </p>
              <p style={{ fontSize: '0.875rem', color: '#4b5563', marginTop: 6 }}>
                Sua confirmação foi registrada. Em breve entraremos em contato.
              </p>
            </div>
          ) : isExpiredOrRejected ? (
            <p style={{ color: '#6b7280', fontSize: '0.95rem' }}>
              Este orçamento não está mais disponível para aceite.
            </p>
          ) : (
            <>
              {acceptError && (
                <p style={{ color: '#dc2626', fontSize: '0.875rem', marginBottom: 12 }}>{acceptError}</p>
              )}
              <button
                onClick={() => void handleAccept()}
                disabled={accepting}
                style={{
                  background: accepting ? '#86efac' : '#16a34a',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '12px 32px',
                  fontSize: '1rem',
                  fontWeight: 700,
                  cursor: accepting ? 'not-allowed' : 'pointer',
                }}
              >
                {accepting ? 'Confirmando...' : 'Aceitar este orçamento'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#f9fafb',
  padding: '40px 20px',
  fontFamily: 'system-ui, sans-serif',
}

function ItemTable({ items }: { items: PublicQuoteItem[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
      <thead>
        <tr style={{ background: '#f9fafb' }}>
          <th style={{ textAlign: 'left', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Item</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Qtd</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Unit.</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} style={{ borderTop: '1px solid #e5e7eb' }}>
            <td style={{ padding: '6px 16px' }}>
              {item.product
                ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                : item.kit?.name ?? '—'}
              {item.kit && <span style={{ fontSize: '0.75rem', color: '#6b7280', marginLeft: 4 }}>[kit]</span>}
            </td>
            <td style={{ padding: '6px 16px', textAlign: 'right' }}>{item.quantity}</td>
            <td style={{ padding: '6px 16px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
            <td style={{ padding: '6px 16px', textAlign: 'right', fontWeight: 600 }}>{formatCurrency(item.lineTotal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
