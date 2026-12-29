// Temporary: real keys, a real mouse and real menus, which the usual walk through the app cannot press.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const site_ = path.join(desktop, '../../apps/trial-site-menu')
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
fs.writeFileSync(site_ + '/src/pages/HomePage.tsx', `import { useState } from "react"
import { DropdownMenu, Select } from "radix-ui"

function Mail() {
  const [isLeft, setLeft] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <input aria-label="Mail" className="rounded-lg border p-2" onFocus={() => setLeft(false)} onBlur={() => setLeft(true)} />
      {isLeft && <span>Mail is needed</span>}
    </div>
  )
}

function City() {
  const [isOpen, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <input aria-label="City" role="combobox" aria-expanded={isOpen} aria-controls="cities" className="rounded-lg border p-2" onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} />
      {isOpen && (
        <ul id="cities" role="listbox" className="rounded-lg border p-2">
          <li role="option" aria-selected={false} className="p-1">Tashkent</li>
          <li role="option" aria-selected={false} className="p-1">Samarkand</li>
        </ul>
      )}
    </div>
  )
}

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col items-start gap-10 p-8">
      <h1 className="text-3xl font-semibold">Orders</h1>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button className="rounded-lg border p-2">More</button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" className="w-48 rounded-lg border bg-white p-2">
            <DropdownMenu.Item className="p-2">Export all</DropdownMenu.Item>
            <DropdownMenu.Item className="p-2">Delete all</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <div className="h-24" />
      <Select.Root defaultValue="day">
        <Select.Trigger className="w-48 rounded-lg border p-2 text-left">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Content position="popper" className="w-48 rounded-lg border bg-white p-2">
            <Select.Viewport>
              <Select.Item value="day" className="p-2">
                <Select.ItemText>Once a day</Select.ItemText>
              </Select.Item>
              <Select.Item value="week" className="p-2">
                <Select.ItemText>Once a week</Select.ItemText>
              </Select.Item>
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
      <div className="h-24" />
      <label className="flex gap-2">
        <input type="checkbox" className="size-6" />
        By mail
      </label>
      <div className="absolute top-24 right-8 flex w-48 flex-col gap-6">
        <Mail />
        <City />
      </div>
    </main>
  )
}
`)
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 110_000)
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
  await until('сайт', () => site.locator('main h1').first().isVisible(), 60_000)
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
    click(await place(editor, site.locator('main h1')))
    await wait(300)
    type('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
    await wait(700)
  })
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, name: e.name, value: e.value, file: e.file })))
  const about_ = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).about)
  const html = () => fs.readFileSync(site_ + '/index.html', 'utf8')
  const says = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const wheel = (at, times) => { if (mac) { run(path.join(import.meta.dirname, 'click'), ...at, 'scroll', -times) } else { run('xdotool', 'mousemove', ...at); for (let i = 0; i < times; i++) run('xdotool', 'click', 5) } }
  const read = (file) => fs.readFileSync(`${site_}/src/${file}`, 'utf8')
  const typing = () => editor.evaluate(() => { const e = document.querySelector('iframe[data-device]').contentDocument.activeElement; return e?.isContentEditable ? e.textContent : '' })
  const over = async (locator, next, dx = 0.5) => {
    click(await place(editor, locator, dx), 'double')
    await until('пишется', async () => Boolean(await typing()), 6000)
    await wait(300)
    press('mod+a'); await wait(150)
    type(next); await wait(400)
  }
  const editing = () => editor.locator('[data-overlay]').isVisible()
  const words = (text) => site.getByText(text, { exact: true }).last()
  const preview = async () => {
    type('p')
    await until('просмотр', async () => !(await editing()), 5000)
    await wait(500)
  }
  const wait_ = wait
  await step('меню: V включает правку, и меню остаётся', async () => {
    await preview()
    click(await place(editor, site.getByRole('button', { name: 'More' })))
    await until('меню', () => words('Delete all').isVisible(), 5000)
    await wait_(400)
    type('v')
    await until('правка', editing, 5000)
    await wait_(700)
    picture('1-menu')
    if (!(await words('Delete all').isVisible())) throw new Error('меню закрылось')
  })
  await step('в открытом меню пишется пункт', async () => {
    await over(words('Delete all'), 'Remove all')
    press('return')
    await until('видно', () => words('Remove all').isVisible(), 8000)
    await wait_(500)
    picture('2-typed')
    return JSON.stringify(await edits())
  })
  await step('Esc бросает слова, а меню остаётся', async () => {
    await over(words('Export all'), 'Nothing')
    press('escape')
    await wait_(700)
    if (!(await words('Export all').isVisible())) throw new Error('меню закрылось')
    if ((await edits()).length !== 1) throw new Error('слова записались')
  })
  await step('щелчок рядом закрывает меню и выбирает заголовок', async () => {
    click(await place(editor, site.locator('main h1')))
    await until('меню закрыто', async () => !(await words('Export all').isVisible()), 5000)
    await until('выбран заголовок', async () => (await bar()).includes('Заголовок'), 5000)
    if (!(await editing())) throw new Error('правка выключилась')
    return bar()
  })
  await step('список выбора: кнопка «Правка» его не закрывает, и вариант пишется', async () => {
    await preview()
    // The press beside the open menu closes it.
    click(await place(editor, site.locator('main h1')))
    await until('меню закрыто', async () => !(await words('Export all').isVisible()), 5000)
    await wait_(700)
    click(await place(editor, site.getByRole('combobox').first()))
    await until('список', () => words('Once a week').isVisible(), 5000)
    await wait_(400)
    click(await place(editor, editor.locator('button[aria-label="Правка"]').first()))
    await until('правка', editing, 5000)
    await wait_(700)
    picture('3-list')
    await over(words('Once a week'), 'Every week')
    press('return')
    await until('видно', () => words('Every week').isVisible(), 8000)
    return JSON.stringify((await edits()).at(-1))
  })
  await step('после галочки V тоже включает правку', async () => {
    await preview()
    click(await place(editor, site.locator('main h1')))
    await until('список закрыт', async () => !(await words('Every week').isVisible()), 5000)
    await wait_(700)
    click(await place(editor, site.getByRole('checkbox')))
    await until('галочка', () => site.getByRole('checkbox').isChecked(), 5000)
    await wait_(300)
    type('v')
    await until('правка', editing, 5000)
    await wait_(500)
  })
  const edit = async () => {
    click(await place(editor, editor.locator('button[aria-label="Правка"]').first()))
    await until('правка', editing, 5000)
    await wait_(700)
  }
  await step('поле, из которого ушли, узнаёт об этом', async () => {
    await preview()
    click(await place(editor, site.getByLabel('Mail', { exact: true })))
    await wait_(500)
    if (await words('Mail is needed').isVisible().catch(() => false)) throw new Error('поле не взяло клавиатуру')
    await edit()
    await until('проверка поля', () => words('Mail is needed').isVisible(), 5000)
  })
  await step('список на самой странице остаётся открытым, и щелчок рядом его закрывает', async () => {
    await preview()
    click(await place(editor, site.getByLabel('City', { exact: true })))
    await until('список', () => words('Samarkand').isVisible(), 5000)
    await wait_(400)
    await edit()
    picture('5-in-page')
    if (!(await words('Samarkand').isVisible())) throw new Error('список закрылся')
    click(await place(editor, words('Samarkand')))
    await wait_(700)
    if (!(await words('Samarkand').isVisible())) throw new Error('список закрылся от щелчка по пункту')
    const row = await bar()
    click(await place(editor, site.locator('main h1')))
    await until('список закрыт', async () => !(await words('Samarkand').isVisible().catch(() => false)), 5000)
    return row
  })
  await step('выбранный вариант пишется прямо в поле', async () => {
    await over(site.getByRole('combobox').first().locator('span').first(), 'Every day')
    press('return')
    await until('видно', async () => (await site.getByRole('combobox').first().innerText()).includes('Every day'), 8000)
    picture('4-end')
    return JSON.stringify((await edits()).at(-1))
  })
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
