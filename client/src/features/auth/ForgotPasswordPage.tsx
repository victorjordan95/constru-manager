import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { forgotPassword } from './api'
import { AuthAlert, AuthLayout } from './AuthLayout'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch {
      setError('Não foi possível enviar o email. Tente de novo em instantes.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      pageTitle="Recuperar senha"
      headline="Senha esquecida não para a obra."
      sub="Mandamos um link para o seu email e você cria uma senha nova."
      courses={5}
      title="Recuperar senha"
      lead="Informe o email da sua conta."
      footer={<Link to="/login" className="auth__back">Voltar para o login</Link>}
    >
      {sent ? (
        <AuthAlert tone="ok">Se esse email estiver cadastrado, o link chega em alguns minutos. Confira também o spam.</AuthAlert>
      ) : (
        <form className="auth__fields" onSubmit={handleSubmit}>
          {error && <AuthAlert tone="error" id="forgot-error">{error}</AuthAlert>}
          <label className="b-field">
            <span className="b-field__label">Email</span>
            <input
              className="b-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              inputMode="email"
              aria-describedby={error ? 'forgot-error' : undefined}
            />
          </label>
          <button type="submit" className="b-btn b-btn--brick b-btn--block" disabled={loading}>
            {loading ? 'Enviando…' : 'Enviar link'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
