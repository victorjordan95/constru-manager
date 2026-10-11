import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
// Keeps navigation inside the app so the in-memory focus session survives.
export function SourceLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const navigate = useNavigate()
  return <a href={href} className={className} onClick={event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const [to, query = ''] = href.split('?')
    void navigate({ to, search: () => Object.fromEntries(new URLSearchParams(query)) })
  }}>{children}</a>
}
export function PendingReturnLink({ returnTo }: { returnTo?: string }) {
  const safe = returnTo && /^\/pending(?:\?|$)/.test(returnTo) ? returnTo : '/pending'
  return <SourceLink href={safe} className="works-action-button">Voltar ao Radar</SourceLink>
}
