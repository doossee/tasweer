import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { around, aroundAll, besides, chainOf, homesOf, isAsleep, isFrame, isProse, linesOf, meant, partAt, reachable, readTree, sameTree, sentFrom, toldAt, wholeOf } = await import('../src/lib/tree.ts')
const { insidesOf, layerRows } = await import('../src/lib/layers.ts')
const { partOf, spreadSaid, timesSeen } = await import('../src/lib/words.ts')

/**
 * A site of two pages in one frame. The router shows `Layout`, which puts `Shell` around each page. A page tells its title to
 * the frame, so its `Shell` stands there too, under the same id. Tables are of the design system, and `Money` is a page of its own.
 */
const components = {
  Layout: { usages: ['layout'], kind: 'single' },
  Shell: { usages: ['shell', 'shell-other'], kind: 'reused' },
  Menu: { usages: ['menu'], kind: 'single' },
  Link: { usages: ['link', 'link-foot'], kind: 'reused' },
  Orders: { usages: [], kind: 'single' },
  Other: { usages: [], kind: 'single' },
  Table: { usages: ['table', 'table-other'], kind: 'system', system: true },
  Mark: { usages: ['mark', 'mark-other'], kind: 'reused' },
}
const written = [
  ['layout', null, { component: 'Layout', list: 'routes', moves: true }],
  ['shell', 'Orders', { component: 'Shell' }],
  ['shell-other', 'Other', { component: 'Shell' }],
  ['root', 'Shell'],
  ['aside', 'Shell', { parent: 'root', list: 'root', moves: true, tag: 'aside' }],
  ['menu', 'Shell', { parent: 'aside', component: 'Menu', list: 'aside', moves: true }],
  ['list', 'Menu', { tag: 'ul' }],
  ['link', 'Menu', { parent: 'list', component: 'Link', loop: true }],
  ['link-foot', 'Other', { component: 'Link' }],
  ['a', 'Link', { tag: 'a', dynamicText: true }],
  ['glyph', null, { tag: 'Glyph' }],
  ['title', 'Shell', { parent: 'root', tag: 'h1', list: 'root', unit: 1, moves: true, dynamicText: true }],
  ['page', 'Orders', { parent: 'shell' }],
  ['filter', 'Orders', { parent: 'page', list: 'page', moves: true }],
  ['table', 'Orders', { parent: 'page', component: 'Table', list: 'page', unit: 1, moves: true }],
  ['table-other', 'Other', { component: 'Table' }],
  ['grid', 'Table', { tag: 'table' }],
  ['cell', 'Table', { parent: 'grid', tag: 'td', loop: true }],
  ['mark', 'Orders', { component: 'Mark' }],
  ['mark-other', 'Other', { component: 'Mark' }],
  ['dot', 'Mark', { tag: 'span' }],
].map(([id, owner, more]) => ({ id, owner, tag: more?.component ?? 'div', parent: null, list: null, unit: 0, moves: false, loop: false, component: null, props: {}, dynamic: [], phrases: [], texts: [], hasElements: true, dynamicText: false, className: null, hasClassName: false, file: 'a.tsx', line: 1, ...more }))
const model = { components: Object.fromEntries(Object.entries(components).map(([key, c]) => [key, { key, name: key, system: false, ...c }])), elements: Object.fromEntries(written.map((el) => [el.id, el])) }

const view = { innerWidth: 1000, innerHeight: 800, getComputedStyle: () => ({ position: 'static' }) }
const ownerDocument = { documentElement: { clientWidth: 1000, clientHeight: 800 }, defaultView: view, createTreeWalker: () => ({ nextNode: () => false }) }
ownerDocument.documentElement.ownerDocument = ownerDocument
globalThis.NodeFilter = { SHOW_TEXT: 4 }
const tree = { roots: [], all: [], byDom: new Map(), byId: new Map() }
/** `[id, [left, top, right, bottom], ...children]`: without a place of its own a component stands where its root does. A glyph is an icon. */
function build([id, at, ...inside], parent = null) {
  const node = { id, parent, children: [], doms: [] }
  tree.all.push(node)
  tree.byId.set(id, [...(tree.byId.get(id) ?? []), node])
  node.children = inside.map((child) => build(child, node))
  if (at) {
    const [left, top, right, bottom] = at
    node.doms = [{ localName: id === 'glyph' ? 'svg' : 'div', parentNode: parent, children: [], childElementCount: 0, textContent: '', ownerDocument, matches: () => false, getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) }]
    tree.byDom.set(node.doms[0], node)
  } else node.doms = node.children[0].doms
  return node
}
const row = (n) => ['cell', [220, 300 + n * 40, 980, 340 + n * 40], ['mark', null, ['dot', [230, 310 + n * 40, 260, 330 + n * 40]]]]
tree.roots = [
  build(['layout', null, ['shell', null, ['root', [0, 0, 1000, 800],
    ['aside', [0, 0, 200, 800], ['menu', null, ['list', [0, 100, 200, 400], ['link', null, ['a', [10, 100, 190, 140]]], ['link', null, ['a', [10, 140, 190, 180], ['glyph', [12, 150, 32, 170]]]]]]],
    ['title', [220, 20, 400, 60]],
    ['shell', null, ['page', [200, 80, 1000, 800], ['filter', [220, 100, 980, 140]], ['table', null, ['grid', [220, 200, 980, 700], row(0), row(1)]]]],
  ]]]),
]
const nodes = (id) => tree.byId.get(id)
const [title, table, page, filter] = ['title', 'table', 'page', 'filter'].map((id) => nodes(id)[0])
const [first, second] = nodes('a')
const pressed = (hit, selected, entered = null) => meant(model, tree, hit, entered, selected)?.id

