import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { createTwoFilesPatch } from 'diff'
import MagicString from 'magic-string'
import { digest } from '../src/assets.js'
import { addedAt, changedAt, changedFor, changedIn, Copies, revOf } from '../src/copies.js'
import { forPage } from '../src/next/marks.js'
import { Media, withoutService } from '../src/next/media.js'
import { askElsewhere } from '../src/next/moved.js'
import { pagesIn } from '../src/next/pages.js'
import { Sides } from '../src/next/sides.js'
import { framesIn, openFrame } from '../src/next/stage.js'
import { parseSource } from '../src/nodes.js'
import { Project } from '../src/project.js'
import { temp } from './site.js'

test('страницы сайта это файлы в app и pages, с тем, что стоит вокруг них', () => {
  const pages = pagesIn(
    [
      'src/app/layout.tsx', 'src/app/page.tsx', 'src/app/(shop)/layout.tsx', 'src/app/(shop)/products/[id]/page.tsx', 'src/app/(shop)/products/loading.tsx',
      'src/app/docs/[[...slug]]/page.mdx', 'src/app/blog/[...slug]/page.js', 'src/app/_parts/page.tsx', 'src/app/feed/(.)photo/page.tsx', 'src/app/api/route.ts',
      'src/app/team/page.tsx', 'src/app/team/@list/page.tsx',
      'src/pages/_app.tsx', 'src/pages/_document.tsx', 'src/pages/index.tsx', 'src/pages/about/index.tsx', 'src/pages/users/[name].tsx', 'src/pages/api/hello.ts', 'src/pages/404.tsx',
      'other/app/page.tsx',
    ],
    { src: 'src', ends: ['tsx', 'ts', 'jsx', 'js', 'mdx'] },
  )
  const at = Object.fromEntries(pages.map((page) => [page.path, page]))
  // The page of "app" and that of "pages" share an address: Next does not start with both, and here the last one stays.
  assert.deepEqual(Object.keys(at), ['/', '/about', '/blog/:slug+', '/docs/:slug*', '/products/:id', '/team', '/users/:name'])
  assert.deepEqual(at['/products/:id'], { path: '/products/:id', own: ['src/app/(shop)/products/[id]/page.tsx'], around: ['src/app/(shop)/products/loading.tsx', 'src/app/(shop)/layout.tsx', 'src/app/layout.tsx'] })
  assert.deepEqual(at['/users/:name'].around, ['src/pages/_app.tsx', 'src/pages/_document.tsx'])
  assert.deepEqual(at['/team'].own.sort(), ['src/app/team/@list/page.tsx', 'src/app/team/page.tsx'])
  assert.deepEqual(pagesIn(['app/page.tsx', 'src/app/page.tsx'], { src: '.' }).map((page) => page.own), [['app/page.tsx']])
  const listed = ['[lang]', 'tea/[id]', 'tea/[id]/edit', 'tea/new', 'tea-old', 'tea', '100%', '%D1%87%D0%B0%D0%B9', '.'].map((dir) => path.posix.join('app', dir, 'page.tsx'))
  assert.deepEqual(pagesIn(listed, { src: '.' }).map((page) => page.path), ['/', '/100%', '/tea', '/tea/new', '/tea/:id', '/tea/:id/edit', '/tea-old', '/чай', '/:lang'])
})

