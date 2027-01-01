import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8 }
const { markedFiberOf, markedRoot } = await import('../src/lib/marks.ts')
const { chainOf, isAsleep, readTree } = await import('../src/lib/tree.ts')

const dom = (localName, id, ...childNodes) => {
  const said = typeof id === 'object' ? id : { 'data-tsv': id }
  return { nodeType: 1, localName, attributes: Object.entries(said ?? {}).filter(([, value]) => value).map(([name, value]) => ({ name, value })), childNodes }
}
/** What a component has drawn, between its marks. */
const drawn = (id, name, ...nodes) => [{ nodeType: 8, data: `tsv:${encodeURIComponent(id)} ${name}` }, ...nodes.flat(), { nodeType: 8, data: '/tsv' }]
const words = (nodeValue) => ({ nodeType: 3, nodeValue })
const pageOf = (nodes, view = {}, scripts = []) => ({ defaultView: { tasweerMarks: true, ...view }, scripts, body: { childNodes: nodes.flat() }, querySelector: () => null, querySelectorAll: () => [] })
const trail = (tree, el) => chainOf(tree.byDom.get(el)).map(({ id }) => id)

test('страница с метками читается в том же виде, что дерево React', () => {
  const [title, card, root] = [dom('h2', 'title'), dom('div', 'root'), dom('main', 'main')]
  card.childNodes.push(...drawn('Page.svelte:3:1', 'Card.Title', title))
  root.childNodes.push(words('Привет'), { nodeType: 8, data: '' }, ...drawn('Page.svelte:2:1', 'Card.Root', card), dom('p', 'p'))
  const doc = pageOf([root])
  const main = markedRoot(doc)
  assert.deepEqual([main.stateNode, main.memoizedProps['data-tsv'], main.return], [root, 'main', null])
  const use = main.child
  assert.deepEqual([use.memoizedProps['data-tsv'], use.type, use.child.stateNode, use.sibling.memoizedProps['data-tsv']], ['Page.svelte:2:1', { name: 'Card.Root' }, card, 'p'])
  assert.equal(markedFiberOf(title).return.memoizedProps['data-tsv'], 'Page.svelte:3:1')
  const tree = readTree(doc)
  assert.deepEqual(trail(tree, title), ['title', 'Page.svelte:3:1', 'root', 'Page.svelte:2:1', 'main'])
  assert.deepEqual(tree.byId.get('Page.svelte:2:1')[0].doms, [card])
})

test('страница без меток и страница, которую сайт ещё не подхватил, не читаются', () => {
  const root = dom('main', 'main')
  assert.equal(markedRoot({ ...pageOf([root]), defaultView: {} }), null)
  const start = { src: '', text: 'Promise.all([import("a"), import("b")]).then(([kit, app]) => { kit.start(app, element) })' }
  const asleep = { ...pageOf([root], {}, [start]), querySelectorAll: () => [root] }
  assert.equal(markedRoot(asleep), null)
  assert.equal(isAsleep(asleep, readTree({ ...asleep, querySelectorAll: () => [] })), true)
  assert.equal(markedRoot({ ...asleep, defaultView: { tasweerMarks: true, __svelte: {} } }).stateNode, root)
  // A page of the server that has no scripts at all stays as it is.
  assert.equal(markedRoot(pageOf([root])).stateNode, root)
})

/** Two windows of the same kind, each with its button. The content of a window stands at the end of the page. */
function withWindows() {
  const elements = {
    main: { parent: null, owner: 'Page', component: null },
    ...Object.fromEntries(['a', 'b'].flatMap((one) => [
      [`${one}.root`, { parent: 'main', owner: 'Page', component: null }],
      [`${one}.open`, { parent: `${one}.root`, owner: 'Page', component: null }],
      [`${one}.content`, { parent: `${one}.root`, owner: 'Page', component: 'Content' }],
      [`${one}.title`, { parent: `${one}.content`, owner: 'Page', component: null }],
    ])),
    portal: { parent: null, owner: 'Content', component: null },
    veil: { parent: 'portal', owner: 'Content', component: null },
    box: { parent: 'portal', owner: 'Content', component: null },
  }
  const window = (one, isOpen) => drawn(`${one}.root`, 'Dialog.Root', dom('button', { 'data-tsv': `${one}.open`, 'aria-expanded': String(isOpen) }), drawn(`${one}.content`, 'Dialog.Content', drawn('portal', 'Dialog.Portal')))
  return { elements, window }
}

