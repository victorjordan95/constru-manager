import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Breadcrumb } from '@/components/Breadcrumb'
import { PageLoading } from '@/components/PageLoading'
import { useConfirm } from '@/components/useConfirm'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/stores/toastStore'
import {
  useAddWorkNote,
  useApplyTemplate,
  useCreateStage,
  useDeleteStage,
  useReorderStages,
  useUpdateStage,
  useUpdateWork,
  useWork,
  useWorkTemplates,
  useWorkUsers,
} from './hooks'
import type { CreateStagePayload, UpdateStagePayload, UpdateWorkPayload, WorkStage, WorkStatus } from './types'
import { formatWorkDate, formatWorkStatus } from './works.utils'
import { WorkStageEditor } from './WorkStageEditor'
import { WorkStatusBadge } from './WorkStatusBadge'
import './works.css'

const WORK_STATUSES: Array<{ value: WorkStatus; label: string }> = [
  { value: 'PLANNING', label: 'Planejamento' },
  { value: 'IN_PROGRESS', label: 'Em andamento' },
  { value: 'PAUSED', label: 'Pausada' },
  { value: 'COMPLETED', label: 'Concluída' },
  { value: 'CANCELLED', label: 'Cancelada' },
]

const STAGE_ACTION_LABEL: Record<string, string> = {
  WORK_CREATED: 'Obra criada',
  WORK_UPDATED: 'Dados da obra atualizados',
  WORK_STAGE_CREATED: 'Etapa criada',
  WORK_STAGE_UPDATED: 'Etapa atualizada',
  WORK_STAGE_COMPLETED: 'Etapa concluída',
  WORK_STAGE_DELETED: 'Etapa removida',
  WORK_STAGES_REORDERED: 'Etapas reordenadas',
  WORK_TEMPLATE_APPLIED: 'Modelo aplicado',
  WORK_NOTE_CREATED: 'Observação registrada',
}

function toDateInput(value: string | null): string {
  return value ? value.slice(0, 10) : ''
}

function toIsoDate(value: string): string | null {
  return value ? `${value}T00:00:00.000Z` : null
}

function toWorkUpdatePayload(work: { name: string; address: string | null; responsibleUser: { id: string } | null; plannedStartAt: string | null; plannedEndAt: string | null; status: WorkStatus }): UpdateWorkPayload {
  return {
    name: work.name,
    address: work.address,
    responsibleUserId: work.responsibleUser?.id ?? null,
    plannedStartAt: work.plannedStartAt,
    plannedEndAt: work.plannedEndAt,
    status: work.status,
  }
}

function StageDot({ stage }: { stage: WorkStage }) {
  return <span className={`works-stage__dot${stage.status === 'COMPLETED' ? ' works-stage__dot--done' : ''}`} aria-hidden="true">{stage.status === 'COMPLETED' ? '✓' : stage.order + 1}</span>
}