test('рядом с сайтом лежат только нужные файлы, а лишние уходят', async () => {
  const root = temp('copies')
  const has = (name) => fs.existsSync(path.join(root, name))
  fs.mkdirSync(path.join(root, '.tasweer/changed/old'), { recursive: true })
  fs.writeFileSync(path.join(root, changedAt('old/page.tsx')), '{}')
  const copies = new Copies(root)
  const [hero, card, photo] = [changedAt('src/hero.tsx'), addedAt('src/card.tsx'), addedAt('src/photo.png')]
  const about = (code, was) => JSON.stringify({ rev: revOf(was), code })
  copies.keep(new Map([[hero, about('новый', 'старый')], [card, 'карточка'], [photo, Buffer.from([1, 2])]]))
  assert.equal(has(changedAt('old/page.tsx')), false, 'остался от прошлого раза')
  assert.equal(changedIn(root, 'src/hero.tsx').code, 'новый')
  assert.deepEqual([...fs.readFileSync(path.join(root, photo))], [1, 2])

  // What has not changed is not written again: Next would make the page anew for nothing.
  const { mtimeMs } = fs.statSync(path.join(root, card))
  await new Promise((done) => setTimeout(done, 20))
  copies.keep(new Map([[hero, about('новее', 'старый')], [card, 'карточка']]))
  assert.equal(fs.statSync(path.join(root, card)).mtimeMs, mtimeMs)
  // A page that still has the old code may ask once more for a file that was added.
  assert.equal(has(photo), true)
  copies.keep(new Map([[card, 'карточка']]))
  assert.deepEqual([has(photo), has(card)], [false, true])
  // One that goes while Next is at work would not be missed, so it says that there is nothing.
  assert.deepEqual([fs.readFileSync(path.join(root, hero), 'utf8'), changedIn(root, 'src/hero.tsx')], ['null', null])
  const { mtimeMs: since } = fs.statSync(path.join(root, hero))
  await new Promise((done) => setTimeout(done, 20))
  copies.keep(new Map([[card, 'карточка']]))
  assert.equal(fs.statSync(path.join(root, hero)).mtimeMs, since)

  copies.keep(new Map([[hero, about('новый', 'старый')]]))
  assert.equal((await changedFor(root, 'src/hero.tsx', '\uFEFFстарый')).code, 'новый')
  // The drafts find their new places a moment after the file was saved.
  setTimeout(() => copies.keep(new Map([[hero, about('новый на другом', 'другой')]])), 60)
  assert.equal((await changedFor(root, 'src/hero.tsx', 'другой')).code, 'новый на другом')
  assert.equal(await changedFor(root, 'src/none.tsx', 'что угодно'), null)
})

test('код просит файлы там, где они лежат до записи', () => {
  const code = `import Card, { type Props } from '@/ui/card'
import type { Only } from '@/ui/card'
import photo from './photo.png?url'
export * from '@/ui/card'
export type * from '@/ui/card'
const Late = lazy(() => import('@/ui/card'))
const old = require('@/ui/card')
const words = '@/ui/card'
`
  const s = new MagicString(code)
  const moved = { '@/ui/card': '.tasweer/added/src/ui/card.tsx', './photo.png': '.tasweer/added/src/app/photo.png' }
  askElsewhere(s, parseSource(code, 'src/app/page.tsx'), (source) => moved[source] ?? null, 'src/app')
  assert.deepEqual(s.toString().split('\n'), [
    `import Card, { type Props } from "../../.tasweer/added/src/ui/card.tsx"`,
    `import type { Only } from '@/ui/card'`,
    `import photo from "../../.tasweer/added/src/app/photo.png?url"`,
    `export * from "../../.tasweer/added/src/ui/card.tsx"`,
    `export type * from '@/ui/card'`,
    `const Late = lazy(() => import("../../.tasweer/added/src/ui/card.tsx"))`,
    `const old = require("../../.tasweer/added/src/ui/card.tsx")`,
    `const words = '@/ui/card'`,
    '',
  ])
})