test('a press in the frame of a site is about that part of it, not about the whole page', () => {
  assert.equal(isFrame(model, tree, nodes('layout')[0]), true)
  assert.equal(isFrame(model, tree, page), true)
  assert.equal(isFrame(model, tree, table), false)
  assert.equal(pressed(title), 'title')
  assert.equal(pressed(first), 'link')
  assert.equal(pressed(nodes('aside')[0]), 'aside')
  assert.equal(pressed(filter), 'filter')
})

test('a component on a page is one thing until a part of it is selected', () => {
  const [dot, other] = nodes('dot')
  const [cell, next] = nodes('cell')
  assert.equal(pressed(cell), 'table')
  assert.equal(pressed(dot), 'mark')
  // What the page itself has put into the table is reached at once, and the cells after one of them.
  assert.equal(pressed(next, cell), 'cell')
  assert.equal(pressed(other, cell), 'mark')
  assert.equal(pressed(other, dot), 'mark')
  assert.equal(pressed(first, cell), 'link')
  assert.equal(pressed(second, first), 'link')
  assert.equal(partAt(model, table, cell), cell)
  assert.equal(partAt(model, page, cell), null)
})

test('beside the component that is open lies the page', () => {
  const [cell] = nodes('cell')
  assert.equal(pressed(cell, null, 'Table'), 'cell')
  assert.equal(pressed(filter, null, 'Table'), 'filter')
  assert.equal(pressed(title, null, 'Table'), 'title')
})

test('around a part stand the others of its component, then the component, and so on up to the page', () => {
  const outside = (node, entered = null) => aroundAll(model, node, entered).map((n) => n.id)
  assert.deepEqual(outside(nodes('cell')[0]), ['grid', 'table', 'page', 'shell', 'layout'])
  assert.deepEqual(outside(first), ['link', 'list', 'menu', 'aside', 'root', 'shell', 'layout'])
  assert.deepEqual(outside(filter), ['page', 'shell', 'layout'])
  // An icon that a plain function gives to a menu is written in no component, and lies in the menu all the same.
  assert.deepEqual(outside(nodes('glyph')[0]), ['a', ...outside(second)])
  assert.deepEqual(outside(nodes('cell')[0], 'Table'), ['grid'])
  assert.deepEqual(homesOf(model, first, null).map(({ home, place }) => [home, place.id]), [['Link', 'link'], ['Shell', 'shell']])
})

test('the list of layers shows the inside of a component while a part of it is worked on', () => {
  const rows = (selected) => layerRows(model, tree, null, insidesOf(model, selected, null), new Set()).map(({ nodes, depth }) => `${' '.repeat(depth)}${nodes[0].id}`)
  assert.deepEqual(rows(null), ['shell', ' page', '  filter', '  table', '   mark'])
  assert.deepEqual(rows(filter), rows(null))
  assert.deepEqual(rows(nodes('cell')[0]), ['shell', ' page', '  filter', '  table', '   grid', '    cell', '     mark'])
  assert.deepEqual(rows(title), ['shell', ' root', '  aside', '   list', '    link', '  title', '  page', '   filter', '   table', '    mark'])
})

test('it is told where else a change of a part is seen', () => {
  assert.equal(timesSeen(model, 'Shell'), 2)
  assert.equal(timesSeen(model, 'Link'), 3)
  assert.equal(timesSeen(model, 'Orders'), 1)
  const part = (node) => partOf(model, tree, node)
  assert.deepEqual([part(title).name, part(title).reach], ['Shell', 'на всех страницах'])
  assert.deepEqual([part(nodes('cell')[0]).name, part(nodes('cell')[0]).reach], ['Table', 'в 2 местах'])
  assert.equal(part(filter), null)
})

