import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { dress, frontOf, isForPage, standBefore, stateOf } from '../src/front.js'
import { STATE_TOLD } from '../src/states.js'

const HEAD = '<script>editor</script>'
/** A server with its own way to answer, and somebody before it. */
async function serve(t, own, before) {
  const server = http.createServer(own)
  standBefore(server, before)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const url = `http://127.0.0.1:${server.address().port}`
  return { server, url, get: (at = '/', headers = { accept: 'text/html' }) => fetch(url + at, { headers, redirect: 'manual' }) }
}
const dressed = (t, own, how) => serve(t, own, (req, res, next) => {
  dress(req, res, () => HEAD, how)
  next()
})

test('страница чужого сервера получает скрипты редактора в начало шапки', async (t) => {
  const pages = {
    '/plain': '<!doctype html><html><head><title>Чай</title></head><body>Чай</body></html>',
    '/attributes': '<!DOCTYPE html>\n<html lang="ru" data-a="x > y">\n<!-- <head> --><head data-b=">" class=x><meta charset="utf-8"></head><body></body></html>',
    '/none': '<!doctype html><html lang="ru"><title>Чай</title><body>Чай</body></html>',
    '/header': '<header>Чай</header>',
    '/mark': '\uFEFF<!doctype html>\n<head></head>',
    '/words': 'Чай',
  }
  const site = await dressed(t, (req, res) => {
    const text = pages[req.url]
    res.writeHead(200, { 'content-type': 'text/html', 'content-length': Buffer.byteLength(text), etag: '"1"', 'x-frame-options': 'DENY', 'content-security-policy': "script-src 'self'", 'x-own': 'yes' })
    res.end(text)
  })
  const got = {}
  for (const at of Object.keys(pages)) {
    const answer = await site.get(at)
    got[at] = await answer.text()
    const names = ['content-type', 'etag', 'x-frame-options', 'content-security-policy', 'cache-control', 'x-own']
    assert.deepEqual(names.map((name) => answer.headers.get(name)), ['text/html; charset=utf-8', null, null, null, 'no-store', 'yes'])
  }
  assert.deepEqual(got, {
    '/plain': pages['/plain'].replace('<head>', `<head>${HEAD}`),
    '/attributes': pages['/attributes'].replace('class=x>', `class=x>${HEAD}`),
    '/none': pages['/none'].replace('<title>', `${HEAD}<title>`),
    '/header': HEAD + pages['/header'],
    '/mark': `<!doctype html>\n<head>${HEAD}</head>`,
    '/words': HEAD + pages['/words'],
  })
})

test('страница, которая приходит по частям, идёт дальше так же, и буквы в ней целы', async (t) => {
  const whole = Buffer.from('<!doctype html><!-- чай --><html><head><title>Чайная</title></head><body>Зелёный чай</body></html>')
  const given = []
  const site = await dressed(t, async (req, res) => {
    res.setHeader('content-type', 'text/html;charset=utf-8')
    res.flushHeaders()
    // Some letters are cut in two.
    for (let i = 0; i < whole.length; i += 7) {
      await new Promise((done) => res.write(whole.subarray(i, i + 7), done))
      given.push(i)
    }
    res.end()
  })
  const answer = await site.get()
  assert.equal(answer.headers.get('content-type'), 'text/html;charset=utf-8')
  assert.equal(await answer.text(), whole.toString().replace('<head>', `<head>${HEAD}`))
  assert.equal(given.length, Math.ceil(whole.length / 7))
})

test('в конец страницы встаёт то, что зависит от неё целиком', async (t) => {
  const given = []
  const site = await dressed(t, (req, res) => {
    if (req.url === '/data') return res.setHeader('content-type', 'application/json').end('{}')
    res.writeHead(200, { 'content-type': 'text/html' })
    const words = Buffer.from('<html><head></head><body>Зелёный чай</body></html>')
    // In the middle of a letter.
    res.write(words.subarray(0, 32))
    setTimeout(() => res.end(words.subarray(32)), 5)
  }, { last: (html) => (given.push(html), '<i>конец</i>') })
  assert.equal(await (await site.get('/')).text(), `<html><head>${HEAD}</head><body>Зелёный чай</body></html><i>конец</i>`)
  assert.equal(await (await site.get('/data')).text(), '{}')
  assert.deepEqual(given, ['<html><head></head><body>Зелёный чай</body></html>'])
})

