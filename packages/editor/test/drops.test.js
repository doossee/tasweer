import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { findDrops } = await import('../src/lib/tree.ts')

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
