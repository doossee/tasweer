import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { seenAt } = await import('../src/lib/seen.ts')

const NONE = { pointerEvents: 'none' }
/** An element of a page: where it stands, how it looks, and what it holds. */
function make(localName, [left, top, width, height], look = {}, ...inside) {
  const box = { left, top, width, height, right: left + width, bottom: top + height }
  const dom = { localName, box, look, childNodes: inside.map((one) => (typeof one === 'string' ? { nodeType: 3, box } : one)), children: inside.filter((one) => typeof one !== 'string') }
  for (const child of dom.children) child.parentElement = dom
  return Object.assign(dom, { matches: (css) => css.split(', ').includes(localName), getBoundingClientRect: () => box, checkVisibility: () => !look.isHidden })
}
/** A page where the mouse gets `hit`. */
function page(hit) {
  let root = hit
  while (root.parentElement) root = root.parentElement
  const styleOf = (dom) => ({ position: 'static', display: 'block', pointerEvents: dom.parentElement ? styleOf(dom.parentElement).pointerEvents : 'auto', ...dom.look })
  const doc = { elementFromPoint: () => hit, defaultView: { getComputedStyle: styleOf }, createRange: () => ({ selectNodeContents(node) { this.node = node }, getClientRects() { return [this.node.box] } }) }
  const own = (dom) => ((dom.ownerDocument = doc), dom.children.forEach(own))
  own(root)
  return doc
}

test('an icon is seen in a button that takes the mouse for itself', () => {
  const icon = make('svg', [10, 10, 16, 16], NONE)
  const button = make('button', [0, 0, 100, 36], {}, icon, 'Save')
  assert.equal(seenAt(page(button), 18, 18), icon)
  assert.equal(seenAt(page(button), 60, 18), button)
  assert.equal(seenAt(page(make('button', [0, 0, 100, 36], {}, make('svg', [10, 10, 16, 16]))), 18, 18).localName, 'button')
})

test('what stands over a field or a picture is seen, although they hold nothing', () => {
  const [field, sign] = [make('input', [0, 0, 200, 36]), make('span', [160, 8, 30, 20], { ...NONE, position: 'absolute' }, 'USD')]
  make('form', [0, 0, 400, 400], {}, make('div', [0, 0, 200, 36], {}, sign, field))
  assert.equal(seenAt(page(field), 170, 18), sign)
  assert.equal(seenAt(page(field), 60, 18), field)
  const [photo, words] = [make('img', [0, 0, 300, 200]), make('h3', [16, 150, 120, 30], {}, 'City')]
  const veil = make('div', [0, 0, 300, 200], { ...NONE, position: 'absolute' }, words)
  make('main', [0, 0, 800, 800], {}, make('div', [0, 0, 300, 200], {}, photo, veil))
  assert.equal(seenAt(page(photo), 40, 160), words)
  assert.equal(seenAt(page(photo), 40, 40), photo)
})

test('a picture in its place is seen, and what floats there for beauty or is not shown is not', () => {
  const large = [0, 0, 400, 300]
  const at = (...inside) => seenAt(page(make('section', large, {}, ...inside)), 50, 50).localName
  assert.equal(at(make('img', large, NONE)), 'img')
  assert.equal(at(make('img', large, { ...NONE, position: 'absolute' })), 'section')
  assert.equal(at(make('div', large, { ...NONE, position: 'absolute' }, make('svg', large))), 'section')
  assert.equal(at(make('p', large, { ...NONE, isHidden: true }, 'A hint')), 'section')
  assert.equal(at(make('div', [0, 0, 0, 0], { display: 'contents' }, make('svg', [40, 40, 20, 20], NONE))), 'svg')
})
