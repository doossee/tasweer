import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../packages/desktop/package.json', import.meta.url))('playwright-core')
let b; for (let i = 0; i < 40 && !b; i++) { await new Promise((r) => setTimeout(r, 1000)); b = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null) }
let p; for (let i = 0; i < 60 && !p; i++) { await new Promise((r) => setTimeout(r, 1000)); p = b.contexts().flatMap((c) => c.pages()).find((x) => /^http.*__tasweer\/$/.test(x.url())) }
p.setDefaultTimeout(8000)
p.on('response', async (r) => /speech-text/.test(r.url()) && console.log('ANSWER', r.status(), (await r.text()).slice(0, 400), (r.request().postData() ?? '').length))
p.on('requestfailed', (r) => console.log('FAILED', r.url(), r.failure()?.errorText))
p.on('console', (m) => console.log('LOG', m.text().slice(0, 300)))
const mic = p.getByRole('button', { name: 'Сказать голосом' })
try {
  await p.getByRole('button', { name: 'Чат с Claude' }).click()
  await mic.click(); await p.waitForTimeout(1500)
  const get = p.getByRole('button', { name: 'Скачать', exact: true })
  if (await get.count()) { await get.click(); const t = Date.now(); await get.waitFor({ state: 'detached' }); await p.getByText('Диктовка для Claude').waitFor({ state: 'detached', timeout: 150000 }); console.log('model in', Date.now() - t, 'ms'); await mic.click() }
  await p.waitForTimeout(process.argv[2] === 'text' ? 7500 : 5000)
  const going = await p.getByRole('timer').count(); console.log('RECORDING', going === 1)
  if (process.argv[2] === 'text') { const t = Date.now(); await p.getByRole('button', { name: 'Закончить запись' }).click(); for (let i = 0; i < 12; i++) { await p.waitForTimeout(i < 4 ? 700 : 5000); console.log('SEES', await p.locator('[data-chat] button').evaluateAll((b) => b.map((x) => x.ariaLabel)).then(String), await p.locator('[role=status],[role=alert]').allInnerTexts()) }
 await p.waitForFunction(() => document.querySelector('[aria-label="Задача для Claude"]').value, null, { timeout: 60000 }); console.log('TEXT', await p.getByLabel('Задача для Claude').inputValue(), Date.now() - t, 'ms') }
} catch (e) { console.log('ERR', e.message, (await p.locator('body').innerText()).slice(-400)) }
process.exit()