test('Next получает файлы с метками редактора, с черновиками, а Tailwind узнаёт и о новых классах', async () => {
  const root = temp('marks')
  const asked = []
  const loader = (file) => ({ resourcePath: path.join(root, file), addDependency: (one) => asked.push(path.relative(root, one)), getOptions: () => ({ root, src: 'src', classFile: path.join(root, '.tasweer/styles/classes.txt'), touchFile: path.join(root, '.tasweer/styles/touch.css') }) })
  const page = 'export default () => <h1>Чай</h1>\n'
  assert.match((await forPage(loader('src/page.tsx'), page)).code, /<h1 data-tsv="src\/page\.tsx:1:22">/)
  assert.deepEqual(asked, [changedAt('src/page.tsx')], 'черновик может появиться в любой момент')
  // Nobody marks what is no part of the site, and what cannot be read is left to Next.
  for (const [file, code] of [['node_modules/a/index.jsx', page], ['.tasweer/added/src/a.tsx', page], ['other/page.tsx', page], ['src/broken.tsx', '<h1>'], ['src/a.test.tsx', page], ['src/data.json', '{}']]) assert.deepEqual(await forPage(loader(file), code), { code })
  assert.match((await forPage(loader('src/old.js'), 'export default () => <p>Да</p>\n')).code, /data-tsv/, 'разметка может быть и в .js')

  new Copies(root).keep(new Map([[changedAt('src/page.tsx'), JSON.stringify({ rev: revOf(page), code: 'с черновиком', map: { mappings: '' } })]]))
  assert.deepEqual(await forPage(loader('src/page.tsx'), page), { rev: revOf(page), code: 'с черновиком', map: { mappings: '' } })

  const four = await forPage(loader('src/app/globals.css'), '@import "tailwindcss";\n')
  assert.match(four.code, /^@import "tailwindcss";\n\n@source ".*\/\.tasweer\/styles\/classes\.txt";\n@import "\.\.\/\.\.\/\.tasweer\/styles\/touch\.css";\n$/)
  // The page has them all in one sheet, together with those of the packages, and each of them says which one it was.
  const sign = (name, dot = '') => `${dot}tasweer-${name ? 'sheet' : 'others'} { --tasweer-file: "${name}"; }`
  assert.deepEqual(await forPage(loader('src/plain.css'), 'a { color: red }'), { code: `${sign('')} a { color: red }\n${sign('src/plain.css')}\n` })
  assert.deepEqual(await forPage(loader('src/a.module.scss'), '.a { gap: 0 }\n'), { code: `${sign('', '.')} .a { gap: 0 }\n\n${sign('src/a.module.scss', '.')}\n` })
  assert.equal((await forPage(loader('src/app/site.css'), '@import "tailwindcss";\n@theme { --a: 1px }\n')).code.indexOf('@source') > 0, true)
})

test('сервер и браузер: какой файл где может работать', () => {
  const files = {
    'app/page.tsx': "import { Menu } from '@/ui/menu'\nimport { Hero } from '@/ui/hero'\nexport default () => null",
    'app/layout.tsx': 'export default ({ children }) => children',
    'ui/menu.tsx': "'use client'\nimport { Item } from './item'\nexport const Menu = () => null",
    'ui/item.tsx': 'export const Item = () => null',
    'ui/hero.tsx': "import { teas } from '@/lib/teas'\nimport { Card } from './card'\nexport const Hero = () => null",
    'ui/card.tsx': 'export const Card = () => null',
    'lib/teas.ts': "import 'server-only'\nimport fs from 'node:fs'\nexport const teas = 1",
    'lib/save.ts': "'use server'\nimport fs from 'fs'\nexport async function save() {}",
    'ui/form.tsx': "import { save } from '@/lib/save'\nimport path from 'path'\nexport const Form = () => null",
    'ui/shell.tsx': "import { exec } from 'child_process'\nexport const Shell = () => null",
    'ui/broken.tsx': 'export const = ',
  }
  const at = (source, file) => {
    const to = source.startsWith('@/') ? source.slice(2) : source.startsWith('.') ? path.posix.join(path.posix.dirname(file), source) : null
    return to && (['', '.ts', '.tsx'].map((end) => to + end).find((name) => name in files) ?? null)
  }
  const sides = new Sides({ codeOf: (file) => files[file] ?? null, resolve: at })
  assert.deepEqual([...sides.still(['app/page.tsx', 'app/layout.tsx'])].sort(), ['app/layout.tsx', 'app/page.tsx', 'lib/teas.ts', 'ui/card.tsx', 'ui/hero.tsx'])
  assert.deepEqual(['ui/menu.tsx', 'ui/item.tsx', 'ui/card.tsx', 'ui/form.tsx', 'ui/broken.tsx', 'ui/none.tsx'].filter((file) => !sides.isFit(file)), [])
  assert.deepEqual(['ui/hero.tsx', 'ui/shell.tsx', 'lib/teas.ts'].filter((file) => sides.isFit(file)), [])
  files['lib/teas.ts'] = 'export const teas = 1'
  assert.equal(sides.isFit('ui/hero.tsx'), true, 'файл стал другим')
})

