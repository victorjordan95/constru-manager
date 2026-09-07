import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Label, LabelList, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency } from '@/lib/format'
import type { CostAnalytics } from './work-cost-analytics'

/** Categorical slots, assigned in fixed order and never cycled. Past six, categories fold into "Outras". */
const CATEGORY_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)']
const FOLDED_COLOR = 'var(--chart-other)'

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const money = (value: number) => formatCurrency(value)
const axisMoney = (value: number) => compact.format(value / 100)
const axisTick = { fontSize: 11, fill: 'var(--color-neutral-600)' }

type TableSpec = { columns: string[]; rows: (string | number)[][] }

function ChartFrame({ title, description, empty, table, children }: { title: string; description: string; empty?: string; table?: TableSpec; children?: ReactNode }) {
  return (
    <section className="work-chart" aria-label={title}>
      <div className="work-chart__heading">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {empty ? <p className="work-chart__empty">{empty}</p> : (
        <>
          <div className="work-chart__plot">{children}</div>
          {table && (
            <details className="work-chart__data">
              <summary>Ver valores em tabela</summary>
              <div className="work-chart__table">
                <table>
                  <caption>{title} em reais</caption>
                  <thead><tr>{table.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
                  <tbody>
                    {table.rows.map((row, index) => (
                      <tr key={index}>{row.map((cell, cellIndex) => cellIndex === 0 ? <th key={cellIndex} scope="row">{cell}</th> : <td key={cellIndex}>{cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
    </section>
  )
}

export function SpendingTimeline({ data, budget }: { data: CostAnalytics; budget: number }) {
  const rows = data.timeline
  return (
    <ChartFrame
      title="Evolução do gasto"
      description="Total pago acumulado, mês a mês. A linha cinza marca o orçamento de custo."
      empty={rows.length ? undefined : 'A evolução aparece aqui quando você quitar o primeiro gasto.'}
      table={{ columns: ['Mês', 'Pago no mês', 'Acumulado'], rows: rows.map(row => [row.name, money(row.paid), money(row.accumulated)]) }}
    >
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={rows} accessibilityLayer margin={{ top: 16, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="name" tick={axisTick} tickLine={false} stroke="var(--chart-grid)" />
          <YAxis width={64} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={value => axisMoney(Number(value))} />
          <Tooltip formatter={(value) => money(Number(value))} labelFormatter={label => `Mês ${label}`} />
          {budget > 0 && (
            <ReferenceLine y={budget} stroke="var(--chart-plan)" strokeWidth={1}>
              <Label value={`Orçamento ${money(budget)}`} position="insideTopRight" fill="var(--color-neutral-600)" fontSize={11} />
            </ReferenceLine>
          )}
          <Line type="monotone" dataKey="accumulated" name="Acumulado pago" stroke="var(--chart-actual)" strokeWidth={2} dot={{ r: 4, strokeWidth: 0, fill: 'var(--chart-actual)' }} activeDot={{ r: 6 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

type SliceLabel = { percent?: number; x?: number; y?: number; textAnchor?: 'start' | 'middle' | 'end' | 'inherit' }

function PercentLabel({ percent, x, y, textAnchor }: SliceLabel) {
  if ((percent ?? 0) < 0.06) return null
  return (
    <text x={x} y={y} fill="var(--color-neutral-700)" fontSize={11} fontWeight={650} textAnchor={textAnchor} dominantBaseline="central">
      {Math.round((percent ?? 0) * 100)}%
    </text>
  )
}

/**
 * `order` is every category in the work, alphabetical. Colour is looked up by
 * that key so filtering the page never repaints the categories that survive.
 */
export function CategoryComposition({ data, order }: { data: CostAnalytics; order: string[] }) {
  const rows = data.categories
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  const color = (name: string, folded: boolean) => {
    if (folded) return FOLDED_COLOR
    const slot = order.indexOf(name)
    return slot >= 0 && slot < CATEGORY_COLORS.length ? CATEGORY_COLORS[slot] : FOLDED_COLOR
  }
  return (
    <ChartFrame
      title="Onde o dinheiro vai"
      description="Participação de cada categoria no custo apurado da obra."
      empty={rows.length ? undefined : 'Registre um gasto para ver a composição por categoria.'}
      table={{ columns: ['Categoria', 'Valor', 'Participação'], rows: rows.map(row => [row.name, money(row.value), `${((row.value / total) * 100).toFixed(1).replace('.', ',')}%`]) }}
    >
      <ResponsiveContainer width="100%" height={250}>
        <PieChart accessibilityLayer margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <Tooltip formatter={(value, name) => [money(Number(value)), String(name)]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={46} outerRadius={78} paddingAngle={1} stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false}
            label={PercentLabel} labelLine={false}>
            {rows.map(row => <Cell key={row.name} fill={color(row.name, row.folded)} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export function StageComparison({ data }: { data: CostAnalytics }) {
  const rows = data.stages
  return (
    <ChartFrame
      title="Orçado e realizado por etapa"
      description="Realizado soma gastos pagos e comprometidos. Cancelados ficam de fora."
      empty={rows.length ? undefined : 'Adicione um custo previsto ou um gasto para acompanhar o planejamento.'}
      table={{ columns: ['Etapa', 'Orçado', 'Realizado'], rows: rows.map(row => [row.name, money(row.budget), money(row.actual)]) }}
    >
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={rows} accessibilityLayer margin={{ top: 16, right: 8, left: 0, bottom: 4 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="name" tick={axisTick} tickLine={false} stroke="var(--chart-grid)" tickFormatter={value => String(value).length > 14 ? `${String(value).slice(0, 12)}…` : String(value)} />
          <YAxis width={64} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={value => axisMoney(Number(value))} />
          <Tooltip formatter={(value) => money(Number(value))} cursor={{ fill: 'var(--color-neutral-100)' }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="budget" name="Orçado" fill="var(--chart-plan)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          <Bar dataKey="actual" name="Realizado" fill="var(--chart-actual)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export function LargestCosts({ data }: { data: CostAnalytics }) {
  const rows = data.largest.map(row => ({ ...row, label: row.description.length > 26 ? `${row.description.slice(0, 24)}…` : row.description }))
  return (
    <ChartFrame
      title="Maiores gastos"
      description="Os oito compromissos de maior valor, pagos ou a pagar."
      empty={rows.length ? undefined : 'Nenhum gasto registrado ainda nesta seleção.'}
      table={{ columns: ['Gasto', 'Categoria', 'Etapa', 'Valor', 'Pago'], rows: rows.map(row => [row.description, row.category, row.stageName, money(row.amount), money(row.paidAmount)]) }}
    >
      <ResponsiveContainer width="100%" height={Math.max(180, rows.length * 40 + 40)}>
        <BarChart data={rows} layout="vertical" accessibilityLayer margin={{ top: 8, right: 72, left: 0, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
          <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={value => axisMoney(Number(value))} />
          <YAxis type="category" dataKey="label" width={150} tick={axisTick} tickLine={false} axisLine={false} />
          <Tooltip formatter={(value) => money(Number(value))} cursor={{ fill: 'var(--color-neutral-100)' }} />
          <Bar dataKey="amount" name="Valor" fill="var(--chart-actual)" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="amount" position="right" fontSize={11} fill="var(--color-neutral-700)" formatter={(value: unknown) => money(Number(value))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}
