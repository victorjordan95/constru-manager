import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { needsCheckout, subscriptionActionUrl } from '@/features/billing/api'

export function SubscriptionRequiredPage() {
  const navigate = useNavigate()
  const clearAuth = useAuthStore((s) => s.clearAuth)
  const canManageSubscription = useAuthStore((s) => s.user?.role === 'ADMIN')
  const subscriptionStatus = useAuthStore((s) => s.user?.subscriptionStatus)
  const finishSignup = needsCheckout(subscriptionStatus)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleManageSubscription() {
    setError(null)
    setLoading(true)
    try {
      window.location.href = await subscriptionActionUrl(subscriptionStatus)
    } catch {
      setError('Erro ao acessar o portal de pagamento. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    clearAuth()
    void navigate({ to: '/login' })
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-neutral-100)',
      }}
    >
      <div
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          width: 400,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          textAlign: 'center',
        }}
      >
        <h1
          style={{
            fontSize: '1.25rem',
            color: 'var(--color-neutral-900)',
            margin: 0,
            fontFamily: 'var(--font-family)',
          }}
        >
          Cantrus
        </h1>

        <div>
          <h2
            style={{
              fontSize: '1rem',
              fontWeight: 600,
              color: 'var(--color-neutral-900)',
              margin: '0 0 var(--space-1)',
            }}
          >
            Assinatura necessária
          </h2>
          <p style={{ margin: 0, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>
            {finishSignup
              ? 'O pagamento do cadastro não foi concluído. Conclua a assinatura para começar o teste de 7 dias.'
              : 'Seu período de teste encerrou ou houve um problema com o pagamento.'}
          </p>
        </div>

        {error && (
          <p
            style={{
              color: 'var(--color-danger)',
              background: 'var(--color-danger-bg)',
              padding: 'var(--space-1)',
              borderRadius: 4,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            {error}
          </p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
          {canManageSubscription ? <button
            type="button"
            onClick={() => void handleManageSubscription()}
            disabled={loading}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              fontSize: '1rem',
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? 'Aguarde...' : finishSignup ? 'Concluir assinatura' : 'Gerenciar assinatura'}
          </button> : <p>Peça ao administrador da empresa para regularizar a assinatura.</p>}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loading}
            style={{
              background: 'none',
              color: 'var(--color-neutral-600)',
              border: '1px solid var(--color-neutral-300)',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 500,
              fontSize: '1rem',
            }}
          >
            Sair
          </button>
        </div>
      </div>
    </div>
  )
}
