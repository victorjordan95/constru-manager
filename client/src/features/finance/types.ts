export interface InstallmentSummaryItem {
  id: string;
  dueDate: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
  clientName: string;
  quoteId: string;
}

export interface ExpenseLogSummaryItem {
  id: string;
  expenseName: string;
  category: string | null;
  dueDay: number | null;
  dueDate: string | null;
  isRecurring: boolean;
  amount: number;
  status: 'PENDING' | 'PAID';
}

export interface CashflowMonth {
  month: number;
  year: number;
  income: number;
  expense: number;
}

export interface OverdueInstallment {
  id: string;
  clientName: string;
  amount: number;
  dueDate: string;
  daysOverdue: number;
}

export interface UpcomingInstallment {
  id: string;
  clientName: string;
  amount: number;
  dueDate: string;
  daysUntilDue: number;
}

export interface FinanceSummary {
  balance: number;
  openingBalance: number;
  month: number;
  year: number;
  projected: {
    incoming: number;
    outgoing: number;
  };
  realized: {
    netProfit: number;
  };
  installments: InstallmentSummaryItem[];
  expenseLogs: ExpenseLogSummaryItem[];
}

export interface DRECategoryRow {
  category: string | null;
  previsto:  number;
  realizado: number;
}

export interface DREResponse {
  month:              number;
  year:               number;
  receitaPrevista:    number;
  receitaRealizada:   number;
  despesaPrevista:    number;
  despesaRealizada:   number;
  resultadoPrevisto:  number;
  resultadoRealizado: number;
  expensesByCategory: DRECategoryRow[];
}
