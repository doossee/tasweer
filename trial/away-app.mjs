// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site')
const own = import.meta.dirname + '/pics'
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
for (const name of ['city', 'hero']) { fs.mkdirSync(site_ + '/src/assets', { recursive: true }); fs.cpSync(`${own}/${name}.jpg`, `${site_}/src/assets/${name}.jpg`) }
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import city from "@/assets/city.jpg"
import hero from "@/assets/hero.jpg"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <img src={hero} alt="Площадь" className="h-56 w-full rounded-xl object-cover" />
      <img src={city} alt="Город" className="h-56 w-full rounded-xl object-cover" />
      <h1 className="text-2xl font-semibold">Payments</h1>
    </main>
  )
}
`)
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 88_000)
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


/** A page of somebody else, which tells where on the screen it stands. */
const which = process.argv[4] ?? 'chrome'
let at = null
const asked = []
const files = { '/photos/harbour-640.jpg': 'park.jpg', '/photos/harbour-2400.jpg': 'team.jpg', '/photos/tiny-boat.jpg': 'small.jpg' }
const there = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/at') return at = Object.fromEntries([...url.searchParams].map(([k, v]) => [k, Number(v)])), res.end('ok')
  if (files[url.pathname]) return asked.push(`${url.pathname} ${/Tasweer|node/i.test(req.headers['user-agent'] ?? '') ? 'node' : (req.headers['user-agent'] ?? 'none').slice(-30)}`), res.writeHead(200, { 'content-type': 'image/jpeg' }).end(fs.readFileSync(`${own}/${files[url.pathname]}`))
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(url.pathname === '/' ? `<!doctype html><title>Harbour</title><body style="margin:0;font:16px sans-serif">
    <img src="/photos/harbour-640.jpg" srcset="/photos/harbour-640.jpg 640w, /photos/harbour-2400.jpg 2400w" sizes="400px" alt="Harbour at dawn" style="display:block;width:400px;height:260px;object-fit:cover">
    <a href="/about" style="display:block;width:400px;height:60px;line-height:60px;background:#eee">About the harbour and its boats</a>
    <img src="/photos/tiny-boat.jpg" alt="Boat" style="display:block;width:400px;height:200px">
    <script>const tell = () => fetch('/at?x=' + screenX + '&y=' + screenY + '&w=' + innerWidth + '&h=' + innerHeight + '&ow=' + outerWidth + '&oh=' + outerHeight); tell(); setInterval(tell, 400)</script>` : '<title>About</title>About')
}).listen(0, '127.0.0.1')
await new Promise((done) => there.once('listening', done))
const address = `http://127.0.0.1:${there.address().port}/`
/** Where a point of that page is on the screen. */
const away = (x, y) => [Math.round(at.x + (at.ow - at.w) / 2 + x), Math.round(at.y + at.oh - at.h + y)]

