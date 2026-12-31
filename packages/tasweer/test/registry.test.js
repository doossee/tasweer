import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createServer } from 'vite'

const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-twice-')))
// Tests that run at the same time write to the list they share.
process.env.TASWEER_HOME = temp()
const { default: tasweer } = await import('../src/plugin.js')
const { portsFor, register, start } = await import('../src/registry.js')

test('проект, который уже открыт, второй раз не открывается', async () => {
  const root = temp()
  for (const file of ['vite.config.js', 'src/main.js']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), '')
  }
  let pid = 1
  const first = http.createServer((req, res) => res.end(JSON.stringify({ root, pid })))
  await new Promise((done) => first.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${first.address().port}/`
  register({ name: 'site', root, url })
  /** The plugin from the project's own config. */
  const serve = async () => {
    const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [tasweer()], server: { port: 0, host: '127.0.0.1' }, optimizeDeps: { noDiscovery: true } })
    await server.listen()
    const answer = await fetch(`http://127.0.0.1:${server.httpServer.address().port}/__tasweer/ping`)
    await server.close()
    return answer.status
  }
  try {
    const { code, stderr } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../bin/tasweer.js', import.meta.url)), root]).catch((error) => error)
    assert.deepEqual([code, stderr.trim().split('\n')[0]], [1, `Tasweer: проект уже открыт: ${url}__tasweer/`])
    assert.equal(await serve(), 404)
    // Vite starts anew in the same process while the server before it still answers.
    pid = process.pid
    assert.equal(await serve(), 200)
  } finally {
    first.close()
  }
})

test('у проекта каждый раз тот же порт, и он не достаётся другому проекту: по нему браузер хранит данные страниц', () => {
  const [shop, notes, fresh] = [temp(), temp(), temp()]
  const best = (root, count = 1) => {
    const all = portsFor(root, 5273)
    return Array.from({ length: count }, () => all.next().value)
  }
  register({ name: 'site', root: temp(), url: 'http://localhost:5274/' })
  assert.deepEqual(best(shop, 3), [5273, 5275, 5276])
  register({ name: 'shop', root: shop, url: 'http://localhost:5273/' })
  register({ name: 'notes', root: notes, url: 'http://localhost:5280/' })
  // The window of the Mac app writes this down for a project that has never been open.
  register({ name: 'fresh', root: fresh, url: 'http://localhost:5173/' })
  assert.deepEqual([best(shop), best(notes, 2), best(fresh)], [[5273], [5280, 5275], [5275]])
  // Two that have been at the same one before.
  register({ name: 'notes', root: notes, url: 'http://localhost:5273/' })
  assert.deepEqual([best(shop), best(notes)], [[5275], [5275]])
})

test('долгий запуск говорит, чем он занят, и ждёт столько, сколько сам попросил', async (t) => {
  const root = temp()
  // Stands in for the program that starts a project.
  const bin = path.join(root, 'start.mjs')
  fs.writeFileSync(bin, `
    process.send({ doing: 'Собирается приложение', patience: 60000 })
    setTimeout(() => process.send({ url: 'http://localhost:1/' }), 100)
    setInterval(() => {}, 1000)
  `)
  const steps = []
  const { child, ready } = start(root, { bin, onStep: (step) => steps.push(step) })
  t.after(() => child.kill())
  assert.equal(await ready, 'http://localhost:1/')
  assert.deepEqual(steps, ['Собирается приложение'])
  fs.writeFileSync(bin, "process.send({ doing: 'Собирается приложение', patience: 50 }); setInterval(() => {}, 1000)")
  await assert.rejects(start(root, { bin }).ready, /не запустился за минуту/)
})
