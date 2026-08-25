import { test, expect } from '../fixtures/index';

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
  const menuButton = page.getByRole('button', { name: 'Abrir menu' });
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: linkName })).toBeVisible();
  await page.getByRole('link', { name: linkName }).click();
  await expect(page).toHaveURL(expectedPath);
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
}

async function expectResponsiveCells(
  page: import('@playwright/test').Page,
  rowText: string,
) {
  const row = page.locator('table.responsive-table tbody tr').filter({ hasText: rowText });
  await expect(row).toHaveCount(1);
  await expect(row.locator('td[data-label]').first()).toBeVisible();
}

async function expectCashBookResponsiveCard(
  page: import('@playwright/test').Page,
  description: string,
) {
  const card = page.locator('article').filter({ hasText: description });
  await expect(card).toHaveCount(1);
  await expect(card.locator('strong')).toContainText(description);
}

test.describe('Authenticated mobile layout', () => {
  test('keeps authenticated routes inside the viewport at 390px', async ({
    adminPage: page,
    createdClient,
    acceptedQuote,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto('/clients');
    await expect(page.getByText(createdClient.name)).toBeVisible();
    await expect(page.locator('.app-topbar')).toBeVisible();
    await expectResponsiveCells(page, createdClient.name);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Orçamentos', /\/quotes$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectResponsiveCells(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Painel', /\/finance$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectResponsiveCells(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Livro caixa', /\/cash-book$/);
    await expect(page.getByRole('heading', { name: 'Livro caixa' })).toBeVisible();
    await expectCashBookResponsiveCard(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);

    await page.goto('/home');
    await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectResponsiveCells(page, acceptedQuote.clientName);
    await expectNoHorizontalOverflow(page);
  });
});
