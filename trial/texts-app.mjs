// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site-texts')
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
fs.writeFileSync(site_ + '/src/help.md', `---
title: First steps
---
Open the page and press **Enter** to sign in.

## Prices

Press **Enter** once more to pay.
`)
fs.writeFileSync(site_ + '/src/plans.json', JSON.stringify([{ id: 1, name: 'One', price: 990, cta: 'Choose' }, { id: 2, name: 'Two', price: 1490, cta: 'Choose' }], null, 2) + '\n')
// Like a library: its tags are not in the code of the project.
fs.writeFileSync(site_ + '/src/markdown.ts', `import { createElement as h } from 'react'
const inline = (text: string) => text.split(/\\*\\*(.+?)\\*\\*/).map((part, i) => (i % 2 ? h('strong', { key: i }, part) : part))
export const Markdown = ({ text }: { text: string }) => h('div', null, text.replace(/^---[^]*?\\n---\\n/, '').trim().split('\\n\\n').map((part, i) => (part.startsWith('## ') ? h('h2', { key: i }, part.slice(3)) : h('p', { key: i }, ...inline(part)))))
`)
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import help from "../help.md?raw"
import { Markdown } from "../markdown"
import plans from "../plans.json"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-semibold">Payments</h1>
      <button className="w-40 rounded-lg border p-2">Enter</button>
      <section className="text-lg">
        <Markdown text={help} />
      </section>
      <div className="grid grid-cols-2 gap-4">
        {plans.map((plan) => (
          <div key={plan.id} className="rounded-xl border p-4">
            <h3>{plan.name}</h3>
            <p>{plan.price}</p>
            <a>{plan.cta}</a>
          </div>
        ))}
      </div>
    </main>
  )
}
`)
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 80_000)
const { _electron } = createRequire(path.join(desktop, 'package.json'))('playwright-core')
const mac = process.platform === 'darwin'
fs.mkdirSync(out, { recursive: true })
const run = (f, ...a) => execFileSync(f, a.map(String), { encoding: 'utf8', timeout: 20_000 }).trim()
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-keys-'))
const launch = mac
  ? { executablePath: path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app/Contents/MacOS/Tasweer`), args: [] }
  : { args: ['--no-sandbox', path.join(desktop, 'out/app')] }
const env = { ...process.env, TASWEER_HOME: home, TASWEER_USER_DATA: path.join(home, 'app'), TASWEER_OFFLINE: '1' }
const app = await _electron.launch({ ...launch, env, timeout: 60_000 })
const pid = app.process().pid

const CODES = { z: 6, c: 8, v: 9, a: 0, k: 40, return: 36, down: 125, escape: 53 }
const MODS = { mod: 'command down', shift: 'shift down', alt: 'option down' }
const X = { mod: 'ctrl', shift: 'shift', alt: 'alt', return: 'Return', down: 'Down', escape: 'Escape' }
const system = (what) => run('osascript', '-e', `tell application "System Events" to ${what}`)
function press(keys) {
  const mods = keys.split('+'), key = mods.pop()
  if (mac) system(`key code ${CODES[key]}${mods.length ? ` using {${mods.map((m) => MODS[m]).join(', ')}}` : ''}`)
  else run('xdotool', 'key', [...mods, key].map((k) => X[k] ?? k).join('+'))
}
const type = (text) => (mac ? system(`keystroke "${text}"`) : run('xdotool', 'type', '--delay', 40, text))
function click([x, y], how = 'left') {
  if (mac) return run(path.join(import.meta.dirname, 'click'), x, y, how)
  run('xdotool', 'mousemove', x, y)
  if (how === 'alt' || how === 'command') return run('xdotool', 'keydown', how === 'alt' ? 'alt' : 'ctrl', 'sleep', '0.2', 'click', 1, 'sleep', '0.1', 'keyup', how === 'alt' ? 'alt' : 'ctrl')
  run('xdotool', 'click', ...(how === 'double' ? ['--repeat', 2, '--delay', 60, 1] : [how === 'right' || how === 'control' ? 3 : 1]))
}
const picture = (name) => { try { mac ? run('screencapture', '-x', path.join(out, name + '.png')) : run('import', '-window', 'root', path.join(out, name + '.png')) } catch (e) { console.log('no picture', e.message.split('\n')[0]) } }

async function until(what, check, time = 15_000) {
  const end = Date.now() + time
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch(() => null)
    if (found) return found
    await wait(150)
  }
  throw new Error(`не дождались: ${what}`)
}
let bad = 0
async function step(name, act) {
  try {
    const said = await act()
    console.log(`ok    ${name}${said ? `: ${said}` : ''}`)
  } catch (e) {
    bad++
    console.log(`FAIL  ${name}: ${e.message.split('\n')[0]}`)
    picture(`fail-${bad}`)
  }
}
/** Where a thing stands on the screen. */
async function place(page, locator, dx = 0.5, dy = 0.5) {
  const box = await locator.boundingBox({ timeout: 5000 })
  const at = await app.evaluate(({ BrowserWindow }, url) => {
    const window = BrowserWindow.getAllWindows()[0], all = window.getContentBounds()
    const view = window.contentView.children.find((v) => v.webContents?.getURL() === url)?.getBounds() ?? { x: 0, y: 0 }
    return { x: all.x + view.x, y: all.y + view.y }
  }, page.url())
  return [Math.round(at.x + box.x + box.width * dx), Math.round(at.y + box.y + box.height * dy)]
}

