import { test, expect } from '../fixtures/index';

// Yesterday in Brasília, the server's business timezone (CI runners are UTC).
function yesterdayIso(): string {
  return new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

test.describe('Obras', () => {
  test('ocupa a largura útil em telas operacionais amplas', async ({ adminPage: page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });

    const routes = [
      ['/home', 'Painel'],
      ['/works', 'Obras'],
      ['/finance', 'Financeiro'],
      ['/dre', 'DRE'],
    ] as const;

    for (const [route, heading] of routes) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const width = await page.locator('main').evaluate((main) => {
        const element = main.firstElementChild;
        if (!element) throw new Error('Página sem conteúdo no shell principal');
        const styles = getComputedStyle(main);
        const horizontalPadding = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
        return {
          pageWidth: element.getBoundingClientRect().width,
          availableWidth: main.clientWidth - horizontalPadding,
        };
      });

      expect(width.pageWidth).toBeGreaterThanOrEqual(width.availableWidth - 1);
    }
  });

  test('acompanha etapas, progresso, prazo e observação no desktop', async ({ adminPage: page, acceptedQuote }) => {
    await page.goto('/works');
    await expect(page.getByRole('heading', { level: 1, name: 'Obras' })).toBeVisible();
    const row = page.locator('.works-list__row', { hasText: acceptedQuote.clientName });
    await expect(row).toContainText('0%');
    await row.getByRole('button', { name: 'Abrir' }).click();

    await expect(page).toHaveURL(/\/works\/[^/]+$/);
    await expect(page.getByText(acceptedQuote.clientName)).toBeVisible();
    await expect(page.getByText(/R\$\s*120,00/).first()).toBeVisible();

    await page.getByRole('button', { name: /Adicionar etapa/ }).click();
    await page.getByLabel('Nome da etapa').fill('Vistoria inicial');
    await page.getByLabel('Prazo da etapa').fill(yesterdayIso());
    await page.getByRole('button', { name: 'Adicionar etapa' }).click();
    await expect(page.getByText('Vistoria inicial')).toBeVisible();
    await expect(page.locator('.works-stage__meta--overdue')).toContainText('Atrasada');

    await page.getByRole('button', { name: 'Concluir etapa' }).click();
    await expect(page.getByText('100% concluído')).toBeVisible();
    await expect(page.locator('.works-stage', { hasText: 'Vistoria inicial' })).toContainText('Concluída');
    await expect(page.locator('.works-detail__progress-track span')).toHaveAttribute('style', /transform:\s*scaleX\(1\)/);

    await page.getByRole('region', { name: 'Detalhes da execução' }).getByRole('button', { name: 'Editar', exact: true }).click();
    await page.getByLabel('Endereço da obra').fill('Rua do Canteiro, 100');
    await page.getByRole('button', { name: 'Salvar detalhes' }).click();
    await expect(page.getByText('Rua do Canteiro, 100')).toBeVisible();

    await page.getByRole('region', { name: 'Detalhes da execução' }).getByRole('button', { name: 'Editar', exact: true }).click();
    await page.getByLabel('Endereço da obra').fill('');
    await page.getByRole('button', { name: 'Salvar detalhes' }).click();
    await expect(page.locator('.works-summary-grid__item', { hasText: 'Endereço' })).toContainText('Não definido');

    await page.getByRole('button', { name: /Observações/ }).click();
    await page.getByLabel('Nova observação').fill('Cliente confirmou a vistoria.');
    await page.getByRole('button', { name: 'Registrar observação' }).click();
    await expect(page.getByText('Cliente confirmou a vistoria.')).toBeVisible();
  });

  test('baixa relatório operacional da obra', async ({ adminPage: page, acceptedQuote }) => {
    await page.goto('/works');
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /.+/ })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar relatório' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^relatorio-obra-[a-z0-9-]+\.pdf$/);
  });

  test('cria modelo e aplica etapas à obra', async ({ adminPage: page, acceptedQuote }) => {
    const templateName = `Reforma rápida E2E ${Date.now()}`
    await page.goto('/works/templates');
    await page.getByLabel('Nome do modelo').fill(templateName);
    await page.getByLabel('Nome da etapa 1').fill('Proteção do ambiente');
    await page.getByLabel('Dias da etapa 1').fill('2');
    await page.getByRole('button', { name: 'Criar modelo' }).click();
    await expect(page.getByText(templateName, { exact: true })).toBeVisible();

    await page.goto('/works');
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await page.getByRole('button', { name: /Aplicar modelo.*Preencha/ }).click();
    await page.getByLabel('Modelo de cronograma').selectOption({ label: `${templateName} · 1 etapas` });
    await page.getByRole('button', { name: 'Aplicar modelo', exact: true }).click();
    await expect(page.getByText('Proteção do ambiente')).toBeVisible();
  });

  test('mantém leitura utilizável e sem overflow em 390px', async ({ adminPage: page, acceptedQuote }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/works');
    await expect(page.locator('.works-list__row', { hasText: acceptedQuote.clientName })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByRole('heading', { name: 'Cronograma' })).toBeVisible();
  });

  test('permite consulta ao FINANCE e esconde mutações', async ({ financePage: page, acceptedQuote }) => {
    await page.goto('/works');
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { name: 'Cronograma' })).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Adicionar etapa' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Nova observação')).toHaveCount(0);
  });

  test('registra uma visita no diário da obra', async ({ adminPage: page, acceptedQuote }) => {
    await page.goto('/works');
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await page.getByRole('button', { name: /Diário da obra/ }).click();
    await page.getByLabel('Data do diário').fill(yesterdayIso());
    await page.getByLabel('Texto do diário').fill('Equipe concluiu a vistoria e liberou a próxima etapa.');
    await page.getByRole('button', { name: 'Registrar no diário' }).click();

    const entry = page.locator('.works-diary-entry', { hasText: 'Equipe concluiu a vistoria' });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText('Equipe concluiu a vistoria e liberou a próxima etapa.');
  });

  test('envia um arquivo pela área de evidências', async ({ adminPage: page, acceptedQuote }) => {
    let uploaded = false;
    const uploadedFile = {
      id: 'e2e-file-preview',
      originalName: 'projeto.pdf',
      category: 'PROJECT',
      description: 'Projeto aprovado',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      uploadedByUser: { id: 'e2e-user', email: 'admin@constru.dev' },
      createdAt: new Date().toISOString(),
      downloadUrl: 'https://assets.example.test/project.pdf',
    };

    await page.route('**/works/**', async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() === 'POST' && /\/works\/[^/]+\/files$/.test(url.pathname)) {
        uploaded = true;
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(uploadedFile) });
        return;
      }
      if (uploaded && route.request().method() === 'GET' && /\/works\/[^/]+$/.test(url.pathname)) {
        const response = await route.fetch();
        const data = await response.json() as { files?: unknown[] };
        data.files = [uploadedFile, ...(data.files ?? [])];
        await route.fulfill({ response, body: JSON.stringify(data) });
        return;
      }
      await route.continue();
    });

    await page.goto('/works');
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click();
    await page.getByRole('button', { name: /Arquivos e fotos/ }).click();
    await page.getByLabel('Categoria do arquivo').selectOption('PROJECT');
    await page.getByLabel('Arquivo da obra').setInputFiles({ name: 'projeto.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-test') });
    await page.getByLabel('Descrição do arquivo').fill('Projeto aprovado');
    await page.getByRole('button', { name: 'Enviar arquivo' }).click();

    await expect(page.getByText('projeto.pdf')).toBeVisible();
    await expect(page.getByText('Projeto aprovado')).toBeVisible();
  });
});
