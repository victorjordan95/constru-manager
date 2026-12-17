import { expect, it } from 'vitest'
import { captureAttribution, readAttribution } from './attribution'

function memory() {
  const data = new Map<string, string>()
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  return () => store
}

it('keeps the campaign tags for 30 days and ignores visits without them', () => {
  const storage = memory()
  captureAttribution('?utm_source=instagram&utm_medium=bio&utm_campaign=obra', storage, 0)
  captureAttribution('?canceled=true', storage, 1000)
  expect(readAttribution(storage, 2000)).toEqual({ utmSource: 'instagram', utmMedium: 'bio', utmCampaign: 'obra' })
  expect(readAttribution(storage, 31 * 86400000)).toEqual({})
})

it('never fails when storage is blocked', () => {
  const blocked = () => { throw new Error('blocked') }
  expect(() => captureAttribution('?utm_source=x', blocked)).not.toThrow()
  expect(readAttribution(blocked)).toEqual({})
})
