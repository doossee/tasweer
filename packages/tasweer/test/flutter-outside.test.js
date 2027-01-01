import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { forBrowser } from '../src/flutter/browser.js'
import { goOut, OUT } from '../src/flutter/outside.js'
import { lacks, stuck, unmade, wrongIn } from '../src/flutter/troubles.js'

const HEAD = 'x-tasweer-out'
const pack = (data) => encodeURIComponent(JSON.stringify(data))

/** A server on this computer. */
async function serve(t, handler) {
  const server = http.createServer(handler)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close(() => {}) && server.closeAllConnections())
  return server.address().port
}
/** The server of an app that has never heard of browsers, and the way of the page to it. */
async function outside(t, answer) {
  const heard = []
  const port = await serve(t, async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    heard.push({ method: req.method, url: req.url, headers: req.headers, body })
    answer(req, res, body)
  })
  const own = await serve(t, (req, res) => goOut(req, res, { by: 'Dart/3.12 (dart:io)' }))
  /** What `fetch` of the page does with a request of the app: see app/phone.js. */
  const ask = async (url, { method = 'GET', headers = [], stays, body, more = {} } = {}) => {
    const isPlain = /^(GET|HEAD)$/.test(method) && !body
    const res = await fetch(`http://127.0.0.1:${own}${OUT}${encodeURIComponent(url)}`, { method: isPlain ? method : 'POST', headers: { [HEAD]: pack({ method, headers, stays }), ...more }, body })
    const told = res.headers.get(HEAD)
    return { status: res.status, headers: res.headers, told: told && JSON.parse(decodeURIComponent(told)), text: () => res.text() }
  }
  return { at: `http://127.0.0.1:${port}`, port, own, heard, ask }
}

test('сервер приложения слышит то же, что и от телефона, а приложение – всё, что он ответил', async (t) => {
  const { at, heard, ask } = await outside(t, (req, res, body) => res.writeHead(422, 'No way', [['Set-Cookie', 'a=1'], ['Set-Cookie', 'b=2'], ['Content-Type', 'application/json']].flat()).end(body))
  const said = await ask(`${at}/api/visits?day=1`, { method: 'PUT', headers: [['Authorization', 'Bearer 1'], ['cookie', 'a=1']], body: '{"a":1}' })
  const [{ method, url, headers, body }] = heard
  assert.deepEqual([method, url, body], ['PUT', '/api/visits?day=1', '{"a":1}'])
  // Nothing that a browser adds: neither where it is from nor what it can read.
  assert.deepEqual(Object.keys(headers).filter((name) => !/^(host|connection|content-length|content-type)$/.test(name)).sort(), ['accept-encoding', 'authorization', 'cookie', 'user-agent'])
  assert.equal(headers['user-agent'], 'Dart/3.12 (dart:io)')
  assert.deepEqual([said.status, said.told.status, said.told.said, said.told.url], [422, 422, 'No way', `${at}/api/visits?day=1`])
  assert.deepEqual(said.told.headers.filter(([name]) => name === 'set-cookie'), [['set-cookie', 'a=1'], ['set-cookie', 'b=2']])
  // A cookie of that server is not to become one of the editor.
  assert.equal(said.headers.get('set-cookie'), null)
  assert.equal(await said.text(), '{"a":1}')
})

test('по чужому адресу из ответа запрос идёт сам, а пропуск туда не попадает', async (t) => {
  const { at, port, heard, ask } = await outside(t, (req, res) => {
    if (req.url === '/old') return res.writeHead(302, { location: '/new' }).end()
    if (req.url === '/away') return res.writeHead(307, { location: `http://localhost:${port}/new` }).end()
    if (req.url === '/round') return res.writeHead(302, { location: '/round' }).end()
    if (req.url === '/made') return res.writeHead(303, { location: '/new' }).end()
    res.end('ok')
  })
  const headers = [['authorization', 'Bearer 1'], ['x-own', '1']]
  const old = await ask(`${at}/old`, { headers })
  assert.deepEqual([old.told.status, old.told.url, await old.text()], [200, `${at}/new`, 'ok'])
  assert.equal(heard.at(-1).headers.authorization, 'Bearer 1')
  const away = await ask(`${at}/away`, { headers })
  assert.equal(away.told.url, `http://localhost:${port}/new`)
  assert.deepEqual([heard.at(-1).headers.authorization, heard.at(-1).headers['x-own']], [undefined, '1'])
  // The way of `dart:io`: what is sent goes only where a server says that it is there to be read.
  const posted = await ask(`${at}/made`, { method: 'POST', body: 'a' })
  assert.deepEqual([posted.told.status, heard.at(-1).method, heard.at(-1).url, heard.at(-1).body], [200, 'GET', '/new', ''])
  const refused = await ask(`${at}/old`, { method: 'POST', body: 'a' })
  assert.deepEqual([refused.status, refused.told.status, refused.told.headers.find(([name]) => name === 'location')[1]], [200, 302, '/new'])
  const stays = await ask(`${at}/old`, { stays: true })
  assert.deepEqual([stays.status, stays.told.status], [200, 302])
  assert.equal((await ask(`${at}/round`)).told.failed, 'too many addresses')
})

