import { useState } from 'react'
import { changePassword } from './api'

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

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (newPassword.length < 8) {
      setError('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)
    try {
      await changePassword(currentPassword, newPassword)
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      if (code === 'INVALID_CURRENT_PASSWORD') {
        setError('Senha atual incorreta.')
      } else {
        setError('Erro ao alterar a senha. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 480 }}>
      <h2 style={{ marginTop: 0, marginBottom: 'var(--space-3)', fontSize: '1.125rem' }}>
        Alterar senha
      </h2>
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        {success && (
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
            Senha alterada com sucesso!
          </p>
        )}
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
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Senha atual</span>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
            style={inputStyle}
          />
        </label>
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
          {loading ? 'Salvando...' : 'Alterar senha'}
        </button>
      </form>
    </div>
  )
}
