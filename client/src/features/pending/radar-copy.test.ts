import { expect, it } from 'vitest'
import { radarBriefing } from './radar-copy'
import type { PendingResponse } from './types'
it('uses Brasília greeting and factual counts for the selected scope', () => {
  const data = { generatedAt: '2026-10-12T01:00:00Z', total: 4, summary: { urgent: 3, attention: 1 } } as PendingResponse
  expect(radarBriefing(data, 'SALES', true)).toContain('Boa noite. No recorte selecionado')
  expect(radarBriefing(data, 'SALES', true)).not.toMatch(/saldo|recebimento|ontem|lucro/i)
  expect(radarBriefing({ ...data, total: 0 }, 'ADMIN', false)).toContain('nenhuma pendência')
})