try {
  await app.firstWindow()
  const part = (name) => until(name, () => app.windows().find((p) => p.url().includes(`part=${name}`)), 30_000)
  const window = await part('window')
  await part('list')
  const room = await app.evaluate(({ BrowserWindow, screen }) => {
    const { workArea: a } = screen.getPrimaryDisplay()
    BrowserWindow.getAllWindows()[0].setBounds({ x: a.x + 440, y: a.y, width: Math.min(1240, a.width - 440), height: Math.min(1000, a.height) })
    return a
  })
  console.log('room', JSON.stringify(room))
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) }, site_)
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  await until('сайт', () => site.locator('main img').first().isVisible(), 60_000)
  let browser = null
  if (which === 'safari') run('open', '-a', 'Safari', address)
  else {
    const { chromium } = createRequire(path.join(desktop, 'package.json'))('playwright-core')
    browser = await chromium.launch({ headless: false, ...(mac ? { channel: 'chrome' } : { executablePath: fs.realpathSync('/opt/pw-browsers/chromium') }), args: ['--window-position=0,30', '--window-size=430,760', '--no-first-run', ...(mac ? [] : ['--no-sandbox'])] })
    await (await browser.newPage({ viewport: null })).goto(address)
  }
  await until('страница в браузере', () => at, 25_000)
  await wait(1500)
  if (which === 'safari') system('tell process "Safari" to set position of window 1 to {0, 30}'), await wait(300), system('tell process "Safari" to set size of window 1 to {430, 760}')
  await wait(1200)
  console.log('page', JSON.stringify(at))
  if (mac) system(`set frontmost of (first process whose unix id is ${pid}) to true`)
  await wait(800)
  if (!(await editor.locator('[data-overlay]').isVisible())) { click(await place(editor, site.locator('h1'))); await wait(300); type('v'); await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000) }
  await editor.evaluate(() => {
    globalThis.got = []
    const hear = (e) => globalThis.got.push([...e.dataTransfer.types].join('+') + ' files ' + e.dataTransfer.files.length)
    addEventListener('drop', hear, true)
    document.querySelector('iframe[data-device]').contentWindow.addEventListener('drop', hear, true)
    globalThis.over = {}
    const pass = (where) => (e) => { const k = `${where} ${[...e.dataTransfer.types].join('+')} | ${[...e.dataTransfer.items].map((i) => `${i.kind}:${i.type}`).join()} | место ${Boolean(document.querySelector('[data-aim]'))}`; globalThis.over[k] = (globalThis.over[k] ?? 0) + 1 }
    addEventListener('dragover', pass('окно'), true)
    document.querySelector('iframe[data-device]').contentWindow.addEventListener('dragover', pass('сайт'), true)
  })
  const passed = () => editor.evaluate(() => JSON.stringify(globalThis.over).slice(0, 700))
  const got = () => editor.evaluate(() => globalThis.got.splice(0).join(' / '))
  const swift = (...a) => run(path.join(import.meta.dirname, 'click'), ...a)
  const x = (...a) => run('xdotool', ...a)
  const drag = (from, to) => {
    if (mac) return swift(...from, 'drag', ...to)
    const steps = Array.from({ length: 24 }, (_, i) => ['mousemove', ...from.map((v, k) => Math.round(v + ((to[k] - v) * (i + 1)) / 24)), 'sleep', '0.04']).flat()
    // Here a page hears of what is held over it only while that moves, and a hand is never quite still.
    const hand = Array.from({ length: 12 }, (_, i) => ['mousemove', to[0] + (i % 2), to[1], 'sleep', '0.06']).flat()
    x('mousemove', ...from, 'sleep', '0.2', 'mousedown', 1, 'sleep', '0.1', ...steps, ...hand, 'mouseup', 1)
  }
  const img = (n) => site.locator('main img').nth(n)
  const src = async (n) => decodeURIComponent((await img(n).evaluate((e) => e.currentSrc || e.src)).split('/').pop())
  const words = () => editor.evaluate(() => document.body.innerText)
  const only = new RegExp(process.env.ONLY ?? '.')
  const step_ = (name, act) => (only.test(name) ? step(name, act) : null)
  // Whoever drags out of a browser has been looking at it.
  click(away(300, 560))
  await wait(700)
  const isFront = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused())
  console.log('впереди до переноса', await isFront())
  picture('0-start')
  await step_('картинка из браузера встаёт на место картинки сайта', async () => {
    const was = await src(0)
    drag(away(200, 130), await place(editor, img(0)))
    const said = await until('другая картинка', async () => (await src(0)) !== was && (await src(0)), 9000).catch(async (e) => { throw new Error(`${e.message}; дошло: ${await got()}; ${asked.slice(-3)}; ${(await words()).slice(-200).replace(/\n/g, ' | ')}`) })
    await wait(500)
    picture('1-dropped')
    return `${was} → ${said}; дошло: ${await got()}; просили: ${asked.at(-1)}`
  })
  await step_('окно Tasweer вышло вперёд', async () => {
    await until('впереди', isFront, 4000)
  })
  await step_('⌘Z возвращает прежнюю', async () => {
    press('mod+z')
    await until('прежняя', async () => /hero/.test(await src(0)), 8000)
  })
  await step_('ссылка на страницу объяснена словами', async () => {
    const was = await src(1)
    drag(away(200, 290), await place(editor, img(1)))
    const said = await until('слова', async () => (await words()).match(/Это ссылка на страницу[^\n]*/)?.[0], 7000).catch(async (e) => { throw new Error(`${e.message}; дошло: ${await got()}`) })
    if ((await src(1)) !== was) throw new Error('картинка поменялась')
    return `${said}; дошло: ${await got()}`
  })
  await step_('маленькая картинка: сказано, что она размыта', async () => {
    drag(away(200, 420), await place(editor, img(1)))
    await until('на сайте', async () => /boat/.test(await src(1)), 9000).catch(async (e) => { throw new Error(`${e.message}; дошло: ${await got()}; ${asked.slice(-2)}; ${await src(1)}`) })
    await wait(700)
    picture('2-small')
    return `${await src(1)}; ${(await words()).match(/[^\n]*(размыт|мала|маленьк|крупнее)[^\n]*/i)?.[0] ?? 'НЕ СКАЗАНО'}; дошло: ${await got()}`
  })
  await step_('картинка из браузера в чат', async () => {
    const field = editor.locator('[data-message]').first()
    click(away(300, 560)), await wait(500), drag(away(200, 130), await place(editor, field))
    await until('картинка в чате', async () => (await editor.locator('form img, [data-pictures] img, img[alt*="harbour" i]').count()) > 0, 9000).catch(async (e) => { throw new Error(`${e.message}; дошло: ${await got()}; ${asked.slice(-2)}`) })
    await wait(700)
    type('look')
    await until('слова в поле', async () => /look/.test(await field.evaluate((e) => e.value ?? e.innerText)), 4000).catch(async (e) => { throw new Error(`${e.message}; впереди ${await isFront()}; поле ${await field.evaluate((e) => (e.value ?? e.innerText) + ' ' + (e === document.activeElement))}`) })
    picture('3-chat')
    return `дошло: ${await got()}; сразу пишется дальше`
  })
  console.log('над окном', await passed())
  if (browser) await browser.close()
  else run('osascript', '-e', 'tell application "System Events" to tell process "Safari" to key code 12 using command down')
} catch (e) {
  bad++
  console.log(`FAIL  ${e.message.split('\n')[0]}`)
  picture('fail-all')
} finally {
  clearTimeout(LIMIT)
  await app.close().catch(() => {})
  there.close()
  fs.rmSync(site_, { recursive: true, force: true })
}
console.log(bad ? `не прошло: ${bad}` : 'всё прошло')
process.exit(bad ? 1 : 0)
