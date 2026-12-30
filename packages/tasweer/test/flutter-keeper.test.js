import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { answerTo, greetingIn, keep } from '../src/flutter/keeper.js'
import { PageSocket } from '../src/flutter/socket.js'

const script = (version, socket = 'ws://127.0.0.1:1/$dwdsSseHandler') =>
  `  window.$dwdsInitialized = true;\n    window.$dartAppId = "app1==";\nwindow.$dwdsVersion = "${version}";\nwindow.$dwdsDevHandlerPath = "${socket}";\nwindow.$dartEntrypointPath = "main_module.bootstrap.js";\n`

test('первая страница приложения представляется инструменту Flutter так, как этого ждёт его версия', () => {
  const said = (version) => JSON.parse(greetingIn(script(version)).hello())
  for (const version of ['26.2.5', '27.1.2', '28.0.0']) {
    const [name, about] = said(version)
    assert.deepEqual([name, about.appId, about.entrypointPath], ['ConnectRequest', 'app1==', 'main_module.bootstrap.js'])
    assert.match(about.instanceId, /^[\da-f-]{36}$/)
  }
  assert.equal(greetingIn(script('26.2.5')).socket, 'ws://127.0.0.1:1/$dwdsSseHandler')
  assert.deepEqual(said('25.1.0+2').filter((_, i) => i !== 4), ['ConnectRequest', 'appId', 'app1==', 'instanceId', 'entrypointPath', 'main_module.bootstrap.js'])
  assert.equal(greetingIn('// another page'), null)

  assert.equal(answerTo('["HotReloadRequest","id","7"]'), '["HotReloadResponse","id","7","success",true]')
  assert.equal(answerTo('["HotReloadRequest",{"id":"7"}]'), '["HotReloadResponse",{"id":"7","success":true}]')
  assert.equal(answerTo('["ServiceExtensionRequest",{"id":"8","method":"ext.flutter.reassemble"}]'), '["ServiceExtensionResponse",{"id":"8","success":true,"result":{}}]')
  assert.equal(answerTo('["RunRequest"]'), null)
  assert.equal(answerTo('{"id":1}'), null)
})

/** Stands for the tool. `meet` is asked each time a page says something. */
async function tool(t, meet) {
  const pages = []
  const server = http.createServer((req, res) => res.end(req.url === '/main_module.bootstrap.js' ? script('28.0.0', `ws://127.0.0.1:${server.address().port}/$dwdsSseHandler`) : ''))
  server.on('upgrade', (req, socket, head) => {
    const page = { heard: [], isOver: false }
    pages.push(page)
    page.end = new PageSocket(req, socket, head, { heard: (message) => (page.heard.push(JSON.parse(message)), meet(page)), ended: () => (page.isOver = true) })
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => (server.closeAllConnections(), server.close(), pages.forEach((page) => page.end.socket.destroy())))
  return { address: `http://127.0.0.1:${server.address().port}`, pages }
}
const until = async (is) => {
  for (let i = 0; i < 300 && !is(); i++) await new Promise((done) => setTimeout(done, 10))
  assert.ok(is())
}

test('страницы людей ждут, пока инструмент Flutter не примет первую, и она остаётся с ним до конца', async (t) => {
  let isOpen = true
  let isMet = false
  const { address, pages } = await tool(t, (page) => {
    if (page.heard.length > 1) return
    setTimeout(() => ((isMet = true), page.end.say('["RunRequest",{}]')), 50)
  })
  await keep(address, () => isOpen)
  assert.ok(isMet)
  assert.equal(pages[0].heard[0][0], 'ConnectRequest')
  pages[0].end.say('["HotReloadRequest",{"id":"7"}]')
  await until(() => pages[0].heard.length > 1)
  assert.deepEqual(pages[0].heard[1], ['HotReloadResponse', { id: '7', success: true }])
  // A line that breaks is taken up again, by a page that is another one for the tool.
  pages[0].end.close()
  await until(() => pages[1]?.heard.length)
  assert.notEqual(pages[1].heard[0][1].instanceId, pages[0].heard[0][1].instanceId)
  isOpen = false
  pages[1].end.close()
  await until(() => pages[1].isOver)
})

test('инструмент, которому такая страница не нужна, приложение не задерживает', async (t) => {
  const silent = await tool(t, () => {})
  await keep(silent.address, () => true, 60)
  await until(() => silent.pages[0].isOver)
  // One that sends the page away hears nothing of it again.
  const closed = await tool(t, (page) => page.end.close())
  await keep(closed.address, () => true)
  await new Promise((done) => setTimeout(done, 1200))
  assert.deepEqual([silent.pages.length, closed.pages.length], [1, 1])
  const gone = http.createServer((_, res) => res.end(script('28.0.0')))
  await new Promise((done) => gone.listen(0, '127.0.0.1', done))
  t.after(() => gone.close())
  await keep(`http://127.0.0.1:${gone.address().port}`, () => true)
})
