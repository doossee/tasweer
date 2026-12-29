import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { plainSite, readHead, restOf, routesOf, setHead, siteOf, spokenSite } from '../src/head.js'
import { open } from './site.js'

const VITE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Vite + React + TS</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`
/** Somebody has written this one by hand, in a way of their own. */
const OWN = `<!DOCTYPE html><html><head>
\t<meta charset=utf-8>
\t<!-- <title>Old</title> -->
\t<title>
\t  Shop &mdash; best
\t</title>
\t<meta content='Best shop' name=description>
\t<meta property="og:title" content="Shop — best">
\t<meta name="twitter:title" content="Other words">
\t<meta property="og:description" content="Best shop">
\t<meta property="og:image" content="https://shop.uz/a/og.png">
\t<meta property="og:image:width" content="1200">
\t<meta property="og:url" content="https://shop.uz/a/">
\t<link rel="canonical" href="https://shop.uz/a">
\t<link rel="icon" href="/favicon.ico" sizes="32x32">
\t<link rel="icon" href="/icon.svg" type="image/svg+xml" media="(prefers-color-scheme: light)">
\t<link rel="apple-touch-icon" sizes="180x180" href="/apple.png">
\t<script>if (a < b) document.write("<title>no</title><div>")</script>
</head><body><svg><title>Inside</title></svg></body></html>`
/** Lines that one text has and the other does not. */
const turn = (before, after) => {
  const [a, b] = [before.split('\n'), after.split('\n')]
  return [...a.filter((l) => !b.includes(l)).map((l) => `-${l.trim()}`), ...b.filter((l) => !a.includes(l)).map((l) => `+${l.trim()}`)]
}

test('название, описание, значок и картинка читаются из любой шапки страницы', () => {
  const { link, ...said } = readHead(VITE)
  assert.deepEqual(said, { title: 'Vite + React + TS', description: '', lang: 'en', icon: '/vite.svg', image: null, site: null, phone: false, fixed: [] })
  assert.deepEqual(link, { title: null, description: null })
  // A drawing goes before an icon for one size, and words of a link are told only when they are others.
  assert.deepEqual(readHead(OWN), { title: 'Shop — best', description: 'Best shop', lang: '', link: { title: null, description: null }, icon: '/icon.svg', image: 'https://shop.uz/a/og.png', site: 'https://shop.uz/a/', phone: true, fixed: [] })
  assert.deepEqual(readHead(OWN.replace('og:title" content="Shop — best"', 'og:title" content="Скидки"')).link, { title: 'Скидки', description: null })
  assert.deepEqual(readHead(VITE.replace('Vite + React + TS', '%VITE_NAME% | <%= shop %>')).fixed, ['title'])
  assert.deepEqual(readHead('<p>Нет шапки</p>').title, '')
})

test('правка шапки остаётся в том виде, в каком написан файл', () => {
  const said = (html, ...edits) => edits.reduce((text, edit) => setHead(text, edit), html)
  assert.deepEqual(turn(VITE, said(VITE, { name: 'title', value: 'Кофе & чай <3 &copy;' }, { name: 'description', value: 'В "старом" дворе' }, { name: 'lang', value: 'ru' })), [
    '-<html lang="en">',
    '-<title>Vite + React + TS</title>',
    '+<html lang="ru">',
    '+<title>Кофе & чай &lt;3 &amp;copy;</title>',
    '+<meta name="description" content="В &quot;старом&quot; дворе" />',
  ])
  // The same words of a link go along, and others stay. With another icon there is only one, and what a picture was like is not true of the next.
  assert.deepEqual(
    turn(OWN, said(OWN, { name: 'title', value: 'Магазин' }, { name: 'description', value: "Луч'ший" }, { name: 'icon', value: '/favicon.png', touch: '/apple-2.png' }, { name: 'image', value: '/new.jpg', site: 'https://new.uz', was: '/og.png', wasSite: 'https://shop.uz/a' })),
    [
      '-<title>',
      '-Shop &mdash; best',
      '-</title>',
      `-<meta content='Best shop' name=description>`,
      '-<meta property="og:title" content="Shop — best">',
      '-<meta property="og:description" content="Best shop">',
      '-<meta property="og:image" content="https://shop.uz/a/og.png">',
      '-<meta property="og:image:width" content="1200">',
      '-<meta property="og:url" content="https://shop.uz/a/">',
      '-<link rel="canonical" href="https://shop.uz/a">',
      '-<link rel="icon" href="/favicon.ico" sizes="32x32">',
      '-<link rel="icon" href="/icon.svg" type="image/svg+xml" media="(prefers-color-scheme: light)">',
      '-<link rel="apple-touch-icon" sizes="180x180" href="/apple.png">',
      '+<title>Магазин</title>',
      `+<meta content='Луч&#39;ший' name=description>`,
      '+<meta property="og:title" content="Магазин">',
      `+<meta property="og:description" content="Луч'ший">`,
      '+<meta property="og:image" content="https://new.uz/new.jpg">',
      '+<meta property="og:url" content="https://new.uz/">',
      '+<link rel="canonical" href="https://new.uz">',
      '+<link rel="icon" href="/favicon.png">',
      '+<link rel="apple-touch-icon" href="/apple-2.png">',
    ]
  )
  assert.equal(said('<html>\n<head>\n</head>\n</html>', { name: 'title', value: 'Да' }), '<html>\n<head>\n  <title>Да</title>\n</head>\n</html>')
  assert.equal(said('<head><meta charset="utf-8" /><title>А</title></head>', { name: 'icon', value: '/a.svg' }), '<head><meta charset="utf-8" /><link rel="icon" type="image/svg+xml" href="/a.svg" /><title>А</title></head>')
  assert.throws(() => setHead('<p>Нет шапки</p>', { name: 'title', value: 'Да' }), /нет места/)
  // Nothing of this makes another page of it, and everything else does.
  assert.equal(restOf(said(VITE, { name: 'title', value: 'Да' }, { name: 'description', value: 'Да' }, { name: 'lang', value: 'ru' }, { name: 'image', value: '/a.png' })), restOf(VITE))
  assert.notEqual(restOf(VITE.replace('<div', '<div class="dark"')), restOf(VITE))
})

test('адрес сайта понимается так, как его пишут', () => {
  assert.deepEqual(['teplo.uz', ' https://teplo.uz/about?x=1 ', 'http://teplo.uz/', 'shop.github.io/coffee/menu', 'слово', 'localhost:3000', ''].map((text) => plainSite(text)), ['https://teplo.uz', 'https://teplo.uz', 'http://teplo.uz', 'https://shop.github.io/coffee', null, null, null])
  assert.equal(plainSite('teplo.uz/anything', '/shop/'), 'https://teplo.uz/shop')
  assert.equal(spokenSite(plainSite('кофе.рф')), 'https://кофе.рф')
  assert.deepEqual(routesOf('https://a.uz/shop/og.png'), ['/shop/og.png', '/og.png'])
  assert.equal(siteOf('https://a.uz/shop/og.png', '/og.png'), 'https://a.uz/shop')
})

const svg = (color) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${color}" /></svg>\n`)
const jpg = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 0, 255, 254])

