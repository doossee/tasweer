import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { commonIn, nameOf, readPiece, wordForTag } = await import('../src/lib/pieces.ts')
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
  const read = (...piece) => readPiece(piece, writtenOn(page, { rules, library: null }), { theme, colorValues: {}, reach: { tops: [list], isOwn: () => true } })
  const look = read(on, label)
  assert.deepEqual(['color', 'fontSize', 'weight'].map(look.whose), [on, label, label])
  const goesTo = (look, change) => Object.values(look.editOf(change, { name: 'Tabs', piece: 'Вкладка' }).changes)[0].ways[0].selector
  assert.deepEqual([goesTo(look, { '/color': 'text-primary' }), goesTo(read(off, other), { '/color': 'text-primary' }), goesTo(look, { '/fontSize': 'text-[16px]' })], ['.tab-selected', '.tab', '.tab-label'])
})

test('what is changed on all of the site is told in a few words', () => {
  const told = (common, usual = []) => commonIn({ common: new Set(common), usual })
  assert.deepEqual([told(['bg']), told(['px', 'py']), told(['radius', 'bg'], ['bg', 'radius'])], ['фон меняется', 'отступы внутри меняются', 'фон и скругление меняются'])
  // What people change most often comes first, and a long list ends early.
  assert.equal(told(['opacity', 'px', 'bg', 'radius', 'borderWidth', 'shadow'], ['bg', 'px']), 'фон, отступы внутри, непрозрачность и другое меняются')
})

test('a part is called by a word of its library, also where the project has a name of its own for it', () => {
  const written = { prefix: null, nameOf: (one) => one.classList[0], theirName: (one) => one.classList.find((name) => /^(el|mat|mdc)-/.test(name)) ?? null }
  const called = (what) => nameOf([Object.assign(dom(what), { getAttribute: () => null, querySelector: () => null })], written).name
  assert.deepEqual(['div.el-card.order', 'div.order.el-card', 'div.order', 'span.mdc-evolution-chip__cell', 'div.mat-mdc-form-field', 'mat-toolbar.mat-toolbar'].map(called), ['Карточка', 'Карточка', 'Часть', 'Метка', 'Поле', 'Панель'])
  assert.deepEqual(['mat-card-title', 'mat-nav-list', 'router-outlet', 'div'].map(wordForTag), ['Заголовок карточки', 'Меню', null, null])
})
