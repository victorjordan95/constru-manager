import type { QuoteStatus } from './types'

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  DRAFT: 'Rascunho',
  PENDING_REVIEW: 'Em Análise',
  SENT: 'Enviado',
  VIEWED: 'Visualizado',
  CLIENT_ACCEPTED: 'Aceito pelo Cliente',
  ACCEPTED: 'Aceito',
  REJECTED: 'Rejeitado',
  NO_RESPONSE: 'Sem Retorno',
  EXPIRED: 'Vencido',
  CANCELLED: 'Cancelado',
}

export const STATUS_COLOR: Record<QuoteStatus, { bg: string; text: string }> = {
  DRAFT: { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' },
  PENDING_REVIEW: { bg: 'var(--color-warning-bg)', text: 'var(--color-warning)' },
  SENT: { bg: 'var(--color-primary-bg)', text: 'var(--color-primary)' },
  VIEWED: { bg: 'var(--color-primary-bg)', text: 'var(--color-primary)' },
  CLIENT_ACCEPTED: { bg: '#E8F5E9', text: '#2E7D32' },
  ACCEPTED: { bg: 'var(--color-success-bg)', text: 'var(--color-success)' },
  REJECTED: { bg: 'var(--color-danger-bg)', text: 'var(--color-danger)' },
  NO_RESPONSE: { bg: 'var(--color-neutral-300)', text: 'var(--color-neutral-600)' },
  EXPIRED: { bg: '#FFF3E0', text: '#E65100' },
  CANCELLED: { bg: 'var(--color-neutral-200)', text: 'var(--color-neutral-700)' },
}
