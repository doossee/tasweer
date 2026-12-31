import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { readPiece } = await import('../src/lib/pieces.ts')
const { writtenOn } = await import('../src/lib/written.ts')

const theme = { platform: 'web', spacing: '0.25rem', colors: {}, radius: {}, text: {}, weight: {}, tracking: {}, shadow: {}, screens: {} }
/** All that the browser says of a box that nobody has dressed. */
const PLAIN = { display: 'block', position: 'static', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none', borderTopLeftRadius: '0px', getPropertyValue: () => '' }

test('the words of a selected tab get their look where it is told, and the other tabs keep theirs', () => {
  const [label, other] = [dom('div.tab-label'), dom('div.tab-label')]
  const [on, off] = [dom('label.tab.tab-selected', [label]), dom('label.tab', [other])]
  const list = dom('div.tabs', [on, off])
  const rules = ['.tab', '.tab-selected', '.tab-label'].map((selector) => ({ file: 'src/tabs.css', selector, at: [], nth: 0 }))
  const page = pageOf(dom('body', [list]), { '/app/src/tabs.css': '.tab { color: gray } .tab-selected { color: black } .tab-label { font-size: 14px }' })
  page.defaultView.getComputedStyle = () => PLAIN
  const read = (...piece) => readPiece(piece, writtenOn(page, { rules, library: null }), { theme, colorValues: {}, tops: [list], isOwn: () => true })
  const look = read(on, label)
  assert.deepEqual(['color', 'fontSize', 'weight'].map(look.whose), [on, label, label])
  const goesTo = (look, change) => Object.values(look.editOf(change, { name: 'Tabs', piece: 'Вкладка' }).changes)[0].ways[0].selector
  assert.deepEqual([goesTo(look, { '/color': 'text-primary' }), goesTo(read(off, other), { '/color': 'text-primary' }), goesTo(look, { '/fontSize': 'text-[16px]' })], ['.tab-selected', '.tab', '.tab-label'])
})

test('what one copy says itself is no look of the component, and a change from there goes to all the others', () => {
  const [mine, other] = [dom('button.kit-btn.!px-0'), dom('button.kit-btn')]
  const list = dom('div', [mine, other])
  const page = pageOf(dom('body', [list]), { '/app/src/app.css': String.raw`.kit-btn { padding-left: 20px; padding-right: 20px } .\!px-0 { padding-left: 0px !important; padding-right: 0px !important }` })
  const isRoom = (name) => /^padding-(left|right)$/.test(name)
  page.defaultView.getComputedStyle = (one) => ({ ...PLAIN, getPropertyValue: (name) => (isRoom(name) ? one.style.getPropertyValue(name) || (one === mine ? '0px' : '20px') : '') })
  const rules = [{ file: 'src/app.css', selector: '.kit-btn', at: [], nth: 0 }]
  const read = (one, copy) => readPiece([one], writtenOn(page, { rules, library: null }), { theme: { ...theme, on: true, spacing: { 5: 20, 6: 24 } }, colorValues: {}, tops: [one], isOwn: () => false, copy })
  const copy = { className: { target: 'copy', classes: '!px-0' } }
  const [look, usual] = [read(mine, copy), read(other, { className: null })]

  assert.deepEqual([look.slot.own, usual.slot.own], [{ pl: ['/px'], pr: ['/px'] }, undefined])
  assert.deepEqual([look.slot.classes, usual.slot.classes], ['px-5', 'px-5'], 'the others have it, and so does the component')
  const change = (from) => from.editOf({ '/px': 'px-6' }, { name: 'Button', piece: 'Кнопка' }).changes['/px'].ways
  assert.deepEqual([change(look)[0].selector, change(look)], ['.kit-btn', change(usual)])
  const { doms, keeps } = look.tryOn({ paddingLeft: '24px', paddingRight: '24px' }, null)
  assert.ok(doms.length === 2 && doms.includes(other))
  assert.deepEqual([keeps(mine, 'paddingLeft'), keeps(other, 'paddingLeft'), keeps(other, 'color')], [true, false, true])
  assert.deepEqual([...mine.style], [], 'the page is left as it was')

  // Said by the component as well, it is nothing that this copy has of its own.
  assert.equal(read(mine, { className: null }).slot.own, undefined)
})
