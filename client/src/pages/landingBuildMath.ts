const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export type PanelPos = { top: number; height: number }

/**
 * Progress follows the chapter crossing a reference line, so each floor is
 * built while its chapter is being read. Last chapter counts as half.
 * Pure (no DOM access) so the scroll/resize glue code and this math can be
 * tested independently.
 */
export function progressFromPanels(
  panelPos: PanelPos[],
  scrollY: number,
  innerHeight: number,
  reducedMotion: boolean,
): { p: number; active: number } {
  const ref = innerHeight * 0.6
  let pos = 0
  for (let i = 0; i < panelPos.length; i++) {
    const top = panelPos[i].top - scrollY
    if (top > ref) break
    pos = i + clamp((ref - top) / panelPos[i].height)
  }
  const active = Math.min(panelPos.length - 1, Math.floor(pos))
  let p = clamp(pos / (panelPos.length - 0.5))
  // reduced motion: jump between finished stages, never animate in between
  if (reducedMotion) p = [0.2, 0.44, 0.66, 0.86, 1][active] ?? 1
  return { p, active }
}

/**
 * True when the section's cached document-relative top no longer matches
 * reality (e.g. an image or a font loading late pushed everything above the
 * section down). `top` and `height` are themselves cached the same way, so
 * whenever this is true they need a fresh read too.
 */
export function sectionDrifted(cachedTop: number, freshTop: number, epsilon = 0.5): boolean {
  return Math.abs(freshTop - cachedTop) > epsilon
}
