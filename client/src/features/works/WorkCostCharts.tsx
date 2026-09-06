import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency } from '@/lib/format'
import { summarizeWorkCosts, type ChartCost, type ChartBudget } from './work-cost-summary'

type ChartRow = { name: string; [key: string]: string | number }
function SpendingChart({ title, description, rows, series, empty }: { title: string; description: string; rows: ChartRow[]; series: { key: string; label: string; color: string }[]; empty: string }) {
  return <section className="work-spending-chart" aria-label={title}>
    <h3>{title}</h3><p className="works-list__muted">{description}</p>
    {rows.length ? <>
      <div className="work-spending-chart__plot">
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={rows} accessibilityLayer margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--color-neutral-200)" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} tickFormatter={value => String(value).length > 14 ? `${String(value).slice(0, 12)}…` : String(value)} />
            <YAxis width={64} tick={{ fontSize: 11 }} tickFormatter={value => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) / 100)} />
            <Tooltip formatter={value => formatCurrency(Number(value))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {series.map(item => <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color} radius={[3, 3, 0, 0]} maxBarSize={42} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="work-spending-chart__data"><summary>Ver valores de {title.toLocaleLowerCase('pt-BR')}</summary><div className="work-spending-chart__table"><table><caption>{title} em reais</caption><thead><tr><th scope="col">Grupo</th>{series.map(item => <th key={item.key} scope="col">{item.label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}><th scope="row">{row.name}</th>{series.map(item => <td key={item.key}>{formatCurrency(Number(row[item.key]))}</td>)}</tr>)}</tbody></table></div></details>
    </> : <p className="work-spending-chart__empty">{empty}</p>}
  </section>
}

export function WorkCostCharts({ costs, budget, stages }: { costs: ChartCost[]; budget: ChartBudget[]; stages: { id: string; name: string }[] }) {
  const data = useMemo(() => summarizeWorkCosts(costs, budget, stages), [costs, budget, stages])
  return <div className="work-spending-charts">
    <SpendingChart title="Gastos por mês" description="Pagamentos por mês de quitação, em R$." rows={data.months} series={[{ key: 'paid', label: 'Pago', color: 'var(--color-primary)' }]} empty="Os pagamentos aparecerão aqui quando você quitar o primeiro gasto." />
    <SpendingChart title="Gastos por categoria" description="Materiais, mão de obra, serviços e demais gastos." rows={data.categories} series={[{ key: 'paid', label: 'Pago', color: 'var(--color-primary)' }, { key: 'committed', label: 'Comprometido', color: '#a35c0c' }]} empty="Registre um gasto para comparar as categorias." />
    <SpendingChart title="Orçado e realizado por etapa" description="Realizado inclui gastos pagos e comprometidos. Cancelados ficam de fora." rows={data.stages} series={[{ key: 'budget', label: 'Orçado', color: '#64748b' }, { key: 'actual', label: 'Realizado', color: 'var(--color-primary)' }]} empty="Adicione um custo previsto ou um gasto para acompanhar o planejamento." />
  </div>
}
