import { describe, expect, it } from 'vitest'
import { errorMessage } from './api'
describe('falhas operacionais do WhatsApp', () => {
  it('explica falhas da conexão mesmo quando o servidor oculta detalhes de 5xx', () => {
    expect(errorMessage({ response: { data: { code: 'WHATSAPP_SOURCE_UNAVAILABLE', error: 'An unexpected error occurred' } } })).toBe('Não foi possível consultar a conexão. Tente sincronizar novamente.')
    expect(errorMessage({ response: { data: { code: 'WHATSAPP_SYNC_CONTRACT', error: 'An unexpected error occurred' } } })).toContain('Atualize o dash')
  })
})