test('ответ сервера понимается во всех видах, а то, что не страница, остаётся собой', async (t) => {
  const site = await dressed(t, (req, res) => {
    const page = '<html><head></head></html>'
    if (req.url === '/pairs') return res.writeHead(201, 'Made', [['content-type', 'text/html'], ['set-cookie', 'a=1'], ['set-cookie', 'b=2']]).end(page)
    if (req.url === '/flat') return res.writeHead(200, ['content-type', 'text/html', 'x-own', 'yes']).end(page, 'utf8', () => {})
    if (req.url === '/json') return res.writeHead(200, { 'content-type': 'application/json', 'content-length': 2, etag: '"1"' }).end('{}')
    if (req.url === '/zip') return res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'x-own' }).end(page)
    res.setHeader('content-type', 'text/html')
    res.end(() => {})
  })
  const pairs = await site.get('/pairs')
  assert.deepEqual([pairs.status, pairs.statusText, pairs.headers.getSetCookie(), await pairs.text()], [201, 'Made', ['a=1', 'b=2'], `<html><head>${HEAD}</head></html>`])
  const flat = await site.get('/flat')
  assert.deepEqual([flat.headers.get('x-own'), await flat.text()], ['yes', `<html><head>${HEAD}</head></html>`])
  const json = await site.get('/json')
  assert.deepEqual([json.headers.get('content-length'), json.headers.get('etag'), await json.text()], ['2', '"1"', '{}'])
  assert.equal(await (await site.get('/zip')).text(), '<html><head></head></html>')
  assert.equal(await (await site.get('/empty')).text(), '')
})

test('вместо того, что не страница, можно уйти по другому адресу', async (t) => {
  const site = await dressed(t, (req, res) => res.writeHead(404, { 'content-type': 'text/plain', 'x-own': 'yes' }).end('Нет такой'), { instead: () => '?plain' })
  const answer = await site.get()
  assert.deepEqual([answer.status, answer.headers.get('location'), answer.headers.get('x-own'), await answer.text()], [302, '?plain', null, ''])
})

test('страница отличается от её частей и от запросов данных', () => {
  const asks = (headers) => isForPage({ headers })
  assert.deepEqual([asks({ 'sec-fetch-dest': 'iframe', accept: '*/*' }), asks({ 'sec-fetch-dest': 'document' }), asks({ accept: 'text/html,*/*' })], [true, true, true])
  assert.deepEqual([asks({ 'sec-fetch-dest': 'empty', accept: 'text/html' }), asks({ accept: '*/*' }), asks({})], [false, false, false])
})

