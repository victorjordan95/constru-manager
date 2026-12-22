import { useEffect, useRef, useState } from 'react'
import {
  GUIDE_STEP_ORDER,
  currentStepId,
  guideProgressLabel,
  isGuideComplete,
  loadGuideState,
  saveGuideState,
  trackGuideEvent,
  type GuideState,
  type GuideStepId,
} from './firstWorkGuideState'

const STEP_LABEL: Record<GuideStepId, string> = {
  budget: 'Adicionar um orçamento',
  stage: 'Adicionar uma etapa',
  cashbook: 'Registrar uma movimentação no caixa',
}

const STEP_ACTION_LABEL: Record<GuideStepId, string> = {
  budget: 'Abrir orçamentos',
  stage: 'Adicionar etapa',
  cashbook: 'Abrir livro caixa',
}

const STEP_STATUS_LABEL: Record<GuideState['steps'][GuideStepId], string> = {
  novo: 'Não iniciado',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
}

type Props = {
  userId: string
  workId: string
  onOpenBudgets: () => void
  onOpenStage: () => void
  onOpenCashBook: () => void
}

export function FirstWorkGuide({ userId, workId, onOpenBudgets, onOpenStage, onOpenCashBook }: Props) {
  const [state, setState] = useState<GuideState>(() => loadGuideState(userId, workId))
  const [reviewOpen, setReviewOpen] = useState(false)
  const viewedRef = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const resumeLinkRef = useRef<HTMLButtonElement>(null)
  const focusTargetRef = useRef<'heading' | 'resume' | null>(null)

  useEffect(() => {
    saveGuideState(userId, workId, state)
  }, [userId, workId, state])

  useEffect(() => {
    if (!viewedRef.current) {
      viewedRef.current = true
      trackGuideEvent('first_work_guide_view')
    }
  }, [])

  // Só move foco quando abrir/retomar é uma ação da pessoa (resume/dismiss),
  // nunca na primeira renderização — isso manteria a ordem natural de tabulação.
  useEffect(() => {
    if (focusTargetRef.current === 'heading') headingRef.current?.focus()
    else if (focusTargetRef.current === 'resume') resumeLinkRef.current?.focus()
    focusTargetRef.current = null
  })

  const actionFor: Record<GuideStepId, () => void> = {
    budget: onOpenBudgets,
    stage: onOpenStage,
    cashbook: onOpenCashBook,
  }

  function start() {
    setState((current) => ({ ...current, started: true, dismissed: false }))
    trackGuideEvent('first_work_guide_start')
  }

  function dismiss() {
    setState((current) => ({ ...current, dismissed: true }))
    trackGuideEvent('first_work_guide_dismiss')
    focusTargetRef.current = 'resume'
  }

  function resume() {
    setState((current) => ({ ...current, dismissed: false }))
    setReviewOpen(true)
    trackGuideEvent('first_work_guide_resume')
    focusTargetRef.current = 'heading'
  }

  // Abrir o passo só é "evidência" de em-andamento; concluído exige o clique explícito abaixo.
  function openStep(stepId: GuideStepId) {
    const position = GUIDE_STEP_ORDER.indexOf(stepId) + 1
    setState((current) => {
      if (current.steps[stepId] !== 'novo') return current
      trackGuideEvent('first_work_guide_step_open', { step: stepId, stepPosition: position })
      return { ...current, steps: { ...current.steps, [stepId]: 'em_andamento' } }
    })
    actionFor[stepId]()
  }

  function completeStep(stepId: GuideStepId) {
    const position = GUIDE_STEP_ORDER.indexOf(stepId) + 1
    setState((current) => {
      if (current.steps[stepId] === 'concluido') return current
      const nextState: GuideState = { ...current, steps: { ...current.steps, [stepId]: 'concluido' } }
      trackGuideEvent('first_work_guide_step_done', { step: stepId, stepPosition: position })
      if (isGuideComplete(nextState)) trackGuideEvent('first_work_guide_complete')
      return nextState
    })
  }

  const allDone = isGuideComplete(state)

  if (state.dismissed && !allDone) {
    return (
      <p className="works-first-guide-resume">
        <button ref={resumeLinkRef} type="button" className="works-first-guide-resume__link" onClick={resume}>
          Retomar configuração
        </button>
      </p>
    )
  }

  if (allDone && !reviewOpen) {
    return (
      <section className="works-panel works-first-guide works-first-guide--done" aria-label="Roteiro da primeira obra">
        <p>Roteiro concluído.</p>
        <button type="button" className="works-action-button" onClick={resume}>Ver novamente</button>
      </section>
    )
  }

  if (!state.started) {
    return (
      <section className="works-panel works-first-guide" aria-label="Roteiro da primeira obra">
        <h2 ref={headingRef} tabIndex={-1}>Quer configurar esta obra?</h2>
        <p>Se quiser, siga estes passos no seu ritmo. Você também pode explorar a obra e voltar depois.</p>
        <div className="works-first-guide__actions">
          <button type="button" className="works-action-button works-action-button--primary" onClick={start}>Começar</button>
          <button type="button" className="works-action-button" onClick={dismiss}>Concluir depois</button>
        </div>
      </section>
    )
  }

  const current = currentStepId(state)

  return (
    <section className="works-panel works-first-guide" aria-label="Roteiro da primeira obra">
      <h2 ref={headingRef} tabIndex={-1}>Quer configurar esta obra?</h2>
      <p role="status">{guideProgressLabel(state)}</p>
      <ol className="works-first-guide__steps">
        {GUIDE_STEP_ORDER.map((stepId) => {
          const status = state.steps[stepId]
          const isCurrent = stepId === current
          return (
            <li
              key={stepId}
              className={`works-first-guide__step${isCurrent ? ' works-first-guide__step--current' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span className="works-first-guide__step-name">{STEP_LABEL[stepId]}</span>
              <span className="works-first-guide__step-status">{STEP_STATUS_LABEL[status]}</span>
              {status !== 'concluido' && (
                <div className="works-first-guide__step-actions">
                  <button type="button" className="works-action-button" onClick={() => openStep(stepId)}>
                    {status === 'em_andamento' ? 'Continuar' : STEP_ACTION_LABEL[stepId]}
                  </button>
                  <button type="button" className="works-action-button" onClick={() => completeStep(stepId)}>
                    Marcar como concluído
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {!allDone && (
        <div className="works-first-guide__actions">
          <button type="button" className="works-action-button" onClick={dismiss}>Concluir depois</button>
        </div>
      )}
    </section>
  )
}
