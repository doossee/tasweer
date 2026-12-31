// Temporary: a line of a menu, a column of a table and a chart are changed on the page of the packed app, by a real mouse, and written to the files.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 170_000)
const { _electron } = createRequire(path.join(desktop, 'package.json'))('playwright-core')
const mac = process.platform === 'darwin'
fs.mkdirSync(out, { recursive: true })
const run = (f, ...a) => execFileSync(f, a.map(String), { encoding: 'utf8', timeout: 20_000 }).trim()
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

// A small project of its own, outside this one: a menu in two groups, a table of antd and a chart of recharts.
const site_ = process.env.SITE ?? path.join(fs.realpathSync(os.tmpdir()), 'trial-lines')
const NAV = `import { Banknote, Car, DoorOpen, MapPin, Undo2, type LucideIcon } from 'lucide-react'

export type Line = { label: string; to: string; icon: LucideIcon }

export const nav: { title: string; items: Line[] }[] = [
  {
    title: 'Park',
    items: [
      // The first one
      { label: 'Cars', to: '#cars', icon: Car },
      { label: 'Gates', to: '#gates', icon: DoorOpen },
      { label: 'Places', to: '#places', icon: MapPin },
    ],
  },
  {
    title: 'Money',
    items: [
      { label: 'Bills', to: '#bills', icon: Banknote },
      { label: 'Refunds', to: '#refunds', icon: Undo2 },
    ],
  },
]
`
const MENU = `import { nav } from './nav'

export function Menu() {
  return (
    <aside>
      {nav.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.items.map(({ label, to, icon: Icon }) => (
              <li key={to}>
                <a href={to}>
                  <Icon size={16} />
                  <span>{label}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  )
}
`
const PAGE = `import { Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { colors } from './colors'

type Day = { key: string; day: string; sum: number }
const days: Day[] = [
  { key: '1', day: 'Mon', sum: 40 },
  { key: '2', day: 'Tue', sum: 65 },
  { key: '3', day: 'Wed', sum: 30 },
]
const columns: ColumnsType<Day> = [
  { title: 'Day', dataIndex: 'day' },
  { title: 'Income', dataIndex: 'sum', width: 200 },
]

export function Page() {
  return (
    <main>
      <h1>
        Income <Wallet size={20} />
      </h1>
      <Table dataSource={days} columns={columns} pagination={false} />
      <BarChart width={480} height={200} data={days}>
        <CartesianGrid stroke={colors.line} vertical={false} />
        <XAxis dataKey="day" />
        <Bar dataKey="sum" fill={colors.green} isAnimationActive={false} />
      </BarChart>
    </main>
  )
}
`
const FILES = {
  'package.json': JSON.stringify({ name: 'trial-lines', private: true, type: 'module', scripts: { dev: 'vite' }, dependencies: { antd: '^6.4.0', 'lucide-react': '^0.500.0', react: '^19.0.0', 'react-dom': '^19.0.0', recharts: '^3.8.0' }, devDependencies: { vite: '^8.0.0', '@vitejs/plugin-react': '^6.0.0', typescript: '^5.9.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' } }, null, 2) + '\n',
  'index.html': '<!doctype html>\n<html lang="en">\n  <head><meta charset="utf-8" /><title>Trial</title></head>\n  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>\n</html>\n',
  'vite.config.ts': "import react from '@vitejs/plugin-react'\nimport { defineConfig } from 'vite'\n\nexport default defineConfig({ plugins: [react()] })\n",
  'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true }, include: ['src'] }, null, 2) + '\n',
  'src/main.tsx': "import { createRoot } from 'react-dom/client'\nimport { Menu } from './Menu'\nimport { Page } from './Page'\nimport './styles.css'\n\ncreateRoot(document.getElementById('root')!).render(\n  <div className=\"shell\">\n    <Menu />\n    <Page />\n  </div>,\n)\n",
  'src/styles.css': 'body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n\n.shell {\n  display: grid;\n  grid-template-columns: 200px 1fr;\n}\n\naside {\n  padding: 24px 16px;\n  border-right: 1px solid #e5e7eb;\n}\n\naside ul {\n  list-style: none;\n  margin: 0 0 24px;\n  padding: 0;\n}\n\naside a {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 8px;\n  color: #111827;\n  text-decoration: none;\n}\n\nmain {\n  display: grid;\n  gap: 24px;\n  padding: 24px;\n}\n',
  'src/nav.ts': NAV,
  'src/Menu.tsx': MENU,
  'src/Page.tsx': PAGE,
  'src/colors.ts': "export const colors = {\n  line: '#e5e7eb',\n  blue: '#3b82f6',\n  green: '#10b981',\n  amber: '#f59e0b',\n} as const\n",
}
if (!fs.existsSync(site_ + '/node_modules')) {
  fs.rmSync(site_, { recursive: true, force: true })
  for (const [name, text] of Object.entries(FILES)) { fs.mkdirSync(path.dirname(path.join(site_, name)), { recursive: true }); fs.writeFileSync(path.join(site_, name), text) }
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: site_, stdio: 'inherit', timeout: 100_000 })
}
for (const [name, text] of Object.entries(FILES)) fs.writeFileSync(path.join(site_, name), text)
fs.rmSync(path.join(site_, '.tasweer'), { recursive: true, force: true })

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-dress-'))
const launch = mac
  ? { executablePath: path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app/Contents/MacOS/Tasweer`), args: [] }
  : { args: ['--no-sandbox', path.join(desktop, 'out/app')] }
const env = { ...process.env, TASWEER_HOME: home, TASWEER_USER_DATA: path.join(home, 'app'), TASWEER_OFFLINE: '1' }
const app = await _electron.launch({ ...launch, env, timeout: 60_000 })
const pid = app.process().pid

const CODES = { z: 6, v: 9, return: 36, escape: 53 }
const MODS = { mod: 'command down', shift: 'shift down', alt: 'option down' }
const X = { mod: 'ctrl', shift: 'shift', alt: 'alt', return: 'Return', escape: 'Escape' }
const system = (what) => run('osascript', '-e', `tell application "System Events" to ${what}`)
function press(keys) {
  const mods = keys.split('+'), key = mods.pop()
  if (mac) system(`key code ${CODES[key]}${mods.length ? ` using {${mods.map((m) => MODS[m]).join(', ')}}` : ''}`)
  else run('xdotool', 'key', [...mods, key].map((k) => X[k] ?? k).join('+'))
}
function click([x, y], how = 'left') {
  if (mac) return run(path.join(import.meta.dirname, 'click'), x, y, how)
  run('xdotool', 'mousemove', x, y)
  run('xdotool', 'click', 1)
}
const picture = (name) => { try { mac ? run('screencapture', '-x', path.join(out, name + '.png')) : run('import', '-window', 'root', path.join(out, name + '.png')) } catch (e) { console.log('no picture', e.message.split('\n')[0]) } }

async function until(what, check, time = 15_000) {
  const end = Date.now() + time
  let last
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch((e) => void (last = e))
    if (found) return found
    await wait(100)
  }
  throw new Error(`не дождались: ${what}${last ? ` (${last.message.split('\n')[0]})` : ''}`)
}
let bad = 0
async function step(name, act) {
  const from = Date.now()
  try {
    const said = await act()
    console.log(`ok    ${name}${said ? `: ${said}` : ''} [${((Date.now() - from) / 1000).toFixed(1)} с]`)
  } catch (e) {
    bad++
    console.log(`FAIL  ${name}: ${e.message.split('\n')[0]}`)
    picture(`fail-${bad}`)
  }
}
async function place(page, locator, dx = 0.5, dy = 0.5) {
  // What slides in is asked about when it stands.
  let box = null
  let calm = 0
  await until('место', async () => { const now = await locator.boundingBox({ timeout: 4000 }); calm = box && now && Math.abs(now.x - box.x) + Math.abs(now.y - box.y) < 1 ? calm + 1 : 0; box = now; return calm > 5 }, 8000)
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
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) }, site_)
  await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  const editor = await until('проект', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), 60_000)
  const site = editor.frameLocator('iframe[data-device]').first()
  await until('сайт', () => site.locator('main h1').first().isVisible(), 60_000)
  if (mac) system(`set frontmost of (first process whose unix id is ${pid}) to true`)
  await wait(1500)

  const bar = () => editor.evaluate(() => [...document.querySelectorAll('[data-quick]')].map((b) => [...b.querySelectorAll('button, input')].map((x) => (x.innerText || x.value || x.getAttribute('aria-label') || '').replace(/\s+/g, ' ')).join(' | ')).join(' || '))
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => [e.type, e.act, e.name].filter(Boolean).join(' ')))
  const says = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const read = (name) => fs.readFileSync(path.join(site_, name), 'utf8')
  const inBar = (name) => editor.locator('[data-quick]').getByRole('button', { name }).first()
  const pressOn = async (page, locator, ...at) => { await until('видно', () => locator.isVisible(), 6000); click(await place(page, locator, ...at)) }
  const lines = () => site.locator('aside ul').evaluateAll((all) => all.map((ul) => ul.innerText.replace(/\s+/g, ' ').trim()).join(' / '))
  const line = (name) => site.locator('aside li').filter({ hasText: name }).first()
  const drag = (from, to) => {
    if (mac) return run(path.join(import.meta.dirname, 'click'), ...from, 'drag', ...to)
    const moves = Array.from({ length: 12 }, (_, i) => ['mousemove', Math.round(from[0] + ((to[0] - from[0]) * (i + 1)) / 12), Math.round(from[1] + ((to[1] - from[1]) * (i + 1)) / 12), 'sleep', '0.03']).flat()
    run('xdotool', 'mousemove', ...from, 'sleep', '0.1', 'mousedown', 1, 'sleep', '0.05', ...moves, 'sleep', '0.4', 'mouseup', 1)
  }
  const START = 'Cars Gates Places / Bills Refunds'

  await step('правка включена', async () => {
    await pressOn(editor, site.locator('main h1'), 0.1)
    await wait(300)
    press('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
    await wait(700)
  })
  await step('слово в пункте меню выбирает весь пункт', async () => {
    await pressOn(editor, line('Gates').locator('span'))
    await until('пункт', async () => /Пункт «Gates»/.test(await bar()), 6000)
    await wait(400)
    picture('1-line')
    return bar()
  })
  for (const time of [1, 2, 3]) await step(`«Удалить» убирает один пункт, ⌘Z возвращает, раз ${time}`, async () => {
    if (!/Пункт «Gates»/.test(await bar())) { await pressOn(editor, line('Gates').locator('span')); await until('пункт', async () => /Пункт «Gates»/.test(await bar()), 6000) }
    const spot = await place(editor, inBar('Удалить'))
    const under = () => editor.evaluate(([x, y]) => { const all = document.elementsFromPoint(x - screenX, y - screenY); return all.slice(0, 2).map((e) => e.getAttribute('aria-label') ?? e.localName).join(' < ') }, spot).catch(() => '?')
    const before = await under()
    click(spot)
    const from = Date.now(), seen = []
    const note = (what) => { if (seen.at(-1)?.what !== what) seen.push({ at: Date.now() - from, what }) }
    try {
      await until('без пункта', async () => { note(`${(await says()) || '-'} · ${(await bar()).slice(0, 24) || 'ничего'} · ${(await edits()).join() || 'нет правок'}`); return (await lines()) === 'Cars Places / Bills Refunds' }, 6000)
    } catch (e) { throw new Error(`${e.message}; под курсором ${before}; ${seen.map(({ at, what }) => `${at}: ${what}`).join(' → ')}`) }
    press('mod+z')
    await until('снова на месте', async () => (await lines()) === START, 6000)
    if ((await edits()).length) throw new Error(`осталась правка: ${await edits()}`)
    return seen.map(({ at, what }) => `${at}: ${what}`).join(' → ')
  })
  await step('пункт перетаскивается за иконку в другую группу', async () => {
    const [from, to] = [await place(editor, line('Gates').locator('svg')), await place(editor, line('Bills'), 0.5, 0.9)]
    drag(from, to)
    await until('другая группа', async () => (await lines()) === 'Cars Places / Bills Gates Refunds', 8000)
    await until('выбран', async () => /Пункт «Gates»/.test(await bar()), 6000)
    await wait(500)
    picture('2-moved')
    return `${await lines()}; ${await edits()}`
  })
  await step('⌘Z возвращает его, повтор снова переносит', async () => {
    press('mod+z')
    await until('на месте', async () => (await lines()) === START, 6000)
    press('mod+shift+z')
    await until('снова там', async () => (await lines()) === 'Cars Places / Bills Gates Refunds', 6000)
  })
  const head = site.locator('th').nth(1)
  await step('у колонки есть свои настройки', async () => {
    await pressOn(editor, head)
    await until('колонка', async () => /Колонка «Income»/.test(await bar()), 6000)
    await pressOn(editor, inBar('Все свойства'))
    const section = editor.locator('[data-section=thing]')
    await until('настройки', () => section.isVisible(), 6000)
    await wait(600)
    picture('3-column')
    return (await section.innerText()).replace(/\n+/g, ' | ')
  })
  await step('выравнивание колонки меняется сразу', async () => {
    const was = await head.evaluate((e) => getComputedStyle(e).textAlign)
    await pressOn(editor, editor.locator('[data-section=thing] [aria-label="Справа"], [data-section=thing] [aria-label="По правому краю"]').first())
    await until('вид', async () => (await head.evaluate((e) => getComputedStyle(e).textAlign)) !== was, 6000)
    await wait(500)
    picture('4-aligned')
    return `${was} → ${await head.evaluate((e) => getComputedStyle(e).textAlign)}; ${await edits()}`
  })
  const column = site.locator('.recharts-bar-rectangle path').nth(1)
  const fill = () => column.evaluate((e) => getComputedStyle(e).fill)
  await step('цвет столбца графика', async () => {
    const was = await fill()
    await pressOn(editor, column)
    await until('столбцы', async () => /Цвет/.test(await bar()) && /Столб/.test(await bar()), 6000)
    await pressOn(editor, inBar('Цвет'))
    const blue = editor.locator('[data-slot=popover-content], [role=listbox]').getByText('Голубой', { exact: true }).or(editor.locator('[data-slot=popover-content], [role=listbox]').getByText('Синий', { exact: true })).first()
    await until('цвета', () => blue.isVisible(), 6000)
    await wait(300)
    picture('5-colours')
    click(await place(editor, blue))
    await until('новый цвет', async () => (await fill()) !== was, 6000)
    const seen = await fill()
    for (let i = 0; i < 20; i++) { if ((await fill()) === was) throw new Error('вернулся старый цвет'); await wait(100) }
    picture('6-chart')
    return `${was} → ${seen}; ${await bar()}; ${await edits()}`
  })
  await step('«Применить» пишет в файлы', async () => {
    const names = ['src/nav.ts', 'src/Page.tsx']
    if (names.some((name) => read(name) !== FILES[name])) throw new Error('файлы изменились раньше времени')
    press('escape'); await wait(300); press('escape'); await wait(300)
    await pressOn(editor, editor.getByRole('button', { name: /^Применить/ }).first())
    await until('записано', async () => names.every((name) => read(name) !== FILES[name]), 15_000)
    await wait(1200)
    picture('7-written')
    const nav = FILES['src/nav.ts'].replace("      { label: 'Gates', to: '#gates', icon: DoorOpen },\n", '').replace("icon: Banknote },\n", "icon: Banknote },\n      { label: 'Gates', to: '#gates', icon: DoorOpen },\n")
    if (read('src/nav.ts') !== nav) throw new Error(`меню записано иначе: ${read('src/nav.ts')}`)
    const was = new Set(FILES['src/Page.tsx'].split('\n'))
    return `${read('src/Page.tsx').split('\n').filter((l) => !was.has(l)).map((l) => l.trim()).join(' · ')} · ${await says()}`
  })
} catch (e) {
  bad++
  console.log('FAIL', e.message.split('\n')[0])
  picture('stop')
} finally {
  clearTimeout(LIMIT)
  await Promise.race([app.close(), wait(5000)]).catch(() => {})
  fs.rmSync(home, { recursive: true, force: true })
  console.log(bad ? `не прошло: ${bad}` : 'всё прошло')
  process.exit(bad ? 1 : 0)
}
