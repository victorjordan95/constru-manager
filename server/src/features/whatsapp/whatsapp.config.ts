import { createHash } from 'node:crypto'
import { env } from '../../config/env'
import { parseConnections, type DashConnection } from './whatsapp.rules'

export function waError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}
export function connectionFor(organizationId: string): DashConnection | null {
  try { return parseConnections(env.WHATSAPP_DASH_CONNECTIONS)[organizationId] ?? null }
  catch { throw waError(503, 'WHATSAPP_CONFIGURATION', 'A configuração da integração precisa ser revisada pelo operador.') }
}
export function connectionKey(connection: DashConnection) {
  return createHash('sha256').update(connection.baseUrl + '/' + connection.sessionId).digest('hex')
}
