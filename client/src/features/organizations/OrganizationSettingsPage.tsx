import { useState, useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useCurrentOrganization, useUploadOrgLogo, useUpdateOrgSettings } from './hooks'
import { getBillingPortalUrl } from '@/features/billing/api'
import { PageLoading } from '@/components/PageLoading'

export function OrganizationSettingsPage() {
  const { user } = useAuthStore()
  const { data: org, isLoading } = useCurrentOrganization()
  const uploadMutation = useUploadOrgLogo()
  const settingsMutation = useUpdateOrgSettings()

  const [preview, setPreview] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [logoSuccess, setLogoSuccess] = useState(false)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [nextQuoteNumber, setNextQuoteNumber] = useState('')
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [settingsSuccess, setSettingsSuccess] = useState(false)

  const [billingLoading, setBillingLoading] = useState(false)
  const [billingError, setBillingError] = useState<string | null>(null)

  useEffect(() => {
    if (org) {
      setName(org.name ?? '')
      setAddress(org.address ?? '')
      setEmail(org.email ?? '')
      setPhone(org.phone ?? '')
      setNextQuoteNumber(String(org.nextQuoteNumber))
    }
  }, [org])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Arquivo muito grande. Máximo: 2 MB.')
      return
    }
    setLogoError(null)
    setLogoSuccess(false)
    setSelectedFile(file)
    setPreview(URL.createObjectURL(file))
  }

  async function handleLogoSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedFile || !user?.organizationId) return
    setLogoError(null)
    setLogoSuccess(false)
    try {
      await uploadMutation.mutateAsync({ id: user.organizationId, file: selectedFile })
      setLogoSuccess(true)
      setSelectedFile(null)
      setPreview(null)
    } catch {
      setLogoError('Erro ao fazer upload. Tente novamente.')
    }
  }

  async function handleSettingsSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSettingsError(null)
    setSettingsSuccess(false)
    const num = parseInt(nextQuoteNumber, 10)
    if (isNaN(num) || num < 1) {
      setSettingsError('Número inicial do orçamento deve ser um inteiro positivo.')
      return
    }
    try {
      await settingsMutation.mutateAsync({
        name: name || undefined,
        address: address || undefined,
        email: email || undefined,
        phone: phone || undefined,
        nextQuoteNumber: num,
      })
      setSettingsSuccess(true)
    } catch {
      setSettingsError('Erro ao salvar configurações. Tente novamente.')
    }
  }

  async function handleManageBilling() {
    setBillingError(null)
    setBillingLoading(true)
    try {
      const { portalUrl } = await getBillingPortalUrl()
      window.location.href = portalUrl
    } catch {
      setBillingError('Erro ao acessar o portal de assinatura. Tente novamente.')
    } finally {
      setBillingLoading(false)
    }
  }

  const subscriptionStatusLabel: Record<string, string> = {
    trialing: 'Em teste',
    active: 'Ativo',
    past_due: 'Pagamento pendente',
    canceled: 'Cancelado',
  }

  if (isLoading) return <PageLoading />

  const currentLogo = preview ?? org?.logoUrl ?? null

  const inputStyle: React.CSSProperties = {
    padding: 'var(--space-1)',
    borderRadius: 4,
    border: '1px solid var(--color-neutral-300)',
    fontSize: '1rem',
    width: '100%',
  }
  const labelTextStyle: React.CSSProperties = {
    fontSize: '0.875rem',
    color: 'var(--color-neutral-600)',
    fontWeight: 500,
  }

  return (
    <div className="app-page--wide">
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Configurações</h1>

      <div className="settings-grid">

      {/* ── Dados da empresa ── */}
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 8,
          border: '1px solid var(--color-neutral-300)',
          padding: 'var(--space-3)',
        }}
      >
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Dados da empresa</h2>
        <form
          onSubmit={(e) => void handleSettingsSubmit(e)}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>Nome da empresa</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Minha Construtora Ltda."
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>Endereço</span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua Exemplo, nº 123, Bairro — Cidade"
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>E-mail</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contato@empresa.com"
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>Telefone</span>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-9999"
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>Próximo nº de orçamento</span>
            <input
              type="number"
              min="1"
              value={nextQuoteNumber}
              onChange={(e) => setNextQuoteNumber(e.target.value)}
              style={{ ...inputStyle, width: 140 }}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
              O próximo orçamento criado receberá este número.
            </span>
          </label>

          {settingsError && (
            <p style={{ color: 'var(--color-danger)', fontSize: '0.875rem' }}>{settingsError}</p>
          )}
          {settingsSuccess && (
            <p style={{ color: 'var(--color-success)', fontSize: '0.875rem' }}>Configurações salvas!</p>
          )}

          <button
            type="submit"
            disabled={settingsMutation.isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: settingsMutation.isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: settingsMutation.isPending ? 0.6 : 1,
              alignSelf: 'flex-start',
            }}
          >
            {settingsMutation.isPending ? 'Salvando...' : 'Salvar dados'}
          </button>
        </form>
      </div>

      {/* ── Logo ── */}
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 8,
          border: '1px solid var(--color-neutral-300)',
          padding: 'var(--space-3)',
        }}
      >
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Logo da empresa</h2>

        <div
          style={{
            width: 120,
            height: 120,
            border: '1px dashed var(--color-neutral-300)',
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 'var(--space-2)',
            background: 'var(--color-neutral-100)',
            overflow: 'hidden',
          }}
        >
          {currentLogo ? (
            <img
              src={currentLogo}
              alt="Logo da empresa"
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
            />
          ) : (
            <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)' }}>Sem logo</span>
          )}
        </div>

        <form onSubmit={(e) => void handleLogoSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={labelTextStyle}>Selecionar imagem (máx. 2 MB)</span>
            <input type="file" accept="image/*" onChange={handleFileChange} style={{ fontSize: '0.875rem' }} />
          </label>

          {logoError && <p style={{ color: 'var(--color-danger)', fontSize: '0.875rem' }}>{logoError}</p>}
          {logoSuccess && <p style={{ color: 'var(--color-success)', fontSize: '0.875rem' }}>Logo atualizado com sucesso!</p>}

          <button
            type="submit"
            disabled={!selectedFile || uploadMutation.isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: !selectedFile || uploadMutation.isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: !selectedFile || uploadMutation.isPending ? 0.6 : 1,
              alignSelf: 'flex-start',
            }}
          >
            {uploadMutation.isPending ? 'Enviando...' : 'Salvar logo'}
          </button>
        </form>
      </div>

      {/* ── Assinatura ── */}
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 8,
          border: '1px solid var(--color-neutral-300)',
          padding: 'var(--space-3)',
        }}
      >
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Assinatura</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>
              Status atual:{' '}
            </span>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-neutral-900)' }}>
              {subscriptionStatusLabel[user?.subscriptionStatus ?? ''] ?? '—'}
            </span>
          </div>

          {billingError && (
            <p style={{ color: 'var(--color-danger)', fontSize: '0.875rem', margin: 0 }}>{billingError}</p>
          )}

          <button
            type="button"
            onClick={() => void handleManageBilling()}
            disabled={billingLoading}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: billingLoading ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: billingLoading ? 0.6 : 1,
              alignSelf: 'flex-start',
            }}
          >
            {billingLoading ? 'Aguarde...' : 'Gerenciar assinatura'}
          </button>
        </div>
      </div>

      </div>
    </div>
  )
}
