import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linesOf as linesInCode } from '../../tasweer/src/drawings.js'
import { parseModule } from '../../tasweer/src/parse.js'
import './alias.js'

const { canReplace, linesOf, standingOf, waysTo } = await import('../src/lib/drawings.ts')

/** A page with a logo in its own component, a component around that one, a card with a drawing in it, an icon of a set, a drawing right there, and a chart. */
const components = { Page: { usages: [], kind: 'single' }, Logo: { usages: ['logo'], kind: 'reused' }, Brand: { usages: ['brand'], kind: 'reused' }, Card: { usages: ['card'], kind: 'reused' }, Chart: { usages: ['chart'], kind: 'reused' } }
const written = [
  ['page', 'Page'], ['logo', 'Page', { component: 'Logo' }], ['logo-svg', 'Logo', { tag: 'svg', drawing: true }],
  ['brand', 'Page', { component: 'Brand' }], ['brand-logo', 'Brand', { component: 'Logo' }],
  ['card', 'Page', { component: 'Card' }], ['card-root', 'Card'], ['card-svg', 'Card', { tag: 'svg', drawing: true }],
  ['cup', 'Page', { tag: 'Coffee', icon: 'lucide-react' }], ['art', 'Page', { tag: 'svg', drawing: true }],
  ['chart', 'Page', { component: 'Chart' }], ['chart-svg', 'Chart', { tag: 'svg' }],
].map(([id, owner, more]) => ({ id, owner, tag: more?.component ?? 'div', parent: null, component: null, props: {}, ...more }))
const model = { theme: {}, components, elements: Object.fromEntries(written.map((el) => [el.id, el])) }

const tree = { byDom: new Map() }
/** Blocks one in the other, which all show nothing but this one thing of the page. */
function shows(ids, dom, parent = null) {
  const nodes = ids.map((id) => ({ id, doms: [dom], children: [] }))
  nodes.forEach((node, i) => (node.parent = nodes[i - 1] ?? parent))
  tree.byDom.set(dom, nodes.at(-1))
  return nodes[0]
}
const drawing = (side = 24) => ({ localName: 'svg', childElementCount: 1, textContent: '', getBoundingClientRect: () => ({ width: side, height: side }) })
const page = shows(['page'], { localName: 'div', textContent: 'Кофе' })
const put = (ids, side) => {
  const svg = drawing(side)
  shows(ids, svg, page)
  return svg
}
const can = (svg, entered = null) => canReplace(model, tree, svg, entered)

test('a drawing of the code can be replaced where a person works with it', () => {
  assert.deepEqual(waysTo(tree, put(['logo', 'logo-svg'])), ['logo-svg', 'logo'])
  for (const ids of [['logo', 'logo-svg'], ['brand', 'brand-logo', 'logo-svg'], ['cup'], ['art']]) assert.equal(can(put(ids)), true, ids[0])
  // The code makes a chart of its numbers.
  assert.equal(can(put(['chart', 'chart-svg'], 400)), false)
  // A phone knows no tags of a page.
  assert.equal(canReplace({ ...model, theme: { native: true } }, tree, put(['art']), null), false)
})

test('a small drawing in a closed component belongs to the component, and a large one is a picture', () => {
  const inCard = (side) => {
    const svg = drawing(side)
    shows(['card-svg'], svg, shows(['card', 'card-root'], { localName: 'div', textContent: 'Кофе', childElementCount: 2 }, page))
    return svg
  }
  assert.equal(can(inCard(24)), false)
  assert.equal(can(inCard(24), 'Card'), true)
  assert.equal(can(inCard(300)), true)
})

/** A drawing of the page with its attributes. `told` is what the styles of the site say of it. */
function seen(attrs, told = {}) {
  const own = new Map(Object.entries(attrs))
  const look = Object.defineProperties({ color: 'rgb(9, 9, 9)' }, Object.fromEntries(Object.entries({ fill: 'rgb(0, 0, 0)', stroke: 'none', strokeWidth: '1px', width: '300px' }).map(([name, usual]) => [name, { get: () => told[name] ?? own.get(name.replace('W', '-w')) ?? usual }])))
  return {
    own, localName: 'svg', style: {},
    ownerDocument: { defaultView: { getComputedStyle: () => look } },
    getAttribute: (name) => own.get(name) ?? null, hasAttribute: (name) => own.has(name), setAttribute: (name, value) => own.set(name, value), removeAttribute: (name) => own.delete(name),
    getBoundingClientRect: () => ({ width: 131.6, height: 32 }),
  }
}

test('what the styles of the site say of a drawing is told from what its own tag says', () => {
  const standing = (attrs, told) => {
    const svg = seen(attrs, told)
    const found = standingOf(svg)
    // Nothing of the trying is left on the page.
    assert.deepEqual(Object.fromEntries(svg.own), attrs)
    return found
  }
  assert.deepEqual(standing({ fill: 'none', width: '132' }), { size: [132, 32], on: {}, loose: false })
  assert.deepEqual(standing({ fill: 'none' }, { fill: 'rgb(9, 9, 9)', stroke: 'rgb(200, 0, 0)', strokeWidth: '1.5px' }), { size: [132, 32], on: { fill: 'currentColor', stroke: 'rgb(200, 0, 0)', strokeWidth: '1.5px' }, loose: true })
  assert.deepEqual(standing({}, { width: '16px' }).loose, false)
})

test('the page and the code tell a drawing by the same lines', () => {
  const lines = ['M0 0h12\n      v4', '0,0 1,1 2,0']
  const { elements } = parseModule('src/A.tsx', `export const A = () => <svg><g><path d="${lines[0]}" /></g><title>A</title><polygon points="${lines[1]}" /></svg>`)
  const drawn = lines.map((value, i) => ({ getAttribute: (name) => (name === ['d', 'points'][i] ? value : null) }))
  const svg = { cloneNode: () => ({ removeAttribute() {}, querySelector: () => null, querySelectorAll: () => drawn }) }
  assert.equal(linesOf(svg), 'M00h12v4|0,01,12,0')
  assert.equal(linesOf(svg), linesInCode([...elements.values()][0].node))
})