/** What is said of the blocks of a site. Each is `[id, the component it is written in, more of it, ...blocks in it]`, and a component with a place for pages is a `frame`. */
function saidOn(components, ...blocks) {
  const [elements, tree] = [{}, { roots: [], all: [], byId: new Map(), samples: false }]
  const build = ([id, owner, more, ...inside], parent, above = null) => {
    elements[id] = { id, owner, tag: more.component ?? 'div', parent: above && elements[above].owner === owner ? above : null, component: null, ...more }
    const node = { id, parent, children: [], doms: [] }
    tree.all.push(node)
    tree.byId.set(id, [node])
    node.children = inside.map((one) => build(one, node, id))
    node.doms = more.component || /^[A-Z]/.test(more.tag ?? '') ? node.children.flatMap(({ doms }) => doms) : [{ id }]
    return node
  }
  tree.roots = blocks.map((one) => build(one, null))
  const usages = (key) => Object.values(elements).filter((el) => el.component === key).map(({ id }) => id)
  const all = Object.entries(components).map(([key, more]) => [key, { key, name: key, kind: 'single', file: `src/${key}.tsx`, usages: usages(key), takesChildren: false, ...more }])
  const model = { components: Object.fromEntries(all), elements }
  return (...ids) => ids.map((id) => spreadSaid(model, tree, tree.byId.get(id)[0]))
}
const [ALL, SOME] = ['на всех страницах', 'и на других страницах']

test('what stands beside the place for pages is told to be seen on all of them', () => {
  const Home = ['home', 'App', { component: 'Home', page: true }, ['title', 'Home', {}]]
  const routes = (...pages) => ['routes', 'App', { tag: 'Routes', pages: true }, ...pages]
  const header = ['header', 'App', { component: 'Header' }, ['logo', 'Header', {}]]
  const said = saidOn({ App: { frame: true }, Header: {}, Home: {} }, ['app', null, { component: 'App', pages: true }, ['root', 'App', { pages: true }, header, ['main', 'App', { pages: true }, routes(Home)], ['foot', 'App', {}]]])
  assert.deepEqual(said('header', 'logo', 'foot', 'root', 'main'), [ALL, ALL, ALL, ALL, ALL])
  // The tag of the router looks like the page in it, and a page is seen nowhere else.
  assert.deepEqual(said('routes', 'home', 'title'), [null, null, null])
  // So is one that is written right in the route.
  const inline = saidOn({ App: { frame: true } }, ['root', 'App', { pages: true }, ['menu', 'App', {}], routes(['guard', 'App', { page: true }, ['words', 'App', {}]])])
  assert.deepEqual(inline('menu', 'words'), [ALL, null])
})

test('a site with no other page open says nothing of them', () => {
  const blocks = ['root', 'App', {}, ['title', 'App', {}]]
  assert.deepEqual(saidOn({ App: { frame: true } }, blocks)('title'), [null])
  assert.deepEqual(saidOn({ App: {} }, blocks)('title'), [null])
})

test('a layout in the frame of a site is seen on some of its pages', () => {
  // Angular and Vue put a page beside the tag of the router, and no tag of the code tells of it.
  const site = { App: { frame: true }, Admin: { frame: true, file: 'src/admin/Admin.vue' }, Stats: {} }
  const blocks = [['header', 'App', {}], ['nav', 'Admin', {}, ['tab', 'Admin', {}]], ['chart', 'Stats', {}]]
  assert.deepEqual(saidOn(site, ...blocks)('header', 'tab', 'chart'), [ALL, SOME, null])
  // Which of two stands around the other is not seen from their places, and what is said has to be true of both.
  assert.deepEqual(saidOn({ ...site, Admin: { frame: true } }, ...blocks)('header', 'tab', 'chart'), [SOME, SOME, null])
  const routed = saidOn({ Layout: { frame: true }, Stats: {} }, ['layout', null, { component: 'Layout', page: true }, ['menu', 'Layout', {}], ['outlet', 'Layout', { tag: 'Outlet', pages: true }, ['stats', null, { component: 'Stats', page: true }, ['chart', 'Stats', {}]]]])
  assert.deepEqual(routed('menu', 'chart'), [SOME, null])
})

