import { useState } from 'react'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { WorkSection } from './WorkSection'
import { portalShareWhatsAppUrl, portalUrl, useCreatePortal, usePortalStatus, useRevokePortal, useUpdatePortal } from './portal'

type Props = { workId: string; workName: string; companyName: string; canEdit: boolean; visible: { entries: number; documents: number } }

export function WorkPortalCard({ workId, workName, companyName, canEdit, visible }: Props) {
  const { data: status } = usePortalStatus(workId)
  const createPortal = useCreatePortal()
  const updatePortal = useUpdatePortal()
  const revokePortal = useRevokePortal()
  const { confirm, modal } = useConfirm()
  const toast = useToast()
  const [freshUrl, setFreshUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function generate() {
    try {
      const { token } = await createPortal.mutateAsync(workId)
      setFreshUrl(portalUrl(token))
      setCopied(false)
    } catch {
      toast.error('Não foi possível gerar o link.')
    }
  }

  async function regenerate() {
    const ok = await confirm({ title: 'Gerar novo link?', message: 'O link atual deixará de funcionar para o cliente.', confirmLabel: 'Gerar novo link', danger: true })
    if (ok) await generate()
  }

  async function revoke() {
    const ok = await confirm({ title: 'Revogar link?', message: 'O cliente perderá o acesso ao acompanhamento da obra.', confirmLabel: 'Revogar link', danger: true })
    if (!ok) return
    try {
      await revokePortal.mutateAsync(workId)
      setFreshUrl(null)
    } catch {
      toast.error('Não foi possível revogar o link.')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(freshUrl ?? '')
      setCopied(true)
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.')
    }
  }

  return (
    <WorkSection name="portal" title="Portal do cliente" summary={status ? (status.active ? 'Ativo' : 'Inativo') : undefined}>
      {status && !status.active && (
        <>
          <p className="works-list__muted">Crie um link para o cliente acompanhar etapas, fotos e pagamentos. Só aparece o que você marcar como visível.</p>
          {canEdit && <button type="button" className="works-action-button works-action-button--primary" onClick={() => void generate()} disabled={createPortal.isPending}>Gerar link</button>}
        </>
      )}
      {freshUrl && (
        <div className="works-portal__fresh">
          <input readOnly aria-label="Link do portal do cliente" value={freshUrl} onFocus={(event) => event.currentTarget.select()} />
          <div className="works-portal__actions">
            <button type="button" className="works-action-button" onClick={() => void copy()}>{copied ? 'Link copiado' : 'Copiar link'}</button>
            <a className="works-action-button" href={portalShareWhatsAppUrl({ companyName, workName, url: freshUrl })} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
          </div>
          <p className="works-list__muted">Guarde ou envie agora. Por segurança o link completo não fica salvo; para enviar de novo, gere outro.</p>
        </div>
      )}
      {status?.active && (
        <div className="works-portal__active">
          <p className="works-list__muted">
            Ativo desde {new Date(status.createdAt).toLocaleDateString('pt-BR')}
            {' · '}
            {status.lastViewedAt ? `Visto pelo cliente em ${new Date(status.lastViewedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Ainda não acessado'}
          </p>
          <label className="works-portal__check">
            <input type="checkbox" checked={status.showFinancial} disabled={!canEdit || updatePortal.isPending} onChange={(event) => updatePortal.mutate({ workId, showFinancial: event.target.checked }, { onError: () => toast.error('Não foi possível salvar a opção.') })} />
            Mostrar pagamentos ao cliente
          </label>
          {canEdit && (
            <div className="works-portal__actions">
              <button type="button" className="works-action-button" onClick={() => void regenerate()} disabled={createPortal.isPending}>Gerar novo link</button>
              <button type="button" className="works-action-button works-action-button--danger" onClick={() => void revoke()} disabled={revokePortal.isPending}>Revogar link</button>
            </div>
          )}
        </div>
      )}
      <p className="works-list__muted">{visible.entries} registros e {visible.documents} documentos visíveis ao cliente</p>
      {modal}
    </WorkSection>
  )
}
