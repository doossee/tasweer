import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

// A canvas that knows two ways to tell a colour, and pages whose styles are nothing but lists.
const brush = {
  clearRect() {},
  fillRect() {},
  getImageData() {
    const { fillStyle: css } = this
    const hex = css.match(/^#([\da-f]{6})$/i)?.[1]
    const numbers = hex ? hex.match(/../g).map((part) => Number.parseInt(part, 16)) : css.match(/^rgb\((\d+) (\d+) (\d+)\)$/)?.slice(1).map(Number)
    return { data: numbers ? [...numbers, 255] : [0, 0, 0, 0] }
  },
}
globalThis.document = { createElement: () => ({ getContext: () => brush }) }
globalThis.MutationObserver = class {
  constructor(run) {
    globalThis.renewed = run
  }
  observe() {}
}
globalThis.CSS = { supports: (_, value) => /^(#|rgb)/.test(value) }

const { askedBy, groundUnder, namedOn, paintSkin, shownOn, toldOn, turnOf } = await import('../src/lib/skin.ts')
const { linesOf } = await import('../src/lib/words.ts')

class Style {
  constructor(says) {
    this.says = { ...says }
  }
  *[Symbol.iterator]() {
    yield* Object.keys(this.says)
  }
  getPropertyValue = (name) => this.says[name] ?? ''
  getPropertyPriority = () => ''
  setProperty = (name, value) => void (this.says[name] = value)
}
const pageWith = (rules) => {
  const made = Object.entries(rules).map(([selectorText, says]) => ({ selectorText, style: new Style(says) }))
  return { styleSheets: [{ cssRules: made }], adoptedStyleSheets: [], head: {}, says: (selector) => made.find((rule) => rule.selectorText === selector).style.says }
}

const FILE = 'src/theme.ts'
const at = (...way) => ({ file: FILE, way, value: way.at(-1) })
const color = (name, dark, light) => ({ name, prop: `--${name}`, within: 'rgb', values: { dark: { color: dark, at: [at('dark', name)] }, light: { color: light, at: [at('light', name)] } } })
const SKIN = {
  themes: [{ id: 'dark', name: 'Тёмная' }, { id: 'light', name: 'Светлая' }],
  colors: [color('background', '#0d1117', '#ffffff'), color('card', '#161b22', '#ffffff'), color('primary', '#edba00', '#edba00'), color('ring', '#edba00', '#edba00')],
  raw: [{ file: FILE, way: ['palette', 'yellow-500'], value: '#edba00', name: 'yellow-500' }],
  corners: [{ file: FILE, way: ['radii', 'card'], value: '12', name: 'card', prop: null, theme: '' }, { file: FILE, way: ['radii', 'control'], value: '8', name: 'control', prop: null, theme: '' }],
}
const page = () =>
  pageWith({
    ':root, .dark': { '--background': '13 17 23', '--card': '22 27 34', '--primary': '237 186 0', '--ring': '237 186 0' },
    '.light': { '--background': '255 255 255', '--card': '255 255 255', '--primary': '237 186 0', '--ring': '237 186 0' },
    '.rounded-2xl': { 'border-top-left-radius': '12px' },
    '.box': { 'border-top-left-radius': '12px' },
  })
/** The skin once the drafts have another primary colour in the light theme. */
const changed = {
  ...SKIN,
  colors: SKIN.colors.map((c) => (c.name === 'primary' ? { ...c, values: { ...c.values, light: { ...c.values.light, color: '#2563eb', was: '#edba00' } } } : c)),
}

test('a colour that only the code knows is shown in its own theme, and goes back to what it was', () => {
  const doc = page()
  paintSkin(doc, SKIN)
  assert.equal(doc.says('.light')['--primary'], '237 186 0')
  paintSkin(doc, changed)
  assert.deepEqual([doc.says('.light')['--primary'], doc.says('.light')['--ring'], doc.says(':root, .dark')['--primary']], ['37 99 235', '237 186 0', '237 186 0'])
  paintSkin(doc, SKIN)
  assert.equal(doc.says('.light')['--primary'], '237 186 0')
})

test('a colour is tried on over the drafts, and styles that come anew are painted once more', () => {
  const doc = page()
  paintSkin(doc, changed, { color: '#010203', text: '#010203', on: [{ prop: '--primary', theme: 'light' }] })
  assert.deepEqual([doc.says('.light')['--primary'], doc.says(':root, .dark')['--primary']], ['1 2 3', '237 186 0'])
  paintSkin(doc, changed)
  assert.equal(doc.says('.light')['--primary'], '37 99 235')
  const again = page()
  doc.styleSheets = again.styleSheets
  globalThis.renewed()
  assert.equal(again.says('.light')['--primary'], '37 99 235')
})

test('corners of the code are shown in the classes made of them, unless two of them were the same', () => {
  const doc = page()
  const round = (card, control = {}) => ({ ...SKIN, corners: [{ ...SKIN.corners[0], ...card }, { ...SKIN.corners[1], ...control }] })
  paintSkin(doc, round({ value: '20', was: '12' }))
  assert.deepEqual([doc.says('.rounded-2xl')['border-top-left-radius'], doc.says('.box')['border-top-left-radius']], ['20px', '12px'])
  paintSkin(doc, SKIN, { text: '4', on: [{ prop: 'card', theme: null }] })
  assert.equal(doc.says('.rounded-2xl')['border-top-left-radius'], '4px')
  paintSkin(doc, round({ value: '20', was: '12' }, { value: '12' }))
  assert.equal(doc.says('.rounded-2xl')['border-top-left-radius'], '12px')
})

test('an edit of the skin is said in words, with its colours before and after', () => {
  const edit = { type: 'token', uid: 'a', file: FILE, way: ['light', 'primary'], value: 'yellow-500', was: 'yellow-500', name: 'primary', theme: 'Светлая' }
  assert.equal(linesOf({ skin: SKIN, elements: {}, components: {} }, edit)[0].text, 'Цвет сайта «Главный», тема «Светлая»')
  assert.deepEqual(turnOf(SKIN, edit), ['#edba00', '#edba00'])
  assert.equal(linesOf({ skin: SKIN }, { ...edit, way: ['palette', 'yellow-500'], name: 'yellow-500', theme: undefined })[0].text, 'Цвет палитры «Жёлтый 500»')
  assert.equal(linesOf({ skin: SKIN }, { ...edit, way: ['radii', 'card'], name: 'card', theme: undefined })[0].text, 'Скругление углов «Карточки» на всём сайте')
})

test('an edit of a whole app leads back to its row in the panel', () => {
  assert.equal(askedBy({ type: 'style', changes: { '/fontSize': 'text-22' }, name: 'titleLarge' }), 'type titleLarge')
  assert.equal(askedBy({ type: 'style', changes: { '/radius': 'rounded-16' }, name: 'AppRadius.card' }), 'shape AppRadius.card')
  // On a site a colour is no such edit, and a look of one block is none anywhere.
  for (const edit of [{ type: 'token', name: 'primary' }, { type: 'class', target: 'a', changes: { '/radius': 'rounded-16' } }]) assert.equal(askedBy(edit), null)
})

test('colours of a page are those that its classes name', () => {
  const doc = { querySelectorAll: () => [{ classList: ['hover:bg-primary/90', 'text-muted-foreground', 'rounded-lg'] }] }
  assert.deepEqual([...namedOn(doc, ['background', 'primary', 'muted', 'muted-foreground', 'ring'])].sort(), ['background', 'muted-foreground', 'primary'])
})

test('where no classes say them, colours of a page are those that its rules and tags name', async () => {
  const { dom, pageOf } = await import('./page.js')
  const link = dom('a.link', [], 'border-color: var(--line)')
  const page = pageOf(dom('html', [dom('body', [link])]), {
    '/src/app.css': ':root { --text: var(--ink); --ink: #111; --line: #ddd } body { color: var(--text) } .link:hover::after { background: var(--accent-bg) } .gone { color: var(--danger) } .link { --near: var(--far) }',
  })
  page.querySelectorAll = (selector) => (selector === '[style*="var("]' ? [{ getAttribute: () => 'border-color: var(--line)' }] : [])
  page.querySelector = (selector) => dom('main', [page.styleSheets && dom('body', [link])]).querySelector(selector.replaceAll(':where(*)', '')) ?? null
  const colors = ['text', 'ink', 'line', 'accent-bg', 'danger', 'far'].map((name) => ({ name, prop: `--${name}` }))
  assert.deepEqual([...toldOn(page, colors)].sort(), ['accent-bg', 'line', 'text'])
})

test('a colour for words knows what it stands on', () => {
  const said = { onPrimary: 'primary', onSurfaceVariant: 'surface', onPrimaryContainer: 'primaryContainer', 'AppPalette.onSuccess': 'AppPalette.success', 'appBarTheme.foregroundColor': 'appBarTheme.backgroundColor', 'elevatedButtonTheme.style.foregroundColor': 'elevatedButtonTheme.style.backgroundColor', primary: null, ongoing: null, 'iconTheme.color': null }
  assert.deepEqual(Object.fromEntries(Object.keys(said).map((name) => [name, groundUnder(name)])), said)
})

test('colours of an app are on its page when a look names them, or when something is painted in them', () => {
  const css = new Map(Object.entries({
    primary: '#2e7d5b', onPrimary: '#ffffff', secondary: '#4d6357', onSecondary: '#ffffff', surface: '#fbfdf9', onSurface: '#191c1a', outlineVariant: '#c0c9c1', error: '#ba1a1a', 'AppColors.brand': '#2e7d5b', 'appBarTheme.backgroundColor': '#fafafa', 'appBarTheme.foregroundColor': '#101010',
  }))
  const shown = (classes, seen) => [...shownOn({ tree: { byId: new Map([['a', {}], ['b', {}]]) } }, { elements: { a: { className: { classes } }, b: {}, c: { className: { classes: 'bg-error' } } } }, css, { grounds: [], inks: [], lines: [], fonts: [], ...seen })]
  // What a widget that is not on this page names does not count.
  assert.deepEqual(shown('p-16 bg-surface', {}), ['surface'])
  assert.deepEqual(shown('', { grounds: ['#fbfdf9', '#fafafa'], inks: ['#191c1a', '#101010'], lines: ['#c0c9c1'] }), ['surface', 'onSurface', 'outlineVariant', 'appBarTheme.backgroundColor', 'appBarTheme.foregroundColor'])
  // White words are those on the button that is there, and not those on another colour.
  assert.deepEqual(shown('', { grounds: ['#2e7d5b'], inks: ['#ffffff'] }), ['primary', 'onPrimary', 'AppColors.brand'])
  // Two that look the same: it is the one that the look of the block names.
  assert.deepEqual(shown('bg-AppColors.brand', { grounds: ['#2e7d5b'] }), ['AppColors.brand'])
  // A colour that nobody would write with is not there because of words, and one of the brand is.
  assert.deepEqual(shown('', { inks: ['#fbfdf9', '#ba1a1a'] }), ['error'])
})
