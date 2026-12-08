import { addQuantities, hasAtMostThreeDecimals, lineTotalCents, multiplyQuantities, quantitySchema } from './quantity'

describe('quantity helpers', () => {
  it('rounds a line total once, half up, without float drift', () => {
    // 0.285 * 100 is 28.499999999999996 in floating point; the exact value is 28.5.
    expect(lineTotalCents(0.285, 100)).toBe(29)
    expect(lineTotalCents(12.5, 12000)).toBe(150000)
    expect(lineTotalCents(2, 12000)).toBe(24000)
  })

  it('keeps precision for large prices', () => {
    expect(lineTotalCents(999999.999, 2_000_000_000)).toBe(1999999998000000)
  })

  it('multiplies kit and quote quantities with 3 decimals', () => {
    expect(multiplyQuantities(4, 2)).toBe(8)
    expect(multiplyQuantities(1.5, 2.333)).toBe(3.5) // 3.4995 rounds half up
    expect(multiplyQuantities(0.1, 0.2)).toBe(0.02)
  })

  it('adds quantities exactly', () => {
    expect(addQuantities(0.1, 0.2)).toBe(0.3)
    expect(addQuantities(10, 2.5, 0.125)).toBe(12.625)
  })

  it('accepts positive values with up to 3 decimals only', () => {
    expect(quantitySchema.safeParse(12.5).success).toBe(true)
    expect(quantitySchema.safeParse(0.001).success).toBe(true)
    expect(quantitySchema.safeParse(1.2345).success).toBe(false)
    expect(quantitySchema.safeParse(0).success).toBe(false)
    expect(quantitySchema.safeParse(-1).success).toBe(false)
    expect(hasAtMostThreeDecimals(0.285)).toBe(true)
  })
})