test('what is there by the page that is open does not tell of the others', () => {
  const Home = ['home', 'App', { component: 'Home', page: true }]
  const ban = ['ban', 'App', { component: 'Ban', byPage: true }, ['words', 'Ban', {}]]
  const foot = ['foot', 'App', { component: 'Foot' }, ['copy', 'Foot', {}, ['year', 'Foot', { byPage: true }]]]
  const site = (root) => saidOn({ App: { frame: true }, Home: {}, Ban: {}, Foot: {} }, ['root', 'App', { pages: true, ...root }, ban, ['main', 'App', { pages: true }, ['note', 'App', {}], ['routes', 'App', { tag: 'Routes', pages: true }, Home]], foot])
  assert.deepEqual(site()('ban', 'words', 'foot', 'copy', 'year', 'note'), [null, null, ALL, ALL, null, ALL])
  // The root may have another look for some of the pages: `if (isBare) return <Outlet />`.
  assert.deepEqual(site({ byPage: true })('foot', 'note', 'ban'), [SOME, SOME, null])
})

test('a page that puts a layout around itself does not tell of the others', () => {
  const said = saidOn({ Page: {}, Layout: { frame: true, takesChildren: true } }, ['layout', 'Page', { component: 'Layout' }, ['body', 'Layout', { pages: true }, ['title', 'Page', {}], ['foot', 'Layout', {}]]])
  assert.deepEqual(said('foot', 'title', 'body'), [null, null, null])
})

test('words in a long text are not those that the code names one by one', () => {
  const inside = (parentElement, tag, look = {}) => ({ parentElement, textContent: 'Press Enter to go on', matches: (all) => all.split(', ').includes(tag), hasAttribute: (name) => name in look })
  const words = (parentElement, nodeValue = 'Enter') => ({ parentElement, nodeValue })
  /** What a block of the code puts on the page: `top` are its outermost elements. */
  const page = (id, ...top) => {
    const node = { id, parent: null, children: [], doms: top }
    return { byId: new Map([[id, [node]]]), byDom: new Map(top.map((dom) => [dom, node])) }
  }
  const [title, line] = [inside(null, 'h2'), inside(null, 'p')]
  const text = page('glyph', title, line)
  assert.equal(isProse(model, text, words(inside(line, 'strong'))), true)
  assert.equal(isProse(model, text, words(title)), true, 'a heading of it too')
  const written = inside(null, 'p')
  assert.equal(isProse(model, page('title', written), words(inside(written, 'b'))), false, 'this tag is in the code')
  assert.equal(isProse(model, page('title', written), words(inside(inside(written, 'li'), 'b'))), true, 'and this one has come to it as a string')
  const alone = { ...inside(null, 'p'), textContent: 'Enter' }
  assert.equal(isProse(model, page('glyph', alone), words(alone)), false, 'one that only hands the words on')
  const cell = inside(null, 'td', { class: 'x-cell' })
  assert.equal(isProse(model, page('glyph', cell), words(inside(cell, 'span'))), false, 'a part of a library')
})

test('what is read right before and after some words tells which of the same ones they are', () => {
  const text = (nodeValue, tag = 'p') => ({ nodeType: 3, nodeValue, parentElement: { closest: (names) => (names.split(', ').includes(tag) ? {} : null) } })
  const all = [text('Help'), text('Press'), text('  \n '), text('Enter'), text('.'), text('let a = 1', 'script'), text(' and\n  wait '), text('One'), text('Two')]
  const ownerDocument = {
    body: {},
    createTreeWalker: () => ({
      currentNode: null,
      step(by) {
        const next = all[all.indexOf(this.currentNode) + by]
        return next ? (this.currentNode = next) : null
      },
      previousNode() { return this.step(-1) },
      nextNode() { return this.step(1) },
    }),
  }
  assert.deepEqual(besides(Object.assign(all[3], { ownerDocument }), 2), { before: ['Press', 'Help'], after: ['and wait', 'One'] })
})

test('what opens a window is the button there, not the trigger around it, and a link drawn as a button is the button', () => {
  const of = (id, more) => [id, { id, owner: null, parent: null, component: null, tag: 'div', props: {}, ...more }]
  const site = {
    components: { Page: { kind: 'single', usages: [] }, Button: { kind: 'system', usages: ['save', 'go'] }, Trigger: { kind: 'system', usages: ['trigger'] } },
    elements: Object.fromEntries([
      of('page', { owner: 'Page' }),
      of('trigger', { owner: 'Page', parent: 'page', component: 'Trigger', tag: 'DialogTrigger', props: { asChild: true }, bare: true }),
      of('save', { owner: 'Page', parent: 'trigger', component: 'Button', tag: 'Button' }),
      of('go', { owner: 'Page', parent: 'page', component: 'Button', tag: 'Button', props: { asChild: true } }),
      of('link', { owner: 'Page', parent: 'go', tag: 'Link' }),
      of('hint', { owner: 'Page', parent: 'page', tag: 'Tooltip.Trigger', props: { asChild: true }, bare: true }),
      of('word', { owner: 'Page', parent: 'hint', tag: 'span' }),
    ]),
  }
  const all = new Map()
  const put = ([id, ...inside], parent = null) => {
    const node = { id, parent, children: [], doms: [] }
    all.set(id, node)
    node.children = inside.map((child) => put(child, node))
    return node
  }
  put(['page', ['trigger', ['save']], ['go', ['link']], ['hint', ['word']]])
  const picked = (id) => reachable(site, all.get(id), null).id
  assert.deepEqual(['save', 'link', 'word'].map(picked), ['save', 'go', 'word'])
  assert.deepEqual(around(site, all.get('save'), null).map((n) => n.id), ['page'])
  assert.deepEqual(layerRows(site, { roots: [all.get('page')] }, null, new Map(), new Set()).map(({ nodes, depth }) => ' '.repeat(depth) + nodes[0].id), ['page', ' save', ' go', ' word'])
})

