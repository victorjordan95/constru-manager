import { plural } from '@/lib/format'

export interface TrialSummaryCounts {
  works: number
  quotes: number
  cashEntries: number
  users: number
}

/** Same source as the D5 trial-ending e-mail (server/trial-emails.service.ts): Stripe trial_end and price. */
export interface TrialSummary {
  subscriptionStatus: string | null
  canViewBilling: boolean
  trialEndsAt: string | null
  firstChargeAt: string | null
  daysLeft: number | null
  monthlyPrice: { amountCents: number; currency: string } | null
  counts: TrialSummaryCounts
}

/** dd/mm/aaaa in Brasília, same format the D5 e-mail uses. */
export function formatFirstCharge(isoDate: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(isoDate))
}

export function formatMonthlyPrice(price: { amountCents: number; currency: string }): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: price.currency }).format(price.amountCents / 100)
}

export function configuredSoFar(counts: TrialSummaryCounts): string[] {
  return [
    plural(counts.works, 'obra cadastrada', 'obras cadastradas'),
    plural(counts.quotes, 'orçamento ativo', 'orçamentos ativos'),
    plural(counts.cashEntries, 'lançamento no caixa', 'lançamentos no caixa'),
    plural(counts.users, 'pessoa na equipe', 'pessoas na equipe'),
  ]
}

/** Neutral next step, in the same order the setup usually happens. No invented data: only counts the backend already sends. */
export function nextStepLabel(counts: TrialSummaryCounts): string {
  if (counts.works === 0) return 'Cadastre sua primeira obra.'
  if (counts.quotes === 0) return 'Crie um orçamento.'
  if (counts.cashEntries === 0) return 'Registre uma movimentação no livro caixa.'
  if (counts.users < 2) return 'Convide o resto da equipe.'
  return 'Continue usando o Cantrus normalmente.'
}

function dismissKey(organizationId: string): string {
  return `cantrus:trial-summary-dismissed:${organizationId}`
}

/** Dismiss lasts only for this browser session: the trial clock and the charge date keep showing up next time, never hidden for good. */
export function isTrialSummaryDismissed(organizationId: string): boolean {
  try {
    return sessionStorage.getItem(dismissKey(organizationId)) === '1'
  } catch {
    return false
  }
}

export function dismissTrialSummary(organizationId: string): void {
  try {
    sessionStorage.setItem(dismissKey(organizationId), '1')
  } catch {
    // modo restrito: sem storage não há como lembrar o dispensar, segue mostrando o cartão
  }
}