test('компоненты стоят там, где сайт показывает страницу', () => {
  const codes = { 'src/app/layout.tsx': 'return children', 'src/app/(shop)/layout.tsx': '<html lang="ru">', 'src/app/(shop)/products/layout.tsx': '<div>', 'src/app/[locale]/layout.tsx': '<html lang={locale}>', 'src/pages/_app.tsx': '', 'src/pages/shop/_app.tsx': '' }
  const about = { src: 'src', ends: ['tsx'], codeOf: (file) => codes[file] }
  assert.deepEqual(framesIn(Object.keys(codes), about), ['src/app/(shop)/layout.tsx', 'src/app/[locale]/layout.tsx', 'src/pages/_app.tsx'])
  assert.deepEqual(framesIn(['src/app/layout.tsx', 'src/app/(shop)/products/layout.tsx'], about), ['src/app/layout.tsx'])

  const opened = (code) => {
    const s = new MagicString(code)
    const isOpen = openFrame(s, parseSource(code, 'app/layout.tsx'), './stage.js')
    return isOpen ? s.toString() : null
  }
  const [IS, END] = ['globalThis.tasweerStaged?.() ? <TasweerStage /> : ', '\nimport TasweerStage from "./stage.js"\n']
  assert.equal(opened('export default ({ children }) => <body>{children}</body>'), `export default ({ children }) => <body>{${IS}children}</body>${END}`)
  assert.equal(opened('export default (props) => <body>{props.children}</body>'), `export default (props) => <body>{${IS}props.children}</body>${END}`)
  assert.equal(opened('export default ({ Component, pageProps }) => <Theme><Component {...pageProps} /></Theme>'), `export default ({ Component, pageProps }) => <Theme>{${IS}<Component {...pageProps} />}</Theme>${END}`)
  assert.equal(opened('export default ({ Component }) => <Component />'), `export default ({ Component }) => (${IS}<Component />)${END}`)
  assert.equal(opened('export default () => <body><Menu /></body>'), null)
})

test('картинка страницы узнаётся по адресу, который дал ей Next', async () => {
  const files = { 'src/leaf.png': Buffer.from('лист'), 'src/shop/leaf.png': Buffer.from('другой лист'), 'src/cup.svg': Buffer.from('<svg/>'), 'src/cup.tsx': Buffer.from('') }
  const asked = []
  const media = new Media({ files: () => Object.keys(files), bytes: (file) => files[file] ?? null, ask: async (address) => (asked.push(address), files['src/shop/leaf.png']) })
  assert.ok(digest(files['src/leaf.png']) !== digest(files['src/shop/leaf.png']))
  assert.equal(media.fileAt('/_next/static/media/cup.0k~3d-x_1.svg'), 'src/cup.svg')
  assert.equal(media.fileAt('/shop/_next/static/chunks/media/cup.abc123.svg?x=1'), 'src/cup.svg')
  assert.equal(media.fileAt('/photos/cup.svg'), null)
  // Two are called the same: what is in them tells.
  const leaf = '/_next/static/media/leaf.3tezm1xm.png'
  assert.equal(media.fileAt(leaf), null)
  await media.meet(leaf)
  await media.meet(leaf)
  assert.deepEqual([media.fileAt(leaf), asked], ['src/shop/leaf.png', [leaf]])
  assert.equal(withoutService('/_next/image?url=%2Fphoto.png&w=640&q=75', '/_next/image'), '/photo.png')
  assert.equal(withoutService('/_next/image/?url=%2Fphoto.png&w=640', '/_next/image'), '/photo.png')
  assert.equal(withoutService('/shop/_next/image/?url=%2Fshop%2Fphoto.png&w=640', '/shop/_next/image/'), '/shop/photo.png')
  assert.equal(withoutService('/photo.png?w=640', '/_next/image'), '/photo.png?w=640')
})

