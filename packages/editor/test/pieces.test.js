import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { allIn, commonIn, cornersOf, fullName, groundOf, hiddenIn, kindsIn, nameOf, pieceAt, readPiece, seenOf, wordForTag } = await import('../src/lib/pieces.ts')
const { writtenOn } = await import('../src/lib/written.ts')

const theme = { platform: 'web', spacing: '0.25rem', colors: {}, radius: {}, text: {}, weight: {}, tracking: {}, shadow: {}, screens: {} }
/** All that the browser says of a box that nobody has dressed. */
const PLAIN = { display: 'block', position: 'static', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none', borderTopLeftRadius: '0px', getPropertyValue: () => '' }

test('the words of a selected tab get their look where it is told, and the other tabs keep theirs', () => {
  const [label, other] = [dom('div.tab-label'), dom('div.tab-label')]
  const [on, off] = [dom('label.tab.tab-selected', [label]), dom('label.tab', [other])]
  const list = dom('div.tabs', [on, off])
  const rules = ['.tab', '.tab-selected', '.tab-label'].map((selector) => ({ file: 'src/tabs.css', selector, at: [], nth: 0, says: [] }))
  const page = pageOf(dom('body', [list]), { '/app/src/tabs.css': '.tab { color: gray } .tab-selected { color: black } .tab-label { font-size: 14px }' })
  page.defaultView.getComputedStyle = () => PLAIN
  const read = (...piece) => readPiece(piece, writtenOn(page, { rules, library: null }), { theme, colorValues: {}, reach: { tops: [list], isOwn: () => true } })
  const look = read(on, label)
  assert.deepEqual(['color', 'fontSize', 'weight'].map(look.whose), [on, label, label])
  const goesTo = (look, change) => Object.values(look.editOf(change, { name: 'Tabs', piece: 'Вкладка' }).changes)[0].ways[0].selector
  assert.deepEqual([goesTo(look, { '/color': 'text-primary' }), goesTo(read(off, other), { '/color': 'text-primary' }), goesTo(look, { '/fontSize': 'text-[16px]' })], ['.tab-selected', '.tab', '.tab-label'])
})

test('a look for being pressed is not written where the one under the mouse is told', () => {
  const tab = dom('span.tab')
  const page = pageOf(dom('body', [tab]), { '/app/src/tabs.css': '.tab { color: gray } .tab:hover { color: black }' })
  page.defaultView.getComputedStyle = () => PLAIN
  const rules = ['.tab', '.tab:hover'].map((selector) => ({ file: 'src/tabs.css', selector, at: [], nth: 0, says: [] }))
  const look = readPiece([tab], writtenOn(page, { rules, library: null }), { theme, colorValues: {}, reach: { tops: [tab], isOwn: () => true } })
  const goesTo = (state) => Object.values(look.editOf({ [`${state}/color`]: `${state}:text-primary` }, { name: 'Tabs', piece: 'Вкладка' }).changes)[0].ways[0]
  assert.deepEqual(['hover', 'active'].map(goesTo).map(({ to, selector }) => [to, selector]), [['rule', '.tab:hover'], ['new', '.tab:active']])
})

test('a colour goes by the name that the site has for it, also with some of it see-through', () => {
  const colorOf = (value) => {
    const tab = dom('span.tab')
    const page = pageOf(dom('body', [tab]), { '/app/src/tabs.css': `.tab { color: ${value} }` })
    page.defaultView.getComputedStyle = () => ({ ...PLAIN, getPropertyValue: (name) => (name === 'color' ? 'rgb(1, 2, 3)' : '') })
    const rules = [{ file: 'src/tabs.css', selector: '.tab', at: [], nth: 0, says: [] }]
    return readPiece([tab], writtenOn(page, { rules, library: null }), { theme, colorValues: { accent: 'var(--accent)', brand: 'oklch(0.5 0.1 20)' }, reach: { tops: [tab], isOwn: () => true } }).slot.classes
  }
  const said = ['var(--accent)', 'var(--accent, #a3f)', 'color-mix(in srgb, var(--accent) 40%, transparent)', 'color-mix(in srgb, var(--other) 40%, transparent)', 'oklch(0.5 0.1 20 / 0.4)', 'var(--other)', 'rgba(0, 0, 0, 0)']
  assert.deepEqual(said.map(colorOf), ['text-accent', 'text-accent', 'text-accent/40', 'text-[#010203]', 'text-brand/40', 'text-[#010203]', 'text-transparent'])
})

test('a line on one side gets a kind for that side alone', () => {
  const edge = dom('div.card')
  const now = (lined) => (name) => (/-style$/.test(name) ? (lined.some((side) => name.includes(side)) ? 'solid' : 'none') : /-width$/.test(name) ? (lined.some((side) => name.includes(side)) ? '1px' : '0px') : '')
  const wish = (lined, util, key = '/borderB') => {
    const page = pageOf(dom('body', [edge]), { '/app/src/card.css': `.card { gap: 0; ${lined.map((side) => `border-${side}: 1px solid red`).join('; ')} }` })
    page.defaultView.getComputedStyle = () => ({ ...PLAIN, getPropertyValue: now(lined) })
    const look = readPiece([edge], writtenOn(page, { rules: [{ file: 'src/card.css', selector: '.card', at: [], nth: 0, says: [] }], library: null }), { theme, colorValues: {}, reach: { tops: [edge], isOwn: () => true } })
    return Object.values(look.editOf({ [key]: util }, { name: 'Card', piece: 'Карточка' }).changes)[0].css
  }
  assert.deepEqual(wish(['bottom'], 'border-b-2'), { 'border-bottom-width': '2px' })
  assert.deepEqual(wish([], 'border-b-2'), { 'border-bottom-width': '2px', 'border-bottom-style': 'solid' })
  const all = (value, what = 'width') => Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [`border-${side}-${what}`, value]))
  assert.deepEqual(wish([], 'border-2', '/borderWidth'), { ...all('2px'), 'border-style': 'solid' })
  assert.deepEqual(wish(['left', 'bottom'], 'border-2', '/borderWidth'), { 'border-top-width': '2px', 'border-right-width': '2px', 'border-top-style': 'solid', 'border-right-style': 'solid' })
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

test('what one copy says itself is no look of the component, and a change from there goes to all the others', () => {
  const [mine, other] = [dom('button.kit-btn.!px-0'), dom('button.kit-btn')]
  const list = dom('div', [mine, other])
  const page = pageOf(dom('body', [list]), { '/app/src/app.css': String.raw`.kit-btn { padding-left: 20px; padding-right: 20px } .\!px-0 { padding-left: 0px !important; padding-right: 0px !important }` })
  const isRoom = (name) => /^padding-(left|right)$/.test(name)
  page.defaultView.getComputedStyle = (one) => ({ ...PLAIN, getPropertyValue: (name) => (isRoom(name) ? one.style.getPropertyValue(name) || (one === mine ? '0px' : '20px') : '') })
  const rules = [{ file: 'src/app.css', selector: '.kit-btn', at: [], nth: 0, says: [] }]
  const read = (one, copy) => readPiece([one], writtenOn(page, { rules, library: null }), { theme: { ...theme, on: true, spacing: { 5: 20, 6: 24 } }, colorValues: {}, reach: { tops: [one], isOwn: () => false }, copy })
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

test('a frame is as round as what is seen, where a box without a look holds it', () => {
  const sized = (what, children, width, height, look) => Object.assign(dom(what, children), { look, getBoundingClientRect: () => ({ width, height }) })
  const corners = (outer) => {
    Object.assign(pageOf(outer, {}).defaultView, { innerWidth: 1200, innerHeight: 800 }).getComputedStyle = (one) => ({ ...PLAIN, borderRadius: '0px', ...one.look })
    return cornersOf(outer)
  }
  const round = { borderRadius: '12px', backgroundColor: 'rgb(255, 255, 255)' }
  assert.equal(corners(sized('div.window', [sized('i', [], 0, 0), sized('div.body', [], 390, 206, round)], 390, 206)), '12px')
  assert.equal(corners(sized('div.window', [sized('div.body', [], 390, 150, round)], 390, 206)), '0px', 'it is only a part of it')
  assert.equal(corners(sized('div.card', [sized('div.body', [], 390, 206, round)], 390, 206, { backgroundColor: 'rgb(0, 0, 0)' })), '0px', 'its own corners are seen')
  assert.equal(corners(sized('div.card', [], 390, 206, round)), '12px')
  // What a window is opened in takes no room itself, and a veil lies over the whole page.
  const veil = Object.assign(sized('div.veil', [], 0, 0, { position: 'fixed' }), { getBoundingClientRect: () => ({ left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 }) })
  assert.equal(corners(sized('div.root', [veil, sized('div.window', [sized('div.body', [], 390, 206, round)], 390, 206)], 1200, 0)), '12px')
})

test('a press on the empty field that lies over what is chosen means the field with the list', () => {
  const box = { width: 300, height: 44 }
  const field = (says) => Object.assign(dom('input.ui-select-input'), { type: 'search', value: '', placeholder: '', ...says })
  const selectWith = (input) => {
    const words = Object.assign(dom('div.ui-select-content', [input]), { childNodes: [{ nodeType: 3, nodeValue: 'Moscow' }, input] })
    const select = Object.assign(dom('div.ui-select', [words, dom('div.ui-select-suffix')]), { look: { backgroundColor: 'rgb(255, 255, 255)' } })
    const page = pageOf(dom('body', [select]), { '/app/src/ui.css': '.ui-select {} .ui-select-content {} .ui-select-input {} .ui-select-suffix {}' })
    page.defaultView.getComputedStyle = (one) => ({ ...PLAIN, visibility: 'visible', opacity: '1', ...one.look })
    for (const one of [select, ...select.querySelectorAll('*')]) one.getBoundingClientRect = () => box
    const node = { doms: [select] }
    const written = writtenOn(page, { rules: [], library: 'ui' })
    const ground = groundOf({ byDom: new Map([select, ...select.querySelectorAll('*')].map((one) => [one, node])) }, node)
    return { select, at: (one, deep) => pieceAt(one, ground, deep)[0], kinds: kindsIn(ground, written).map((piece) => fullName(nameOf(piece, written))) }
  }
  const [empty, typed, date] = [field(), field({ value: 'Mos' }), field({ type: 'date' })]
  const [closed, open, day] = [empty, typed, date].map(selectWith)
  assert.ok(closed.at(empty) === closed.select)
  assert.ok(closed.at(empty, true) === empty.parentElement, 'the words under it are the smallest thing')
  assert.ok(!closed.kinds.includes('Поле'), closed.kinds.join())
  assert.ok(open.at(typed, true) === typed && open.kinds.includes('Поле'), open.kinds.join())
  assert.ok(day.at(date, true) === date, 'an empty date shows how one is written')
})

test('the parts of a window are told, though what holds it has no size, and it is called by what is seen of it', () => {
  const white = { backgroundColor: 'rgb(255, 255, 255)' }
  const part = (name, children = [], look = {}, height = 200) => Object.assign(dom(`div.ui-modal-${name}`, children), { look, getBoundingClientRect: () => ({ width: 600, height }) })
  const words = (name) => Object.assign(part(name), { childNodes: [{ nodeType: 3, nodeValue: 'Delete?' }] })
  const wrap = part('wrap', [part('dialog', [part('container', [part('header', [words('title'), words('close')]), words('body')], white)])], { position: 'fixed' })
  const root = part('root', [part('mask', [], { position: 'fixed', backgroundColor: 'rgba(0, 0, 0, 0.45)' }), wrap], { overflow: 'visible' }, 0)
  const all = [root, ...root.querySelectorAll('*')]
  const page = pageOf(dom('body', [root]), { '/app/src/ui.css': ':root { --ui-color-primary: gold }' })
  page.defaultView.getComputedStyle = (one) => ({ ...PLAIN, visibility: 'visible', opacity: '1', ...one.look })
  const node = { doms: [root] }
  const ground = groundOf({ byDom: new Map(all.map((one) => [one, node])) }, node)
  const written = writtenOn(page, { rules: [], library: 'ui' })
  const kinds = () => kindsIn(ground, written).map((piece) => fullName(nameOf(piece, written)))
  assert.deepEqual(kinds(), ['Затемнение', 'Окно', 'Шапка окна', 'Заголовок окна', 'Крестик', 'Содержимое окна'])
  root.look = { overflow: 'hidden' }
  assert.deepEqual(kinds(), [], 'one that is folded up shows none of them')
})

/** An element with the room that it takes, the words in it, and how it looks. */
const box = (what, { inside = [], height = 20, words = '', ...look } = {}) => Object.assign(dom(what, inside), {
  look, childElementCount: inside.length, textContent: words + inside.map((one) => one.textContent).join(''), childNodes: [...(words ? [{ nodeType: 3, nodeValue: words }] : []), ...inside],
  getBoundingClientRect: () => ({ width: 300, height }),
})
/** A page of such ones, where the code knows nothing of what is in `top`. */
const shown = (top, css = '', rules = []) => {
  const page = pageOf(box('body', { inside: [top] }), { '/app/src/ui.css': css })
  page.defaultView.getComputedStyle = (one) => ({ ...PLAIN, visibility: 'visible', opacity: '1', overflow: 'visible', ...one.look })
  const node = { doms: [top] }
  return { ground: groundOf({ byDom: new Map([top, ...top.querySelectorAll('*')].map((one) => [one, node])) }, node), written: writtenOn(page, { rules: rules.map((selector) => ({ file: 'src/ui.css', selector, at: [], nth: 0, says: ['display'] })), library: 'ui', homes: ['src/ui.css'] }) }
}
const classesOf = (doms) => doms.map((one) => one.className)

test('all of a component is meant by any box that holds the whole of it, and by no part of it', () => {
  const button = box('button.ui-btn', { inside: [box('span.ui-btn-in', { inside: [box('span.ui-btn-text', { words: 'Save' }), box('span.ui-btn-gone', { display: 'none', height: 0 })] })] })
  shown(button)
  assert.deepEqual(classesOf(allIn([button])), ['ui-btn', 'ui-btn-in', 'ui-btn-text'])
  const row = box('div.ui-row', { inside: [box('span.ui-tag', { words: 'New' }), box('span.ui-tag', { words: 'Old' })] })
  shown(row)
  assert.deepEqual(classesOf(allIn([row])), ['ui-row'])
  // The veil is not what anybody means by the window, and what holds both of them takes no room.
  const window = box('div.ui-modal', { inside: [box('div.ui-modal-head', { words: 'Delete?' }), box('div.ui-modal-body', { words: 'For ever' })] })
  const root = box('div.ui-modal-root', { height: 0, inside: [box('div.ui-modal-mask', { position: 'fixed', height: 800 }), box('div.ui-modal-wrap', { position: 'fixed', height: 800, inside: [window] })] })
  shown(root)
  assert.deepEqual(classesOf(allIn([root])), ['ui-modal-wrap', 'ui-modal'])
  const gone = box('div.ui-tip', { display: 'none', height: 0 })
  shown(gone)
  assert.deepEqual(classesOf(allIn([gone])), ['ui-tip'], 'with nothing to see it is the block itself')
})

test('what the project hides in a component is told once for each kind, by its outermost element', () => {
  const off = { display: 'none', height: 0 }
  const arrow = () => box('span.ui-arrow', { ...off, inside: [box('span.ui-arrow-in', off)] })
  const list = box('div.ui-list', { inside: [box('div.ui-line', { words: 'One', inside: [arrow()] }), box('div.ui-line', { words: 'Two', inside: [arrow(), box('span.ui-badge')] })] })
  const more = '.ui-badge { display: none } .ui-line .ui-badge { display: block } .ui-line { color: red }'
  const { ground, written } = shown(list, `.ui-arrow, .ui-arrow-in { display: none } ${more}`, ['.ui-arrow, .ui-arrow-in', '.ui-badge', '.ui-line .ui-badge', '.ui-line'])
  const found = hiddenIn(ground, written)
  assert.deepEqual(classesOf(found), ['ui-arrow'])
  assert.ok(found[0] === list.children[0].children[0])
  const other = shown(list, `.ui-arrow-in { display: none } .ui-arrow { display: none } ${more}`, ['.ui-arrow-in', '.ui-arrow'])
  assert.deepEqual(classesOf(hiddenIn(other.ground, other.written)), ['ui-arrow'], 'whichever of them the file tells first')
  const [line] = list.children
  const outside = groundOf({ byDom: new Map([line, ...line.querySelectorAll('*')].map((one) => [one, 'line'])) }, { doms: [line] })
  assert.deepEqual(hiddenIn({ ...outside, isIn: () => false }, written), [], 'what belongs to another block is its own affair')
})

test('only what can be seen is counted, and a thing in another one is not one more', () => {
  const head = (height) => box('th.ui-head', { words: 'Name', height })
  const [seen, measured, thin] = [head(40), head(40), head(0)]
  const inner = box('th.ui-head', { words: 'Name' })
  const outer = box('th.ui-head', { inside: [inner] })
  shown(box('table', { inside: [box('tr', { inside: [seen, outer] }), box('tr', { height: 0, overflow: 'hidden', inside: [measured, thin] })] }))
  const counted = seenOf([seen, measured, thin, outer, inner])
  assert.ok(counted.length === 2 && counted[0] === seen && counted[1] === outer)
})

test('a part that is hidden and shown again leaves the code as it was', () => {
  const arrow = box('span.ui-select-arrow', { display: 'flex' })
  const select = box('div.ui-select', { words: 'All', inside: [arrow] })
  const read = (css, rules) => readPiece([arrow], shown(select, css, rules).written, { theme, colorValues: {}, reach: { tops: [select], isOwn: () => false } })
  const about = { name: 'Select', piece: 'Стрелка списка', id: 'Page:1' }
  const off = read('.ui-select-arrow { color: gray }', ['.ui-select-arrow']).turn('none', about)
  assert.deepEqual([off.edit.type, off.edit.name, off.edit.piece, off.isCommon, off.doms.length], ['piece', 'Select', 'Стрелка списка', true, 1])
  assert.deepEqual(off.edit.changes['/display'], { css: { display: 'none' }, util: 'hidden', ways: [{ to: 'rule', file: 'src/ui.css', selector: '.ui-select-arrow', at: [], nth: 0 }, ...off.edit.changes['/display'].ways.slice(1)] })
  const on = read('.ui-select-arrow { color: gray; display: none }', ['.ui-select-arrow']).turn(null, about)
  assert.deepEqual(on.edit.changes['/display'].css, { display: null })
  assert.deepEqual(on.edit.changes['/display'].ways.map(({ to }) => to), ['rule'])
  assert.equal(read('.ui-select-arrow { color: gray }', ['.ui-select-arrow']).turn(null, about), null, 'nothing hides it')
})

test('only a single drawing is called an icon, and not all that has one somewhere', () => {
  const icon = () => box('svg.lucide')
  const called = (one) => nameOf([one], { prefix: null, nameOf: () => null, theirName: () => null }).name
  const side = box('aside.side', { inside: [icon(), box('p', { words: 'Projects' }), icon()] })
  shown(side)
  assert.deepEqual([box('span.a', { inside: [icon()] }), box('span.b', { inside: [icon(), icon()] }), side].map(called), ['Значок', 'Часть', 'Часть'])
})
