// Temporary: presses "Update" many times and records what keeps the app from quitting.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
const desktop = path.resolve(process.argv[2]), rounds = Number(process.argv[3])
const { _electron } = createRequire(path.join(desktop, 'package.json'))('playwright-core')
const out = path.resolve('diag-out'); fs.mkdirSync(out, { recursive: true })
const run = (f, ...a) => execFileSync(f, a, { encoding: 'utf8' }).trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const built = path.join(desktop, `out/Tasweer-darwin-${process.arch}/Tasweer.app`)
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tq-')))
function copy(to, as, change) {
  run('ditto', built, to)
  for (const k of ['CFBundleShortVersionString', 'CFBundleVersion']) run('plutil', '-replace', k, '-string', as, path.join(to, 'Contents/Info.plist'))
  const inside = path.join(to, 'Contents/Resources/app'), about = path.join(inside, 'package.json')
  fs.writeFileSync(about, JSON.stringify({ ...JSON.parse(fs.readFileSync(about, 'utf8')), version: as }))
  change(inside)
  spawnSync('codesign', ['--force', '--deep', '--sign', '-', to])
}
const probe = `
import { appendFileSync as __a } from 'node:fs'
const __n = (t) => { try { __a(process.env.TASWEER_HOME + '-probe.txt', Date.now() % 1e6 + ' ' + t + '\\n') } catch {} }
process.on('uncaughtExceptionMonitor', (e) => __n('UNCAUGHT ' + e.stack))
for (const e of ['before-quit', 'will-quit', 'quit', 'window-all-closed']) app.on(e, () => __n(e))
process.on('exit', () => __n('exit'))
`
const master = path.join(root, 'master.app'), broken = path.join(root, 'broken/Tasweer.app'), zip = path.join(root, 'b.zip')
copy(master, '0.0.1', (i) => { const f = path.join(i, 'src/main.js'), t = fs.readFileSync(f, 'utf8'); if (!t.includes('refresh(), 1500)')) throw new Error('no timer'); fs.writeFileSync(f, t.replace('refresh(), 1500)', 'refresh(), 5)') + probe) })
copy(broken, '99.0.0', (i) => fs.writeFileSync(path.join(i, 'src/main.js'), 'process.exit(1)\n'))
run('ditto', '-c', '-k', '--keepParent', broken, zip)
const digest = 'sha256:' + createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
const server = http.createServer((q, s) => q.url === '/latest' ? s.end(JSON.stringify({ tag_name: 'v99.0.0', assets: [{ name: `Tasweer-99.0.0-${process.arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`, digest, browser_download_url: `http://127.0.0.1:${server.address().port}/z` }] })) : fs.createReadStream(zip).pipe(s))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let hung = 0
for (let i = 0; i < rounds; i++) {
  const dir = path.join(root, 'r' + i), app = path.join(dir, 'Tasweer.app'), home = path.join(dir, 'home')
  fs.mkdirSync(dir); run('ditto', master, app)
  const a = await _electron.launch({ executablePath: path.join(app, 'Contents/MacOS/Tasweer'), args: [], env: { ...process.env, TASWEER_USER_DATA: path.join(dir, 'data'), TASWEER_HOME: home, TASWEER_FEED: `http://127.0.0.1:${server.address().port}/latest`, TASWEER_WAIT: '10' }, timeout: 60000 })
  let err = ''; a.process().stderr.on('data', (d) => (err += d))
  const pid = a.process().pid; let gone = false; a.process().on('exit', () => (gone = true))
  const w = await a.firstWindow()
  const b = w.getByRole('button', { name: 'Обновить' }); await b.waitFor({ timeout: 60000 })
  await w.screenshot()
  const t = Date.now(); await b.click().catch((e) => console.log('click:', e.message.split('\n')[0]))
  while (!gone && Date.now() - t < 11000) await wait(50)
  const probeText = fs.existsSync(home + '-probe.txt') ? fs.readFileSync(home + '-probe.txt', 'utf8') : ''
  console.log(`round ${i}: ${gone ? 'quit' : 'HUNG'} after ${Date.now() - t} ms; ${probeText.replace(/\n/g, ' | ').slice(0, 900)}`)
  if (!gone) {
    hung++
    spawnSync('sample', [String(pid), '2', '-file', path.join(out, `sample-${i}.txt`)])
    spawnSync('screencapture', ['-x', path.join(out, `screen-${i}.png`)])
    console.log(err.slice(-1500))
  }
  spawnSync('pkill', ['-9', '-f', root])
  await wait(300); fs.rmSync(dir, { recursive: true, force: true })
}
console.log(`hung ${hung} of ${rounds}`)
process.exit()
