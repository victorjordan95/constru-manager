import { buildPixPayload, crc16, normalizePixKey, pixConfigFrom, sanitizePixText } from './pix'

describe('crc16', () => {
  it('matches CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1')
  })
})

describe('buildPixPayload', () => {
  it('reproduces the Banco Central static example', () => {
    expect(buildPixPayload({ key: '123e4567-e12b-12d1-a456-426655440000', merchantName: 'Fulano de Tal', merchantCity: 'BRASILIA' }))
      .toBe('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D')
  })

  it('encodes amount with two decimals and a sanitized txid', () => {
    const payload = buildPixPayload({ key: 'contato@empresa.com', merchantName: 'Reformas São João', merchantCity: 'São Paulo', amountCents: 150007, txid: 'cm1-abc_DEF' })
    expect(payload).toContain('54071500.07')
    expect(payload).toContain('5917Reformas Sao Joao')
    expect(payload).toContain('6009Sao Paulo')
    expect(payload).toContain('62130509cm1abcDEF')
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)))
  })

  it('truncates long name and city', () => {
    const payload = buildPixPayload({ key: 'a@b.co', merchantName: 'A'.repeat(40), merchantCity: 'B'.repeat(30), amountCents: 100 })
    expect(payload).toContain(`5925${'A'.repeat(25)}`)
    expect(payload).toContain(`6015${'B'.repeat(15)}`)
  })

  it('rejects zero or negative amounts', () => {
    expect(() => buildPixPayload({ key: 'a@b.co', merchantName: 'X', merchantCity: 'Y', amountCents: 0 })).toThrow('PIX_INVALID_AMOUNT')
  })
})

describe('sanitizePixText', () => {
  it('does not leave a trailing space after truncating', () => {
    expect(sanitizePixText('ABCDEFGHIJKLMNOPQRSTUVWX Y', 25)).toBe('ABCDEFGHIJKLMNOPQRSTUVWX')
  })
  it('removes accents and symbols', () => {
    expect(sanitizePixText('Ação & Cia.', 25)).toBe('Acao  Cia')
  })
})

describe('normalizePixKey', () => {
  it.each([
    ['CPF', '529.982.247-25', '52998224725'],
    ['CNPJ', '11.222.333/0001-81', '11222333000181'],
    ['EMAIL', ' Contato@Empresa.COM ', 'contato@empresa.com'],
    ['PHONE', '(11) 98765-4321', '+5511987654321'],
    ['PHONE', '+55 11 3456-7890', '+551134567890'],
    ['EVP', '123E4567-E12B-12D1-A456-426655440000', '123e4567-e12b-12d1-a456-426655440000'],
  ] as const)('accepts %s %s', (type, raw, expected) => {
    expect(normalizePixKey(type, raw)).toBe(expected)
  })

  it.each([
    ['CPF', '111.111.111-11'],
    ['CPF', '529.982.247-24'],
    ['CNPJ', '11.222.333/0001-80'],
    ['EMAIL', 'sem-arroba'],
    ['EMAIL', `${'a'.repeat(70)}@exemplo.com`],
    ['PHONE', '1234'],
    ['EVP', 'not-a-uuid'],
  ] as const)('rejects %s %s', (type, raw) => {
    expect(normalizePixKey(type, raw)).toBeNull()
  })
})

describe('pixConfigFrom', () => {
  it('returns null when any field is missing', () => {
    expect(pixConfigFrom({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: null, pixMerchantCity: 'X' })).toBeNull()
  })
  it('returns config when complete', () => {
    expect(pixConfigFrom({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: 'N', pixMerchantCity: 'C' })).toEqual({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: 'N', pixMerchantCity: 'C' })
  })
})
