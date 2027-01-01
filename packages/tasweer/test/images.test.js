import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { Assets, isHeavy, nameFor, sizeOfSvg } from '../src/assets.js'
import * as compiler from 'svelte/compiler'
import { readWith } from '../src/sveltefile.js'
import { open, temp } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' })

/** Only the first bytes tell what a picture is, and the rest are not letters. */
const png = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254])
const jpg = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 0, 255, 254])
const webp = (n) => Buffer.from(`RIFF${n}\0\0\0WEBP\xff`, 'latin1')
const svg = (size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" ${size}><path d="M0 0h1" /></svg>\n`)

/** A project with ways to put pictures in it, as the editor does. */
async function gallery(t, files, options) {
  const site = await open('', { files, ...options })
  t.after(() => site.close())
  const model = await site.call('model')
  const keep = async (bytes) => (await site.call('picture-keep', { data: bytes.toString('base64') })).kept
  return {
    ...site,
    by: (tag, n = 0) => Object.values(model.elements).filter((e) => e.tag === tag)[n].id,
    keep,
    replace: async (src, ids, name, bytes, more) => site.call('edit', { edit: { type: 'picture', src, ids: [ids].flat(), name, kept: await keep(bytes), width: 800, height: 600, ...more } }),
    lighten: async (...list) => site.call('picture-lighten', { pictures: await Promise.all(list.map(async ([src, bytes]) => ({ src, kept: await keep(bytes) }))) }),
    add: async (place, pictures, look) =>
      site.call('edit', { edit: { type: 'insert', place, look, pictures: await Promise.all(pictures.map(async ([name, bytes]) => ({ kept: await keep(bytes), name, width: 800, height: 600 }))) } }),
    /** What the edits come to: the code by file, and names of the pictures. */
    async changes() {
      const { files } = await site.call('diff')
      return { code: files.filter((f) => f.patch).map((f) => f.patch.split('\n').filter((l) => /^[-+]/.test(l)).join('\n')).join('\n'), pictures: files.filter((f) => f.picture).map((f) => f.file).sort() }
    },
    has: (file) => fs.existsSync(path.join(site.root, file)),
    read: (file) => fs.readFileSync(path.join(site.root, file)),
  }
}

test('другая картинка встаёт туда, где проект их держит, и записывается вместе с кодом', async (t) => {
  const page = `import heroImg from './assets/hero.jpg'

export function Page() {
  return (
    <main>
      <img src="/images/tea.jpg" srcSet="/images/tea.jpg 1x, /images/tea-big.jpg 2x" alt="Чай" width={400} height={200} />
      <img src={heroImg} alt="Гора" className="w-full" />
    </main>
  )
}
`
  const site = await gallery(t, { 'src/Page.tsx': page, 'public/images/tea.jpg': jpg(1), 'src/assets/hero.jpg': jpg(2) })
  assert.deepEqual(await site.call('image', { ids: [site.by('img')], src: '/images/tea.jpg' }), { why: null, places: [{ file: 'src/Page.tsx', line: 6, name: 'src', about: null }] })
  await site.replace('/images/tea.jpg', site.by('img'), 'Зелёный чай.png', png(1))
  // A name that a camera gives says nothing, so the new one goes by the old.
  let model = await site.replace('/src/assets/hero.jpg', site.by('img', 1), 'IMG_2041.png', png(2))
  assert.deepEqual(model.edits.filter((e) => !e.quiet).map((e) => [e.type, e.picture.was, e.picture.file]), [
    ['picture', 'public/images/tea.jpg', 'public/images/zelenyy-chay.png'],
    ['picture', 'src/assets/hero.jpg', 'src/assets/hero-2.png'],
  ])
  assert.deepEqual(await site.changes(), {
    code: `-import heroImg from './assets/hero.jpg'
+import hero2Img from './assets/hero-2.png'
-      <img src="/images/tea.jpg" srcSet="/images/tea.jpg 1x, /images/tea-big.jpg 2x" alt="Чай" width={400} height={200} />
-      <img src={heroImg} alt="Гора" className="w-full" />
+      <img src="/images/zelenyy-chay.png" alt="Чай" width={400} height={300} />
+      <img src={hero2Img} alt="Гора" className="w-full" />`,
    pictures: ['public/images/zelenyy-chay.png', 'src/assets/hero-2.png'],
  })

  // The page has them before anything is written.
  assert.equal(site.has('public/images/zelenyy-chay.png'), false)
  const got = async (address) => {
    const res = await fetch(site.url + address)
    return [res.headers.get('content-type'), Buffer.from(await res.arrayBuffer())]
  }
  assert.deepEqual(await got('/images/zelenyy-chay.png'), ['image/png', png(1)])
  const [, module] = await got('/src/assets/hero-2.png?import')
  const address = module.toString().match(/export default "([^"]+)"/)[1]
  assert.match(address, /^\/src\/assets\/hero-2\.png\?v=\w+$/)
  assert.deepEqual(await got(address), ['image/png', png(2)])

  model = await site.call('apply', {})
  assert.deepEqual([model.edits, model.applied.sort()], [[], ['public/images/zelenyy-chay.png', 'src/Page.tsx', 'src/assets/hero-2.png']])
  assert.deepEqual([site.read('public/images/zelenyy-chay.png'), site.read('src/assets/hero-2.png')], [png(1), png(2)])
  assert.deepEqual(await got('/images/zelenyy-chay.png'), ['image/png', png(1)])
  // The old ones stay: something else may need them.
  assert.ok(site.has('public/images/tea.jpg') && site.has('src/assets/hero.jpg'))

  await site.call('undo', {})
  assert.deepEqual([site.has('public/images/zelenyy-chay.png'), site.has('src/assets/hero-2.png'), site.read('src/Page.tsx').toString()], [false, false, page])
  assert.equal((await site.call('model')).edits.length, 4)
  await site.call('redo', {})
  assert.deepEqual(site.read('src/assets/hero-2.png'), png(2))
  // Somebody has worked on the file since then, and the step back would lose that.
  fs.writeFileSync(path.join(site.root, 'src/assets/hero-2.png'), png(9))
  await assert.rejects(site.call('undo', {}), /изменили ещё раз/)
})

test('картинка меняется ещё раз той же правкой, а прежняя возвращает всё как было', async (t) => {
  const site = await gallery(t, { 'src/Page.tsx': `export function Page() {\n  return <img src="/tea.jpg" alt="" />\n}\n`, 'public/tea.jpg': jpg(1) })
  await site.replace('/tea.jpg', site.by('img'), 'чашка.png', png(1))
  // The same name again: the person has made a better version of the file.
  let model = await site.replace('/chashka.png', site.by('img'), 'чашка.png', png(2))
  assert.deepEqual(model.edits.map((e) => [e.type, e.file]).sort(), [['asset', 'public/chashka.png'], ['picture', 'src/Page.tsx']])
  assert.deepEqual(model.edits.find((e) => e.type === 'picture').picture, { file: 'public/chashka.png', was: 'public/tea.jpg', src: '/tea.jpg', name: 'chashka.png' })
  assert.deepEqual(Buffer.from(await (await fetch(`${site.url}/chashka.png`)).arrayBuffer()), png(2))
  model = await site.replace('/chashka.png', site.by('img'), 'любое.jpg', jpg(1))
  assert.deepEqual(model.edits, [])
  // Either half takes the other one away with it.
  model = await site.replace('/tea.jpg', site.by('img'), 'чашка.png', png(1))
  assert.deepEqual((await site.call('unstage', { uid: model.edits.find((e) => e.type === 'picture').uid })).edits, [])
})

const CARDS = {
  'src/data/coffee.ts': `import efiopia from '../assets/efiopia.jpg'

export const coffees = [
  { name: 'Эфиопия', image: efiopia },
  { name: 'Кения', image: '/images/kenya.jpg' },
  { name: 'Бразилия', image: '/images/kenya.jpg' },
]
export const cast = <T>(value: unknown) => <T>value
`,
  'src/Page.tsx': `import { Card } from './Card'\nimport { coffees } from './data/coffee'\n\nexport function Page() {\n  return (\n    <main>\n      {coffees.map((c) => (\n        <Card key={c.name} coffee={c} />\n      ))}\n    </main>\n  )\n}\n`,
  'src/Card.tsx': `export function Card({ coffee }) {\n  return <img src={coffee.image} alt={coffee.name} />\n}\n`,
  'src/assets/efiopia.jpg': jpg(1),
  'public/images/kenya.jpg': jpg(2),
}

test('у карточек из списка картинка меняется в данных, у той самой', async (t) => {
  const site = await gallery(t, CARDS)
  const ids = [site.by('img'), site.by('Card')]
  await site.replace('/src/assets/efiopia.jpg', ids, 'зёрна.png', png(1), { nth: [[0, 3]] })
  await site.replace('/images/kenya.jpg', ids, 'чашка.png', png(2), { nth: [[2, 3]] })
  // The next file goes on with the same edit.
  const model = await site.replace('/images/chashka.png', ids, 'пачка.png', png(3), { nth: [[2, 3]] })
  assert.deepEqual(model.edits.map((e) => e.file), ['src/data/coffee.ts', 'src/assets/zerna.png', 'src/data/coffee.ts', 'public/images/pachka.png'])
  assert.deepEqual(await site.changes(), {
    code: `-import efiopia from '../assets/efiopia.jpg'
+import zerna from '../assets/zerna.png'
-  { name: 'Эфиопия', image: efiopia },
+  { name: 'Эфиопия', image: zerna },
-  { name: 'Бразилия', image: '/images/kenya.jpg' },
+  { name: 'Бразилия', image: '/images/pachka.png' },`,
    pictures: ['public/images/pachka.png', 'src/assets/zerna.png'],
  })
})

test('сдвинутая картинка помнит, из какой она вырезана, а сдвинутая обратно пропадает из правок', async (t) => {
  const site = await gallery(t, CARDS)
  const ids = [site.by('img'), site.by('Card')]
  const page = async () => (await (await fetch(`${site.url}/src/data/coffee.ts`)).text()).match(/assets\/[\w-]+\.\w+/)[0]
  const put = (name, bytes, whole, src = '/src/assets/efiopia.jpg') => site.replace(src, ids, name, bytes, { nth: [[0, 3]], whole })
  const about = ({ edits }) => edits.filter((e) => e.picture).map(({ picture: { name, whole, moved } }) => [name, whole?.at.y, moved])
  const whole = async (bytes, y) => ({ kept: await site.keep(bytes), name: 'efiopia.jpg', width: 800, height: 600, at: { x: 50, y } })
  assert.equal(await page(), 'assets/efiopia.jpg')

  assert.deepEqual(about(await put('efiopia.webp', webp(1), await whole(jpg(1), 20))), [['efiopia-2.webp', 20, true]])
  assert.equal(await page(), 'assets/efiopia-2.webp')
  const again = '/src/assets/efiopia-2.webp'
  assert.deepEqual(about(await put('efiopia.webp', webp(2), await whole(jpg(1), 0), again)), [['efiopia-2.webp', 0, true]])
  assert.deepEqual((await put('efiopia.jpg', jpg(1), undefined, again)).edits, [])
  assert.equal(await page(), 'assets/efiopia.jpg', 'страница получает прежнюю')

  // One that the person has brought is another picture, whatever is seen of it.
  assert.deepEqual(about(await put('Зёрна.jpg', jpg(5))), [['zerna.jpg', undefined, undefined]])
  assert.deepEqual(about(await put('Зёрна.webp', webp(3), await whole(jpg(5), 80), '/src/assets/zerna.jpg')), [['zerna.webp', 80, false]])
  await assert.rejects(put('Зёрна.webp', webp(4), { ...(await whole(jpg(5), 1)), kept: 'нет' }, '/src/assets/zerna.webp'), /уже нет/)
})

