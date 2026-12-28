// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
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
  if (how === 'alt') return run('xdotool', 'keydown', 'alt', 'sleep', '0.2', 'click', 1, 'sleep', '0.1', 'keyup', 'alt')
  run('xdotool', 'click', ...(how === 'double' ? ['--repeat', 2, '--delay', 60, 1] : [how === 'right' || how === 'control' ? 3 : 1]))
}
/** Presses in one place, goes to the other in small steps and lets go there. */
function drag([x, y], [a, b]) {
  if (mac) return run(path.join(import.meta.dirname, 'click'), x, y, 'drag', a, b)
  run('xdotool', 'mousemove', x, y, 'sleep', '0.1', 'mousedown', 1)
  for (let i = 1; i <= 16; i++) run('xdotool', 'mousemove', Math.round(x + ((a - x) * i) / 16), Math.round(y + ((b - y) * i) / 16), 'sleep', '0.02')
  picture('dragging')
  run('xdotool', 'sleep', '0.2', 'mouseup', 1)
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
  const own = (part) => until(part, () => app.windows().find((p) => p.url().includes(`part=${part}`)), 30_000)
  const window = await own('window'), list = await own('list')
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) }, demo)
  const early = path.join(os.homedir(), 'Desktop', 'early.png')
  if (mac) {
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setMinimumSize(500, 400); w.setBounds({ x: 0, y: 40, width: 760, height: 560 }) })
    run('screencapture', '-x', early)
    await wait(2500)
    run('osascript', '-e', `tell application "Finder" to set desktop position of item "early.png" of desktop to {900, 420}`)
    await wait(800)
    await step('Finder на окно без проекта', async () => {
      run(path.join(import.meta.dirname, 'dragfile'), 900, 420, 480, 300)
      await until('слова', async () => (await window.locator('main').innerText()).includes('Картинки смотрит Claude'), 4000)
      picture('00-first-window')
    })
    fs.rmSync(early, { force: true })
  }
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  const one = site.locator('h1'), two = site.locator('h2').first()
  await until('сайт', () => one.isVisible(), 60_000)
  const here = (name) => path.join(import.meta.dirname, name)
  const field = editor.locator('[data-chat] textarea')
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setMinimumSize(500, 400); w.setBounds({ x: 0, y: 40, width: 760, height: 560 }) })
  await wait(1500)
  if (mac) system(`set frontmost of (first process whose unix id is ${pid}) to true`)
  await wait(700)
  const watch = (page, name) => page.evaluate((name) => {
    window.told = []
    const listen = (w, who) => {
      for (const type of ['dragenter', 'dragover', 'drop', 'dragleave']) {
        w.addEventListener(type, (e) => {
          const files = [...(e.dataTransfer?.files ?? [])].map((f) => `${f.name} ${f.type} ${f.size}`)
          if (type !== 'drop' && window.told.some((l) => l.startsWith(`${who} ${type}`))) return
          const line = `${who} ${type} types=[${[...(e.dataTransfer?.types ?? [])]}] items=[${[...(e.dataTransfer?.items ?? [])].map((i) => i.kind + ' ' + i.type)}]${files.length ? ` files=[${files}]` : ''}`
          if (window.told.at(-1) !== line) window.told.push(line)
        }, true)
      }
    }
    listen(window, name)
    const frame = document.querySelector('iframe[data-device]')
    if (frame) listen(frame.contentWindow, name + '/site')
  }, name)
  await watch(editor, 'editor'), await watch(list, 'list'), await watch(window, 'window')
  const told = async () => { for (const p of [editor, list, window]) for (const line of await p.evaluate(() => window.told.splice(0))) console.log('        ' + line) }
  const pictures = editor.getByLabel('Картинки для Claude').locator('img')
  const count = () => pictures.count()
  /** Carries something by the mouse and tells what was seen on the way. */
  async function carry(from, to, name) {
    const child = spawn(here('dragfile'), [...from, ...to].map(String))
    await wait(1500)
    try { console.log('        ' + run(here('board')).replaceAll('\n', '\n        ')) } catch (e) { console.log('no board', e.message.split('\n')[0]) }
    picture(name)
    await new Promise((done) => child.on('exit', done))
    await wait(1500)
    picture(name + '-after')
    await told()
  }
  const drop = (name, from, to) => step(name, async () => {
    const before = await count()
    await carry(await from(), await to(), name.replace(/[^а-яa-z]+/gi, '-'))
    await until(`картинка (было ${before})`, async () => (await count()) > before, 3000)
    const n = await count()
    for (let i = await count(); i > 0; i--) await editor.getByRole('button', { name: /^Убрать / }).first().click().catch(() => {})
    return `картинок ${n}`
  })
  const file = path.join(os.homedir(), 'Desktop', 'shot.png')
  run('screencapture', '-x', file)
  await wait(2500)
  let icon = [900, 200]
  try {
    run('osascript', '-e', `tell application "Finder" to set desktop position of item "shot.png" of desktop to {900, 200}`)
    await wait(800)
    icon = run('osascript', '-e', `tell application "Finder" to get desktop position of item "shot.png" of desktop`).split(',').map(Number)
  } catch (e) { console.log('Finder:', e.message.split('\n').slice(0, 2).join(' ')) }
  console.log('значок', icon)
  picture('0-start')
  const at = (locator, dx, dy) => () => place(editor, locator, dx, dy)
  const canvas = editor.locator('[data-canvas]')
  await drop('Finder на сайт в просмотре', () => icon, at(canvas, 0.6, 0.4))
  await drop('Finder на поле чата', () => icon, at(field, 0.4, 0.5))
  await editor.evaluate(() => document.activeElement?.blur())
  await editor.locator('body').press('v')
  await until('правка', () => editor.locator('[data-overlay]').isVisible(), 4000)
  await drop('Finder на сайт в правке', () => icon, at(canvas, 0.6, 0.4))
  await drop('Finder на верхнюю строку', () => icon, () => place(editor, editor.locator('[data-bar], header').first(), 0.3, 0.5))
  if (await list.locator('[data-sidebar]').count()) await drop('Finder на список слева', () => icon, () => place(list, list.locator('[data-sidebar]'), 0.5, 0.6))
  for (const name of ['миниатюра на сайт', 'миниатюра на весь экран']) {
    const to = at(canvas, 0.6, 0.4)
    if (name.includes('весь')) { await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(true)); await wait(3500) }
    await step('снимок экрана', async () => { system('key code 20 using {command down, shift down}'); await wait(1600); picture('thumb-' + (name.includes('весь') ? 2 : 1)) })
    const screen = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds)
    await drop(name, () => [screen.width - 90, screen.height - 75], to)
    await wait(1500)
  }
} catch (e) {
  bad++
  console.log('ERR ', e.message)
  picture('error')
}
await app.evaluate(({ app }) => app.quit()).catch(() => {})
await wait(1500)
fs.rmSync(path.join(demo, '.tasweer'), { recursive: true, force: true })
console.log(bad ? `не прошло: ${bad}` : 'всё прошло')
process.exit(bad ? 1 : 0)
