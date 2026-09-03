import { apiFetch, test, expect } from '../fixtures/index';

// Today's date in YYYY-MM-DD for the installment date input
function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

test.describe('Orçamentos', () => {
  test('aceita orçamento pelo link público e mantém o estado após recarregar', async ({
    adminPage: page,
    createdClient,
    createdProduct,
  }) => {
    const quoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Aceite público', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const quote = (await quoteRes.json()) as { id: string };
    const shareRes = await apiFetch(`/quotes/${quote.id}/share`, { method: 'POST' });
    const shared = (await shareRes.json()) as { publicToken: string };

    await page.goto(`/p/quotes/${shared.publicToken}`);
    await page.getByRole('button', { name: 'Aceitar este orçamento' }).click();
    await expect(page.getByText('Confirmar aceite', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar aceite →' }).click();
    await expect(page.getByText('Orçamento aceito!')).toBeVisible();

    await page.reload();
    await expect(page.getByText('Orçamento aceito!')).toBeVisible();
  });

  test('abre o link público, baixa o PDF e registra recusa', async ({
    adminPage: page,
    createdClient,
    createdProduct,
  }) => {
    const quoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Serviços públicos', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 5,
        maxInstallments: 3,
        selectedClauseIds: [],
      }),
    });
    const quote = (await quoteRes.json()) as { id: string; quoteNumber: number };
    const shareRes = await apiFetch(`/quotes/${quote.id}/share`, { method: 'POST' });
    const shared = (await shareRes.json()) as { publicToken: string };

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/p/quotes/${shared.publicToken}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Nº ${quote.quoteNumber}`);
    await expect(page.getByText('Aguardando decisão')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeEnabled();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar PDF' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`orcamento-${quote.quoteNumber}.pdf`);

    await page.getByRole('button', { name: 'Recusar orçamento' }).click();
    await page.getByLabel('Motivo da recusa').fill('Precisamos ajustar o escopo.');
    await page.getByRole('button', { name: 'Confirmar recusa' }).click();
    await expect(page.getByText('Orçamento recusado')).toBeVisible();

    const detailRes = await apiFetch(`/quotes/${quote.id}`);
    const detail = (await detailRes.json()) as { status: string; decisions: Array<{ decision: string; reason: string | null }> };
    expect(detail.status).toBe('REJECTED');
    expect(detail.decisions[0]).toEqual(expect.objectContaining({ decision: 'REJECTED', reason: 'Precisamos ajustar o escopo.' }));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.goto(`/quotes/${quote.id}`);
    await expect(page.getByRole('heading', { name: 'Histórico de decisões' })).toBeVisible();
    await expect(page.getByText('Recusa pelo cliente')).toBeVisible();
  });

  test('cria orçamento, adiciona revisão e aceita com parcelas', async ({
    adminPage: page,
    createdClient,
    createdProduct,
  }) => {
    // ── CREATE QUOTE ─────────────────────────────────────────────────────────
    await page.goto('/quotes/new');

    // Select client — the <select> is inside <label><span>Cliente *</span><select /></label>
    // Wait for clients to load first
    await expect(
      page.getByLabel('Cliente *').locator(`option[value="${createdClient.id}"]`),
    ).toHaveCount(1);
    await page.getByLabel('Cliente *').selectOption(createdClient.id);

    // Every quote needs at least one named section
    await page.getByPlaceholder('Nome do serviço').fill('Serviços');

    // First item row has: [type select][product select][quantity input]
    // page.locator('select') at indices: 0=Cliente, 1=type (Produto/Kit), 2=product
    const itemTypeSelect = page.locator('select').nth(1);
    await itemTypeSelect.selectOption('product');

    const itemProductSelect = page.locator('select').nth(2);
    // Wait for products to load
    await expect(
      itemProductSelect.locator(`option[value="${createdProduct.id}"]`),
    ).toHaveCount(1);
    await itemProductSelect.selectOption(createdProduct.id);

    // Verify total preview updates
    await expect(page.getByText(/Total:/)).toBeVisible();

    await page.getByRole('button', { name: 'Criar Orçamento' }).click();

    // Should redirect to quote detail page /quotes/<id>
    await expect(page).toHaveURL(/\/quotes\/[^/]+$/);
    // Verify client name appears in page heading
    await expect(page.getByRole('heading', { level: 1 })).toContainText(createdClient.name);

    // ── ADD VERSION ──────────────────────────────────────────────────────────
    await page.getByRole('link', { name: '+ Nova Versão' }).click();
    await expect(page).toHaveURL(/\/quotes\/.+\/versions\/new/);

    // Version form is prefilled with active version items
    // Add a labor cost to differentiate this version
    await page.getByLabel('Mão de obra (R$)').clear();
    await page.getByLabel('Mão de obra (R$)').fill('50');

    await page.getByRole('button', { name: 'Salvar Versão' }).click();

    // Back on detail page — "Versão 2" should be visible
    await expect(page).toHaveURL(/\/quotes\/[^/]+$/);
    await expect(page.getByText('Versão 2')).toBeVisible();

    // ── ACCEPT QUOTE ─────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'Aceitar' }).click();

    // AcceptQuoteModal appears
    await expect(page.getByRole('heading', { name: 'Aceitar Orçamento' })).toBeVisible();

    // Choose INSTALLMENTS
    await page.getByLabel('Forma de pagamento').selectOption('INSTALLMENTS');

    // Set 1 installment, date = today
    await page.getByLabel('Nº de parcelas').selectOption('1');
    await page.getByLabel('Data da 1ª parcela').fill(todayISO());

    // Preview table should appear
    await expect(page.getByText('Previsão de parcelas')).toBeVisible();

    await page.getByRole('button', { name: 'Confirmar Aceitação' }).click();

    // Modal closes, detail page shows sale info
    await expect(page.getByText('Venda Registrada')).toBeVisible();
    await expect(page.getByText('Parcelado')).toBeVisible();
  });
});
