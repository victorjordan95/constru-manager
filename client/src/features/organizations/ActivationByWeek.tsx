import { useState } from 'react'
import { useActivation } from './hooks'
import type { ActivationCohort } from './types'

type CountKey = 'signups' | 'firstWork' | 'sentQuote' | 'secondUser' | 'paying'
const steps: [CountKey, string][] = [
  ['signups', 'Cadastros'], ['firstWork', '1ª obra'], ['sentQuote', '1º orçamento enviado'],
  ['secondUser', '2º usuário'], ['paying', 'Pagando hoje'],
]

const pct = (part: number, total: number) => (total ? ` (${Math.round((part / total) * 100)}%)` : '')
const hours = (value: number | null) => (value === null ? '—' : `${value} h`)
const shortDate = (iso: string) => { const [, m, d] = iso.split('-'); return `${d}/${m}` }

export function ActivationByWeek() {
  const [weeks, setWeeks] = useState(8)
  const { data, isError } = useActivation(weeks)
  const cell: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left' }
  const rows: ActivationCohort[] = data ? [...data.cohorts].reverse() : []
  return (
    <section aria-label="Ativação por semana" style={{ marginBottom: 'var(--space-3)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
        <h2 style={{ fontSize: '1.125rem', margin: 0 }}>Ativação por semana de cadastro</h2>
        <label style={{ fontSize: '0.875rem' }}>Período{' '}
          <select value={weeks} onChange={event => setWeeks(Number(event.target.value))}>
            <option value={4}>Últimas 4 semanas</option>
            <option value={8}>Últimas 8 semanas</option>
            <option value={26}>Últimas 26 semanas</option>
          </select>
        </label>
      </div>
      {isError ? <p role="alert">Não foi possível carregar a ativação.</p> : !data ? <p role="status">Carregando…</p> : (
        <>
          <div style={{ background: 'var(--color-surface)', borderRadius: 8, border: '1px solid var(--color-neutral-300)', overflow: 'hidden' }}>
            <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)' }}>
                  <th style={{ ...cell, color: 'var(--color-primary)' }}>Semana</th>
                  {steps.map(([key, label]) => <th key={key} style={{ ...cell, color: 'var(--color-primary)' }}>{label}</th>)}
                  <th style={{ ...cell, color: 'var(--color-primary)' }}>Mediana até 1ª obra</th>
                  <th style={{ ...cell, color: 'var(--color-primary)' }}>Mediana até 1º envio</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.week} style={{ borderTop: '1px solid var(--color-neutral-300)' }}>
                    <td data-label="Semana" data-mobile-title style={cell}>
                      {shortDate(row.week)}
                      {!row.trialComplete && row.signups > 0 && <span title="Teste de 7 dias ainda aberto"> *</span>}
                    </td>
                    {steps.map(([key, label]) => (
                      <td key={key} data-label={label} style={cell}>
                        {row[key]}{key === 'signups' ? '' : pct(row[key], row.signups)}
                      </td>
                    ))}
                    <td data-label="Mediana até 1ª obra" style={cell}>{hours(row.medianHoursToFirstWork)}</td>
                    <td data-label="Mediana até 1º envio" style={cell}>{hours(row.medianHoursToFirstSentQuote)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: '0.8125rem', color: 'var(--color-neutral-600)', marginTop: 'var(--space-1)' }}>
            * teste de 7 dias ainda aberto: os números podem crescer. Só cadastros pelo site; {data.excluded.testAccounts} conta(s) de teste fora da contagem.
            Não medido: {Object.values(data.notMeasured).join(' ')}
          </p>
        </>
      )}
    </section>
  )
}
