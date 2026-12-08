import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '../../config/env'

// Chave própria para links de arquivo, derivada do segredo de acesso para não
// reaproveitar o mesmo material de chave usado na autenticação.
const linkKey = createHmac('sha256', env.JWT_ACCESS_SECRET).update('work-file-link').digest()

const VERSION_PATTERN = /^[1-9]\d{0,9}$/

function sign(payload: string): string {
  return createHmac('sha256', linkKey).update(payload).digest('base64url')
}

/**
 * Token não adivinhável usado nos links públicos de arquivo.
 *
 * A versão 0 gera exatamente o formato original (`fileId.assinatura`), para
 * que os links já enviados em relatórios continuem válidos. Depois de uma
 * revogação a versão sobe e passa a fazer parte da assinatura
 * (`fileId.versão.assinatura`), o que invalida todos os tokens anteriores.
 */
export function createWorkFileToken(fileId: string, version = 0): string {
  if (!Number.isSafeInteger(version) || version < 0) throw new RangeError('Invalid work file link version')
  if (version === 0) return `${fileId}.${sign(fileId)}`
  return `${fileId}.${version}.${sign(`v${version}:${fileId}`)}`
}

/** Devolve o arquivo e a versão quando a assinatura confere, senão null. */
export function readWorkFileToken(token: string): { fileId: string; version: number } | null {
  const parts = token.split('.')
  let fileId: string
  let version: number
  if (parts.length === 2) {
    fileId = parts[0]
    version = 0
  } else if (parts.length === 3 && VERSION_PATTERN.test(parts[1])) {
    fileId = parts[0]
    version = Number(parts[1])
  } else {
    return null
  }
  if (!fileId || !Number.isSafeInteger(version)) return null
  const received = Buffer.from(token)
  const expected = Buffer.from(createWorkFileToken(fileId, version))
  if (received.length !== expected.length) return null
  return timingSafeEqual(received, expected) ? { fileId, version } : null
}
