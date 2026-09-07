import { Link } from '@tanstack/react-router'

/** Work detail is two surfaces: execution and money. This is the switch between them. */
export function WorkTabs({ workId }: { workId: string }) {
  return (
    <nav className="works-tabs" aria-label="Seções da obra">
      <Link to="/works/$id" params={{ id: workId }} activeOptions={{ exact: true }} className="works-tabs__link" activeProps={{ className: 'works-tabs__link works-tabs__link--current', 'aria-current': 'page' }}>
        Visão geral
      </Link>
      <Link to="/works/$id/costs" params={{ id: workId }} className="works-tabs__link" activeProps={{ className: 'works-tabs__link works-tabs__link--current', 'aria-current': 'page' }}>
        Custos e margem
      </Link>
    </nav>
  )
}
