import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { resetPassword } from './api'

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  marginTop: 4,
  boxSizing: 'border-box',
  fontSize: '1rem',
}

export function ResetPasswordPage() {
  const search = useSearch({ from: '/reset-password' })
  const token = (search as { token?: string }).token ?? ''
  const navigate = useNavigate()

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (newPassword.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)
    try {
      await resetPassword(token, newPassword)
      setSuccess(true)
      setTimeout(() => { void navigate({ to: '/login' }) }, 2000)
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      if (code === 'INVALID_TOKEN') {
        setError('Link inválido ou expirado. Solicite um novo.')
      } else {
        setError('Erro ao redefinir a senha. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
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
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          width: 360,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', color: 'var(--color-primary)', margin: 0, fontFamily: 'var(--font-family)' }}>
          Cantrus
        </h1>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
          Defina sua nova senha.
        </p>

        {success ? (
          <p
            style={{
              color: 'var(--color-success)',
              background: 'var(--color-success-bg)',
              padding: 'var(--space-1)',
              borderRadius: 6,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            Senha redefinida com sucesso! Redirecionando para o login...
          </p>
        ) : (
          <>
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
            <label>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Nova senha</span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                style={inputStyle}
              />
            </label>
            <label>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Confirmar nova senha</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                style={inputStyle}
              />
            </label>
            <button
              type="submit"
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
              {loading ? 'Salvando...' : 'Redefinir senha'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
