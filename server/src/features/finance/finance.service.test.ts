import { computeBalance, toCashTransactionResponse } from './finance.service';

describe('computeBalance', () => {
  it('returns openingBalance when no transactions', () => {
    expect(computeBalance(50000, [])).toBe(50000);
  });

  it('adds INCOME and subtracts EXPENSE', () => {
    const txs = [
      { type: 'INCOME' as const, amount: 30000 },
      { type: 'INCOME' as const, amount: 20000 },
      { type: 'EXPENSE' as const, amount: 10000 },
    ];
    // 50000 + 30000 + 20000 - 10000 = 90000
    expect(computeBalance(50000, txs)).toBe(90000);
  });

  it('handles zero opening balance', () => {
    const txs = [{ type: 'INCOME' as const, amount: 15000 }];
    expect(computeBalance(0, txs)).toBe(15000);
  });

  it('returns negative when expenses exceed income + opening', () => {
    const txs = [{ type: 'EXPENSE' as const, amount: 5000 }];
    expect(computeBalance(0, txs)).toBe(-5000);
  });
});

describe('toCashTransactionResponse', () => {
  it('marks manual transactions as editable and preserves optional fields', () => {
    const response = toCashTransactionResponse({
      id: 'manual-tx',
      type: 'EXPENSE',
      amount: 12500,
      date: new Date('2026-08-24T12:00:00.000Z'),
      origin: 'MANUAL',
      description: 'Fuel reimbursement',
      category: 'Transport',
      createdAt: new Date('2026-08-24T12:30:00.000Z'),
    });

    expect(response).toEqual({
      id: 'manual-tx',
      type: 'EXPENSE',
      amount: 12500,
      date: '2026-08-24',
      origin: 'MANUAL',
      description: 'Fuel reimbursement',
      category: 'Transport',
      createdAt: '2026-08-24T12:30:00.000Z',
      editable: true,
    });
  });

  it('marks automatic transactions as non-editable', () => {
    const response = toCashTransactionResponse({
      id: 'automatic-tx',
      type: 'INCOME',
      amount: 42000,
      date: new Date('2026-08-24T12:00:00.000Z'),
      origin: 'INSTALLMENT',
      description: 'Client payment',
      category: null,
      createdAt: new Date('2026-08-24T12:30:00.000Z'),
    });

    expect(response.editable).toBe(false);
    expect(response.origin).toBe('INSTALLMENT');
  });
});
