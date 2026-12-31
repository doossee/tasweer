// Temporary: a component of a library is changed right on the page, in the packed app, by a real mouse, and written to the files.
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

// A small project of its own, outside this one: antd, a theme, a stylesheet, thin components.
const site_ = process.env.SITE ?? path.join(fs.realpathSync(os.tmpdir()), 'trial-dress')
const FILES = {
  'package.json': JSON.stringify({ name: 'trial-dress', private: true, type: 'module', scripts: { dev: 'vite' }, dependencies: { antd: '^6.4.0', react: '^19.0.0', 'react-dom': '^19.0.0' }, devDependencies: { vite: '^8.0.0', '@vitejs/plugin-react': '^6.0.0', typescript: '^5.9.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' } }, null, 2) + '\n',
  'index.html': '<!doctype html>\n<html lang="en">\n  <head><meta charset="utf-8" /><title>Trial</title></head>\n  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>\n</html>\n',
  'vite.config.ts': "import react from '@vitejs/plugin-react'\nimport { defineConfig } from 'vite'\n\nexport default defineConfig({ plugins: [react()] })\n",
  'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true }, include: ['src'] }, null, 2) + '\n',
  'src/main.tsx': "import { ConfigProvider } from 'antd'\nimport { createRoot } from 'react-dom/client'\nimport { People } from './pages/People'\nimport './styles.css'\nimport { theme } from './theme'\n\ncreateRoot(document.getElementById('root')!).render(\n  <ConfigProvider theme={theme}>\n    <People />\n  </ConfigProvider>,\n)\n",
  'src/theme.ts': "import type { ThemeConfig } from 'antd'\n\nexport const theme: ThemeConfig = {\n  token: {\n    colorPrimary: '#2f6fed',\n    borderRadius: 8,\n  },\n  components: {\n    Button: {\n      controlHeight: 36,\n    },\n  },\n}\n",
  'src/styles.css': "body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n\n.search {\n  display: flex;\n  gap: 8px;\n  align-items: center;\n  width: 320px;\n}\n\nmain {\n  display: grid;\n  gap: 24px;\n  padding: 32px;\n}\n\n.tabs .ant-segmented-item {\n  color: #6b7280;\n  padding: 4px 8px;\n}\n\n.tabs .ant-segmented-item-selected {\n  color: #111827;\n}\n\n.tabs-fill .ant-segmented-item-selected {\n  background: #2f6fed;\n  color: #ffffff;\n}\n",
  'src/ui/Tabs.tsx': "import { Segmented } from 'antd'\n\nexport function Tabs({ variant = 'line', value, options, onChange }: { variant?: 'line' | 'fill'; value: string; options: string[]; onChange: (value: string) => void }) {\n  return <Segmented className={variant === 'fill' ? 'tabs tabs-fill' : 'tabs'} value={value} options={options} onChange={onChange} />\n}\n",
  'src/ui/Button.tsx': "import { Button as Base, type ButtonProps } from 'antd'\n\nexport function Button({ type = 'primary', ...props }: ButtonProps) {\n  return <Base type={type} {...props} />\n}\n",
  // It hands all that it is told on to the button, and has nothing of its own to change.
  'src/ui/Create.tsx': "import type { ButtonProps } from 'antd'\nimport { Button } from './Button'\n\nexport function Create(props: ButtonProps) {\n  return <Button size=\"large\" {...props} />\n}\n",
  // The field stands beside a word, and is told all that the component is.
  'src/ui/Search.tsx': "import { Input, type InputProps } from 'antd'\n\nexport function Search(props: InputProps) {\n  return (\n    <div className=\"search\">\n      <span>Find</span>\n      <Input {...props} />\n    </div>\n  )\n}\n",
  'src/pages/People.tsx': "import { Table } from 'antd'\nimport { useState } from 'react'\nimport { Button } from '../ui/Button'\nimport { Create } from '../ui/Create'\nimport { Search } from '../ui/Search'\nimport { Tabs } from '../ui/Tabs'\n\nconst people = [\n  { key: '1', name: 'Ada', mail: 'ada@example.com' },\n  { key: '2', name: 'Alan', mail: 'alan@example.com' },\n]\n\nexport function People() {\n  const [tab, setTab] = useState('Users')\n  return (\n    <main>\n      <h1>People</h1>\n      <Tabs value={tab} options={['Users', 'Roles']} onChange={setTab} />\n      <div>\n        <Create>Create</Create>\n        <Button>Export</Button>\n      </div>\n      <Search placeholder=\"Name\" />\n      <Search placeholder=\"Mail\" />\n      <Table dataSource={people} pagination={false} columns={[{ title: 'Name', dataIndex: 'name' }, { title: 'Mail', dataIndex: 'mail' }]} />\n    </main>\n  )\n}\n",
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

  const bar = () => editor.evaluate(() => document.querySelector('[data-quick]')?.innerText.replace(/\n+/g, ' | ') ?? '')
  const head = () => editor.evaluate(() => document.querySelector('[data-head]')?.innerText.replace(/\n+/g, ' | ') ?? '')
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, file: e.file })))
  const says = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const read = (name) => fs.readFileSync(path.join(site_, name), 'utf8')
  const inBar = (name) => editor.locator('[data-quick]').getByRole('button', { name }).first()
  const inMenu = (name) => editor.locator('[data-slot=popover-content]').getByRole('button', { name }).first()
  const style = (locator, what) => locator.evaluate((e, k) => getComputedStyle(e)[k], what)
  const pressOn = async (page, locator, ...at) => { await until('видно', () => locator.isVisible(), 6000); click(await place(page, locator, ...at)) }
  const roles = site.locator('.ant-segmented-item').nth(1), users = site.locator('.ant-segmented-item').first()
  const create = site.locator('main button').first()

  await step('правка включена', async () => {
    await pressOn(editor, site.locator('main h1'), 0.1)
    await wait(300)
    press('v')
    await until('правка', () => editor.locator('[data-overlay]').isVisible(), 5000)
    await wait(700)
  })
  await step('вкладка выбрана, у неё есть «Изменить вид»', async () => {
    await pressOn(editor, roles)
    await until('кнопка', () => inBar(/^Изменить вид/).isVisible(), 6000)
    picture('1-tab')
    return bar()
  })
  await step('компонент открылся на странице', async () => {
    await pressOn(editor, inBar(/^Изменить вид/))
    await until('название', async () => /Tabs/.test(await head()), 6000)
    await wait(600)
    picture('2-open')
    return `${await head()} · ${await bar()}`
  })
  const grey = await style(roles, 'color')
  await step('цвет вкладки меняется сразу и записан в файл стилей', async () => {
    await pressOn(editor, inBar('Цвет'))
    const area = editor.locator('[data-picker] [role=slider]').first()
    await until('цвета', () => area.isVisible(), 5000)
    picture('3-colours')
    click(await place(editor, area, 0.9, 0.3))
    const from = Date.now()
    await until('цвет на странице', async () => (await style(roles, 'color')) !== grey, 6000)
    const seen = Date.now() - from
    await until('правка', async () => (await edits()).length === 1, 6000)
    // It must not fall back while the code is on its way.
    for (let i = 0; i < 20; i++) { if ((await style(roles, 'color')) === grey) throw new Error('вернулся старый цвет'); await wait(100) }
    if ((await style(users, 'color')) === (await style(roles, 'color'))) throw new Error('изменилась и выбранная вкладка')
    return `${grey} → ${await style(roles, 'color')} за ${seen} мс; ${JSON.stringify(await edits())}`
  })
  await step('Esc возвращает на страницу', async () => {
    for (let i = 0; i < 4 && (await head()); i++) { press('escape'); await wait(500) }
    await until('закрыт', async () => !(await head()), 3000)
    if (!(await editor.locator('[data-overlay]').isVisible())) throw new Error('правка выключилась')
  })
  const round = await style(create, 'borderTopLeftRadius')
  await step('скругление кнопки записано в тему библиотеки', async () => {
    await pressOn(editor, create)
    await until('кнопка', () => inBar(/^Изменить вид/).isVisible(), 6000)
    if (!(await bar()).startsWith('Create')) throw new Error(`выбрано не то: ${await bar()}`)
    await pressOn(editor, inBar(/^Изменить вид/))
    await until('название', async () => /Button/.test(await head()), 6000)
    await pressOn(editor, inBar('Скругление'))
    await pressOn(editor, inMenu(/полное/))
    await until('вид', async () => (await style(create, 'borderTopLeftRadius')) !== round, 6000)
    await until('правка', async () => (await edits()).length === 2, 6000)
    await wait(1200)
    picture('4-round')
    return `${round} → ${await style(create, 'borderTopLeftRadius')}; ${JSON.stringify(await edits())}; ${await says()}`
  })
  await step('⌘Z возвращает кнопку, повтор снова меняет', async () => {
    press('escape'); await wait(400)
    press('mod+z')
    await until('как было', async () => (await style(create, 'borderTopLeftRadius')) === round && (await edits()).length === 1, 6000)
    press('mod+shift+z')
    await until('снова', async () => (await style(create, 'borderTopLeftRadius')) !== round && (await edits()).length === 2, 6000)
  })
  const cells = site.locator('[data-cell]')
  await step('все варианты вкладок стоят со словами этой страницы', async () => {
    // The bar of the button may lie over the tabs.
    for (let i = 0; i < 6 && ((await head()) || (await bar())); i++) { press('escape'); await wait(400) }
    await pressOn(editor, roles)
    await until('кнопка', () => inBar(/^Изменить вид/).isVisible(), 6000)
    await pressOn(editor, inBar(/^Изменить вид/))
    await until('название', async () => /Tabs/.test(await head()), 6000)
    await pressOn(editor, editor.locator('[data-head] [aria-label="Все варианты"]'))
    const from = Date.now()
    await until('образцы', async () => (await cells.count()) === 2 && (await cells.last().innerText()).includes('Roles'), 8000)
    const took = Date.now() - from
    await wait(600)
    picture('6-samples')
    return `${(await cells.allInnerTexts()).map((t) => t.replace(/\n+/g, ' ')).join(' | ')} за ${took} мс`
  })
  await step('часть одного образца меняется, другие нет', async () => {
    const [mine, other, beside] = [cells.last().locator('.ant-segmented-item-selected'), cells.first().locator('.ant-segmented-item-selected'), cells.last().locator('.ant-segmented-item').nth(1)]
    const was = await Promise.all([mine, other, beside].map((one) => style(one, 'color')))
    await pressOn(editor, mine)
    await until('полоска', async () => /Вкладка, выбранная/.test(await bar()), 6000)
    await pressOn(editor, inBar('Цвет'))
    const area = editor.locator('[data-picker] [role=slider]').first()
    await until('цвета', () => area.isVisible(), 5000)
    click(await place(editor, area, 0.6, 0.6))
    await until('цвет в образце', async () => (await style(mine, 'color')) !== was[0], 6000)
    await until('правка', async () => (await edits()).length === 3, 6000)
    await wait(1500)
    picture('7-sample')
    const now = await Promise.all([mine, other, beside].map((one) => style(one, 'color')))
    if (now[0] === was[0]) throw new Error('цвет вернулся')
    if (now[1] !== was[1] || now[2] !== was[2]) throw new Error(`изменились и другие: ${was} → ${now}`)
    return `${was[0]} → ${now[0]}; ${await bar()}`
  })
  await step('Esc: сначала все варианты целиком, потом страница', async () => {
    press('escape'); await wait(500)
    if (/Вкладка, выбранная/.test(await bar())) { press('escape'); await wait(500) }
    if ((await cells.count()) !== 2 || !(await head())) throw new Error('образцы закрылись раньше времени')
    press('escape')
    await until('страница', async () => (await cells.count()) === 0 && !(await head()), 5000)
    picture('8-page')
  })
  const field = site.locator('.search input').first()
  await step('поле внутри блока: выбрано само поле, и меняется оно', async () => {
    const [was, around] = await Promise.all([style(field, 'borderTopLeftRadius'), style(site.locator('.search').first(), 'borderTopLeftRadius')])
    await pressOn(editor, field, 0.7)
    await until('кнопка', () => inBar(/^Изменить вид/).isVisible(), 6000)
    if (!(await bar()).startsWith('Search')) throw new Error(`выбрано не то: ${await bar()}`)
    await pressOn(editor, inBar(/^Изменить вид/))
    await until('название', async () => /Search/.test(await head()), 6000)
    await until('поле', async () => /Поле|Input/.test(await bar()), 6000)
    const name = await bar()
    await pressOn(editor, inBar('Скругление'))
    await pressOn(editor, inMenu(/полное/))
    await until('вид', async () => (await style(field, 'borderTopLeftRadius')) !== was, 6000)
    await until('правка', async () => (await edits()).length === 4, 6000)
    await wait(1200)
    picture('9-field')
    if ((await style(site.locator('.search').first(), 'borderTopLeftRadius')) !== around) throw new Error('изменилась рамка вокруг поля')
    return `${name}: ${was} → ${await style(field, 'borderTopLeftRadius')}; ${JSON.stringify((await edits()).at(-1))}`
  })
  await step('«Применить» пишет в файлы', async () => {
    for (let i = 0; i < 4 && (await head()); i++) { press('escape'); await wait(400) }
    if (read('src/styles.css') !== FILES['src/styles.css'] || read('src/theme.ts') !== FILES['src/theme.ts']) throw new Error('файлы изменились раньше времени')
    await pressOn(editor, editor.getByRole('button', { name: /^Применить/ }).first())
    await until('записано', async () => read('src/styles.css') !== FILES['src/styles.css'] && read('src/theme.ts') !== FILES['src/theme.ts'], 15_000)
    await wait(1200)
    picture('5-written')
    const lines = (name) => { const was = new Set(FILES[name].split('\n')); return read(name).split('\n').filter((l) => !was.has(l)).map((l) => l.trim()).join(' ') }
    return `styles.css: ${lines('src/styles.css')} · theme.ts: ${lines('src/theme.ts')} · ${await says()}`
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
