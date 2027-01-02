// Starts the packed app the way a person would and goes through the first minute with it:
// a project is opened on its site, a heading changed, the app quit.
import { execFileSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { check, program, servers, shot, until, wait } from './packed.js'

const demo = path.join(import.meta.dirname, '../../../apps/demo')

/** Lets a picture go over a page of the window. */
const drop = (page, place) =>
  page.locator(place).evaluate(async (at) => {
    const canvas = new OffscreenCanvas(300, 200)
    canvas.getContext('2d').fillRect(20, 20, 200, 100)
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File([await canvas.convertToBlob()], 'Снимок.png', { type: 'image/png' }))
    at.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
  })

if (process.platform === 'darwin') {
  // On a Mac without Node.js the app is the Node of the projects, and their native modules are signed by others.
  const native = `@tailwindcss/oxide-darwin-${process.arch}`
  execFileSync(program, ['-e', `require(${JSON.stringify(native)})`], { cwd: demo, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit' })
  console.log('ok  приложение загружает чужие модули проекта')
}

const code = await check(async ({ app, window, list, open, editor: opened }) => {
  await until('окно открылось', () => window.getByRole('heading', { name: 'Что меняем?' }).isVisible())
  // Only to look at: a page that has just been covered may have no picture.
  await shot(window, 'window').catch(() => {})
  await drop(window, 'main')
  await until('картинка без проекта объяснена', () => window.getByText('Откройте проект и перетащите картинку').isVisible())
  await open(demo)
  const editor = await opened()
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
  await shot(editor, 'editor')
  await editor.getByRole('button', { name: 'Панель справа' }).click()
  await until('набор правок появился в списке', () => list.locator('[data-session][aria-selected=true]').isVisible())
  await shot(list, 'projects')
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
  // The list and a panel stand together, and take turns in a window that is too narrow for both.
  const size = (width) => app.evaluate(({ BrowserWindow }, width) => BrowserWindow.getAllWindows()[0].setContentSize(width, 860), width)
  const listed = async () => (await list.locator('[data-sidebar]').count()) > 0
  const panel = async () => (await editor.locator('[data-dock]').count()) > 0
  await size(1400)
  await editor.locator('body').press('ControlOrMeta+Alt+KeyB')
  await until('панель справа открылась рядом со списком', async () => (await panel()) && (await listed()))
  await wait(600)
  await shot(editor, 'both')
  // A CI machine may have a display that is smaller than that, so what the window became is what counts.
  if ((await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize()[0])) >= 1240) {
    await size(1100)
    await until('в узком окне список уступил место', async () => (await panel()) && !(await listed()))
    await editor.getByRole('button', { name: 'Показать список' }).click()
    await until('список сменил панель справа', async () => (await listed()) && !(await panel()))
    await size(1400)
  }
  // The talk with Claude, with the keyboard in its field.
  await editor.locator('body').press('c')
  await until('чат открывается готовым к письму', () => editor.locator('[data-chat] textarea').evaluate((e) => e === document.activeElement))
  await drop(list, '[data-sidebar]')
  await until('картинка над списком попадает в чат', () => editor.getByLabel('Картинки для Claude').locator('img').isVisible())
  await shot(editor, 'chat')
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
})
fs.rmSync(path.join(demo, '.tasweer'), { recursive: true, force: true })
process.exit(code)