test('окно, которое стоит в конце страницы, числится там, где оно написано', () => {
  const { elements, window } = withWindows()
  const [box, title] = [dom('div', 'box'), dom('h2', 'b.title')]
  box.childNodes.push(...drawn('b.title', 'Dialog.Title', title))
  const main = dom('main', 'main', ...window('a', false), ...window('b', false))
  const tree = readTree(pageOf([main, dom('div', null, box)]), { elements })
  assert.deepEqual(trail(tree, title), ['b.title', 'box', 'portal', 'b.content', 'b.root', 'main'], 'своё окно видно по тому, что в нём стоит')
  assert.deepEqual([tree.byId.get('a.content')[0].doms, tree.byId.get('b.content')[0].doms], [[], [box]])
  assert.deepEqual(tree.roots.map(({ id }) => id), ['main'])
})

test('без подсказок внутри окно принадлежит той кнопке, которая сейчас открыта', () => {
  const { elements, window } = withWindows()
  const [veil, box] = [dom('div', 'veil'), dom('div', 'box', words('Готово'))]
  const main = dom('main', 'main', ...window('a', false), ...window('b', true))
  const tree = readTree(pageOf([main, veil, box]), { elements })
  assert.deepEqual([trail(tree, veil), trail(tree, box)], [['veil', 'portal', 'b.content', 'b.root', 'main'], ['box', 'portal', 'b.content', 'b.root', 'main']])
  assert.deepEqual(tree.byId.get('b.content')[0].doms, [veil, box])
})

test('корень компонента, который стоит в конце страницы, числится под его тегом', () => {
  const elements = {
    main: { parent: null, owner: 'Page', component: null },
    use: { parent: 'main', owner: 'Page', component: 'Toasts' },
    list: { parent: null, owner: 'Toasts', component: null },
  }
  const list = dom('ol', 'list')
  const tree = readTree(pageOf([dom('main', 'main', ...drawn('use', 'Toasts')), list]), { elements })
  assert.deepEqual(trail(tree, list), ['list', 'use', 'main'])
})

test('у компонента Angular свой тег, и вид ему дают и страница, и он сам', () => {
  const model = {
    components: { 'src/ui/card.ts#Card': { name: 'Card', host: 'src/ui/card.ts:3:1' }, 'src/home.html#Home': { name: 'Home', host: 'src/home.ts:4:1' }, 'src/ui/plain.ts#Plain': { name: 'Plain' } },
    elements: { use: { component: 'src/ui/card.ts#Card' }, plain: { component: 'src/ui/plain.ts#Plain' } },
  }
  const [card, plain] = [dom('app-card', 'use', dom('h3', 'title')), dom('app-plain', 'plain')]
  // The router has put this one there, so no tag in the code tells of it. Angular does.
  const home = dom('app-home', null, card, plain)
  const doc = pageOf([dom('app-root', null, home)], { ng: { getComponent: (el) => (el === home ? { constructor: { ɵcmp: { debugInfo: { className: 'Home', filePath: 'src/home.ts' } } } } : null) } })
  const set = (el) => ((el.ownerDocument = doc), el.childNodes.forEach(set))
  doc.body.childNodes.forEach(set)
  const tree = readTree(doc, model)
  assert.deepEqual(trail(tree, card), ['src/ui/card.ts:3:1', 'use', 'src/home.ts:4:1'])
  assert.deepEqual(trail(tree, plain), ['plain', 'src/home.ts:4:1'])
  assert.deepEqual(tree.byId.get('use')[0].doms, [card])
})
