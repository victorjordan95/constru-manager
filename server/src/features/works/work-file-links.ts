import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '../../config/env'

// Chave própria para links de arquivo, derivada do segredo de acesso para não
// reaproveitar o mesmo material de chave usado na autenticação.
const linkKey = createHmac('sha256', env.JWT_ACCESS_SECRET).update('work-file-link').digest()

function sign(fileId: string): string {
  return createHmac('sha256', linkKey).update(fileId).digest('base64url')
}

/** Token permanente e não adivinhável usado nos links públicos de arquivo. */
export function createWorkFileToken(fileId: string): string {
  return `${fileId}.${sign(fileId)}`
}

/** Devolve o id do arquivo quando a assinatura confere, senão null. */
export function readWorkFileToken(token: string): string | null {
  const separator = token.lastIndexOf('.')
  if (separator <= 0) return null
  const fileId = token.slice(0, separator)
  const received = Buffer.from(token)
  const expected = Buffer.from(createWorkFileToken(fileId))
  if (received.length !== expected.length) return null
  return timingSafeEqual(received, expected) ? fileId : null
}
