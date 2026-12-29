// Temporary: two clones of one branch change the same thing, in the app that is built.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3] ?? 'trial-out')
const demo = path.join(desktop, '../../apps/demo')
const CASE = process.argv[4] ?? '1'
const site_ = path.join(desktop, `../../apps/trial-site${CASE}`)
fs.rmSync(site_, { recursive: true, force: true })
fs.cpSync(demo, site_, { recursive: true, filter: (from) => !/node_modules|\.tasweer/.test(from) })
const PAGE = (title, lead, tail = '</main>') => `import { Button } from "@/components/ui/button"

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-semibold">${title}</h1>
      <p className="text-sm">${lead}</p>
      <Button>Save</Button>
    ${tail}
  )
}
`
const page_ = '/src/pages/HomePage.tsx'
fs.writeFileSync(site_ + page_, PAGE('Payments', 'All payments of today'))
fs.writeFileSync(site_ + '/.gitignore', 'node_modules\n.tasweer\ndist\n')
const LIMIT = setTimeout(() => { console.log('FAIL слишком долго'); process.exit(2) }, 105_000)
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-two-'))
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Maria', '-c', 'user.email=maria@example.com', '-c', 'commit.gpgSign=false', ...a], { cwd, encoding: 'utf8' }).trim()
const [remote, other] = [home + '/remote.git', home + '/other']
git(home, 'init', '-q', '--bare', '-b', 'main', remote)
git(site_, 'init', '-q', '-b', 'main')
git(site_, 'config', 'user.name', 'Me')
git(site_, 'config', 'user.email', 'me@example.com')
git(site_, 'add', '-A')
git(site_, 'commit', '-qm', 'start')
git(site_, 'remote', 'add', 'origin', remote)
git(site_, 'push', '-qu', 'origin', 'main')
if (CASE === '4') git(site_, 'checkout', '-qb', 'feat/cards', '--track', 'origin/main')
git(home, 'clone', '-q', remote, other)
const theirs = (text, message) => { git(other, 'pull', '-q'); fs.writeFileSync(other + page_, text); git(other, 'commit', '-qam', message); git(other, 'push', '-q') }

