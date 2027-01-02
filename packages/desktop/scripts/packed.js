// What the checks of the packed app have in common: the app is started the way a person would start it,
// on a computer that knows nothing of it yet.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron } from 'playwright-core'

const desktop = path.join(import.meta.dirname, '..')
const shots = path.join(desktop, 'out/smoke')
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-smoke-'))
fs.mkdirSync(shots, { recursive: true })

/** The program of the packed app on a Mac. */
export const program = path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app/Contents/MacOS/Tasweer`)

// The app itself on a Mac; elsewhere the same files run by the Electron from node_modules.
const launch =
  process.platform === 'darwin'
    ? { executablePath: program, args: [] }
    : { args: ['--no-sandbox', path.join(desktop, 'out/app')] }
// Finder gives an app next to nothing, so neither does this.
const env = { HOME: os.homedir(), USER: os.userInfo().username, SHELL: process.env.SHELL ?? '/bin/bash', PATH: '/usr/bin:/bin', TMPDIR: os.tmpdir(), TASWEER_HOME: home, TASWEER_USER_DATA: path.join(home, 'app') }
if (process.env.DISPLAY) Object.assign(env, { DISPLAY: process.env.DISPLAY, XAUTHORITY: process.env.XAUTHORITY ?? '' })

export const wait = (ms) => new Promise((done) => setTimeout(done, ms))
export async function until(what, check, time = 60_000) {
  const end = Date.now() + time
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch(() => null)
    if (found) return console.log(`ok  ${what}`), found
    await wait(250)
  }
  throw new Error(`Не дождались: ${what}`)
}

/** The servers that work for the projects, each by its number and its command, together with what they have started themselves. */
const running = () => execSync('ps ax -o pid,command', { maxBuffer: 1e8 }).toString().split('\n').filter((l) => /^\s*\d+ \S*(node|Tasweer|electron)\S* .*bin\/tasweer\.js|flutter_tools\.snapshot|frontend_server/.test(l))
const before = new Set(running())
export const servers = () => running().filter((l) => !before.has(l))

export const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`) })

/**
 * Starts the app, goes through the steps and quits it.
 * @param {(seen: { app: any, window: any, list: any, open(folder: string): Promise<void>, editor(time?: number): Promise<any> }) => Promise<void>} steps
 */
export async function check(steps) {
  const app = await _electron.launch({ ...launch, env, timeout: 60_000 })
  let failed = null
  await app.firstWindow()
  /** The window shows two pages of its own: one under everything, and the list of projects over the editor. */
  const own = (part) => until(`страница ${part}`, () => app.windows().find((p) => p.url().includes(`part=${part}`)))
  const window = await own('window')
  const list = await own('list')
  /** Picks a folder the way a person does, in the dialog of the system. */
  const open = async (folder) => {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, folder)
    await window.getByRole('button', { name: 'Открыть проект' }).last().click()
  }
  const editor = (time) => until('проект запустился', () => app.windows().find((p) => new URL(p.url()).pathname.endsWith('/__tasweer/')), time)
  try {
    await steps({ app, window, list, open, editor })
  } catch (error) {
    failed = error
    for (const [i, page] of app.windows().entries()) await shot(page, `failed-${i}`).catch(() => {})
    console.error(await window.locator('main').innerText().catch(() => ''))
  }
  await app.evaluate(({ app }) => app.quit()).catch(() => {})
  await until('серверы остановлены', () => servers().length === 0, 10_000).catch((error) => (failed ??= error))
  if (failed) console.error(failed)
  return failed ? 1 : 0
}
