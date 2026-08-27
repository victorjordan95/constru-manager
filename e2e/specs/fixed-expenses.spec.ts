import { test, expect } from '../fixtures/index';

test.describe('Despesas Fixas', () => {
  test('cria, edita e desativa uma despesa fixa', async ({ financePage: page }) => {
    // ── CREATE ──────────────────────────────────────────────────────────────
    await page.goto('/expenses');
    // The label repeats in the empty state, so pin it to the header action
    await page.locator('.page-actions').getByRole('button', { name: '+ Nova Despesa' }).click();
    await expect(page).toHaveURL('/expenses/new');

    await page.getByLabel('Nome *').fill('E2E Conta Luz Teste');
    // The field is currency-masked: digits are cents, so 15000 -> R$ 150,00
    await page.getByLabel('Valor (R$) *').fill('15000');
    await page.getByLabel('Dia de Vencimento (1–28) *').fill('10');
    await page.getByLabel('Categoria').selectOption('Utilidades');

    await page.getByRole('button', { name: 'Criar' }).click();
    await expect(page).toHaveURL('/expenses');
    await expect(page.getByText('E2E Conta Luz Teste')).toBeVisible();

    // ── EDIT ─────────────────────────────────────────────────────────────────
    const expenseRow = page.locator('tr', { hasText: 'E2E Conta Luz Teste' });
    await expenseRow.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByLabel('Nome *')).toHaveValue('E2E Conta Luz Teste');

    await page.getByLabel('Valor (R$) *').clear();
    await page.getByLabel('Valor (R$) *').fill('20000');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page).toHaveURL('/expenses');
    // R$ 200.00 = 20000 cents; formatCurrency(20000) → "R$ 200,00" (with NBSP)
    await expect(expenseRow.getByText(/R\$\s*200,00/)).toBeVisible();

    // ── DEACTIVATE ───────────────────────────────────────────────────────────
    await expenseRow.getByRole('button', { name: 'Desativar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Desativar' }).click();
    await expect(page.getByText('E2E Conta Luz Teste')).not.toBeVisible();
  });
});
