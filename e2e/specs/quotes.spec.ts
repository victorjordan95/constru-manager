import { apiFetch, test, expect } from '../fixtures/index';

const SERVER_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';

// Today's date in YYYY-MM-DD for the installment date input
function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

async function publicFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  return fetch(`${SERVER_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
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

    const repeatedAcceptRes = await publicFetch(`/public/quotes/${shared.publicToken}/accept`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.11' },
    });
    expect(repeatedAcceptRes.status).toBe(200);
    expect((await repeatedAcceptRes.json()).status).toBe('CLIENT_ACCEPTED');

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

  test('congela a versão compartilhada e invalida o link ao criar revisão', async ({
    createdClient,
    createdProduct,
  }) => {
    const quoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Versão inicial', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const quote = (await quoteRes.json()) as { id: string };
    const firstShareRes = await apiFetch(`/quotes/${quote.id}/share`, { method: 'POST' });
    const firstShare = (await firstShareRes.json()) as { publicToken: string; versionId: string };

    const firstPublicRes = await publicFetch(`/public/quotes/${firstShare.publicToken}`, {
      headers: { 'X-Forwarded-For': '198.51.100.31' },
    });
    expect(firstPublicRes.status).toBe(200);
    const firstPublic = (await firstPublicRes.json()) as { activeVersion: { version: number } };
    expect(firstPublic.activeVersion).toEqual(expect.objectContaining({ version: 1 }));
    expect(firstPublic.activeVersion).not.toHaveProperty('id');

    const addVersionRes = await apiFetch(`/quotes/${quote.id}/versions`, {
      method: 'POST',
      body: JSON.stringify({
        sections: [{ name: 'Versão revisada', laborCost: 5000, items: [{ productId: createdProduct.id, quantity: 2 }] }],
        discount: 0,
      }),
    });
    expect(addVersionRes.status).toBe(200);

    const detailRes = await apiFetch(`/quotes/${quote.id}`);
    const detail = (await detailRes.json()) as {
      status: string;
      activeVersion: { id: string; version: number };
      versions: Array<{ id: string; version: number }>;
    };
    expect(detail.status).toBe('PENDING_REVIEW');
    expect(detail.activeVersion).toEqual(expect.objectContaining({ version: 2 }));
    expect(detail.versions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: firstShare.versionId, version: 1 }),
    ]));

    const staleLinkRes = await publicFetch(`/public/quotes/${firstShare.publicToken}`, {
      headers: { 'X-Forwarded-For': '198.51.100.32' },
    });
    expect(staleLinkRes.status).toBe(404);

    const secondShareRes = await apiFetch(`/quotes/${quote.id}/share`, { method: 'POST' });
    const secondShare = (await secondShareRes.json()) as { publicToken: string; versionId: string };
    expect(secondShare.versionId).toBe(detail.activeVersion.id);
    expect(secondShare.publicToken).not.toBe(firstShare.publicToken);

    const secondPublicRes = await publicFetch(`/public/quotes/${secondShare.publicToken}`, {
      headers: { 'X-Forwarded-For': '198.51.100.33' },
    });
    expect(secondPublicRes.status).toBe(200);
    const secondPublic = (await secondPublicRes.json()) as { activeVersion: { version: number } };
    expect(secondPublic.activeVersion).toEqual(expect.objectContaining({ version: 2 }));
    expect(secondPublic.activeVersion).not.toHaveProperty('id');
  });

  test('expira e cancela links públicos sem permitir decisão', async ({
    adminPage: page,
    createdClient,
    createdProduct,
  }) => {
    const expiredQuoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        validUntil: '2020-01-01T00:00:00.000Z',
        sections: [{ name: 'Orçamento expirado', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const expiredQuote = (await expiredQuoteRes.json()) as { id: string };
    const expiredShareRes = await apiFetch(`/quotes/${expiredQuote.id}/share`, { method: 'POST' });
    const expiredShare = (await expiredShareRes.json()) as { publicToken: string };

    const expiredViewRes = await publicFetch(`/public/quotes/${expiredShare.publicToken}`, {
      headers: { 'X-Forwarded-For': '198.51.100.41' },
    });
    expect(expiredViewRes.status).toBe(200);
    expect((await expiredViewRes.json()).status).toBe('EXPIRED');

    const expiredDecisionRes = await publicFetch(`/public/quotes/${expiredShare.publicToken}/accept`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.42' },
    });
    expect(expiredDecisionRes.status).toBe(409);
    expect((await expiredDecisionRes.json()).code).toBe('QUOTE_EXPIRED');

    await page.goto(`/p/quotes/${expiredShare.publicToken}`);
    await expect(page.getByText('Este orçamento expirou e não está disponível para decisão.')).toBeVisible();

    const cancelledQuoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Orçamento cancelado', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const cancelledQuote = (await cancelledQuoteRes.json()) as { id: string };
    const cancelledShareRes = await apiFetch(`/quotes/${cancelledQuote.id}/share`, { method: 'POST' });
    const cancelledShare = (await cancelledShareRes.json()) as { publicToken: string };

    const cancelRes = await apiFetch(`/quotes/${cancelledQuote.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    expect(cancelRes.status).toBe(200);

    const cancelledViewRes = await publicFetch(`/public/quotes/${cancelledShare.publicToken}`, {
      headers: { 'X-Forwarded-For': '198.51.100.43' },
    });
    expect(cancelledViewRes.status).toBe(200);
    expect((await cancelledViewRes.json()).status).toBe('CANCELLED');

    const cancelledDecisionRes = await publicFetch(`/public/quotes/${cancelledShare.publicToken}/accept`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.44' },
    });
    expect(cancelledDecisionRes.status).toBe(409);
    expect((await cancelledDecisionRes.json()).code).toBe('QUOTE_CANCELLED');

    await page.goto(`/p/quotes/${cancelledShare.publicToken}`);
    await expect(page.getByText('Este orçamento foi cancelado e não está disponível para decisão.')).toBeVisible();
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
    await page.getByRole('link', { name: 'Nova versão' }).click();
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

  test('aplica o desconto à vista escolhido no aceite', async ({
    adminPage: page,
    createdClient,
    createdProduct,
  }) => {
    const quoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'À vista', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 10,
        selectedClauseIds: [],
      }),
    });
    const quote = (await quoteRes.json()) as { id: string };
    const total = createdProduct.finalPrice;
    const discounted = Math.round((total * 90) / 100);

    await page.goto(`/quotes/${quote.id}`);
    await page.getByRole('button', { name: 'Aceitar' }).click();

    // Offered for cash only, already checked
    const discount = page.getByRole('checkbox', { name: 'Aplicar desconto à vista (10%)' });
    await expect(discount).toBeChecked();
    await page.getByLabel('Forma de pagamento').selectOption('INSTALLMENTS');
    await expect(discount).toHaveCount(0);
    await page.getByLabel('Forma de pagamento').selectOption('LUMP_SUM');

    await page.getByRole('button', { name: 'Confirmar Aceitação' }).click();
    await expect(page.getByText('Venda Registrada')).toBeVisible();
    await expect(page.getByText('Desconto à vista:')).toBeVisible();

    const detail = (await (await apiFetch(`/quotes/${quote.id}`)).json()) as {
      sale: { total: number; downPayment: number; cashDiscountAmount: number };
    };
    expect(detail.sale).toEqual(expect.objectContaining({
      total: discounted,
      downPayment: discounted,
      cashDiscountAmount: total - discounted,
    }));
  });

  test('rejeita token inválido e aplica rate limits separados por IP', async ({
    createdClient,
    createdProduct,
  }) => {
    const invalidTokenRes = await publicFetch('/public/quotes/token-invalido-e2e', {
      headers: { 'X-Forwarded-For': '198.51.100.51' },
    });
    expect(invalidTokenRes.status).toBe(404);
    expect((await invalidTokenRes.json()).code).toBe('NOT_FOUND');

    const readQuoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Rate limit leitura', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const readQuote = (await readQuoteRes.json()) as { id: string };
    const readShareRes = await apiFetch(`/quotes/${readQuote.id}/share`, { method: 'POST' });
    const readShare = (await readShareRes.json()) as { publicToken: string };

    let lastReadRes: Response | undefined;
    for (let attempt = 0; attempt < 61; attempt += 1) {
      lastReadRes = await publicFetch(`/public/quotes/${readShare.publicToken}`, {
        headers: { 'X-Forwarded-For': '198.51.100.61' },
      });
    }
    expect(lastReadRes?.status).toBe(429);
    expect((await lastReadRes!.json()).code).toBe('RATE_LIMITED');

    const decisionQuoteRes = await apiFetch('/quotes', {
      method: 'POST',
      body: JSON.stringify({
        clientId: createdClient.id,
        sections: [{ name: 'Rate limit decisão', laborCost: 0, items: [{ productId: createdProduct.id, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      }),
    });
    const decisionQuote = (await decisionQuoteRes.json()) as { id: string };
    const decisionShareRes = await apiFetch(`/quotes/${decisionQuote.id}/share`, { method: 'POST' });
    const decisionShare = (await decisionShareRes.json()) as { publicToken: string };

    const decisionResponses: Response[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      decisionResponses.push(await publicFetch(`/public/quotes/${decisionShare.publicToken}/accept`, {
        method: 'POST',
        headers: { 'X-Forwarded-For': '198.51.100.62' },
      }));
    }
    expect(decisionResponses.slice(0, 10).every((response) => response.status === 200)).toBe(true);
    expect(decisionResponses[10].status).toBe(429);
    expect((await decisionResponses[10].json()).code).toBe('RATE_LIMITED');
  });
});
