// The look of what a library of components makes, and how another one gets into the code of the project.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { cssColor, sheetsOf } from '../src/pieces.js'
import { Project } from '../src/project.js'
import { open, temp } from './site.js'

const CSS = `@layer components {
  .card { @apply rounded-xl p-4; }
}

.tabs .ant-segmented-item {
  color: rgb(var(--muted));
}
`
const THEME = `import type { ThemeConfig } from "antd"
import { radii, themeColor } from "./tokens"

export function build(mode): ThemeConfig {
  const color = (name) => themeColor(mode, name)
  return {
    token: {
      colorPrimary: color("primary"),
      borderRadius: radii.control,
    },
    components: {
      // The track is the card.
      Segmented: {
        trackBg: color("card"), // as the others
        trackPadding: 4,
      },
      Tag: { borderRadiusSM: 999 },
    },
  }
}
`
const TOKENS = `const dark = { card: "#000", primary: "#fc0", muted: "#888", "card-line": "#222" }
export const themes = { dark, light: { ...dark, card: "#fff" } }
export const radii = { control: 8, card: 12 }
`
const META = { global: { colorPrimary: {}, borderRadius: {} }, components: { Segmented: ['trackBg', 'trackPadding', 'itemColor', 'itemSelectedColor'].map((token) => ({ token })), Tag: [], Button: [{ token: 'fontWeight' }] } }
const COLORS = { card: 'rgb(var(--card))', primary: 'rgb(var(--primary) / <alpha-value>)', muted: 'rgb(var(--muted))', 'card-line': 'rgb(var(--card-line))' }

