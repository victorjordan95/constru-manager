import { expect, it } from 'vitest'
import { whatsappPhone } from './whatsapp'

it('adds the Brazilian country code only when it is missing', () => {
  expect(whatsappPhone('(11) 98765-4321')).toBe('5511987654321')
  expect(whatsappPhone('(11) 3765-4321')).toBe('551137654321')
  expect(whatsappPhone('+55 11 98765-4321')).toBe('5511987654321')
  expect(whatsappPhone('8765-4321')).toBe('')
  expect(whatsappPhone(null)).toBe('')
})