/** What React keeps on the element that it has been given. */
const rootOf = (child) => ({ __reactContainer$1: { stateNode: { current: { child } } } })

/** React's own notes about a page: `[name, type, id, made by, ...inside]`, where a type that is a string is a tag. */
function notesOf(page) {
  const fibers = {}
  const read = ([name, type, id, by, ...inside], outer = null) => {
    const isTag = typeof type === 'string'
    const fiber = { tag: isTag ? 5 : 0, type, memoizedProps: { 'data-tsv': id }, stateNode: isTag ? { name } : null, _debugOwner: fibers[by] ?? null, return: outer, child: null, sibling: null }
    fibers[name] = fiber
    const all = inside.map((one) => read(one, fiber))
    all.forEach((one, i) => (one.sibling = all[i + 1] ?? null))
    fiber.child = all[0] ?? null
    return fiber
  }
  return { querySelector: () => null, querySelectorAll: () => [rootOf(read(page))] }
}

test('a part that a component has given its own id is no copy of it, and a component that stands in itself is one', () => {
  const [Question, Answer] = [() => {}, () => {}]
  const { byId, byDom } = readTree(notesOf(['page', 'div', 'page', null,
    ['question', Question, 'one', null, ['head', 'h3', 'head', 'question', ['button', 'button', 'one', 'question', ['words', 'b', 'words', 'question']]]],
    ['answer', Answer, 'two', null, ['li', 'li', 'li', 'answer', ['under', Answer, 'reply', 'answer', ['li-under', 'li', 'li', 'under', ['deep', Answer, 'reply', 'under', ['li-deep', 'li', 'li', 'deep']]]]]],
  ]))
  const [question, part] = byId.get('one')
  assert.deepEqual([question.of, part.of], [undefined, question])
  assert.deepEqual([question, part].map(({ doms }) => doms.map((dom) => dom.name)), [['head'], ['button']])
  assert.equal(byDom.get(part.doms[0]), part)
  assert.deepEqual(['reply', 'li', 'head'].map((id) => byId.get(id).map((n) => Boolean(n.of))), [[false, false], [false, false, false], [false]])
})

test('a copy that shows nothing is counted after those that are seen', () => {
  const Count = () => {}
  const { all, byId } = readTree(notesOf(['page', 'div', 'page', null, ...[null, 'first', null, 'second'].map((name, i) => [`${i}`, Count, 'count', null, ...(name ? [[name, 'b', 'b', 'count']] : [])])]))
  // Whoever leaves the others out finds the same copy by its number. In the tree each stays in its place.
  assert.deepEqual([byId.get('count'), all.filter(({ id }) => id === 'count')].map((copies) => copies.map(({ doms }) => doms[0]?.name ?? null)), [['first', 'second', null, null], [null, 'first', null, 'second']])
})