async function projectWith(files = {}) {
  const root = temp('pieces')
  const all = {
    'package.json': '{ "dependencies": { "antd": "6" } }', 'node_modules/antd/package.json': '{ "name": "antd", "version": "6.0.0" }', 'node_modules/antd/es/version/token-meta.json': JSON.stringify(META),
    'src/App.tsx': 'export default function App() { return <p>Кофе</p> }\n', 'src/styles.css': CSS, 'src/theme.ts': THEME, 'src/tokens.ts': TOKENS, ...files,
  }
  for (const [name, text] of Object.entries(all)) {
    if (text === null) continue
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const project = new Project({ root, resolve: async () => null })
  await project.loadPalette()
  project.colors = () => COLORS
  const lines = (file) => {
    const was = project.disk(file).split('\n')
    return project.current(file).split('\n').filter((line) => !was.includes(line)).map((line) => line.trim())
  }
  return { project, lines, stage: (changes) => project.stage({ type: 'piece', name: 'Tabs', piece: 'Вкладка', changes }) }
}
const rule = { to: 'rule', file: 'src/styles.css', selector: '.tabs .ant-segmented-item' }
const token = (name, component = 'Segmented') => ({ to: 'library', component, token: name })

test('the editor is told what the stylesheets and the theme of the library say', async () => {
  const { project } = await projectWith()
  const { rules, library } = sheetsOf(project)
  assert.deepEqual(rules.map(({ selector, says, applies }) => [selector, says, applies]), [['.card', [], 'rounded-xl p-4'], ['.tabs .ant-segmented-item', [['color', 'rgb(var(--muted))']], '']])
  assert.equal(library.file, 'src/theme.ts')
  assert.deepEqual(library.components.Segmented, ['trackBg', 'trackPadding', 'itemColor', 'itemSelectedColor'])
  assert.deepEqual(library.said, [
    { component: '', token: 'colorPrimary', text: 'color("primary")', color: 'primary' },
    { component: '', token: 'borderRadius', text: 'radii.control' },
    { component: 'Segmented', token: 'trackBg', text: 'color("card")', color: 'card' },
    { component: 'Segmented', token: 'trackPadding', text: '4', px: 4 },
    { component: 'Tag', token: 'borderRadiusSM', text: '999', px: 999 },
  ])
  assert.equal(sheetsOf((await projectWith({ 'node_modules/antd/package.json': null, 'package.json': '{}' })).project).library, null)
})

test('the editor is told which stylesheets are for all of the site', async () => {
  const more = { 'src/more.css': 'a { gap: 0 }\n', 'src/_part.scss': 'b { gap: 0 }\n', 'src/old.sass': 'c\n  gap: 0\n', 'src/card.module.css': '.card { gap: 0 }\n' }
  const { project } = await projectWith(more)
  // Rules are read in all of them, but a new one is not written into what is only a part of another, or of one component.
  assert.deepEqual([sheetsOf(project).homes, [...new Set(sheetsOf(project).rules.map(({ file }) => file))].sort()], [['src/styles.css', 'src/more.css'], ['src/_part.scss', 'src/card.module.css', 'src/more.css', 'src/styles.css']])
  // A framework may know it better: all the others are of one component each.
  project.known = { ...project.known, sheets: () => ['src/styles.css', 'src/old.sass'] }
  assert.deepEqual(sheetsOf(project).homes, ['src/styles.css'])
})

test('a stylesheet that somebody else has made is none of the project', async () => {
  const { project } = await projectWith({ 'src/vendor/kit.css': '.kit { gap: 0 }\n', 'src/kit.min.css': '.kit{gap:0}', 'src/plugins/map.css': '.map { gap: 0 }\n' })
  // Whose a plugin is nobody knows: its rules are changed, but nothing new comes there.
  assert.deepEqual([sheetsOf(project).homes, sheetsOf(project).rules.map(({ file }) => file)], [['src/styles.css'], ['src/styles.css', 'src/styles.css', 'src/plugins/map.css']])
  // The whole app may be called so.
  const [files, folder] = [{ 'src/App.tsx': null, 'src/styles.css': null }, 'apps/vendor/src']
  const { project: other } = await projectWith({ ...files, [`${folder}/App.tsx`]: 'export default () => <p>Кофе</p>\n', [`${folder}/styles.css`]: CSS })
  other.src = path.join(other.root, folder)
  assert.deepEqual(sheetsOf(other).homes, [`${folder}/styles.css`])
})

test('the editor is told who has which stylesheet', async () => {
  const gap = (name) => `.${name} { gap: 0 }\n`
  const { project } = await projectWith({
    'src/main.tsx': "import './styles.css'\nimport { Shell } from '@/ui/shell'\nconst Shop = lazy(() => import('./pages/shop'))\n",
    'src/ui/shell.tsx': "import './shell.css'\nexport const Shell = () => <div className=\"shell\" />\n", 'src/ui/shell.css': "@import './_base';\n" + gap('shell'), 'src/ui/_base.scss': gap('base'),
    'src/pages/shop.tsx': "import '@/pages/shop.scss'\nexport default function Shop() { return <div className=\"shop\" /> }\n",
    'src/pages/shop.scss': "@use '../ui/base';\n@use 'rows' with ($gap: 'x.css');\n// @use 'old';\n" + gap('shop'), 'src/pages/_rows.scss': gap('rows'), 'src/pages/_old.scss': gap('old'),
    'src/pages/cart.tsx': "import '@/pages/rows'\nimport './shop.scss'\nexport default function Cart() { return <div className=\"shop\" /> }\n",
    'src/kit.ts': "import './kit.css'\n", 'src/kit.css': gap('kit'), 'src/pages/shop.css': gap('none'),
  })
  const [all, two] = [[''], ['src/pages/cart.tsx', 'src/pages/shop.tsx']]
  // What only a file of the code asks for may be anywhere, and what nobody asks for too. And `@/ui/shell` is the code of that name, whoever has the styles beside it.
  assert.deepEqual(sheetsOf(project).held, { 'src/styles.css': all, 'src/ui/shell.css': all, 'src/ui/_base.scss': all, 'src/pages/shop.scss': two, 'src/pages/_rows.scss': two })
  assert.deepEqual(sheetsOf(project).parts, { 'src/ui/shell.css': ['src/ui/_base.scss'], 'src/pages/shop.scss': ['src/ui/_base.scss', 'src/pages/_rows.scss'] })
})

test('a colour is written the way the site knows it', () => {
  assert.equal(cssColor(COLORS, 'card'), 'rgb(var(--card))')
  assert.equal(cssColor(COLORS, 'primary'), 'rgb(var(--primary))')
  assert.equal(cssColor(COLORS, 'primary/50'), 'rgb(var(--primary) / 0.5)')
  assert.equal(cssColor(COLORS, 'primary/[0.04]'), 'rgb(var(--primary) / 0.04)')
  assert.equal(cssColor({ card: 'var(--card)' }, 'card/20'), 'color-mix(in srgb, var(--card) 20%, transparent)')
  assert.equal(cssColor(COLORS, '[#ff0000]'), '#ff0000')
  assert.equal(cssColor(COLORS, 'none-such'), null)
})

test('another look goes into the rule that has it now, and further changes join it', async () => {
  const { project, stage, lines } = await projectWith()
  await stage({ '/color': { css: { color: '' }, color: 'primary', ways: [rule] } })
  assert.deepEqual(lines('src/styles.css'), ['color: rgb(var(--primary));'])
  await stage({ '/fontSize': { css: { 'font-size': '13px' }, ways: [rule] } })
  assert.deepEqual(lines('src/styles.css'), ['color: rgb(var(--primary));', 'font-size: 13px;'])
  assert.equal(project.edits.length, 1)
  assert.deepEqual(project.edits[0].changes['/color'], { css: { color: 'rgb(var(--primary))' }, util: null })
  await stage({ '/fontSize': { css: { 'font-size': null }, ways: [rule] }, '/color': { css: { color: '' }, color: 'muted', ways: [rule] } })
  assert.equal(project.edits.length, 0)
})

test('a later change wins over an earlier one, also when something like it has been changed before', async () => {
  const { project, stage, lines } = await projectWith({ 'src/styles.css': '.card {\n  padding: 8px;\n}\n' })
  const card = { ...rule, selector: '.card' }
  const sides = (px, ...some) => ({ css: Object.fromEntries(some.map((side) => [`padding-${side}`, `${px}px`])), ways: [card] })
  await stage({ '/px': sides(4, 'left', 'right') })
  await stage({ '/p': sides(20, 'top', 'right', 'bottom', 'left') })
  await stage({ '/px': sides(6, 'left', 'right') })
  assert.deepEqual([project.edits.length, lines('src/styles.css')], [1, ['padding: 20px 6px;']])
  // What has been said of some sides since then stays when the rest gets something else.
  await stage({ '/p': sides(10, 'top', 'bottom') })
  assert.deepEqual(lines('src/styles.css'), ['padding: 10px 6px;'])
})

test('of rules in the same words each change goes to the one that it is meant for', async () => {
  const css = '.title {\n  margin: 0;\n}\n\n.title,\n.note {\n  color: navy;\n}\n'
  const made = (selector, after) => ({ to: 'new', selector, ...(after && { after }) })
  const { project, stage } = await projectWith({ 'src/styles.css': css })
  await stage({ '/color': { css: { color: 'red' }, ways: [made('.title', '.title, .note')] } })
  const red = `${css}\n.title {\n  color: red;\n}\n`
  assert.equal(project.current('src/styles.css'), red)
  // The page may not have it yet when the next one comes.
  await stage({ '/weight': { css: { 'font-weight': '600' }, ways: [made('.title', '.title, .note')] } })
  assert.deepEqual([project.current('src/styles.css'), project.edits.length], [red.replace('red;', 'red;\n  font-weight: 600;'), 1])
  // For what nothing else says the first of them is as good.
  const plain = await projectWith({ 'src/styles.css': css })
  await plain.stage({ '/gap': { css: { gap: '4px' }, ways: [made('.title', '.title, .note')] } })
  assert.equal(plain.project.current('src/styles.css'), css.replace('margin: 0;', 'margin: 0;\n  gap: 4px;'))

  // One that stands behind a rule stays there when something else is to stand behind another one.
  const two = `.title {\n  top: 0;\n}\n\n${css.slice(css.indexOf('.title,'))}\n.wide {\n  color: gray;\n}\n`
  const apart = await projectWith({ 'src/styles.css': two })
  await apart.stage({ '/color': { css: { color: 'red' }, ways: [made('.note', '.wide')] } })
  await apart.stage({ '/gap': { css: { gap: '4px' }, ways: [made('.note', '.title')] } })
  assert.equal(apart.project.current('src/styles.css'), `${two}\n.note {\n  color: red;\n  gap: 4px;\n}\n`)
})

test('what has to stand above the rules in the same words gets one there, and they keep theirs', async () => {
  const phone = '@media (max-width: 600px) {\n  .card {\n    padding: 4px;\n  }\n}\n'
  const css = `${phone}\n.card {\n  margin: 0;\n}\n`
  const wide = { '/p': { css: { padding: '8px' }, ways: [{ to: 'new', selector: '.card', before: '.card' }] } }
  const plain = { '/gap': { css: { gap: '4px' }, ways: [{ to: 'new', selector: '.card' }] } }
  const both = `.card {\n  padding: 8px;\n}\n\n${css.replace('margin: 0;', 'margin: 0;\n  gap: 4px;')}`
  // In one go or one after the other, in whatever order.
  for (const steps of [[{ ...wide, ...plain }], [{ ...plain, ...wide }], [wide, plain], [plain, wide]]) {
    const { project, stage } = await projectWith({ 'src/styles.css': css })
    for (const changes of steps) await stage(changes)
    assert.equal(project.current('src/styles.css'), both)
    // And each of them goes on by itself.
    await stage({ '/p': { css: { padding: '9px' }, ways: wide['/p'].ways } })
    await stage({ '/gap': { css: { gap: '5px' }, ways: plain['/gap'].ways } })
    assert.equal(project.current('src/styles.css'), both.replace('padding: 8px', 'padding: 9px').replace('gap: 4px', 'gap: 5px'))
  }
  // Without one further down it takes the next changes as well.
  const { project, stage } = await projectWith({ 'src/styles.css': phone })
  for (const changes of [wide, plain]) await stage(changes)
  assert.equal(project.current('src/styles.css'), `.card {\n  padding: 8px;\n  gap: 4px;\n}\n\n${phone}`)
})

test('a look for phones leaves the variants further down their own', async () => {
  const phone = '@media (max-width: 600px)'
  const sheet = (inBlock = '') => `.btn {\n  padding: 8px;\n}\n\n.btn-main {\n  color: navy;\n}\n\n.note {\n  opacity: 0.5;\n}\n\n${phone} {\n  .page {\n    margin: 0;\n  }${inBlock}\n}\n`
  const near = (line) => `.btn {\n  padding: 8px;\n}\n\n${phone} {\n  .btn {\n    ${line}\n  }\n}\n`
  const far = (line) => `\n\n  .btn {\n    ${line}\n  }`
  const withLines = async (css, lines, classes = ['btn', 'btn btn-main', 'note']) => {
    const { project, stage } = await projectWith({ 'src/styles.css': css, 'src/App.tsx': `export default function App() { return <div>${classes.map((one) => `<b className="${one}">Ok</b>`).join('')}</div> }\n` })
    for (const [name, value] of lines) await stage({ [`/${name}`]: { css: { [name]: value }, ways: [{ to: 'new', selector: '.btn', at: [phone], after: '.btn', behind: { at: [], nth: 0 } }] } })
    return project.current('src/styles.css')
  }
  const isNear = (line) => sheet().replace('.btn {\n  padding: 8px;\n}\n', near(line))
  assert.equal(await withLines(sheet(), [['color', 'red']]), isNear('color: red;'))
  // What no variant says anything of goes where the sheet has its rules for phones, and so does all that no block has together with the others.
  assert.equal(await withLines(sheet(), [['opacity', '1']]), sheet(far('opacity: 1;')))
  assert.equal(await withLines(sheet(), [['color', 'red']], ['btn', 'btn-main']), sheet(far('color: red;')))
  // The code may give a class to any block if no tag has it in words.
  assert.equal(await withLines(sheet(), [['color', 'red']], ['btn']), isNear('color: red;'))
  // One that is there already may stand too far down as well.
  assert.equal(await withLines(sheet(far('gap: 4px;')), [['opacity', '1']]), sheet(far('gap: 4px;\n    opacity: 1;')))
  const both = sheet(far('gap: 4px;')).replace('.btn {\n  padding: 8px;\n}\n', near('color: red;'))
  assert.equal(await withLines(sheet(far('gap: 4px;')), [['color', 'red']]), both)
  assert.equal(await withLines(sheet(), [['gap', '4px'], ['color', 'blue'], ['color', 'red']]), both)
  // The next one comes to the same place.
  assert.equal(await withLines(sheet(), [['color', 'red'], ['opacity', '1']]), isNear('color: red;\n    opacity: 1;'))
  // And one that wins over the variants by now goes on doing so.
  assert.equal(await withLines(sheet(far('color: gold;')), [['color', 'red']]), sheet(far('color: red;')))
})

test('a colour stands in the lines that wait for it, and the others say what they say', async () => {
  const css = '.card {\n  background: linear-gradient(90deg, #f06, #60f) center / cover;\n}\n'
  const { project, stage } = await projectWith({ 'src/styles.css': css })
  await stage({ '/bg': { css: { 'background-image': 'none', 'background-color': '' }, color: '[#112233]', ways: [{ ...rule, selector: '.card' }] } })
  assert.equal(project.current('src/styles.css'), '.card {\n  background: #112233;\n}\n')
})

test('a change goes to the rule that is left once another one in the same words is gone', async () => {
  const css = '.card {\n  padding: 8px;\n}\n\n.card {\n  color: navy;\n}\n'
  const card = { ...rule, selector: '.card' }
  const { project, stage, lines } = await projectWith({ 'src/styles.css': css })
  await stage({ '/p': { css: { padding: null }, ways: [card] } })
  assert.equal(project.current('src/styles.css'), '.card {\n  color: navy;\n}\n')
  await stage({ '/color': { css: { color: 'red' }, ways: [card] } })
  assert.equal(project.current('src/styles.css'), '.card {\n  color: red;\n}\n')
  // Somebody puts one more of them before it, and the draft still knows its own.
  const other = await projectWith({ 'src/styles.css': css })
  await other.stage({ '/color': { css: { color: 'red' }, ways: [{ ...card, nth: 1 }] } })
  fs.writeFileSync(path.join(other.project.root, 'src/styles.css'), `.card {\n  gap: 0;\n}\n\n${css}`)
  assert.deepEqual([other.lines('src/styles.css'), lines('src/styles.css')], [['color: red;'], ['color: red;']])
  assert.match(other.project.current('src/styles.css'), /padding: 8px;\n\}\n\n\.card \{\n  color: red;/)
})

test('a rule that others take their look from stays when it says nothing any more', async () => {
  const gone = async (file, css, more = {}) => {
    const { project, stage } = await projectWith({ 'src/styles.css': null, [file]: css, ...more })
    await stage({ '/color': { css: { color: null }, ways: [{ to: 'rule', file, selector: '.card' }] } })
    return project.current(file)
  }
  const css = '.card {\n  color: red;\n}\n'
  const note = '.note {\n  @extend .card;\n}\n'
  assert.equal(await gone('src/a.scss', css + note), `.card {\n}\n${note}`)
  assert.equal(await gone('src/_a.scss', css, { 'src/b.scss': `@use 'a';\n${note}` }), '.card {\n}\n')
  assert.equal(await gone('src/a.scss', css, { 'src/Note.vue': `<template><p /></template>\n<style lang="scss">\n@use './a';\n${note}</style>\n` }), '.card {\n}\n')
  assert.equal(await gone('src/a.scss', css, { 'src/b.scss': note.replace('.card', '.cards') }), '')
})

test('a part that is hidden and shown again leaves nothing behind, neither in the draft nor in the code', async () => {
  const arrow = { file: 'src/styles.css', selector: '.ant-tabs-arrow' }
  const hide = { '/display': { css: { display: 'none' }, util: 'hidden', ways: [{ to: 'new', ...arrow }] } }
  const show = (way) => ({ '/display': { css: { display: null }, util: null, ways: [{ ...way, ...arrow }] } })
  const { project, stage } = await projectWith()
  await stage(hide)
  const hidden = `${CSS}\n.ant-tabs-arrow {\n  display: none;\n}\n`
  assert.equal(project.current('src/styles.css'), hidden)
  await stage(show({ to: 'rule' }))
  assert.deepEqual([project.edits.length, project.current('src/styles.css') === CSS], [0, true])
  // The next day it stands in the code, in a rule of its own or among other lines.
  const shownIn = async (css) => {
    const later = await projectWith({ 'src/styles.css': css })
    await later.stage(show({ to: 'rule' }))
    return later.project.current('src/styles.css')
  }
  assert.equal(await shownIn(hidden), CSS)
  const gray = '.ant-tabs-arrow {\n  color: gray;\n}\n'
  assert.equal(await shownIn(gray.replace('}', '  display: none;\n}')), gray)
})

test('what the code says of how a part is laid out is there again once the part is shown', async () => {
  const arrow = { file: 'src/styles.css', selector: '.ant-tabs-arrow' }
  const hide = (after) => ({ '/display': { css: { display: 'none' }, util: 'hidden', ways: [{ to: 'new', selector: arrow.selector, isBeside: true, ...(after && { after }) }] } })
  const show = { '/display': { css: { display: null }, util: null, ways: [{ to: 'rule', ...arrow, nth: 1 }] } }
  const none = '\n.ant-tabs-arrow {\n  display: none;\n}\n'
  const [note, tail] = ['.note {\n  gap: 0;\n}\n\n', '\n.tail {\n  gap: 0;\n}\n']
  for (const said of ['display: inline-flex;', '@apply inline-flex;']) {
    const own = `.ant-tabs-arrow {\n  color: gray;\n  ${said}\n}\n`
    // At the end, or where it has to stand behind another rule and would come before the one that is there.
    for (const [after, hidden] of [[undefined, note + own + tail + none], ['.note', note + own + none + tail]]) {
      const { project, stage } = await projectWith({ 'src/styles.css': note + own + tail })
      await stage(hide(after))
      assert.equal(project.current('src/styles.css'), hidden)
      await stage(show)
      assert.deepEqual([project.edits.length, project.current('src/styles.css')], [0, note + own + tail])
      const later = await projectWith({ 'src/styles.css': hidden })
      await later.stage(show)
      assert.equal(later.project.current('src/styles.css'), note + own + tail)
    }
  }
  // One that says nothing of it has room for the line.
  const color = '.ant-tabs-arrow {\n  color: gray;\n}\n'
  const { project, stage } = await projectWith({ 'src/styles.css': color })
  await stage(hide())
  assert.equal(project.current('src/styles.css'), color.replace('}', '  display: none;\n}'))
})

test('the theme of the library gets a value in the words that it goes by', async () => {
  const { project, stage, lines } = await projectWith()
  await stage({ '/color': { css: { color: '' }, color: 'card-line', ways: [token('itemColor')] } })
  assert.deepEqual(lines('src/theme.ts'), ['itemColor: color("card-line"),'])
  await stage({ '/radius': { css: { 'border-radius': '12px' }, ways: [{ ...token('borderRadius'), px: 12 }] }, '/p': { css: { padding: '6px' }, ways: [{ ...token('trackPadding'), px: 6 }] } })
  assert.deepEqual(lines('src/theme.ts'), ['trackPadding: 6,', 'itemColor: color("card-line"),', 'borderRadius: radii.card,'])
  await stage({ '/weight': { css: { 'font-weight': '600' }, ways: [{ ...token('fontWeight', 'Button'), px: 600 }] } })
  assert.match(project.current('src/theme.ts'), /      Tag: \{ borderRadiusSM: 999 \},\n      Button: \{\n        fontWeight: 600,\n      \},\n    \},/)
  // The same value again is no edit.
  const { length } = project.edits
  await stage({ '/p': { css: { padding: '4px' }, ways: [{ ...token('trackPadding'), px: 4 }] } })
  assert.equal(project.edits.length, length - 1)
})