const { _electron } = createRequire(path.join(desktop, 'package.json'))('playwright-core')
const mac = process.platform === 'darwin'
fs.mkdirSync(out, { recursive: true })
const run = (f, ...a) => execFileSync(f, a.map(String), { encoding: 'utf8', timeout: 20_000 }).trim()
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const launch = mac
  ? { executablePath: path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app/Contents/MacOS/Tasweer`), args: [] }
  : { args: ['--no-sandbox', path.join(desktop, 'out/app')] }
const env = { ...process.env, TASWEER_HOME: home + '/data', TASWEER_USER_DATA: path.join(home, 'app'), TASWEER_OFFLINE: '1' }
const app = await _electron.launch({ ...launch, env, timeout: 60_000 })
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
  await wait(800)
  const title = () => site.locator('main h1').first().innerText()
  const head = () => git(site_, 'rev-parse', 'HEAD')
  const file = () => fs.readFileSync(site_ + page_, 'utf8')
  const edits = () => editor.evaluate(async () => (await (await fetch('/__tasweer/model')).json()).edits.map((e) => ({ type: e.type, value: e.value, stale: e.stale })))
  const toast = () => editor.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map((e) => e.innerText.replace(/\n+/g, ' / ')).filter(Boolean).join(' || '))
  const toastButton = (name) => editor.locator('[role=status], [role=alert]').getByRole('button', { name }).last()
  await step('правлю заголовок', async () => {
    const h1 = site.locator('main h1').first()
    await editor.keyboard.press('v')
    await h1.dblclick({ force: true })
    await wait(500)
    await editor.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a')
    await editor.keyboard.type('My payments')
    await editor.keyboard.press('Enter')
    await until('правка', async () => (await edits()).length === 1, 6000)
    return await title()
  })
  const was = { head: head(), file: file() }
  const openMenu = async () => {
    await editor.locator('header button, [data-top] button').filter({ hasText: CASE === '4' ? 'feat/cards' : 'main' }).first().click()
    await until('меню ветки', () => editor.locator('[data-branch]').isVisible(), 4000)
  }
  if (CASE === '1') {
  theirs(PAGE('Payments of Maria', 'All payments of this week'), 'other words')
  await step('«Обновить» открывает выбор', async () => {
    await openMenu()
    await until('новое есть', () => editor.locator('[data-branch]').getByRole('button', { name: 'Обновить' }).isVisible(), 8000)
    await editor.locator('[data-branch]').getByRole('button', { name: 'Обновить' }).click()
    await until('выбор', () => editor.locator('[data-choice]').isVisible(), 10_000)
    await wait(500)
    picture('1-choice')
    if (head() !== was.head || file() !== was.file) throw new Error('папка уже другая')
    return (await editor.locator('[data-choice]').innerText()).replace(/\n+/g, ' / ').slice(0, 300)
  })
  await step('вариант коллеги виден на сайте сразу', async () => {
    await editor.locator('[data-choice]').getByText('Payments of Maria').first().click()
    await until('на сайте', async () => (await title()) === 'Payments of Maria', 6000)
    picture('2-theirs')
    if (file() !== was.file) throw new Error('файл уже другой')
  })
  await step('выбираю своё и обновляю ветку', async () => {
    await editor.locator('[data-choice]').getByText('My payments').first().click()
    await until('на сайте', async () => (await title()) === 'My payments', 6000)
    await editor.getByRole('button', { name: 'Обновить ветку' }).click()
    await until('ветка новая', () => head() === git(other, 'rev-parse', 'HEAD'), 10_000)
    await wait(1200)
    picture('3-updated')
    if (!file().includes('Payments of Maria') || !file().includes('this week')) throw new Error('в файле не то: ' + file())
    if ((await title()) !== 'My payments') throw new Error('на сайте ' + (await title()))
    const lead = await site.locator('main p').first().innerText()
    return `${await title()} / ${lead} | ${JSON.stringify(await edits())} | ${await toast()}`
  })
  await step('«Вернуть как было»', async () => {
    await toastButton('Вернуть как было').click()
    await until('прежняя ветка', () => head() === was.head, 10_000)
    await wait(1000)
    picture('4-back')
    if (file() !== was.file) throw new Error('файл не тот')
    return `${await title()} / ${await site.locator('main p').first().innerText()} | ${JSON.stringify(await edits())} | ${git(site_, 'status', '--short') || 'чисто'}`
  })
  }
  if (CASE === '3') {
  const panel = () => editor.evaluate(() => (document.querySelector('[data-dock], aside:last-of-type') ?? document.body).innerText.replace(/\n+/g, ' / ').slice(0, 900))
  const body = () => editor.evaluate(() => document.body.innerText)
  const send = async (n) => {
    if (!(await editor.getByRole('heading', { name: /Отправка на проверку/ }).isVisible().catch(() => false))) {
      await editor.getByRole('button', { name: /^Применить/ }).first().click()
      await wait(400)
      await editor.getByText('Отправить на проверку').first().click()
    }
    await wait(800)
    picture(`7-send-${n}`)
    const go = editor.getByRole('button', { name: /^Отправить/ }).last()
    await until('можно отправлять', async () => (await go.isVisible()) && (await go.isEnabled()), 45_000)
    await wait(300)
    picture(`8-ready-${n}`)
    const label = await go.innerText()
    await go.click()
    await until('отправлено', async () => /Отправлены на проверку|Ветка на сервере|Не вышло отправить/.test(await body()), 25_000)
    await wait(700)
    picture(`9-sent-${n}`)
    return label
  }
  const branch = () => git(other, 'ls-remote', '--heads', 'origin').split('\n').map((l) => l.split('refs/heads/')[1]).find((name) => name !== 'main')
  const merges = () => { git(other, 'fetch', '-q', 'origin'); try { git(other, 'merge', '--no-commit', '--no-ff', 'origin/' + branch()); const text = fs.readFileSync(other + page_, 'utf8'); git(other, 'merge', '--abort'); return text.match(/<h1[^>]*>(.*?)<\/h1>/)[1] } catch (e) { git(other, 'merge', '--abort'); return 'не сливается' } }
  await step('отправляю на проверку', async () => {
    const label = await send(1)
    return `${label}; ветка ${branch()}; сливается: ${merges()}`
  })
  await step('коллега меняет то же место, и запрос отстал', async () => {
    theirs(PAGE('Payments of Maria', 'All payments of this week'), 'other words')
    if (merges() !== 'не сливается') throw new Error('сливается: ' + merges())
    await openMenu()
    const said = await until('совет обновить', async () => (await body()).match(/В main изменили те же места[^\n]*/)?.[0], 12_000)
    await wait(300)
    picture('10-behind')
    await editor.keyboard.press('Escape')
    await wait(400)
    return said
  })
  await step('обновляю ветку и выбираю своё', async () => {
    await editor.locator('[data-sent]').getByRole('button', { name: 'Обновить ветку' }).click({ timeout: 4000 })
    await until('выбор', () => editor.locator('[data-choice]').isVisible(), 10_000)
    await wait(500)
    picture('11-choice')
    await editor.locator('[data-choice]').getByText('My payments').first().click()
    await wait(500)
    await editor.getByRole('button', { name: 'Обновить ветку' }).last().click()
    await until('ветка новая', () => head() === git(other, 'rev-parse', 'origin/main'), 10_000)
    await wait(1500)
    picture('12-updated')
    return `${await title()} | ${JSON.stringify(await edits())}`
  })
  await step('отправляю ещё раз, и запрос снова сливается', async () => {
    const label = await send(2)
    return `${label}; сливается: ${merges()}; коммиты: ${git(other, 'log', '--oneline', 'origin/main..origin/' + branch()).split('\n').join(', ')}`
  })
  }
  if (CASE === '4') {
  const panel = () => editor.evaluate(() => (document.querySelector('[data-dock], aside:last-of-type') ?? document.body).innerText.replace(/\n+/g, ' / ').slice(0, 900))
  const body = () => editor.evaluate(() => document.body.innerText)
  const send = async (n) => {
    if (!(await editor.getByRole('heading', { name: /Отправка на проверку/ }).isVisible().catch(() => false))) {
      await editor.getByRole('button', { name: /^Применить/ }).first().click()
      await wait(400)
      await editor.getByText('Отправить на проверку').first().click()
    }
    await wait(800)
    picture(`7-send-${n}`)
    const go = editor.getByRole('button', { name: /^Отправить/ }).last()
    await until('можно отправлять', async () => (await go.isVisible()) && (await go.isEnabled()), 45_000)
    await wait(300)
    picture(`8-ready-${n}`)
    const label = await go.innerText()
    await go.click()
    await until('отправлено', async () => /Отправлены на проверку|Ветка на сервере|Не вышло отправить/.test(await body()), 25_000)
    await wait(700)
    picture(`9-sent-${n}`)
    return label
  }
  const branch = () => 'feat/cards'
  const merges = () => { git(other, 'fetch', '-q', 'origin'); try { git(other, 'merge', '--no-commit', '--no-ff', 'origin/' + branch()); const text = fs.readFileSync(other + page_, 'utf8'); git(other, 'merge', '--abort'); return text.match(/<h1[^>]*>(.*?)<\/h1>/)[1] } catch (e) { git(other, 'merge', '--abort'); return 'не сливается' } }
  await step('отправляю на проверку', async () => {
    const label = await send(1)
    return `${label}; ветка ${branch()}; сливается: ${merges()}`
  })
  await step('коллега меняет то же место, и запрос отстал', async () => {
    theirs(PAGE('Payments of Maria', 'All payments of this week'), 'other words')
    if (merges() !== 'не сливается') throw new Error('сливается: ' + merges())
    await openMenu()
    const said = await until('совет обновить', async () => (await body()).match(/В main изменили те же места[^\n]*/)?.[0], 12_000)
    await wait(300)
    picture('10-behind')
    await editor.keyboard.press('Escape')
    await wait(400)
    return said
  })
  await step('новое из main приходит в ветку задачи', async () => {
    await editor.locator('[data-sent]').getByRole('button', { name: 'Взять новое из main' }).click({ timeout: 4000 })
    await until('выбор', () => editor.locator('[data-choice]').isVisible(), 10_000)
    await wait(500)
    picture('11-choice')
    await editor.locator('[data-choice]').getByText('My payments').first().click()
    await wait(500)
    await editor.getByRole('button', { name: 'Взять новое из main' }).last().click()
    await until('новое в ветке', () => { try { git(site_, 'merge-base', '--is-ancestor', 'origin/main', 'HEAD'); return true } catch { return false } }, 10_000)
    await wait(1500)
    picture('12-updated')
    return `${await title()} | ветка ${git(site_, 'branch', '--show-current')} | ${JSON.stringify(await edits())} | ${git(site_, 'status', '--short') || 'чисто'} | ${await toast()}`
  })
  await step('ветка отправляется ещё раз без новых правок', async () => {
    const again = editor.getByRole('button', { name: 'Отправить ещё раз' }).first()
    await until('кнопка', () => again.isVisible(), 5000)
    await again.click()
    await wait(700)
    const go = editor.getByRole('button', { name: /^Отправить/ }).last()
    await until('можно отправлять', async () => (await go.isVisible()) && (await go.isEnabled()), 45_000)
    picture('13-again')
    await go.click()
    await until('сливается', () => merges() === 'My payments', 25_000)
    await wait(700)
    picture('14-sent')
    return `сливается: ${merges()}; коммиты: ${git(other, 'log', '--oneline', 'origin/main..origin/feat/cards').split('\n').join(', ')}`
  })
  await step('запрос приняли', async () => {
    git(other, 'fetch', '-q', 'origin')
    git(other, 'merge', '-q', '--no-edit', 'origin/feat/cards')
    git(other, 'push', '-q', 'origin', 'main')
    await wait(15_500)
    await openMenu()
    const said = await until('приняты', async () => (await body()).match(/Правки приняты в main|Приняты в main[^\n]*/)?.[0], 9_000).catch(async (e) => {
      const at = await editor.evaluate(async () => { const m = await (await fetch('/__tasweer/model')).json(); return JSON.stringify([m.git, m.sessions.map((s) => s.sent)]) })
      throw new Error(e.message + ' ' + at + ' refs ' + git(site_, 'for-each-ref', '--format=%(refname:short) %(objectname:short)').replace(/\n/g, ', ') + ' there ' + git(other, 'ls-remote', 'origin').replace(/\n/g, ', '))
    })
    await wait(400)
    picture('15-merged')
    return said
  })
  }
  if (CASE === '5') {
  const header = () => editor.evaluate(() => (document.querySelector('header')?.innerText ?? '').replace(/\n+/g, ' / '))
  await step('пока окно не впереди, коллега отправил новое; вернулись, и об этом уже сказано', async () => {
    // Playwright keeps every page as if it had the focus.
    const cdp = await editor.context().newCDPSession(editor)
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false })
    const before = await header()
    if (mac) run('osascript', '-e', 'tell application "Finder" to activate')
    else await app.evaluate(({ BrowserWindow }) => { globalThis.firstOne = BrowserWindow.getAllWindows()[0]; globalThis.lastOne = new BrowserWindow({ width: 300, height: 200, x: 0, y: 0 }); globalThis.lastOne.loadURL('data:text/html,<input autofocus>'); globalThis.lastOne.focus() })
    await until('не впереди', async () => !(await editor.evaluate(() => document.hasFocus())), 6000)
    theirs(PAGE('Payments', 'All payments of this week'), 'Weekly payments')
    await wait(3000)
    const away = await header()
    if (mac) run('osascript', '-e', `tell application "System Events" to set frontmost of (first process whose unix id is ${app.process().pid}) to true`)
    else { await app.evaluate(() => { globalThis.lastOne.destroy(); globalThis.firstOne.focus() }); await wait(300); run('xdotool', 'mousemove', 800, 650, 'click', 1) }
    const start = Date.now()
    for (let i = 0; i < 6; i++) { await wait(700); console.log('  ', i, 'впереди:', await editor.evaluate(() => document.hasFocus()), JSON.stringify(await editor.evaluate(async () => { const { git } = await (await fetch('/__tasweer/model')).json(); return { server: git.server, fresh: git.fresh, upstream: git.upstream } })), await header()) }
    await until('новое видно', async () => (await header()) !== away, 10_000)
    const took = Date.now() - start
    await wait(500)
    picture('1-news')
    return `${before} → ${away} → ${await header()} за ${took} мс`
  })
  }
  if (CASE === '2') {
  theirs(PAGE('Payments', 'Half of a page', '<section>\n    </main>'), 'broken')
  await step('страница коллеги с ошибкой: ветка обновляется, сайт говорит, где ошибка', async () => {
    await openMenu()
    await until('новое есть', () => editor.locator('[data-branch]').getByRole('button', { name: 'Обновить' }).isVisible(), 8000)
    await editor.locator('[data-branch]').getByRole('button', { name: 'Обновить' }).click()
    await until('ветка новая', () => head() === git(other, 'rev-parse', 'HEAD') || editor.locator('[data-choice]').isVisible(), 10_000)
    if (await editor.locator('[data-choice]').isVisible()) await editor.getByRole('button', { name: 'Обновить ветку' }).click()
    await until('ветка новая', () => head() === git(other, 'rev-parse', 'HEAD'), 10_000)
    const note = await until('сообщение', async () => (await editor.locator('body').innerText()).match(/После обновления страница сломалась[^\n]*/)?.[0], 8000)
    await wait(600)
    picture('5-broken')
    return `${note} | ${JSON.stringify(await edits())}`
  })
  await step('и отсюда можно вернуться', async () => {
    await editor.getByRole('button', { name: 'Вернуть как было' }).last().click()
    await until('прежняя ветка', () => head() === was.head, 10_000)
    await until('сайт снова есть', async () => (await title()) === 'My payments', 10_000)
    await wait(600)
    picture('6-back-again')
    return `${await title()} | ${JSON.stringify(await edits())} | ${git(site_, 'status', '--short') || 'чисто'}`
  })
  }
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
