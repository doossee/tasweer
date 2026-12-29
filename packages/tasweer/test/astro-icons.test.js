import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { IconBook } from '../src/iconbook.js'
import { apartIn, fromSet, iconOf, isSet } from '../src/icons.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { temp } from './site.js'

const data = (name, d) => `import createLucideIcon from '../createLucideIcon';\nimport type { LucideIconData } from '../types'\n\nconst iconData: LucideIconData = {"name":"${name}","size":24,"node":[["path",{"d":"${d}","key":"a"}],["g",{},[["circle",{"cx":"1","cy":-2}]]]],"aliases":[]};\n\n/** @preview data:image/svg+xml;base64,[["]] */\nconst One = createLucideIcon(iconData);\n\nexport default One;\n`
/** Sets of icons laid out as the known ones are. */
const SETS = {
  '@lucide/astro/package.json': '{ "name": "@lucide/astro", "version": "1.0.0", "type": "module", "exports": { ".": { "import": "./src/lucide-astro.ts" }, "./icons/*": { "import": "./src/icons/*.ts" } } }',
  '@lucide/astro/src/lucide-astro.ts': "export * from './icons/index';\nexport * as icons from './icons/index';\nexport * from './aliases';\nexport * from './types';\nexport { default as createLucideIcon } from './createLucideIcon';\nexport { default as Icon } from './Icon.astro';\n",
  '@lucide/astro/src/types.ts': "import type { X } from 'astro/types'\nexport type IconProps = X\n",
  '@lucide/astro/src/createLucideIcon.ts': "import Icon from './Icon.astro'\nexport default (icon: unknown) => Icon\n",
  '@lucide/astro/src/Icon.astro': '---\nconst { size = 24, icon, ...rest } = Astro.props\n---\n\n<svg {...rest}>{icon.node.map(([Tag, attrs]) => <Tag {...attrs} />)}<slot /></svg>\n',
  '@lucide/astro/src/aliases.ts': "export {\n  /** @deprecated use {@link House} instead. */\n  default as Home\n} from './icons/house'\nexport { default as HouseIcon } from './icons/house'\n",
  '@lucide/astro/src/icons/index.ts': "export { default as House } from './house';\nexport { default as Bell } from './bell';\n",
  '@lucide/astro/src/icons/house.ts': data('house', 'M1 1h2'),
  '@lucide/astro/src/icons/bell.ts': data('bell', 'M5 5h5'),
  // Whoever asks for a set as Node does gets another file.
  '@tabler/icons-astro/package.json': '{ "name": "@tabler/icons-astro", "version": "3.0.0", "type": "module", "exports": { ".": { "node": "./all.cjs", "import": "./all.mjs" } } }',
  '@tabler/icons-astro/all.cjs': 'throw new Error("нет")\n',
  '@tabler/icons-astro/all.mjs': 'export{default as IconHeart}from"./heart.mjs";export{default as IconHeartFilled}from"./heart-filled.mjs";\n',
  '@tabler/icons-astro/heart.mjs': 'import c from"./create.mjs";const I=c("heart",[["path",{d:"M9 9"}]],"outline");export{I as default};\n',
  '@tabler/icons-astro/heart-filled.mjs': 'import c from"./create.mjs";const I=c("heart-filled",[["path",{d:"M9 8"}]],"filled");export{I as default};\n',
  // One tag of the drawing for all of them.
  'lucide-astro/package.json': '{ "name": "lucide-astro", "version": "0.500.0", "type": "module", "exports": { ".": { "import": "./dist/index.js" }, "./*": { "import": "./dist/*.astro" } } }',
  'lucide-astro/dist/index.js': "export { default as Cup } from './Cup.astro'\n",
  'lucide-astro/dist/.Layout.astro': "---\nconst size = Astro.props.size\nconst props = Object.assign({ 'viewBox': '0 0 20 20', 'width': size ?? 20, 'height': size ?? 20, 'stroke': 'currentColor', 'fill': 'none' }, Astro.props)\n---\n\n<svg {...props} class:list={['lucide']}><slot /></svg>\n",
  'lucide-astro/dist/Cup.astro': '---\nimport Layout from \'./.Layout.astro\'\n---\n\n<Layout iconName="cup" {...Astro.props}>\n\t<path d="M7 7" />\n</Layout>\n',
  // Without a list, and with nothing but the tag that comes to the page.
  'phosphor-astro/package.json': '{ "name": "phosphor-astro", "version": "2.0.0" }',
  'phosphor-astro/Tea.astro': '---\nexport type Props = object\n---\n<svg {...Astro.props} viewBox="0 0 256 256" fill="currentColor"><path d="M3 3"/></svg>\n',
  'phosphor-astro/README.md': '# Icons\n',
  // Nothing but files, and the folder that they are in has another name inside.
  '@tabler/icons/package.json': '{ "name": "@tabler/icons", "version": "3.0.0", "exports": { "./*": "./icons/*", "./tabler-nodes-outline.json": "./tabler-nodes-outline.json" } }',
  '@tabler/icons/icons/outline/cup.svg': '<!--\ntags: [tea]\n-->\n<svg\n  xmlns="http://www.w3.org/2000/svg"\n  width="24"\n  viewBox="0 0 24 24"\n  fill="none"\n>\n  <path d="M2 2" />\n</svg>\n',
  '@tabler/icons/icons/outline/arrow-left.svg': '<svg viewBox="0 0 24 24"><path d="M2 3" /></svg>\n',
  '@tabler/icons/icons/outline/360-view.svg': '<svg viewBox="0 0 24 24"><path d="M2 4" /></svg>\n',
  '@tabler/icons/icons/filled/cup.svg': '<svg viewBox="0 0 24 24"><path d="M2 5" /></svg>\n',
  'nothing-astro-icons/package.json': '{ "name": "nothing-astro-icons", "version": "1.0.0", "main": "index.js" }',
  'nothing-astro-icons/index.js': 'export const Nothing = 1\n',
}
function put(root, files) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
}
function site(t, files = {}) {
  const root = temp('astro-icons')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  put(path.join(root, 'node_modules'), SETS)
  put(root, { 'package.json': '{ "name": "x", "type": "module", "dependencies": { "astro": "7" } }', ...files })
  return root
}