/** A site with a page of its own, and ways to change what it says of itself, as the editor does. */
async function cafe(t, files, options) {
  const site = await open('', { files: { 'index.html': VITE, 'public/vite.svg': svg('blue'), ...files }, ...options })
  t.after(() => site.close())
  const keep = async (bytes) => (await site.call('picture-keep', { data: bytes.toString('base64') })).kept
  return {
    ...site,
    keep,
    say: (name, more) => site.call('edit', { edit: { type: 'head', name, ...(typeof more === 'string' ? { value: more } : more) } }),
    page: async () => (await fetch(`${site.url}/`, { headers: { accept: 'text/html' } })).text(),
    changes: async () => {
      const { files } = await site.call('diff')
      return [files.flatMap((f) => (f.patch ? f.patch.split('\n').filter((l) => /^[-+]/.test(l)).map((l) => l.replace(/\s+/, '')) : [])), files.filter((f) => f.picture).map((f) => f.file).sort()]
    },
    has: (file) => fs.existsSync(path.join(site.root, file)),
    read: (file) => fs.readFileSync(path.join(site.root, file), 'utf8'),
  }
}

test('название и значок сайта меняются черновиком и видны до записи', async (t) => {
  const site = await cafe(t)
  const { about } = await site.call('model')
  assert.deepEqual([about.title, about.icon.file, about.spare], ['Vite + React + TS', 'public/vite.svg', ['title', 'icon']])
  const sent = []
  const send = site.server.ws.send.bind(site.server.ws)
  site.server.ws.send = (...args) => (sent.push(args[0]?.type ?? args[0]), send(...args))
  await site.page()

  await site.say('title', 'Тёплый')
  await site.say('title', '  Тёплый угол ')
  await site.say('icon', { photo: { kept: await site.keep(svg('red')) } })
  let model = await site.say('icon', { photo: { kept: await site.keep(svg('green')) } })
  // The same thing goes on with the same edit, and only the last picture is left.
  assert.deepEqual(model.edits.map((e) => [e.name, e.value ?? e.file]).sort(), [[undefined, 'public/favicon.svg'], ['icon', '/favicon.svg'], ['title', 'Тёплый угол']])
  assert.deepEqual([model.about.title, model.about.icon.file, model.about.spare], ['Тёплый угол', 'public/favicon.svg', []])
  assert.deepEqual(await site.changes(), [['-<link rel="icon" type="image/svg+xml" href="/vite.svg" />', '+<link rel="icon" type="image/svg+xml" href="/favicon.svg" />', '-<title>Vite + React + TS</title>', '+<title>Тёплый угол</title>'], ['public/favicon.svg']])
  assert.match(await site.page(), /<title>Тёплый угол<\/title>/)
  assert.equal(await (await fetch(`${site.url}/favicon.svg`)).text(), svg('green').toString())
  assert.equal(site.read('index.html'), VITE)
  // The open page is not loaded anew for what is not on it.
  assert.equal(sent.includes('full-reload'), false)

  // The name that was there is no edit any more.
  model = await site.say('title', 'Vite + React + TS')
  assert.deepEqual(model.edits.map((e) => e.name ?? e.type).sort(), ['asset', 'icon'])
  await site.call('undo', {})
  model = await site.call('apply', {})
  assert.deepEqual([model.edits, model.applied.sort()], [[], ['index.html', 'public/favicon.svg']])
  assert.equal(site.read('index.html'), VITE.replace('Vite + React + TS', 'Тёплый угол').replace('/vite.svg', '/favicon.svg'))
  assert.equal(site.read('public/favicon.svg'), svg('green').toString())
  await assert.rejects(site.say('icon', { photo: { kept: 'нет.svg' } }), Error)
})

