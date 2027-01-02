// Lets an older copy of the packed app update itself on a real Mac: first to a release that does
// not start, after which the old version must be back, then to the one that was just built.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { _electron } from 'playwright-core'
import { prove } from '../src/updater.js'
import { signing } from './signing.js'

if (process.platform !== 'darwin') {
  console.log('    обновление проверяется только на Mac')
  process.exit()
}

const desktop = path.join(import.meta.dirname, '..')
const { version } = JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'))
const built = path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app`)
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-update-')))
const app = path.join(root, 'Apps/Tasweer.app')
const data = path.join(root, 'data')
const shots = path.join(desktop, 'out/smoke')
const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8' }).trim()
const versionOf = (bundle) => run('plutil', '-extract', 'CFBundleShortVersionString', 'raw', path.join(bundle, 'Contents/Info.plist'))

/** A copy of the app that says it is another version. */
function copy(to, as, change = () => {}, certificate = null) {
  run('ditto', built, to)
  for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) run('plutil', '-replace', key, '-string', as, path.join(to, 'Contents/Info.plist'))
  const inside = path.join(to, 'Contents/Resources/app')
  const about = path.join(inside, 'package.json')
  fs.writeFileSync(about, JSON.stringify({ ...JSON.parse(fs.readFileSync(about, 'utf8')), version: as }))
  change(inside)
  if (certificate) run('codesign', '--force', '--sign', certificate.identity, '--keychain', certificate.keychain, '--preserve-metadata=entitlements,flags', to)
  else run('codesign', '--force', '--deep', '--sign', '-', to)
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, check, time = 90_000) {
  const end = Date.now() + time
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch(() => null)
    if (found) return console.log(`ok  ${what}`), found
    await wait(250)
  }
  throw new Error(`Не дождались: ${what}`)
}
const running = () => run('ps', 'ax', '-o', 'command').split('\n').some((l) => l.startsWith(`${app}/Contents/MacOS/Tasweer`))
const quit = async () => {
  try {
    run('pkill', '-f', `${app}/Contents/MacOS/Tasweer`)
  } catch {}
  await until('приложение закрыто', () => !running(), 20_000)
}

let offered
const server = http.createServer((req, res) => {
  if (req.url !== '/latest') return fs.createReadStream(offered.zip).pipe(res)
  const name = `Tasweer-${offered.version}-${process.arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`
  const digest = `sha256:${createHash('sha256').update(fs.readFileSync(offered.zip)).digest('hex')}`
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ tag_name: `v${offered.version}`, assets: [{ name, digest, browser_download_url: `http://127.0.0.1:${server.address().port}/${name}` }] }))
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const env = { ...process.env, TASWEER_USER_DATA: data, TASWEER_HOME: path.join(root, 'home'), TASWEER_FEED: `http://127.0.0.1:${server.address().port}/latest`, TASWEER_WAIT: '75' }

/** Presses the button the way a person would. */
async function update(shot) {
  const started = await _electron.launch({ executablePath: path.join(app, 'Contents/MacOS/Tasweer'), args: [], env, timeout: 60_000 })
  await started.firstWindow()
  // The button stands in the list of projects, which is a page of its own.
  const window = await until('список проектов', () => started.windows().find((p) => p.url().includes('part=list')))
  const button = window.getByRole('button', { name: 'Обновить' })
  await until(`предлагается ${offered.version}`, () => button.isVisible())
  await window.screenshot({ path: path.join(shots, shot) })
  await button.click()
}

let failed = null
try {
  copy(app, '0.0.1')
  const broken = path.join(root, 'broken/Tasweer.app')
  copy(broken, '99.0.0', (inside) => fs.writeFileSync(path.join(inside, 'src/main.js'), 'process.exit(1)\n'))
  offered = { version: '99.0.0', zip: path.join(root, 'broken.zip') }
  run('ditto', '-c', '-k', '--keepParent', broken, offered.zip)
  await update('update-broken.png')
  await until('сломанная версия не осталась', () => fs.existsSync(path.join(data, 'update/failed')) && versionOf(app) === '0.0.1' && running())
  await quit()

  offered = { version, zip: path.join(desktop, `out/Tasweer-${version}-${process.arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`) }
  await update('update.png')
  await until(`приложение обновилось до ${version}`, () => versionOf(app) === version && fs.readFileSync(path.join(data, 'update/started'), 'utf8') === version && running())
  await until('прежняя версия убрана', () => fs.readdirSync(path.dirname(app)).join() === 'Tasweer.app')
  run('codesign', '--verify', '--deep', '--strict', app)
  console.log(`    метки macOS: ${run('xattr', app) || 'нет'}`)
  if (run('xattr', app).includes('quarantine')) throw new Error('macOS снова спросит разрешение на запуск')
  await quit()

  const certificate = await signing()
  if (certificate) {
    fs.rmSync(data, { recursive: true, force: true })
    fs.rmSync(app, { recursive: true })
    copy(app, '0.0.2', undefined, certificate)
    await prove(broken, app).then(
      () => { throw new Error('Подписанное приложение приняло версию без сертификата') },
      () => console.log('ok  версия без сертификата на место подписанной не встаёт')
    )
    await update('update-signed.png')
    await until(`подписанное приложение обновилось до ${version}`, () => versionOf(app) === version && running())
    await quit()
  }
} catch (error) {
  failed = error
  console.error(error)
}
try {
  console.log(fs.readFileSync(path.join(data, 'update/log.txt'), 'utf8'))
} catch {}
server.close()
try {
  run('pkill', '-9', '-f', root)
} catch {}
process.exit(failed ? 1 : 0)
