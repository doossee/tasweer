import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.NodeFilter = { SHOW_TEXT: 4 }
const { seamAt, textAround } = await import('../src/lib/seams.ts')

const isIn = (one, box) => one === box || (one.parentNode ? isIn(one.parentNode, box) : false)
/** A page made of what is written here: `[tag, class or null, height, ...inside]`. Elements stand one under another. */
function pageOf(written) {
  const [all, y] = [[], { now: 0 }]
  const make = (one, parent) => {
    if (typeof one === 'string') {
      const text = { nodeType: 3, nodeValue: one, parentNode: parent, parentElement: Object.assign(parent, { closest: () => null }) }
      return all.push(text), text
    }
    const [tag, name, height, ...inside] = one
    const dom = {
      ...{ tag, src: tag === 'img' ? name : null, parentElement: parent, parentNode: parent, ownerDocument: doc },
      get nextSibling() {
        return parent?.childNodes[parent.childNodes.indexOf(dom) + 1] ?? null
      },
    }
    all.push(dom)
    const top = y.now
    dom.childNodes = inside.map((child) => make(child, dom))
    dom.children = dom.childNodes.filter((child) => child.tag)
    y.now = Math.max(y.now, top + height)
    return Object.assign(dom, {
      matches: (names) => names.split(', ').includes(tag),
      hasAttribute: () => Boolean(name) && tag !== 'img',
      querySelector: (names) => all.find((child) => child.tag === names && child !== dom && isIn(child, dom)) ?? null,
      getBoundingClientRect: () => ({ left: 10, right: 210, top, bottom: top + height, width: 200, height }),
    })
  }
  const doc = {
    createTreeWalker: (root) => ({
      currentNode: root,
      step(by) {
        for (let i = all.indexOf(this.currentNode) + by; all[i] && isIn(all[i], root); i += by) if (all[i].nodeType === 3) return (this.currentNode = all[i])
        return null
      },
      nextNode() { return this.step(1) },
      previousNode() { return this.step(-1) },
    }),
    elementFromPoint: (x, y) => all.findLast((dom) => dom.tag && y >= dom.getBoundingClientRect().top && y < dom.getBoundingClientRect().bottom) ?? null,
  }
  doc.body = make(written, null)
  return { doc, all, find: (tag, n = 0) => all.filter((dom) => dom.tag === tag)[n] }
}
/** The elements that the code has put there, by the names that it has for them. */
const treeOf = (tagged) => {
  const byDom = new Map(Object.entries(tagged).flatMap(([id, doms]) => doms.map((dom) => [dom, { id, doms }])))
  return [{ elements: Object.fromEntries(Object.keys(tagged).map((id) => [id, { id, tag: id }])) }, { byDom }]
}
const at = ({ doc }, [model, tree], y) => {
  const found = seamAt(model, tree, doc, { x: 100, y }, (img) => img.src)
  return found && { ...found.seam, line: found.line.top + 1 }
}

const TEXT = ['article', null, 420, ['h2', null, 40, 'Coffee'], ['p', null, 100, 'Grind ', ['b', null, 0, 'slowly'], '.'], ['p', null, 80, ['img', '/cup.jpg', 80]], ['ul', null, 100, ['li', null, 50, 'Water'], ['li', null, 50, 'Salt']], ['hr', null, 100]]

test('a place between the pieces of a long text is known by what stands around it', () => {
  const page = pageOf(['main', 'page', 600, ['h1', 'title', 50, 'Help'], TEXT, ['footer', 'foot', 50, 'Contacts']])
  const tree = treeOf({ main: [page.find('main')], h1: [page.find('h1')], article: [page.find('article')], footer: [page.find('footer')] })
  assert.deepEqual(at(page, tree, 170), { prev: { words: 'slowly' }, next: { src: '/cup.jpg' }, before: ['slowly', 'Grind', 'Coffee', 'Help'], after: ['Water', 'Salt', 'Contacts'], line: 190 })
  assert.deepEqual(at(page, tree, 110), { prev: { words: 'Coffee' }, next: { words: 'Grind' }, before: ['Coffee', 'Help'], after: ['Grind', 'slowly', 'Water', 'Salt'], line: 90 })
  // Lines of a list are not taken apart.
  assert.deepEqual([at(page, tree, 300), at(page, tree, 340)].map(({ prev, next, line }) => [prev, next, line]), [[{ src: '/cup.jpg' }, { words: 'Water' }, 270], [{ words: 'Salt' }, {}, 370]])
  // The text begins and ends here, whatever stands beside it.
  assert.deepEqual([at(page, tree, 55), at(page, tree, 460)].map(({ prev, next, line, after }) => [prev, next, line, after[0]]), [[undefined, { words: 'Coffee' }, 46, 'Coffee'], [{}, undefined, 474, 'Contacts']])
  assert.deepEqual([at(page, tree, 20), at(page, tree, 490)], [null, null], 'these are blocks of the code')
  assert.equal(textAround(...tree, page.find('img')), page.find('article'))
  assert.equal(textAround(...tree, page.find('h1')), null)
})

test('a text that a library makes of it has no block of its own, and one of the code is no such text', () => {
  const [, , , ...pieces] = TEXT
  const page = pageOf(['main', 'page', 500, ['h1', null, 50, 'Help'], ...pieces])
  const made = page.find('main').children.slice(1)
  assert.deepEqual(at(page, treeOf({ main: [page.find('main')], h1: [page.find('h1')], Markdown: made }), 60).next, { words: 'Coffee' })
  assert.equal(at(page, treeOf({ main: [page.find('main')], h1: [page.find('h1')], Markdown: made }), 60).prev, undefined, 'the title is a block of the code')
  assert.equal(at(page, treeOf({ main: [page.find('main')], h1: [page.find('h1')], p: [page.find('p'), page.find('p', 1)], h2: [page.find('h2')], ul: [page.find('ul')], li: [page.find('li'), page.find('li', 1)] }), 60), null)
  const library = pageOf(['main', 'page', 100, ['p', 'x-text', 50, 'One'], ['p', 'x-text', 50, 'Two']])
  assert.equal(at(library, treeOf({ main: [library.find('main')], Texts: [library.find('p'), library.find('p', 1)] }), 60), null)
})

test('a page without any block of the project around its text has places between the pieces too', () => {
  const [, , , ...pieces] = TEXT
  // A theme from a package has made all of the page.
  const theme = pageOf(['body', null, 500, ['main', 'page', 450, ...pieces], ['footer', 'foot', 50, 'Contacts']])
  assert.equal(textAround(...treeOf({}), theme.find('img')), theme.find('main'))
  const { prev, next, before } = at(theme, treeOf({}), 135)
  assert.deepEqual([prev, next, before[0]], [{ words: 'slowly' }, { src: '/cup.jpg' }, 'slowly'])
  // A page in Markdown lies in a layout of the project: nothing is known of the pieces but what they stand in.
  const [model, tree] = treeOf({ main: [theme.find('main')] })
  const main = tree.byDom.get(theme.find('main'))
  for (const dom of theme.all) if (dom.tag && isIn(dom, theme.find('main'))) tree.byDom.set(dom, main)
  assert.equal(textAround(model, tree, theme.find('img')), theme.find('main'))
  assert.deepEqual(at(theme, [model, tree], 135), at(theme, treeOf({}), 135))
})
