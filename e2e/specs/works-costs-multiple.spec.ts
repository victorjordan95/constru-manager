import { test, expect } from '../fixtures/index'

type CostInput = {
  description: string
  amount: string
  category: string
  supplier: string
  quantity?: string
  unit?: string
  unitAmount?: string
}

test('acompanha varios gastos, pagamentos e filtros sem perder a leitura no mobile', async ({ adminPage: page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/works')
  await page.getByRole('button', { name: '+ Nova obra', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nome da obra', exact: true }).fill('Reforma multi gastos E2E')
  await page.getByLabel('Tipo de imóvel', { exact: true }).selectOption('RESIDENTIAL')
  await page.getByRole('button', { name: 'Criar obra', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Reforma multi gastos E2E' })).toBeVisible()

  await page.getByRole('link', { name: 'Custos e margem', exact: true }).click()
  const costs = page.getByRole('region', { name: 'Custos e margem', exact: true })

  async function addCost(input: CostInput) {
    await costs.getByRole('button', { name: /Registrar custo/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Registrar custo' })
    await dialog.getByLabel('Descrição', { exact: true }).fill(input.description)
    await dialog.getByLabel(/Valor total/).fill(input.amount)
    await page.locator('dialog[open] select[name="category"]').selectOption({ label: input.category })
    await dialog.getByLabel('Fornecedor ou profissional', { exact: true }).fill(input.supplier)
    if (input.quantity) await dialog.getByLabel('Quantidade', { exact: true }).fill(input.quantity)
    if (input.unit) await dialog.getByLabel('Unidade', { exact: true }).fill(input.unit)
    if (input.unitAmount) await dialog.getByLabel('Valor unitário (R$)', { exact: true }).fill(input.unitAmount)
    await dialog.getByRole('button', { name: 'Salvar registro', exact: true }).click()
    await expect(dialog).not.toBeVisible()
  }

  await addCost({ description: 'Cimento e areia', amount: '850,00', category: 'Material', supplier: 'Casa do Construtor', quantity: '10', unit: 'sacos', unitAmount: '85,00' })
  await addCost({ description: 'Equipe de alvenaria', amount: '1.200,00', category: 'Mão de obra', supplier: 'Equipe Silva' })
  await addCost({ description: 'Instalação hidráulica', amount: '650,00', category: 'Serviço', supplier: 'HidroMais' })

  const rows = costs.locator('.commercial-cost-list > li')
  await expect(rows).toHaveCount(3)
  await expect(costs.locator('.works-costs-metric', { hasText: 'Custo previsto' })).toContainText('R$ 2.700,00')
  await expect(costs.locator('.works-costs-metric', { hasText: 'Pago' })).toContainText('R$ 0,00')
  await expect(costs.locator('.works-costs-metric', { hasText: 'A pagar' })).toContainText('R$ 2.700,00')

  const material = rows.filter({ hasText: 'Cimento e areia' })
  await material.getByRole('button', { name: 'Registrar pagamento', exact: true }).click()
  await material.getByLabel('Valor', { exact: true }).fill('400,00')
  await material.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(material).toContainText('R$ 400,00')
  await expect(material).toContainText('R$ 450,00')

  const service = rows.filter({ hasText: 'Instalação hidráulica' })
  await service.getByRole('button', { name: 'Registrar pagamento', exact: true }).click()
  await service.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(service).toContainText('Pago')

  await expect(costs.locator('.works-costs-metric', { hasText: 'Pago' })).toContainText('R$ 1.050,00')
  await expect(costs.locator('.works-costs-metric', { hasText: 'A pagar' })).toContainText('R$ 1.650,00')
  await expect(costs.getByRole('heading', { name: 'Evolução do gasto', exact: true })).toBeVisible()
  await expect(costs.getByRole('heading', { name: 'Onde o dinheiro vai', exact: true })).toBeVisible()
  await expect(costs.getByRole('heading', { name: 'Maiores gastos', exact: true })).toBeVisible()

  const costFilters = costs.locator('.works-costs-filters')
  await costFilters.locator('select').nth(1).selectOption({ label: 'Material' })
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Cimento e areia')
  await costs.getByRole('button', { name: 'Limpar filtros', exact: true }).click()
  await costFilters.locator('select').nth(2).selectOption('PAID')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Instalação hidráulica')
  await costs.getByRole('button', { name: 'Limpar filtros', exact: true }).click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Custos e margem', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const mobileRows = page.locator('.commercial-cost-list > li')
  await expect(mobileRows).toHaveCount(3)
  const rowHeights = await mobileRows.evaluateAll(elements => elements.map(element => Math.round(element.getBoundingClientRect().height)))
  expect(Math.max(...rowHeights)).toBeLessThan(360)
})
