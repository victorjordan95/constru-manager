import { createWorkFileToken, readWorkFileToken } from './work-file-links'

describe('work file links', () => {
  it('round-trips a file id through a signed token', () => {
    const token = createWorkFileToken('file-1')
    expect(token.startsWith('file-1.')).toBe(true)
    expect(readWorkFileToken(token)).toBe('file-1')
  })

  it('rejects a token with a forged signature', () => {
    expect(readWorkFileToken('file-1.assinatura-invalida')).toBeNull()
    expect(readWorkFileToken('file-1')).toBeNull()
    expect(readWorkFileToken('')).toBeNull()
  })

  it('does not accept another file id under an existing signature', () => {
    const token = createWorkFileToken('file-1')
    const signature = token.slice(token.lastIndexOf('.') + 1)
    expect(readWorkFileToken(`file-2.${signature}`)).toBeNull()
  })
})
