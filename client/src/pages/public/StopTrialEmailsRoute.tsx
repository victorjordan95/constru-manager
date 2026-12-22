import { useSearch } from '@tanstack/react-router'
import { StopTrialEmailsPage } from './StopTrialEmailsPage'

export function StopTrialEmailsRoute() {
  const { o, t } = useSearch({ from: '/parar-emails' })
  return <StopTrialEmailsPage o={o} t={t} />
}
