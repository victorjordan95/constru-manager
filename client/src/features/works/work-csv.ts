export type BudgetRow = { description: string; amount: number; stageId: string | null }
export function parseMoney(value: string): number {
  const raw = value.trim()
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(raw)) throw new Error('Use um valor positivo, como 1.250,50.')
  const [whole, fraction = ''] = raw.replace(/\./g, '').split(',')
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 2_000_000_000) throw new Error('Valor fora do limite permitido.')
  return amount
}
export function parseBudgetCsv(source: string, stages: { id: string; name: string }[]): BudgetRow[] {
  if (new TextEncoder().encode(source).length > 1_000_000) throw new Error('O arquivo deve ter até 1 MB.')
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false, closed = false
  const push = () => { row.push(field); field = ''; closed = false }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') { quoted = false; closed = true }
      else field += c
    } else if (c === ';') push()
    else if (c === '\n') { push(); rows.push(row); row = [] }
    else if (c === '"' && !field && !closed) quoted = true
    else if (closed || c === '"') throw new Error('Aspas inválidas no CSV.')
    else field += c
  }
  if (quoted) throw new Error('Aspas não fechadas no CSV.')
  if (field || row.length || closed) { push(); rows.push(row) }
  if (rows.shift()?.map(v => v.trim().toLowerCase()).join(';') !== 'descricao;valor;etapa') throw new Error('Cabeçalho esperado: descricao;valor;etapa')
  const filled = rows.filter(r => r.some(v => v.trim()))
  if (!filled.length || filled.length > 500) throw new Error('Importe entre 1 e 500 linhas.')
  const result = filled.map((r, index) => {
    if (r.length !== 3 || !r[0].trim() || r[0].trim().length > 160) throw new Error(`Linha ${index + 2}: descrição ou colunas inválidas.`)
    const name = r[2].trim().toLocaleLowerCase('pt-BR')
    const matches = stages.filter(s => s.name.trim().toLocaleLowerCase('pt-BR') === name)
    if (name && matches.length !== 1) throw new Error(`Linha ${index + 2}: etapa ${matches.length ? 'ambígua' : 'desconhecida'}: ${r[2]}.`)
    try { return { description: r[0].trim(), amount: parseMoney(r[1]), stageId: name ? matches[0].id : null } }
    catch { throw new Error(`Linha ${index + 2}: valor inválido. Use 1.250,50.`) }
  })
  if (result.reduce((sum, r) => sum + r.amount, 0) > 2_000_000_000) throw new Error('Total acima do limite permitido.')
  return result
}
export function encodeCsv(rows: (string | number)[][]): string {
  return '\uFEFF' + rows.map(row => row.map(value => {
    let text = String(value)
    // Spreadsheet software can trim control characters before evaluating a formula.
    // eslint-disable-next-line no-control-regex
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text
    return '"' + text.replace(/"/g, '""') + '"'
  }).join(';')).join('\r\n')
}
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(new Blob([encodeCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
