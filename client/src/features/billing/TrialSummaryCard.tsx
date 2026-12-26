import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { getBillingPortalUrl } from './api'
import { useTrialSummary } from './hooks'
import {
  configuredSoFar,
  dismissTrialSummary,
  formatFirstCharge,
  formatMonthlyPrice,
  isTrialSummaryDismissed,
  nextStepLabel,
} from './trialSummaryState'
import './trialSummaryCard.css'

/**
 * Dismissible while the org is in its 7-day trial. Billing (price, charge date, how to
 * cancel) is never omitted when the backend has it — hiding only covers the counts/next-step
 * part, so the card can never be mistaken for "no charge coming".
 */
export function TrialSummaryCard() {
  const organizationId = useAuthStore((s) => s.user?.organizationId)
  const canManageSubscription = useAuthStore((s) => s.user?.role === 'ADMIN')
  const { data } = useTrialSummary()
  const [dismissed, setDismissed] = useState(() => Boolean(organizationId && isTrialSummaryDismissed(organizationId)))
  const [portalLoading, setPortalLoading] = useState(false)
  const [portalError, setPortalError] = useState<string | null>(null)

  if (!organizationId || !data || data.subscriptionStatus !== 'trialing' || dismissed) return null

  const hasBilling = data.daysLeft !== null && data.firstChargeAt !== null && data.monthlyPrice !== null

  function dismiss() {
    dismissTrialSummary(organizationId as string)
    setDismissed(true)
  }

  async function handleManageSubscription() {
    setPortalError(null)
    setPortalLoading(true)
    try {
      window.location.href = (await getBillingPortalUrl()).portalUrl
    } catch {
      setPortalError('Não foi possível abrir o portal de pagamento agora. Tente novamente.')
    } finally {
      setPortalLoading(false)
    }
  }

  return (
    <section className="p-card trial-summary-card" aria-label="Resumo do período de teste">
      <div className="p-card__head">
        <span className="p-card__title">
          {data.daysLeft !== null
            ? `Período de teste: ${data.daysLeft} ${data.daysLeft === 1 ? 'dia restante' : 'dias restantes'}`
            : 'Você está no período de teste'}
        </span>
        <button type="button" className="trial-summary-card__dismiss" onClick={dismiss} aria-label="Dispensar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true" width="16" height="16">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div className="p-card__body">
        <ul className="trial-summary-card__counts">
          {configuredSoFar(data.counts).map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className="trial-summary-card__next">{nextStepLabel(data.counts)}</p>
        {hasBilling && (
          <p className="trial-summary-card__billing">
            {formatMonthlyPrice(data.monthlyPrice!)}/mês a partir de {formatFirstCharge(data.firstChargeAt!)}.
          </p>
        )}
        <p className="trial-summary-card__cancel">
          Para cancelar: Configurações &gt; Assinatura &gt; &quot;Gerenciar assinatura&quot;.
        </p>
        {canManageSubscription ? (
          <>
            <button type="button" className="p-btn p-btn--secondary p-btn--sm" onClick={() => void handleManageSubscription()} disabled={portalLoading}>
              {portalLoading ? 'Abrindo...' : 'Gerenciar assinatura'}
            </button>
            {portalError && <p className="trial-summary-card__error">{portalError}</p>}
          </>
        ) : (
          <p className="trial-summary-card__admin-note">Para gerenciar a assinatura, peça a um administrador da conta.</p>
        )}
      </div>
    </section>
  )
}
