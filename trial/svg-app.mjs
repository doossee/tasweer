// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site')
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
fs.mkdirSync(site_ + '/src/assets', { recursive: true })
fs.writeFileSync(site_ + '/src/assets/other.svg', "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='60' viewBox='0 0 200 60'><rect width='200' height='60' rx='10' fill='#9333ea'/><circle cx='30' cy='30' r='14' fill='white'/></svg>")
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import { Button } from "@/components/ui/button"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <svg className="h-15 w-50" viewBox="0 0 200 60" fill="none">
        <rect width="200" height="60" rx="8" fill="#16a34a" />
        <circle cx="30" cy="30" r="16" fill="white" />
        <text x="60" y="36" fontSize="18" fill="white">Coffee</text>
      </svg>
      <h1 className="text-3xl font-semibold">Payments</h1>
      <Button>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
        Next
      </Button>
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
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return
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
  await until('сайт', () => site.locator('main h1').first().isVisible(), 40_000)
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
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, name: e.name, value: e.value })))
  const toast = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const copy = (text) => app.evaluate(({ clipboard }, text) => clipboard.writeText(text), text)
  const CUP = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="lucide lucide-coffee"><path d="M10 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/></svg>'
  const LOGO = '<svg width="200" height="60" viewBox="0 0 200 60" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="60" rx="12" fill="#FF6600"/><circle cx="30" cy="30" r="16" fill="white"/></svg>'
  const undo = async (check) => { await wait(500); press('mod+z'); await until('вернулось', check, 8000) }
  const logo = site.locator('main > svg').first()
  const codeAt = (locator) => locator.evaluate((e) => e.outerHTML.replace(/ data-[\w-]+="[^"]*"/g, '').replace(/\s+/g, ' ').slice(0, 220))
  await step('щелчок по кружку выбирает рисунок целиком', async () => {
    click(await place(editor, logo, 0.15))
    await until('строка', async () => /Заменить/.test(await bar()), 5000)
    await wait(400)
    picture('1-logo')
    return bar()
  })
  await step('«Заменить» на картинку проекта', async () => {
    click(await place(editor, editor.locator('[data-quick]').getByRole('button', { name: 'Заменить' }).first()))
    const other = editor.locator('[role=option]').first()
    await until('панель', () => other.isVisible(), 5000)
    await wait(500)
    picture('2-pictures')
    click(await place(editor, other))
    await until('другой рисунок', async () => /9333ea|other/.test(await site.locator('main').evaluate((e) => e.innerHTML)), 8000)
    await wait(600)
    picture('3-replaced')
    const now = await site.locator('main > :first-child').evaluate((e) => e.outerHTML.replace(/ data-[\w-]+="[^"]*"/g, '').slice(0, 200))
    await undo(async () => /Coffee/.test(await site.locator('main').innerHTML()))
    return now
  })
  await step('⌘V поверх рисунка', async () => {
    await copy(LOGO)
    await wait(300)
    click(await place(editor, logo, 0.15))
    await until('строка', async () => /Заменить/.test(await bar()), 5000)
    press('mod+v')
    await until('логотип', async () => /ff6600/i.test(await site.locator('main').innerHTML()) || (await site.locator('main > img').count()) > 0, 8000)
    await wait(500)
    picture('4-pasted')
    const now = await site.locator('main > :first-child').evaluate((e) => e.outerHTML.replace(/ data-[\w-]+="[^"]*"/g, '').slice(0, 200))
    await undo(async () => /Coffee/.test(await site.locator('main').innerHTML()))
    return now
  })
  await step('слова внутри рисунка правятся двойным щелчком', async () => {
    const words = site.locator('main > svg text')
    click(await place(editor, words), 'double')
    await wait(700)
    press('mod+a')
    type('Tea')
    await wait(200)
    press('return')
    await until('новые слова', async () => (await words.textContent()).trim() === 'Tea', 6000)
    await wait(300)
    picture('5-words')
    await undo(async () => (await words.textContent()).trim() === 'Coffee')
  })
  await step('⌘V поверх иконки в кнопке', async () => {
    await copy(CUP)
    await wait(300)
    const icon = site.locator('main button svg').first()
    click(await place(editor, icon), 'command')
    await until('иконка', async () => /Сменить|Заменить/.test(await bar()), 5000)
    const said = await bar()
    press('mod+v')
    await until('чашка', async () => /M10 2v2/.test(await site.locator('main button').first().innerHTML()), 8000)
    await wait(400)
    picture('6-icon')
    const now = await codeAt(icon)
    await undo(async () => !/M10 2v2/.test(await site.locator('main button').first().innerHTML()))
    return `${said}: ${now}`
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
