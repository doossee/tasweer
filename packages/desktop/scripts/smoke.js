// Starts the packed app the way a person would and goes through the first minute with it:
// a project is opened on its site, a heading changed, the app quit.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron } from 'playwright-core'

const desktop = path.join(import.meta.dirname, '..')
const demo = path.join(desktop, '../../apps/demo')
const shots = path.join(desktop, 'out/smoke')
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-smoke-'))
fs.mkdirSync(shots, { recursive: true })

// The app itself on a Mac; elsewhere the same files run by the Electron from node_modules.
const launch =
  process.platform === 'darwin'
    ? { executablePath: path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app/Contents/MacOS/Tasweer`), args: [] }
    : { args: ['--no-sandbox', path.join(desktop, 'out/app')] }
// Finder gives an app next to nothing, so neither does this.
const env = { HOME: os.homedir(), USER: os.userInfo().username, SHELL: process.env.SHELL ?? '/bin/bash', PATH: '/usr/bin:/bin', TMPDIR: os.tmpdir(), TASWEER_HOME: home, TASWEER_USER_DATA: path.join(home, 'app') }
if (process.env.DISPLAY) Object.assign(env, { DISPLAY: process.env.DISPLAY, XAUTHORITY: process.env.XAUTHORITY ?? '' })

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, check, time = 60_000) {
  const end = Date.now() + time
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch(() => null)
    if (found) return console.log(`ok  ${what}`), found
    await wait(250)
  }
  throw new Error(`Не дождались: ${what}`)
}
const servers = () => execSync('ps ax -o command').toString().split('\n').filter((l) => /^\S*(node|Tasweer|electron)\S* .*bin\/tasweer\.js/.test(l))

/** Lets a picture go over a page of the window. */
const drop = (page, place) =>
  page.locator(place).evaluate(async (at) => {
    const canvas = new OffscreenCanvas(300, 200)
    canvas.getContext('2d').fillRect(20, 20, 200, 100)
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File([await canvas.convertToBlob()], 'Снимок.png', { type: 'image/png' }))
    at.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
  })

const app = await _electron.launch({ ...launch, env, timeout: 60_000 })
let failed = null
await app.firstWindow()
/** The window shows two pages of its own: one under everything, and the list of projects over the editor. */
const own = (part) => until(`страница ${part}`, () => app.windows().find((p) => p.url().includes(`part=${part}`)))
const window = await own('window')
const list = await own('list')
try {
  await until('окно открылось', () => window.getByRole('heading', { name: 'Что меняем?' }).isVisible())
  // Only to look at: a page that has just been covered may have no picture.
  await window.screenshot({ path: path.join(shots, 'window.png') }).catch(() => {})
  await drop(window, 'main')
  await until('картинка без проекта объяснена', () => window.getByText('Откройте проект и перетащите картинку').isVisible())
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, demo)
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект запустился', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')))
  const heading = editor.frameLocator('iframe[data-device]').first().locator('h1')
  await until('сайт виден в редакторе', () => heading.isVisible())
  // The site has the keyboard now, and V must still turn editing on.
  await heading.click()
  await editor.keyboard.press('v')
  await until('V включает правку', () => editor.locator('[data-overlay]').isVisible())
  await editor.getByRole('button', { name: 'Панель справа' }).click()
  await editor.getByRole('tab', { name: 'Слои' }).click()
  await editor.locator('[data-slot=row-button]').filter({ hasText: 'Свежий кофе' }).first().click()
  await until('у элемента появляется панель', () => editor.locator('[data-quick]').isVisible())
  await editor.keyboard.press('e')
  const field = editor.getByLabel('Текст', { exact: true }).first()
  await field.fill('Проверка на Mac')
  await field.press('Enter')
  await until('правка видна на сайте', async () => (await heading.innerText()) === 'Проверка на Mac')
  await editor.screenshot({ path: path.join(shots, 'editor.png') })
  // The list has given its room to the properties and comes back after them.
  await editor.getByRole('button', { name: 'Панель справа' }).click()
  await until('набор правок появился в списке', () => list.locator('[data-session][aria-selected=true]').isVisible())
  await list.screenshot({ path: path.join(shots, 'projects.png') })
  const width = () => editor.evaluate(() => document.querySelector('[data-canvas]').clientWidth)
  const narrow = await width()
  await list.getByRole('button', { name: 'Скрыть список' }).click()
  await until('без списка сайту больше места', async () => (await width()) > narrow)
  await editor.getByRole('button', { name: 'Показать список' }).click()
  await until('список вернулся', async () => (await list.locator('[data-sidebar]').isVisible()) && (await editor.getByRole('button', { name: 'Показать список' }).count()) === 0)
  await until('проект снова на экране', () => editor.evaluate(() => document.visibilityState === 'visible'))
  // The three areas of the window and the keys that rule them.
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
  const alone = async () => (await list.locator('[data-sidebar]').count()) === 0 && (await editor.locator('[data-bar]').count()) === 0
  await list.locator('[data-sidebar]').click({ position: { x: 120, y: 500 } })
  await list.keyboard.press('Shift+Escape')
  await until('⇧Esc из списка отдаёт место сайту', alone)
  await editor.keyboard.press('Shift+Escape')
  await until('и возвращает список', () => list.locator('[data-sidebar]').isVisible())
  await list.locator('[data-sidebar]').click({ position: { x: 120, y: 500 } })
  await list.keyboard.press(`${mod}+Digit2`)
  await until('клавиша из списка ведёт к сайту', () => editor.locator('[data-canvas] [data-on]').isVisible())
  await editor.keyboard.press('Shift+Escape')
  await until('⇧Esc оставляет только сайт', alone)
  await editor.keyboard.press('Shift+Escape')
  await until('и возвращает окно', async () => (await list.locator('[data-sidebar]').isVisible()) && (await editor.locator('[data-bar]').isVisible()))
  await editor.keyboard.press(`${mod}+KeyB`)
  await until('список скрыт клавишей', async () => (await list.locator('[data-sidebar]').count()) === 0)
  await editor.keyboard.press(`${mod}+KeyB`)
  await until('список открыт клавишей', () => list.locator('[data-sidebar][data-on]').count())
  // The window is not wide enough for the list and a panel at once.
  await editor.locator('body').press('ControlOrMeta+Alt+KeyB')
  await until('панель справа сменила список', async () => (await list.locator('[data-sidebar]').count()) === 0)
  await editor.getByRole('button', { name: 'Показать список' }).click()
  await until('список сменил панель справа', async () => (await list.locator('[data-sidebar]').isVisible()) && (await editor.getByRole('button', { name: 'Панель справа' }).getAttribute('aria-pressed')) === 'false')
  // The talk with Claude, with the keyboard in its field.
  await editor.locator('body').press('c')
  await until('чат открывается готовым к письму', () => editor.locator('[data-chat] textarea').evaluate((e) => e === document.activeElement))
  await drop(list, '[data-sidebar]')
  await until('картинка над списком попадает в чат', () => editor.getByLabel('Картинки для Claude').locator('img').isVisible())
  await editor.screenshot({ path: path.join(shots, 'chat.png') })
  if (process.platform === 'darwin') {
    // Full screen has no window buttons, so nothing keeps the place for them. A machine without a display may refuse it.
    if (!(await list.locator('[data-sidebar]').count())) await editor.getByRole('button', { name: 'Показать список' }).click()
    const left = async () => (await list.getByRole('button', { name: 'Скрыть список' }).boundingBox()).x
    const full = (on) => app.evaluate(({ BrowserWindow }, on) => BrowserWindow.getAllWindows()[0].setFullScreen(on), on)
    await until('кнопка списка стоит за кнопками окна', async () => (await left()) >= 72)
    await full(true)
    await until('во весь экран она у края', async () => (await left()) < 20, 15_000).catch((error) => console.log(`??  ${error.message}`))
    await full(false)
    await wait(2000)
  }
  if (process.env.SHOT) execSync(process.env.SHOT)
  console.log(`    серверы: ${servers().join(' | ')}`)
} catch (error) {
  failed = error
  await window.screenshot({ path: path.join(shots, 'failed.png') }).catch(() => {})
  console.error(await window.locator('main').innerText().catch(() => ''))
}
await app.evaluate(({ app }) => app.quit()).catch(() => {})
await until('серверы остановлены', () => servers().length === 0, 10_000).catch((error) => (failed ??= error))
fs.rmSync(path.join(demo, '.tasweer'), { recursive: true, force: true })
if (failed) console.error(failed)
process.exit(failed ? 1 : 0)