test('редактор ждёт, пока сайт запустится заново, а сам сайт никого не ждёт', async (t) => {
  let source = null
  let edits = []
  const closed = []
  const deskOf = (name) => ({
    handle: (req, res, next) => (new URL(req.url, 'http://x').pathname.startsWith('/shop/__tasweer/') ? res.end(name) : next(req.url === '/shop/broken' ? new Error('Сломалось') : undefined)),
    dataSource: () => source,
    project: { get edits() { return edits } },
    close: () => closed.push(name),
  })
  const front = frontOf({ base: () => '/shop/', bare: (req) => (req.headers.bare = 'yes') })
  const site = await serve(t, (req, res) => {
    if (req.headers.accept !== 'text/html' || req.url === '/shop/__tasweer/stage?text') return res.writeHead(200, { 'content-type': 'text/plain' }).end('text')
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<html><head></head><body>${req.headers.bare ?? 'whole'}</body></html>`)
  }, front.handle)
  const page = async (headers) => (await site.get('/shop/', { accept: 'text/html', ...headers })).text()

  assert.equal(await page(), '<html><head></head><body>whole</body></html>')
  const asked = site.get('/shop/__tasweer/model')
  front.opened({ desk: deskOf('first'), head: () => '<i>head</i>', stage: () => '<i>stage</i>' })
  assert.equal(await (await asked).text(), 'first')
  assert.equal(await page(), '<html><head><i>head</i></head><body>whole</body></html>')
  assert.equal(await (await site.get('/shop/', { accept: 'application/json' })).text(), 'text')

  // Components are shown over a page of the site that the browser makes itself. When it is none, they stand alone.
  assert.equal(await (await site.get('/shop/__tasweer/stage')).text(), '<html><head><i>stage</i></head><body>yes</body></html>')
  assert.equal((await site.get('/shop/__tasweer/stage?text')).headers.get('location'), '?plain')
  assert.equal(await (await site.get('/shop/__tasweer/stage?plain')).text(), 'first')
  const broken = await site.get('/shop/broken')
  assert.deepEqual([broken.status, await broken.text()], [500, 'Сломалось'])

  // Other data than the site has can only be given in the browser.
  const { port } = new URL((await site.get('/shop/')).url)
  assert.match(await page({ cookie: `a=b; tasweer-state-${port}=empty` }), /yes/)
  assert.match(await page({ cookie: `a=b; tasweer-state-${port}=` }), /whole/)
  assert.match(await page({ cookie: `tasweer-state-${port}=empty`, 'sec-fetch-dest': 'document' }), /whole/)
  assert.match(await page({ cookie: 'tasweer-state-1=empty; tasweer-state=empty' }), /whole/, 'это состояние другого сайта')
  edits = [{ file: 'src/Page.vue' }]
  assert.match(await page(), /whole/)
  edits = [{ file: 'locales/ru.json' }]
  assert.match(await page(), /yes/)
  edits = []
  source = { url: 'https://example.com' }
  assert.match(await page(), /yes/)

  front.closed()
  assert.deepEqual(closed, ['first'])
  const again = site.get('/shop/__tasweer/model')
  assert.match(await page(), /whole/)
  front.opened({ desk: deskOf('second'), head: () => '', stage: () => '' })
  assert.equal(await (await again).text(), 'second')
})

test('сайт, который уступил место другому, уходит один, и второй остаётся открытым', async (t) => {
  const closed = []
  const told = (name) => ({ desk: { handle: (req, res, next) => (req.url.startsWith('/__tasweer/') ? res.end(name) : next()), dataSource: () => null, project: { edits: [] }, close: () => closed.push(name) }, head: () => '' })
  const front = frontOf({ base: () => '/' })
  const site = await serve(t, (req, res) => res.end('site'), front.handle)
  const [first, second] = [told('первый'), told('второй')]
  front.opened(first)
  // The framework starts itself anew and lets the old one go only after that.
  front.opened(second)
  front.closed(first)
  assert.deepEqual(closed, ['первый'])
  assert.equal(await (await site.get('/__tasweer/model')).text(), 'второй')
  front.closed(second)
  assert.deepEqual(closed, ['первый', 'второй'])
  assert.equal(await (await site.get('/')).text(), 'site')
})

test('состояние страницы узнаётся по её же порту, и на сайте с https тоже', () => {
  const cookie = 'a=1; tasweer-state-5173=empty'
  const asked = (headers) => stateOf({ headers: { cookie, ...headers } })
  assert.deepEqual(
    [{ host: 'localhost:5173' }, { ':authority': 'localhost:5173' }, { host: 'localhost:5173', 'sec-fetch-dest': 'iframe' }].map(asked),
    ['empty', 'empty', 'empty']
  )
  // A window of the site is as always, and another site has its own cookie.
  assert.deepEqual([{ host: 'localhost:5174' }, { host: 'localhost:5173', 'sec-fetch-dest': 'document' }].map(asked), [null, null])
  assert.equal(asked({ host: 'localhost:5174', 'sec-fetch-dest': 'empty', [STATE_TOLD]: 'error' }), 'error')
})

test('об образцах компонентов не спрашивают сайт, который делает страницы не через Vite', async (t) => {
  const told = { desk: { handle: (req, res, next) => next(), dataSource: () => null, project: { edits: [] }, close() {} }, head: () => '' }
  const asked = async (how) => {
    const front = frontOf({ base: () => '/shop/', ...how })
    const site = await serve(t, (req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('a whole page'), front.handle)
    front.opened(told)
    const answer = await site.get('/shop/@id/__x00__virtual:tasweer-samples', { accept: '*/*' })
    return [answer.status, answer.headers.get('content-type'), await answer.text()]
  }
  assert.deepEqual(await asked({ hasSamples: false }), [200, 'text/javascript', ''])
  assert.deepEqual(await asked(), [200, 'text/html', 'a whole page'])
})
