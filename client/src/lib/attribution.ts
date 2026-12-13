// Campaign tags (utm_*) from the link that brought the visitor, kept until signup.
// Only the tags are stored: no identifiers, no third-party analytics.
const KEY = 'cantrus:utm'
const MAX_AGE_MS = 30 * 86400000

export type Attribution = { utmSource?: string; utmMedium?: string; utmCampaign?: string }
type Store = Pick<Storage, 'getItem' | 'setItem'>

export function captureAttribution(search: string, storage: () => Store = () => localStorage, now = Date.now()) {
  const params = new URLSearchParams(search)
  const tag = (name: string) => params.get(name)?.trim().slice(0, 100) || undefined
  const utmSource = tag('utm_source')
  if (!utmSource) return
  try {
    storage().setItem(KEY, JSON.stringify({ utmSource, utmMedium: tag('utm_medium'), utmCampaign: tag('utm_campaign'), at: now }))
  } catch { /* storage blocked: the signup just goes without a source */ }
}

export function readAttribution(storage: () => Store = () => localStorage, now = Date.now()): Attribution {
  try {
    const saved = JSON.parse(storage().getItem(KEY) ?? 'null') as (Attribution & { at: number }) | null
    if (!saved || !(now - saved.at < MAX_AGE_MS)) return {}
    return { utmSource: saved.utmSource, utmMedium: saved.utmMedium, utmCampaign: saved.utmCampaign }
  } catch {
    return {}
  }
}
