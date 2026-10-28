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
      phoneTitle="Bem-vindo(a)"
      phoneLead="Acompanhe seus projetos de forma simples e segura."
      phoneFooter={<>Não tem conta? <a href="/signup" className="b-link">Criar conta</a></>}
    >
      <form className="auth__fields" onSubmit={handleSubmit}>
        {registered && <AuthAlert tone="ok">Cadastro feito. Entre com o email e a senha que você criou.</AuthAlert>}
        {error && <AuthAlert tone="error" id="login-error">{error}</AuthAlert>}

        <label className="b-field">
          <span className="b-field__label">Email</span>
          <span className="auth__iconed">
            <svg className="auth__field-icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
            </svg>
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
          </span>
        </label>

        <div className="b-field auth__pw">
          <div className="b-field__row">
            <label htmlFor="login-password" className="b-field__label">Senha</label>
            <Link to="/forgot-password" className="auth__forgot">Esqueceu a senha?</Link>
          </div>
          <div className="auth__iconed">
            <svg className="auth__field-icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
              <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
            </svg>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              {...errorProps}
            />
          </div>
        </div>

        <button type="submit" className="b-btn b-btn--brick b-btn--block auth__submit" disabled={loading}>
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  )
}
