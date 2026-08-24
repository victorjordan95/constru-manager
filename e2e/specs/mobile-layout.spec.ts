import { test, expect } from '../fixtures/index';

const MOBILE_VIEWPORT = { width: 390, height: 844 };

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(MOBILE_VIEWPORT.width);
}

test.describe('Authenticated mobile layout', () => {
  test('keeps authenticated tables inside the viewport and uses responsive labels', async ({
    adminPage: page,
    createdClient,
    acceptedQuote,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto('/clients');
    await expect(page.getByText(createdClient.name)).toBeVisible();
    await expect(page.locator('.app-topbar')).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await expect(page.getByRole('link', { name: 'Orçamentos' })).toBeVisible();
    await page.getByRole('link', { name: 'Orçamentos' }).click();

    await expect(page).toHaveURL(/\/quotes$/);
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expect(page.locator('table.responsive-table td[data-label]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto('/finance');
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expect(page.locator('table.responsive-table td[data-label]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto('/cash-book');
    await expect(page.getByRole('heading', { name: 'Livro caixa' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