test('a component that hands all it is told on to another one stands on the page as both', () => {
  const [Send, Button, kept] = [() => {}, () => {}, {}]
  kept.type = Button
  const el = (id, owner, component, props = {}, dynamic = []) => [id, { id, owner, component, props, dynamic }]
  const site = {
    components: { Send: { hands: 'start' }, Button: { hands: 'root' } },
    elements: Object.fromEntries([el('page', 'Page', null), el('send', 'Page', 'Send', { size: 'lg' }, ['disabled']), el('start', 'Send', 'Button', { size: 'sm', variant: 'outline', disabled: true }, ['onClick']), el('root', 'Button', null)]),
  }
  /** `<Send size="lg" />`, its `<Button size="sm" {...props}>`, and the `<button {...props}>` of that. All three say that they are `send`. */
  const page = (...made) => ['page', 'div', 'page', null, ['one', Send, 'send', null, made.reduceRight((inside, type, i) => [`${i}`, type, 'send', 'one', ...(inside ? [inside] : [])], null)]]
  for (const made of [[Button, 'button'], [kept, Button, 'button']]) {
    const { byId, byDom } = readTree(notesOf(page(...made)), site)
    const [[send], [start]] = [byId.get('send'), byId.get('start')]
    assert.deepEqual([byId.get('send').length, byId.get('start').length, byId.has('root')], [1, 1, false])
    assert.deepEqual([start.parent, send.parent.id, byDom.get(send.doms[0]), send.doms[0]], [send, 'page', start, start.doms[0]])
    // What the copy is told wins over what the component says itself.
    const { props, dynamic } = toldAt(site, start)
    assert.deepEqual([props, dynamic], [{ size: 'lg', variant: 'outline' }, ['onClick', 'disabled']])
    assert.equal(toldAt(site, send), site.elements.send)
  }
  // Where the code does not say so, it is one block.
  assert.deepEqual([...readTree(notesOf(page(Button, 'button')), { ...site, components: { Send: {}, Button: {} } }).byId.keys()], ['page', 'send'])
})

test('a component of an app on React Native starts with a tag that is a block of its own', () => {
  const [Label, Text] = [() => {}, () => {}]
  const el = (id, tag, owner, component = null) => [id, { id, tag, owner, component, props: {}, dynamic: [] }]
  const app = {
    theme: { native: true }, components: { Page: { kind: 'single', usages: [] }, Label: { kind: 'reused', usages: ['label'], hands: 'text' } },
    elements: Object.fromEntries([el('page', 'View', 'Page'), el('label', 'Label', 'Page', 'Label'), el('text', 'Text', 'Label')]),
  }
  // `<Label />` and its `<Text {...props}>`. What that one makes knows nothing of the code.
  const page = notesOf(['page', 'div', 'page', null, ['one', Label, 'label', null, ['two', Text, 'label', 'one', ['words', 'div', undefined, 'two']]]])
  const { byId, byDom } = readTree(page, app)
  const [[label], [text]] = [byId.get('label'), byId.get('text')]
  assert.deepEqual([text.parent, text.as, byDom.get(label.doms[0]), label.doms], [label, 'label', text, text.doms])
  // A press is about it only while its component is open.
  assert.deepEqual([null, 'Label'].map((open) => reachable(app, text, open).id), ['label', 'text'])
  assert.deepEqual([...readTree(page, { ...app, theme: {} }).byId.keys()], ['page', 'label'], 'a site has tags for that')
})

test('a part that is given all that its component is told is a block of that component as well', () => {
  const [Field, Picker, Row, Slot] = [() => {}, () => {}, () => {}, () => {}]
  const el = (id, tag, owner, component = null, props = {}, dynamic = []) => [id, { id, tag, owner, component, props, dynamic }]
  const site = {
    components: { Page: { kind: 'single', usages: [] }, Field: { passes: ['input'] }, Picker: { kind: 'reused', passes: ['row'], takes: ['names'] }, Row: { kind: 'reused', passes: ['go', 'link'] } },
    elements: Object.fromEntries([
      el('page', 'div', 'Page'), el('field', 'Field', 'Page', 'Field'), el('box', 'div', 'Field'), el('input', 'input', 'Field'),
      el('pick', 'Picker', 'Page', 'Picker', { note: 'home', names: 'a, b' }, ['onPick']), el('nav', 'nav', 'Picker'), el('row', 'Row', 'Picker', 'Row', { size: 'sm' }, ['name']),
      el('line', 'li', 'Row'), el('go', 'button', 'Row'), el('link', 'a', 'Row'),
    ]),
  }
  const read = (...inside) => readTree(notesOf(['page', 'div', 'page', null, ...inside]), site)
  /** The way up from what a name stands for, `one<two` where one has the id of two on the page, and a dash where the copy itself comes once more. */
  const way = ({ all }, name) => chainOf(all.findLast(({ doms }) => doms[0]?.name === name)).map((n) => (n.of ? `-${n.id}` : n.as ? `${n.id}<${n.as}` : n.id)).join(' ')

  const field = ['one', Field, 'field', null, ['box', 'div', 'box', 'one', ['typed', 'input', 'field', 'one']]]
  assert.equal(way(read(field), 'typed'), 'input<field -field box field page')
  const rows = (open) => layerRows(site, read(field), open, new Map(), new Set()).map(({ nodes, depth }) => ' '.repeat(depth) + nodes[0].id)
  assert.deepEqual([rows(null), rows('Field')], [['page', ' field'], ['box', ' input']])
  // What a library makes anew on the way has made it, by the hand of the component.
  assert.equal(way(read(['one', Field, 'field', null, ['box', 'div', 'box', 'one', ['slot', Slot, undefined, 'one', ['typed', 'input', 'field', 'slot']]]]), 'typed'), 'input<field -field box field page')
  // A component is a copy there, and may give it all to a part of its own.
  const row = (name, ...inside) => [name, Row, 'pick', 'two', ...inside]
  const picker = (...rows) => ['two', Picker, 'pick', null, ['nav', 'nav', 'nav', 'two', ...rows]]
  const tree = read(picker(row('a', ['line', 'li', 'line', 'a', ['go', 'button', 'pick', 'a']]), row('b', ['b-line', 'li', 'line', 'b', ['b-go', 'a', 'pick', 'b']])))
  assert.deepEqual([way(tree, 'line'), way(tree, 'go'), way(tree, 'b-go')], ['line row<pick -pick nav pick page', 'go<pick -row line row<pick -pick nav pick page', 'link<pick -row line row<pick -pick nav pick page'])
  // It has been told what the component was, but for what that keeps to itself.
  const { props, dynamic } = toldAt(site, tree.byId.get('row')[0])
  assert.deepEqual([props, dynamic], [{ size: 'sm', note: 'home' }, ['name', 'onPick']])
  assert.deepEqual(toldAt(site, tree.byId.get('go')[0]).props, { size: 'sm', note: 'home' })
  // While it is closed, a press is about the copy, by that part of it. Open, it is about the block.
  const at = tree.byDom.get(tree.byId.get('go')[0].doms[0])
  assert.deepEqual([null, 'Picker', 'Row'].map((open) => { const { id, of } = reachable(site, at, open); return [id, Boolean(of)] }), [['pick', true], ['row', true], ['go', false]])
})