test('блок, который отвечает на нажатия, не переносится туда, где страницу собирает только сервер', async () => {
  const root = temp('still')
  fs.mkdirSync(path.join(root, 'src'))
  const put = (name, text) => fs.writeFileSync(path.join(root, 'src', name), text)
  put('panel.tsx', `"use client"
export function Panel() {
  return (
    <div>
      <button onClick={() => alert('Чай')}>Позвать</button>
      <p onClick="нет">Просто слова</p>
      <span><b ref={(el) => el?.focus()}>Внимание</b></span>
    </div>
  )
}
`)
  put('page.tsx', 'export default function Page() {\n  return <main>\n    <h1>Чай</h1>\n  </main>\n}\n')
  put('other.tsx', '"use client"\nexport const Other = () => <main>\n  <h1>Чай</h1>\n</main>\n')
  const project = new Project({ root, resolve: async () => null, known: { still: (file) => file === 'src/page.tsx' } })
  const { elements } = await project.model()
  const id = (tag, file) => Object.values(elements).find((el) => el.tag === tag && el.file === file).id
  const move = (tag, file) => project.track(() => project.stage({ type: 'move', id: id(tag, 'src/panel.tsx'), place: { after: id('h1', file) } }))
  for (const tag of ['button', 'span']) await assert.rejects(move(tag, 'src/page.tsx'), /страницу собирает только сервер/)
  await move('p', 'src/page.tsx')
  await move('button', 'src/other.tsx')
  assert.equal(project.edits.length, 4, 'два блока ушли, и каждый это уход и приход')
})

test('блоки в новом файле .js правятся ещё до записи, а файл без блоков остаётся просто текстом', async () => {
  const root = temp('born')
  fs.mkdirSync(path.join(root, 'src'))
  const page = 'export default function Page() {\n  return (\n    <main>\n      <h1>Чай</h1>\n    </main>\n  )\n}\n'
  fs.writeFileSync(path.join(root, 'src/page.js'), page)
  const project = new Project({ root, resolve: async () => null, known: { loose: true } })
  const added = createTwoFilesPatch('src/Note.js', 'src/Note.js', '', 'export const Note = () => <aside>Скидка</aside>\n')
  await project.track(() => project.stagePatches([
    { file: 'src/page.js', before: page, after: `import { Note } from './Note'\n${page.replace('</h1>', '</h1>\n      <Note />')}` },
    { file: 'src/Note.js', created: true, patch: added },
    { file: 'src/prices.js', before: null, after: 'export const prices = [1, 2]\n' },
  ], 'task', 'Скидка'))
  assert.deepEqual(['page', 'Note', 'prices'].map((name) => project.isModule(`src/${name}.js`)), [true, true, false])
  const { elements } = await project.model()
  const aside = Object.values(elements).find((el) => el.tag === 'aside')
  await project.track(() => project.stage({ type: 'text', id: aside.id, index: 0, value: 'Скидка 10%' }))
  // The drafts of a session that is opened again are taken the same way.
  const again = new Project({ root, resolve: async () => null, known: { loose: true } })
  Object.assign(again, { edits: project.edits, sources: project.sources })
  assert.equal(again.isModule('src/Note.js'), true)
  await project.write()
  assert.match(fs.readFileSync(path.join(root, 'src/Note.js'), 'utf8'), /<aside>Скидка 10%<\/aside>/)
  assert.equal(fs.readFileSync(path.join(root, 'src/prices.js'), 'utf8'), 'export const prices = [1, 2]\n')
})