try {
  await app.firstWindow()
  const part = (name) => until(name, () => app.windows().find((p) => p.url().includes(`part=${name}`)), 30_000)
  const window = await part('window')
  await part('list')
  await app.evaluate(({ dialog }, folder) => { globalThis.wasOpen = dialog.showOpenDialog; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) }, site_)
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  await until('сайт', () => site.locator('main h1').first().isVisible(), 60_000)
  if (mac) system(`set frontmost of (first process whose unix id is ${pid}) to true`)
  await wait(1000)
  const swift = (...a) => run(path.join(import.meta.dirname, 'click'), ...a)
  const x = (...a) => run('xdotool', ...a)
  const drag = (from, to) => {
    if (mac) return swift(...from, 'drag', ...to)
    const steps = Array.from({ length: 16 }, (_, i) => ['mousemove', ...from.map((v, k) => Math.round(v + ((to[k] - v) * (i + 1)) / 16)), 'sleep', '0.02']).flat()
    x('mousemove', ...from, 'sleep', '0.1', 'mousedown', 1, 'sleep', '0.05', ...steps, 'sleep', '0.3', 'mouseup', 1)
  }
  const bar = () => editor.evaluate(() => document.querySelector('[data-quick]')?.innerText.replace(/\n+/g, ' | ') ?? '')
  const button = (name) => editor.getByRole('button', { name }).first()
  const press_ = async (name) => { await until(name, () => button(name).isVisible(), 5000); click(await place(editor, button(name))) }
  const img = (n) => site.locator('main img').nth(n)
  const src = async (n) => (await img(n).evaluate((e) => e.currentSrc)).split('/').pop()
  await step('правка включена', async () => {
    click(await place(editor, site.locator('main h1')))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
    await wait(700)
  })
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, name: e.name, value: e.value, file: e.file })))
  const about_ = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).about)
  const html = () => fs.readFileSync(site_ + '/index.html', 'utf8')
  const says = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const wheel = (at, times) => { if (mac) { run(path.join(import.meta.dirname, 'click'), ...at, 'scroll', -times) } else { run('xdotool', 'mousemove', ...at); for (let i = 0; i < times; i++) run('xdotool', 'click', 5) } }
  const read = (file) => fs.readFileSync(`${site_}/src/${file}`, 'utf8')
  const typing = () => editor.evaluate(() => { const e = document.querySelector('iframe[data-device]').contentDocument.activeElement; return e?.isContentEditable ? e.textContent : '' })
  const over = async (locator, next, dx = 0.5) => {
    click(await place(editor, locator, dx), 'double')
    await until('пишется', async () => Boolean(await typing()), 6000)
    await wait(300)
    press('mod+a'); await wait(150)
    type(next); await wait(400)
  }
  await step('двойной щелчок по второму «Enter» в справке: пишется он', async () => {
    await over(site.locator('section strong').nth(1), 'Pay now')
    picture('1-typing')
    press('return')
    await until('видно', async () => (await site.locator('section strong').nth(1).textContent()) === 'Pay now', 8000)
    const [first, button_] = [await site.locator('section strong').first().textContent(), await site.locator('main button').first().textContent()]
    if (first !== 'Enter' || button_ !== 'Enter') throw new Error(`изменилось не то: ${first}, ${button_}`)
    await wait(500)
    picture('2-typed')
    return JSON.stringify(await edits())
  })
  await step('слова между жирными тоже, и пробел рядом на месте', async () => {
    await over(site.locator('section p').first(), 'Open the site and then press', 0.08)
    const line_ = await site.locator('section p').first().innerText()
    press('return')
    await until('видно', async () => (await site.locator('section p').first().innerText()).startsWith('Open the site and then press Enter'), 8000)
    return `пока печатали: ${line_}`
  })
  await step('цена и надпись из файла с данными', async () => {
    await over(site.locator('main .grid p').first(), '890')
    press('return')
    await until('цена', async () => (await site.locator('main .grid p').first().textContent()) === '890', 8000)
    await over(site.locator('main .grid a').nth(1), 'Take it')
    press('return')
    await until('надпись', async () => (await site.locator('main .grid a').nth(1).textContent()) === 'Take it', 8000)
    if ((await site.locator('main .grid a').first().textContent()) !== 'Choose') throw new Error('изменилась и первая')
    await wait(400)
    picture('3-data')
    return `${(await edits()).length} правки`
  })
  await step('⌘Z возвращает последнюю, а «Применить» пишет файлы', async () => {
    press('mod+z')
    await until('вернулось', async () => (await site.locator('main .grid a').nth(1).textContent()) === 'Choose', 6000)
    if (!read('help.md').includes('**Enter** once more')) throw new Error('файл изменился раньше времени')
    click(await place(editor, editor.getByRole('button', { name: /^Применить/ }).first()))
    const files = editor.getByText('Записать в файлы').first()
    if (await until('меню', () => files.isVisible(), 2000).catch(() => false)) { await wait(300); click(await place(editor, files)) }
    await until('файл', () => read('help.md').includes('**Pay now** once more'), 12_000)
    await until('данные', () => JSON.parse(read('plans.json'))[0].price === 890, 5000)
    await wait(1200)
    picture('4-applied')
    if ((await site.locator('section strong').nth(1).textContent()) !== 'Pay now') throw new Error('на странице старое')
    return read('help.md').replace(/\n+/g, ' ⏎ ')
  })
} catch (e) {
  bad++
  console.log('FAIL', e.message.split('\n')[0])
  picture('stop')
} finally {
  clearTimeout(LIMIT)
  await Promise.race([app.close(), wait(5000)]).catch(() => {})
  fs.rmSync(home, { recursive: true, force: true })
  fs.rmSync(site_, { recursive: true, force: true })
  console.log(bad ? `не прошло: ${bad}` : 'всё прошло')
  process.exit(bad ? 1 : 0)
}
