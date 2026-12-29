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
const own = import.meta.dirname + '/pics'
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
for (const name of ['city', 'hero', 'park']) { fs.mkdirSync(site_ + '/src/assets', { recursive: true }); fs.cpSync(`${own}/${name}.jpg`, `${site_}/src/assets/${name}.jpg`) }
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import { Bell, House, Wallet } from "lucide-react"

import city from "@/assets/city.jpg"
import hero from "@/assets/hero.jpg"
import park from "@/assets/park.jpg"
import { Button } from "@/components/ui/button"

const photos = [
  { title: "Центр города", src: city },
  { title: "Парк", src: park },
]

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <img src={hero} alt="Площадь" className="h-48 w-full rounded-xl object-cover" />
      <div className="flex gap-4">
        {photos.map((photo) => (
          <figure key={photo.title} className="flex-1">
            <img src={photo.src} alt={photo.title} className="h-32 w-full rounded-lg object-cover" />
            <figcaption className="pt-2 text-sm">{photo.title}</figcaption>
          </figure>
        ))}
      </div>
      <div className="flex items-center gap-10">
        <House size={32} />
        <Wallet className="size-8 text-primary" />
        <Button>Напомнить</Button>
        <Button><Bell />Позвать</Button>
      </div>
    </main>
  )
}
`)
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
    click(await place(editor, site.locator('main svg').first()))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
  })
  await step('щелчок выбирает иконку целиком', async () => {
    click(await place(editor, site.locator('main svg').first()))
    await until('строка', async () => /Сменить/.test(await bar()), 5000)
    return bar()
  })
  editor.on('console', (m) => console.log('  console', m.type(), m.text().slice(0, 300)))
  editor.on('pageerror', (e) => console.log('  pageerror', e.message.slice(0, 300)))
  editor.on('framenavigated', (f) => console.log('  navigated', f.url()))
  editor.on('request', (r) => /tasweer-icons|deps/.test(r.url()) && console.log('  request', r.url().slice(-120)))
  await editor.evaluate(() => { window.__log = []; const t0 = performance.now(); for (const type of ['focusin', 'focusout', 'pointerdown', 'click', 'blur', 'focus', 'keydown']) window.addEventListener(type, (e) => window.__log.push(Math.round(performance.now() - t0) + ' ' + type + ' ' + (e.target.tagName ?? 'window') + ' ' + (e.target.getAttribute?.('aria-label') ?? '')), true); new MutationObserver(() => window.__log.push(Math.round(performance.now() - t0) + ' picker ' + document.querySelectorAll('[data-icons]').length + ' popper ' + document.querySelectorAll('[data-radix-popper-content-wrapper]').length)).observe(document.body, { childList: true }) })
  await wait(900)
  if (await editor.locator('[data-icons]').count()) { press('escape'); await wait(500) }
  const at = site.getByRole('button', { name: 'Напомнить' })
  click(await place(editor, at, 0.8))
  await until('кнопка выбрана', async () => /Button/.test(await bar()), 5000)
  await wait(700)
  type('i')
  await until('список вставки', () => editor.getByText('Иконка…').isVisible(), 5000)
  await wait(500)
  picture('list')
  await editor.evaluate(() => { window.__log.push('---') })
  click(await place(editor, editor.getByText('Иконка…').first()))
  await wait(2500)
  picture('after')
  console.log((await editor.evaluate(() => window.__log)).join('\n'))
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
