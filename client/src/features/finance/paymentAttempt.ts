export interface PaymentAttemptKey {
  key: string
  targetKind: 'INSTALLMENT' | 'SALE'
  targetId: string
  amount: number
}

/**
 * Resolves the Idempotency-Key for a payment attempt: reuses the current key when retrying
 * the same amount against the same target (so a retry after a failed-without-definitive-response
 * send is treated as the same payment by the server), and mints a new one when the amount or the
 * target changed.
 */
export function resolveAttemptKey(
  current: PaymentAttemptKey | null,
  targetKind: 'INSTALLMENT' | 'SALE',
  targetId: string,
  amount: number,
  makeKey: () => string,
): PaymentAttemptKey {
  if (current && current.targetKind === targetKind && current.targetId === targetId && current.amount === amount) {
    return current
  }
  return { key: makeKey(), targetKind, targetId, amount }
}
