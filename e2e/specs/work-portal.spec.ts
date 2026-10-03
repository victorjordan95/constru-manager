import { test, expect } from '../fixtures/index'

test.describe('Pix e portal do cliente', () => {
  test('configura Pix, publica diário, gera portal e revoga', async ({ adminPage: page, acceptedQuote, browser }) => {
    test.setTimeout(120000)
    await page.goto('/settings')
    const pix = page.getByRole('region', { name: 'Recebimento por Pix' })
    await pix.getByLabel('Tipo de chave').selectOption({ label: 'E-mail' })
    await pix.getByLabel('Chave Pix').fill('financeiro@e2e.test')
    await pix.getByLabel('Nome do recebedor').fill('Empresa E2E')
    await pix.getByLabel('Cidade').fill('São Paulo')
    await expect(pix.getByText('O cliente vai ver: Empresa E2E · Sao Paulo')).toBeVisible()
    await pix.getByRole('button', { name: 'Salvar Pix' }).click()
    await expect(pix.getByText('Pix configurado')).toBeVisible()

    await page.goto('/finance')
    const row = page.locator('tr').filter({ hasText: acceptedQuote.clientName }).first()
    await row.getByRole('button', { name: 'Pix', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: /Pix/ })
    await expect(dialog.getByRole('img', { name: 'QR Code Pix' })).toBeVisible()
    await expect(dialog.getByLabel('Pix copia e cola')).toHaveValue(/^000201.*br\.gov\.bcb\.pix.*6304[0-9A-F]{4}$/)
    await dialog.getByRole('button', { name: 'Fechar' }).click()

    await page.goto('/works')
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click()
    const diary = page.getByRole('region', { name: 'Diário da obra' })
    await diary.getByRole('button', { name: /Diário da obra/ }).click() // collapsed by default
    await diary.getByLabel('Texto do diário').fill('Contrapiso concluído E2E')
    await diary.getByRole('button', { name: 'Registrar no diário' }).click()
    await diary.getByRole('button', { name: 'Mostrar registro ao cliente' }).first().click()
    await expect(diary.getByRole('button', { name: 'Ocultar registro do cliente' }).first()).toBeVisible()

    const portal = page.getByRole('region', { name: 'Portal do cliente' }) // open by default
    await portal.getByRole('button', { name: 'Gerar link' }).click()
    const link = await portal.getByLabel('Link do portal do cliente').inputValue()

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const customer = await ctx.newPage()
    await customer.goto(link)
    await expect(customer.getByText('Contrapiso concluído E2E')).toBeVisible()
    await expect(customer.getByRole('progressbar', { name: 'Andamento da obra' })).toBeVisible()
    await customer.getByRole('button', { name: 'Pagar com Pix' }).first().click()
    await expect(customer.getByLabel('Pix copia e cola')).toHaveValue(/^000201/)
    await customer.getByRole('button', { name: 'Fechar' }).click()
    expect(await customer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await portal.getByRole('button', { name: 'Revogar link' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Revogar link' }).click()
    await expect(portal.getByRole('button', { name: 'Gerar link' })).toBeVisible()
    await customer.reload()
    await expect(customer.getByRole('heading', { name: 'Link indisponível' })).toBeVisible()
    await ctx.close()
  })
})
