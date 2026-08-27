import { test, expect } from '../fixtures/index';

test.describe('Financeiro', () => {
  test('define saldo inicial', async ({ financePage: page }) => {
    await page.goto('/finance');
    await expect(page.getByText('Saldo em Caixa')).toBeVisible();

    await page.getByRole('button', { name: 'Editar saldo inicial' }).click();
    await page.getByPlaceholder('Ex: 5000.00').fill('1000');
    await page.getByRole('button', { name: 'Salvar' }).click();

    // After save, the balance card reflects the new opening balance
    // openingBalance = 100000 cents → "Saldo inicial: R$ 1.000,00"
    // Note: Intl.NumberFormat uses non-breaking space between R$ and number
    await expect(page.getByText(/Saldo inicial:\s*R\$\s*1\.000,00/)).toBeVisible();
  });

  test('exibe parcela do mês e marca como paga', async ({
    financePage: page,
    acceptedQuote,
  }) => {
    await page.goto('/finance');

    // The installment also shows in the overdue banner, so scope the lookup to
    // the month table instead of matching the client name page-wide.
    const monthTable = page
      .getByRole('heading', { name: 'Parcelas do Mês' })
      .locator('xpath=following::table[1]');
    const row = monthTable.locator('tr', { hasText: acceptedQuote.clientName });
    await expect(row).toBeVisible();

    // Mark the installment as paid — the action is behind a confirm dialog
    await row.getByRole('button', { name: 'Marcar como pago' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar como paga' }).click();

    // The button only renders while the installment is pending, so its absence
    // is the real proof — "Pago" alone also matches "Marcar como pago".
    await expect(row.getByRole('button', { name: 'Marcar como pago' })).toHaveCount(0, { timeout: 8000 });
    await expect(row.getByText('Pago', { exact: true })).toBeVisible();
  });

  test('exibe despesa fixa do mês e marca como paga', async ({
    financePage: page,
    createdExpense,
  }) => {
    await page.goto('/finance');

    // Fetching /finance/summary auto-creates FixedExpenseLog for createdExpense
    // in the current month — so it appears in the expenseLogs table
    await expect(page.getByText(createdExpense.name)).toBeVisible();

    const row = page.locator('tr', { hasText: createdExpense.name });
    await row.getByRole('button', { name: 'Marcar como pago' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar como paga' }).click();

    await expect(row.getByRole('button', { name: 'Marcar como pago' })).toHaveCount(0, { timeout: 8000 });
    await expect(row.getByText('Pago', { exact: true })).toBeVisible();
  });
});
