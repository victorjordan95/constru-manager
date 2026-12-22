import { PendingReturnLink } from '@/features/pending/SourceLink'
import { validateSourceSearch } from '@/features/pending/source-search'
import '@/features/pending/pending.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { api } from '@/lib/axios'
import { Breadcrumb } from '@/components/Breadcrumb'
import { PageLoading } from '@/components/PageLoading'
import { useConfirm } from '@/components/useConfirm'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatCurrency, todayInputValue } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/stores/toastStore'
import {
  useAddWorkNote,
  useApplyTemplate,
  useCreateWorkDiary,
  useCreateStage,
  useDeleteStage,
  useDeleteWorkFile,
  useRevokeFileLink,
  useReorderStages,
  useUploadWorkFile,
  useUpdateStage,
  useUpdateWork,
  useWork,
  useWorks,
  useWorkTemplates,
  useWorkUsers,
} from './hooks'
import type { CreateStagePayload, UpdateStagePayload, UpdateWorkPayload, WorkFileCategory, WorkStage, WorkStatus } from './types'
import { formatPropertyType, formatWorkDate, formatWorkFileCategory, formatWorkFileSize, formatWorkStatus } from './works.utils'
import { isFirstEligibleWork } from './firstWorkGuideState'
import { FirstWorkGuide } from './FirstWorkGuide'
import { WorkStageEditor } from './WorkStageEditor'
import { WorkStatusBadge } from './WorkStatusBadge'
import { WorkFinancialSummary } from './WorkFinancialSummary'
import { WorkPropertyFields, WorkClientField } from './WorkPropertyFields'
import type { WorkDetail } from './types'
import type { CostData } from './costs.types'
import { WorkChangeOrdersPanel } from './WorkChangeOrdersPanel'
import { WorkSection } from './WorkSection'
import { WorkTabs } from './WorkTabs'
import { WorkPortalCard } from './WorkPortalCard'
import { countVisible, revokeFileLinkConfirmMessage, useSetDiaryVisibility, useSetFileVisibility } from './portal'
import { useCurrentOrganization } from '@/features/organizations/hooks'
import { WorkIcon } from './WorkIcon'
import './works.css'

const WORK_STATUSES: Array<{ value: WorkStatus; label: string }> = [
  { value: 'PLANNING', label: 'Planejamento' },
  { value: 'IN_PROGRESS', label: 'Em andamento' },
  { value: 'PAUSED', label: 'Pausada' },
  { value: 'COMPLETED', label: 'Concluída' },
  { value: 'CANCELLED', label: 'Cancelada' },
]

const WORK_FILE_CATEGORIES: Array<{ value: WorkFileCategory; label: string }> = [
  { value: 'CONTRACT', label: 'Contrato' },
  { value: 'PROJECT', label: 'Projeto' },
  { value: 'RECEIPT', label: 'Comprovante' },
  { value: 'PHOTO', label: 'Foto' },
  { value: 'INVOICE', label: 'Nota' },
  { value: 'OTHER', label: 'Outro' },
]

const WORK_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx,.txt'
const WORK_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'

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
  WORK_FILE_UPLOADED: 'Arquivo enviado',
  WORK_FILE_DELETED: 'Arquivo removido',
  WORK_DIARY_CREATED: 'Registro de diário criado',
}

function getAssetErrorMessage(error: unknown, fallback: string): string {
  const code = (error as { response?: { data?: { code?: string } } })?.response?.data?.code
  const messages: Record<string, string> = {
    FILE_REQUIRED: 'Escolha um arquivo antes de enviar.',
    FILE_TOO_LARGE: 'O arquivo excede o limite de 10 MB.',
    FILE_TYPE_INVALID: 'Formato não permitido para esta categoria.',
    FILE_UPLOAD_LIMIT: 'Envie no máximo 10 fotos por registro, somando até 40 MB.',
    INVALID_CATEGORY: 'Escolha uma categoria válida.',
    INVALID_DIARY_PHOTO: 'O diário aceita somente fotos JPG, PNG ou WebP.',
    DIARY_BODY_REQUIRED: 'Escreva o que aconteceu antes de registrar.',
    INVALID_DIARY_DATE: 'Informe uma data válida para o registro.',
  }
  return (code && messages[code]) || fallback
}