test('сдвинутая ещё раз картинка в теге помнит последний сдвиг', async (t) => {
  const site = await gallery(t, { 'src/Page.tsx': `export function Page() {\n  return <img src="/tea.jpg" alt="" />\n}\n`, 'public/tea.jpg': jpg(1) })
  const move = async (src, bytes, y) => {
    const whole = { kept: await site.keep(jpg(1)), name: 'tea.jpg', width: 800, height: 600, at: { x: 50, y } }
    const { edits } = await site.replace(src, site.by('img'), 'tea.webp', bytes, { whole })
    return edits.filter((e) => e.picture).map((e) => [e.picture.name, e.picture.whole.at.y, e.picture.moved])
  }
  assert.deepEqual(await move('/tea.jpg', webp(1), 20), [['tea-2.webp', 20, true]])
  assert.deepEqual(await move('/tea-2.webp', webp(2), 90), [['tea-2.webp', 90, true]])
  assert.deepEqual(Buffer.from(await (await fetch(`${site.url}/tea-2.webp`)).arrayBuffer()), webp(2))
})

test('картинка, которая стала легче, меняется в одном месте, а в других остаётся лёгкой', async (t) => {
  const site = await gallery(t, CARDS)
  await site.lighten(['/images/kenya.jpg', webp(1)])
  const model = await site.replace('/images/kenya.webp', [site.by('img'), site.by('Card')], 'пачка.png', png(3), { nth: [[2, 3]] })
  assert.deepEqual(model.edits.filter((e) => e.stale), [])
  assert.deepEqual(await site.changes(), {
    code: `-  { name: 'Кения', image: '/images/kenya.jpg' },
-  { name: 'Бразилия', image: '/images/kenya.jpg' },
+  { name: 'Кения', image: '/images/kenya.webp' },
+  { name: 'Бразилия', image: '/images/pachka.png' },`,
    pictures: ['public/images/kenya.webp', 'public/images/pachka.png'],
  })
})

test('с прежней картинкой в данных правка пропадает, и страница получает её обратно', async (t) => {
  const site = await gallery(t, CARDS)
  const ids = [site.by('img'), site.by('Card')]
  const shown = async () => (await (await fetch(`${site.url}/src/data/coffee.ts`)).text()).match(/assets\/[\w-]+\.\w+/)[0]
  assert.equal(await shown(), 'assets/efiopia.jpg')
  await site.replace('/src/assets/efiopia.jpg', ids, 'зёрна.png', png(1), { nth: [[0, 3]] })
  assert.equal(await shown(), 'assets/zerna.png')
  assert.deepEqual((await site.replace('/src/assets/zerna.png', ids, 'любое.jpg', jpg(1), { nth: [[0, 3]] })).edits, [])
  assert.equal(await shown(), 'assets/efiopia.jpg')
})

test('когда не понять, какая из одинаковых картинок выбрана, это решает человек', async (t) => {
  const site = await gallery(t, CARDS)
  const ids = [site.by('img')]
  const { places } = await site.call('image', { ids, src: '/images/kenya.jpg' })
  assert.deepEqual(places.map((p) => [p.file, p.line, p.about]), [['src/data/coffee.ts', 5, 'Кения'], ['src/data/coffee.ts', 6, 'Бразилия']])
  // The words beside it, or its place in the row, tell which one it is. A row of another length tells nothing.
  const linesOf = async (about) => (await site.call('image', { ids, src: '/images/kenya.jpg', ...about })).places.map((p) => p.line)
  assert.deepEqual([await linesOf({ words: 'Кофе  БРАЗИЛИЯ 250 г' }), await linesOf({ nth: [[1, 3]] }), await linesOf({ nth: [[1, 2], [0, 5]] })], [[6], [5], [5, 6]])
  // Other words in another row: the page has that one from somewhere else, although the file is the same.
  assert.deepEqual([await linesOf({ nth: [[1, 3]], words: 'Kenya' }), await linesOf({ nth: [[1, 2]], words: 'Чайник' })], [[5], []])
  await assert.rejects(site.replace('/images/kenya.jpg', ids, 'a.png', png(1)), /в нескольких местах/)
  await site.replace('/images/kenya.jpg', ids, 'чашка.png', png(1), { index: 1 })
  assert.match((await site.changes()).code, /^\+ {2}\{ name: 'Бразилия', image: '\/images\/chashka\.png' \},$/m)
  // What a server has sent is not in the code.
  const { why } = await site.call('image', { ids, src: '/api/media/5' })
  assert.match(why, /приходит из данных/)
  await assert.rejects(site.replace('/api/media/5', ids, 'a.png', png(1)), /приходит из данных/)
})

test('картинка находится за именем, под которым код её держит', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import data from './data.json'
import { photos } from './photos'

const none = '/images/none.jpg'
const other = '/images/none.jpg'

export function Page() {
  return (
    <main>
      <img src={photos.hero} alt="" />
      <img src={photos.team[1].photo} alt="" />
      <img src={photos['about']} alt="" />
      <img src={other} alt="" />
      <img src={data.shop.photo} alt="" />
    </main>
  )
}
`,
    'src/photos.ts': `import none from './none.jpg'

export const photos = {
  hero: none,
  about: '/images/none.jpg',
  shop: '/images/none.jpg',
  team: [
    { photo: none },
    { photo: none },
  ],
} as const
`,
    'src/data.json': `{
  "shop": { "photo": "/images/none.jpg" },
  "park": { "photo": "/images/none.jpg" }
}
`,
    'src/none.jpg': jpg(1), 'public/images/none.jpg': jpg(2),
  })
  // The same stub stands everywhere, and still nobody has to be asked.
  for (const [i, src] of ['/src/none.jpg', '/src/none.jpg', '/images/none.jpg', '/images/none.jpg', '/images/none.jpg'].entries()) await site.replace(src, site.by('img', i), `${['Мост', 'Лес', 'Дом', 'Двор', 'Лавка'][i]}.png`, png(i))
  assert.deepEqual((await site.changes()).code.split('\n').filter((l) => l[0] === '+').map((l) => l.slice(1).trim()), [
    "import les from './les.png'",
    "import most from './most.png'",
    'hero: most,',
    "about: '/images/dom.png',",
    '{ photo: les },',
    "const other = '/images/dvor.png'",
    '"shop": { "photo": "/images/lavka.png" },',
  ])
})

test('картинку из данных не спутать с такой же в другом месте сайта', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import './page.css'

export function Page({ post }) {
  return (
    <main className="hero">
      <a href="/images/a.jpg">
        <img src="/images/a.jpg" alt="" />
      </a>
      <img src={post.image} alt="" />
    </main>
  )
}
`,
    'src/page.css': '.hero { background: url(/images/a.jpg); }\n',
    'public/images/a.jpg': jpg(1),
  })
  const asked = { ids: [site.by('img', 1), site.by('main')], src: '/images/a.jpg' }
  assert.match((await site.call('image', asked)).why, /приходит из данных/)
  // The one behind the page is in the styles, and the page knows that.
  assert.deepEqual((await site.call('image', { ids: [site.by('main')], src: asked.src, sheet: true })).places, [{ file: 'src/page.css', line: 1, name: 'url', about: null }])
})

