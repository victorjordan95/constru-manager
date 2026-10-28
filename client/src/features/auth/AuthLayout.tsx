import type { CSSProperties, ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { BrandFonts, CantrusMark } from '@/components/Brand'
import './auth.css'

/* Ground floor of the landing's blueprint house, laid in running bond. Each auth
   screen lays a different number of courses: signup starts the wall, login is
   up to the window sills. */
const OPENINGS = [
  { x0: 129.5, x1: 191.5, y0: 443, y1: 515 },
  { x0: 253.5, x1: 346.5, y0: 443, y1: 575 },
  { x0: 408.5, x1: 470.5, y0: 443, y1: 515 },
]

function bricks(courses: number) {
  return Array.from({ length: courses }, (_, course) => {
    const y = 578 - (course + 1) * 15 + 3
    const offset = course % 2 ? -15.5 : 0
    return Array.from({ length: 14 }, (_, col) => {
      const x0 = Math.max(100, 100 + offset + col * 31)
      const x1 = Math.min(500, 100 + offset + col * 31 + 28)
      const inOpening = OPENINGS.some((o) => y + 12 > o.y0 && y < o.y1 && x1 > o.x0 && x0 < o.x1)
      return x1 - x0 > 6 && !inOpening ? { x: x0, y, w: x1 - x0 } : null
    }).filter((b) => b !== null)
  }).flat()
}

function WallIllustration({ courses }: { courses: number }) {
  return (
    <svg className="auth__plan" viewBox="40 80 580 540" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="7 6">
        <path d="M66 192 300 100 534 192" />
        <rect x="88" y="192" width="424" height="12" />
        <rect x="100" y="204" width="400" height="180" />
        <rect x="88" y="384" width="424" height="14" />
        <rect x="100" y="398" width="400" height="180" />
        <rect x="129.5" y="249" width="62" height="87" />
        <rect x="253.5" y="249" width="93" height="87" />
        <rect x="408.5" y="249" width="62" height="87" />
        <rect x="129.5" y="443" width="62" height="72" />
        <rect x="253.5" y="443" width="93" height="132" />
        <rect x="408.5" y="443" width="62" height="72" />
      </g>
      <rect x="90" y="578" width="420" height="22" className="auth__plan-slab" />
      <g className="auth__plan-bricks">
        {bricks(courses).map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width={b.w} height="12" rx="1" style={{ '--i': i } as CSSProperties} />
        ))}
      </g>
      <path d="M40 600h580" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

type AuthLayoutProps = {
  pageTitle: string
  headline: string
  sub: string
  courses: number
  title: string
  lead?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Phone-only copy (≤860px); the wide layout keeps title, lead and footer. */
  phoneTitle?: string
  phoneLead?: ReactNode
  phoneFooter?: ReactNode
}

/** Renders the wide copy, plus a phone variant when one is given. CSS shows exactly one. */
function byWidth(wide: ReactNode, phone: ReactNode) {
  if (phone == null) return wide
  return (
    <>
      <span className="auth__only-wide">{wide}</span>
      <span className="auth__only-phone">{phone}</span>
    </>
  )
}

/** Brand-register shell for login, signup and password screens: brick wall + form panel. */
export function AuthLayout({ pageTitle, headline, sub, courses, title, lead, children, footer, phoneTitle, phoneLead, phoneFooter }: AuthLayoutProps) {
  const wideFooter = footer ?? <a href="/" className="auth__back">Voltar para o site</a>
  return (
    <div className="auth">
      <Helmet>
        <title>{`${pageTitle} · Cantrus`}</title>
      </Helmet>
      <BrandFonts />

      <aside className="auth__wall">
        <a href="/" className="auth__brand" aria-label="Cantrus, página inicial">
          <CantrusMark className="auth__mark" />
          Cantrus
        </a>
        <WallIllustration courses={courses} />
        <div className="auth__pitch">
          <p className="auth__headline">{headline}</p>
          <p className="auth__sub">{sub}</p>
        </div>
        <svg className="auth__wave" viewBox="0 0 390 48" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 30C60 6 120 4 190 22S320 46 390 14V48H0Z" />
        </svg>
      </aside>

      <main className="auth__panel">
        <a href="/" className="auth__logo" aria-label="Cantrus, página inicial">
          <CantrusMark className="auth__logo-mark" />
          Cantrus
        </a>
        <div className="auth__form">
          <div className="auth__head">
            <h1 className="auth__title">{byWidth(title, phoneTitle)}</h1>
            {(lead || phoneLead) && <p className="auth__lead">{byWidth(lead, phoneLead)}</p>}
          </div>
          {children}
        </div>
        {phoneFooter ? (
          <>
            <div className="auth__only-wide">{wideFooter}</div>
            <p className="auth__only-phone auth__alt">{phoneFooter}</p>
          </>
        ) : wideFooter}
      </main>
    </div>
  )
}

const ICONS = {
  ok: <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />,
  error: <path d="M12 7v6m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />,
  wait: <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />,
}

export function AuthAlert({ tone, id, children }: { tone: keyof typeof ICONS; id?: string; children: ReactNode }) {
  return (
    <p className={`b-alert b-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'} id={id}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[tone]}</svg>
      <span>{children}</span>
    </p>
  )
}
