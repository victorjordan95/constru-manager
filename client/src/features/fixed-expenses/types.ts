export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  category: string | null;
  isActive: boolean;
  endsAt: string | null;
}

export interface CreateFixedExpensePayload {
  name: string;
  amount: number;
  dueDay: number;
  category?: string;
  endsAt?: string | null;
}

export type UpdateFixedExpensePayload = Partial<CreateFixedExpensePayload>;