test('место картинки находится в условиях, шаблонах, стилях и за общим файлом', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import data from './data.json'
import { banner } from './assets'
import day from './assets/day.jpg'
import night from './assets/night.jpg'
import './page.css'

const logo = '/images/logo.svg'

export function Page({ dark }) {
  return (
    <main className="hero">
      <img src={dark ? night : day} alt="" />
      <img src={banner} alt="" />
      <img src={logo} alt="" />
      <img src={\`\${import.meta.env.BASE_URL}images/a.jpg\`} alt="" />
      <img src={import.meta.env.BASE_URL + 'images/a.jpg'} alt="" />
      <img src={new URL('./assets/night.jpg', import.meta.url).href} alt="" />
      <picture>
        <source srcSet="/images/a.webp" type="image/webp" />
        <img src="/images/a.jpg" alt="" />
      </picture>
      <img src={data.items[0].image} alt="" />
      <section style={{ backgroundImage: \`url(\${day})\` }} />
      <section className="p-4 bg-[url(/images/a.jpg)]" />
    </main>
  )
}
`,
    'src/page.css': `.hero {\n  background: #fff url('./hero.jpg') no-repeat;\n}\n`,
    'src/data.json': `{\n  "items": [{ "title": "Чай", "image": "/images/b.jpg" }]\n}\n`,
    'src/assets/index.ts': `export { default as banner } from './banner.jpg'\n`,
    'src/hero.jpg': jpg(0), 'src/assets/banner.jpg': jpg(1), 'src/assets/day.jpg': jpg(2), 'src/assets/night.jpg': jpg(3),
    'public/images/a.jpg': jpg(4), 'public/images/a.webp': jpg(5), 'public/images/b.jpg': jpg(6), 'public/images/logo.svg': svg('width="9" height="9"'),
  })
  const names = ['Луна', 'Зима', 'new', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь']
  const places = [['img', 0, '/src/assets/night.jpg'], ['img', 1, '/src/assets/banner.jpg'], ['img', 2, '/images/logo.svg'], ['img', 3, '/images/a.jpg'], ['img', 4, '/images/a.jpg'], ['img', 5, '/src/assets/night.jpg'],
    ['img', 6, '/images/a.jpg'], ['img', 7, '/images/b.jpg'], ['section', 0, '/src/assets/day.jpg'], ['section', 1, '/images/a.jpg'], ['main', 0, '/src/hero.jpg']]
  for (const [i, [tag, n, src]] of places.entries()) await site.replace(src, site.by(tag, n), `${names[i]}.png`, png(i), { sheet: tag === 'main' })
  const { code, pictures } = await site.changes()
  assert.deepEqual(code.split('\n').filter((l) => l[0] === '+').map((l) => l.slice(1).trim()), [
    '"items": [{ "title": "Чай", "image": "/images/pyat.png" }]',
    "import luna from './assets/luna.png'",
    "import shest from './assets/shest.png'",
    "import zima from './assets/zima.png'",
    "const logo = '/images/new.png'",
    '<img src={dark ? luna : day} alt="" />',
    '<img src={zima} alt="" />',
    '<img src={`${import.meta.env.BASE_URL}images/odin.png`} alt="" />',
    "<img src={import.meta.env.BASE_URL + 'images/dva.png'} alt=\"\" />",
    "<img src={new URL('./assets/tri.png', import.meta.url).href} alt=\"\" />",
    '<img src="/images/chetyre.png" alt="" />',
    '<section style={{ backgroundImage: `url(${shest})` }} />',
    '<section className="p-4 bg-[url(/images/sem.png)]" />',
    "background: #fff url('./vosem.png') no-repeat;",
  ])
  assert.equal(pictures.length, 11)
  // Vite would look for it on the disk, where it is not yet.
  assert.match(await (await fetch(`${site.url}/src/page.css`)).text(), /url\('\/src\/vosem\.png\?v=\w+'\)/)
})

test('картинка, которая в проекте уже есть, записывается по-человечески в любом месте кода', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import night from './assets/night.jpg'
import './page.css'

export function Page({ dark, veil }) {
  return (
    <main className="hero">
      <img src={night} alt="" />
      <img src="/images/tea.jpg" alt="" />
      <img src={dark ? night : '/images/tea.jpg'} alt="" />
      <section style={{ backgroundImage: \`url(\${night})\` }} />
      <section style={{ backgroundImage: \`\${veil}, url(\${night})\` }} />
      <section style={{ backgroundImage: 'linear-gradient(#0008, #0000), url("/images/tea.jpg")' }} />
      <section className="p-4 bg-[url('/images/tea.jpg')]" />
      <img src="/images/pot.jpg" alt="" />
    </main>
  )
}
`,
    'src/page.css': '.hero {\n  background: url(./assets/night.jpg);\n}\n',
    'src/data/cards.ts': "export const cards = [{ title: 'Чай', image: '/images/cup.jpg' }]\n",
    'src/assets/night.jpg': jpg(1), 'src/assets/day.jpg': jpg(2), 'src/assets/old (2).jpg': jpg(3), "src/assets/it's.jpg": jpg(4),
    'public/images/tea.jpg': jpg(5), 'public/images/pot.jpg': jpg(6), 'public/images/cup.jpg': jpg(7), 'public/photos/street (1).jpg': jpg(8), 'public/photos/copy.jpg': jpg(8),
  })
  const put = (tag, n, src, file, more) => site.replace(src, tag ? site.by(tag, n) : [], file, site.read(file), { file, ...more })
  const [street, day] = ['public/photos/street (1).jpg', 'src/assets/day.jpg']
  await put('img', 0, '/src/assets/night.jpg', street)
  await put('img', 1, '/images/tea.jpg', day)
  await put('img', 2, '/src/assets/night.jpg', street)
  await put('section', 0, '/src/assets/night.jpg', street)
  await put('section', 1, '/src/assets/night.jpg', street)
  await put('section', 2, '/images/tea.jpg', day)
  await put('section', 3, '/images/tea.jpg', street)
  await put('main', 0, '/src/assets/night.jpg', 'src/assets/old (2).jpg', { sheet: true })
  await put(null, 0, '/images/cup.jpg', day)
  // The code cannot call a file with such a name, so it gets a copy with another one.
  await put('img', 3, '/images/pot.jpg', "src/assets/it's.jpg")
  const { code, pictures } = await site.changes()
  assert.deepEqual(code.split('\n').filter((l) => /^\+./.test(l)).map((l) => l.slice(1).trim()), [
    'background: url("./assets/old (2).jpg");',
    "import day from '../assets/day.jpg'",
    "export const cards = [{ title: 'Чай', image: day }]",
    "import day from './assets/day.jpg'",
    '<img src="/photos/street%20%281%29.jpg" alt="" />',
    '<img src={day} alt="" />',
    "<img src={dark ? '/photos/street%20%281%29.jpg' : '/images/tea.jpg'} alt=\"\" />",
    "<section style={{ backgroundImage: 'url(/photos/street%20%281%29.jpg)' }} />",
    '<section style={{ backgroundImage: `${veil}, url(/photos/street%20%281%29.jpg)` }} />',
    '<section style={{ backgroundImage: `linear-gradient(#0008, #0000), url(${day})` }} />',
    '<section className="p-4 bg-[url(/photos/street%20%281%29.jpg)]" />',
    '<img src="/images/it-s.jpg" alt="" />',
  ])
  assert.deepEqual(pictures, ['public/images/it-s.jpg'])

  // One after another in the same place it is still one edit, also when the code around it has changed.
  const count = async (n, src, file) => (await put('section', n, src, file)).edits.filter((e) => e.type === 'picture' && e.id === site.by('section', n)).length
  for (const n of [0, 1]) assert.deepEqual([await count(n, '/photos/street%20%281%29.jpg', day), await count(n, '/src/assets/day.jpg', street), await count(n, '/photos/street%20%281%29.jpg', 'src/assets/night.jpg')], [1, 1, 0])
  assert.deepEqual([await count(2, '/src/assets/day.jpg', street), await count(2, '/photos/street%20%281%29.jpg', 'public/images/tea.jpg')], [1, 0])
})

test('где код складывает адрес сам или не может подключить файл, картинка встаёт адресом', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import day from './assets/day.jpg'
import { asset } from './asset'
import menu from './menu.json'

export const cards = [{ image: 'images/cup.jpg' }]
const box = 'p-4 bg-[url(/images/rice.jpg)]'

export const Page = () => (
  <main>
    <img src={day} alt="" />
    <img src={asset('/images/pot.jpg')} alt="" />
    <img src={asset('images/tea.jpg')} alt="" />
    <img src="./images/jam.jpg" alt="" />
    <img src={\`\${import.meta.env.BASE_URL}images/pie.jpg\`} alt="" />
    <section className={box} />
    {cards.map((card) => <a key={card.image}><img src={'/' + card.image} alt="" /></a>)}
    {menu.map((dish) => <p key={dish.photo}><img src={dish.photo} alt="" /></p>)}
  </main>
)
`,
    'src/asset.ts': "export const asset = (name: string) => `/${name.replace(/^\\//, '')}`\n",
    'src/menu.json': '[\n  { "photo": "/images/soup.jpg" },\n  { "photo": "https://example.com/salad.jpg" }\n]\n',
    'src/assets/day.jpg': jpg(1), 'public/photos/street.jpg': jpg(2),
    ...Object.fromEntries(['pot', 'tea', 'jam', 'pie', 'cup', 'soup', 'rice'].map((name, i) => [`public/images/${name}.jpg`, jpg(i + 3)])),
  })
  const put = (src, ids, file) => site.replace(src, ids, file, site.read(file), { file })
  const [day, street] = ['src/assets/day.jpg', 'public/photos/street.jpg']
  const added = async () => (await site.changes()).code.split('\n').filter((l) => /^\+./.test(l)).map((l) => l.slice(1).trim())
  for (const [name, n] of [['pot', 1], ['tea', 2], ['jam', 3], ['pie', 4]]) await put(`/images/${name}.jpg`, site.by('img', n), street)
  await put('/images/cup.jpg', [site.by('img', 5), site.by('a')], street)
  await put('/images/soup.jpg', [site.by('img', 6), site.by('p')], street)
  await put('/images/rice.jpg', site.by('section'), street)
  assert.deepEqual(await added(), [
    "export const cards = [{ image: 'photos/street.jpg' }]",
    "const box = 'p-4 bg-[url(/photos/street.jpg)]'",
    `<img src={asset('/photos/street.jpg')} alt="" />`,
    `<img src={asset('photos/street.jpg')} alt="" />`,
    '<img src="/photos/street.jpg" alt="" />',
    '<img src={`${import.meta.env.BASE_URL}photos/street.jpg`} alt="" />',
    '{ "photo": "/photos/street.jpg" },',
  ])
  // One that only an import would reach gets a copy that has an address.
  await site.call('clear', {})
  for (const [name, n] of [['pot', 1], ['tea', 2], ['jam', 3], ['pie', 4]]) await put(`/images/${name}.jpg`, site.by('img', n), day)
  await put('/images/cup.jpg', [site.by('img', 5), site.by('a')], day)
  await put('/images/soup.jpg', [site.by('img', 6), site.by('p')], day)
  await put('/images/rice.jpg', site.by('section'), day)
  await put('https://example.com/salad.jpg', [site.by('img', 6), site.by('p')], day)
  assert.deepEqual(await added(), [
    "export const cards = [{ image: 'images/day.jpg' }]",
    "const box = 'p-4 bg-[url(/images/day.jpg)]'",
    `<img src={asset('/images/day.jpg')} alt="" />`,
    `<img src={asset('images/day.jpg')} alt="" />`,
    '<img src={day} alt="" />',
    '<img src={day} alt="" />',
    '{ "photo": "/images/day.jpg" },',
    '{ "photo": "/images/day.jpg" }',
  ])
  assert.deepEqual((await site.changes()).pictures, ['public/images/day.jpg'])
})

test('на сайте, который стоит в подпапке, адрес картинки её помнит', async (t) => {
  const files = {
    'src/Page.tsx': `const cards = [{ image: 'images/cup.jpg' }]

export const Page = () => (
  <main>
    <img src={import.meta.env.BASE_URL + 'images/tea.jpg'} alt="" />
    <img src="https://example.com/juice.jpg" alt="" />
    <section className="bg-[url(/images/tea.jpg)]" />
    {cards.map((card) => <a key={card.image}><img src={import.meta.env.BASE_URL + card.image} alt="" /></a>)}
  </main>
)
`,
    'public/images/tea.jpg': jpg(1), 'public/images/cup.jpg': jpg(2), 'public/photos/street.jpg': jpg(3),
  }
  const site = await gallery(t, files, { plugins: [{ name: 'shop', config: () => ({ base: '/shop/' }) }] })
  const put = (src, ids) => site.replace(src, ids, 'street.jpg', jpg(3), { file: 'public/photos/street.jpg' })
  await put('/shop/images/tea.jpg', site.by('img'))
  await put('https://example.com/juice.jpg', site.by('img', 1))
  await put('/shop/images/tea.jpg', site.by('section'))
  await put('/shop/images/cup.jpg', [site.by('img', 2), site.by('a')])
  assert.deepEqual((await site.changes()).code.split('\n').filter((l) => /^\+./.test(l)).map((l) => l.slice(1).trim()), [
    "const cards = [{ image: 'photos/street.jpg' }]",
    '<img src={`${import.meta.env.BASE_URL}photos/street.jpg`} alt="" />',
    '<img src={`${import.meta.env.BASE_URL}photos/street.jpg`} alt="" />',
    '<section className="bg-[url(/photos/street.jpg)]" />',
  ])
})

test('картинка, которую данные называют только по имени файла, меняется в них же', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import { Card } from './Card'
import dishes from './dishes.json'

const drinks = [
  { title: 'Чай', photo: 'tea.jpg' },
  { title: 'Кофе', photo: 'coffee.jpg' },
  { title: 'Ещё чай', photo: 'tea.jpg' },
]
const image = (name: string) => \`/images/\${name}\`

export const Page = () => (
  <main>
    {drinks.map((drink) => <section key={drink.title}><img src={\`/images/\${drink.photo}\`} alt="" /><p>{drink.title}</p></section>)}
    <Card photo="menu/soup.jpg" />
    {dishes.map((dish) => <a key={dish.photo}><img src={image(dish.photo)} alt="" /></a>)}
  </main>
)
`,
    'src/Card.tsx': 'export const Card = ({ photo }: { photo: string }) => <article><img src={"/images/" + photo} alt="" /></article>\n',
    'src/dishes.json': '[{ "photo": "rice.jpg" }]\n',
    'src/assets/day.jpg': jpg(1),
    ...Object.fromEntries(['tea', 'coffee', 'rice', 'menu/soup'].map((name, i) => [`public/images/${name}.jpg`, jpg(i + 2)])),
  })
  const section = [site.by('img'), site.by('section')]
  const again = { nth: [[2, 3]], words: 'Ещё чай' }
  assert.deepEqual((await site.call('image', { ids: section, src: '/images/tea.jpg', ...again })).places, [{ file: 'src/Page.tsx', line: 7, name: 'photo', about: 'Ещё чай' }])
  await site.replace('/images/tea.jpg', section, 'Зелёный чай.png', png(1), again)
  await site.replace('/images/coffee.jpg', section, 'tea.jpg', site.read('public/images/tea.jpg'), { file: 'public/images/tea.jpg' })
  // Those of other folders cannot be named there, so they get a copy beside the old one.
  await site.replace('/images/menu/soup.jpg', [site.by('img', 1), site.by('article'), site.by('Card')], 'tea.jpg', site.read('public/images/tea.jpg'), { file: 'public/images/tea.jpg' })
  await site.replace('/images/rice.jpg', [site.by('img', 1), site.by('a')], 'day.jpg', site.read('src/assets/day.jpg'), { file: 'src/assets/day.jpg' })
  const { code, pictures } = await site.changes()
  assert.deepEqual(code.split('\n').filter((l) => /^\+/.test(l)).map((l) => l.slice(1).trim()), [
    "{ title: 'Кофе', photo: 'tea.jpg' },",
    "{ title: 'Ещё чай', photo: 'zelenyy-chay.png' },",
    '<Card photo="menu/tea.jpg" />',
    '[{ "photo": "day.jpg" }]',
  ])
  assert.deepEqual(pictures, ['public/images/day.jpg', 'public/images/menu/tea.jpg', 'public/images/zelenyy-chay.png'])

  // The one that was there before takes its place again.
  await site.replace('/images/zelenyy-chay.png', section, 'tea.jpg', site.read('public/images/tea.jpg'), { ...again, file: 'public/images/tea.jpg' })
  const back = await site.changes()
  assert.deepEqual([/zelenyy|Ещё чай/.test(back.code), back.pictures], [false, ['public/images/day.jpg', 'public/images/menu/tea.jpg']])
  // There are two of that name now, but the code puts only one of the folders before it.
  assert.equal((await site.call('image', { ids: section, src: '/images/tea.jpg', ...again })).places.length, 1)
  await site.call('clear', {})
  await site.lighten(['/images/rice.jpg', webp(1)])
  assert.match((await site.changes()).code, /^\+\[\{ "photo": "rice\.webp" \}\]$/m)
})

