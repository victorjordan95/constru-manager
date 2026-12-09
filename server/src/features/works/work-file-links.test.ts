import { createWorkFileToken, readWorkFileToken } from './work-file-links'

describe('work file links', () => {
  it('round-trips a file id through a signed token', () => {
    const token = createWorkFileToken('file-1')
    expect(token.startsWith('file-1.')).toBe(true)
    expect(readWorkFileToken(token)).toEqual({ fileId: 'file-1', version: 0 })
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

describe('versioned work file links', () => {
  it('version 0 keeps the original token format byte for byte', () => {
    expect(createWorkFileToken('file-1', 0)).toBe(createWorkFileToken('file-1'))
    expect(createWorkFileToken('file-1').split('.')).toHaveLength(2)
  })

  it('round-trips a versioned token and signs the version', () => {
    const token = createWorkFileToken('file-1', 3)
    expect(token.startsWith('file-1.3.')).toBe(true)
    expect(readWorkFileToken(token)).toEqual({ fileId: 'file-1', version: 3 })
    const signature = token.slice(token.lastIndexOf('.') + 1)
    expect(readWorkFileToken(`file-1.4.${signature}`)).toBeNull()
    expect(readWorkFileToken(`file-1.${signature}`)).toBeNull()
  })

  it('produces a different signature for each version', () => {
    const signatures = [0, 1, 2].map((v) => createWorkFileToken('file-1', v).split('.').pop())
    expect(new Set(signatures).size).toBe(3)
  })

  it('rejects invalid versions', () => {
    expect(() => createWorkFileToken('file-1', -1)).toThrow(RangeError)
    expect(() => createWorkFileToken('file-1', 1.5)).toThrow(RangeError)
  })
})
