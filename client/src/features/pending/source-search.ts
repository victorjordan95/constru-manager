const id = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 100 ? value : undefined
export type SourceSearch = { stageId?: string; costId?: string; receivableId?: string; action?: 'receipt'; returnTo?: string }
export function validateSourceSearch(search: Record<string, unknown>): SourceSearch {
  return { stageId: id(search.stageId), costId: id(search.costId), receivableId: id(search.receivableId), action: search.action === 'receipt' ? 'receipt' as const : undefined, returnTo: typeof search.returnTo === 'string' && search.returnTo.length <= 1000 && /^\/pending(?:\?|$)/.test(search.returnTo) ? search.returnTo : undefined }
}
