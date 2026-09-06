import { describe, it, expect } from 'vitest'
import { parseBudgetCsv, encodeCsv, parseMoney } from './work-csv'
describe('work budget CSV', () => {
  it('reads UTF8 BOM, quoted separators, escaped quotes and Brazilian cents exactly', () => {
    expect(parseBudgetCsv('\uFEFFdescricao;valor;etapa\r\n"Tinta; branca";"1.234,56";Pintura\r\n"Mão de ""obra""";10,05;\r\n', [{ id: 'a', name: 'Pintura' }])).toEqual([
      { description: 'Tinta; branca', amount: 123456, stageId: 'a' }, { description: 'Mão de "obra"', amount: 1005, stageId: null },
    ])
  })
  it('rejects ambiguous or unknown stages, malformed quotes, invalid amounts and overflow', () => {
    for (const csv of ['descricao;valor;etapa\nX;5;Unknown', 'descricao;valor;etapa\n"X;5;', 'descricao;valor;etapa\nX;-5;', 'descricao;valor;etapa\nX;0,005;']) expect(() => parseBudgetCsv(csv, [])).toThrow()
    expect(() => parseBudgetCsv('descricao;valor;etapa\nX;5;Pintura', [{ id: 'a', name: 'Pintura' }, { id: 'b', name: 'pintura' }])).toThrow(/ambígua/)
    expect(() => parseMoney('20000000,01')).toThrow()
  })
  it('neutralizes spreadsheet formulas even after whitespace and preserves quotes', () => {
    expect(encodeCsv([[' =HYPERLINK("x")', '+cmd', '@SUM(A1)', 'safe']])).toBe('\uFEFF"\' =HYPERLINK(""x"")";"\'+cmd";"\'@SUM(A1)";"safe"')
  })
})
