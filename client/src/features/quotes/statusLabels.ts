import type { QuoteStatus } from './types'

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  DRAFT: 'Rascunho',
  PENDING_REVIEW: 'Em análise',
  SENT: 'Enviado',
  VIEWED: 'Visualizado',
  CLIENT_ACCEPTED: 'Aceito pelo cliente',
  ACCEPTED: 'Aceito',
  REJECTED: 'Rejeitado',
  NO_RESPONSE: 'Sem retorno',
  EXPIRED: 'Vencido',
  CANCELLED: 'Cancelado',
}

// Status pairs come from tokens so every badge holds 4.5:1 on its own background.
export const STATUS_COLOR: Record<QuoteStatus, { bg: string; text: string }> = {
  DRAFT: { bg: 'var(--color-neutral-200)', text: 'var(--color-neutral-700)' },
  PENDING_REVIEW: { bg: 'var(--color-warning-bg)', text: 'var(--color-warning-text)' },
  SENT: { bg: 'var(--color-primary-bg)', text: 'var(--color-primary)' },
  VIEWED: { bg: 'var(--color-primary-bg)', text: 'var(--color-primary)' },
  CLIENT_ACCEPTED: { bg: 'var(--color-success-bg)', text: 'var(--color-success)' },
  ACCEPTED: { bg: 'var(--color-success-bg)', text: 'var(--color-success)' },
  REJECTED: { bg: 'var(--color-danger-bg)', text: 'var(--color-danger-text)' },
  NO_RESPONSE: { bg: 'var(--color-neutral-200)', text: 'var(--color-neutral-700)' },
  EXPIRED: { bg: 'var(--color-warning-bg)', text: 'var(--color-warning-text)' },
  CANCELLED: { bg: 'var(--color-neutral-200)', text: 'var(--color-neutral-600)' },
}