test('картинка из данных, которые страница запрашивает сама, меняется в их файле', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import menu from './menu.json'

export const Page = ({ dishes }) => <main>{[...menu, ...dishes].map((dish) => <section key={dish.title}><img src={dish.photo} alt="" /><p>{dish.title}</p></section>)}</main>
`,
    'src/menu.json': '[{ "title": "Чай", "photo": "/images/tea.jpg" }, { "title": "Кофе", "photo": "/images/coffee.jpg" }]\n',
    'public/data/dishes.json': '[\n  { "title": "Плов", "photo": "/images/tea.jpg" }\n]\n',
    'public/images/tea.jpg': jpg(1), 'public/images/coffee.jpg': jpg(2),
  })
  const plov = { nth: [[2, 3]], words: 'Плов' }
  const ids = [site.by('img'), site.by('section')]
  assert.deepEqual((await site.call('image', { ids, src: '/images/tea.jpg', ...plov })).places, [{ file: 'public/data/dishes.json', line: 2, name: 'photo', about: 'Плов' }])
  await site.replace('/images/tea.jpg', ids, 'plov.png', png(1), plov)
  assert.equal((await site.changes()).code, '-  { "title": "Плов", "photo": "/images/tea.jpg" }\n+  { "title": "Плов", "photo": "/images/plov.png" }')
  assert.equal((await (await fetch(`${site.url}/data/dishes.json`)).json())[0].photo, '/images/plov.png')
})

test('одно имя для фото и для его маленькой копии по отдельности не меняется', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `const cups = [{ title: 'Чай', photo: 'tea.jpg' }]

export const Page = () => cups.map((cup) => <a key={cup.title} href={\`/photos/\${cup.photo}\`}><img src={\`/thumbs/\${cup.photo}\`} alt="" /></a>)
`,
    'public/photos/tea.jpg': jpg(1), 'public/thumbs/tea.jpg': jpg(2),
  })
  const { why, places } = await site.call('image', { ids: [site.by('img'), site.by('a')], src: '/thumbs/tea.jpg' })
  assert.deepEqual([why, places], ['Эта картинка приходит из данных, а не из кода сайта.', []])
  // A lighter one is still the same picture.
  await site.lighten(['/thumbs/tea.jpg', jpg(3)])
  assert.deepEqual(await site.changes(), { code: '', pictures: ['public/thumbs/tea.jpg'] })
})

test('из картинок проекта первыми идут самые вероятные', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import hero from './assets/hero.jpg'\n\nexport const Page = () => (\n  <main>\n    <img src={hero} alt="" />\n    <img src="/icons/star.svg" alt="" />\n  </main>\n)\n`,
    'src/assets/hero.jpg': jpg(1), 'src/assets/shot-10.png': png(2), 'src/assets/shot-9.png': png(3), 'src/assets/logo.svg': svg('width="9" height="9"'), 'src/pages/tea #1.jpg': jpg(4),
    'public/icons/star.svg': svg(''), 'public/icons/map.svg': svg('id="m"'), 'public/photos/street.jpg': jpg(5), 'public/cover.jpg': jpg(6), 'public/favicon.svg': svg('id="f"'), 'public/apple-touch-icon.png': png(7),
  })
  const list = async (src) => (await site.call('picture-list', { src })).pictures
  const named = (pictures) => pictures.map(({ file, now }) => (now ? `${file} !` : file))
  assert.deepEqual(named(await list('/src/assets/hero.jpg')), [
    'src/assets/hero.jpg !', 'src/assets/shot-9.png', 'src/assets/shot-10.png', 'src/pages/tea #1.jpg', 'public/cover.jpg', 'public/photos/street.jpg', 'src/assets/logo.svg', 'public/icons/map.svg', 'public/icons/star.svg',
  ])
  assert.deepEqual(named(await list('/icons/star.svg')).slice(0, 3), ['public/icons/map.svg', 'public/icons/star.svg !', 'src/assets/logo.svg'])
  // For a new one photos come first, and what lies at the very top is hardly ever meant.
  assert.deepEqual(named(await list()).slice(3, 6), ['src/assets/shot-10.png', 'src/pages/tea #1.jpg', 'public/cover.jpg'])

  const got = async ({ file, version }) => {
    const res = await fetch(`${site.url}/__tasweer/own/${file.split('/').map(encodeURIComponent).join('/')}?v=${version}`)
    return [res.status, Buffer.from(await res.arrayBuffer())]
  }
  const [, , , tea] = await list('/src/assets/hero.jpg')
  assert.deepEqual([tea.bytes, await got(tea)], [8, [200, jpg(4)]])
  assert.equal((await got({ file: '../../etc/passwd.png' }))[0], 404)
  // Those that so far exist only in the edits are there too.
  await site.replace('/src/assets/hero.jpg', site.by('img'), 'Гора.png', png(9))
  const gora = (await list('/src/assets/gora.png')).find((p) => p.now)
  assert.deepEqual([gora.file, await got(gora)], ['src/assets/gora.png', [200, png(9)]])
})

const PAGE = `export function Page() {
  return (
    <main>
      <h1>Чай</h1>
      <div className="flex gap-4">
        <p>Один</p>
      </div>
    </main>
  )
}
`

test('новые картинки встают на страницу и приходят в проект вместе с блоком', async (t) => {
  const site = await gallery(t, { 'src/Page.tsx': PAGE })
  const fits = async (place) => (await site.call('fits', { edit: [{ type: 'insert', place, pictures: [] }] })).why
  assert.equal(await fits({ after: site.by('h1') }), null)
  assert.match(await fits({ after: site.by('main') }), /Рядом с основой страницы/)

  const { select } = await site.add({ after: site.by('h1') }, [['Гора.png', png(1)], ['IMG_1.jpg', jpg(2)], ['знак.svg', svg('viewBox="0 0 24 24"')]])
  // In a row pictures are stretched to the height of what stands beside them.
  await site.add({ into: site.by('div') }, [['Гора.png', png(1)]], { stretch: true })
  assert.deepEqual(await site.changes(), {
    code: `+import gora from "./assets/gora.png"
+import page from "./assets/page.jpg"
+import znak from "./assets/znak.svg"
+
+      <img src={gora} alt="" />
+      <img src={page} alt="" />
+      <img src={znak} alt="" width={24} height={24} />
+        <img src={gora} alt="" style={{ alignSelf: 'flex-start' }} />`,
    pictures: ['src/assets/gora.png', 'src/assets/page.jpg', 'src/assets/znak.svg'],
  })
  // A picture goes to the project only while something shows it.
  await site.call('edit', { edit: { type: 'remove', id: select } })
  assert.deepEqual((await site.changes()).pictures, ['src/assets/gora.png', 'src/assets/page.jpg', 'src/assets/znak.svg'])
  await site.call('edit', { edit: { type: 'remove', id: select.replace(/0$/, '1') } })
  const { code, pictures } = await site.changes()
  assert.deepEqual([/page/.test(code), pictures], [false, ['src/assets/gora.png', 'src/assets/znak.svg']])
  const { applied } = await site.call('apply', {})
  assert.deepEqual([applied.length, site.has('src/assets/page.jpg'), site.read('src/assets/gora.png')], [3, false, png(1)])
})

test('знак процента в коде рядом с адресом картинки ничему не мешает', async (t) => {
  const page = "export const Page = ({ people = ['Анна'] }) => (\n  <main>\n    {people.map((name, i) => <img key={name} src={`/photos/${i % 3}.jpg`} alt=\"\" />)}\n    <img src=\"/sale-50%.jpg\" alt=\"\" />\n  </main>\n)\n"
  const site = await gallery(t, { 'src/Page.tsx': page, 'public/photos/0.jpg': jpg(1), 'public/sale-50%.jpg': jpg(2) })
  assert.deepEqual((await site.call('picture-weigh', { all: ['/sale-50%.jpg'] })).weights.length, 1)
  const model = await site.add({ into: site.by('main') }, [['tea.png', png(1)]], {})
  assert.deepEqual(model.edits.filter((e) => e.type === 'asset').map((e) => e.file), ['public/tea.png'])
  await site.replace('/sale-50%.jpg', site.by('img', 1), 'cake.png', png(2))
  assert.match((await site.changes()).code, /\+ {4}<img src="\/cake\.png" alt="" \/>/)
})

test('новая картинка пишется так, как в проекте записаны другие', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': PAGE,
    'src/Other.tsx': `export const Other = () => (
  <div>
    <img src="/pics/one_big.jpg" alt="" loading="lazy" width={10} height={20} />
    <img src="/pics/two_big.jpg" alt="" loading="lazy" width={10} height={20} />
    <img src="/logo.svg" alt="" />
  </div>
)
`,
    'public/pics/one_big.jpg': jpg(1), 'public/pics/two_big.jpg': jpg(2), 'public/logo.svg': svg('width="9" height="9"'),
  })
  await site.add({ after: site.by('h1') }, [['Большая Гора.png', png(1)], ['знак.svg', svg('width="10" height="10"')], ['Скачанное.jpg', jpg(2)]])
  assert.deepEqual(await site.changes(), {
    code: `+      <img src="/pics/bolshaya_gora.png" alt="" width={800} height={600} loading="lazy" />
+      <img src="/znak.svg" alt="" width={800} height={600} loading="lazy" />
+      <img src="/pics/two_big.jpg" alt="" width={800} height={600} loading="lazy" />`,
    // The last one is in the project already.
    pictures: ['public/pics/bolshaya_gora.png', 'public/znak.svg'],
  })
})

test('картинка не забирает в коде имя, которое есть у самого браузера', async (t) => {
  const site = await gallery(t, { 'src/Page.tsx': 'export const Page = () => <main><p>Чай</p></main>\n', 'src/assets/hero.jpg': jpg(1) })
  await site.add({ after: site.by('p') }, [['window.jpg', jpg(2)]])
  await site.add({ after: site.by('p') }, [['process.png', png(3)]])
  const { code, pictures } = await site.changes()
  assert.deepEqual(code.match(/(?<=import )\w+/g), ['processImg', 'windowImg'])
  assert.deepEqual(pictures, ['src/assets/process.png', 'src/assets/window.jpg'])
})

test('картинка уходит в ветку байт в байт, а чужую с тем же именем не затирает', async (t) => {
  const site = await gallery(t, { 'src/Page.tsx': `export function Page() {
  return (
    <main>
      <h1>Чай</h1>
      <img src="/tea.jpg" alt="" />
    </main>
  )
}
`, 'public/tea.jpg': jpg(1), '.gitignore': '.tasweer\n' }, { shared: true })
  const inBranch = (branch, file) => execFileSync('git', ['cat-file', 'blob', `${branch}:${file}`], { cwd: site.root, stdio: 'pipe' })
  let model = await site.replace('/tea.jpg', site.by('img'), 'чашка.png', png(1))
  const { branch } = await site.call('commit', { target: 'session', message: 'Чашка' })
  assert.deepEqual([inBranch(branch, 'public/chashka.png'), site.has('public/chashka.png')], [png(1), false])

  const send = async () => {
    await site.call('send-start', {})
    model = await site.until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
    if (model.delivery.status === 'failed') return model.delivery
    await site.call('send-go', { words: { branch: model.delivery.again ? undefined : 'pics', title: 'Чашка' } })
    model = await site.until((m) => !m.delivery && m.sessions[0].status === 'sent')
    return null
  }
  assert.equal(await send(), null)
  assert.deepEqual(inBranch('refs/remotes/origin/pics', 'public/chashka.png'), png(1))
  // A better version of the same file joins the same request.
  await site.replace('/chashka.png', site.by('img'), 'чашка.png', png(2))
  assert.equal(await send(), null)
  assert.deepEqual(inBranch('refs/remotes/origin/pics', 'public/chashka.png'), png(2))
  // Taken back here, it leaves the request too.
  await site.call('unstage', { uid: model.edits.find((e) => e.type === 'picture').uid })
  await site.call('edit', { edit: { type: 'text', id: site.by('h1'), index: 0, value: 'Кофе' } })
  assert.equal(await send(), null)
  assert.throws(() => inBranch('refs/remotes/origin/pics', 'public/chashka.png'))
  assert.match(inBranch('refs/remotes/origin/pics', 'src/Page.tsx').toString(), /Кофе[^]*tea\.jpg/)

  // Somebody else has put another picture under this name.
  await site.call('session-new', {})
  await site.replace('/tea.jpg', site.by('img'), 'чашка.png', png(3))
  fs.writeFileSync(path.join(site.root, 'public/chashka.png'), png(4))
  model = await site.call('model')
  assert.deepEqual(model.edits.map((e) => e.stale), [true, true])
  assert.deepEqual([(await site.call('apply', {})).applied, site.read('public/chashka.png')], [[], png(4)])
})

test('лёгкий файл встаёт на место тяжёлого, будто таким он и был', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import logo from './assets/logo.png'\n\nexport function Page() {\n  return (\n    <main>\n      <img src={logo} alt="" />\n      <img src="/tea.jpg" alt="" />\n    </main>\n  )\n}\n`,
    'src/assets/logo.png': png(9), 'public/tea.jpg': jpg(9),
  })
  await site.replace('/tea.jpg', site.by('img', 1), 'Чашка.png', png(2))
  await site.add({ after: site.by('img') }, [['Гора.jpg', jpg(1)], ['Река.png', png(1)]])
  const before = await site.changes()
  const { edits } = await site.lighten(['/src/assets/gora.jpg', webp(1)], ['/src/assets/reka.png', webp(2)], ['/chashka.png', webp(3)])
  assert.equal(edits.filter((e) => !e.quiet).length, 2, 'новых правок нет')
  const after = await site.changes()
  assert.deepEqual(after.pictures, ['public/chashka.webp', 'src/assets/gora.webp', 'src/assets/reka.webp'])
  assert.equal(after.code, before.code.replace('gora.jpg', 'gora.webp').replace('reka.png', 'reka.webp').replace('chashka.png', 'chashka.webp'))
  assert.deepEqual(Buffer.from(await (await fetch(`${site.url}/chashka.webp`)).arrayBuffer()), webp(3))
  // One step for all of them, there and back.
  await site.call('undo', {})
  assert.deepEqual(await site.changes(), before)
  await site.call('redo', {})
  await site.lighten(['/src/assets/gora.webp', webp(4)])
  await site.call('apply', {})
  assert.deepEqual([site.read('src/assets/gora.webp'), site.has('src/assets/gora.jpg'), site.has('public/chashka.png')], [webp(4), false, false])
  await assert.rejects(site.lighten(['/src/assets/net.png', webp(5)]), /уже нет/)
})