function fileKind(mimeType: string, originalName: string): string {
  if (mimeType.startsWith('image/')) return 'IMG'
  const extension = originalName.split('.').pop()?.toUpperCase()
  return extension && extension.length <= 4 ? extension : 'ARQ'
}

function toDateInput(value: string | null): string {
  return value ? value.slice(0, 10) : ''
}

function toIsoDate(value: string): string | null {
  return value ? `${value}T00:00:00.000Z` : null
}

function toWorkUpdatePayload(work: WorkDetail): UpdateWorkPayload {
  return {
    propertyType: work.propertyType,
    areaM2: work.areaM2,
    description: work.description,
    name: work.name,
    address: work.address,
    responsibleUserId: work.responsibleUser?.id ?? null,
    plannedStartAt: work.plannedStartAt,
    plannedEndAt: work.plannedEndAt,
    status: work.status,
  }
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
      {!open && <path d="M3 3l18 18" />}
    </svg>
  )
}

// Same reading as the client portal and the landing: dashed = still projeto,
// half laid = em andamento, solid tijolo = feito.
const STAGE_DOT_STATE: Partial<Record<WorkStage['status'], string>> = {
  COMPLETED: ' works-stage__dot--done',
  IN_PROGRESS: ' works-stage__dot--doing',
}

function StageDot({ stage }: { stage: WorkStage }) {
  return <span className={`works-stage__dot${STAGE_DOT_STATE[stage.status] ?? ''}`} aria-hidden="true">{stage.status === 'COMPLETED' ? '✓' : stage.order + 1}</span>
}

