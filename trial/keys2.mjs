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

  await step('щелчок и V включают правку', async () => {
    click(await place(editor, one))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
  })
  const write = (where, text) => async () => {
    click(await place(editor, where, 0.3), 'double')
    await wait(700)
    press('mod+a')
    type(text)
    press('return')
    await until(`${text}, а на сайте ${JSON.stringify(await now())}`, async () => (await where.innerText()) === text, 6000)
    await wait(500)
  }
  await step('двойной щелчок и набор: первая правка', write(one, 'First'))
  await step('двойной щелчок и набор: вторая правка', write(two, 'Second'))
  picture('1-edits')
  const layout = (name) => mac && console.log(name, run(path.join(import.meta.dirname, 'layout'), 'com.apple.keylayout.' + name))
  await step('набор по-русски прямо на сайте', async () => {
    layout('Russian')
    await wait(400)
    click(await place(editor, two, 0.3), 'double')
    await wait(700)
    press('mod+a')
    if (mac) for (const code of [4, 14, 37]) system(`key code ${code}`)
    else type('Third')
    press('return')
    await until(`руд, а на сайте ${JSON.stringify(await now())}`, async () => ['руд', 'third'].includes((await two.innerText()).toLowerCase()), 6000)
    press('mod+z')
    await settled('First', 'Second')
  })
  layout('US')
  await step('правая кнопка на наборе, пока клавиатура у сайта: переименовать', async () => {
    if (!(await list.locator('[data-sidebar]').count())) { await editor.getByRole('button', { name: 'Показать список' }).click(); await wait(600) }
    click(await place(editor, two, 0.3))
    await wait(400)
    const [x, y] = await place(list, list.locator('[data-session][aria-selected=true]'), 0.4)
    click([x, y], 'right')
    await wait(900)
    click([x + 50, y + 15])
    await until('поле имени', () => list.locator('[data-sidebar] input').first().isVisible(), 5000)
    await wait(300)
    console.log('      клавиатура у', await app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getURL().replace(/.*\/(?=.)/, '')))
    picture('b1-renaming')
    press('mod+a')
    type('My set')
    await wait(200)
    press('return')
    await until('имя в списке', async () => (await list.locator('[data-session][aria-selected=true]').innerText()).includes('My set'), 5000)
    await until('имя наверху', async () => (await editor.locator('[data-bar]').innerText()).includes('My set'), 5000)
    await settled('First', 'Second')
  })
  await step('правая кнопка на блоке, пока клавиатура у списка: Esc закрывает меню', async () => {
    if (!(await list.locator('[data-sidebar]').count())) { await editor.getByRole('button', { name: 'Показать список' }).click(); await wait(600) }
    click(await place(list, list.locator('[data-sidebar]'), 0.5, 0.75))
    await wait(400)
    const whose = () => app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getURL().replace(/.*\/(?=.)/, ''))
    console.log('      клавиатура у', await whose())
    click(await place(editor, two, 0.3), 'right')
    await until('меню', () => editor.getByRole('menu').isVisible(), 4000)
    await wait(400)
    console.log('      клавиатура у', await whose())
    press('escape')
    await until('меню закрыто', async () => (await editor.getByRole('menu').count()) === 0, 4000)
    await settled('First', 'Second')
  })
  await step('перенос мышью', async () => {
    const a = site.getByText('Собрать подписку', { exact: true }).first(), b = site.getByText('Сравнить планы', { exact: true }).first()
    const order = async () => (await a.boundingBox()).x < (await b.boundingBox()).x
    if (!(await order())) throw new Error('порядок уже другой')
    const to = await place(editor, a, -0.05)
    drag(await place(editor, b), to)
    await until('другой порядок', async () => !(await order()), 6000)
    picture('b2-dragged')
    await wait(500)
    press('mod+z')
    await until('прежний порядок', order, 6000)
    await settled('First', 'Second')
  })
  await step('снимок страницы для Claude', async () => {
    click(await place(editor, editor.getByRole('button', { name: /артинк/ }).first()))
    await wait(500)
    click(await place(editor, editor.getByText('Снимок этой страницы')))
    const shot = editor.getByLabel('Картинки для Claude').locator('img').first()
    await until('картинка в чате', () => shot.isVisible(), 8000)
    await wait(400)
    const said = await shot.evaluate(async (img) => {
      await img.decode()
      const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight })
      const c = canvas.getContext('2d')
      c.drawImage(img, 0, 0)
      const { data } = c.getImageData(0, 0, canvas.width, canvas.height)
      const colours = new Set()
      for (let i = 0; i < data.length; i += 4 * 97) colours.add((data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4))
      return { size: `${img.naturalWidth}×${img.naturalHeight}`, colours: colours.size, data: canvas.toDataURL('image/png').split(',')[1] }
    })
    fs.writeFileSync(path.join(out, 'b3-shot.png'), Buffer.from(said.data, 'base64'))
    if (said.colours < 20) throw new Error(`почти пустая: ${said.colours} цветов`)
    return `${said.size}, цветов ${said.colours}`
  })
  await step('⌘K, набор и Esc', async () => {
    click(await place(editor, editor.locator('[data-canvas]'), 0.97, 0.97))
    await wait(300)
    press('mod+k')
    await wait(500)
    type('plan')
    await until('поиск', () => editor.evaluate(() => document.activeElement?.value === 'plan'), 4000)
    await wait(400)
    picture('b4-search')
    press('escape')
    await until('закрыт', () => editor.evaluate(() => document.activeElement?.value !== 'plan'), 4000)
  })
  await step('светлая тема', async () => {
    await list.evaluate(() => window.desktop.call('theme'))
    await wait(1200)
    picture('b5-light')
    await list.evaluate(() => window.desktop.call('theme'))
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
