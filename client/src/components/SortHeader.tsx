import type { CSSProperties } from 'react'
import './ui.css'

type Props = {
  label: string
  active: boolean
  dir: 'asc' | 'desc'
  onSort: () => void
  style?: CSSProperties
}

/** Sortable column header: a real button (keyboard reachable) inside the th, with aria-sort on the th. */
export function SortHeader({ label, active, dir, onSort, style }: Props) {
  const path = !active ? 'm8 9 4-4 4 4M8 15l4 4 4-4' : dir === 'asc' ? 'm7 14 5-5 5 5' : 'm7 10 5 5 5-5'
  return (
    <th aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} style={{ whiteSpace: 'nowrap', ...style }}>
      <button type="button" className="p-sort" onClick={onSort}>
        {label}
        <svg viewBox="0 0 24 24" aria-hidden="true" className={active ? 'p-sort__icon is-active' : 'p-sort__icon'}>
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </th>
  )
}
