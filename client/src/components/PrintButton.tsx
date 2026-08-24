/* eslint-disable react-refresh/only-export-components */
import type { CSSProperties } from 'react'

export function printPage() {
  window.print()
}

interface PrintButtonProps {
  label?: string
  className?: string
  style?: CSSProperties
}

export function PrintButton({
  label = 'Imprimir',
  className,
  style,
}: PrintButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={['no-print', className].filter(Boolean).join(' ')}
      onClick={printPage}
      style={style}
    >
      {label}
    </button>
  )
}
