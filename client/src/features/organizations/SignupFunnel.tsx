import { useState } from 'react'
import { useSignupFunnel } from './hooks'
import type { FunnelCounts } from './types'

const columns: [keyof FunnelCounts, string][] = [
  ['signups', 'Cadastros'], ['trialStarted', 'Iniciou o teste'], ['firstWork', 'Criou obra'], ['firstQuote', 'Criou orçamento'],
  ['sentQuote', 'Enviou ao cliente'], ['secondUser', 'Tem 2º usuário'], ['paying', 'Pagando hoje'],
]

export function SignupFunnel() {
  const [days, setDays] = useState(30)
  const { data, isError } = useSignupFunnel(days)
  const cell: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left' }
  return (
    <section aria-label="Funil de cadastros" style={{ marginBottom: 'var(--space-3)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
        <h2 style={{ fontSize: '1.125rem', margin: 0 }}>Cadastros por origem</h2>
        <label style={{ fontSize: '0.875rem' }}>Período{' '}
          <select value={days} onChange={event => setDays(Number(event.target.value))}>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
            <option value={365}>Últimos 12 meses</option>
          </select>
        </label>
      </div>
      {isError ? <p role="alert">Não foi possível carregar o funil.</p> : !data ? <p role="status">Carregando…</p> : !data.total.signups ? <p>Nenhum cadastro pelo site neste período.</p> : (
        <div style={{ background: 'var(--color-surface)', borderRadius: 8, border: '1px solid var(--color-neutral-300)', overflow: 'hidden' }}>
          <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'var(--color-primary-bg)' }}>
                <th style={{ ...cell, color: 'var(--color-primary)' }}>Origem</th>
                {columns.map(([key, label]) => <th key={key} style={{ ...cell, color: 'var(--color-primary)' }}>{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...data.sources, { source: 'Total', ...data.total }].map((row, index) => (
                <tr key={`${index}-${row.source}`} style={{ borderTop: '1px solid var(--color-neutral-300)', fontWeight: index === data.sources.length ? 700 : 400 }}>
                  <td data-label="Origem" data-mobile-title style={cell}>{row.source}</td>
                  {columns.map(([key, label]) => <td key={key} data-label={label} style={cell}>{row[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
