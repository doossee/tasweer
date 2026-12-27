import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { isNewer, obstacle, pickRelease, Updater } from '../src/updater.js'

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-update-'))
const SUM = 'a'.repeat(64)
const release = (change = {}) => ({
  tag_name: 'v1.10.0',
  assets: ['apple-silicon', 'intel'].map((kind) => ({ name: `Tasweer-1.10.0-${kind}.zip`, digest: `sha256:${SUM}`, browser_download_url: `https://github.com/doossee/tasweer/releases/download/v1.10.0/Tasweer-1.10.0-${kind}.zip`, ...change })),
})

test('версии сравниваются по числам', () => {
  assert.ok(isNewer('1.10.0', '1.9.3'))
  assert.ok(isNewer('2.0.0', '1.9.3'))
  assert.ok(!isNewer('1.9.3', '1.9.3'))
  assert.ok(!isNewer('1.9.2', '1.9.3'))
  assert.ok(!isNewer('next', '1.9.3'))
})

test('берётся архив для своего процессора, только из нашего репозитория и с контрольной суммой', () => {
  assert.match(pickRelease(release(), 'arm64').url, /apple-silicon/)
  assert.match(pickRelease(release(), 'x64').url, /intel/)
  assert.equal(pickRelease(release({ digest: null }), 'arm64'), null)
  assert.equal(pickRelease(release({ browser_download_url: 'https://example.com/a.zip' }), 'arm64'), null)
})

test('образ .dmg рядом с архивами обновлению не мешает', () => {
  const both = release()
  both.assets = both.assets.flatMap((a) => [{ ...a, name: a.name.replace('.zip', '.dmg'), browser_download_url: a.browser_download_url.replace('.zip', '.dmg') }, a])
  assert.match(pickRelease(both, 'arm64').url, /apple-silicon\.zip$/)
  assert.match(pickRelease(both, 'x64').url, /intel\.zip$/)
})

test('из «Загрузок» приложение сначала переезжает', () => {
  assert.equal(obstacle('/private/var/folders/x/AppTranslocation/1/d/Tasweer.app'), 'move')
  assert.equal(obstacle('/nowhere/Tasweer.app'), 'manual')
  const dir = temp()
  fs.mkdirSync(path.join(dir, 'Tasweer.app'))
  assert.equal(obstacle(path.join(dir, 'Tasweer.app')), null)
})

test('подменённый архив не распаковывается', async () => {
  const dir = temp()
  const updater = new Updater({ version: '1.9.0', arch: 'arm64', dir, bundle: dir, changed() {}, fetch: async (url) => (url.endsWith('latest') ? Response.json(release()) : new Response('not it')) })
  assert.equal(await updater.check(), 'error')
  assert.equal(updater.offer, null)
  assert.deepEqual(fs.readdirSync(dir), ['log.txt'])
  assert.notEqual(createHash('sha256').update('not it').digest('hex'), SUM)
})

test('пока архив скачивается, видно сколько уже есть', async () => {
  const dir = temp()
  fs.mkdirSync(path.join(dir, 'Tasweer.app'))
  const seen = []
  const body = () => new ReadableStream({ start(c) { for (let i = 0; i < 4; i++) c.enqueue(new Uint8Array(25)); c.close() } })
  const updater = new Updater({ version: '1.9.0', arch: 'arm64', dir, bundle: path.join(dir, 'Tasweer.app'), changed: () => seen.push(updater.offer && updater.offer.percent), fetch: async (url) => (url.endsWith('latest') ? Response.json(release()) : new Response(body(), { headers: { 'content-length': '100' } })) })
  assert.equal(await updater.check(), 'error')
  assert.equal(seen.at(0), 0)
  assert.equal(seen.at(-1), null)
  assert.ok(seen.includes(99))
})

/** Runs swap.sh on made-up apps, where "open" is a script that does what the new version would. */
function swap(open) {
  const root = temp()
  const dir = path.join(root, 'update')
  const [app, fresh, bin] = [path.join(root, 'My Apps/Tasweer.app'), path.join(dir, 'new/Tasweer.app'), path.join(root, 'bin')]
  for (const [where, version] of [[app, 'old'], [fresh, 'new']]) {
    fs.mkdirSync(where, { recursive: true })
    fs.writeFileSync(path.join(where, 'version'), version)
  }
  fs.mkdirSync(bin)
  fs.writeFileSync(path.join(bin, 'open'), `#!/bin/sh\necho "$@" >> "${root}/opened"\n${open(dir)}\n`, { mode: 0o755 })
  return new Promise((resolve) =>
    execFile('/bin/sh', [path.join(import.meta.dirname, '../src/swap.sh'), '999999999', app, fresh, dir, '2.0.0', '--env', 'A=b'], { env: { PATH: `${bin}:${process.env.PATH}`, TASWEER_WAIT: '3' } }, (error) =>
      resolve({
        code: error?.code ?? 0,
        version: fs.readFileSync(path.join(app, 'version'), 'utf8'),
        opened: fs.readFileSync(path.join(root, 'opened'), 'utf8').trim().split('\n'),
        failed: fs.existsSync(path.join(dir, 'failed')),
        previous: fs.readdirSync(path.dirname(app)).length > 1,
        app,
      })
    )
  )
}

test('новая версия встаёт на место старой', async () => {
  const done = await swap((dir) => `touch "${dir}/started"`)
  assert.deepEqual(done, { code: 0, version: 'new', opened: [`--env A=b ${done.app}`], failed: false, previous: false, app: done.app })
})

test('если новая версия не запустилась, возвращается старая', async () => {
  const done = await swap(() => '')
  assert.equal(done.version, 'old')
  assert.equal(done.opened.length, 2)
  assert.ok(done.failed)
  assert.ok(!done.previous)
})