test('то, что уже есть у браузера, второй раз не передаётся, а ответ «не изменилось» для самого приложения до него доходит', async (t) => {
  const { at, heard, ask } = await outside(t, (req, res) => (req.headers['if-none-match'] === '"1"' ? res.writeHead(304, { etag: '"1"' }).end() : res.writeHead(200, { etag: '"1"' }).end('photo')))
  const first = await ask(`${at}/a.png`)
  // The server has not said how long it is good.
  assert.deepEqual([first.headers.get('cache-control'), first.headers.get('etag'), first.headers.get('vary')], ['no-cache', '"1"', HEAD])
  const again = await ask(`${at}/a.png`, { more: { 'if-none-match': '"1"' } })
  assert.deepEqual([again.status, again.told, heard.at(-1).headers['if-none-match']], [304, null, '"1"'])
  const own = await ask(`${at}/a.png`, { headers: [['If-None-Match', '"1"']] })
  assert.deepEqual([own.status, own.told.status], [200, 304])
})

test('компьютер, который эмулятор Android зовёт 10.0.2.2, – это этот компьютер', async (t) => {
  const { port, own, heard, ask } = await outside(t, (req, res) => res.end('ok'))
  const said = await ask(`http://10.0.2.2:${port}/api`)
  assert.deepEqual([said.told.url, heard[0].headers.host], [`http://10.0.2.2:${port}/api`, `10.0.2.2:${port}`])
  const near = async (to) => (await fetch(`http://127.0.0.1:${own}${OUT}?to=${encodeURIComponent(to)}`)).json()
  assert.deepEqual([await near(`http://10.0.2.2:${port}`), await near('http://127.0.0.1:1')], [true, false])
})

test('когда сервер не отвечает, приложение узнаёт об этом, а запрос не уходит дважды', async (t) => {
  const { at, heard, ask } = await outside(t, (req, res) => res.destroy())
  const said = await ask(`${at}/api`, { method: 'POST', body: 'a' })
  assert.deepEqual([said.status, said.told.failed, heard.length], [502, 'ECONNRESET', 1])
  await assert.rejects(said.text())
  assert.equal((await ask('http://127.0.0.1:1/')).told.failed, 'ECONNREFUSED')
})

test('другой сайт в браузере не может ходить через редактор', async (t) => {
  const { at, own, heard } = await outside(t, (req, res) => res.end('ok'))
  const ask = async (headers, url = at) => (await fetch(`http://127.0.0.1:${own}${OUT}${encodeURIComponent(url)}`, { headers })).status
  assert.deepEqual([await ask({}), await ask({ [HEAD]: pack({ method: 'GET', headers: [] }), 'sec-fetch-site': 'cross-site' }), await ask({ [HEAD]: '%' }), await ask({ [HEAD]: pack({ method: 'GET', headers: [] }) }, 'file:///etc/passwd')], [403, 403, 400, 400])
  assert.equal(heard.length, 0)
})

test('длинные номера из сгенерированного кода становятся такими, какие есть и у браузера', () => {
  const cases = [
    ['const id = 6130210378454846384;', 'const id = 6130210378454846464;'],
    ['const a = 0xFFFFFFFFFFFFFFFF, b = -9223372036854775808;', 'const a = 9223372036854774784, b = -9223372036854775808;'],
    ['const a = 9_007_199_254_740_993;', 'const a = 9007199254740992;'],
    // Words and notes stay, and so does what a browser has.
    ["final a = '6130210378454846384'; // 6130210378454846384", null],
    ['const a = 9007199254740992, b = 1.0000000000000002;', null],
    ['const a = 6130210378454846384', 'const a = 6130210378454846464'],
    ["const a = 6130210378454846384, b = '", null],
  ]
  for (const [code, after] of cases) assert.equal(forBrowser(code), after ?? code)
})

