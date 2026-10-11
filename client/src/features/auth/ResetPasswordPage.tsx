import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { resetPassword } from './api'
import { AuthAlert, AuthLayout } from './AuthLayout'
import { PasswordInput } from './PasswordInput'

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
      setError('A senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('As duas senhas não são iguais. Digite de novo.')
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
        setError('Este link expirou ou já foi usado. Peça um novo em Recuperar senha.')
      } else {
        setError('Não foi possível salvar a senha. Tente de novo.')
      }
    } finally {
      setLoading(false)
    }
  }

  const errorProps = error ? { 'aria-describedby': 'reset-error' } : {}

  return (
    <AuthLayout
      pageTitle="Nova senha"
      headline="Chave nova, mesma obra."
      sub="Tudo continua onde você deixou. Só a senha muda."
      courses={6}
      title="Nova senha"
      lead="Use pelo menos 8 caracteres."
      footer={<Link to="/login" className="auth__back">Voltar para o login</Link>}
    >
      {success ? (
        <AuthAlert tone="ok">Senha salva. Levando você para o login…</AuthAlert>
      ) : (
        <form className="auth__fields" onSubmit={handleSubmit}>
          {error && <AuthAlert tone="error" id="reset-error">{error}</AuthAlert>}
          <div className="b-field">
            <label htmlFor="reset-password" className="b-field__label">Nova senha</label>
            <PasswordInput id="reset-password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" {...errorProps} />
          </div>
          <div className="b-field">
            <label htmlFor="reset-confirm" className="b-field__label">Confirmar nova senha</label>
            <PasswordInput id="reset-confirm" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" {...errorProps} />
          </div>
          <button type="submit" className="b-btn b-btn--brick b-btn--block" disabled={loading}>
            {loading ? 'Salvando…' : 'Salvar nova senha'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