test('what the theme has no words for goes to the stylesheet', async () => {
  const { stage, lines, project } = await projectWith()
  const made = { to: 'new', selector: '.tabs .ant-segmented-item-selected', after: '.tabs .ant-segmented-item' }
  await stage({ '/color': { css: { color: '' }, color: 'primary/50', ways: [token('itemSelectedColor'), made] } })
  assert.deepEqual(lines('src/styles.css'), ['.tabs .ant-segmented-item-selected {', 'color: rgb(var(--primary) / 0.5);'])
  await stage({ '/weight': { css: { 'font-weight': '600' }, ways: [made] } })
  assert.equal(project.edits.length, 1)
  assert.deepEqual(lines('src/styles.css'), ['.tabs .ant-segmented-item-selected {', 'color: rgb(var(--primary) / 0.5);', 'font-weight: 600;'])
  await assert.rejects(stage({ '/color': { css: { color: 'red' }, ways: [{ ...rule, selector: '.gone' }] } }), /Поручите это Claude/)
  const plain = await projectWith({ 'src/theme.ts': 'export const theme = { token: { colorPrimary: "#fc0" }, components: {} } // antd\n' })
  await plain.stage({ '/bg': { css: { 'background-color': '' }, color: '[#112233]', ways: [token('trackBg')] } })
  assert.deepEqual(plain.lines('src/theme.ts'), ['export const theme = { token: { colorPrimary: "#fc0" }, components: { Segmented: { trackBg: "#112233" } } } // antd'])
})

