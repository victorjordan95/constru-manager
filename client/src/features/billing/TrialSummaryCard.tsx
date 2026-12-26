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
 * Dismissible while the org is in its 7-day trial. Dismissing only hides the counts and
 * next-step hint; billing (price, charge date, days left, how to cancel) stays visible for
 * whoever can already manage the subscription today (same rule as the subscription screen,
 * confirmed by the API's canViewBilling), since that is the one thing a dismiss shouldn't be
 * able to make disappear. Everyone else never sees billing figures or a day count, even if the
 * API sends them, so no role sees a figure it cannot act on — and for them, dismissing hides
 * the whole card since nothing financial is left to show.
 */
export function TrialSummaryCard() {
  const organizationId = useAuthStore((s) => s.user?.organizationId)
  const canManageSubscription = useAuthStore((s) => s.user?.role === 'ADMIN')
  const { data } = useTrialSummary()
  const [dismissed, setDismissed] = useState(() => Boolean(organizationId && isTrialSummaryDismissed(organizationId)))
  const [portalLoading, setPortalLoading] = useState(false)
  const [portalError, setPortalError] = useState<string | null>(null)

  if (!organizationId || !data || data.subscriptionStatus !== 'trialing') return null

  // canViewBilling comes from the API, canManageSubscription is the same ADMIN rule computed
  // locally: both must agree, so a bug on either side can only hide billing, never leak it.
  const canShowBilling = canManageSubscription && data.canViewBilling
  if (dismissed && !canShowBilling) return null

  const hasBilling = canShowBilling
    && data.daysLeft !== null && data.firstChargeAt !== null && data.monthlyPrice !== null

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
          {canShowBilling && data.daysLeft !== null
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
        {!dismissed && (
          <>
            <ul className="trial-summary-card__counts">
              {configuredSoFar(data.counts).map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="trial-summary-card__next">{nextStepLabel(data.counts)}</p>
          </>
        )}
        {canShowBilling ? (
          <>
            {hasBilling && (
              <p className="trial-summary-card__billing">
                {formatMonthlyPrice(data.monthlyPrice!)}/mês a partir de {formatFirstCharge(data.firstChargeAt!)}.
              </p>
            )}
            <p className="trial-summary-card__cancel">
              Para cancelar: Configurações &gt; Assinatura &gt; &quot;Gerenciar assinatura&quot;.
            </p>
            <button type="button" className="p-btn p-btn--secondary p-btn--sm" onClick={() => void handleManageSubscription()} disabled={portalLoading}>
              {portalLoading ? 'Abrindo...' : 'Gerenciar assinatura'}
            </button>
            {portalError && <p className="trial-summary-card__error">{portalError}</p>}
          </>
        ) : (
          !dismissed && <p className="trial-summary-card__admin-note">Para gerenciar a assinatura, peça a um administrador da conta.</p>
        )}
      </div>
    </section>
  )
}
