export const checklistUrl = 'https://cantrus.vercel.app/materiais/checklist-obra.html'

function trackChecklistShare() {
  // No analytics script is loaded in Cantrus today (no gtag.js/GA anywhere in
  // the client); this call is a harmless no-op until that's added. Kept
  // defensive on purpose so it's ready for when it is.
  if (typeof window !== 'undefined' && typeof (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag === 'function') {
    (window as unknown as { gtag: (...a: unknown[]) => void }).gtag('event', 'checklist_share_clicked')
  }
}

/** Pure share/copy logic, kept outside the component so it's testable without a DOM. */
export async function shareChecklist(): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  trackChecklistShare()

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Cantrus',
        text: 'Checklist gratuito de orçamento, execução e caixa de obra.',
        url: checklistUrl,
      })
      return 'shared'
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled'
      // fall through to the clipboard fallback below
    }
  }

  try {
    await navigator.clipboard.writeText(checklistUrl)
    return 'copied'
  } catch {
    return 'failed'
  }
}
