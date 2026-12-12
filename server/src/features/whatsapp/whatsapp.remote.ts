import type { DashConnection } from './whatsapp.rules'
import { waError } from './whatsapp.config'

type DashRequest = { method?: 'GET' | 'POST' | 'DELETE'; body?: string }
export async function dashResponse(connection: DashConnection, path: string, request: DashRequest = {}) {
  try {
    const response = await fetch(connection.baseUrl + '/api/v1/' + path, {
      ...request, headers: { Authorization: 'Bearer ' + connection.apiKey, ...(request.body ? { 'Content-Type': 'application/json' } : {}) }, redirect: 'error', signal: AbortSignal.timeout(request.method === 'POST' ? 30000 : 10000),
    })
    if (!response.ok) throw new Error('Remote status')
    return response
  } catch { throw waError(502, 'WHATSAPP_SOURCE_UNAVAILABLE', 'Não foi possível consultar a conexão. Tente sincronizar novamente.') }
}
export async function limitedBody(response: globalThis.Response, maxBytes: number) {
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes || !response.body) throw waError(502, 'WHATSAPP_SOURCE_RESPONSE', 'O arquivo ou resposta excede o limite permitido.')
  const reader = response.body.getReader()
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > maxBytes) throw waError(502, 'WHATSAPP_SOURCE_RESPONSE', 'O arquivo ou resposta excede o limite permitido.')
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  } finally { await reader.cancel().catch(() => {}) }
}
export async function dashJson(connection: DashConnection, path: string, request: DashRequest = {}): Promise<unknown> {
  const response = await dashResponse(connection, path, request)
  try { return JSON.parse((await limitedBody(response, 2 * 1024 * 1024)).toString('utf8')) }
  catch { throw waError(502, 'WHATSAPP_SOURCE_RESPONSE', 'A conexão retornou uma resposta inválida. Verifique a versão do dash.') }
}
