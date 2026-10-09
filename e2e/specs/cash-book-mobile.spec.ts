import { test, expect } from '../fixtures/index';
import type { Locator, Page } from '@playwright/test';

const MOBILE_VIEWPORT = { width: 390, height: 844 };

function uniqueLabel(prefix: string) {
  return `${prefix} ${Date.now()}`;
}

function transactionCard(page: Page, description: string): Locator {
  return page.locator('article').filter({ hasText: description });
}

async function fillCashBookForm(
  page: Page,
  {
    type,
    amountDigits,
    description,
    category,
  }: {
    type: 'Entrada' | 'Saída';
    amountDigits: string;
    description: string;
    category: string;
  },
) {
  // 'Tipo' also labels the filter select on the page behind the modal
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tipo').selectOption({ label: type });
  await dialog.getByLabel('Valor (R$)').fill(amountDigits);
  await dialog.getByLabel('Categoria').fill(category);
  await dialog.getByLabel('Descrição').fill(description);
}

type SummaryLabel = 'Entradas' | 'Saídas' | 'Saldo do período';

function summaryValue(page: Page, label: SummaryLabel): Locator {
  // The same words appear as <option>s in the filter selects — stay in the cards
  const summaryLabel = page.locator('.cash-book-summary').getByText(label, { exact: true }).first();
  return summaryLabel.locator('xpath=ancestor::div[1]').locator('p').nth(1);
}

async function summaryCents(page: Page, label: SummaryLabel): Promise<number> {
  const text = (await summaryValue(page, label).textContent()) ?? '';
  const cents = Number(text.replace(/[^\d]/g, ''));
  return text.includes('-') ? -cents : cents;
}

// Totals are compared with the values on screen before the test, so the spec
// also holds on an environment that already has cash book rows this month.
async function expectSummaryDelta(page: Page, baseline: Record<SummaryLabel, number>, label: SummaryLabel, deltaCents: number) {
  await expect(summaryValue(page, label)).toBeVisible();
  await expect.poll(() => summaryCents(page, label)).toBe(baseline[label] + deltaCents);
}

async function readSummary(page: Page): Promise<Record<SummaryLabel, number>> {
  await expect(summaryValue(page, 'Entradas')).toBeVisible();
  return {
    Entradas: await summaryCents(page, 'Entradas'),
    'Saídas': await summaryCents(page, 'Saídas'),
    'Saldo do período': await summaryCents(page, 'Saldo do período'),
  };
}

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(MOBILE_VIEWPORT.width);
}

