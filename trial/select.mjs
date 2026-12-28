// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 70_000)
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
  const own = (part) => until(part, () => app.windows().find((p) => p.url().includes(`part=${part}`)), 30_000)
  const window = await own('window'), list = await own('list')
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) }, demo)
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  const one = site.locator('h1'), two = site.locator('h2').first()
  await until('сайт', () => one.isVisible(), 60_000)
  if (mac) system(`set frontmost of (first process whose unix id is ${pid}) to true`)
  await wait(1000)
  const was = [await one.innerText(), await two.innerText()]
  const now = async () => [await one.innerText(), await two.innerText()]
  const field = editor.locator('[data-chat] textarea')
  console.log('texts', JSON.stringify(was))
  /** One step was taken and no more: a second one would come a moment later. */
  const settled = async (a, b) => { await until(`${a} / ${b}, а на сайте ${JSON.stringify(await now())}`, async () => { const [x, y] = await now(); return x === a && y === b }, 6000); await wait(1500); const [x, y] = await now(); if (x !== a || y !== b) throw new Error(`потом стало ${x} / ${y}`) }

  const chosen = () => editor.evaluate(() => document.querySelector('[data-quick]')?.innerText.replace(/\n+/g, ' | ') ?? '')
  await step('V включает правку', async () => {
    click(await place(editor, two))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
  })
  editor.setDefaultTimeout(6000)
  const card = site.locator('span.font-semibold').first()
  await card.scrollIntoViewIfNeeded()
  await wait(400)
  let whole = ''
  await step('щелчок по карточке выбирает её целиком', async () => {
    click(await place(editor, card, 0.2))
    whole = await until('панель у блока', chosen, 5000)
    return whole
  })
  picture('1-card')
  await step('⌘ и щелчок выбирает самое мелкое', async () => {
    click(await place(editor, card, 0.2), 'command')
    return until('другой блок', async () => { const now = await chosen(); return now && now !== whole && now }, 5000)
  })
  picture('2-deep')
  await step('щелчок рядом возвращает к карточке', async () => {
    click(await place(editor, one, 0.2))
    await wait(400)
    click(await place(editor, card, 0.2))
    return until('карточка', async () => (await chosen()) === whole, 5000) && whole
  })
  await step('⌃ и щелчок открывает меню блока', async () => {
    click(await place(editor, card, 0.2), 'control')
    const menu = editor.getByRole('menu')
    await until('меню', () => menu.isVisible(), 5000)
    picture('3-menu')
    const said = (await menu.innerText()).replace(/\n+/g, ' | ')
    press('escape')
    await wait(300)
    return said.slice(0, 200)
  })
  await step('двойной щелчок по цене карточки пишет слова', async () => {
    const was = await card.innerText()
    click(await place(editor, card, 0.2), 'double')
    await until('поле для слов', () => site.locator('[contenteditable="plaintext-only"]').isVisible(), 5000)
    picture('4-words')
    press('escape')
    await wait(400)
    return was
  })
  await step('двойной щелчок по кнопке-надписи в шапке', async () => {
    const link = site.locator('header a').first()
    await link.scrollIntoViewIfNeeded()
    await wait(300)
    click(await place(editor, link, 0.4), 'double')
    await until('поле для слов', () => site.locator('[contenteditable="plaintext-only"]').isVisible(), 5000)
    const said = await chosen()
    press('escape')
    await wait(300)
    return said + ' → ' + (await chosen())
  })
  picture('5-end')
} catch (e) {
  bad++
  console.log('FAIL', e.message)
  picture('fail-end')
} finally {
  await app.close().catch(() => {})
}
process.exit(bad ? 1 : 0)
