import { useId, useState, type ReactNode } from 'react'

const STORE_KEY = 'cantrus:work-sections'

function readStore(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

function persist(name: string, open: boolean) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...readStore(), [name]: open }))
  } catch {
    // ponytail: a browser that blocks storage just loses the remembered state
  }
}

type Props = {
  /** Stable key: the open/closed choice is remembered per section, across works. */
  name: string
  title: string
  description?: string
  /** Short status shown on the collapsed header — a count, a total, a date. */
  summary?: ReactNode
  /** Buttons for the section, hidden while it is collapsed. */
  actions?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

export function WorkSection({ name, title, description, summary, actions, defaultOpen = true, children }: Props) {
  const [open, setOpen] = useState(() => readStore()[name] ?? defaultOpen)
  const bodyId = useId()
  const titleId = useId()

  function toggle() {
    setOpen(current => {
      persist(name, !current)
      return !current
    })
  }

  return (
    <section className={`works-panel works-section${open ? '' : ' works-section--closed'}`} aria-labelledby={titleId}>
      <div className="works-section__header">
        <button type="button" className="works-section__toggle" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
          <span className="works-section__chevron" aria-hidden="true" />
          <span className="works-section__heading">
            <span className="works-section__title" id={titleId} role="heading" aria-level={2}>{title}</span>
            {description && <span className="works-section__description">{description}</span>}
          </span>
        </button>
        <div className="works-section__aside">
          {summary !== undefined && <span className="works-section__summary">{summary}</span>}
          {open && actions}
        </div>
      </div>
      <div className="works-section__body" id={bodyId} hidden={!open}>{children}</div>
    </section>
  )
}
