import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/axios'
import { useAuthStore } from '@/stores/authStore'
import { useConfirm } from '@/components/useConfirm'
import { errorMessage } from './api'

type Connection = { status: 'STOPPED' | 'CONNECTING' | 'QR' | 'CONNECTED' | 'LOGGED_OUT'; phone: string | null; qr: string | null; pairingCode: string | null }
type Action = { mode: 'qr' } | { mode: 'code'; phone: string } | { disconnect: true }
const labels: Record<Connection['status'], string> = { STOPPED: 'Desconectado', CONNECTING: 'Preparando conexão', QR: 'Aguardando seu WhatsApp', CONNECTED: 'WhatsApp conectado', LOGGED_OUT: 'Desconectado' }

export function WhatsappConnection({ ready, trackingEnabled, trackingBusy, onEnableTracking }: { ready: boolean; trackingEnabled: boolean; trackingBusy: boolean; onEnableTracking: () => void }) {
  const user = useAuthStore(state => state.user)
  const qc = useQueryClient()
  const key = ['whatsapp-pairing', user?.userId, user?.organizationId]
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<Connection>('/integrations/whatsapp/connection')).data,
    enabled: ready,
    gcTime: 0, staleTime: 0, retry: false,
    refetchInterval: current => ['QR', 'CONNECTING'].includes(current.state.data?.status ?? '') ? 2500 : 30000,
    refetchIntervalInBackground: false,
  })
  const [showPhone, setShowPhone] = useState(false)
  const [phone, setPhone] = useState('')
  const { confirm, modal } = useConfirm()
  const mutation = useMutation({
    mutationFn: async (action: Action) => 'disconnect' in action
      ? (await api.delete<Connection>('/integrations/whatsapp/connection')).data
      : (await api.post<Connection>('/integrations/whatsapp/connection', action, { timeout: 35000 })).data,
    onMutate: async () => { await qc.cancelQueries({ queryKey: key }) },
    onSuccess: data => {
      qc.setQueryData(key, data)
      setPhone(''); setShowPhone(false)
      void qc.invalidateQueries({ queryKey: ['whatsapp'] })
    },
    onError: () => { void query.refetch() },
  })
  const state = ready && !query.isError ? query.data : undefined
  const connected = state?.status === 'CONNECTED'
  const pairing = state?.status === 'QR' || state?.status === 'CONNECTING'
  const busy = mutation.isPending || (ready && query.isPending)
  async function disconnect() {
    if (await confirm({ title: connected ? 'Desconectar WhatsApp' : 'Cancelar conexão', message: 'O aparelho do Cantrus será desvinculado e o acompanhamento será pausado. Suas conversas continuam no WhatsApp. Para retomar, conecte o número novamente.', confirmLabel: connected ? 'Desconectar WhatsApp' : 'Cancelar conexão', danger: true })) mutation.mutate({ disconnect: true })
  }
  return <section className="wa-pairing" aria-labelledby="wa-number-title">
    <div className="wa-pairing__head"><h3 id="wa-number-title">Número do WhatsApp</h3>{state && <span className={'p-badge ' + (connected ? 'p-badge--ok' : pairing ? 'p-badge--warn' : '')} role="status">{labels[state.status]}</span>}</div>
    {!ready && <p className="wa-meta">O serviço de conexão ainda precisa ser ativado para sua empresa. O pareamento ficará disponível aqui após essa preparação.</p>}
    {ready && query.isPending && <p role="status">Consultando o número…</p>}
    {query.isError && <div className="wa-problem" role="alert"><p>Não foi possível consultar o número. Tente novamente.</p><button className="p-btn p-btn--secondary" type="button" onClick={() => void query.refetch()}>Consultar conexão</button></div>}
    {connected && <p className="wa-success" role="status">{state.phone ? `Número ${state.phone} conectado.` : 'Seu número está conectado.'} {trackingEnabled ? 'Escolha abaixo as conversas que deseja acompanhar.' : 'Habilite o acompanhamento para escolher as conversas.'}</p>}
    {mutation.isPending && <p role="status">{'disconnect' in mutation.variables ? 'Desconectando…' : 'Preparando o pareamento…'}</p>}
    {mutation.isError && <p className="wa-error" role="alert">{errorMessage(mutation.error)}</p>}
    {!query.isError && state?.status === 'QR' && <div className="wa-pairing__instructions">
      {state.qr && <><p>No WhatsApp do celular, abra <strong>Configurações → Aparelhos conectados → Conectar aparelho</strong> e escaneie o QR Code.</p><img className="wa-pairing__qr" src={state.qr} alt="QR Code para conectar seu WhatsApp ao Cantrus" width={320} height={320} /></>}
      {state.pairingCode && <><p>No WhatsApp, abra <strong>Aparelhos conectados → Conectar aparelho → Conectar com número de telefone</strong> e informe este código:</p><output className="wa-pairing__code" aria-label="Código de pareamento">{state.pairingCode}</output><p className="wa-meta">Se o código expirar, cancele e gere outro.</p></>}
      {!state.qr && !state.pairingCode && <p role="status">Aguardando o código de conexão…</p>}
    </div>}
    {state?.status === 'CONNECTING' && !mutation.isPending && <p role="status">Aguarde enquanto preparamos o acesso ao WhatsApp.</p>}
    <div className="wa-actions">
      {connected && !trackingEnabled && <button type="button" className="p-btn p-btn--primary" disabled={busy || trackingBusy} onClick={onEnableTracking}>Habilitar acompanhamento</button>}
      {!connected && !pairing && <button type="button" className="p-btn p-btn--primary" disabled={!ready || busy} onClick={() => mutation.mutate({ mode: 'qr' })}>Conectar WhatsApp</button>}
      {ready && !connected && !state?.pairingCode && <button type="button" className="p-btn p-btn--secondary" disabled={busy || state?.status === 'CONNECTING'} aria-expanded={showPhone} onClick={() => { setShowPhone(!showPhone); mutation.reset() }}>Conectar pelo número</button>}
      {ready && (connected || pairing) && <button type="button" className={'p-btn ' + (connected ? 'p-btn--quiet-danger' : 'p-btn--ghost')} disabled={busy} onClick={() => void disconnect()}>{connected ? 'Desconectar WhatsApp' : 'Cancelar conexão'}</button>}
    </div>
    {showPhone && !connected && <form className="wa-pairing__phone" onSubmit={event => { event.preventDefault(); mutation.mutate({ mode: 'code', phone: phone.replace(/\D/g, '') }) }}>
      <label className="wa-field">Número com DDI e DDD<input type="tel" inputMode="tel" autoComplete="tel" placeholder="55 11 99999-9999" required minLength={10} maxLength={24} value={phone} aria-describedby="wa-phone-hint" onChange={event => setPhone(event.target.value)} /></label>
      <p id="wa-phone-hint" className="wa-meta">Se estiver usando o Cantrus neste mesmo celular, conecte por código para não precisar escanear a tela.</p>
      <button type="submit" className="p-btn p-btn--primary" disabled={busy || !/^[1-9]\d{9,14}$/.test(phone.replace(/\D/g, ''))}>Gerar código de conexão</button>
    </form>}
    <p className="wa-meta">Conectar o número não envia mensagens. O acompanhamento só começa nas conversas que você escolher.</p>
    {modal}
  </section>
}
