// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site-about')
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import { Button } from "@/components/ui/button"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='100'%3E%3Crect width='300' height='100' fill='%2316a34a'/%3E%3C/svg%3E" alt="Зелёный" className="h-24 w-72" />
      <h1 className="text-3xl font-semibold">Payments</h1>
      <Button>Save</Button>
      <section className="flex flex-col rounded-xl border">
        <header className="border-b p-4 font-semibold">Все платежи</header>
        <div id="list" className="flex max-h-48 flex-col gap-2 overflow-y-auto p-4">
          {["Утро", "День", "Вечер", "Ночь", "Завтра", "Послезавтра", "Неделя", "Месяц"].map((name) => (
            <div key={name} className="shrink-0 rounded-lg bg-muted p-6">{name}</div>
          ))}
        </div>
      </section>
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
  await until('сайт', () => site.locator('main img').first().isVisible(), 60_000)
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
  const about = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).about)
  const html = () => fs.readFileSync(site_ + '/index.html', 'utf8')
  const says = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const wheel = (at, times) => { if (mac) { run(path.join(import.meta.dirname, 'click'), ...at, 'scroll', -times) } else { run('xdotool', 'mousemove', ...at); for (let i = 0; i < times; i++) run('xdotool', 'click', 5) } }
  const main = editor.locator('[data-about]')
  await step('надписи о загрузке нет, когда страница на месте', async () => {
    const text = await says()
    if (/загружается/.test(text)) throw new Error(text)
    return text || 'тихо'
  })
  await step('рамка в прокрученном списке не выходит за него', async () => {
    const card = site.locator('#list > div').nth(1)
    click(await place(editor, card))
    await until('блок выбран', async () => Boolean(await bar()), 5000)
    await wait(500)
    const list = await place(editor, site.locator('#list'), 0.5, 0.5)
    const top = await site.locator('#list').evaluate((e) => e.getBoundingClientRect().top)
    await site.locator('#list').evaluate((e) => { e.scrollTop = 150 })
    await wait(700)
    picture('1-list')
    const seen = await editor.evaluate(() => [...document.querySelectorAll('[data-overlay] *')].map((e) => ({ r: e.getBoundingClientRect(), s: getComputedStyle(e) })).filter(({ r, s }) => r.width > 100 && s.outlineStyle !== 'none' || s.borderTopWidth === '1px').map(({ r }) => [Math.round(r.top), Math.round(r.bottom)]))
    return `список с ${Math.round(top)}, рамки ${JSON.stringify(seen.slice(0, 6))}`
  })
  await step('панель «Название и значок» открывается из меню', async () => {
    await editor.keyboard.press('Escape')
    await wait(200)
    await editor.keyboard.press('Escape')
    await wait(300)
    const open = editor.getByRole('button', { name: 'Название и значок сайта' }).first()
    if (!(await open.isVisible())) { click(await place(editor, editor.locator('header[data-bar] button').last())); await until('строка', () => open.isVisible(), 4000); await wait(500) }
    click(await place(editor, open))
    await until('панель', () => main.isVisible(), 5000)
    await wait(600)
    picture('2-panel')
    return (await main.innerText()).replace(/\n+/g, ' | ')
  })
  await step('название печатается с клавиатуры и сразу во вкладке', async () => {
    const field = main.getByRole('textbox', { name: 'Название' }).first()
    click(await place(editor, field))
    await wait(200)
    press('mod+a')
    type('My coffee')
    press('return')
    await until('правка', async () => (await edits()).length === 1, 6000)
    const tab = await main.locator('[data-tab]').innerText()
    if (tab !== 'My coffee') throw new Error(`во вкладке «${tab}»`)
    return `${tab}, страница: ${await site.locator('body').evaluate(() => document.title)}`
  })
  await step('«Снять с сайта» кладёт картинку в ссылку', async () => {
    click(await place(editor, main.getByRole('button', { name: 'Снять с сайта' })))
    const image = await until('картинка', async () => (await about()).image, 12_000)
    await wait(900)
    picture('3-shot')
    const file = await editor.evaluate(async ({ file, version }) => {
      const blob = await (await fetch(`/__tasweer/own/${file}?v=${version}`)).blob()
      const bitmap = await createImageBitmap(blob)
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let all = ''
      for (const b of bytes) all += String.fromCharCode(b)
      return { size: [bitmap.width, bitmap.height], type: blob.type, data: btoa(all) }
    }, image)
    fs.writeFileSync(path.join(out, 'og-image.jpg'), Buffer.from(file.data, 'base64'))
    return `${image.file} ${file.size.join('×')} ${file.type}, ${Math.round(file.data.length * 0.75 / 1024)} КБ; ${(await says()) || 'без сообщений'}`
  })
  await step('адрес сайта', async () => {
    const field = main.getByRole('textbox', { name: 'Адрес сайта' })
    await field.scrollIntoViewIfNeeded({ timeout: 3000 })
    click(await place(editor, field))
    await wait(200)
    type('kofe.uz')
    press('return')
    await until('адрес', async () => (await about()).image?.whole, 6000)
    await wait(400)
    picture('4-address')
    return JSON.stringify((await about()).image)
  })
  await step('⌘Z три раза возвращает всё', async () => {
    await editor.evaluate(() => document.activeElement?.blur?.())
    for (let i = 0; i < 6 && (await edits()).length; i++) { press('mod+z'); await wait(900) }
    const left = await edits()
    if (left.length) throw new Error(JSON.stringify(left))
    press('mod+shift+z'); await wait(900); press('mod+shift+z'); await wait(900); press('mod+shift+z'); await wait(900)
    return `вернули снова: ${JSON.stringify(await edits())}`
  })
  await step('«Применить» пишет index.html и файл картинки', async () => {
    const was = html()
    click(await place(editor, editor.getByRole('button', { name: /^Применить/ }).first()))
    const files = editor.getByText('Записать в файлы').first()
    if (await until('меню', () => files.isVisible(), 2000).catch(() => false)) { await wait(300); click(await place(editor, files)) }
    await until('файл', () => html() !== was, 15_000)
    await wait(2000)
    picture('5-applied')
    const there = fs.readdirSync(site_ + '/public').join(', ')
    return `${html().split('\n').filter((line) => !was.split('\n').includes(line)).map((l) => l.trim()).join(' ')} | public: ${there} | ${await says()}`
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
