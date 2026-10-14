import { env } from '../../config/env'
import { prisma } from '../../lib/prisma'
import { startWhatsappSync } from './whatsapp.sync'

it('não agenda polling nem consulta o banco quando não existe conexão provisionada', async () => {
  const original = env.WHATSAPP_DASH_CONNECTIONS
  env.WHATSAPP_DASH_CONNECTIONS = '{}'
  jest.useFakeTimers()
  const query = jest.spyOn(prisma.whatsappIntegration, 'findMany').mockResolvedValue([])
  const stop = startWhatsappSync()
  try {
    await Promise.resolve()
    expect(query).not.toHaveBeenCalled()
    expect(jest.getTimerCount()).toBe(0)
  } finally {
    stop()
    env.WHATSAPP_DASH_CONNECTIONS = original
    jest.useRealTimers()
    jest.restoreAllMocks()
  }
})

it('agenda recuperação quando o operador provisionou uma conexão', async () => {
  const original = env.WHATSAPP_DASH_CONNECTIONS
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({
    org: { baseUrl: 'https://dash.example', sessionId: 'line', apiKey: 'test-key', webhookSecret: 'test-webhook-secret-with-at-least-32' },
  })
  jest.useFakeTimers()
  const query = jest.spyOn(prisma.whatsappIntegration, 'findMany').mockResolvedValue([])
  const stop = startWhatsappSync()
  try {
    await Promise.resolve()
    expect(query).toHaveBeenCalledTimes(1)
    expect(jest.getTimerCount()).toBe(1)
  } finally {
    stop()
    env.WHATSAPP_DASH_CONNECTIONS = original
    jest.useRealTimers()
    jest.restoreAllMocks()
  }
})
