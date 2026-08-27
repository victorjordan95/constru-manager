import { describe, expect, it } from 'vitest'
import { sliceForPage } from './usePagedList'

const items = Array.from({ length: 25 }, (_, i) => i)

describe('sliceForPage', () => {
  it('shows one page at a time on desktop', () => {
    expect(sliceForPage(items, 1, 10, false)).toEqual(items.slice(0, 10))
    expect(sliceForPage(items, 3, 10, false)).toEqual(items.slice(20, 25))
  })

  it('accumulates pages on mobile', () => {
    expect(sliceForPage(items, 1, 10, true)).toHaveLength(10)
    expect(sliceForPage(items, 2, 10, true)).toEqual(items.slice(0, 20))
  })

  it('never runs past the end of the list', () => {
    expect(sliceForPage(items, 9, 10, true)).toEqual(items)
    expect(sliceForPage(items, 9, 10, false)).toEqual([])
  })
})
