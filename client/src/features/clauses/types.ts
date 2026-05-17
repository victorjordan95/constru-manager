export interface Clause {
  id: string
  title: string
  body: string
  order: number
  isActive: boolean
}

export interface CreateClausePayload {
  title: string
  body: string
  order?: number
}

export type UpdateClausePayload = Partial<CreateClausePayload>
