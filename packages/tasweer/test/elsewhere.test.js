import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { pictureFrom } from '../src/elsewhere.js'

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 0, 255, 254])
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h1" /></svg>'

/** Another site, with pictures and pages. */
async function shop(t) {
  const asked = []
  const server = http.createServer(({ url, headers }, res) => {
    asked.push([url, headers['user-agent']])
    if (url.startsWith('/closed')) return void res.writeHead(403).end('no')
    if (url === '/moved.jpg') return void res.writeHead(302, { location: '/photos/tea.jpg' }).end()
    if (url.startsWith('/item')) return void res.setHeader('content-type', 'text/html').end('<title>Tea</title>')
    if (url === '/data.json') return void res.setHeader('content-type', 'application/json').end('{}')
    // What it says of the kind need not be true.
    res.setHeader('content-type', 'application/octet-stream').end(url.includes('svg') ? SVG : url.includes('heic') ? Buffer.from('\0\0\0\x18ftypheic\0\0\0\0', 'latin1') : JPG)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const site = `http://127.0.0.1:${server.address().port}`
  return { asked, from: (paths, about) => pictureFrom({ urls: [paths].flat().map((p) => (/^\w+:/.test(p) ? p : site + p)), ...about }) }
}

test('картинка другой страницы приходит по своему адресу и под понятным именем', async (t) => {
  const { from, asked } = await shop(t)
  assert.deepEqual(await from('/photos/tea.jpg?w=2400', { alt: 'Чай', agent: 'Chrome' }), { name: 'tea.jpg', type: 'image/jpeg', data: JPG.toString('base64') })
  assert.deepEqual(asked, [['/photos/tea.jpg?w=2400', 'Chrome']])
  const named = async (...args) => (await from(...args)).name
  assert.equal(await named('/photos/%D0%A7%D0%B0%D0%B9%20%D1%81%20%D0%BC%D1%8F%D1%82%D0%BE%D0%B9.jpg'), 'Чай с мятой.jpg')
  // A site that makes pictures smaller on the way says which one it is among the settings.
  assert.equal(await named('/_next/image?url=%2Fphotos%2Fhero.png&w=640&q=75'), 'hero.jpg')
  assert.equal(await named('/photo-1509042239860-f550ce710b93?w=900&fit=max', { alt: 'Чашка кофе' }), 'Чашка кофе.jpg')
  assert.equal(await named('/1509042239860.jpg', { alt: '' }), 'картинка.jpg')
  assert.equal(await named('/moved.jpg'), 'moved.jpg')
  assert.deepEqual(Object.values(await from('/logo.svg')).slice(0, 2), ['logo.svg', 'image/svg+xml'])
  assert.deepEqual(Object.values(await from('/phone.heic')).slice(0, 2), ['phone.heic', 'image/heic'])
})

test('когда картинки по адресу нет, понятно почему', async (t) => {
  const { from, asked } = await shop(t)
  assert.equal((await from(['/closed/tea.jpg', '/photos/tea-small.jpg'])).name, 'tea-small.jpg')
  await assert.rejects(from(['/closed/tea.jpg', '/item/7']), /Сайт не отдал эту картинку/)
  await assert.rejects(from('/item/7'), /ссылка на страницу/)
  await assert.rejects(from('/data.json'), /Сайт не отдал/)
  for (const url of ['file:///etc/hosts', 'http://127.0.0.1:1/a.jpg', 'http://']) await assert.rejects(pictureFrom({ urls: [url] }), /Сайт не отдал/)
  await assert.rejects(pictureFrom({ urls: [] }), /Сайт не отдал/)
  assert.equal(asked.length, 6)
})