test('the chosen option in a field is known by the option that it comes from', () => {
  /** Words of the page with all that React has them in, from the nearest: `[kind, id]`. */
  const words = (...around) => ({ __reactFiber$1: around.toReversed().reduce((inside, [tag, id]) => ({ tag, memoizedProps: id ? { 'data-tsv': id } : null, return: inside }), null) })
  const [component, tag, portal, text] = [0, 5, 4, 6]
  assert.deepEqual(sentFrom(words([text], [component], [portal], [component, 'option'], [tag], [component, 'list'], [component, 'field'])), ['option', 'list', 'field'])
  assert.deepEqual(sentFrom(words([text], [tag], [portal], [component, 'window'])), [], 'a window of the site holds words of its own')
  assert.deepEqual(sentFrom(words([text], [component, 'button'], [tag, 'button'])), [])
  assert.deepEqual(sentFrom({}), [], 'not made by React')
})

test('an axis has its words with it, though a chart draws them in another layer', () => {
  const [svg, words] = [{ localName: 'svg' }, { localName: 'g' }]
  const drawn = (localName) => ({ localName, ownerSVGElement: svg })
  const [box, line, label, tip] = [{ localName: 'div' }, drawn('line'), drawn('text'), { localName: 'div' }]
  const fiber = (tag, more) => ({ tag, type: 'x', memoizedProps: null, child: null, sibling: null, stateNode: null, ...more })
  /** What stands in the axis itself, and then what it shows in another place. */
  const page = (to, shown) => {
    const portal = fiber(4, { stateNode: { containerInfo: to }, child: fiber(5, { stateNode: shown }) })
    const axis = fiber(0, { memoizedProps: { 'data-tsv': 'axis' }, child: fiber(5, { stateNode: line, child: portal }) })
    const chart = fiber(5, { memoizedProps: { 'data-tsv': 'chart' }, stateNode: box, child: fiber(5, { stateNode: svg, child: axis }) })
    return readTree({ querySelector: () => null, querySelectorAll: () => [rootOf(chart)] })
  }
  const inside = page({ ...words, ownerSVGElement: svg }, label)
  assert.deepEqual([inside.byId.get('axis')[0].doms, inside.byId.get('chart')[0].doms, inside.byDom.get(label).id], [[line, label], [box], 'axis'])
  // A window over the page is no part of the drawing.
  assert.deepEqual(page({ localName: 'body' }, tip).byId.get('axis')[0].doms, [line])
})

