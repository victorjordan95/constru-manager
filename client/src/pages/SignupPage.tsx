import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { signup } from '@/features/billing/api'
import type { AxiosError } from 'axios'

type SignupSearch = { canceled?: string }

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

const errorStyle: React.CSSProperties = {
  color: 'var(--color-danger)',
  fontSize: '0.75rem',
  marginTop: 2,
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function SignupPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/signup' }) as SignupSearch

  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    companyName?: string
    email?: string
    password?: string
    confirmPassword?: string
  }>({})

  function validate(): boolean {
    const errors: typeof fieldErrors = {}
    if (!companyName || companyName.trim().length < 2) {
      errors.companyName = 'Nome da empresa deve ter pelo menos 2 caracteres.'
    }
    if (!email || !validateEmail(email)) {
      errors.email = 'Informe um e-mail válido.'
    }
    if (!password || password.length < 8) {
      errors.password = 'A senha deve ter pelo menos 8 caracteres.'
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'As senhas não coincidem.'
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setGlobalError(null)
    if (!validate()) return
    setLoading(true)
    try {
      const { checkoutUrl } = await signup({
        companyName: companyName.trim(),
        email: email.trim(),
        password,
      })
      window.location.href = checkoutUrl
    } catch (err) {
      const axiosError = err as AxiosError<{ code?: string }>
      if (axiosError.response?.data?.code === 'EMAIL_TAKEN') {
        setGlobalError('Este e-mail já está cadastrado.')
      } else {
        setGlobalError('Erro ao criar conta. Tente novamente.')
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
          width: 400,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1
          style={{
            fontSize: '1.25rem',
            color: 'var(--color-primary)',
            margin: 0,
            fontFamily: 'var(--font-family)',
          }}
        >
          Cantrus
        </h1>
        <p style={{ margin: 0, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>
          Crie sua conta e comece seu período de teste.
        </p>

        {search?.canceled === 'true' && (
          <div
            style={{
              background: 'var(--color-warning-bg, #fff8e1)',
              border: '1px solid var(--color-warning, #f9a825)',
              borderRadius: 4,
              padding: 'var(--space-1)',
              fontSize: '0.875rem',
              color: 'var(--color-neutral-800)',
            }}
          >
            Cadastro não finalizado. Clique em <strong>Criar conta</strong> para tentar novamente.
          </div>
        )}

        {globalError && (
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
            {globalError}
          </p>
        )}

        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
            Nome da empresa
          </span>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            autoComplete="organization"
            style={{
              ...inputStyle,
              borderColor: fieldErrors.companyName
                ? 'var(--color-danger)'
                : 'var(--color-neutral-300)',
            }}
          />
          {fieldErrors.companyName && <span style={errorStyle}>{fieldErrors.companyName}</span>}
        </label>

        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            style={{
              ...inputStyle,
              borderColor: fieldErrors.email ? 'var(--color-danger)' : 'var(--color-neutral-300)',
            }}
          />
          {fieldErrors.email && <span style={errorStyle}>{fieldErrors.email}</span>}
        </label>

        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Senha</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            style={{
              ...inputStyle,
              borderColor: fieldErrors.password
                ? 'var(--color-danger)'
                : 'var(--color-neutral-300)',
            }}
          />
          {fieldErrors.password && <span style={errorStyle}>{fieldErrors.password}</span>}
        </label>

        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
            Confirmar senha
          </span>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            style={{
              ...inputStyle,
              borderColor: fieldErrors.confirmPassword
                ? 'var(--color-danger)'
                : 'var(--color-neutral-300)',
            }}
          />
          {fieldErrors.confirmPassword && (
            <span style={errorStyle}>{fieldErrors.confirmPassword}</span>
          )}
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
          {loading ? 'Criando conta...' : 'Criar conta'}
        </button>

        <p style={{ margin: 0, textAlign: 'center', fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
          Já tem uma conta?{' '}
          <button
            type="button"
            onClick={() => void navigate({ to: '/login' })}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-primary)',
              cursor: 'pointer',
              padding: 0,
              fontSize: '0.875rem',
              fontWeight: 600,
              textDecoration: 'underline',
            }}
          >
            Entrar
          </button>
        </p>
      </form>
    </div>
  )
}