test('лёгкий файл не путают с картинкой, которая так же называется в другой папке', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import cup from '@/cups/gora.jpg'\n\nexport function Page() {\n  return (\n    <main>\n      <img src="/tea/a.jpg" alt="" />\n      <img src="/coffee/gora.jpg" alt="" />\n      <img src={cup} alt="" />\n    </main>\n  )\n}\n`,
    'public/tea/a.jpg': jpg(1), 'public/coffee/gora.jpg': jpg(2), 'src/cups/gora.jpg': jpg(3),
  }, { plugins: [{ name: 'alias', config: ({ root }) => ({ resolve: { alias: { '@': path.join(root, 'src') } } }) }] })
  await site.replace('/tea/a.jpg', site.by('img'), 'Гора.jpg', jpg(4))
  await site.replace('/coffee/gora.jpg', site.by('img', 1), 'Река.png', png(1))
  await site.replace('/src/cups/gora.jpg', site.by('img', 2), 'Чашка.png', png(2))
  const before = await site.changes()
  assert.deepEqual(before.pictures, ['public/coffee/reka.png', 'public/tea/gora.jpg', 'src/cups/chashka.png'])
  const { edits } = await site.lighten(['/tea/gora.jpg', webp(1)])
  assert.deepEqual(edits.filter((e) => e.stale), [])
  const after = await site.changes()
  assert.deepEqual(after.pictures, ['public/coffee/reka.png', 'public/tea/gora.webp', 'src/cups/chashka.png'])
  assert.equal(after.code, before.code.replace('+      <img src="/tea/gora.jpg"', '+      <img src="/tea/gora.webp"'))
  await site.call('apply', {})
  assert.match(site.read('src/Page.tsx').toString(), /cups\/chashka\.png[^]*tea\/gora\.webp[^]*coffee\/reka\.png/)
})

test('картинка проекта становится легче везде, где код её называет', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import hero, { x } from './assets/hero.png'
import data from './data.json'

export function Page() {
  return (
    <main style={{ backgroundImage: 'url("/pics/sky.png")' }}>
      <h1 className="bg-[url(/pics/sky.png)] p-2">Гора</h1>
      <img src={hero} alt={x} />
      <img src={data.image} alt="" />
    </main>
  )
}
`,
    'src/Other.tsx': `import mountain from "./assets/hero.png?v=1"\nimport big from './assets/big-hero.png'\n\nexport const Other = () => <img src={mountain ?? big} alt="" />\n`,
    'src/data.json': '{ "image": "/pics/tea.jpg", "other": "/pics/tea.jpg.bak" }\n',
    'src/index.css': '.a { background: url("./assets/hero.png") }\n',
    'src/assets/hero.png': png(1), 'src/assets/big-hero.png': png(2), 'public/pics/sky.png': png(3), 'public/pics/tea.jpg': jpg(1), 'public/pics/tea.webp': webp(9), 'public/pics/far.jpg': jpg(2),
  })
  let model = await site.lighten(['/src/assets/hero.png', webp(1)])
  assert.deepEqual(model.edits.filter((e) => !e.quiet).map((e) => [e.type, e.picture]), [['patch', { file: 'src/assets/hero.webp', was: 'src/assets/hero.png', src: '/src/assets/hero.png', name: 'hero.webp', light: true }]])
  await site.lighten(['/pics/tea.jpg', webp(2)])
  assert.deepEqual(await site.changes(), {
    code: `-import mountain from "./assets/hero.png?v=1"
+import mountain from "./assets/hero.webp"
-import hero, { x } from './assets/hero.png'
+import hero, { x } from './assets/hero.webp'
-.a { background: url("./assets/hero.png") }
+.a { background: url("./assets/hero.webp") }
-{ "image": "/pics/tea.jpg", "other": "/pics/tea.jpg.bak" }
+{ "image": "/pics/tea-2.webp", "other": "/pics/tea.jpg.bak" }`,
    pictures: ['public/pics/tea-2.webp', 'src/assets/hero.webp'],
  })
  // It is one edit, also when it is taken back.
  model = await site.call('unstage', { uid: model.edits[0].uid })
  assert.deepEqual(model.edits.map((e) => e.file).sort(), ['public/pics/tea-2.webp', 'src/data.json'])
  await site.lighten(['/pics/sky.png', webp(4)])
  assert.match((await site.changes()).code, /\+ +<main style=\{\{ backgroundImage: 'url\("\/pics\/sky\.webp"\)' \}\}>\n\+ +<h1 className="bg-\[url\(\/pics\/sky\.webp\)\] p-2">/)
  // Nobody but the data knows of it, so it has to go on by its name.
  await assert.rejects(site.lighten(['/pics/far.jpg', webp(3)]), /ждёт здесь файл \.jpg/)
})

