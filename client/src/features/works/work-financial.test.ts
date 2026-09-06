import { describe, expect, it } from 'vitest'
import { costAmountFromForm, parseQuantity, closingBlockerLabel } from './work-financial'

describe('work financial form', () => {
  it('calculates a cost total from Brazilian quantity and unit price', () => {
    expect(parseQuantity('10,5')).toBe(10.5)
    expect(costAmountFromForm('', '10,5', '14,29')).toBe(15005)
  })

  it('keeps an explicitly entered total as the source of truth', () => {
    expect(costAmountFromForm('150,00', '10', '14,29')).toBe(15000)
  })

  it('translates closing blockers into actionable Portuguese messages', () => {
    expect(closingBlockerLabel({ code: 'PENDING_PAYMENT', count: 2, amount: 5000 })).toBe('2 pagamentos pendentes (R$ 50,00)')
    expect(closingBlockerLabel({ code: 'MISSING_RECEIPT', count: 1 })).toBe('1 gasto sem comprovante')
  })
})