test('картинка для ссылки получает полный адрес, как только он известен', async (t) => {
  const site = await cafe(t)
  await site.say('description', 'Кофейня в старом дворе')
  let { about } = await site.say('image', { photo: { kept: await site.keep(jpg(1)) } })
  assert.deepEqual([about.image.file, about.image.whole, about.site], ['public/og-image.jpg', false, null])
  await assert.rejects(site.say('image', { site: 'скоро будет' }), /не похоже на адрес сайта/)
  ;({ about } = await site.say('image', { site: 'teplo.uz/menu' }))
  assert.deepEqual([about.image.address, about.image.whole, about.site], ['https://teplo.uz/og-image.jpg', true, 'https://teplo.uz'])
  // With another picture the address of the site stays.
  const model = await site.say('image', { photo: { kept: await site.keep(jpg(2)) } })
  assert.equal(model.edits.filter((e) => e.type === 'head').length, 2)
  assert.deepEqual(await site.changes(), [
    ['+<meta name="description" content="Кофейня в старом дворе" />', '+<meta property="og:image" content="https://teplo.uz/og-image.jpg" />', '+<meta name="twitter:card" content="summary_large_image" />'],
    ['public/og-image.jpg'],
  ])
  await site.say('image', { photo: null })
  assert.deepEqual(await site.changes(), [['+<meta name="description" content="Кофейня в старом дворе" />'], []])
})

test('сайт сам подсказывает свой адрес, а картинка с другого сайта остаётся как есть', async (t) => {
  const site = await cafe(t, { 'package.json': '{"type":"module","homepage":"https://teplo.uz/"}', 'index.html': VITE.replace('</title>', '</title>\n    <meta property="og:image" content="https://cdn.example.com/a.png" />'), 'src/assets/cup.svg': svg('brown') })
  const { about } = await site.call('model')
  assert.deepEqual([about.site, about.image], ['https://teplo.uz', { address: 'https://cdn.example.com/a.png', file: null, whole: true }])
  // One that only the code can name is copied to where the site gives files out as they are.
  const own = await site.say('icon', { photo: { kept: await site.keep(svg('brown')), file: 'src/assets/cup.svg' } })
  assert.deepEqual([own.about.icon.file, own.about.icon.address], ['public/favicon.svg', '/favicon.svg'])
  const { about: next } = await site.say('image', { photo: { kept: await site.keep(jpg(3)) } })
  assert.equal(next.image.address, 'https://teplo.uz/og-image.jpg')
})

test('черновик страницы ложится поверх чужих правок и того, что делают с ней плагины', async (t) => {
  const first = { name: 'words', enforce: 'pre', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('</title>', '</title><meta name="made" content="here" />') } }
  const site = await cafe(t, {}, { plugins: [first] })
  await site.page()
  await site.say('title', 'Тёплый угол')
  // Somebody changes the file itself: the draft goes on over that.
  fs.writeFileSync(path.join(site.root, 'index.html'), VITE.replace('id="root"', 'id="root" class="dark"'))
  const { about } = await site.until((model) => model.about.title === 'Тёплый угол')
  assert.equal(about.title, 'Тёплый угол')
  const page = await site.page()
  assert.match(page, /<title>Тёплый угол<\/title><meta name="made" content="here" \/>/)
  assert.match(page, /class="dark"/)
})

test('без index.html рассказывать не о чем', async (t) => {
  const site = await open('')
  t.after(() => site.close())
  assert.equal((await site.call('model')).about, null)
  await assert.rejects(site.call('edit', { edit: { type: 'head', name: 'title', value: 'Да' } }), /нет файла index\.html/)
})
