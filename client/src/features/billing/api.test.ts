import { describe, expect, it, vi } from 'vitest'
import { needsCheckout, subscriptionActionUrl } from './api'

const portal = () => Promise.resolve({ portalUrl: 'https://billing.stripe.com/portal' })

describe('assinatura necessária: para onde o botão leva', () => {
  it('cadastro sem pagamento concluído volta para o checkout', async () => {
    const checkout = vi.fn().mockResolvedValue({ checkoutUrl: 'https://checkout.stripe.com/c' })
    expect(needsCheckout(null)).toBe(true)
    expect(await subscriptionActionUrl(null, { checkout, portal })).toBe('https://checkout.stripe.com/c')
  })

  it('quem já assinou (cancelado, atrasado) vai para o portal', async () => {
    const checkout = vi.fn()
    for (const status of ['canceled', 'past_due', 'unpaid', 'incomplete_expired']) {
      expect(needsCheckout(status)).toBe(false)
      expect(await subscriptionActionUrl(status, { checkout, portal })).toBe('https://billing.stripe.com/portal')
    }
    expect(checkout).not.toHaveBeenCalled()
  })

  it('se o servidor diz que a assinatura já existe, cai no portal', async () => {
    const checkout = vi.fn().mockRejectedValue({ response: { data: { code: 'SUBSCRIPTION_EXISTS' } } })
    expect(await subscriptionActionUrl(null, { checkout, portal })).toBe('https://billing.stripe.com/portal')
  })

  it('outros erros chegam à tela', async () => {
    const checkout = vi.fn().mockRejectedValue(new Error('rede'))
    await expect(subscriptionActionUrl(null, { checkout, portal })).rejects.toThrow('rede')
  })
})