export function WorkDetailPage() {
  const { stageId, returnTo } = useSearch({ strict: false }) as ReturnType<typeof validateSourceSearch>
  const { id } = useParams({ strict: false }) as { id: string }
  const { data: work, isLoading, error } = useWork(id)
  const navigate = useNavigate()
  useEffect(() => { if (stageId && work) { const node = document.getElementById(`stage-${stageId}`); node?.focus(); node?.scrollIntoView({ block: 'center' }) } }, [stageId, work])
  const { user } = useAuthStore()
  const { data: allWorks = [] } = useWorks()
  const isFirstWork = useMemo(() => (work ? isFirstEligibleWork(allWorks, work.id) : false), [allWorks, work])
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
  const uploadFileMutation = useUploadWorkFile()
  const deleteFileMutation = useDeleteWorkFile()
  const revokeFileLinkMutation = useRevokeFileLink()
  const createDiaryMutation = useCreateWorkDiary()
  const toast = useToast()
  const { data: currentOrg } = useCurrentOrganization()
  const setFileVisibility = useSetFileVisibility()
  const setDiaryVisibility = useSetDiaryVisibility()
  const { confirm, modal } = useConfirm()
  const [editingDetails, setEditingDetails] = useState(false)
  const [editingStageId, setEditingStageId] = useState<string | null>(null)
  const [addingStage, setAddingStage] = useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [details, setDetails] = useState<UpdateWorkPayload | null>(null)
  const [fileCategory, setFileCategory] = useState<WorkFileCategory>('PHOTO')
  const [fileCategoryFilter, setFileCategoryFilter] = useState<WorkFileCategory | ''>('')
  const [fileSearch, setFileSearch] = useState('')
  const [fileDescription, setFileDescription] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [diaryBody, setDiaryBody] = useState('')
  const [diaryDate, setDiaryDate] = useState(() => todayInputValue())
  const [diaryPhotos, setDiaryPhotos] = useState<File[]>([])
  const [diaryError, setDiaryError] = useState('')
  const [pdfGenerating, setPdfGenerating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const diaryInputRef = useRef<HTMLInputElement>(null)

  usePageTitle(work ? work.name : 'Obra')

  const stageCountLabel = useMemo(() => `${work?.stages.length ?? 0} etapa${work?.stages.length === 1 ? '' : 's'}`, [work?.stages.length])
  const visibleFiles = useMemo(() => {
    const normalizedSearch = fileSearch.trim().toLocaleLowerCase('pt-BR')
    return (work?.files ?? []).filter((file) => {
      const matchesCategory = !fileCategoryFilter || file.category === fileCategoryFilter
      const searchable = `${file.originalName} ${file.description ?? ''}`.toLocaleLowerCase('pt-BR')
      return matchesCategory && (!normalizedSearch || searchable.includes(normalizedSearch))
    })
  }, [fileCategoryFilter, fileSearch, work?.files])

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

  async function uploadFile() {
    if (!work || !selectedFile) return
    setFileError('')
    try {
      await uploadFileMutation.mutateAsync({ id: work.id, file: selectedFile, category: fileCategory, description: fileDescription })
      setSelectedFile(null)
      setFileDescription('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      toast.success('Arquivo enviado para a obra.')
    } catch (error) {
      const message = getAssetErrorMessage(error, 'Não foi possível enviar o arquivo.')
      setFileError(message)
      toast.error(message)
    }
  }

  async function removeFile(fileId: string, originalName: string) {
    if (!work) return
    const ok = await confirm({ title: 'Remover arquivo', message: `Remover “${originalName}” da obra?`, confirmLabel: 'Remover', danger: true })
    if (!ok) return
    try {
      await deleteFileMutation.mutateAsync({ id: work.id, fileId })
      toast.success('Arquivo removido.')
    } catch {
      toast.error('Não foi possível remover o arquivo.')
    }
  }

  async function revokeLink(fileId: string, originalName: string) {
    if (!work) return
    const ok = await confirm({
      title: 'Revogar link do arquivo',
      message: revokeFileLinkConfirmMessage(originalName),
      confirmLabel: 'Revogar link',
      danger: true,
    })
    if (!ok) return
    try {
      await revokeFileLinkMutation.mutateAsync({ id: work.id, fileId })
      toast.success('Link revogado. O próximo relatório usará um link novo.')
    } catch {
      toast.error('Não foi possível revogar o link.')
    }
  }

  async function addDiaryEntry() {
    if (!work || !diaryBody.trim() || !diaryDate) return
    setDiaryError('')
    const happenedAt = toIsoDate(diaryDate)
    if (!happenedAt) return
    try {
      await createDiaryMutation.mutateAsync({ id: work.id, body: diaryBody.trim(), happenedAt, photos: diaryPhotos })
      setDiaryBody('')
      setDiaryPhotos([])
      setDiaryDate(todayInputValue())
      if (diaryInputRef.current) diaryInputRef.current.value = ''
      toast.success('Registro adicionado ao diário.')
    } catch (error) {
      const message = getAssetErrorMessage(error, 'Não foi possível registrar no diário.')
      setDiaryError(message)
      toast.error(message)
    }
  }

  async function handleDownloadReport() {
    if (!work || pdfGenerating) return
    setPdfGenerating(true)
    try {
      const { createWorkReportPdf } = await import('./workReportPdf')
      const financial = await api.get<CostData>(`/works/${work.id}/costs`).then(response => response.data)
      const report = createWorkReportPdf(work, financial)
      report.document.save(report.filename)
      toast.success('Relatório da obra baixado.')
    } catch {
      toast.error('Não foi possível gerar o relatório. Tente novamente.')
    } finally {
      setPdfGenerating(false)
    }
  }

  if (isLoading) return <PageLoading />
  if (error || !work) return <p style={{ color: 'var(--color-danger)' }}>Obra não encontrada.</p>

  return (
    <div className="works-page">
      {modal}
      <Breadcrumb items={[{ label: 'Obras', to: '/works' }, { label: work.name }]} />
      <header className="works-detail__header">
        <div className="works-detail__identity">
          <div className="works-detail__title">
            <h1>{work.name}</h1>
            <WorkStatusBadge status={work.status} />
            {work.overdue && <span className="works-overdue"><span aria-hidden="true">!</span> Atrasada</span>}
          </div>
          <p className="works-detail__client">{work.code} · {work.clientName}{work.quoteNumber !== null ? ` · orçamento #${work.quoteNumber}` : ''}</p>
        </div>
        <div className="works-detail__header-tools">
          {canEdit && (
            <div className="works-status-control">
              <label htmlFor="work-status-select">Status</label>
              <select id="work-status-select" className="works-status-select" value={work.status} onChange={(event) => void changeStatus(event.target.value as WorkStatus)} disabled={updateWorkMutation.isPending}>
                {WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
          )}
          <button className="works-action-button" type="button" onClick={() => void handleDownloadReport()} disabled={pdfGenerating}>
            <WorkIcon name="download" />{pdfGenerating ? 'Gerando relatório…' : 'Baixar relatório'}
          </button>
        </div>
      </header>

      {user && isFirstWork && (
        <FirstWorkGuide
          userId={user.userId}
          workId={work.id}
          onOpenBudgets={() => void navigate({ to: '/quotes' as never })}
          onOpenStage={() => setAddingStage(true)}
          onOpenCashBook={() => void navigate({ to: '/cash-book' as never })}
        />
      )}

      <WorkTabs workId={work.id} />

      <section className="works-detail__progress" aria-label="Progresso da obra">
        <div className="works-detail__progress-heading"><div><span className="works-detail__progress-label">Progresso da obra</span><span className="works-list__muted">{stageCountLabel} no cronograma</span></div><strong>{work.progress}%</strong></div>
        <div className="works-detail__progress-track" role="progressbar" aria-valuenow={work.progress} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${work.progress / 100})` }} /></div>
      </section>

      <div className="works-detail__layout">
        <main>
          {returnTo && <PendingReturnLink returnTo={returnTo} />}
          {stageId && !work.stages.some(stage => stage.id === stageId) && <p role="status">Etapa indisponível nesta obra.</p>}
          <WorkFinancialSummary work={work} />
          {work.saleId && <WorkChangeOrdersPanel workId={work.id} />}
          <WorkSection
            name="stages"
            forceOpen={Boolean(stageId)}
            title="Cronograma"
            description="Etapas na ordem de execução."
            summary={`${stageCountLabel} · ${work.progress}% concluído`}
            actions={canEdit ? (
              <button className="works-action-button works-action-button--primary" type="button" onClick={() => setAddingStage((value) => !value)}>
                <WorkIcon name={addingStage ? 'close' : 'plus'} />{addingStage ? 'Fechar' : 'Adicionar etapa'}
              </button>
            ) : undefined}
          >
            {addingStage && <WorkStageEditor key="new-stage" users={users} onSave={addStage} onCancel={() => setAddingStage(false)} isPending={createStageMutation.isPending} />}
            {work.stages.length === 0 ? (
              <p className="works-list__muted">Ainda não há etapas. Adicione a primeira ou aplique um modelo.</p>
            ) : (
              <div className="works-timeline">
                {work.stages.map((stage, index) => (
                  <article className="works-stage" key={stage.id} id={`stage-${stage.id}`} tabIndex={-1} data-source-focus={stageId === stage.id}>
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
                            {stage.status !== 'COMPLETED' && stage.status !== 'CANCELLED' && <button className="works-action-button works-action-button--primary" type="button" onClick={() => void completeStage(stage)} disabled={updateStageMutation.isPending}><WorkIcon name="check" />Concluir etapa</button>}
                            <button className="works-action-button" type="button" onClick={() => setEditingStageId(stage.id)}><WorkIcon name="edit" />Editar</button>
                            <button className="works-action-button works-action-button--icon" type="button" onClick={() => void moveStage(stage, -1)} disabled={index === 0 || reorderMutation.isPending} aria-label={`Mover ${stage.name} para cima`}><WorkIcon name="up" /></button>
                            <button className="works-action-button works-action-button--icon" type="button" onClick={() => void moveStage(stage, 1)} disabled={index === work.stages.length - 1 || reorderMutation.isPending} aria-label={`Mover ${stage.name} para baixo`}><WorkIcon name="down" /></button>
                            {stage.status === 'PENDING' && <button className="works-action-button works-action-button--danger" type="button" onClick={() => void removeStage(stage)} disabled={deleteStageMutation.isPending}><WorkIcon name="close" />Remover</button>}
                          </div>}
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </WorkSection>

          <WorkPortalCard workId={work.id} workName={work.name} companyName={currentOrg?.name ?? 'sua construtora'} canEdit={canEdit} visible={countVisible(work)} />

          <WorkSection
            name="files"
            title="Arquivos e fotos"
            description="Contratos, projetos, comprovantes e fotos. Marque o olho para mostrar no portal do cliente."
            summary={`${work.files.length} ${work.files.length === 1 ? 'arquivo' : 'arquivos'}`}
            defaultOpen={false}
          >
            {canEdit && <form className="works-inline-form works-file-upload" onSubmit={(event) => { event.preventDefault(); void uploadFile() }}>
              <div className="works-inline-form__grid">
                <label>Categoria<select aria-label="Categoria do arquivo" value={fileCategory} onChange={(event) => setFileCategory(event.target.value as WorkFileCategory)}>{WORK_FILE_CATEGORIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                <label>Arquivo<input ref={fileInputRef} aria-label="Arquivo da obra" type="file" accept={fileCategory === 'PHOTO' ? WORK_IMAGE_ACCEPT : WORK_FILE_ACCEPT} onChange={(event) => { setSelectedFile(event.target.files?.[0] ?? null); setFileError('') }} /></label>
                <label className="works-inline-form__full">Descrição<input aria-label="Descrição do arquivo" value={fileDescription} maxLength={500} placeholder="Ex.: antes da demolição, projeto aprovado" onChange={(event) => setFileDescription(event.target.value)} /></label>
              </div>
              <div className="works-file-upload__footer">
                <span className="works-list__muted">Até 10 MB. {fileCategory === 'PHOTO' ? 'Somente JPG, PNG ou WebP.' : 'JPG, PNG, WebP, PDF, Word, Excel ou TXT.'}</span>
                <button className="works-action-button works-action-button--primary" type="submit" disabled={!selectedFile || uploadFileMutation.isPending}>{uploadFileMutation.isPending ? 'Enviando…' : 'Enviar arquivo'}</button>
              </div>
              {fileError && <p className="works-form-error" role="alert">{fileError}</p>}
            </form>}
            <div className="works-file-toolbar">
              <label>Buscar<input aria-label="Buscar arquivos" value={fileSearch} placeholder="Nome ou descrição" onChange={(event) => setFileSearch(event.target.value)} /></label>
              <label>Categoria<select aria-label="Filtrar arquivos por categoria" value={fileCategoryFilter} onChange={(event) => setFileCategoryFilter(event.target.value as WorkFileCategory | '')}><option value="">Todas as categorias</option>{WORK_FILE_CATEGORIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            </div>
            {visibleFiles.length === 0 ? <p className="works-list__muted works-empty-copy">{work.files.length === 0 ? 'Ainda não há arquivos. Envie o contrato, o projeto ou a primeira foto da obra.' : 'Nenhum arquivo corresponde à busca atual.'}</p> : <div className="works-file-list">{visibleFiles.map((file) => <article className="works-file" key={file.id}>
              <div className="works-file__preview">
                {file.mimeType.startsWith('image/') ? <img src={file.downloadUrl} alt={`Prévia de ${file.originalName}`} /> : <span aria-hidden="true">{fileKind(file.mimeType, file.originalName)}</span>}
              </div>
              <div className="works-file__content"><div className="works-file__title"><strong>{file.originalName}</strong><span className="works-file__category">{formatWorkFileCategory(file.category)}</span></div>{file.description && <p>{file.description}</p>}<div className="works-file__meta">{formatWorkFileSize(file.sizeBytes)} · {file.uploadedByUser?.email ?? 'Usuário removido'} · {formatWorkDate(file.createdAt)}</div></div>
              <div className="works-file__actions">{canEdit && !file.diaryEntryId && <button type="button" className={`works-visibility-toggle${file.clientVisible ? ' is-on' : ''}`} aria-pressed={file.clientVisible} aria-label={file.clientVisible ? `Ocultar ${file.originalName} do cliente` : `Mostrar ${file.originalName} ao cliente`} onClick={() => setFileVisibility.mutate({ workId: work.id, fileId: file.id, clientVisible: !file.clientVisible }, { onError: () => toast.error('Não foi possível alterar a visibilidade') })} disabled={setFileVisibility.isPending}><EyeIcon open={file.clientVisible} /> {file.clientVisible ? 'Visível ao cliente' : 'Oculto do cliente'}</button>}<a className="works-action-button" href={file.downloadUrl} target="_blank" rel="noreferrer">Abrir</a>{canEdit && !file.diaryEntryId && <button className="works-action-button" type="button" onClick={() => void revokeLink(file.id, file.originalName)} disabled={revokeFileLinkMutation.isPending}>Revogar link</button>}{canEdit && <button className="works-action-button works-action-button--danger" type="button" onClick={() => void removeFile(file.id, file.originalName)} disabled={deleteFileMutation.isPending}>Remover</button>}</div>
            </article>)}</div>}
          </WorkSection>

          <WorkSection
            name="diary"
            title="Diário da obra"
            description="Visitas, decisões e ocorrências com a data em que aconteceram."
            summary={`${work.diaryEntries.length} ${work.diaryEntries.length === 1 ? 'registro' : 'registros'}`}
            defaultOpen={false}
          >
            {canEdit && <form className="works-inline-form works-diary-form" onSubmit={(event) => { event.preventDefault(); void addDiaryEntry() }}>
              <div className="works-inline-form__grid"><label>Data do registro<input aria-label="Data do diário" type="date" value={diaryDate} onChange={(event) => setDiaryDate(event.target.value)} required /></label><label>Fotos da visita<input ref={diaryInputRef} aria-label="Fotos do diário" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { setDiaryPhotos(Array.from(event.target.files ?? []).slice(0, 10)); setDiaryError('') }} /></label></div>
              <label>O que aconteceu<textarea aria-label="Texto do diário" rows={4} maxLength={4000} placeholder="Descreva a visita, avanço, decisão ou pendência…" value={diaryBody} onChange={(event) => setDiaryBody(event.target.value)} required /></label>
              {diaryPhotos.length > 0 && <p className="works-list__muted">{diaryPhotos.length} {diaryPhotos.length === 1 ? 'foto selecionada' : 'fotos selecionadas'}: {diaryPhotos.map((photo) => photo.name).join(', ')}</p>}
              <div className="works-stage__actions"><button className="works-action-button works-action-button--primary" type="submit" disabled={!diaryBody.trim() || !diaryDate || createDiaryMutation.isPending}>{createDiaryMutation.isPending ? 'Registrando…' : 'Registrar no diário'}</button></div>
              {diaryError && <p className="works-form-error" role="alert">{diaryError}</p>}
            </form>}
            {work.diaryEntries.length === 0 ? <p className="works-list__muted works-empty-copy">Nenhum registro ainda. O diário ajuda a preservar o contexto da execução para toda a equipe.</p> : <div className="works-diary-list">{work.diaryEntries.map((entry) => <article className="works-diary-entry" key={entry.id}><div className="works-diary-entry__date"><time dateTime={entry.happenedAt}>{formatWorkDate(entry.happenedAt)}</time><span>{entry.authorUser?.email ?? 'Usuário removido'}</span>{canEdit && <button type="button" className={`works-visibility-toggle${entry.clientVisible ? ' is-on' : ''}`} aria-pressed={entry.clientVisible} aria-label={entry.clientVisible ? 'Ocultar registro do cliente' : 'Mostrar registro ao cliente'} onClick={() => setDiaryVisibility.mutate({ workId: work.id, entryId: entry.id, clientVisible: !entry.clientVisible }, { onError: () => toast.error('Não foi possível alterar a visibilidade') })} disabled={setDiaryVisibility.isPending}><EyeIcon open={entry.clientVisible} /> {entry.clientVisible ? 'Visível ao cliente' : 'Oculto do cliente'}</button>}</div><div className="works-diary-entry__body"><p>{entry.body}</p>{entry.files.length > 0 && <div className="works-diary-entry__photos">{entry.files.map((file) => <div className="works-diary-entry__photo" key={file.id}><a href={file.downloadUrl} target="_blank" rel="noreferrer"><img src={file.downloadUrl} alt={`Foto do diário: ${file.originalName}`} /></a>{canEdit && <button className="works-action-button" type="button" onClick={() => void revokeLink(file.id, file.originalName)} disabled={revokeFileLinkMutation.isPending}>Revogar link</button>}</div>)}</div>}<span className="works-diary-entry__created">Registrado em {formatWorkDate(entry.createdAt)}</span></div></article>)}</div>}
          </WorkSection>

          <WorkSection
            name="notes"
            title="Observações"
            description="Anotações rápidas que não cabem no diário."
            summary={`${work.notes.length} ${work.notes.length === 1 ? 'observação' : 'observações'}`}
            defaultOpen={false}
          >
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
          </WorkSection>
        </main>

        <aside>
          <WorkSection
            name="details"
            title="Detalhes da execução"
            description="Imóvel, prazos e responsável."
            actions={canEdit ? (
              <button className="works-action-button" type="button" onClick={toggleDetailsEditor}>
                <WorkIcon name={editingDetails ? 'close' : 'edit'} />{editingDetails ? 'Fechar' : 'Editar'}
              </button>
            ) : undefined}
          >
            {!editingDetails ? (
              <div className="works-summary-grid">
                <div className="works-summary-grid__item"><span>Contrato</span><strong>{work.total === null ? 'Não vinculado' : formatCurrency(work.total)}</strong></div>
                {work.saleId && <div className="works-summary-grid__item"><span>Recebido</span><strong>{formatCurrency(work.paidAmount)}</strong></div>}
                <div className="works-summary-grid__item"><span>Tipo de imóvel</span><strong>{formatPropertyType(work.propertyType)}</strong></div>
                <div className="works-summary-grid__item"><span>Metragem</span><strong>{work.areaM2 ? `${work.areaM2.toLocaleString('pt-BR')} m²` : 'Não informada'}</strong></div>
                <div className="works-summary-grid__item works-summary-grid__item--wide works-description"><span>Características</span><p>{work.description || 'Não informadas'}</p></div>
                <div className="works-summary-grid__item"><span>Responsável</span><strong>{work.responsibleUser?.email ?? 'Não definido'}</strong></div>
                <div className="works-summary-grid__item"><span>Início planejado</span><strong>{formatWorkDate(work.plannedStartAt)}</strong></div>
                <div className="works-summary-grid__item"><span>Fim planejado</span><strong>{formatWorkDate(work.plannedEndAt)}</strong></div>
                <div className="works-summary-grid__item works-summary-grid__item--wide"><span>Endereço</span><strong>{work.address ?? 'Não definido'}</strong></div>
              </div>
            ) : (
              <form className="works-detail-form" onSubmit={(event) => { event.preventDefault(); void saveDetails() }}>
                <label className="works-detail-form__field">Nome<input aria-label="Nome da obra" value={details?.name ?? work.name} onChange={(event) => patchDetails({ name: event.target.value })} required maxLength={120} /></label>
                <label className="works-detail-form__field">Endereço<input aria-label="Endereço da obra" value={details ? details.address ?? '' : work.address ?? ''} onChange={(event) => patchDetails({ address: event.target.value || null })} maxLength={240} /></label>
                {!work.saleId && <WorkClientField value={details?.clientId === undefined ? work.clientId : details.clientId} onChange={clientId => patchDetails({ clientId })} />}
                <WorkPropertyFields value={details ?? work} onChange={patchDetails} />
                <div className="works-detail-form__grid">
                  <label className="works-detail-form__field">Responsável<select aria-label="Responsável da obra" value={details ? details.responsibleUserId ?? '' : work.responsibleUser?.id ?? ''} onChange={(event) => patchDetails({ responsibleUserId: event.target.value || null })}><option value="">Sem responsável</option>{users.map((userOption) => <option key={userOption.id} value={userOption.id}>{userOption.email}</option>)}</select></label>
                  <label className="works-detail-form__field">Status<select aria-label="Status no formulário" value={details?.status ?? work.status} onChange={(event) => patchDetails({ status: event.target.value as WorkStatus })}>{WORK_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                  <label className="works-detail-form__field">Data de início<input type="date" aria-label="Data de início" value={toDateInput(details ? details.plannedStartAt : work.plannedStartAt)} onChange={(event) => patchDetails({ plannedStartAt: toIsoDate(event.target.value) })} /></label>
                  <label className="works-detail-form__field">Data final<input type="date" aria-label="Data final" value={toDateInput(details ? details.plannedEndAt : work.plannedEndAt)} onChange={(event) => patchDetails({ plannedEndAt: toIsoDate(event.target.value) })} /></label>
                </div>
                <button className="works-action-button works-action-button--primary" type="submit" disabled={updateWorkMutation.isPending}>{updateWorkMutation.isPending ? 'Salvando…' : 'Salvar detalhes'}</button>
              </form>
            )}
          </WorkSection>

          {canEdit && <WorkSection name="template" title="Aplicar modelo" description="Preencha o cronograma a partir de um modelo salvo." defaultOpen={false}>
            <div className="works-inline-form">
              <label>Modelo de cronograma<select aria-label="Modelo de cronograma" value={selectedTemplateId} onChange={(event) => setSelectedTemplateId(event.target.value)}><option value="">Escolha um modelo</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name} · {template.stages.length} etapas</option>)}</select></label>
              <button className="works-action-button" type="button" onClick={() => void applySelectedTemplate()} disabled={!selectedTemplateId || applyTemplateMutation.isPending}>{applyTemplateMutation.isPending ? 'Aplicando…' : 'Aplicar modelo'}</button>
              {user?.role === 'ADMIN' && <Link to="/works/templates" style={{ color: 'var(--color-primary)', fontSize: '0.875rem', fontWeight: 650 }}>Gerenciar modelos</Link>}
            </div>
          </WorkSection>}

          <WorkSection
            name="history"
            title="Histórico"
            description="Tudo que mudou nesta obra, do mais recente ao mais antigo."
            summary={`${work.history.length} ${work.history.length === 1 ? 'evento' : 'eventos'}`}
            defaultOpen={false}
          >
            {work.history.length === 0 ? <p className="works-list__muted">Nenhuma alteração registrada.</p> : <div className="works-history-list">{work.history.map((event) => <article className="works-history-item" key={event.id}><strong>{STAGE_ACTION_LABEL[event.action] ?? event.action}</strong><div className="works-history-item__meta">{event.actorUser?.email ?? 'Usuário removido'} · {formatWorkDate(event.createdAt)}</div></article>)}</div>}
          </WorkSection>
        </aside>
      </div>
    </div>
  )
}
