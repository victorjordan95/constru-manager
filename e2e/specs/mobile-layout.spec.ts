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
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await expect(page.getByRole('link', { name: linkName })).toBeVisible();
  await page.getByRole('link', { name: linkName }).click();
  await expect(page).toHaveURL(expectedPath);
  await expect(page.getByRole('button', { name: 'Abrir menu' })).toHaveAttribute('aria-expanded', 'false');
}

async function expectResponsiveCellsWhenAvailable(page: import('@playwright/test').Page) {
  const rowCount = await page.locator('table.responsive-table tbody tr').count();
  if (rowCount > 0) {
    await expect(page.locator('table.responsive-table td[data-label]').first()).toBeVisible();
  }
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
    await expectResponsiveCellsWhenAvailable(page);
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Orçamentos', /\/quotes$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Painel', /\/finance$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await openDrawerAndNavigate(page, 'Livro caixa', /\/cash-book$/);
    await expect(page.getByRole('heading', { name: 'Livro caixa' })).toBeVisible();
    await expectResponsiveCellsWhenAvailable(page);
    await expectNoHorizontalOverflow(page);
  });
});
