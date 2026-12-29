import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { hasMenu, leaveOpen } = await import('../src/lib/press.ts')

/** A page of layers, one after another at the end of the body: `[name, more, ...inside]`. What gets a press is written down. */
function pageOf(...layers) {
  const pressed = []
  const view = { getComputedStyle: (dom) => ({ position: dom.position ?? 'static' }), PointerEvent: class extends Event {}, MouseEvent: class extends Event {} }
  const all = {}
  const ownerDocument = { defaultView: view, getElementById: (id) => all[id] ?? null }
  const build = ([name, more = {}, ...inside]) => {
    const dom = {
      name, ownerDocument, width: 100, seen: true, children: inside.map(build), ...more,
      getBoundingClientRect: () => ({ width: dom.width, height: dom.width }),
      checkVisibility: () => dom.seen,
      contains: (one) => one === dom || dom.children.some((child) => child.contains(one)),
      matches: (css) => Boolean(dom.role) && css.includes(`[role=${dom.role}]`),
      getAttribute: (key) => dom[key] ?? null,
      querySelector: (css) => dom.children.find((child) => child.matches(css) || child.querySelector(css)) ?? null,
      dispatchEvent: (e) => pressed.push(`${name} ${e.type}`),
    }
    return (all[name] = dom)
  }
  const doc = { body: { children: layers.map(build) } }
  const gone = (name) => leaveOpen(doc, { x: 1, y: 1 }, all[name] ?? null, all.app, all.field)
  return { all, gone, isOpen: () => hasMenu(doc, all.app), async leave(name) {
    pressed.length = 0
    await gone(name)
    return [...new Set(pressed.map((one) => one.split(' ')[0]))]
  } }
}
const site = ['root', {}, ['app', {}, ['button']]]
const floating = { position: 'absolute' }

test('an open menu closes with a click beside it, and what has been clicked does not hear of that', async () => {
  const { leave } = pageOf(['script', { width: 0 }], site, ['box', {}, ['menu', floating, ['row']]])
  assert.deepEqual([await leave('button'), await leave('row'), await leave('nothing')], [['root'], [], ['root']])
})

test('one that is closed or empty is left alone', async () => {
  const { leave } = pageOf(site, ['closed', { ...floating, seen: false }], ['messages', { ...floating, width: 0 }], ['words', {}])
  assert.deepEqual(await leave('button'), [])
})

test('a window stays when the list that is open in it closes', async () => {
  const { leave } = pageOf(site, ['shade', { position: 'fixed' }], ['window', { position: 'fixed', role: 'dialog' }, ['field']], ['list', floating, ['row']])
  assert.deepEqual([await leave('field'), await leave('row'), await leave('shade')], [['window'], [], []])
  const alone = pageOf(site, ['shade', { position: 'fixed' }], ['window', { position: 'fixed', role: 'dialog' }, ['field']])
  assert.deepEqual([await alone.leave('field'), await alone.leave('shade')], [[], []])
})

test('a menu stays with the one that it has opened', async () => {
  const { leave } = pageOf(site, ['menu', floating, ['row']], ['under', floating, ['deep']])
  assert.deepEqual([await leave('row'), await leave('deep')], [[], []])
})

test('only a menu that can be seen counts as an open one', () => {
  assert.equal(pageOf(site, ['box', {}, ['menu', floating]]).isOpen(), true)
  assert.equal(pageOf(site, ['closed', { ...floating, seen: false }], ['words', {}]).isOpen(), false)
  assert.equal(pageOf(['before', floating], site).isOpen(), false)
  assert.equal(pageOf(site, ['window', { position: 'fixed', role: 'dialog' }]).isOpen(), false)
})

test('a field hears that it has been left, unless they go on in the list that it has opened', async () => {
  const site = ['root', {}, ['app', {}, ['field', { 'aria-controls': 'other list' }], ['list', {}, ['row']], ['words']]]
  const inPage = pageOf(site)
  assert.deepEqual([await inPage.gone('row'), await inPage.gone('words'), await inPage.gone('nothing')], [false, true, true])
  const beside = pageOf(site, ['menu', floating, ['item']])
  assert.deepEqual([await beside.gone('item'), await beside.gone('words')], [false, true])
})
