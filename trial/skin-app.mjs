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
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import { Button } from "@/components/ui/button"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='100'%3E%3Crect width='300' height='100' fill='%2316a34a'/%3E%3C/svg%3E" alt="Зелёный" className="h-24 w-72" />
      <h1 className="text-3xl font-semibold">Payments</h1>
      <div className="rounded-xl border bg-card p-6 text-card-foreground">All payments of today</div>
      <Button>Save</Button>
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
  const paintOf = (locator, what) => locator.evaluate((e, what) => getComputedStyle(e)[what], what)
  const save = site.getByRole('button', { name: 'Save' })
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, name: e.name, value: e.value })))
  const css = () => fs.readFileSync(site_ + '/src/index.css', 'utf8')
  const row = (name) => editor.locator(`[data-token="${name}"] button`).first()
  await step('от цвета кнопки к цвету всего сайта', async () => {
    click(await place(editor, save, 0.1, 0.2))
    await until('кнопка выбрана', async () => /Button/.test(await bar()), 5000)
    await wait(600)
    picture('1-button')
    return bar()
  })
  await step('панель открывается из меню', async () => {
    await editor.keyboard.press('Escape')
    await wait(300)
    const open = editor.getByRole('button', { name: 'Цвета всего сайта' }).first()
    if (!(await open.isVisible())) { await editor.keyboard.press('Escape'); await wait(500) }
    if (!(await open.isVisible())) { click(await place(editor, editor.locator('header[data-bar] button').last())); await until('строка', () => open.isVisible(), 4000); await wait(500) }
    click(await place(editor, open))
    await until('панель', () => editor.locator('[data-skin]').isVisible(), 5000)
    await wait(700)
    picture('2-panel')
    return (await editor.locator('[data-token]').evaluateAll((all) => all.map((e) => e.dataset.token))).join(', ')
  })
  await step('цвет меняется, пока тянут мышью', async () => {
    const was = await paintOf(save, 'backgroundColor')
    click(await place(editor, row('primary')))
    const area = editor.getByRole('slider', { name: 'Насыщенность и яркость' })
    await until('палитра', () => area.isVisible(), 5000)
    await wait(500)
    const from = await place(editor, area, 0.2, 0.8), to = await place(editor, area, 0.85, 0.15)
    await save.evaluate((e) => { const seen = (window.seen = new Set()); const look = () => { seen.add(getComputedStyle(e).backgroundColor); requestAnimationFrame(look) }; look() })
    drag(from, to)
    const seen = await save.evaluate(() => [...window.seen])
    await until('правка', async () => (await edits()).length === 1, 6000)
    picture('3-dragged')
    return `${was} → ${await paintOf(save, 'backgroundColor')}, по дороге разных: ${seen.length}; ${JSON.stringify(await edits())}`
  })
  await step('оттенок мышью и стрелками', async () => {
    const hue = editor.getByRole('slider', { name: 'Оттенок' })
    const was = await paintOf(save, 'backgroundColor')
    drag(await place(editor, hue, 0.1), await place(editor, hue, 0.4))
    await until('другой цвет', async () => (await paintOf(save, 'backgroundColor')) !== was, 5000)
    const mouse = await paintOf(save, 'backgroundColor')
    await wait(400)
    await hue.focus()
    for (let i = 0; i < 5; i++) await editor.keyboard.press('ArrowRight')
    await wait(500)
    return `${was} → мышь ${mouse} → стрелки ${await paintOf(save, 'backgroundColor')}; ${JSON.stringify(await edits())}`
  })
  await step('цвет с экрана', async () => {
    const pick = editor.getByRole('button', { name: 'Взять цвет с экрана' })
    if (!(await pick.isVisible())) return 'кнопки нет'
    const was = await paintOf(save, 'backgroundColor')
    click(await place(editor, pick))
    await wait(1200)
    const spot = await place(editor, site.locator('main img').first())
    if (!mac) { x('mousemove', spot[0] - 30, spot[1]); await wait(300); x('mousemove', ...spot); await wait(500) }
    picture('4-pipette')
    click(spot)
    await until('зелёный', async () => (await paintOf(save, 'backgroundColor')) !== was, 5000)
    await wait(400)
    picture('5-picked')
    return `${was} → ${await paintOf(save, 'backgroundColor')}`
  })
  await step('Esc закрывает цвет, ещё раз закрывает панель', async () => {
    press('escape')
    await until('цвет закрыт', async () => !(await editor.locator('[data-picker]').isVisible()), 3000)
    const still = await editor.locator('[data-skin]').isVisible()
    return `панель на месте: ${still}`
  })
  await step('скругление мышью', async () => {
    const was = await paintOf(save, 'borderRadius')
    const slider = editor.getByRole('slider', { name: /Скругление/ }).first()
    await slider.scrollIntoViewIfNeeded({ timeout: 4000 })
    await wait(300)
    drag(await place(editor, slider, 0.3), await place(editor, slider, 0.8))
    await until('углы', async () => (await paintOf(save, 'borderRadius')) !== was, 6000)
    await wait(500)
    picture('6-corners')
    return `${was} → ${await paintOf(save, 'borderRadius')}; правок ${(await edits()).length}`
  })
  await step('⌘Z и ⇧⌘Z', async () => {
    const was = await paintOf(save, 'borderRadius')
    press('mod+z')
    await until('углы назад', async () => (await paintOf(save, 'borderRadius')) !== was, 6000)
    const back = await paintOf(save, 'borderRadius')
    press('mod+shift+z')
    await until('углы снова', async () => (await paintOf(save, 'borderRadius')) === was, 6000)
    return `${was} → ${back} → ${was}`
  })
  await step('Применить записывает в файл', async () => {
    const was = css()
    const shown = [await paintOf(save, 'backgroundColor'), await paintOf(save, 'borderRadius')]
    const apply = editor.getByRole('button', { name: /^Применить/ }).first()
    click(await place(editor, apply))
    const files = editor.getByText('Записать в файлы').first()
    if (await until('меню', () => files.isVisible(), 2000).catch(() => false)) { await wait(300); click(await place(editor, files)) }
    await until('файл', () => css() !== was, 15_000)
    await wait(2500)
    picture('7-applied')
    const now = [await paintOf(save, 'backgroundColor'), await paintOf(save, 'borderRadius')]
    const changed = css().split('\n').filter((line) => !was.split('\n').includes(line)).map((l) => l.trim())
    return `${changed.join(' ')}; вид тот же: ${String(shown) === String(now)} ${now}; ${await editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))}`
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