test('легче предлагают сделать только ту картинку, которой это нужно', async (t) => {
  const mega = Buffer.alloc(1 << 20)
  const heavy = (head) => Buffer.concat([head, mega])
  const drawn = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><!--${' '.repeat(1 << 20)}--></svg>`)
  const moving = [Buffer.concat([png(1), Buffer.from('\0\0\0\x08acTL'), mega]), Buffer.concat([webp(1), Buffer.from('ANIM'), mega]), heavy(Buffer.from('GIF89a'))]
  assert.deepEqual([jpg(1), heavy(jpg(1)), heavy(png(1)), heavy(webp(1)), drawn, ...moving].map(isHeavy), [false, true, true, true, false, false, false, false])

  const site = await gallery(t, {
    'src/Page.tsx': `import hero from './assets/hero.jpg'\n\nexport function Page() {\n  return (\n    <main>\n      <img src={hero} alt="" />\n      <img src="/tea.jpg" alt="" />\n    </main>\n  )\n}\n`,
    'src/assets/hero.jpg': heavy(jpg(1)), 'public/tea.jpg': jpg(2), 'public/unknown.jpg': heavy(jpg(3)), 'public/steam.webp': moving[1],
  })
  const weigh = async (src) => {
    const [{ bytes, heavy }] = (await site.call('picture-weigh', { all: [src] })).weights
    return [bytes, heavy]
  }
  assert.deepEqual(await weigh('/src/assets/hero.jpg?t=1'), [mega.length + 8, true])
  assert.deepEqual(await weigh('/tea.jpg'), [8, false])
  // The code does not name it, and a lighter one can only come under the same name.
  assert.deepEqual((await site.call('picture-weigh', { all: ['/unknown.jpg'] })).weights, [{ bytes: mega.length + 8, file: 'public/unknown.jpg', heavy: true, itself: true }])
  const [edit] = (await site.lighten(['/unknown.jpg', jpg(5)])).edits
  assert.deepEqual([edit.type, edit.file, edit.picture.light, await weigh('/unknown.jpg')], ['asset', 'public/unknown.jpg', true, [8, false]])
  await assert.rejects(site.lighten(['/unknown.jpg', webp(5)]), /ждёт здесь файл \.jpg/)
  assert.deepEqual(await weigh('https://example.com/hero.jpg'), [null, false])
  const { weights } = await site.call('picture-weigh', { all: ['/steam.webp', '/tea.jpg'] })
  assert.deepEqual(weights, [{ bytes: moving[1].length, file: 'public/steam.webp', heavy: false, moves: true }, { bytes: 8, file: 'public/tea.jpg', heavy: false }])
  // One that is only going to be there weighs too.
  await site.add({ after: site.by('img') }, [['Гора.jpg', heavy(jpg(4))]])
  assert.deepEqual(await weigh('/src/assets/gora.jpg'), [mega.length + 8, true])
})

test('где код собирает адрес из данных, другая картинка ложится под прежнее имя, и остальные не меняются', async (t) => {
  const names = ['pies/apple', 'pies/cherry', 'pies/autumn', 'posts/tea/cover', 'images/day']
  const site = await gallery(t, {
    'src/Page.tsx': `import { cdn } from './cdn'

const pies = ['apple', 'cherry']
const season = 'autumn'

export function Page({ slug, isDark }) {
  const host = import.meta.env.VITE_HOST
  const folder = \`/posts/\${slug}\`
  return (
    <main style={{ backgroundImage: \`url(/images/\${isDark ? 'night' : 'day'}.jpg)\` }}>
      {pies.map((pie) => <img key={pie} src={\`/pies/\${pie}.jpg\`} alt="" />)}
      <img src={folder + '/cover.jpg'} alt="" />
      <img src={\`\${cdn}/pies/apple.jpg\`} alt="" />
      <img src={\`\${host}/pies/cherry.jpg\`} alt="" />
      <img src={\`/pies/\${season}.jpg\`} alt="" />
      {pies.map((pie) => <img key={pie} src={\`https://photos.example.com/\${pie}.jpg\`} alt="" />)}
    </main>
  )
}
`,
    'src/cdn.ts': 'export const cdn = import.meta.env.VITE_CDN\n',
    ...Object.fromEntries(names.map((name, i) => [`public/${name}.jpg`, jpg(i)])),
  })
  const ask = async (src, tag, n) => {
    const { why, places } = await site.call('image', { src, ids: [site.by(tag, n)] })
    return why ?? places.map(({ name, line, file, itself }) => (itself ? file : `${name} ${line}`)).join()
  }
  for (const [src, tag, n] of [['/pies/apple.jpg', 'img', 0], ['/pies/cherry.jpg', 'img', 0], ['/posts/tea/cover.jpg', 'img', 1], ['/images/day.jpg', 'main', 0]]) assert.equal(await ask(src, tag, n), `public${src}`)
  // Where the site has its pictures the code may leave to the settings.
  assert.deepEqual([await ask('/pies/apple.jpg', 'img', 2), await ask('/pies/cherry.jpg', 'img', 3), await ask('/pies/autumn.jpg', 'img', 4)], ['src 13', 'src 14', 'src 15'])
  // Another site keeps its files to itself.
  const refused = /собирает из данных, и вместе с ней сменились бы другие/
  assert.match(await ask('https://photos.example.com/apple.jpg', 'img', 5), refused)
  await assert.rejects(site.replace('https://photos.example.com/apple.jpg', site.by('img', 5), 'tea.jpg', jpg(9)), refused)

  const put = (n, bytes = jpg(n)) => site.replace('/pies/apple.jpg', site.by('img'), 'Чай.jpg', bytes)
  const shown = async (name) => Buffer.from(await (await fetch(`${site.url}/${name}.jpg`)).arrayBuffer())
  await put(8)
  const { edits } = await put(9)
  assert.deepEqual(edits.map((e) => [e.type, e.file, e.quiet, e.picture.src, e.id]), [['asset', 'public/pies/apple.jpg', undefined, '/pies/apple.jpg', site.by('img')]])
  assert.deepEqual(await site.changes(), { code: '', pictures: ['public/pies/apple.jpg'] })
  assert.deepEqual([await shown('pies/apple'), await shown('pies/cherry')], [jpg(9), jpg(1)])
  // What is in a file is of the kind that its name says.
  await assert.rejects(put(7, png(7)), /ждёт здесь файл \.jpg/)
  assert.deepEqual((await site.call('model')).edits.map((e) => e.kept), edits.map((e) => e.kept))

  await site.call('apply', {})
  assert.deepEqual([site.read('public/pies/apple.jpg'), site.read('public/pies/cherry.jpg')], [jpg(9), jpg(1)])
  await site.call('undo', {})
  assert.deepEqual([site.read('public/pies/apple.jpg'), await shown('pies/apple')], [jpg(0), jpg(9)])
  // With the picture that is there already nothing is left to change.
  assert.deepEqual((await put(0)).edits, [])
  assert.deepEqual(await shown('pies/apple'), jpg(0))
})

test('картинка, которую код берёт с сервера или из папки, тоже меняется под своим именем', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `const photos = Object.values(import.meta.glob('./photos/*.jpg', { eager: true, import: 'default' }))

export const Page = ({ post }) => (
  <main>
    <img src={post.image} alt="" />
    {photos.map((photo) => <img key={photo} src={photo} alt="" />)}
  </main>
)
`,
    'src/page.css': '.hero { background: url(/images/sky.jpg) }\n',
    'public/images/tea.jpg': jpg(1), 'public/images/sky.jpg': jpg(2), 'src/photos/one.jpg': jpg(3), 'src/photos/two.jpg': jpg(4),
  })
  await site.replace('/images/tea.jpg', site.by('img'), 'Чашка.jpg', jpg(5))
  await site.replace('/src/photos/two.jpg', site.by('img', 1), 'Мост.jpg', jpg(6))
  assert.deepEqual(await site.changes(), { code: '', pictures: ['public/images/tea.jpg', 'src/photos/two.jpg'] })
  // A place of the styles has this one too, and there it was not meant.
  assert.match((await site.call('image', { src: '/images/sky.jpg', ids: [site.by('img')] })).why, /приходит из данных/)
})

test('картинка статьи меняется в её файле Markdown, рядом с теми же словами', async (t) => {
  const far = 'https://photos.example.com/sky?w=1200'
  const site = await gallery(t, {
    'src/Page.tsx': `import tea from './help/tea.md?raw'\n\nexport const Page = ({ post }) => (\n  <main>\n    <article dangerouslySetInnerHTML={{ __html: tea }} />\n    <img src={post.cover} alt="" />\n    <img src="/images/cup.jpg" alt="" />\n  </main>\n)\n`,
    'src/help/tea.md': `---\ntitle: Чай\ncover: /images/cup.jpg\n---\n# Чай\n\nСначала греем чашку.\n\n![Чашка](/images/cup.jpg "Тёплая")\n\nПотом **завариваем**.\n\n![](/images/cup.jpg)\n\nИ ждём.\n\n![Небо](${far})\n\n![](./steps/one.jpg)\n\n![](/images/mint.jpg)\n`,
    'src/teas.ts': `export const teas = [{ photo: '/images/mint.jpg' }]\n`,
    'src/help/coffee.md': `---\ntitle: Кофе\ncover: "/images/bean.jpg"\n---\n<img src="/images/pot.jpg" alt="">\n`,
    'public/images/cup.jpg': jpg(1), 'public/images/bean.jpg': jpg(2), 'public/images/pot.jpg': jpg(3), 'public/images/mint.jpg': jpg(11), 'public/steps/one.jpg': jpg(4),
  })
  const article = site.by('article')
  const beside = { before: ['завариваем', 'Потом'], after: ['И ждём.'] }
  const { places } = await site.call('image', { src: '/images/cup.jpg', ids: [article], beside })
  assert.deepEqual(places, [{ file: 'src/help/tea.md', line: 13, name: null, about: null }])
  // The same file somewhere else on the page is not the one of the article.
  const fileOf = async (before) => (await site.call('image', { src: '/images/mint.jpg', ids: [article], beside: { before, after: [] } })).places.map((p) => p.file)
  assert.deepEqual([await fileOf(['И ждём.']), await fileOf(['Наши чаи'])], [['src/help/tea.md'], ['src/teas.ts']])
  await site.replace('/images/cup.jpg', article, 'Пар.jpg', jpg(5), { beside })
  await site.replace('/images/cup.jpg', article, 'Чай (новый).jpg', jpg(6), { beside: { before: ['Сначала греем чашку.', 'Чай'], after: ['Потом'] } })
  await site.replace(far, article, 'Небо.jpg', jpg(7), { beside: { before: ['И ждём.'], after: [] } })
  // An address may also be meant from the page.
  await site.replace('/steps/one.jpg', article, 'Шаг.jpg', jpg(8), { beside: { before: ['И ждём.'], after: [] } })
  // What an article tells of itself is shown by a tag of the code.
  await site.replace('/images/bean.jpg', site.by('img'), 'Зёрна.jpg', jpg(9))
  await site.replace('/images/pot.jpg', article, 'Джезва.jpg', jpg(10), { beside: { before: [], after: [] } })
  assert.deepEqual(await site.changes(), {
    code: `-![Чашка](/images/cup.jpg "Тёплая")
+![Чашка](/images/chay-novyy.jpg "Тёплая")
-![](/images/cup.jpg)
+![](/images/par.jpg)
-![Небо](${far})
+![Небо](/images/nebo.jpg)
-![](./steps/one.jpg)
+![](./steps/shag.jpg)
-cover: "/images/bean.jpg"
+cover: "/images/zerna.jpg"
-<img src="/images/pot.jpg" alt="">
+<img src="/images/dzhezva.jpg" alt="">`,
    pictures: ['chay-novyy', 'dzhezva', 'nebo', 'par', 'zerna'].map((name) => `public/images/${name}.jpg`).concat('public/steps/shag.jpg'),
  })
  // The page gets the new text at once.
  assert.match(await (await fetch(`${site.url}/src/help/tea.md?raw&import`)).text(), /chay-novyy\.jpg.*nebo\.jpg/s)
})

