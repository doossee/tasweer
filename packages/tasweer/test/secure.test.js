import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import http2 from 'node:http2'
import path from 'node:path'
import { test } from 'node:test'
import { createServer } from 'vite'
import { call, isRunning } from '../src/registry.js'
import tasweer from '../src/plugin.js'
import { temp } from './site.js'

/** What a browser gets: it speaks HTTP/2 with a site that has https. */
const asBrowser = (url) => {
  const line = http2.connect(url, { rejectUnauthorized: false })
  const ask = (address, { headers = {}, body } = {}) =>
    new Promise((done, fail) => {
      const asked = line.request({ ':path': address, ':method': body ? 'POST' : 'GET', ...headers })
      let [status, text] = [0, '']
      asked.on('response', (told) => (status = told[':status'])).on('error', fail)
      asked.setEncoding('utf8').on('data', (piece) => (text += piece)).on('end', () => done({ status, text }))
      asked.end(body)
    })
  return { ask, close: () => line.close() }
}

test('на сайте с https редактор открывается, правит и берёт данные с другого сервера', async (t) => {
  const root = temp('secure')
  const [key, cert] = ['key.pem', 'cert.pem'].map((name) => path.join(root, name))
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' })
  const far = http.createServer((req, res) => res.end(JSON.stringify({ path: req.url, host: req.headers.host })))
  await new Promise((done) => far.listen(0, '127.0.0.1', done))
  const there = `http://127.0.0.1:${far.address().port}`
  for (const [file, text] of Object.entries({
    'src/Page.tsx': 'export const Page = () => <h1 className="p-4">Чай</h1>\n',
    'package.json': '{"type":"module"}',
    'index.html': '<!doctype html><html><head></head><body><div id="root"></div></body></html>',
    'tasweer.json': JSON.stringify({ data: [{ url: there }] }),
  })) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  const server = await createServer({
    root, configFile: false, logLevel: 'silent', plugins: [tasweer({}, true)], optimizeDeps: { noDiscovery: true },
    server: { port: 0, host: '127.0.0.1', https: { key: fs.readFileSync(key), cert: fs.readFileSync(cert) } },
  })
  await server.listen()
  const url = `https://127.0.0.1:${server.httpServer.address().port}`
  const page = asBrowser(url)
  t.after(async () => {
    page.close()
    far.close()
    await server.close()
  })

  assert.equal((await page.ask('/__tasweer/ping')).status, 200)
  const said = (body, origin = url) => ({ headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })
  const model = JSON.parse((await page.ask('/__tasweer/model')).text)
  const [h1] = Object.values(model.elements)
  const edit = { type: 'text', id: h1.id, index: 0, value: 'Кофе' }
  assert.equal((await page.ask('/__tasweer/edit', said({ edit }, 'https://example.com'))).status, 403)
  assert.equal(JSON.parse((await page.ask('/__tasweer/edit', said({ edit }))).text).edits.length, 1)
  assert.match((await page.ask('/src/Page.tsx')).text, /Кофе/)

  assert.equal((await page.ask('/__tasweer/data', said({ url: there }))).status, 200)
  assert.deepEqual(JSON.parse((await page.ask('/api/teas?all')).text), { path: '/api/teas?all', host: new URL(there).host })
  // Others on this computer find it too, though nobody vouches for its certificate.
  assert.equal((await call(url, 'ping')).root, root)
  assert.equal(await isRunning({ root, url }, 3000), false)
})