test('наборы иконок для Astro рисуются без Astro', async (t) => {
  const root = site(t)
  const book = new IconBook(() => path.join(root, 'src/pages/index.astro'), 'astro')
  t.after(() => book.close())
  assert.deepEqual(await book.all('@lucide/astro'), [['Bell'], ['Home', 'House', 'HouseIcon']], 'всё, что само ничего не рисует, не иконка')
  const [house] = await book.draw('@lucide/astro', ['House'], { size: 16, color: 'red', 'stroke-width': 1, class: 'size-4' })
  assert.equal(house, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="red" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1h2"></path><g><circle cx="1" cy="-2"></circle></g></svg>')
  const [lines, filled] = await book.draw('@tabler/icons-astro', ['IconHeart', 'IconHeartFilled'], { color: 'currentColor', stroke: 1.5 })
  assert.match(lines, /fill="none" stroke="currentColor" stroke-width="1.5".*<path d="M9 9">/)
  assert.match(filled, /fill="currentColor" stroke="none".*<path d="M9 8">/)
  assert.deepEqual(await book.draw('lucide-astro', ['Cup'], { size: 12 }), ['<svg viewBox="0 0 20 20" width="12" height="12" stroke="currentColor" fill="none"><path d="M7 7" /></svg>'])
  assert.deepEqual(await book.draw('phosphor-astro', ['Tea'], { size: 12, color: 'red' }), ['<svg viewBox="0 0 256 256" fill="currentColor" color="red"><path d="M3 3"/></svg>'], 'о размере такая иконка ничего не знает')
  assert.deepEqual([await book.all('nothing-astro-icons'), await book.all('not-installed-astro-icons')], [null, null])
  const named = async (svg, called = []) => (await book.find({ sources: ['@lucide/astro', 'phosphor-astro'], svg, makers: [{ called, look: {} }] })).map(({ source, names }) => [source, names[0]])
  const svg = (d, name = '') => `<svg class="lucide ${name}" width="24"><path d="${d}"></path><g><circle cx="1" cy="-2"></circle></g></svg>`
  assert.deepEqual(await named(svg('M1 1h2'), ['HouseIcon']), [['@lucide/astro', 'Home']], 'имя из кода страницы')
  assert.deepEqual(await named(svg('M5 5h5', 'lucide-bell')), [['@lucide/astro', 'Bell']], 'имя из класса рисунка')
  assert.deepEqual(await named('<svg><path d="M3 3"/></svg>'), [['phosphor-astro', 'Tea']], 'сам рисунок')
  assert.deepEqual(await named(svg('M7 7')), [])
})

test('иконки Astro берутся из набора и из своих файлов, как соседние', async (t) => {
  assert.deepEqual(fromSet({ source: '@lucide/astro/icons/arrow-right', imported: 'default' }), { source: '@lucide/astro', name: 'ArrowRight', apart: '@lucide/astro/icons/arrow-right' })
  assert.deepEqual(fromSet({ source: 'phosphor-astro/HouseBold.astro', imported: 'default' }), { source: 'phosphor-astro', name: 'HouseBold', apart: 'phosphor-astro/HouseBold.astro' })
  assert.deepEqual([isSet('astro-icon/components'), isSet('astro-icon'), isSet('astro-iconify')], [false, false, true], 'в astro-icon одна деталь на все иконки')
  const page = "---\nimport Bell from '@lucide/astro/icons/bell'\nimport { Cup } from 'lucide-astro'\n---\n\n<h1><Bell class=\"size-4\" /> Чай</h1>\n<Cup size={20} />\n"
  const root = site(t, { 'src/pages/index.astro': page })
  assert.equal(apartIn(root, 'phosphor-astro', 'Tea', [{ apart: 'phosphor-astro/HouseBold.astro' }]), 'phosphor-astro/Tea.astro')
  const project = new Project({ root, resolve: async () => null })
  const mod = project.read('src/pages/index.astro')
  assert.deepEqual([...mod.elements.values()].flatMap((e) => iconOf(mod, e.tag)?.name ?? []), ['Bell', 'Cup'])
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  await project.stage({ type: 'icon', id: id('Bell'), was: 'Bell', name: 'House', source: '@lucide/astro' })
  const now = project.drafted().find((d) => d.file === 'src/pages/index.astro').code
  assert.equal(now, page.replace("Bell from '@lucide/astro/icons/bell'", "House from '@lucide/astro/icons/house'").replace('<Bell', '<House'))
  assert.equal(parseModule('src/pages/index.astro', now).imports[0].local, 'House')
})

test('иконки, которые приходят файлами, тоже набор', async (t) => {
  const [cup, arrow, view] = ['cup', 'arrow-left', '360-view'].map((name) => `@tabler/icons/outline/${name}.svg`)
  const page = `---\nimport Cup from '${cup}'\nimport Logo from '../logo.svg'\nimport Sign from '@/signs/sign.svg'\n---\n\n<h1><Cup class="size-4" /> Чай</h1>\n<Logo />\n<Sign />\n`
  const root = site(t, { 'src/pages/index.astro': page, 'package.json': '{ "name": "x", "type": "module", "dependencies": { "astro": "7", "@tabler/icons": "3" } }' })
  const set = '@tabler/icons/outline/*.svg'
  const project = new Project({ root, resolve: async () => null })
  const mod = project.read('src/pages/index.astro')
  assert.deepEqual([...mod.elements.values()].map((e) => iconOf(mod, e.tag)), [null, { source: set, name: 'Cup', apart: cup, whole: null }, null, null], 'свои рисунки не из набора')
  assert.deepEqual([project.iconsIn(set), isSet(set)], ['src/pages/index.astro', true])
  const book = new IconBook(() => path.join(root, 'src/pages/index.astro'), 'astro')
  t.after(() => book.close())
  assert.deepEqual(await book.all(set), [['ArrowLeft'], ['Cup'], ['Icon360View']])
  const [drawn] = await book.draw(set, ['Cup'], { width: 16, class: 'a "b"' })
  assert.equal(drawn.replace(/\s+/g, ' '), '<svg class="a &quot;b&quot;" width="16" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" > <path d="M2 2" /> </svg>')
  assert.deepEqual((await book.find({ sources: [set], svg: '<svg class="size-4"><path d="M2 3"></path></svg>', makers: [] })).map(({ names }) => names[0]), ['ArrowLeft'])

  const { id } = [...mod.elements.values()].find((e) => e.tag === 'Cup')
  const change = { type: 'icon', id, was: 'Cup', source: set }
  await assert.rejects(project.stage({ ...change, name: 'Kettle' }), /Такой иконки в наборе нет/)
  const code = () => project.drafted().find((d) => d.file === 'src/pages/index.astro').code
  await project.stage({ ...change, name: 'ArrowLeft' })
  assert.equal(code(), page.replace(`Cup from '${cup}'`, `ArrowLeft from '${arrow}'`).replace('<Cup', '<ArrowLeft'))
  await project.stage({ type: 'insert', place: { after: id }, icon: { name: 'Icon360View', source: set, props: { class: 'size-5' } } })
  assert.match(code(), new RegExp(`import Icon360View from '${view}'`))
  assert.match(code(), /<Icon360View class="size-5" \/>/)
})
