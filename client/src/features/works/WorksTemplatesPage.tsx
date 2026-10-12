import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { PageLoading } from '@/components/PageLoading'
import { useConfirm } from '@/components/useConfirm'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToast } from '@/stores/toastStore'
import { useCreateTemplate, useDeactivateTemplate, useUpdateTemplate, useWorkTemplates } from './hooks'
import type { TemplatePayload, WorkTemplate } from './types'
import './works.css'
import { PlusIcon } from '@/components/PlusIcon'

type StageDraft = { name: string; defaultDays: string }

const blankStage = (): StageDraft => ({ name: '', defaultDays: '' })

function toDraft(template: WorkTemplate): { name: string; stages: StageDraft[] } {
  return { name: template.name, stages: template.stages.map((stage) => ({ name: stage.name, defaultDays: stage.defaultDays === null ? '' : String(stage.defaultDays) })) }
}

export function WorksTemplatesPage() {
  usePageTitle('Modelos de cronograma')
  const { data: templates, isLoading, error } = useWorkTemplates()
  const createMutation = useCreateTemplate()
  const updateMutation = useUpdateTemplate()
  const deactivateMutation = useDeactivateTemplate()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [stages, setStages] = useState<StageDraft[]>([blankStage()])

  function resetForm() {
    setEditingId(null)
    setName('')
    setStages([blankStage()])
  }

  function startEditing(template: WorkTemplate) {
    const draft = toDraft(template)
    setEditingId(template.id)
    setName(draft.name)
    setStages(draft.stages)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function payload(): TemplatePayload {
    return {
      name: name.trim(),
      stages: stages.map((stage) => ({ name: stage.name.trim(), defaultDays: stage.defaultDays === '' ? null : Number(stage.defaultDays) })),
    }
  }

  async function saveTemplate() {
    if (!name.trim() || stages.some((stage) => !stage.name.trim())) return
    try {
      if (editingId) await updateMutation.mutateAsync({ id: editingId, payload: payload() })
      else await createMutation.mutateAsync(payload())
      toast.success(editingId ? 'Modelo atualizado.' : 'Modelo criado.')
      resetForm()
    } catch {
      toast.error('Não foi possível salvar o modelo.')
    }
  }

  async function deactivate(template: WorkTemplate) {
    const ok = await confirm({ title: 'Desativar modelo', message: `Desativar “${template.name}”? Ele não aparecerá para novas aplicações.`, confirmLabel: 'Desativar', danger: true })
    if (!ok) return
    try {
      await deactivateMutation.mutateAsync(template.id)
      if (editingId === template.id) resetForm()
      toast.success('Modelo desativado.')
    } catch {
      toast.error('Não foi possível desativar o modelo.')
    }
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Não foi possível carregar os modelos.</p>

  const saving = createMutation.isPending || updateMutation.isPending
  return (
    <div className="works-page">
      {modal}
      <div style={{ marginBottom: 20 }}><Link to="/works" style={{ color: 'var(--color-primary)', fontSize: '0.875rem' }}>‹ Obras</Link></div>
      <header className="works-page__header">
        <div><h1>Modelos de cronograma</h1><p className="works-page__eyebrow">Prepare sequências reutilizáveis para começar uma obra mais rápido.</p></div>
      </header>

      <section className="works-panel works-template-form" aria-labelledby="template-form-title">
        {!editingId && <button className="works-action-button" type="button" onClick={() => { setName('Reforma residencial'); setStages([{ name: 'Vistoria e planejamento', defaultDays: '2' }, { name: 'Proteção e preparação', defaultDays: '4' }, { name: 'Demolição e retirada', defaultDays: '7' }, { name: 'Instalações e infraestrutura', defaultDays: '14' }, { name: 'Revestimentos e pintura', defaultDays: '24' }, { name: 'Vistoria final e entrega', defaultDays: '30' }]) }}>Usar sugestão de reforma residencial</button>}
        <div className="works-panel__header"><h2 id="template-form-title">{editingId ? 'Editar modelo' : 'Novo modelo'}</h2>{editingId && <button className="works-action-button" type="button" onClick={resetForm}>Cancelar edição</button>}</div>
        <label>Nome do modelo<input aria-label="Nome do modelo" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Reforma residencial" maxLength={120} required /></label>
        <div className="works-inline-form">
          <strong>Etapas padrão</strong>
          {stages.map((stage, index) => <div className="works-template-stage-row" key={index}>
            <label>Etapa {index + 1}<input aria-label={`Nome da etapa ${index + 1}`} value={stage.name} onChange={(event) => setStages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} maxLength={120} required /></label>
            <label>Dias após início<input aria-label={`Dias da etapa ${index + 1}`} type="number" min={0} max={3650} value={stage.defaultDays} onChange={(event) => setStages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, defaultDays: event.target.value } : item))} placeholder="Sem prazo" /></label>
            <button className="works-action-button works-action-button--danger" type="button" onClick={() => setStages((current) => current.filter((_item, itemIndex) => itemIndex !== index))} disabled={stages.length === 1}>Remover</button>
          </div>)}
          <div className="works-stage__actions"><button className="works-action-button" type="button" onClick={() => setStages((current) => [...current, blankStage()])}><PlusIcon />Adicionar etapa</button><button className="works-action-button works-action-button--primary" type="button" onClick={() => void saveTemplate()} disabled={saving || !name.trim() || stages.some((stage) => !stage.name.trim())}>{saving ? 'Salvando…' : editingId ? 'Salvar modelo' : 'Criar modelo'}</button></div>
        </div>
      </section>

      <section className="works-panel" aria-labelledby="template-list-title">
        <div className="works-panel__header"><h2 id="template-list-title">Modelos ativos</h2><span className="works-list__muted">{templates?.length ?? 0} modelo{templates?.length === 1 ? '' : 's'}</span></div>
        {!templates?.length ? <p className="works-list__muted">Nenhum modelo cadastrado. Crie uma sequência acima.</p> : <div className="works-template-list">{templates.map((template) => <article className="works-template" key={template.id}><div><strong>{template.name}</strong><div className="works-template__stages">{template.stages.map((stage) => `${stage.order + 1}. ${stage.name}${stage.defaultDays === null ? '' : ` (${stage.defaultDays}d)`}`).join(' · ')}</div></div><div className="works-stage__actions"><button className="works-action-button" type="button" onClick={() => startEditing(template)}>Editar</button><button className="works-action-button works-action-button--danger" type="button" onClick={() => void deactivate(template)} disabled={deactivateMutation.isPending}>Desativar</button></div></article>)}</div>}
      </section>
    </div>
  )
}
