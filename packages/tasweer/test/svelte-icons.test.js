import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import * as compiler from 'svelte/compiler'
import { IconBook } from '../src/iconbook.js'
import { apartIn, fileApart, fromSet, iconOf } from '../src/icons.js'
import { partsOf } from '../src/packages.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { readWith } from '../src/sveltefile.js'
import { temp } from './site.js'

readWith(compiler)

const shape = (name, d) => `<script>\n  import Icon from '../Icon.svelte'\n  let props = $props()\n</script>\n\n<Icon name="${name}" {...props}><path d="${d}" /></Icon>\n`
/** Sets of icons laid out as the known ones are: files of Svelte, some behind files of one line. */
const SETS = {
  '@lucide/svelte/package.json': '{ "name": "@lucide/svelte", "version": "1.0.0", "type": "module", "exports": { ".": { "svelte": "./dist/lucide-svelte.js", "default": "./dist/lucide-svelte.js" }, "./icons/*": { "svelte": "./dist/icons/*.js", "default": "./dist/icons/*.js" } } }',
  '@lucide/svelte/dist/lucide-svelte.js': "export * from './icons/index.js'\nexport * from './aliases.js'\nexport { default as Icon } from './Icon.svelte'\nexport const VERSION = '1'\n",
  '@lucide/svelte/dist/aliases.js': "export { default as HomeIcon, default as Home } from './icons/house.js'\n",
  '@lucide/svelte/dist/icons/index.js': "export { default as House } from './house.js'\nexport { default as ArrowDown01 } from './arrow-down-0-1.js'\nexport { default as Broken } from './broken.js'\n",
  '@lucide/svelte/dist/icons/house.js': "/** @license ISC */\nexport { default } from './house.svelte'\n",
  '@lucide/svelte/dist/icons/home.js': "export { default } from './house.js'\n",
  '@lucide/svelte/dist/icons/arrow-down-0-1.js': "export { default } from './arrow-down-0-1.svelte'\n",
  '@lucide/svelte/dist/icons/broken.js': "export { default } from './broken.svelte'\n",
  '@lucide/svelte/dist/Icon.svelte': '<script>\n  let { name, size = 24, class: className, children, ...rest } = $props()\n</script>\n\n<svg width={size} height={size} {...rest} class={[\'lucide\', name && `lucide-${name}`, className]}>{@render children?.()}</svg>\n',
  '@lucide/svelte/dist/icons/house.svelte': shape('house', 'M1 1h2'),
  '@lucide/svelte/dist/icons/arrow-down-0-1.svelte': shape('arrow-down-0-1', 'M5 5h5'),
  '@lucide/svelte/dist/icons/broken.svelte': '<script>\n  throw new Error("нет")\n</script>\n',
  // Without a word on what may be taken from it, and with names that end so.
  'heros-svelte/package.json': '{ "name": "heros-svelte", "version": "3.0.0", "type": "module", "main": "index.js", "svelte": "index.js" }',
  'heros-svelte/index.js': "export { default as HeartIcon } from './HeartIcon.svelte'\nexport { default as StarIcon } from './StarIcon.svelte'\n",
  'heros-svelte/HeartIcon.svelte': '<svg {...$$restProps}><path d="M9 9" /></svg>\n',
  'heros-svelte/StarIcon.svelte': '<svg {...$$restProps}><path d="M8 8" /></svg>\n',
}
function put(root, files) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
}
function site(t, files = {}) {
  const root = temp('svelte-icons')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  put(path.join(root, 'node_modules'), SETS)
  put(root, { 'package.json': '{ "name": "x", "type": "module", "devDependencies": { "svelte": "5" } }', ...files })
  for (const name of ['svelte', 'esm-env', 'clsx']) fs.symlinkSync(path.join(import.meta.dirname, '../../../node_modules', name), path.join(root, 'node_modules', name))
  return root
}

test('набор иконок для Svelte рисуется без страницы', async (t) => {
  const root = site(t)
  const book = new IconBook(() => path.join(root, 'src/Page.svelte'), 'svelte')
  t.after(() => book.close())
  assert.deepEqual(await book.all('@lucide/svelte'), [['ArrowDown01'], ['Broken'], ['Home', 'House', 'HomeIcon'], ['Icon']])
  const [house, broken, none] = await book.draw('@lucide/svelte', ['House', 'Broken', 'Nothing'], { size: 16, class: 'size-4' })
  assert.equal(house, '<svg width="16" height="16" class="lucide lucide-house size-4"><path d="M1 1h2"></path></svg>')
  assert.deepEqual([broken, none], [null, null])
  assert.deepEqual(await book.all('heros-svelte'), [['HeartIcon'], ['StarIcon']])
  assert.equal(await book.all('not-installed-icons'), null)
  const find = (svg, called = []) => book.find({ sources: ['@lucide/svelte', 'heros-svelte'], svg, makers: [{ called, look: {} }] })
  const svg = (d, name = '') => `<svg class="lucide ${name}" width="24"><path d="${d}"></path></svg>`
  const named = async (...asked) => (await find(...asked)).map(({ source, names }) => [source, names[0]])
  assert.deepEqual(await named(svg('M1 1h2'), ['HouseIcon']), [['@lucide/svelte', 'Home']], 'имя из кода страницы')
  assert.deepEqual(await named(svg('M5 5h5', 'lucide-arrow-down-0-1'), ['Down']), [['@lucide/svelte', 'ArrowDown01']], 'имя из класса рисунка')
  assert.deepEqual(await named(svg('M8 8')), [['heros-svelte', 'StarIcon']], 'сам рисунок')
  assert.deepEqual(await named(svg('M7 7')), [])
})