test('a page that has come from the server is asleep until its app knows every block of it', () => {
  const [main, title] = [{}, {}]
  const fiber = (stateNode, id, child = null) => ({ tag: 5, type: 'p', memoizedProps: { 'data-tsv': id }, stateNode, child, sibling: null })
  const treeFrom = (known) => known.reduceRight((inside, [dom, id]) => fiber(dom, id, inside), null)
  const doc = (known, samples = null) => {
    const own = treeFrom(known)
    return { querySelector: () => samples && rootOf(treeFrom(samples)), querySelectorAll: (which) => (which === '[data-tsv]' ? [main, title] : own ? [rootOf(own)] : [{}]) }
  }
  const asleep = (page) => isAsleep(page, readTree(page))
  assert.deepEqual([doc([]), doc([[main, 'main']]), doc([[main, 'main'], [title, 'title']])].map(asleep), [true, true, false])
  // The samples of a component lie over all of that, and nothing under them can be pressed.
  const sample = {}
  const [page, over] = [doc([[main, 'main']]), doc([[main, 'main']], [[sample, 'button']])]
  const [before, now] = [page, over].map((one) => readTree(one))
  assert.deepEqual([[...now.byId.keys()], now.byDom.get(sample).id, now.byDom.has(main), asleep(over)], [['button'], 'button', false, false])
  assert.deepEqual([[now, readTree(over)], [before, now]].map((two) => sameTree(...two)), [true, false])
})

test('a page in Markdown only names its layout, and what that lays out can be pressed all the same', () => {
  const el = (id, owner, more) => ({ id, owner, tag: 'div', parent: null, list: null, moves: false, component: null, props: {}, bare: false, ...more })
  const elements = Object.fromEntries([
    el('usage', 'Page', { component: 'Layout' }), el('usage-other', 'Other', { component: 'Layout' }), el('header-other', 'Other', { component: 'Header' }), el('body', 'Layout', { tag: 'body' }),
    el('header', 'Layout', { parent: 'body', component: 'Header', moves: true }), el('bar', 'Header', { tag: 'header' }), el('main', 'Layout', { parent: 'body', tag: 'main', moves: true }),
  ].map((one) => [one.id, one]))
  const kinds = { Layout: ['usage', 'usage-other'], Header: ['header', 'header-other'], Page: [], Other: [] }
  const site = { elements, components: Object.fromEntries(Object.entries(kinds).map(([key, usages]) => [key, { key, name: key, system: false, usages, kind: usages.length > 1 ? 'reused' : 'single' }])) }
  const page = { roots: [], all: [], byDom: new Map(), byId: new Map() }
  const put = (id, parent, [top, bottom]) => {
    const node = { id, parent, children: [], doms: [{ localName: elements[id].tag, ownerDocument, getBoundingClientRect: () => ({ left: 0, top, right: 1000, bottom, width: 1000, height: bottom - top }) }] }
    ;(parent?.children ?? page.roots).push(node)
    page.all.push(node)
    page.byId.set(id, [node])
    return node
  }
  const body = put('body', null, [0, 800])
  const header = put('header', body, [0, 100])
  const [bar, main] = [put('bar', header, [0, 100]), put('main', body, [100, 500])]
  const picked = (hit, entered = null) => meant(site, page, hit, entered)?.id
  assert.deepEqual([picked(bar), picked(main)], ['header', 'main'])
  assert.equal(reachable(site, main, null), null, 'сам макет закрыт: им пользуются и другие страницы')
  assert.equal(picked(null), undefined)
})

test('a block that the data repeats comes with all of its lines, its own first', () => {
  const node = (id, parent, more) => {
    const one = { id, parent, children: [], ...more }
    parent?.children.push(one)
    return one
  }
  const list = node('list', null)
  const [first, second, drawn, third] = [node('line', list), node('line', list), node('line', list, { of: {} }), node('line', list)]
  const foot = node('foot', list)
  assert.deepEqual(linesOf(node('words', second)), [second, first, third])
  // Another place that shows the same one is no line of the list.
  assert.ok(!linesOf(first).includes(drawn))
  assert.deepEqual(linesOf(foot), [])
})

test('what cannot be without a block goes with it', () => {
  const el = (id, parent, more) => [id, { id, tag: id, owner: 'Page', parent, list: parent, units: 2, component: null, props: {}, ...more }]
  const app = { components: {}, elements: Object.fromEntries([el('page', null), el('link', 'page', { single: true }), el('button', 'link'), el('words', 'button'), el('touch', 'page', { single: true }), el('inner', 'touch', { single: true }), el('box', 'inner'), el('free', 'page'), el('one', 'free')]) }
  const whole = (id) => wholeOf(app, undefined, id, null)
  assert.deepEqual(['button', 'words', 'box', 'inner', 'one'].map(whole), ['link', 'words', 'touch', 'touch', 'one'])
  // One that the code shows only sometimes, or in the place of another, can go by itself.
  app.elements.button.alone = true
  assert.equal(whole('button'), 'button')
})
