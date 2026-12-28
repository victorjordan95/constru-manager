import { describe, expect, it } from 'vitest'
import { progressFromPanels, sectionDrifted, type PanelPos } from './landingBuildMath'

// Five evenly spaced panels, mirroring the real `[data-chapter]` markup.
const PANEL_HEIGHT = 800
const PANEL_COUNT = 5
const SCROLL_Y = 3184
const INNER_HEIGHT = 900

function panelsFrom(sectionTop: number): PanelPos[] {
  return Array.from({ length: PANEL_COUNT }, (_, i) => ({
    top: sectionTop + i * PANEL_HEIGHT,
    height: PANEL_HEIGHT,
  }))
}

describe('sectionDrifted', () => {
  it('ignores sub-pixel differences (no excessive recompute on the normal path)', () => {
    expect(sectionDrifted(1993.175, 1993.175)).toBe(false)
    expect(sectionDrifted(1993.175, 1993.3)).toBe(false)
  })

  it('flags a real shift, such as content growing above the section', () => {
    // e.g. a 1400px spacer (late image/font) inserted above #obra after load.
    expect(sectionDrifted(1993.175, 3393.175)).toBe(true)
  })
})

describe('progressFromPanels', () => {
  it('matches a stale cache when nothing above the section has moved', () => {
    const sectionTop = 1993.175
    const panelPos = panelsFrom(sectionTop)
    const { active } = progressFromPanels(panelPos, SCROLL_Y, INNER_HEIGHT, false)
    expect(active).toBe(2)
  })

  it('reports the earlier, correct chapter once the cache is refreshed after an upstream shift', () => {
    // Content above #obra grew by 1400px (e.g. a late-loading image), so the
    // section's real document position moved, but the cache above was built
    // before that happened.
    const staleSectionTop = 1993.175
    const realSectionTop = staleSectionTop + 1400

    const stalePanelPos = panelsFrom(staleSectionTop)
    const freshPanelPos = panelsFrom(realSectionTop)

    const stale = progressFromPanels(stalePanelPos, SCROLL_Y, INNER_HEIGHT, false)
    const fresh = progressFromPanels(freshPanelPos, SCROLL_Y, INNER_HEIGHT, false)

    // The bug: at the same scrollY, the stale cache over-reports progress
    // because it still thinks the panels are higher up the page than they
    // really are now.
    expect(stale.active).toBeGreaterThan(fresh.active)
    expect(fresh.active).toBe(0)
    expect(stale.active).toBe(2)
  })

  it('drift check (one read of the section) is what triggers the refresh that fixes this', () => {
    const staleSectionTop = 1993.175
    const realSectionTop = staleSectionTop + 1400
    expect(sectionDrifted(staleSectionTop, realSectionTop)).toBe(true)
  })
})
