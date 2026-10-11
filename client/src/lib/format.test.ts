import { expect, it } from 'vitest'
import { plural, pluralWord } from './format'

it('pluralizes Portuguese counts without "(s)"', () => {
  expect(plural(0, 'pendência', 'pendências')).toBe('0 pendências')
  expect(plural(1, 'pendência', 'pendências')).toBe('1 pendência')
  expect(plural(2, 'parcela vencida', 'parcelas vencidas')).toBe('2 parcelas vencidas')
  expect(pluralWord(1, 'dia', 'dias')).toBe('dia')
})