test('the theme of the site is told from one that is only for a corner of it', async () => {
  const corner = `import { ConfigProvider } from "antd"\nexport const Corner = () => <ConfigProvider theme={{ token: { colorPrimary: "red" } }}><p>Кофе</p></ConfigProvider>\n`
  const { project } = await projectWith({ 'src/Corner.tsx': corner })
  assert.equal(sheetsOf(project).library.file, 'src/theme.ts')
  // With two that say as much nobody can tell which is meant, and a new look goes to the stylesheet.
  const two = await projectWith({ 'src/other.ts': THEME })
  assert.equal(sheetsOf(two.project).library.file, null)
  const made = { to: 'new', selector: '.ant-segmented' }
  await two.stage({ '/bg': { css: { 'background-color': '' }, color: 'card', ways: [token('trackBg'), made] } })
  assert.deepEqual(two.lines('src/styles.css'), ['.ant-segmented {', 'background-color: rgb(var(--card));'])
})

test('a look in the styles of a component stays while others change these styles', async () => {
  const css = '.card {\n  color: red;\n}\n.card p {\n  margin: 0;\n}\n'
  const made = '\n.card .ant-tag {\n  padding: 6px;\n}\n'
  for (const [file, of] of [
    ['src/Card.vue', (css) => `<template>\n  <p class="card">Кофе</p>\n</template>\n\n<style scoped>\n${css}</style>\n`],
    ['src/Card.astro', (css) => `<p class="card">Кофе</p>\n\n<style>\n${css}</style>\n`],
  ]) {
    const { project, stage } = await projectWith({ [file]: of(css) })
    await project.model()
    await stage({ '/m': { css: { margin: '4px' }, ways: [{ to: 'rule', file, selector: '.card p' }] } })
    await stage({ '/p': { css: { padding: '6px' }, ways: [{ to: 'new', file, selector: '.card .ant-tag' }] } })
    fs.writeFileSync(path.join(project.root, file), of(css.replace('red', 'blue')))
    await project.model()
    assert.equal(project.current(file), of(css.replace('red', 'blue').replace('margin: 0', 'margin: 4px') + made), file)
    // They are still what they were, and not only lines of code: the next change joins them.
    assert.deepEqual(project.edits.map(({ type }) => type), ['rule', 'rule'], file)
    // Of a line that both have changed the person is asked, and until then the file stays as it is.
    fs.writeFileSync(path.join(project.root, file), of(css.replace('margin: 0', 'margin: 9px')))
    await project.model()
    assert.equal(project.current(file), of(css.replace('margin: 0', 'margin: 9px') + made), file)
    assert.equal(project.stale().size, 1, file)
  }
})