export function WorkDetailPage() {
  const { id } = useParams({ strict: false }) as { id: string }
  const { data: work, isLoading, error } = useWork(id)
  const { user } = useAuthStore()
  const canEdit = user?.role === 'ADMIN' || user?.role === 'SALES'
  const { data: users = [] } = useWorkUsers()
  const { data: templates = [] } = useWorkTemplates({ enabled: canEdit })
  const updateWorkMutation = useUpdateWork()
  const createStageMutation = useCreateStage()
  const updateStageMutation = useUpdateStage()
  const reorderMutation = useReorderStages()
  const deleteStageMutation = useDeleteStage()
  const applyTemplateMutation = useApplyTemplate()
  const addNoteMutation = useAddWorkNote()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [editingDetails, setEditingDetails] = useState(false)
  const [editingStageId, setEditingStageId] = useState<string | null>(null)
  const [addingStage, setAddingStage] = useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [details, setDetails] = useState<UpdateWorkPayload | null>(null)

  usePageTitle(work ? work.name : 'Obra')

  const stageCountLabel = useMemo(() => `${work?.stages.length ?? 0} etapa${work?.stages.length === 1 ? '' : 's'}`, [work?.stages.length])

  function toggleDetailsEditor() {
    if (!work) return
    if (editingDetails) {
      setEditingDetails(false)
      setDetails(null)
    } else {
      setDetails(toWorkUpdatePayload(work))
      setEditingDetails(true)
    }
  }

  function patchDetails(patch: Partial<UpdateWorkPayload>) {
    if (!work) return
    setDetails((current) => ({ ...toWorkUpdatePayload(work), ...(current ?? {}), ...patch }))
  }

  async function saveDetails() {
    if (!work || !details) return
    try {
      await updateWorkMutation.mutateAsync({ id: work.id, payload: details })
      toast.success('Dados da obra atualizados.')
      setEditingDetails(false)
    } catch {
      toast.error('Não foi possível atualizar a obra.')
    }
  }

  async function changeStatus(status: WorkStatus) {
    if (!work || status === work.status) return
    try {
      await updateWorkMutation.mutateAsync({ id: work.id, payload: { ...toWorkUpdatePayload(work), status } })
      toast.success(`Obra marcada como ${formatWorkStatus(status).toLocaleLowerCase('pt-BR')}.`)
    } catch {
      toast.error('Não foi possível alterar o status da obra.')
    }
  }

  async function saveStage(stage: WorkStage, payload: CreateStagePayload | UpdateStagePayload) {
    if (!work || !('status' in payload)) return
    try {
      await updateStageMutation.mutateAsync({ id: work.id, stageId: stage.id, payload: payload as UpdateStagePayload })
      setEditingStageId(null)
      toast.success('Etapa atualizada.')
    } catch {
      toast.error('Não foi possível atualizar a etapa.')
    }
  }

  async function addStage(payload: CreateStagePayload | UpdateStagePayload) {
    if (!work || 'status' in payload) return
    try {
      await createStageMutation.mutateAsync({ id: work.id, payload })
      setAddingStage(false)
      toast.success('Etapa adicionada.')
    } catch {
      toast.error('Não foi possível adicionar a etapa.')
    }
  }

  async function completeStage(stage: WorkStage) {
    if (!work) return
    try {
      await updateStageMutation.mutateAsync({
        id: work.id,
        stageId: stage.id,
        payload: { name: stage.name, responsibleUserId: stage.responsibleUser?.id ?? null, dueDate: stage.dueDate, status: 'COMPLETED' },
      })
      toast.success('Etapa concluída.')
    } catch {
      toast.error('Não foi possível concluir a etapa.')
    }
  }

  async function moveStage(stage: WorkStage, direction: -1 | 1) {
    if (!work) return
    const index = work.stages.findIndex((current) => current.id === stage.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= work.stages.length) return
    const stageIds = work.stages.map((current) => current.id)
    ;[stageIds[index], stageIds[target]] = [stageIds[target], stageIds[index]]
    try {
      await reorderMutation.mutateAsync({ id: work.id, stageIds })
      toast.success('Ordem das etapas atualizada.')
    } catch {
      toast.error('Não foi possível reordenar as etapas.')
    }
  }

  async function removeStage(stage: WorkStage) {
    if (!work) return
    const ok = await confirm({ title: 'Remover etapa', message: `Remover a etapa “${stage.name}”?`, confirmLabel: 'Remover', danger: true })
    if (!ok) return
    try {
      await deleteStageMutation.mutateAsync({ id: work.id, stageId: stage.id })
      toast.success('Etapa removida.')
    } catch {
      toast.error('Só é possível remover etapas pendentes.')
    }
  }

  async function applySelectedTemplate() {
    if (!work || !selectedTemplateId) return
    try {
      await applyTemplateMutation.mutateAsync({ id: work.id, templateId: selectedTemplateId })
      setSelectedTemplateId('')
      toast.success('Modelo aplicado à obra.')
    } catch {
      toast.error('Não foi possível aplicar o modelo.')
    }
  }

  async function addNote() {
    if (!work || !noteBody.trim()) return
    try {
      await addNoteMutation.mutateAsync({ id: work.id, body: noteBody.trim() })
      setNoteBody('')
      toast.success('Observação registrada.')
    } catch {
      toast.error('Não foi possível registrar a observação.')
    }
  }

  if (isLoading) return <PageLoading />
  if (error || !work) return <p style={{ color: 'var(--color-danger)' }}>Obra não encontrada.</p>

  return (
    <div className="works-page">
      {modal}
      <Breadcrumb items={[{ label: 'Obras', to: '/works' }, { label: work.name }]} />
      <header className="works-detail__header">
        <div>
          <div className="works-detail__title">
            <h1>{work.name}</h1>
            <WorkStatusBadge status={work.status} />
            {work.overdue && <span className="works-overdue"><span aria-hidden="true">!</span> Atrasada</span>}
          </div>
          <p className="works-detail__client">{work.clientName} · orçamento #{work.quoteNumber}</p>
        </div>
        <div className="page-actions">
          {canEdit && <select aria-label="Status da obra" value={work.status} onChange={(event) => void changeStatus(event.target.value as WorkStatus)} disabled={updateWorkMutation.isPending}>
            {WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>}
          <Link to="/works"><button className="works-action-button" type="button">Voltar</button></Link>
        </div>
      </header>

      <div className="works-detail__layout">
        <main>
          <section className="works-panel" aria-labelledby="works-stages-title">
            <div className="works-panel__header">
              <div><h2 id="works-stages-title">Cronograma</h2><p className="works-list__muted">{stageCountLabel} · {work.progress}% concluído</p></div>
              {canEdit && <button className="works-action-button works-action-button--primary" type="button" onClick={() => setAddingStage((value) => !value)}>{addingStage ? 'Fechar' : '+ Adicionar etapa'}</button>}
            </div>
            {addingStage && <WorkStageEditor key="new-stage" users={users} onSave={addStage} onCancel={() => setAddingStage(false)} isPending={createStageMutation.isPending} />}
            {work.stages.length === 0 ? (
              <p className="works-list__muted">Ainda não há etapas. Adicione a primeira ou aplique um modelo.</p>
            ) : (
              <div className="works-timeline">
                {work.stages.map((stage, index) => (
                  <article className="works-stage" key={stage.id}>
                    <div className="works-stage__rail"><StageDot stage={stage} /></div>
                    <div className="works-stage__card">
                      {editingStageId === stage.id && canEdit ? (
                        <WorkStageEditor key={`${stage.id}-${stage.name}-${stage.status}-${stage.dueDate ?? ''}-${stage.responsibleUser?.id ?? ''}`} stage={stage} users={users} onSave={(payload) => saveStage(stage, payload)} onCancel={() => setEditingStageId(null)} isPending={updateStageMutation.isPending} />
                      ) : (
                        <>
                          <div className="works-stage__top"><strong>{stage.name}</strong><WorkStatusBadge status={stage.status} stage /></div>
                          <div className={`works-stage__meta${stage.overdue ? ' works-stage__meta--overdue' : ''}`}>
                            <span>{stage.dueDate ? `Prazo: ${formatWorkDate(stage.dueDate)}` : 'Sem prazo'}</span>
                            {stage.overdue && <span>· Atrasada</span>}
                            {stage.responsibleUser && <span>· {stage.responsibleUser.email}</span>}
                          </div>
                          {canEdit && <div className="works-stage__actions">
                            {stage.status !== 'COMPLETED' && stage.status !== 'CANCELLED' && <button className="works-action-button works-action-button--primary" type="button" onClick={() => void completeStage(stage)} disabled={updateStageMutation.isPending}>Concluir etapa</button>}
                            <button className="works-action-button" type="button" onClick={() => setEditingStageId(stage.id)}>Editar</button>
                            <button className="works-action-button" type="button" onClick={() => void moveStage(stage, -1)} disabled={index === 0 || reorderMutation.isPending} aria-label={`Mover ${stage.name} para cima`}>↑</button>
                            <button className="works-action-button" type="button" onClick={() => void moveStage(stage, 1)} disabled={index === work.stages.length - 1 || reorderMutation.isPending} aria-label={`Mover ${stage.name} para baixo`}>↓</button>
                            {stage.status === 'PENDING' && <button className="works-action-button works-action-button--danger" type="button" onClick={() => void removeStage(stage)} disabled={deleteStageMutation.isPending}>Remover</button>}
                          </div>}
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="works-panel" aria-labelledby="works-notes-title">
            <div className="works-panel__header"><h2 id="works-notes-title">Observações</h2></div>
            {canEdit && <form className="works-inline-form" onSubmit={(event) => { event.preventDefault(); void addNote() }}>
              <label>
                Nova observação
                <textarea aria-label="Nova observação" rows={3} maxLength={2000} placeholder="Registre uma visita, decisão ou pendência…" value={noteBody} onChange={(event) => setNoteBody(event.target.value)} />
              </label>
              <div className="works-stage__actions"><button className="works-action-button works-action-button--primary" type="submit" disabled={!noteBody.trim() || addNoteMutation.isPending}>{addNoteMutation.isPending ? 'Registrando…' : 'Registrar observação'}</button></div>
            </form>}
            <div className="works-note-list" style={{ marginTop: 14 }}>
              {work.notes.length === 0 ? <p className="works-list__muted">Nenhuma observação registrada.</p> : work.notes.map((note) => <article className="works-note" key={note.id}><div>{note.body}</div><div className="works-note__meta">{note.authorUser?.email ?? 'Usuário removido'} · {formatWorkDate(note.createdAt)}</div></article>)}
            </div>
          </section>
        </main>

        <aside>
          <section className="works-panel" aria-labelledby="works-details-title">
            <div className="works-panel__header"><h2 id="works-details-title">Detalhes da execução</h2>{canEdit && <button className="works-action-button" type="button" onClick={toggleDetailsEditor}>{editingDetails ? 'Fechar' : 'Editar'}</button>}</div>
            {!editingDetails ? (
              <div className="works-summary-grid">
                <div className="works-summary-grid__item"><span>Valor da venda</span><strong>{formatCurrency(work.total)}</strong></div>
                <div className="works-summary-grid__item"><span>Recebido</span><strong>{formatCurrency(work.paidAmount)}</strong></div>
                <div className="works-summary-grid__item"><span>Responsável</span><strong>{work.responsibleUser?.email ?? 'Não definido'}</strong></div>
                <div className="works-summary-grid__item"><span>Início planejado</span><strong>{formatWorkDate(work.plannedStartAt)}</strong></div>
                <div className="works-summary-grid__item"><span>Fim planejado</span><strong>{formatWorkDate(work.plannedEndAt)}</strong></div>
                <div className="works-summary-grid__item"><span>Endereço</span><strong>{work.address ?? 'Não definido'}</strong></div>
              </div>
            ) : (
              <form className="works-detail-form" onSubmit={(event) => { event.preventDefault(); void saveDetails() }}>
                <label className="works-detail-form__field">Nome<input aria-label="Nome da obra" value={details?.name ?? work.name} onChange={(event) => patchDetails({ name: event.target.value })} required maxLength={120} /></label>
                <label className="works-detail-form__field">Endereço<input aria-label="Endereço da obra" value={details ? details.address ?? '' : work.address ?? ''} onChange={(event) => patchDetails({ address: event.target.value || null })} maxLength={240} /></label>
                <div className="works-detail-form__grid">
                  <label className="works-detail-form__field">Responsável<select aria-label="Responsável da obra" value={details ? details.responsibleUserId ?? '' : work.responsibleUser?.id ?? ''} onChange={(event) => patchDetails({ responsibleUserId: event.target.value || null })}><option value="">Sem responsável</option>{users.map((userOption) => <option key={userOption.id} value={userOption.id}>{userOption.email}</option>)}</select></label>
                  <label className="works-detail-form__field">Status<select aria-label="Status no formulário" value={details?.status ?? work.status} onChange={(event) => patchDetails({ status: event.target.value as WorkStatus })}>{WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                  <label className="works-detail-form__field">Data de início<input type="date" aria-label="Data de início" value={toDateInput(details ? details.plannedStartAt : work.plannedStartAt)} onChange={(event) => patchDetails({ plannedStartAt: toIsoDate(event.target.value) })} /></label>
                  <label className="works-detail-form__field">Data final<input type="date" aria-label="Data final" value={toDateInput(details ? details.plannedEndAt : work.plannedEndAt)} onChange={(event) => patchDetails({ plannedEndAt: toIsoDate(event.target.value) })} /></label>
                </div>
                <button className="works-action-button works-action-button--primary" type="submit" disabled={updateWorkMutation.isPending}>{updateWorkMutation.isPending ? 'Salvando…' : 'Salvar detalhes'}</button>
              </form>
            )}
          </section>

          {canEdit && <section className="works-panel" aria-labelledby="works-template-title">
            <div className="works-panel__header"><h2 id="works-template-title">Aplicar modelo</h2></div>
            <div className="works-inline-form">
              <label>Modelo de cronograma<select aria-label="Modelo de cronograma" value={selectedTemplateId} onChange={(event) => setSelectedTemplateId(event.target.value)}><option value="">Escolha um modelo</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name} · {template.stages.length} etapas</option>)}</select></label>
              <button className="works-action-button" type="button" onClick={() => void applySelectedTemplate()} disabled={!selectedTemplateId || applyTemplateMutation.isPending}>{applyTemplateMutation.isPending ? 'Aplicando…' : 'Aplicar modelo'}</button>
              {user?.role === 'ADMIN' && <Link to="/works/templates" style={{ color: 'var(--color-primary)', fontSize: '0.82rem', fontWeight: 650 }}>Gerenciar modelos</Link>}
            </div>
          </section>}

          <section className="works-panel" aria-labelledby="works-history-title">
            <div className="works-panel__header"><h2 id="works-history-title">Histórico</h2></div>
            {work.history.length === 0 ? <p className="works-list__muted">Nenhuma alteração registrada.</p> : <div className="works-history-list">{work.history.map((event) => <article className="works-history-item" key={event.id}><strong>{STAGE_ACTION_LABEL[event.action] ?? event.action}</strong><div className="works-history-item__meta">{event.actorUser?.email ?? 'Usuário removido'} · {formatWorkDate(event.createdAt)}</div></article>)}</div>}
          </section>
        </aside>
      </div>
    </div>
  )
}
