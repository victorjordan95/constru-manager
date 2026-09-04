export interface InstallmentSummaryItem {
  id: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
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
  metrics: {
    sold: number;
    received: number;
    toReceive: number;
    overdue: number;
    expensesProjected: number;
    expensesRealized: number;
    estimatedProfit: number;
    receivable?: number;
    paidThisMonth?: number;
  };
  installments: InstallmentSummaryItem[];
  expenseLogs: ExpenseLogSummaryItem[];
}

export type ReceivableStatus = 'PENDING' | 'PAID' | 'OVERDUE';

export interface Receivable {
  id: string;
  kind: 'INSTALLMENT' | 'SALE';
  saleId: string;
  quoteId: string;
  clientId: string;
  clientName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: ReceivableStatus;
}

export interface PaymentInput {
  amount: number;
  paidAt?: string;
  method?: string;
  note?: string;
  idempotencyKey?: string;
}

export interface FinancePayment {
  id: string;
  saleId: string;
  installmentId: string | null;
  amount: number;
  paidAt: string;
  method: string | null;
  note: string | null;
}

export interface PaymentResponse {
  replayed: boolean;
  payment: FinancePayment;
  sale: { id: string; total: number; paidAmount: number; remainingAmount: number };
  installment?: {
    id: string;
    amount: number;
    paidAmount: number;
    remainingAmount: number;
    dueDate: string;
    status: ReceivableStatus;
    paidAt: string | null;
  };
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
