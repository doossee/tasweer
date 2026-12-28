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
  const swift = (...a) => run(path.join(import.meta.dirname, 'click'), ...a)
  const x = (...a) => run('xdotool', ...a)
  const move = ([a, b]) => (mac ? swift(a, b, 'move') : x('mousemove', a - 3, b, 'sleep', '0.05', 'mousemove', a, b))
  /** Drags with real events. `how`: drag, dragalt, or hold, which does not let go. */
  const drag = (from, to, how = 'drag') => {
    if (mac) return swift(...from, how, ...to)
    const steps = Array.from({ length: 16 }, (_, i) => ['mousemove', ...from.map((v, k) => Math.round(v + ((to[k] - v) * (i + 1)) / 16)), 'sleep', '0.02']).flat()
    x('mousemove', ...from, 'sleep', '0.1', ...(how === 'dragalt' ? ['keydown', 'alt'] : []), 'mousedown', 1, 'sleep', '0.05', ...steps, 'sleep', '0.3', ...(how === 'hold' ? [] : ['mouseup', 1]), ...(how === 'dragalt' ? ['keyup', 'alt'] : []))
  }
  const release = (at) => (mac ? swift(...at, 'release') : x('mouseup', 1))
  const altDown = () => (mac ? system('key down option') : x('keydown', 'alt'))
  const altUp = () => (mac ? system('key up option') : x('keyup', 'alt'))
  const section = site.locator('main > section').first()
  const classes = () => section.getAttribute('class')
  const height = async () => Math.round((await section.boundingBox()).height)
  const first = await classes()
  console.log('classes', first)
  const chosen = () => editor.evaluate(() => document.querySelector('[data-quick]')?.innerText.replace(/\n+/g, ' | ') ?? '')
  const grip = (key) => editor.locator(`[data-grip="${key}"]`)
  const middle = async () => { const b = await section.boundingBox(); return place(editor, section, 0.8, 0.5) }
  await step('правка включена, блок выбран', async () => {
    click(await place(editor, two))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
    click(await place(editor, one, 0.2))
    await until('панель у блока', chosen, 5000)
    press('shift+return')
    return until('секция', async () => /24/.test(await chosen()) && chosen(), 5000)
  })
  await step('ручки появляются под мышью', async () => {
    move(await middle())
    await until('ручки', async () => (await editor.locator('[data-grip]').count()) > 4, 5000)
    picture('1-grips')
    return (await editor.locator('[data-grip]').evaluateAll((all) => all.map((g) => g.dataset.grip))).join(' ')
  })
  const start = await height()
  await step('отступ сверху тянется мышью', async () => {
    const at = await place(editor, grip('pt'))
    drag(at, [at[0], at[1] - 24])
    await until('классы', async () => /(^| )pt-(\d|1\d)( |$)/.test(await classes()), 6000)
    await wait(700)
    return `${await classes()}, высота ${start} → ${await height()}`
  })
  await step('⌘Z возвращает', async () => {
    press('mod+z')
    await until('как было', async () => (await classes()) === first && (await height()) === start, 6000)
  })
  await step('с ⌥ отступ меняется с двух сторон', async () => {
    move(await middle())
    const at = await place(editor, grip('pb'))
    drag(at, [at[0], at[1] - 32], 'dragalt')
    await until('классы', async () => /(^| )py-(\d|1\d)( |$)/.test(await classes()), 6000)
    await wait(700)
    press('mod+z')
    await until('как было', async () => (await classes()) === first, 6000)
  })
  await step('промежуток между блоками', async () => {
    move(await middle())
    const at = await place(editor, grip('gapY0'))
    drag(at, [at[0], at[1] + 9])
    await until('классы', async () => /(^| )gap-([789]|1\d)( |$)/.test(await classes()), 6000)
    await wait(700)
    press('mod+z')
    await until('как было', async () => (await classes()) === first, 6000)
  })
  await step('Esc посреди движения ничего не меняет', async () => {
    move(await middle())
    const at = await place(editor, grip('pt'))
    const to = [at[0], at[1] - 40]
    drag(at, to, 'hold')
    const lower = await height()
    picture('2-pulling')
    press('escape')
    await wait(400)
    release(to)
    await wait(900)
    if (lower >= start) throw new Error(`не тянулось: ${lower}`)
    if ((await height()) !== start || (await classes()) !== first) throw new Error(`осталось ${await height()} ${await classes()}`)
    return `${start} → ${lower} → ${await height()}`
  })
  await editor.evaluate(() => { window.__keys = []; for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => window.__keys.push(`${type} ${e.key} ${e.code} ${e.altKey}`), true) })
  for (const [name, down, up] of mac ? [['System Events', altDown, altUp], ['CGEvent', () => swift(0, 0, 'altdown'), () => swift(0, 0, 'altup')]] : [['xdotool', altDown, altUp]]) {
    await step(`расстояния, пока держат ⌥ (${name})`, async () => {
      move(await place(editor, two, 0.3))
      await wait(200)
      down()
      try {
        const said = await until('расстояния', () => editor.evaluate(() => document.querySelector('[data-distances]')?.innerText.replace(/\s+/g, ' ')), 3000)
        await wait(200)
        picture('3-distances')
        return said
      } finally { up(); await wait(300); console.log('  keys', JSON.stringify(await editor.evaluate(() => window.__keys.splice(0)))) }
    })
  }
  await step('без ⌥ их нет', () => until('нет', async () => !(await editor.locator('[data-distances]').count()), 3000))
  picture('4-end')
} catch (e) {
  bad++
  console.log('FAIL', e.message)
  picture('fail-end')
} finally {
  await app.close().catch(() => {})
}
process.exit(bad ? 1 : 0)
