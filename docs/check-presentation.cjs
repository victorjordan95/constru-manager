const { chromium } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(path.join(__dirname, 'mercado-cantrus.html')).href);
  await page.screenshot({ path: path.join(__dirname, 'mercado-cantrus-desktop.png'), fullPage: true });
  const count = await page.locator('.slide').count();
  for (let index = 0; index < count; index++) {
    await page.selectOption('#jump', String(index));
    if (await page.locator('.slide:visible').count() !== 1) throw new Error('Slide visibility');
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Desktop overflow ${index}`);
  }
  await page.selectOption('#jump', '5');
  await page.locator('#extra').fill('10000');
  await page.locator('#extra').dispatchEvent('input');
  if (!(await page.locator('#margin').innerText()).includes('15.000')) throw new Error('Margin calculation');
  await page.selectOption('#jump', '8');
  await page.selectOption('#priority', 'P0');
  if (await page.locator('.feature:visible').count() !== 3) throw new Error('Priority filter');
  await page.locator('h2:visible').click();
  await page.keyboard.press('ArrowRight');
  if (await page.locator('#jump').inputValue() !== '9') throw new Error('Keyboard navigation');
  await page.setViewportSize({ width: 390, height: 844 });
  for (let index = 0; index < count; index++) {
    await page.selectOption('#jump', String(index));
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Mobile overflow ${index}`);
  }
  await page.selectOption('#jump', '0');
  await page.screenshot({ path: path.join(__dirname, 'mercado-cantrus-mobile.png'), fullPage: true });
  await page.emulateMedia({ media: 'print' });
  if (await page.locator('.slide:visible').count() !== count) throw new Error('Print missing slides');
  if (errors.length) throw new Error(errors.join('\n'));
  await browser.close();
  console.log(`${count} slides checked on desktop/mobile; navigation, filter, simulator and print passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
