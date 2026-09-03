export interface PublicQuotePresentation {
  label: string
  canDecide: boolean
}

const PUBLIC_PRESENTATION: Record<string, PublicQuotePresentation> = {
  SENT: { label: 'Aguardando decisão', canDecide: true },
  VIEWED: { label: 'Aguardando decisão', canDecide: true },
  CLIENT_ACCEPTED: { label: 'Aceito pelo cliente', canDecide: false },
  ACCEPTED: { label: 'Aceito', canDecide: false },
  REJECTED: { label: 'Recusado', canDecide: false },
  EXPIRED: { label: 'Expirado', canDecide: false },
  CANCELLED: { label: 'Cancelado', canDecide: false },
}

export function getPublicQuotePresentation(status: string): PublicQuotePresentation {
  return PUBLIC_PRESENTATION[status] ?? { label: 'Indisponível', canDecide: false }
}

export function getPublicErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const response = (error as { response?: { data?: { code?: unknown } } }).response
  return typeof response?.data?.code === 'string' ? response.data.code : null
}

export function getPublicQuoteErrorMessage(error: unknown, action: 'aceite' | 'recusa'): string {
  switch (getPublicErrorCode(error)) {
    case 'QUOTE_EXPIRED': return 'Este orçamento expirou e não aceita novas decisões.'
    case 'QUOTE_CANCELLED': return 'Este orçamento foi cancelado e não aceita novas decisões.'
    case 'DECISION_ALREADY_RECORDED': return 'Uma decisão diferente já foi registrada para esta versão.'
    case 'QUOTE_NOT_DECIDABLE': return 'Este orçamento não está disponível para decisão.'
    case 'RATE_LIMITED': return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
    default: return `Não foi possível registrar a ${action}. Tente novamente.`
  }
}
