import { useState, useEffect } from 'react'
import { useNavigate, useSearch, Link } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { decodeToken } from '@/lib/jwt'
import { login } from './api'
import { AuthAlert, AuthLayout } from './AuthLayout'
import { PasswordInput } from './PasswordInput'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()
  const search = useSearch({ from: '/login' })
  // The effect below strips ?registered from the URL, so keep the first value for the banner.
  const [registered] = useState(!!search?.registered)

  useEffect(() => {
    if (search?.registered) {
      void navigate({ to: '/login', search: {}, replace: true })
    }
  }, [navigate, search?.registered])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const { accessToken } = await login(email, password)
      setAuth(accessToken, decodeToken(accessToken))
      void navigate({ to: '/home' })
    } catch {
      setError('Email ou senha inválidos.')
    } finally {
      setLoading(false)
    }
  }

  const errorProps = error ? { 'aria-invalid': true, 'aria-describedby': 'login-error' } : {}

  return (
    <AuthLayout
      pageTitle="Entrar"
      headline="Cada real da obra, onde você deixou."
      sub="Orçamentos, etapas e o caixa da construtora no mesmo lugar."
      courses={8}
      title="Entrar"
      lead={<>Ainda não usa o Cantrus? <a href="/signup" className="b-link">Teste 7 dias grátis</a></>}
    >
      <form className="auth__fields" onSubmit={handleSubmit}>
        {registered && <AuthAlert tone="ok">Cadastro feito. Entre com o email e a senha que você criou.</AuthAlert>}
        {error && <AuthAlert tone="error" id="login-error">{error}</AuthAlert>}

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
            {...errorProps}
          />
        </label>

        <div className="b-field">
          <div className="b-field__row">
            <label htmlFor="login-password" className="b-field__label">Senha</label>
            <Link to="/forgot-password" className="auth__forgot">Esqueceu a senha?</Link>
          </div>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            {...errorProps}
          />
        </div>

        <button type="submit" className="b-btn b-btn--brick b-btn--block" disabled={loading}>
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  )
}
