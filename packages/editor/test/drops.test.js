import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { findDrops, holdsPages, whyFixed, wholeOf } = await import('../src/lib/tree.ts')

const ownerDocument = { documentElement: { clientWidth: 1000, clientHeight: 800 }, defaultView: { getComputedStyle: () => ({ position: 'static', display: 'block' }) } }
/** A page of blocks `[id, [left, top, right, bottom], ...children]`, written as they stand. */
function page(...blocks) {
  const elements = {}
  const tree = { roots: [], all: [], byDom: new Map(), byId: new Map() }
  const build = ([id, [left, top, right, bottom], ...inside], parent, unit) => {
    elements[id] = { id, owner: 'Page', tag: 'div', parent: parent?.id ?? null, list: parent?.id ?? null, unit, moves: Boolean(parent), loop: false, component: null, props: {}, dynamic: [], phrases: [], texts: [], hasElements: inside.length > 0, dynamicText: false }
    const node = { id, parent, children: [], doms: [] }
    const dom = { localName: 'div', ownerDocument, parentElement: null, matches: () => false, getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) }
    Object.assign(node, { doms: [dom] })
    tree.all.push(node)
    tree.byId.set(id, [node])
    tree.byDom.set(dom, node)
    node.children = inside.map((child, i) => build(child, node, i))
    return node
  }
  tree.roots = blocks.map((block, i) => build(block, null, i))
  const model = { components: { Page: { key: 'Page', name: 'Page', kind: 'single', usages: [], system: false } }, elements }
  const nodeOf = (id) => tree.byId.get(id)[0]
  return (carried, over, x, y) => findDrops(model, tree, null, nodeOf(carried), nodeOf(over), x, y)[0].place
}

test('a panel that is dragged over the one beside it changes places with it, and goes into it only by its middle', () => {
  const at = page(['grid', [0, 0, 1000, 400],
    ['chart', [0, 0, 600, 400], ['head', [20, 20, 580, 60]], ['bars', [20, 80, 580, 380]]],
    ['list', [620, 0, 1000, 400], ['line', [640, 20, 980, 60]]]])
  assert.deepEqual(at('list', 'bars', 30, 200), { before: 'chart' })
  assert.deepEqual(at('list', 'bars', 140, 200), { before: 'chart' })
  assert.deepEqual(at('list', 'bars', 300, 200), { into: 'bars' })
  assert.deepEqual(at('chart', 'line', 960, 40), { after: 'list' })
  // What does not stand in their row finds its place by the edges alone.
  assert.deepEqual(at('line', 'bars', 30, 350), { into: 'bars' })
})

test('sections that stand one under another change places by their upper and lower quarters', () => {
  const at = page(['main', [0, 0, 1000, 800],
    ['first', [0, 0, 1000, 400], ['words', [20, 20, 980, 380]]],
    ['second', [0, 400, 1000, 800], ['more', [20, 420, 980, 780]]]])
  assert.deepEqual([80, 200, 330].map((y) => at('second', 'words', 500, y)), [{ before: 'first' }, { into: 'words' }, { after: 'first' }])
})

/** Blocks `[id, about, ...children]` that are as large as what stands in them. `Page` is written in the component `Page`, and `<Page>` is where that one is used. */
function nested(...blocks) {
  const elements = {}
  const tree = { roots: [], all: [], byDom: new Map(), byId: new Map() }
  const build = ([id, about, ...inside], parent) => {
    elements[id] ??= { id, tag: id, owner: null, parent: null, list: null, unit: 0, units: inside.length, moves: Boolean(about.list), component: null, texts: [], props: {}, ...about }
    const node = { id, parent, children: [], doms: [] }
    tree.all.push(node)
    tree.byId.set(id, [...(tree.byId.get(id) ?? []), node])
    node.children = inside.map((child) => build(child, node))
    node.doms = node.children.length === 1 ? node.children[0].doms : [{ id, ownerDocument, parentElement: null, parentNode: null }]
    return node
  }
  tree.roots = blocks.map((block) => build(block, null))
  const components = Object.fromEntries(['App', 'Page', 'Tools', 'Cell'].map((key) => [key, { key, name: key, kind: 'single', usages: [Object.keys(elements).find((id) => elements[id].component === key)].filter(Boolean) }]))
  return { model: { components, elements }, tree, whole: (id) => wholeOf({ components, elements }, tree, id, null) }
}

test('a page is not taken away with what shows all the pages of the site, and says that it stays', () => {
  const { model, whole } = nested(['frame', { owner: 'App' },
    ['header', { owner: 'App', list: 'frame', parent: 'frame' }],
    ['Routes', { owner: 'App', list: 'frame', parent: 'frame', unit: 1 },
      ['<Page>', { owner: 'App', component: 'Page', list: 'element', page: true, alone: true, moves: false },
        ['main', { owner: 'Page', units: 2 }, ['h1', { owner: 'Page', list: 'main', parent: 'main' }], ['p', { owner: 'Page', list: 'main', parent: 'main', unit: 1 }]]]]])
  assert.deepEqual(['main', '<Page>', 'h1', 'Routes'].map(whole), ['main', '<Page>', 'h1', 'Routes'])
  assert.match(whyFixed([model.elements['<Page>']]), /Это основа страницы/)
  assert.match(whyFixed([model.elements.main]), /Это основа страницы/)
})

test('what the pages of the site are shown in does not go, also when a component in it shows them', () => {
  const { model, tree } = nested(['<App>', { component: 'App' }, ['frame', { owner: 'App' },
    ['header', { owner: 'App' }],
    ['<Tools>', { owner: 'App', component: 'Tools' }, ['Outlet', { owner: 'Tools', pages: true }, ['main', { owner: 'Page' }]]]]])
  const held = ['<App>', 'frame', '<Tools>', 'Outlet', 'header', 'main', 'gone'].filter((id) => holdsPages(model, tree.byId.get(id)?.[0]))
  assert.deepEqual(held, ['<App>', 'frame', '<Tools>', 'Outlet'])
})

test('a component that is used once goes together with its root, also from a place that it has for itself and from beside what only the code knows', () => {
  const { whole } = nested(
    ['<Tools>', { owner: 'App', component: 'Tools', list: 'actions', alone: true }, ['div', { owner: 'Tools' }]],
    ['main', { owner: 'App', units: 2 }, ['<Cell>', { owner: 'App', component: 'Cell', list: 'main', parent: 'main' }, ['span', { owner: 'Cell' }]], ['other', { owner: 'App' }]])
  assert.deepEqual(['div', 'span'].map(whole), ['<Tools>', '<Cell>'])
  // Alone in a box of the site it may be the page, as far as anybody can tell.
  assert.equal(nested(['Guard', { owner: 'App' }, ['<Page>', { owner: 'App', component: 'Page', list: 'Guard', parent: 'Guard' }, ['section', { owner: 'Page' }]]]).whole('section'), 'section')
})
