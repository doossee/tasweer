// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site-check')
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
const png = (width, height, paint) => {
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const chunk = (name, data) => { const head = Buffer.alloc(8); head.writeUInt32BE(data.length); head.write(name, 4); const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(name), data]))); return Buffer.concat([head, data, tail]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set(paint(x, y), y * (width * 3 + 1) + 1 + x * 3)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
const noise = () => Math.floor(Math.random() * 256)
fs.mkdirSync(site_ + '/public', { recursive: true })
fs.writeFileSync(site_ + '/public/photo.png', png(1400, 900, (x, y) => [noise(), (x / 6) & 255, noise() >> 1]))
fs.writeFileSync(site_ + '/public/wide.png', png(400, 200, (x) => [x & 255, 90, 160]))
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-semibold">Payments</h1>
      <img src="/photo.png" alt="A photo" className="w-96" />
      <img src="/wide.png" alt="Pulled" className="size-40" />
      <img src="/none.png" alt="Lost" className="h-10 w-40" />
      <img src="/wide.png" className="w-60" />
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
  const list = () => editor.evaluate(() => [...document.querySelectorAll('[data-flaw]')].map((e) => `${e.dataset.flaw}: ${e.innerText.replace(/\n+/g, ' / ')}`).join(' | '))
  await step('«Проверка» открывается из меню и видит картинки', async () => {
    await editor.keyboard.press('Escape'); await wait(200); await editor.keyboard.press('Escape'); await wait(300)
    const more = editor.getByRole('button', { name: 'Ещё', exact: true }).last()
    if (!(await more.isVisible())) { click(await place(editor, editor.locator('header[data-bar] button').last())); await until('панель', () => more.isVisible(), 4000) }
    // It slides in, and the button with it.
    let was = ''
    await until('панель на месте', async () => { const at = JSON.stringify(await more.boundingBox()); await wait(200); return at === was || void (was = at) }, 6000)
    click(await place(editor, more))
    const line_ = editor.getByRole('button', { name: 'Проверка' }).last()
    await until('меню', () => line_.isVisible(), 6000); await wait(500)
    click(await place(editor, line_))
    await until('список', async () => /heavy/.test(await list()) && /bent/.test(await list()) && /closed/.test(await list()), 9000)
    await wait(2500)
    picture('1-check')
    return list()
  })
  await step('строка показывает картинку на странице', async () => {
    click(await place(editor, editor.locator('[data-flaw=bent] button').first()))
    await until('выбрана', async () => Boolean(await bar()), 5000)
    await wait(500)
    picture('2-row')
    return bar()
  })
  await step('«Вернуть пропорции»', async () => {
    const open = editor.locator('[data-flaw=bent]')
    if (!(await open.isVisible())) { await editor.keyboard.press('x'); await until('проверка', () => open.isVisible(), 5000) }
    click(await place(editor, open.getByRole('button', { name: 'Вернуть пропорции' })))
    await until('ровно', async () => (await site.locator('main img').nth(1).evaluate((e) => getComputedStyle(e).objectFit)) === 'cover', 6000)
    await until('строки нет', async () => !/bent/.test(await list()), 6000)
    return JSON.stringify(await edits())
  })
  await step('«Уменьшить» заменяет тяжёлую лёгкой', async () => {
    const button = editor.locator('[data-flaw=heavy]').getByRole('button', { name: /^Уменьшить/ })
    await until('готово', async () => /до/.test(await button.innerText()), 15_000)
    const said = await button.innerText()
    click(await place(editor, button))
    await until('строки нет', async () => !/heavy/.test(await list()), 15_000)
    await wait(800)
    picture('3-light')
    return `${said}; ${JSON.stringify(await edits())}; ${await says()}`
  })
  await step('⌘Z возвращает и то, и другое', async () => {
    await editor.evaluate(() => document.activeElement?.blur?.())
    for (let i = 0; i < 6 && (await edits()).length; i++) { press('mod+z'); await wait(900) }
    await until('снова видно', async () => /heavy/.test(await list()) && /bent/.test(await list()), 8000)
    return list()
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
