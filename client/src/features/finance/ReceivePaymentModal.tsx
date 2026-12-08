import { useEffect, useId, useState } from 'react'
import { useRecordInstallmentPayment, useRecordSalePayment } from './hooks'
import type { Receivable } from './types'
import { centsToMasked, maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import { formatCurrency } from '@/lib/format'
import { newIdempotencyKey } from './api'
import { resolveAttemptKey, type PaymentAttemptKey } from './paymentAttempt'

interface ReceivePaymentModalProps {
  target: Receivable | null
  onClose: () => void
  onSuccess?: () => void
}

function getErrorCode(error: unknown): string | undefined {
  return (error as { response?: { data?: { code?: string } } })?.response?.data?.code
}

function paymentErrorMessage(error: unknown): string {
  switch (getErrorCode(error)) {
    case 'PAYMENT_TOO_LARGE': return 'O valor excede o saldo restante.'
    case 'ALREADY_PAID': return 'Este recebível já foi quitado.'
    case 'IDEMPOTENCY_CONFLICT': return 'Esta tentativa já foi usada com outro valor.'
    case 'NOT_FOUND': return 'Recebível não encontrado ou fora da sua organização.'
    default: return 'Não foi possível registrar o recebimento. Tente novamente.'
  }
}

export function ReceivePaymentModal({ target, onClose, onSuccess }: ReceivePaymentModalProps) {
  const installmentMutation = useRecordInstallmentPayment()
  const saleMutation = useRecordSalePayment()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('PIX')
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [attemptKey, setAttemptKey] = useState<PaymentAttemptKey | null>(null)
  const titleId = useId()
  const isPending = installmentMutation.isPending || saleMutation.isPending

  /* eslint-disable react-hooks/set-state-in-effect -- reset form when a new receivable is opened */
  useEffect(() => {
    if (target) {
      setAmount(centsToMasked(target.remainingAmount))
      setMethod('PIX')
      setNote('')
      setLocalError(null)
    }
  }, [target])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!target) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isPending) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isPending, onClose, target])

  if (!target) return null
  const currentTarget = target

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)
    const amountInCents = parseCurrencyInput(amount)
    if (amountInCents <= 0) {
      setLocalError('Informe um valor maior que zero.')
      return
    }
    if (amountInCents > currentTarget.remainingAmount) {
      setLocalError('O valor não pode superar o saldo restante.')
      return
    }

    const nextAttemptKey = resolveAttemptKey(
      attemptKey,
      currentTarget.kind,
      currentTarget.id,
      amountInCents,
      newIdempotencyKey,
    )
    setAttemptKey(nextAttemptKey)

    try {
      const input = {
        amount: amountInCents,
        method: method.trim() || undefined,
        note: note.trim() || undefined,
        idempotencyKey: nextAttemptKey.key,
      }
      if (currentTarget.kind === 'SALE') {
        await saleMutation.mutateAsync({ id: currentTarget.saleId, input })
      } else {
        await installmentMutation.mutateAsync({ id: currentTarget.id, input })
      }
      setAttemptKey(null)
      onSuccess?.()
      onClose()
    } catch (error) {
      setLocalError(paymentErrorMessage(error))
    }
  }

  return (
    <div
      className="no-print"
      style={overlayStyle}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isPending) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} style={modalStyle}>
        <div style={headerStyle}>
          <div>
            <p style={eyebrowStyle}>Recebimento</p>
            <h2 id={titleId} style={{ margin: 0, fontSize: '1.25rem', color: 'var(--color-neutral-900)' }}>
              Registrar entrada
            </h2>
          </div>
          <button type="button" onClick={onClose} disabled={isPending} style={closeButtonStyle} aria-label="Fechar recebimento">
            ×
          </button>
        </div>

        <div style={summaryStyle}>
          <div>
            <span style={summaryLabelStyle}>Cliente</span>
            <strong>{target.clientName}</strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={summaryLabelStyle}>Saldo restante</span>
            <strong style={{ color: 'var(--color-neutral-900)', fontSize: '1.25rem' }}>{formatCurrency(target.remainingAmount)}</strong>
          </div>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)}>
          <div style={fieldStyle}>
            <label htmlFor="receive-payment-amount" style={labelStyle}>Valor recebido (R$)</label>
            <input
              id="receive-payment-amount"
              autoFocus
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(maskCurrency(event.target.value))}
              placeholder="0,00"
              aria-describedby="receive-payment-help"
              style={inputStyle}
            />
            <span id="receive-payment-help" style={helpStyle}>Você pode registrar uma parte agora e completar depois.</span>
          </div>

          <div style={fieldStyle}>
            <label htmlFor="receive-payment-method" style={labelStyle}>Forma de recebimento</label>
            <select id="receive-payment-method" value={method} onChange={(event) => setMethod(event.target.value)} style={inputStyle}>
              <option value="PIX">PIX</option>
              <option value="TRANSFER">Transferência</option>
              <option value="CASH">Dinheiro</option>
              <option value="CARD">Cartão</option>
              <option value="OTHER">Outra</option>
            </select>
          </div>

          <div style={fieldStyle}>
            <label htmlFor="receive-payment-note" style={labelStyle}>Observação (opcional)</label>
            <textarea
              id="receive-payment-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Ex.: comprovante enviado pelo cliente"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>

          {localError && <p role="alert" style={errorStyle}>{localError}</p>}

          <div style={actionsStyle}>
            <button type="button" onClick={onClose} disabled={isPending} style={secondaryButtonStyle}>Cancelar</button>
            <button type="submit" disabled={isPending} style={{ ...primaryButtonStyle, opacity: isPending ? 0.7 : 1 }}>
              {isPending ? 'Registrando...' : 'Confirmar recebimento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  background: 'rgba(15, 23, 42, 0.45)',
}

const modalStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: 520,
  maxHeight: 'calc(100vh - 32px)',
  overflowY: 'auto',
  padding: 20,
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 12,
  background: 'var(--color-surface)',
  boxShadow: '0 20px 45px rgba(15, 23, 42, 0.18)',
}

const headerStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }
const eyebrowStyle: React.CSSProperties = { margin: '0 0 4px', color: 'var(--color-neutral-600)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }
const summaryStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 18, padding: 12, border: '1px solid var(--color-neutral-300)', borderRadius: 8, background: 'var(--color-primary-bg)', color: 'var(--color-neutral-900)' }
const summaryLabelStyle: React.CSSProperties = { display: 'block', marginBottom: 4, color: 'var(--color-neutral-600)', fontSize: '0.75rem' }
const fieldStyle: React.CSSProperties = { marginBottom: 16 }
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: 6, fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-800)' }
const helpStyle: React.CSSProperties = { display: 'block', marginTop: 5, color: 'var(--color-neutral-600)', fontSize: '0.75rem' }
const inputStyle: React.CSSProperties = { boxSizing: 'border-box', width: '100%', border: '1px solid var(--color-neutral-300)', borderRadius: 6, padding: '10px 12px', background: 'var(--color-surface)', color: 'var(--color-neutral-900)', fontSize: '1rem' }
const errorStyle: React.CSSProperties = { margin: '0 0 16px', padding: '10px 12px', border: '1px solid var(--color-danger)', borderRadius: 6, background: 'var(--color-danger-bg)', color: 'var(--color-danger)', fontSize: '0.875rem' }
const actionsStyle: React.CSSProperties = { display: 'flex', justifyContent: 'flex-end', gap: 8 }
const primaryButtonStyle: React.CSSProperties = { border: 'none', borderRadius: 6, padding: '10px 14px', background: 'var(--color-primary)', color: 'var(--color-surface)', cursor: 'pointer', fontWeight: 700 }
const secondaryButtonStyle: React.CSSProperties = { border: '1px solid var(--color-neutral-300)', borderRadius: 6, padding: '10px 14px', background: 'var(--color-neutral-100)', color: 'var(--color-neutral-900)', cursor: 'pointer', fontWeight: 600 }
const closeButtonStyle: React.CSSProperties = { width: 34, height: 34, border: '1px solid var(--color-neutral-300)', borderRadius: 999, background: 'var(--color-surface)', color: 'var(--color-neutral-700)', cursor: 'pointer', fontSize: '1.25rem', lineHeight: 1 }
