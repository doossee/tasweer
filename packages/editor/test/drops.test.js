import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { findDrops, findDropsFrom, holdsPages, isHeld, tagOf, whyFixed, wholeOf } = await import('../src/lib/tree.ts')

const ownerDocument = { documentElement: { clientWidth: 1000, clientHeight: 800 }, defaultView: { getComputedStyle: ({ look }) => ({ position: 'static', display: 'block', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none', ...look }) } }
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

test('whoever takes away all that a component shows takes its tag from this place, and a page stays', () => {
  const inMain = { owner: 'App', list: 'main', parent: 'main' }
  const { model, tree } = nested(
    ['main', { owner: 'App', units: 3 },
      ['<Tools>', { ...inMain, component: 'Tools' }, ['bar', { owner: 'Tools' }, ['plus', { owner: 'Tools', list: 'bar' }], ['more', { owner: 'Tools', list: 'bar' }]]],
      // One component begins with another one, and only its own tag has a place.
      ['<Cell>', { ...inMain, component: 'Cell' }, ['<Row>', { owner: 'Cell', component: 'Row' }, ['tr', { owner: 'Row' }]]]],
    ['<Page>', { owner: 'App', component: 'Page', page: true, list: 'element' }, ['section', { owner: 'Page' }]])
  const tag = (id) => tagOf(model, tree.byId.get(id)[0])?.id ?? null
  assert.deepEqual(['bar', 'tr', 'plus', 'main', 'section'].map(tag), ['<Tools>', '<Cell>', null, null, null])
})

test('what the code keeps in a variable is told from what a component begins with', () => {
  const { model, tree } = nested(['main', { owner: 'App' },
    ['<Cell>', { owner: 'App', component: 'Cell', list: 'main' }, ['span', { owner: 'Cell' },
      ['icon', { owner: 'Cell' }], ['sign', { owner: 'App', list: 'icon', moves: false }], ['arrow', { owner: null }]]]])
  assert.deepEqual(['icon', 'sign', 'arrow', 'span', 'main'].filter((id) => isHeld(model, tree.byId.get(id)[0])), ['icon', 'sign', 'arrow'])
})

/**
 * A site whose pages stand in the frame `Shell`, which is used by all of them: blocks `[id, about, rect, ...children]`, where a component has the room of what
 * stands in it. Something new is carried over `over`, and the likeliest place for it comes back.
 */
function site(...blocks) {
  const elements = {}
  const tree = { roots: [], all: [], byDom: new Map(), byId: new Map() }
  const build = ([id, about, rect, ...inside], parent) => {
    const tag = id.replace(/[<>]/g, '')
    elements[id] = { id, tag: tag === id ? 'div' : tag, owner: 'Page', parent: null, list: about.parent ?? null, unit: 0, moves: true, loop: false, component: null, props: {}, texts: [], hasElements: inside.length > 0, dynamicText: false, ...about }
    const node = { id, parent, children: [], doms: [] }
    tree.all.push(node)
    tree.byId.set(id, [node])
    node.children = inside.map((child) => build(child, node))
    if (rect) {
      const [left, top, right, bottom] = rect
      node.doms = [{ localName: 'div', look: about.look, ownerDocument, parentElement: null, matches: () => false, getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) }]
      tree.byDom.set(node.doms[0], node)
    } else node.doms = node.children.flatMap(({ doms }) => doms)
    return node
  }
  tree.roots = blocks.map((block) => build(block, null))
  const kinds = { Page: 'single', App: 'single', Guard: 'single', Shell: 'reused' }
  const components = Object.fromEntries(Object.entries(kinds).map(([key, kind]) => [key, { key, name: key, kind, usages: Object.keys(elements).filter((id) => elements[id].component === key), system: false }]))
  return (over, x, y, home = 'Shell', entered = null) => findDropsFrom({ components, elements }, tree, entered, home, null, tree.byId.get(over)[0], x, y, { tag: 'div' })[0]?.place
}
const inShell = (unit, parent) => ({ owner: 'Shell', parent, unit })
/** `[id, rect]` of the blocks of a page, in a wrapper: `inset` is the room over them in it. */
const framed = ({ inset = 0, ...about }, ...page) => site(['<Shell>', { component: 'Shell' }, null, ['frame', { owner: 'Shell' }, [0, 0, 1000, 800],
  ['menu', inShell(0, 'frame'), [0, 0, 200, 800]],
  ['main', inShell(1, 'frame'), [200, 0, 1000, 800],
    ['head', inShell(0, 'main'), [220, 20, 980, 100]],
    ['wrapper', { parent: '<Shell>', ...about }, [220, 110, 980, 400], ...page.map(([id, [left, top, right, bottom]], unit) => [id, { parent: 'wrapper', unit }, [left, top + inset, right, bottom]])]]]])

test('what is put between the frame of a site and its page, or under the last block, is on that page only', () => {
  const at = framed({}, ['tabs', [220, 110, 980, 150]], ['table', [220, 170, 980, 400]])
  assert.deepEqual([at('head', 600, 95), at('main', 600, 105)], [{ before: 'tabs' }, { before: 'tabs' }], 'the page begins where the header ends')
  assert.deepEqual([at('main', 600, 600), at('main', 990, 780)], [{ after: 'table' }, { after: 'table' }], 'the room under a page is its own')
  assert.deepEqual([at('head', 600, 30), at('menu', 100, 500)], [{ into: 'head' }, { into: 'menu' }], 'a header and a menu can get something too')
  assert.deepEqual(at('main', 600, 105, 'Shell', 'Shell'), { after: 'head' }, 'and so can the frame, once it is open')
})

test('a plain wrapper that is all of a page takes what is put at its end, and one with room or a row in it does not', () => {
  assert.deepEqual(framed({ inset: 20 }, ['tabs', [220, 110, 980, 150]], ['table', [220, 170, 980, 400]])('head', 600, 95), { before: 'wrapper' }, 'it has room of its own')
  const stack = [['tabs', [220, 110, 980, 150]], ['table', [220, 170, 980, 400]]]
  assert.deepEqual(framed({ look: { backgroundColor: 'rgb(255, 255, 255)' } }, ...stack)('head', 600, 95), { before: 'wrapper' }, 'it is a card')
  assert.deepEqual(framed({ loop: true }, ...stack)('head', 600, 95), { before: 'wrapper' }, 'the block would be in each of them')
  assert.deepEqual(framed({}, ['one', [220, 110, 590, 400]], ['two', [610, 110, 980, 400]])('head', 600, 95), { before: 'wrapper' }, 'a new block does not become a part of the row')
  assert.deepEqual(framed({}, ['table', [220, 110, 980, 400]])('head', 600, 95), { before: 'wrapper' })
})

test('a page is found also behind what lets it be seen, and nothing is put beside that', () => {
  const at = site(['<Shell>', { owner: 'App', component: 'Shell' }, null, ['main', { owner: 'Shell' }, [0, 0, 1000, 800],
    ['head', inShell(0, 'main'), [0, 0, 1000, 100]],
    ['<Outlet>', { owner: 'App', parent: '<Shell>' }, null, ['<Guard>', { owner: 'App', component: 'Guard' }, null, ['<Gate>', { owner: 'App', component: 'Guard', parent: '<Guard>' }, null, ['<Inner>', { owner: 'App', parent: '<Gate>' }, null,
      ['wrapper', {}, [0, 110, 1000, 400], ['tabs', { parent: 'wrapper' }, [0, 110, 1000, 150]], ['table', { parent: 'wrapper', unit: 1 }, [0, 170, 1000, 400]]]]]]]]])
  assert.deepEqual([at('head', 500, 95), at('main', 500, 700)], [{ before: 'tabs' }, { after: 'table' }])
})