test('почему приложение не собирается, сказано словами, которые помогают', () => {
  const said = (text) => unmade(text)
  assert.match(said('Error detected in pubspec.yaml:\nNo file or variants found for asset: .env.\n').text, /^в проекте нет файла \.env\. Он назван в pubspec\.yaml.+ключи.+у разработчиков\.$/)
  assert.match(said('Error: unable to locate asset entry in pubspec.yaml: "assets/fonts/Gilroy.ttf".').text, /^в проекте нет файла assets\/fonts\/Gilroy\.ttf\..+собирается\. Попросите/)
  assert.deepEqual(said("lib/user.dart:1:6: Error: Error when reading 'lib/user.g.dart': No such file or directory\npart 'user.g.dart';").code, 'generate')
  assert.match(said("lib/main.dart:1:8: Error: Error when reading 'lib/config/secrets.dart': No such file or directory").text, /нет файла lib\/config\/secrets\.dart\. Его подключает код.+ключи/)
  assert.deepEqual(said("lib/main.dart:1:8: Error: Couldn't resolve the package 'dio' in 'package:dio/dio.dart'.").code, 'install')
  assert.deepEqual(said("Flutter failed to read file at '/shop/.tasweer/flutter/.dart_tool/package_graph.json'. The file or directory could not be found.").code, 'install')
  assert.match(said("/root/.pub-cache/hosted/pub.dev/sqlite3-3.9.4/lib/src/ffi/api.dart:4:8: Error: Dart library 'dart:ffi' is not available on this platform.").text, /^пакет sqlite3 работает только на телефоне/)
  assert.equal(said("lib/main.dart:7:3: Error: Expected ';' after this."), null)
})

test('чего не хватает приложению, которое уже открыто, сказано вместе с тем, что делать', () => {
  const said = (text, pubspec = '') => lacks(text, (name) => name === 'here', pubspec)
  const missing = (name) => `lib/main.dart:2:8: Error: Not found: 'package:${name}/${name}.dart'\nimport 'package:${name}/${name}.dart';`
  assert.equal(said(missing('dio')), 'Код берёт пакет dio, а в pubspec.yaml его нет. Выполните flutter pub add dio в папке проекта, и приложение соберётся само.')
  assert.equal(said(missing('dio'), 'dependencies:\n  dio: ^5.0.0\n'), 'Пакет dio не установлен. Выполните flutter pub get в папке проекта, и приложение соберётся само.')
  // The package is there, and only a file of it is not.
  assert.equal(said(missing('here')), null)
  assert.equal(said('Error detected in pubspec.yaml:\nNo file or variants found for asset: assets/menu.json.\n'), 'В pubspec.yaml назван файл assets/menu.json, а в проекте его нет. Когда он появится, приложение соберётся само.')
  assert.equal(said('Error: unable to locate asset entry in pubspec.yaml: "assets/fonts/Menu.ttf".'), 'В pubspec.yaml назван файл assets/fonts/Menu.ttf, а в проекте его нет. Когда он появится, приложение соберётся само.')
  assert.equal(said('Error detected in pubspec.yaml:\nNo file or variants found for asset: assets/a.png.\nThis asset was included from package here.'), null)
  assert.match(said("../.dart_tool/flutter_build/1/web_plugin_registrant.dart:12:3: Error: Undefined name 'TillWeb'."), /по-другому\. Откройте проект заново\.$/)
  assert.equal(said("lib/main.dart:7:3: Error: Expected ';' after this."), null)
  assert.equal(wrongIn('Error detected in pubspec.yaml:\n\nAssets entry had unexpected shape. Got int instead.\nMore.'), 'Assets entry had unexpected shape. Got int instead.')
  assert.equal(wrongIn('Error detected while parsing pubspec.yaml:\nFormatException: x'), 'FormatException: x')
  assert.equal(wrongIn("lib/main.dart:7:3: Error: Expected ';' after this."), null)
})

test('Claude знает, где остановился запуск, и не слышит того, чего нет', () => {
  const ended = stuck({ state: 'failed', problem: 'Bad state: no key', files: ['lib/main.dart:12', 'lib/a.dart:3'], said: ['Жду'] }, true)
  assert.match(ended.text, /останавливается до первого экрана/)
  for (const part of ['Ошибка: Bad state: no key', 'lib/main.dart:12, lib/a.dart:3', 'до этого:\nЖду', 'только для телефона']) assert.ok(ended.details.includes(part), part)
  const waits = stuck({ state: 'waits', problem: null, files: [], said: [] }, false)
  assert.match(waits.text, /чего-то ждёт/)
  assert.doesNotMatch(waits.details, /Ошибка|Место в коде|консоль|только для телефона|не собираются|очистит/)
  assert.match(stuck({ state: 'failed', hasPast: true }, true).details, /лежит то, что оно тогда сохранило[^]*очистит их одной кнопкой/)
  assert.match(stuck({ state: 'waits' }, true, ['firebase_auth_web', 'firebase_messaging_web']).details, /не собираются, и здесь приложение идёт без них: firebase_auth_web, firebase_messaging_web\./)
})