test('a new look is written, taken back and kept by the editor like any other edit', async () => {
  const site = await open('', {
    files: { 'package.json': '{ "type": "module", "dependencies": { "antd": "6" } }', 'node_modules/antd/package.json': '{ "name": "antd", "version": "6.0.0" }', 'node_modules/antd/es/version/token-meta.json': JSON.stringify(META), 'src/styles.css': CSS, 'src/theme.ts': THEME, 'src/tokens.ts': TOKENS },
  })
  const disk = (file) => fs.readFileSync(path.join(site.root, file), 'utf8')
  try {
    const { rules, library } = await site.call('sheets', {})
    assert.deepEqual([rules.length, library.file], [2, 'src/theme.ts'])
    const edit = (changes) => site.call('edit', { edit: { type: 'piece', name: 'Tabs', piece: 'Вкладка', changes } })
    await edit({ '/color': { css: { color: '' }, color: '[#ff0000]', util: 'text-[#ff0000]', ways: [rule] } })
    const { edits } = await edit({ '/p': { css: { padding: '6px' }, util: 'p-[6px]', ways: [{ ...token('trackPadding'), px: 6 }] } })
    assert.deepEqual(edits.map(({ type }) => type), ['rule', 'library'])
    assert.deepEqual([disk('src/styles.css'), disk('src/theme.ts')], [CSS, THEME], 'nothing is written before it is asked for')
    assert.equal((await site.call('undo', {})).edits.length, 1)
    assert.equal((await site.call('redo', {})).edits.length, 2)
    assert.equal((await site.call('apply', {})).edits.length, 0)
    assert.equal(disk('src/styles.css'), CSS.replace('rgb(var(--muted))', '#ff0000'))
    assert.equal(disk('src/theme.ts'), THEME.replace('trackPadding: 4', 'trackPadding: 6'))
  } finally {
    await site.close()
  }
})

test('what the code of a component works out stays there, and the next place gets the look', async () => {
  const file = 'src/Dot.vue'
  const css = '.dot {\n  background: v-bind(tone);\n  color: v-bind("site.ink");\n  opacity: 0.5;\n}\n'
  const code = `<script setup>\ndefineProps({ tone: String })\n</script>\n\n<template>\n  <i class="dot">Ok</i>\n</template>\n\n<style scoped>\n${css}</style>\n`
  const { project, stage } = await projectWith({ [file]: code, 'src/styles.css': '' })
  const own = { to: 'rule', file, selector: '.dot' }
  const red = (...ways) => ({ '/bg': { css: { 'background-color': 'red' }, ways } })
  await assert.rejects(() => stage(red(own)), /нет места/)
  await stage(red(own, { to: 'new', selector: '.dot-red', file: 'src/styles.css' }))
  await stage({ '/opacity': { css: { opacity: '1' }, ways: [own] } })
  assert.deepEqual([project.current('src/styles.css'), project.current(file)], ['.dot-red {\n  background-color: red;\n}\n', code.replace('0.5', '1')])
})