test('картинка из данных YAML и из того, что статья говорит о себе, меняется в своей записи', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import home from './home.md?raw'\nimport sorts from './sorts.yml?raw'\n\nexport const Page = ({ cards }) => (\n  <main>\n    {cards.map((card) => (\n      <img key={card.name} src={card.photo} alt="" />\n    ))}\n  </main>\n)\n`,
    'src/sorts.yml': '- name: Улун\n  photo: /images/cup.jpg # общий вид\n- name: Пуэр\n  photo: "/images/cup.jpg"\n- { name: Мята, photo: /images/cup.jpg }\n',
    'src/home.md': '---\nbanner:\n  title: Лавка\n  photo: /images/shop.jpg\n---\nСлова.\n',
    'public/images/cup.jpg': jpg(1), 'public/images/shop.jpg': jpg(2),
  })
  await Promise.all(['home.md', 'sorts.yml'].map((file) => fetch(`${site.url}/src/${file}?raw&import`)))
  const said = async (src, before, after, words) => (await site.call('image', { src, ids: [site.by('img')], beside: { before, after }, words })).places.map(({ file, line, name, about }) => [`${file}:${line}`, name, about])
  assert.deepEqual(await said('/images/cup.jpg', ['Улун'], ['Пуэр'], 'Улун'), [['src/sorts.yml:2', null, 'Улун']])
  assert.deepEqual(await said('/images/shop.jpg', [], [], 'Лавка'), [['src/home.md:4', null, 'Лавка']])
  // Where no block of the code is known around a picture, what stands beside it is enough.
  const next = { 'Улун': ['ulun.jpg', 3, [], ['Улун', 'Пуэр']], 'Мята': ['myata.jpg', 4, ['Пуэр'], ['Мята']] }
  for (const [words, [name, bytes, before, after]] of Object.entries(next)) await site.replace('/images/cup.jpg', words === 'Мята' ? [] : site.by('img'), name, jpg(bytes), { beside: { before, after }, words })
  await site.replace('/images/shop.jpg', site.by('img'), 'Дом.jpg', jpg(5), { words: 'Лавка' })
  assert.deepEqual(await site.changes(), {
    code: `-  photo: /images/cup.jpg # общий вид
+  photo: /images/ulun.jpg # общий вид
-- { name: Мята, photo: /images/cup.jpg }
+- { name: Мята, photo: /images/myata.jpg }
-  photo: /images/shop.jpg
+  photo: /images/dom.jpg`,
    pictures: ['public/images/dom.jpg', 'public/images/myata.jpg', 'public/images/ulun.jpg'],
  })
})

test('новая картинка встаёт между абзацами статьи, в её файле Markdown', async (t) => {
  const site = await gallery(t, {
    'src/Page.tsx': `import tea from './help/tea.md?raw'\nimport pot from './help/pot.md?raw'\n\nexport const Page = () => (\n  <main>\n    <article dangerouslySetInnerHTML={{ __html: tea + pot }} />\n  </main>\n)\n`,
    'src/help/tea.md': '# Чай\nГреем чашку.\n- раз\n- два\n\nИ ждём.',
    'src/help/pot.md': '![](./steps/one.jpg)\n\nПробуем.\n',
    'public/images/cup.jpg': jpg(1), 'public/steps/one.jpg': jpg(2), 'src/help/steps/one.jpg': jpg(3),
  })
  const words = (words) => ({ words })
  const put = async (seam, ...files) => {
    const pictures = await Promise.all(files.map(async ([name, bytes]) => ({ name, ...(await site.call('picture-keep', { data: bytes.toString('base64') })), width: 400, height: 300 })))
    return site.call('edit', { edit: [{ type: 'insert', seam, pictures }], title: 'Картинка', page: '/' })
  }
  const fits = async (seam) => (await site.call('fits', { edit: [{ type: 'insert', seam, pictures: [] }] })).why
  assert.deepEqual([await fits({ prev: words('Греем чашку.'), next: words('раз') }), await fits({ prev: words('Чай'), next: words('раз') })], [null, 'Этот текст приходит не из файлов проекта, и картинку сюда не поставить.'])
  assert.deepEqual((await site.call('model')).edits, [])
  const { edits } = await put({ prev: words('Греем чашку.'), next: words('раз') }, ['Чашка.jpg', jpg(4)], ['Чашка.jpg', jpg(5)])
  assert.deepEqual(edits.filter((e) => !e.quiet).map((e) => [e.type, e.file, e.picture.files]), [['patch', 'src/help/tea.md', ['public/images/chashka.jpg', 'public/images/chashka-2.jpg']]])
  await put({ prev: words('И ждём.'), before: ['И ждём.', 'два'] }, ['Часы.jpg', jpg(6)])
  await put({ next: words('Чай'), after: ['Чай', 'Греем чашку.'] }, ['Сад.jpg', jpg(7)])
  // Pictures of this text lie beside it.
  await put({ prev: { src: '/src/help/steps/one.jpg' }, next: words('Пробуем.') }, ['Глоток.jpg', jpg(8)])
  await site.call('apply', {})
  assert.equal(site.read('src/help/tea.md').toString(), '![](/images/sad.jpg)\n\n# Чай\nГреем чашку.\n\n![](/images/chashka.jpg)\n\n![](/images/chashka-2.jpg)\n\n- раз\n- два\n\nИ ждём.\n\n![](/images/chasy.jpg)')
  assert.equal(site.read('src/help/pot.md').toString(), '![](./steps/one.jpg)\n\n![](./steps/glotok.jpg)\n\nПробуем.\n')
  assert.deepEqual([site.read('public/images/chasy.jpg'), site.read('src/help/steps/glotok.jpg')], [jpg(6), jpg(8)])
  await site.call('undo', {})
  assert.deepEqual([site.has('public/images/chasy.jpg'), site.read('src/help/pot.md').toString()], [false, '![](./steps/one.jpg)\n\nПробуем.\n'])
})

test('картинку можно убрать из статьи, а только что поставленная уходит без следа', async (t) => {
  const TEA = '# Чай\n\n![Чашка](/images/cup.jpg)\n\nГреем чашку.\n\n![](/images/cup.jpg)\n\nИ ждём.\n'
  const site = await gallery(t, {
    'src/Page.tsx': `import tea from './help/tea.md?raw'\nimport cup from '/images/cup.jpg'\n\nexport const Page = () => (\n  <main>\n    <img src={cup} alt="" />\n    <article dangerouslySetInnerHTML={{ __html: tea }} />\n  </main>\n)\n`,
    'src/help/tea.md': TEA,
    'public/images/cup.jpg': jpg(1),
  })
  const { main, img, article } = Object.fromEntries(Object.values((await site.call('model')).elements).map((e) => [e.tag, e.id]))
  const take = (beside, src = '/images/cup.jpg', ids = [article, main]) => site.call('edit', { edit: [{ type: 'picture', gone: true, src, ids, ...(beside && { beside }) }], title: 'Картинка', page: '/' })
  const { edits } = await take({ before: ['Греем чашку.', 'Чай'], after: ['И ждём.'] })
  assert.deepEqual(edits.map((e) => [e.type, e.file, e.picture.name, e.picture.gone]), [['patch', 'src/help/tea.md', 'cup.jpg', true]])
  // The file stays: the page has it in another place too.
  const [kept] = [await site.call('picture-keep', { data: jpg(2).toString('base64') })]
  await site.call('edit', { edit: [{ type: 'insert', seam: { prev: { words: 'И ждём.' }, before: ['И ждём.', 'Греем чашку.'], after: [] }, pictures: [{ name: 'Часы.jpg', ...kept, width: 400, height: 300 }] }], title: 'Картинка', page: '/' })
  assert.deepEqual((await take({ before: ['И ждём.', 'Греем чашку.'], after: [] }, '/images/chasy.jpg')).edits.map((e) => e.uid), edits.map((e) => e.uid))
  await assert.rejects(take(null, '/images/cup.jpg', [img, main]), /приходит не из файлов проекта/)
  await site.call('apply', {})
  assert.deepEqual([site.read('src/help/tea.md').toString(), site.has('public/images/cup.jpg'), site.has('public/images/chasy.jpg')], ['# Чай\n\n![Чашка](/images/cup.jpg)\n\nГреем чашку.\n\nИ ждём.\n', true, false])
  await site.call('undo', {})
  assert.equal(site.read('src/help/tea.md').toString(), TEA)
})

test('тяжёлая картинка статьи становится легче, а чужая файлом проекта', async (t) => {
  const far = 'https://photos.example.com/cup?w=1200&h=800'
  const site = await gallery(t, {
    'src/Page.tsx': `import tea from './help/tea.md?raw'\n\nexport const Page = () => <article dangerouslySetInnerHTML={{ __html: tea }} />\n`,
    'src/help/tea.md': `# Чай\n\n![](/help/pot.jpg)\n\n![Чашка](${far.replace('&', '&amp;')})\n`,
    'public/more.md': '![](/help/pot.jpg)\n',
    'public/help/pot.jpg': Buffer.concat([jpg(1), Buffer.alloc(1 << 20)]),
  })
  assert.deepEqual((await site.call('picture-weigh', { all: ['/help/pot.jpg'] })).weights, [{ bytes: (1 << 20) + 8, file: 'public/help/pot.jpg', heavy: true }])
  await site.lighten(['/help/pot.jpg', webp(2)])
  const asked = { src: far, ids: [site.by('article')], beside: { before: ['Чай'], after: [] } }
  assert.deepEqual((await site.call('picture-named', { all: [asked] })).named, [true])
  const { kept } = await site.call('picture-keep', { data: jpg(3).toString('base64') })
  await site.call('picture-take', { pictures: [{ ...asked, kept, name: 'cup.jpg' }], title: 'Картинка в файлах проекта' })
  assert.deepEqual(await site.changes(), {
    code: `-![](/help/pot.jpg)
+![](/help/pot.webp)
-![Чашка](${far.replace('&', '&amp;')})
+![Чашка](/help/cup.jpg)
-![](/help/pot.jpg)
+![](/help/pot.webp)`,
    pictures: ['public/help/cup.jpg', 'public/help/pot.webp'],
  })
})

test('картинки с других сайтов становятся файлами проекта все сразу', async (t) => {
  const far = 'https://photos.example.com'
  const site = await gallery(t, {
    'src/Page.tsx': `import { guests } from './guests'\n\nexport function Page() {\n  return (\n    <main style={{ backgroundImage: 'url(${far}/sky?w=2400)' }}>\n      <img src="${far}/cup?w=1200&q=80" alt="Чашка" />\n      {guests.map((guest) => <img key={guest.name} src={guest.photo} alt={guest.name} />)}\n      {[1, 2].map((n) => <img key={n} src={\`${far}/pie-\${n}.jpg\`} alt="" />)}\n    </main>\n  )\n}\n`,
    'src/guests.ts': `export const guests = [\n  { name: 'Анна', photo: '${far}/face.jpg' },\n  { name: 'Тимур', photo: '${far}/face.jpg' },\n]\n`,
    'src/index.css': `.strip {\n  background: linear-gradient(#0003, #0003), url("${far}/strip.jpg?w=2400") center;\n}\n`,
    'src/assets/hero.jpg': jpg(1),
  })
  const [cup, guest, pie] = [0, 1, 2].map((n) => site.by('img', n))
  const shown = [
    { src: `${far}/cup?w=1200&q=80`, ids: [cup] }, { src: `${far}/sky?w=2400`, ids: [site.by('main')] },
    ...['Анна', 'Тимур'].map((words, i) => ({ src: `${far}/face.jpg`, ids: [guest], nth: [[i, 2]], words })),
    { src: `${far}/strip.jpg?w=2400`, ids: [cup], sheet: true },
    { src: `${far}/pie-1.jpg`, ids: [pie], nth: [[0, 2]] }, { src: `${far}/from-a-server.jpg`, ids: [cup] },
  ]
  assert.deepEqual((await site.call('picture-named', { all: shown })).named, [true, true, true, true, true, false, false])
  const files = { cup: jpg(2), sky: jpg(3), face: jpg(4), strip: jpg(5) }
  const take = async (list) => site.call('picture-take', { pictures: await Promise.all(list.map(async (one) => {
    const [name] = Object.keys(files).filter((key) => one.src.includes(key))
    return { ...one, kept: await site.keep(files[name] ?? jpg(6)), name: `${name}.jpg`, width: 800, height: 600 }
  })) })
  const { edits } = await take(shown)
  const { code, pictures } = await site.changes()
  assert.deepEqual(pictures, ['src/assets/cup.jpg', 'src/assets/face.jpg', 'src/assets/sky.jpg', 'src/assets/strip.jpg'])
  for (const line of ['<main style={{ backgroundImage: `url(${skyImg})` }}>', '<img src={cupImg} alt="Чашка" />', "{ name: 'Анна', photo: faceImg },", "{ name: 'Тимур', photo: faceImg },", 'background: linear-gradient(#0003, #0003), url("./assets/strip.jpg") center;']) assert.match(code, new RegExp(`\\+ *${line.replace(/[$(){}[\]]/g, '\\$&')}`))
  assert.doesNotMatch(code, /pie/, 'адрес собирает код')
  assert.ok(edits.length > 3)
  // One step takes all of it back.
  assert.deepEqual((await site.call('undo', {})).edits, [])
  await assert.rejects(take(shown.slice(-2)), /приходит из данных/)
})

