import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { leaveOpen } = await import('../src/lib/press.ts')

/** A page of layers, one after another at the end of the body: `[name, more, ...inside]`. What gets a press is written down. */
function pageOf(...layers) {
  const pressed = []
  const view = { getComputedStyle: (dom) => ({ position: dom.position ?? 'static' }), PointerEvent: class extends Event {}, MouseEvent: class extends Event {} }
  const ownerDocument = { defaultView: view }
  const all = {}
  const build = ([name, more = {}, ...inside]) => {
    const dom = {
      name, ownerDocument, width: 100, seen: true, children: inside.map(build), ...more,
      getBoundingClientRect: () => ({ width: dom.width, height: dom.width }),
      checkVisibility: () => dom.seen,
      contains: (one) => one === dom || dom.children.some((child) => child.contains(one)),
      matches: (css) => Boolean(dom.role) && css.includes(`[role=${dom.role}]`),
      querySelector: (css) => dom.children.find((child) => child.matches(css) || child.querySelector(css)) ?? null,
      dispatchEvent: (e) => pressed.push(`${name} ${e.type}`),
    }
    return (all[name] = dom)
  }
  const doc = { body: { children: layers.map(build) } }
  return { all, async leave(name) {
    pressed.length = 0
    leaveOpen(doc, { x: 1, y: 1 }, all[name] ?? null, all.app)
    await new Promise((done) => setTimeout(done))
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
