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
const { register, start } = await import('../src/registry.js')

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
