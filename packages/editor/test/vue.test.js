import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 }
const { vueFiberOf, vueRoots } = await import('../src/lib/vue.ts')

const dom = (localName, attributes = {}, children = []) => ({ nodeType: 1, localName, attributes: Object.entries(attributes).map(([name, value]) => ({ name, value })), children, nextSibling: null })
const node = (type, more) => ({ __v_isVNode: true, type, key: null, props: null, el: null, anchor: null, children: null, component: null, suspense: null, shapeFlag: typeof type === 'string' ? 1 : 4, ...more })

test('дерево Vue читается в том же виде, что дерево React', () => {
  const [Page, Button] = [{ name: 'Page' }, { name: 'Button' }]
  const [main, button, first, bold] = [dom('main'), dom('button'), dom('p', { 'data-tsv': 'p1' }), dom('b', { 'data-tsv': 'b1' })]
  const second = dom('p', { 'data-tsv': 'p2' }, [bold])
  first.nextSibling = second
  second.nextSibling = dom('i')
  // What a component is told goes on to its root, so the root knows two ids: its own and that of the tag.
  const inside = node('button', { el: button, props: { 'data-tsv': 'root', 'data-tsv-1111111111': 'use' } })
  const page = node(Page, { props: { 'data-tsv-2222222222': 'page' }, component: { subTree: node('main', { el: main, props: { 'data-tsv': 'main' }, children: [
    node(Button, { props: { 'data-tsv-1111111111': 'use' }, component: { subTree: inside } }),
    node(Symbol('v-stc'), { el: first, anchor: second, shapeFlag: 0 }),
    node(Symbol('v-cmt'), { shapeFlag: 0 }),
  ] }) } })
  const [root] = vueRoots({ querySelectorAll: () => [{ _vnode: page }, { _vnode: null }] })
  assert.deepEqual([root.type, root.memoizedProps['data-tsv'], root.child.stateNode], [Page, 'page', main])
  const use = root.child.child
  assert.deepEqual([use.type, use.memoizedProps['data-tsv'], use._debugOwner], [Button, 'use', root])
  assert.deepEqual([use.child.memoizedProps['data-tsv'], use.child._debugOwner, vueFiberOf(button)], ['root', use, use.child])
  // Markup that never changes has no nodes of its own in Vue.
  const still = use.sibling
  assert.deepEqual([still.child.memoizedProps['data-tsv'], still.child.sibling.memoizedProps['data-tsv'], still.child.sibling.sibling, vueFiberOf(bold).return.stateNode], ['p1', 'p2', null, second])
})
