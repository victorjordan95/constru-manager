/**
 * One icon vocabulary for the works surfaces. Inline SVG on purpose: the
 * glyphs this replaced (＋, ✎, •••) broke whenever a build re-encoded the
 * source, and they never lined up with the button text.
 */
const PATHS = {
  plus: 'M8 3.5v9M3.5 8h9',
  close: 'M4 4l8 8M12 4l-8 8',
  check: 'M3.5 8.5l3 3 6-7',
  edit: 'M11.5 2.5l2 2-8 8-2.5.5.5-2.5 8-8z',
  up: 'M8 12.5v-9M4.5 7L8 3.5 11.5 7',
  down: 'M8 3.5v9M4.5 9L8 12.5 11.5 9',
  download: 'M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10',
  back: 'M12.5 8h-9M7 3.5L3.5 8 7 12.5',
  more: 'M4 8h.01M8 8h.01M12 8h.01',
} as const

export type WorkIconName = keyof typeof PATHS

export function WorkIcon({ name }: { name: WorkIconName }) {
  return (
    <svg className="works-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