test('иконка, взятая из своего файла, узнаётся по его адресу', () => {
  const of = (source, imported = 'default') => fromSet({ source, imported })
  assert.deepEqual(of('@lucide/svelte', 'House'), { source: '@lucide/svelte', name: 'House' })
  assert.deepEqual(of('@lucide/svelte/icons/arrow-right'), { source: '@lucide/svelte', name: 'ArrowRight', apart: '@lucide/svelte/icons/arrow-right' })
  assert.deepEqual(of('@tabler/icons-svelte/icons/bolt'), { source: '@tabler/icons-svelte', name: 'IconBolt', apart: '@tabler/icons-svelte/icons/bolt' })
  assert.deepEqual(of('phosphor-svelte/lib/HeartIcon.svelte'), { source: 'phosphor-svelte', name: 'HeartIcon', apart: 'phosphor-svelte/lib/HeartIcon.svelte' })
  // For React the default of a file is no icon that is known, as it was.
  for (const source of ['lucide-react/icons/house', '@lucide/svelte', './icons/house.svelte', '$lib/icons/house']) assert.equal(of(source), null, source)
  assert.equal(fromSet({ source: '@lucide/svelte', imported: 'Icon', typeOnly: true }), null)
  const mod = parseModule('src/Page.svelte', "<script>\n  import * as Icons from '@lucide/svelte'\n  import Bell from '@lucide/svelte/icons/bell'\n</script>\n\n<Icons.House />\n<Bell />\n")
  assert.deepEqual([iconOf(mod, 'Icons.House'), iconOf(mod, 'Bell').name, iconOf(mod, 'Icons')], [{ source: '@lucide/svelte', name: 'House', whole: 'Icons' }, 'Bell', null])
})

test('файл иконки ищется там, откуда её разрешает брать пакет', (t) => {
  const root = site(t)
  const [lucide, heros] = ['@lucide/svelte', 'heros-svelte'].map((name) => path.join(root, 'node_modules', name))
  assert.deepEqual([...partsOf(lucide, 'icons').keys()].sort(), ['icons/arrow-down-0-1', 'icons/broken', 'icons/home', 'icons/house', 'icons/index'])
  assert.equal(partsOf(lucide, 'icons').get('icons/house'), path.join(lucide, 'dist/icons/house.js'))
  assert.ok(partsOf(heros, '.').has('StarIcon.svelte'))
  const apart = [{ apart: '@lucide/svelte/icons/house' }]
  assert.equal(apartIn(root, '@lucide/svelte', 'ArrowDown01', apart), '@lucide/svelte/icons/arrow-down-0-1')
  assert.equal(apartIn(root, '@lucide/svelte', 'HomeIcon', apart), '@lucide/svelte/icons/home')
  assert.equal(apartIn(root, '@lucide/svelte', 'Nothing', apart), null)
  assert.equal(apartIn(root, '@lucide/svelte', 'House', []), null)
  assert.equal(apartIn(root, '@lucide/svelte', 'House', [...apart, {}, {}]), null, 'большинство берёт иконки из набора целиком')
  assert.equal(apartIn(root, 'heros-svelte', 'Star', [{ apart: 'heros-svelte/HeartIcon.svelte' }]), null, 'файла с таким именем нет')
  assert.equal(apartIn(root, 'heros-svelte', 'StarIcon', [{ apart: 'heros-svelte/HeartIcon.svelte' }]), 'heros-svelte/StarIcon.svelte')
  assert.equal(fileApart(root, '@lucide/svelte/icons/house'), path.join(lucide, 'dist/icons/house.js'))
  for (const source of ['@lucide/svelte', 'svelte/store', './icons/house', 'missing-svelte-icons/house']) assert.equal(fileApart(root, source), null, source)
})

test('новая иконка берётся так же, как соседние', async (t) => {
  const page = "<script>\n  import House from '@lucide/svelte/icons/house'\n  import { StarIcon } from 'heros-svelte'\n</script>\n\n<h1><House size={20} /> Дом</h1>\n<StarIcon />\n"
  const root = site(t, { 'src/Page.svelte': page })
  const project = new Project({ root, resolve: async () => null })
  const mod = project.read('src/Page.svelte')
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const now = () => project.drafted().find((d) => d.file === 'src/Page.svelte')?.code ?? page
  await project.stage({ type: 'icon', id: id('House'), was: 'House', name: 'ArrowDown01', source: '@lucide/svelte' })
  assert.equal(now(), page.replace("House from '@lucide/svelte/icons/house'", "ArrowDown01 from '@lucide/svelte/icons/arrow-down-0-1'").replace('<House', '<ArrowDown01'))
  await project.stage({ type: 'insert', place: { after: id('h1') }, icon: { name: 'HeartIcon', source: 'heros-svelte', props: {} } })
  assert.match(now(), /import \{ HeartIcon, StarIcon \} from 'heros-svelte'/)
  assert.match(now(), /<\/h1>\n<HeartIcon \/>\n<StarIcon \/>/)
})
