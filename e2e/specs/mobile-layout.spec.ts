import { apiFetch, test, expect } from '../fixtures/index';

const MOBILE_VIEWPORT = { width: 390, height: 844 };

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(MOBILE_VIEWPORT.width);
}

async function openDrawerAndNavigate(
  page: import('@playwright/test').Page,
  linkName: string,
  expectedPath: RegExp,
) {
  // Locate by class: the accessible name flips to 'Fechar menu' once it opens
  const menuButton = page.locator('.hamburger');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  const link = page.getByRole('link', { name: linkName });
  if (!(await link.isVisible())) {
    const groupLabel = ['Painel', 'Livro caixa', 'DRE', 'Despesas'].includes(linkName) ? 'Financeiro' : linkName === 'Orçamentos' ? 'Comercial' : 'Obras';
    await page.getByRole('button', { name: groupLabel, exact: true }).click();
  }
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(expectedPath);
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
}

async function expectResponsiveCells(
  page: import('@playwright/test').Page,
  rowText: string,
) {
  const row = page.locator('table.responsive-table tbody tr').filter({ hasText: rowText });
  expect(await row.count()).toBeGreaterThan(0);
  await expect(row.first().locator('td[data-label]').first()).toBeVisible();
}

async function expectCashBookResponsiveCard(
  page: import('@playwright/test').Page,
  description: string,
) {
  const card = page.locator('article').filter({ hasText: description });
  await expect(card).toHaveCount(1);
  // The card has several <strong>s (date, origin…); the title is the first
  await expect(card.locator('strong').first()).toContainText(description);
}

test.describe('Authenticated mobile layout', () => {
  test('keeps authenticated routes inside the viewport at 390px', async ({
    adminPage: page,
    createdClient,
    acceptedQuote,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto('/clients');
    await expect(page.getByText(createdClient.name).first()).toBeVisible();
    await expect(page.locator('.app-topbar')).toBeVisible();
    await expectResponsiveCells(page, createdClient.name);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Orçamentos', /\/quotes$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectResponsiveCells(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Painel', /\/finance$/);
    // The installment also appears in the overdue banner, so pin the assertions
    // to the month table.
    const monthTable = page
      .getByRole('heading', { name: 'Parcelas do Mês' })
      .locator('xpath=following::table[1]');
    const monthRow = monthTable.locator('tbody tr').filter({ hasText: acceptedQuote.clientName });
    await expect(monthRow).toHaveCount(1);
    await expect(monthRow.locator('td[data-label]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // The cash book only records an installment once it is paid
    await apiFetch(`/finance/installments/${acceptedQuote.installmentId}/pay`, { method: 'PATCH' });

    await openDrawerAndNavigate(page, 'Livro caixa', /\/cash-book$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Livro caixa' })).toBeVisible();
    await expectCashBookResponsiveCard(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);

    await page.goto('/home');
    await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectResponsiveCells(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);
  });
});