test('что это за картинка, видно по содержимому, а не по имени', async () => {
  const root = temp('assets')
  const assets = new Assets(root)
  const keep = (...parts) => assets.keep(Buffer.concat(parts.map((p) => Buffer.from(p, 'latin1'))).toString('base64'))
  const kindOf = async (...parts) => (await keep(...parts)).kept.split('.')[1]
  const box = (brand) => ['\0\0\0\x18ftyp', brand, '\0\0\0\0mif1', brand]
  assert.equal(await kindOf('\x89PNG\r\n\x1a\n'), 'png')
  assert.equal(await kindOf('RIFF\0\0\0\0WEBPVP8 '), 'webp')
  assert.equal(await kindOf(...box('avif')), 'avif')
  assert.equal(await kindOf('\xef\xbb\xbf<?xml version="1.0"?>\n<!-- Figma -->\n<!DOCTYPE svg PUBLIC "a" "b">\n<svg width="1">'), 'svg')
  await assert.rejects(keep('<html><svg></svg></html>'), /PNG, JPEG, WebP/)
  await assert.rejects(keep(''), /PNG, JPEG, WebP/)
  if (process.platform !== 'darwin') await assert.rejects(keep(...box('heic')), /не показывают картинки HEIC/)
  // The same picture is kept once, and those that nothing needs go after a while.
  const { kept } = await assets.keep(png(1).toString('base64'))
  assert.equal((await assets.keep(png(1).toString('base64'))).kept, kept)
  const old = await assets.keep(png(2).toString('base64'))
  for (const name of [kept, old.kept]) fs.utimesSync(assets.file(name), 0, 0)
  assets.sweep(new Set([kept]))
  assert.deepEqual([assets.has(kept), assets.has(old.kept), assets.has('../../package.json')], [true, false, false])
  assert.equal(fs.readFileSync(path.join(root, '.tasweer/.gitignore'), 'utf8'), '*\n')
  assert.deepEqual([sizeOfSvg('<svg viewBox="0 0 24 12">'), sizeOfSvg('<svg width="10px" height="5">'), sizeOfSvg('<svg width="100%">')], [{ width: 24, height: 12, own: false }, { width: 10, height: 5, own: true }, null])
})

// A Mac opens photos of an iPhone, and has a command that makes them into what browsers show.
test('фото с айфона становится JPEG', { skip: process.platform !== 'darwin' }, async () => {
  const dir = temp('heic')
  const [from, to] = ['a.png', 'a.heic'].map((name) => path.join(dir, name))
  fs.writeFileSync(from, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
  execFileSync('sips', ['-z', '64', '64', from], { stdio: 'ignore' })
  execFileSync('sips', ['-s', 'format', 'heic', from, '--out', to], { stdio: 'ignore' })
  const { kept } = await new Assets(dir).keep(fs.readFileSync(to).toString('base64'))
  assert.match(kept, /\.jpg$/)
})

test('файл называется по-русски понятно и так, как соседи в папке', () => {
  const name = (given, about = {}) => nameFor({ given, kind: 'png', beside: [], ...about })
  assert.equal(name('Зелёный чай.PNG'), 'zelenyy-chay.png')
  assert.equal(name('Зелёный чай.PNG'.normalize('NFD')), 'zelenyy-chay.png')
  assert.equal(name('Hero Image.webp'), 'hero-image.png')
  assert.equal(name('photo.jpeg', { kind: 'jpg', was: 'src/assets/heroImage.png', beside: ['heroImage.png', 'coffeeBag.png'] }), 'heroImage2.jpeg')
  assert.equal(name('Чай (1).png', { beside: ['main_logo.svg', 'chay.jpg'] }), 'chay_2.png')
  assert.equal(name('IMG_1.jpg', { was: 'public/work-1.jpg', beside: ['work-1.jpg', 'work-2.jpg', 'work-3.jpg'] }), 'work-4.png')
  // What a camera, a messenger or a program has given says nothing.
  for (const given of ['Снимок экрана 2026-12-28 в 18.43.11.png', 'Screenshot 2026-12-28 at 6.43.11 PM.png', 'IMG_2041.png', 'photo_2026-12-28_18-43-11.png', 'Frame 1000002345.png', '6f1ed002ab5595859014ebf0951522d9.png', '山.png', '1.png']) {
    assert.equal(name(given, { was: 'public/hero-2.jpg', beside: ['hero.jpg', 'hero-2.jpg'] }), 'hero-3.png', given)
    assert.equal(name(given, { was: 'IMG_1.jpg', owner: 'CoffeeCard' }), 'coffee-card.png', given)
    assert.equal(name(given), 'picture.png', given)
  }
})

test('путь картинки в шаблоне Vue меняется на месте, без нового импорта', async (t) => {
  const page = `<script setup lang="ts">
import leaf from './assets/leaf.jpg'
</script>

<template>
  <main>
    <img src="@/assets/tea.jpg" alt="Чай">
    <img src="./assets/tea.jpg" alt="Тоже чай">
    <img src="/images/tea.jpg" alt="Чашка">
    <img :src="leaf" alt="Лист">
    <video poster="@/assets/tea.jpg" />
    <div class="bg-[url('/images/tea.jpg')]" />
  </main>
</template>
`
  const vue = {
    name: 'vue',
    config: ({ root }) => ({ resolve: { alias: { '@': path.join(root, 'src') } } }),
    transform: (code, id) => (id.endsWith('.vue') ? { code: 'export default {}', map: null } : undefined),
  }
  const site = await gallery(t, {
    'package.json': '{ "type": "module", "dependencies": { "vue": "^3" } }',
    'src/Page.vue': page, 'src/assets/tea.jpg': jpg(1), 'src/assets/leaf.jpg': jpg(2), 'public/images/tea.jpg': jpg(3),
  }, { plugins: [vue] })
  assert.deepEqual(await site.call('image', { ids: [site.by('img')], src: '/src/assets/tea.jpg' }), { why: null, places: [{ file: 'src/Page.vue', line: 7, name: 'src', about: null }] })
  await site.replace('/src/assets/tea.jpg', site.by('img'), 'Зелёный.png', png(1))
  await site.replace('/src/assets/tea.jpg', site.by('img', 1), 'Чёрный.png', png(2))
  await site.replace('/images/tea.jpg', site.by('img', 2), 'Чашка.png', png(3))
  await site.replace('/src/assets/leaf.jpg', site.by('img', 3), 'Белый.png', png(4))
  await site.replace('/src/assets/tea.jpg', site.by('video'), 'Красный.png', png(5))
  await site.replace('/images/tea.jpg', site.by('div'), 'Синий.png', png(7))
  await site.add({ after: site.by('video') }, [['Новый.png', png(6)]], { stretch: false, fluid: true })
  assert.deepEqual(await site.changes(), {
    code: `-import leaf from './assets/leaf.jpg'
+import belyy from './assets/belyy.png'
-    <img src="@/assets/tea.jpg" alt="Чай">
-    <img src="./assets/tea.jpg" alt="Тоже чай">
-    <img src="/images/tea.jpg" alt="Чашка">
-    <img :src="leaf" alt="Лист">
-    <video poster="@/assets/tea.jpg" />
-    <div class="bg-[url('/images/tea.jpg')]" />
+    <img src="@/assets/zelenyy.png" alt="Чай">
+    <img src="./assets/chernyy.png" alt="Тоже чай">
+    <img src="/images/chashka.png" alt="Чашка">
+    <img :src="belyy" alt="Лист">
+    <video poster="@/assets/krasnyy.png" />
+    <img src="@/assets/novyy.png" alt="" />
+    <div class="bg-[url('/images/siniy.png')]" />`,
    pictures: ['public/images/chashka.png', 'public/images/siniy.png', 'src/assets/belyy.png', 'src/assets/chernyy.png', 'src/assets/krasnyy.png', 'src/assets/novyy.png', 'src/assets/zelenyy.png'],
  })
})

test('картинка, из которой SvelteKit делает несколько, находится по тегу, а новая ложится туда же', async (t) => {
  readWith(compiler)
  const page = `<script lang="ts">
  import leaf from './leaf.jpg?enhanced'
  import plain from './leaf.jpg'
  import far from '$lib/far.jpg?enhanced'
</script>

<main>
  <enhanced:img src="./tea.jpg" alt="Чай" />
  <enhanced:img src={leaf} alt="Лист" />
  <img src={plain} alt="Тоже лист" />
  <enhanced:img src={far} alt="Издалека" />
  <enhanced:img src={data.photo} alt="Из данных" />
</main>
`
  const svelte = {
    name: 'svelte',
    config: ({ root }) => ({ resolve: { alias: { $lib: path.join(root, 'src/lib') } } }),
    transform: (code, id) => (id.endsWith('.svelte') ? { code: 'export default {}', map: null } : undefined),
  }
  const site = await gallery(t, {
    'package.json': '{ "type": "module", "devDependencies": { "svelte": "^5" } }',
    'src/pages/Page.svelte': page, 'src/pages/tea.jpg': jpg(1), 'src/pages/leaf.jpg': jpg(2), 'src/lib/far.jpg': jpg(3), 'src/lib/ready.png': png(9), 'public/shown.png': png(8),
  }, { plugins: [svelte] })
  const made = '/@imagetools/0123'
  assert.deepEqual(await site.call('image', { ids: [site.by('enhanced:img')], src: made }), { why: null, places: [{ file: 'src/pages/Page.svelte', line: 8, name: 'src', about: null }] })
  assert.match((await site.call('image', { ids: [site.by('enhanced:img', 3)], src: made })).why, /приходит из данных/)
  await site.replace(made, site.by('enhanced:img'), 'Зелёный.png', png(1))
  await site.replace(made, site.by('enhanced:img', 1), 'Белый.png', png(2))
  // One of the public folder cannot be made smaller by the build, so it comes to the others as a file of its own.
  await site.replace(made, site.by('enhanced:img', 2), 'Показанный.png', png(8))
  const { code, pictures } = await site.changes()
  assert.equal(code, `-  import leaf from './leaf.jpg?enhanced'
+  import belyy from './belyy.png?enhanced'
-  import far from '$lib/far.jpg?enhanced'
+  import pokazannyy from '$lib/pokazannyy.png?enhanced'
-  <enhanced:img src="./tea.jpg" alt="Чай" />
-  <enhanced:img src={leaf} alt="Лист" />
+  <enhanced:img src="./zelenyy.png" alt="Чай" />
+  <enhanced:img src={belyy} alt="Лист" />
-  <enhanced:img src={far} alt="Издалека" />
+  <enhanced:img src={pokazannyy} alt="Издалека" />`)
  assert.deepEqual(pictures, ['src/lib/pokazannyy.png', 'src/pages/belyy.png', 'src/pages/zelenyy.png'])
  // An import of the same file that is for something else is no good here, and one from another folder says that too what it is for.
  await site.call('clear', {})
  await site.replace(made, site.by('enhanced:img', 1), 'ready.png', png(9), { file: 'src/lib/ready.png' })
  assert.match((await site.changes()).code, /\+ {2}import ready from '(\$lib|\.\.\/lib)\/ready\.png\?enhanced'/)
})