test.describe('Cash book acceptance', () => {
  test('cash book CRUD keeps manual rows and totals in sync', async ({ financePage: page }) => {
    const incomeDescription = uniqueLabel('E2E Receita Manual');
    // Must not contain the original text: card lookups match by substring
    const updatedIncomeDescription = uniqueLabel('E2E Receita Editada');
    const expenseDescription = uniqueLabel('E2E Saída Manual');

    await page.goto('/cash-book');
    await expect(page.getByRole('heading', { level: 1, name: 'Livro caixa' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar / imprimir' })).toBeVisible();
    await expect(page.locator('.app-shell__topbar').getByRole('button', { name: 'Baixar / imprimir' })).toHaveCount(0);
    await expect(page.locator('.app-shell__sidebar').getByRole('button', { name: 'Baixar / imprimir' })).toHaveCount(0);
    const baseline = await readSummary(page);

    await page.locator('.page-actions').getByRole('button', { name: '+ Novo lançamento' }).click();
    await fillCashBookForm(page, {
      type: 'Entrada',
      amountDigits: '100000',
      description: incomeDescription,
      category: 'Serviços',
    });
    await page.getByRole('button', { name: 'Criar lançamento' }).click();

    const incomeCard = transactionCard(page, incomeDescription);
    await expect(incomeCard).toHaveCount(1);
    await expect(incomeCard.getByText('+R$ 1.000,00')).toBeVisible();
    await expectSummaryDelta(page, baseline, 'Entradas', 100000);
    await expectSummaryDelta(page, baseline, 'Saldo do período', 100000);

    await page.locator('.page-actions').getByRole('button', { name: '+ Novo lançamento' }).click();
    await fillCashBookForm(page, {
      type: 'Saída',
      amountDigits: '25000',
      description: expenseDescription,
      category: 'Materiais',
    });
    await page.getByRole('button', { name: 'Criar lançamento' }).click();

    const expenseCard = transactionCard(page, expenseDescription);
    await expect(expenseCard).toHaveCount(1);
    await expect(expenseCard.getByText('-R$ 250,00')).toBeVisible();
    await expectSummaryDelta(page, baseline, 'Entradas', 100000);
    await expectSummaryDelta(page, baseline, 'Saídas', 25000);
    await expectSummaryDelta(page, baseline, 'Saldo do período', 75000);

    await incomeCard.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('heading', { name: 'Editar lançamento' })).toBeVisible();
    await page.getByLabel('Descrição').fill(updatedIncomeDescription);
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(transactionCard(page, updatedIncomeDescription)).toHaveCount(1);
    await expect(transactionCard(page, incomeDescription)).toHaveCount(0);

    await transactionCard(page, updatedIncomeDescription).getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByRole('heading', { name: 'Excluir lançamento' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();

    await expect(transactionCard(page, updatedIncomeDescription)).toHaveCount(0);
    await expect(transactionCard(page, expenseDescription)).toHaveCount(1);
    await expectSummaryDelta(page, baseline, 'Entradas', 0);
    await expectSummaryDelta(page, baseline, 'Saídas', 25000);
    await expectSummaryDelta(page, baseline, 'Saldo do período', -25000);
  });

  test('cash book mobile keeps the sidebar off-canvas and closes the drawer after navigation', async ({
    financePage: page,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto('/finance');

    // Locate by class: the accessible name flips to 'Fechar menu' once it opens
    const menuButton = page.locator('.hamburger');
    const sidebar = page.locator('.app-shell__sidebar');

    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect
      .poll(() =>
        sidebar.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return rect.right;
        }),
      )
      .toBeLessThanOrEqual(0);

    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    await expect(menuButton).toHaveAttribute('aria-label', 'Fechar menu');
    await expect(page.getByRole('link', { name: 'Livro caixa' })).toBeVisible();

    await page.getByRole('link', { name: 'Livro caixa' }).click();
    await expect(page).toHaveURL(/\/cash-book$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Livro caixa' })).toBeVisible();
    await expect(page.locator('.hamburger')).toHaveAttribute('aria-expanded', 'false');
    await expectNoHorizontalOverflow(page);
  });

  test('cash book print hides no-print controls while preserving the main content', async ({
    financePage: page,
  }) => {
    const description = uniqueLabel('E2E Impressão Manual');

    await page.goto('/cash-book');
    await expect(page.getByRole('heading', { level: 1, name: 'Livro caixa' })).toBeVisible();

    await page.locator('.page-actions').getByRole('button', { name: '+ Novo lançamento' }).click();
    await fillCashBookForm(page, {
      type: 'Entrada',
      amountDigits: '10000',
      description,
      category: 'Impressão',
    });
    await page.getByRole('button', { name: 'Criar lançamento' }).click();

    const newEntryButton = page.getByRole('button', { name: '+ Novo lançamento' }).first();
    const fromFilter = page.locator('#cash-book-start-date');
    const toFilter = page.locator('#cash-book-end-date');
    const typeFilter = page.locator('#cash-book-type-filter');
    const originFilter = page.locator('#cash-book-origin-filter');
    const editButton = transactionCard(page, description).getByRole('button', { name: 'Editar' });
    const deleteButton = transactionCard(page, description).getByRole('button', { name: 'Excluir' });
    const mainContent = page.locator('.app-shell__main');

    await page.emulateMedia({ media: 'print' });

    await expect(newEntryButton).toBeHidden();
    await expect(fromFilter).toBeHidden();
    await expect(toFilter).toBeHidden();
    await expect(typeFilter).toBeHidden();
    await expect(originFilter).toBeHidden();
    await expect(editButton).toBeHidden();
    await expect(deleteButton).toBeHidden();
    await expect(mainContent).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Livro caixa' })).toBeVisible();
    await expect(page.getByText('Entradas e saídas consolidadas do financeiro')).toBeVisible();
    await expect(page.locator('.cash-book-print-table')).toBeVisible();
    await expect(page.locator('.cash-book-screen-list')).toBeHidden();
    await expect(page.locator('.cash-book-print-table').getByText(description)).toBeVisible();
  });
});
