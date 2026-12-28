import { useState } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { signup } from '@/features/billing/api'
import { readAttribution } from '@/lib/attribution'
import { AuthAlert, AuthLayout } from '@/features/auth/AuthLayout'
import { PasswordInput } from '@/features/auth/PasswordInput'
import type { AxiosError } from 'axios'

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

type FieldErrors = { companyName?: string; email?: string; password?: string; confirmPassword?: string }

/** aria wiring for a field that may carry an inline error below it */
const fieldAria = (errors: FieldErrors, key: keyof FieldErrors) =>
  errors[key] ? { 'aria-invalid': true, 'aria-describedby': `signup-${key}-error` } : {}

/** aria wiring for a required field with a hidden "campo obrigatório" hint, plus any inline error */
const requiredFieldAria = (errors: FieldErrors, key: keyof FieldErrors) => {
  const ids = [`signup-${key}-required`]
  if (errors[key]) ids.push(`signup-${key}-error`)
  return {
    ...(errors[key] ? { 'aria-invalid': true } : {}),
    'aria-describedby': ids.join(' '),
  }
}

function RequiredHint({ name }: { name: keyof FieldErrors }) {
  return <span className="sr-only" id={`signup-${name}-required`}>Campo obrigatório.</span>
}

function FieldError({ errors, name }: { errors: FieldErrors; name: keyof FieldErrors }) {
  return errors[name] ? <span className="b-field__error" id={`signup-${name}-error`}>{errors[name]}</span> : null
}

export function SignupPage() {
  const search = useSearch({ from: '/signup' })

  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  function validate(): boolean {
    const errors: FieldErrors = {}
    if (!companyName || companyName.trim().length < 2) {
      errors.companyName = 'Escreva o nome da empresa (pelo menos 2 letras).'
    }
    if (!email || !validateEmail(email)) {
      errors.email = 'Confira o email. Exemplo: contato@suaempresa.com.br'
    }
    if (!password || password.length < 8) {
      errors.password = 'A senha precisa ter pelo menos 8 caracteres.'
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'As duas senhas não são iguais.'
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setGlobalError(null)
    setFieldErrors({})
    if (!validate()) return
    setLoading(true)
    try {
      const { checkoutUrl } = await signup({
        companyName: companyName.trim(),
        email: email.trim(),
        password,
        ...readAttribution(),
      })
      window.location.href = checkoutUrl
    } catch (err) {
      const axiosError = err as AxiosError<{ code?: string }>
      if (axiosError.response?.data?.code === 'EMAIL_TAKEN') {
        setGlobalError('Este email já tem conta. Entre com ele (se o pagamento não foi concluído, você termina por lá) ou recupere a senha.')
      } else {
        setGlobalError('Não foi possível criar a conta. Tente de novo.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      pageTitle="Criar conta"
      headline="Feche a próxima obra sabendo quanto sobra."
      sub="7 dias grátis, depois R$ 149/mês. 3 usuários, sem fidelidade."
      courses={2}
      title="Criar conta"
      lead="No próximo passo, você informa os dados de pagamento. O teste dura 7 dias e a primeira cobrança de R$ 149/mês acontece no 8º dia."
      footer={
        <>
          <p className="auth__alt">Já tem conta? <Link to="/login" className="b-link">Entrar</Link></p>
          <p className="auth__alt"><a href="/#obra" className="b-link">Ver exemplo de uma obra</a></p>
        </>
      }
    >
      <form className="auth__fields" onSubmit={handleSubmit} noValidate>
        {search?.canceled && (
          <AuthAlert tone="wait">Pagamento não concluído. Sua conta já foi criada: entre com o mesmo email e senha para concluir a assinatura.</AuthAlert>
        )}
        {globalError && <AuthAlert tone="error">{globalError}</AuthAlert>}

        <label className="b-field">
          <span className="b-field__label">
            Nome da empresa <span className="b-field__required" aria-hidden="true">*</span>
          </span>
          <input
            className="b-input"
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            autoComplete="organization"
            required
            aria-required="true"
            {...requiredFieldAria(fieldErrors, 'companyName')}
          />
          <RequiredHint name="companyName" />
          <FieldError errors={fieldErrors} name="companyName" />
        </label>

        <label className="b-field">
          <span className="b-field__label">
            Email <span className="b-field__required" aria-hidden="true">*</span>
          </span>
          <input
            className="b-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            inputMode="email"
            required
            aria-required="true"
            {...requiredFieldAria(fieldErrors, 'email')}
          />
          <RequiredHint name="email" />
          <FieldError errors={fieldErrors} name="email" />
        </label>

        <div className="b-field">
          <label htmlFor="signup-password" className="b-field__label">Senha</label>
          <PasswordInput id="signup-password" value={password} onChange={setPassword} autoComplete="new-password" {...fieldAria(fieldErrors, 'password')} />
          <FieldError errors={fieldErrors} name="password" />
        </div>

        <div className="b-field">
          <label htmlFor="signup-confirm" className="b-field__label">Confirmar senha</label>
          <PasswordInput id="signup-confirm" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" {...fieldAria(fieldErrors, 'confirmPassword')} />
          <FieldError errors={fieldErrors} name="confirmPassword" />
        </div>

        <button type="submit" className="b-btn b-btn--brick b-btn--block" disabled={loading}>
          {loading ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>
    </AuthLayout>
  )
}
