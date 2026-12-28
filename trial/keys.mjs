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
  await step('⌘Z на странице возвращает ровно одну правку', async () => { press('mod+z'); await settled('First', was[1]) })
  await step('⇧⌘Z повторяет её', async () => { press('mod+shift+z'); await settled('First', 'Second') })
  await step('⌘Z в поле чата возвращает набранное, а не правку', async () => {
    click(await place(editor, field, 0.3))
    await wait(300)
    type('hello')
    await until('набрано', async () => (await field.inputValue()) === 'hello', 4000)
    press('mod+z')
    await until('набранное ушло', async () => (await field.inputValue()) !== 'hello', 4000)
    await settled('First', 'Second')
    return JSON.stringify(await field.inputValue())
  })
  await step('⇧⌘Z в поле чата повторяет набранное', async () => { press('mod+shift+z'); await until('набранное вернулось', async () => (await field.inputValue()) === 'hello', 4000); await settled('First', 'Second') })
  await field.fill('')
  await step('⌘Z во время набора на сайте возвращает набранное, а не правку', async () => {
    click(await place(editor, two, 0.3), 'double')
    await wait(700)
    press('mod+a')
    type('Third')
    await wait(300)
    press('mod+z')
    await wait(700)
    if ((await one.innerText()) !== 'First') throw new Error(`первая правка ушла: ${JSON.stringify(await now())}`)
    press('escape')
    await settled('First', 'Second')
  })
  await step('⌘Z из списка слева возвращает одну правку', async () => {
    if (!(await list.locator('[data-sidebar]').count())) { await editor.getByRole('button', { name: 'Показать список' }).click(); await wait(600) }
    click(await place(list, list.locator('[data-sidebar]'), 0.5, 0.75))
    await wait(400)
    press('mod+z')
    await settled('First', was[1])
    press('mod+shift+z')
    await settled('First', 'Second')
  })
  const menu = (label) => (mac
    ? system(`tell (first process whose unix id is ${pid}) to click menu item "${label}" of menu 1 of menu bar item "Правка" of menu bar 1`)
    : app.evaluate(({ Menu, BrowserWindow }, label) => { Menu.getApplicationMenu().items.flatMap((i) => i.submenu?.items ?? []).find((i) => i.label === label).click({}, BrowserWindow.getAllWindows()[0]) }, label))
  await step('меню «Правка» → «Отменить» и «Повторить»: правки', async () => {
    click(await place(editor, editor.locator('[data-canvas]'), 0.97, 0.97))
    await wait(300)
    await menu('Отменить')
    await settled('First', was[1])
    await menu('Повторить')
    await settled('First', 'Second')
  })
  await step('меню «Правка» → «Отменить»: набранное в чате', async () => {
    click(await place(editor, field, 0.3))
    type('hello')
    await wait(300)
    await menu('Отменить')
    await until('набранное ушло', async () => (await field.inputValue()) !== 'hello', 4000)
    await settled('First', 'Second')
    await field.fill('')
  })
  await step('⌘C и ⌘V: блок с клавиатуры', async () => {
    const all = site.getByText('Second', { exact: true })
    click(await place(editor, two, 0.3))
    await wait(500)
    press('mod+c')
    await wait(500)
    press('mod+v')
    await until('копия', async () => (await all.count()) === 2, 6000)
    await wait(1200)
    if ((await all.count()) !== 2) throw new Error(`копий ${await all.count()}`)
    press('mod+z')
    await until('копии нет', async () => (await all.count()) === 1, 6000)
    await settled('First', 'Second')
  })
  await step('правая кнопка на блоке', async () => {
    click(await place(editor, two, 0.3), 'control')
    await until('меню', () => editor.getByRole('menu').isVisible(), 4000)
    picture('2-right-button')
    press('escape')
    await until('меню закрыто', async () => (await editor.getByRole('menu').count()) === 0, 4000)
  })
  await step('⌥ и щелчок: сайт отвечает', async () => {
    const before = await two.evaluate(() => location.pathname)
    click(await place(editor, site.getByRole('link', { name: 'Подписка' }).first()), 'alt')
    const after = await until('другая страница', async () => { const p = await site.locator('body').evaluate(() => location.pathname); return p !== before && p }, 6000)
    await wait(800)
    await editor.locator('iframe[data-device]').first().evaluate((f) => f.contentWindow.history.back())
    await until('назад', () => two.isVisible(), 6000)
    return after
  })
  await step('⇧Esc оставляет только сайт и возвращает окно', async () => {
    click(await place(editor, two, 0.3))
    await wait(300)
    picture('3-before-bare')
    press('shift+escape')
    await until('только сайт', async () => (await editor.locator('[data-bar]').count()) === 0, 5000)
    await wait(700)
    picture('4-bare')
    press('shift+escape')
    await until('окно', async () => (await editor.locator('[data-bar]').count()) > 0, 5000)
    await wait(700)
    picture('5-after-bare')
  })
  await step('правая кнопка на наборе: переименовать', async () => {
    if (!(await list.locator('[data-sidebar]').count())) { await editor.getByRole('button', { name: 'Показать список' }).click(); await wait(600) }
    click(await place(list, list.locator('[data-session][aria-selected=true]'), 0.4), 'right')
    await wait(900)
    picture('6-set-menu')
    press('down')
    await wait(200)
    press('return')
    const input = list.locator('[data-sidebar] input')
    await until('поле имени', () => input.first().isVisible(), 5000)
    await wait(200)
    press('mod+a')
    type('My set')
    press('return')
    await until('имя в списке', async () => (await list.locator('[data-session][aria-selected=true]').innerText()).includes('My set'), 5000)
    await until('имя наверху', async () => (await editor.locator('[data-bar]').innerText()).includes('My set'), 5000)
    picture('7-renamed')
  })
  if (mac) {
    console.log('раскладка', run(path.join(import.meta.dirname, 'layout'), 'com.apple.keylayout.Russian'))
    await wait(500)
    await step('русская раскладка: ⌘Z и ⇧⌘Z на странице', async () => {
      click(await place(editor, editor.locator('[data-canvas]'), 0.97, 0.97))
      await wait(300)
      press('mod+z')
      await settled('First', was[1])
      press('mod+shift+z')
      await settled('First', 'Second')
    })
    await step('русская раскладка: ⌘Z в поле чата', async () => {
      click(await place(editor, field, 0.3))
      await wait(300)
      for (const code of [4, 14, 37]) system(`key code ${code}`)
      const typed = await until('набрано', () => field.inputValue(), 4000)
      press('mod+z')
      await until('набранное ушло', async () => (await field.inputValue()) !== typed, 4000)
      await settled('First', 'Second')
      await field.fill('')
      return typed
    })
    await step('русская раскладка: ⌘C и ⌘V', async () => {
      const all = site.getByText('Second', { exact: true })
      click(await place(editor, two, 0.3))
      await wait(500)
      press('mod+c')
      await wait(500)
      press('mod+v')
      await until('копия', async () => (await all.count()) === 2, 6000)
      press('mod+z')
      await until('копии нет', async () => (await all.count()) === 1, 6000)
      await settled('First', 'Second')
    })
    run(path.join(import.meta.dirname, 'layout'), 'com.apple.keylayout.US')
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
