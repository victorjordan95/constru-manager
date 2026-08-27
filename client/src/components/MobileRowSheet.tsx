import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const MOBILE_QUERY = '(max-width: 767px)'
const INTERACTIVE = 'a, button, input, select, textarea, label'
const CLOSE_SIZE = 36

/**
 * Mobile-only: turns a list row into a compact card (title + a couple of summary
 * cells) and opens the full detail — including the action buttons — as a bottom
 * sheet when tapped. Keeps destructive buttons behind a deliberate tap.
 *
 * ponytail: drives the existing `responsive-table` markup through data
 * attributes instead of rewriting every list page into a card component.
 * Opt-in per table: mark the title cell with `data-mobile-title`, and any cell
 * that should stay visible while collapsed with `data-mobile-summary`.
 */
export function MobileRowSheet() {
  const [row, setRow] = useState<HTMLTableRowElement | null>(null)
  const [closeTop, setCloseTop] = useState(12)

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!window.matchMedia(MOBILE_QUERY).matches) return
      const target = event.target as HTMLElement | null
      if (!target) return

      const openRow = document.querySelector<HTMLTableRowElement>('tr[data-row-open]')
      if (openRow) {
        // Inside the sheet: let the control do its job, then dismiss the sheet.
        if (!openRow.contains(target)) return
        if (target.closest('[data-kebab-menu]')) return
        if (target.closest(INTERACTIVE)) setRow(null)
        return
      }

      const candidate = target.closest('tr')
      if (!candidate?.querySelector(':scope > td[data-mobile-title]')) return
      if (target.closest(INTERACTIVE)) return
      setRow(candidate as HTMLTableRowElement)
    }

    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [])

  useEffect(() => {
    if (!row) return

    // Data attributes, not classes: React rewrites `className` on re-render.
    row.setAttribute('data-row-open', '')
    document.body.setAttribute('data-row-sheet', '')

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRow(null)
    }
    document.addEventListener('keydown', handleKey)

    // The row disappears when its record is deleted — don't leave the page locked.
    const observer = new MutationObserver(() => {
      if (!row.isConnected) setRow(null)
    })
    observer.observe(document.body, { childList: true, subtree: true })

    return () => {
      row.removeAttribute('data-row-open')
      document.body.removeAttribute('data-row-sheet')
      document.removeEventListener('keydown', handleKey)
      observer.disconnect()
    }
  }, [row])

  // The sheet is bottom-anchored, so its header sits at a content-dependent
  // offset — measure it instead of guessing, and keep the close button on that
  // line. Layout effect: measuring after paint shows the button in the wrong
  // spot for a frame.
  useLayoutEffect(() => {
    if (!row) return
    const header = row.querySelector<HTMLElement>('td[data-mobile-title]') ?? row
    const measure = () => {
      const rect = header.getBoundingClientRect()
      setCloseTop(Math.round(rect.top + (rect.height - CLOSE_SIZE) / 2))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [row])

  if (!row) return null

  return createPortal(
    <>
      <div className="row-sheet__backdrop no-print" onClick={() => setRow(null)} />
      <button
        type="button"
        className="row-sheet__close no-print"
        style={{ top: closeTop }}
        aria-label="Fechar detalhes"
        onClick={() => setRow(null)}
      >
        ✕
      </button>
    </>,
    document.body,
  )
}
