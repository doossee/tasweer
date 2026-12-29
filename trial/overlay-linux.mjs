// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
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
  const let_go = (page, where, type) => page.evaluate(async ([where, type]) => {
    const canvas = new OffscreenCanvas(300, 200)
    const c = canvas.getContext('2d'); c.fillStyle = '#c33'; c.fillRect(20, 20, 200, 100)
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    const data = new DataTransfer()
    data.items.add(new File([blob], 'снимок "1".png', { type: 'image/png' }))
    const at = document.querySelector(where)
    at.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }))
  }, [where, type])
  await step('окно без проекта: картинка', async () => {
    await let_go(window, 'main', 'drop')
    await until('слова', async () => (await window.locator('main').innerText()).includes('Картинки смотрит Claude'), 4000)
    picture('s1-start')
  })
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  const one = site.locator('h1'), two = site.locator('h2').first()
  await until('сайт', () => one.isVisible(), 60_000)
  await wait(1200)
  const pictures = editor.getByLabel('Картинки для Claude').locator('img')
  await step('приглашение на снимке', async () => {
    for (const light of [false, true]) {
      if (light) await list.evaluate(() => desktop.call('light', { light: true })).catch(() => {})
      await wait(400)
      await editor.evaluate(() => { document.documentElement.classList.toggle('light', window.__l = !window.__l && false) }).catch(() => {})
      const held = (async () => { for (let i = 0; i < 12; i++) { await let_go(editor, '[data-canvas]', 'dragover'); await wait(150) } })()
      await until('приглашение', () => editor.locator('[data-dropping]').isVisible(), 2000)
      await wait(300)
      picture(light ? 'o2-light' : 'o1-dark')
      await held
      await wait(900)
    }
  })
  await step('картинка на сайт', async () => { await let_go(editor, '[data-canvas]', 'drop'); await until('в чате', async () => (await pictures.count()) === 1, 4000) })
  await step('картинка на список слева', async () => {
    await let_go(list, '[data-sidebar]', 'drop')
    await until('в чате', async () => (await pictures.count()) === 2, 4000)
    const size = await pictures.last().evaluate((img) => img.decode().then(() => `${img.naturalWidth}×${img.naturalHeight} ${img.title}`))
    picture('s3-both')
    return size
  })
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
