import { test, expect } from '../fixtures/index';

test.describe('Kits', () => {
  test('cria e edita um kit', async ({ adminPage: page, createdProduct }) => {
    // ── CREATE ──────────────────────────────────────────────────────────────
    await page.goto('/kits');
    await page.getByRole('button', { name: 'Novo kit' }).first().click();
    await expect(page).toHaveURL('/kits/new');

    await page.getByLabel('Nome do Kit *').fill('E2E Kit Teste');

    // Wait for products to load into the select
    await expect(
      page.getByRole('combobox').first().locator(`option[value="${createdProduct.id}"]`),
    ).toHaveCount(1);

    // The first <select> on the form is the product selector for the first item row
    await page.getByRole('combobox').first().selectOption(createdProduct.id);

    // Quantity input — default is 1, change to a fraction
    await page.getByLabel('Quantidade').first().fill('2,5');

    // Preview total should be visible (createdProduct.finalPrice * 2.5)
    await expect(page.getByText(/Total estimado/)).toBeVisible();

    await page.getByRole('button', { name: 'Criar' }).click();
    await expect(page).toHaveURL('/kits');
    await expect(page.getByText('E2E Kit Teste')).toBeVisible();

    // ── EDIT ─────────────────────────────────────────────────────────────────
    // Scope to the heading element's parent card and click its Editar button
    await page.getByRole('heading', { name: 'E2E Kit Teste', exact: true })
      .locator('..')
      .locator('..')
      .getByRole('button', { name: 'Editar' })
      .click();
    await page.waitForURL(/\/kits\/[^/]+\/edit/);
    await expect(page.getByLabel('Nome do Kit *')).toHaveValue('E2E Kit Teste');
    // The saved fraction must come back as typed, not as 25
    await expect(page.getByLabel('Quantidade').first()).toHaveValue('2,5');

    await page.getByLabel('Nome do Kit *').clear();
    await page.getByLabel('Nome do Kit *').fill('E2E Kit Editado');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page).toHaveURL('/kits');
    await expect(page.getByText('E2E Kit Editado')).toBeVisible();
  });
});
