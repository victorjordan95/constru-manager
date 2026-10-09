import { test, expect } from '../fixtures/index';

test.describe('Clientes', () => {
  test('cria, edita e exclui um cliente', async ({ adminPage: page }) => {
    const suffix = Date.now().toString();
    const createdName = `E2E Cliente Teste ${suffix}`;
    const editedName = `E2E Cliente Editado ${suffix}`;
    // ── CREATE ──────────────────────────────────────────────────────────────
    await page.goto('/clients');
    await page.getByRole('button', { name: '+ Novo Cliente' }).first().click();
    await expect(page).toHaveURL('/clients/new');

    await page.getByLabel('Nome *').fill(createdName);
    // Label text is dynamic: "CPF/CNPJ *" before typing, regex handles all states
    await page.getByLabel(/CPF|CNPJ/).fill(`1234567${suffix.slice(-4)}`.padEnd(11, '0'));
    await page.getByRole('button', { name: 'Criar' }).click();

    await expect(page).toHaveURL('/clients');
    await expect(page.getByText(createdName)).toBeVisible();

    // ── EDIT ─────────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'Editar' }).first().click();
    await expect(page.getByLabel('Nome *')).toHaveValue(createdName);

    await page.getByLabel('Nome *').clear();
    await page.getByLabel('Nome *').fill(editedName);
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page).toHaveURL('/clients');
    await expect(page.getByText(editedName)).toBeVisible();

    // ── DELETE ───────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'Excluir' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
    // After deletion + query invalidation the row disappears
    await expect(page.getByText(editedName)).not.toBeVisible();
  });
});
