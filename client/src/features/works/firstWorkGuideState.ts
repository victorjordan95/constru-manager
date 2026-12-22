export type GuideStepId = 'budget' | 'stage' | 'cashbook'
export type GuideStepStatus = 'novo' | 'em_andamento' | 'concluido'

export interface GuideState {
  version: number
  started: boolean
  dismissed: boolean
  steps: Record<GuideStepId, GuideStepStatus>
}

export const GUIDE_VERSION = 1
export const GUIDE_STEP_ORDER: GuideStepId[] = ['budget', 'stage', 'cashbook']

export function defaultGuideState(): GuideState {
  return {
    version: GUIDE_VERSION,
    started: false,
    dismissed: false,
    steps: { budget: 'novo', stage: 'novo', cashbook: 'novo' },
  }
}

export function guideStorageKey(userId: string, workId: string): string {
  return `cantrus:first-work-guide:${userId}:${workId}`
}

export function loadGuideState(userId: string, workId: string): GuideState {
  try {
    const raw = localStorage.getItem(guideStorageKey(userId, workId))
    if (!raw) return defaultGuideState()
    const parsed = JSON.parse(raw) as Partial<GuideState> | null
    // Uma versão nova do roteiro reinicia só o estado do guia, nunca dados operacionais.
    if (!parsed || parsed.version !== GUIDE_VERSION) return defaultGuideState()
    return {
      version: GUIDE_VERSION,
      started: Boolean(parsed.started),
      dismissed: Boolean(parsed.dismissed),
      steps: {
        budget: parsed.steps?.budget ?? 'novo',
        stage: parsed.steps?.stage ?? 'novo',
        cashbook: parsed.steps?.cashbook ?? 'novo',
      },
    }
  } catch {
    return defaultGuideState()
  }
}

export function saveGuideState(userId: string, workId: string, state: GuideState): void {
  try {
    localStorage.setItem(guideStorageKey(userId, workId), JSON.stringify(state))
  } catch {
    // localStorage indisponível (modo privado, cota, etc.): segue só em memória nesta sessão.
  }
}

export function completedStepCount(state: GuideState): number {
  return GUIDE_STEP_ORDER.filter((id) => state.steps[id] === 'concluido').length
}

export function isGuideComplete(state: GuideState): boolean {
  return completedStepCount(state) === GUIDE_STEP_ORDER.length
}

export function guideProgressLabel(state: GuideState): string {
  const done = completedStepCount(state)
  const total = GUIDE_STEP_ORDER.length
  const passoWord = total === 1 ? 'passo' : 'passos'
  const concluidoWord = total === 1 && done === 1 ? 'concluído' : 'concluídos'
  return `${done} de ${total} ${passoWord} ${concluidoWord}`
}

export function currentStepId(state: GuideState): GuideStepId | null {
  return GUIDE_STEP_ORDER.find((id) => state.steps[id] !== 'concluido') ?? null
}

interface WorkLikeForEligibility {
  id: string
  code: string
}

function workNumberFromCode(code: string): number | null {
  const match = /^OBR-(\d+)$/.exec(code)
  return match ? Number(match[1]) : null
}

/**
 * A obra conta como "primeira" quando nenhuma outra obra da organização tem
 * workNumber menor — code é derivado dele (ex.: OBR-000003) e workNumber é
 * um autoincrement global (schema.prisma), então o menor da lista é a mais antiga.
 */
export function isFirstEligibleWork(works: WorkLikeForEligibility[], currentWorkId: string): boolean {
  const numbered = works
    .map((work) => ({ id: work.id, number: workNumberFromCode(work.code) }))
    .filter((entry): entry is { id: string; number: number } => entry.number !== null)
  if (numbered.length === 0) return false
  const earliest = numbered.reduce((min, entry) => (entry.number < min.number ? entry : min))
  return earliest.id === currentWorkId
}

type GtagWindow = { gtag?: (...args: unknown[]) => void }

export type GuideEventName =
  | 'first_work_guide_view'
  | 'first_work_guide_start'
  | 'first_work_guide_step_open'
  | 'first_work_guide_step_done'
  | 'first_work_guide_dismiss'
  | 'first_work_guide_resume'
  | 'first_work_guide_complete'

/**
 * Mesmo padrão defensivo do compartilhar do checklist (linksShare.ts): o
 * Cantrus não carrega GA hoje, então isto é um no-op até existir window.gtag.
 * Nunca inclui nome, endereço, cliente, descrição, valor, texto de diário ou ID de obra.
 */
export function trackGuideEvent(name: GuideEventName, props: { step?: GuideStepId; stepPosition?: number } = {}): void {
  if (typeof window === 'undefined') return
  const gtag = (window as unknown as GtagWindow).gtag
  if (typeof gtag !== 'function') return
  gtag('event', name, { guide_version: GUIDE_VERSION, ...props })
}
