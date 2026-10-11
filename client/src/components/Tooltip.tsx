import { useId, useState } from 'react'
import './ui.css'

interface TooltipProps {
  text: string
  children: React.ReactNode
}

/** Opens on hover and on keyboard focus inside the trigger; Escape closes it. */
export function Tooltip({ text, children }: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const id = useId()

  return (
    <span
      className="tooltip"
      aria-describedby={visible ? id : undefined}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      onKeyDown={(event) => { if (event.key === 'Escape') setVisible(false) }}
    >
      {children}
      {visible && <span role="tooltip" id={id} className="tooltip__bubble">{text}</span>}
    </span>
  )
}
