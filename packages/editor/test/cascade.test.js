import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { cascadeOn, hasRules, nested, posed, roundOf, split, turnsIn, variablesIn, weigh, windowsIn } = await import('../src/lib/cascade.ts')
const { variableOf, writtenOn } = await import('../src/lib/written.ts')

test('a selector weighs as much as in the browser', () => {
  const all = { 'a': 1, '.tab': 1000, '#top': 1e6, '.tabs .tab.on': 3000, 'ul > li:first-child': 1002, 'a:hover::before': 1002, '[data-on="a.b"] p': 1001, ':where(.a, .b) .c': 1000, ':is(.a, #b) .c': 1001000, '.a:not(.b.c)': 3000, '.a:nth-child(2n + 1 of .b)': 3000, '.w-1\\/2': 1000 }
  assert.deepEqual(Object.fromEntries(Object.keys(all).map((one) => [one, weigh(one)])), all)
})

test('texts are cut where no bracket and no quote holds them together', () => {
  assert.deepEqual(split(':is(.a, .b) .c, [title="a, b"], .d'), [':is(.a, .b) .c', '[title="a, b"]', '.d'])
  assert.deepEqual([nested('&:hover, .in', '.card'), nested('.a &', '.b'), nested('&-x', '.a, .b')], ['.card:hover, .card .in', '.a .b', ':is(.a, .b)-x'])
  assert.deepEqual(variablesIn('1px solid rgb(var(--a) / var( --b , var(--a)))'), ['--a', '--b'])
})

test('the state of an element is asked about, and no other', () => {
  assert.deepEqual([posed('.a:hover', ''), posed('.a:hover', 'hover'), posed('.a:active', 'hover'), posed('.a:hover-card', '')], ['.a:not(*)', '.a:where(*)', '.a:not(*)', '.a:hover-card'])
})

const tabs = (what = 'div.tabs') => {
  const [on, off] = ['button.tab.on', 'button.tab'].map((what) => dom(what))
  const list = dom(what, [on, off])
  return { on, off, list, root: dom('body', [list]) }
}

test('the line that wins is found the way the browser finds it', () => {
  const { on, off, list, root } = tabs()
  const doc = pageOf(root, {
    'a.css': '.tabs { color: gray; --gap: 4px } .tab { padding-left: 8px; padding-right: 8px; color: blue } .tab.on { color: black } @media (min-width: 640px) { .tab { padding-left: 10px } } @media (min-width: 1600px) { .tab { padding-left: 99px } }',
    'b.css': '.tab { color: green } .tab:hover { color: red } @layer base { .tabs .tab.on { color: pink !important; margin-top: 1px } .tab { margin-top: 2px } }',
  })
  const { said, trail } = cascadeOn(doc)
  const value = (one, name, state) => said(one, name, state)?.value
  assert.deepEqual([value(off, 'color'), value(off, 'color', 'hover')], ['green', 'red'])
  assert.equal(value(on, 'color'), 'pink', 'an important line wins over the others, in whatever layer it is')
  assert.deepEqual([value(off, 'padding-left'), value(off, 'padding-right')], ['10px', '8px'], 'only what goes for a screen of this width')
  assert.equal(value(on, 'margin-top'), '1px')
  assert.equal(said(off, 'border-top-width'), null)
  // What a box says of its text goes for all in it, and its room does not.
  const words = Object.assign(dom('span'), { parentElement: off, ownerDocument: doc })
  assert.deepEqual([said(words, 'color').dom === off, said(words, 'padding-left')], [true, null])
  assert.deepEqual([value(list, 'color'), said(off, '--gap').dom === list], ['gray', true])
  // A button takes only what somebody says of it: the browser has a colour for it, and the size of a heading is told by itself too.
  const [bare, title] = [dom('button'), dom('h3')]
  for (const one of [bare, title]) one.parentElement = list
  assert.deepEqual([value(bare, 'color'), value(title, 'color'), value(title, 'font-size'), said(bare, '--gap')?.value], [undefined, 'gray', undefined, '4px'])
  assert.deepEqual(trail({ dom: off, rule: null, by: { text: '', weight: 0 }, name: 'gap', value: 'var(--gap)', important: false }).map(({ name, said }) => [name, said.value]), [['--gap', '4px']])
})

test('a condition tells at which widths it turns, in whatever words it is said', () => {
  const all = {
    '@media (max-width: 767px)': [[[767, 768]], [null, 767]], '@media screen and (min-width: 48em)': [[[767, 768]], [768, null]], '@media (width < 600px)': [[[599, 600]], [null, 599]], '@media (1000px > width)': [[[999, 1000]], [null, 999]],
    '@media (400px <= width <= 900px)': [[[399, 400], [900, 901]], [400, 900]], '@media only screen and (min-width: 640px) and (max-width: 1023.98px)': [[[639, 640], [1023.98, 1024]], [640, 1023.98]],
    // What asks for something else as well is about no windows alone.
    '@media (min-width: 600px) and (orientation: landscape)': [[[599, 600]], null], '@media (max-width: 600px), print': [[[600, 601]], null], '@media (prefers-color-scheme: dark)': [[], null], '@media print': [[], null],
  }
  const told = (one) => { const windows = windowsIn(one); return [turnsIn(one).map(({ to, from }) => [to, from]), windows && [windows.from, windows.to]] }
  assert.deepEqual(Object.fromEntries(Object.keys(all).map((one) => [one, told(one)])), all)
  // People say the round one of the two.
  assert.deepEqual([roundOf({ to: 767, from: 768 }), roundOf({ to: 1024, from: 1025 }), roundOf({ to: 1023.98, from: 1024 })], [768, 1024, 1024])
})

test('a line is known for windows of other widths as well', () => {
  const title = dom('h1.title')
  const css = '.title { font-size: 32px } @media (max-width: 600px) { .title { font-size: 20px } } @media screen { @media (min-width: 1600px) { .title { font-size: 48px } } } @media (min-width: 1700px) { .row { gap: 2px } }'
  const { all, rules, isOnAt, saidOn, turnsOf } = cascadeOn(pageOf(dom('body', [title]), { 'a.css': css }))
  assert.deepEqual([undefined, 390, 600, 601, 1599, 1600].map((width) => saidOn(title, 'font-size', '', [], width).value), ['32px', '20px', '20px', '32px', '32px', '48px'])
  // What is for other windows is no rule of this one.
  assert.deepEqual([all.length, rules.length], [4, 1])
  assert.deepEqual([390, 1200, 1650].map((width) => all.map((one) => Number(isOnAt(one, width))).join('')), ['1100', '1000', '1010'])
  assert.deepEqual(turnsOf(title), [{ to: 600, from: 601 }, { to: 1599, from: 1600 }], 'the others say nothing of it')
})

const rule = (selector, more = {}) => ({ file: 'src/tabs.css', selector, at: [], nth: 0, says: [], applies: '', ...more })

test('a class is on the page once a rule for it is, and not for one that only begins like it', () => {
  const doc = pageOf(dom('main'), { 'a.css': String.raw`.mt-2\.5 { margin-top: 10px } @media (min-width: 640px) { .sm\:p-2:hover { padding: 8px } } .\!mb-0 { margin-bottom: 0 }` })
  assert.deepEqual([['mt-2.5'], ['mt-2'], ['sm:p-2'], ['p-2'], ['mb-0'], ['mb-0', '!mb-0']].map((names) => hasRules(doc, [names])), [true, false, true, false, false, true])
  assert.deepEqual([hasRules(doc, [['mt-2.5'], ['sm:p-2']]), hasRules(doc, [['mt-2.5'], ['p-2']]), hasRules(doc, [])], [true, false, true])
})

test('a new look goes where the old one is written, and otherwise into a rule for this part alone', () => {
  const { on, off, list, root } = tabs()
  const css = '.tabs .tab { color: gray } .tabs .on { color: black }'
  const written = writtenOn(pageOf(root, { '/node_modules/kit/kit.css': '.tab { color: blue; padding-left: 8px }', '/app/src/tabs.css': css }), { rules: [rule('.tabs .tab'), rule('.tabs .on')], library: null })
  const ways = (one, names, own = () => true, state = '') => written.waysTo({ dom: one, names, state, want: null, tops: [list], isOwn: own }).map((way) => (way.to === 'new' ? `new ${way.selector}` : way.selector))
  assert.equal(ways(off, ['color'])[0], '.tabs .tab')
  assert.equal(ways(on, ['color'])[0], '.tabs .on')
  // The library says it now: one of the project's own rules is as good a place, where it is stronger than that.
  assert.equal(ways(off, ['padding-left'])[0], '.tabs .tab')
  // Under the mouse nothing is said yet. A class that others have too needs one before it that is only of this component, and the selected tab has a colour of its own.
  assert.equal(ways(off, ['color'], undefined, 'hover')[0], 'new .tab:not(.on):hover')
  assert.equal(ways(off, ['color'], (name) => name === 'tabs', 'hover')[0], 'new .tabs .tab:not(.on):hover')
  assert.deepEqual(ways(off, ['padding-left'], (name) => name === 'tabs', 'hover'), ['new .tabs .tab:hover'])
  assert.deepEqual([written.saidBy(off, 'color', [list]).line.value, written.saidBy(off, 'padding-left', [list])], ['gray', null])
  // A line in the element itself wins over every rule.
  assert.deepEqual(ways(Object.assign(dom('button.tab', [], 'color: red'), { parentElement: list }), ['color']), [])
})

test('one sheet of the page may hold several files, and each of them ends with a rule that says which one it was', () => {
  const words = dom('h1.title')
  const root = dom('body', [words])
  const doc = pageOf(root, { 'http://localhost/styles.css': '.title { color: gray } tasweer-sheet { --tasweer-file: "src/a%20b.css"; } .title { color: black } tasweer-sheet[_ngcontent-ng-c1] { --tasweer-file: "src/styles.css"; } .title { margin-top: 1px }' })
  const { rules, said } = cascadeOn(doc)
  assert.deepEqual(rules.map(({ file }) => file), ['src/a b.css', 'src/styles.css', 'http://localhost/styles.css'])
  assert.equal(said(words, 'color').rule.file, 'src/styles.css')
  const unset = pageOf(root, { 'http://localhost/styles.css': '.title { color: gray } .chip { all: unset } .title { gap: 0 } tasweer-sheet { --tasweer-file: "src/a.css"; }' })
  assert.deepEqual(cascadeOn(unset).rules.map(({ file, selector }) => [file, selector]), ['.title', '.chip', '.title'].map((selector) => ['src/a.css', selector]), 'one that takes all away is no sign')
  // Those of packages stand between them. In a CSS module the rule has a class, and that gets another name like all of them.
  const mixed = pageOf(root, { 'http://localhost/page.css': '.lib { gap: 0 } .x1 { --tasweer-file: ""; } .title { color: gray } .x2 { --tasweer-file: "src/a.module.css"; } .lib { gap: 1px } .x1 { --tasweer-file: ""; } .title { color: black } .x2 { --tasweer-file: "src/b.css"; }' })
  assert.deepEqual(cascadeOn(mixed).rules.map(({ file }) => file), ['', 'src/a.module.css', '', 'src/b.css'])
})

test('a list of names is the same one in whatever order the page has it', () => {
  const words = dom('b.note')
  const code = '.card .note, .page .note, .card .sign, .page .sign'
  for (const onPage of ['.card .note, .card .sign, .page .note, .page .sign', ':is(.card, .page) .note, :is(.card, .page) .sign', code]) {
    const { cascade, sourceOf } = writtenOn(pageOf(dom('body', [dom('p.card', [words])]), { '/app/src/a.scss': `${onPage} { color: navy }` }), { rules: [rule(code, { file: 'src/a.scss' }), rule('.card .note', { file: 'src/a.scss' })], library: null })
    assert.equal(sourceOf(cascade.rules[0])?.selector, code, onPage)
  }
})

/** A button of a library in a component with styles of its own. The button is a tag of that component, and the words in it are not. */
const inside = (mark, button = `button.lib-button.save${mark}`) => {
  const label = dom('span.lib-label')
  const save = dom(button, [label])
  const card = dom(`div.card${mark}`, [save])
  return { label, save, card, root: dom('body[_nghost-ng-c1]', [card]) }
}
/** Where a new look of an element goes. The library is on the page before all of the project or, as with Angular, after its common sheet. */
const placeOf = ({ card, root }, one, { sheets, rules, homes = [], held, isSigned = false, name = 'border-top-left-radius', want = null, reach = {} }, isOwn = () => true) => {
  const written = writtenOn(pageOf(root, sheets), { rules: rules.map(([file, selector, more]) => rule(selector, { file, ...more })), library: null, homes, held, isSigned })
  const about = { dom: one, names: [name], state: '', tops: [card], isOwn, ...reach }
  const [way] = written.waysTo({ ...about, want })
  // What is told of it has to be true: a rule that names what is open is about that alone.
  return way && { ...way, ...(written.isCommon(about) && { isCommon: true }) }
}
const LIBRARY = { '/node_modules/lib/lib.css': '.lib-button { border-radius: 4px } .lib-label { border-radius: 2px }' }

test('a rule in the styles of a component of Vue reaches what is not its own by a word for that', () => {
  const page = inside('[data-v-1]')
  const given = { sheets: { ...LIBRARY, '/app/src/Card.vue?vue&type=style&index=0&lang.css': '.card[data-v-1] { display: grid }' }, rules: [['src/Card.vue', '.card']] }
  const reach = { file: 'src/Card.vue' }
  const place = (one, more) => placeOf(page, one, { reach, ...given, ...more })
  assert.deepEqual(place(page.save), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/Card.vue' })
  assert.deepEqual(place(page.label), { to: 'new', selector: '.card :deep(.lib-label)', after: '.card', file: 'src/Card.vue' })
  // The rule that says it by such a word is found, and changed.
  const deep = { sheets: { ...given.sheets, '/app/src/Card.vue?vue&type=style&index=1&lang.css': '.card[data-v-1] .lib-label { border-radius: 9px }' }, rules: [...given.rules, ['src/Card.vue', '.card :deep(.lib-label)', { sheet: 1 }]] }
  assert.deepEqual(place(page.label, deep), { to: 'rule', file: 'src/Card.vue', selector: '.card :deep(.lib-label)', at: [], nth: 0 })
  // Where no class is only of this component, the rule is one for all of the site.
  const [common, main] = [{ '/app/src/main.css': 'body { margin: 0 }' }, ['src/main.css', 'body']]
  assert.deepEqual(placeOf(page, page.save, { sheets: { ...given.sheets, ...common }, rules: [...given.rules, main], homes: ['src/main.css'] }, () => false), { to: 'new', selector: '.lib-button', file: 'src/main.css', isCommon: true })
  assert.deepEqual(placeOf(page, page.save, given, () => false), { to: 'new', selector: ':global(.lib-button)', after: '.card', file: 'src/Card.vue', isCommon: true })
  // The styles of another component are none of this one, whatever they are about: the next page may not have them.
  assert.deepEqual(place(page.save, { reach: { file: 'src/Shop.vue' }, sheets: { ...given.sheets, ...common }, rules: [...given.rules, main], homes: ['src/main.css'] }), { to: 'new', selector: '.card .lib-button', file: 'src/main.css' })
})

test('the page counts the styles in a file as it likes, and they are told by what is in them', () => {
  const page = inside('[data-v-1]')
  const rules = [['src/Card.vue', '.card'], ['src/Card.vue', '.lib-button', { sheet: 1 }], ['src/Card.vue', '.card', { sheet: 2, nth: 1, says: [['border-radius', '9px']] }]]
  const id = (n) => `/app/src/Card.vue?vue&type=style&index=${n}&lang.css`
  const css = ['.card[data-v-1] { display: grid }', '.lib-button[data-v-1] { border-radius: 9px }', '.card[data-v-1] { border-radius: 9px }']
  // As they stand, from the end, and without one that is empty.
  for (const numbers of [[0, 1, 2], [2, 1, 0], [1, 2, 3]]) {
    const given = { rules, reach: { file: 'src/Card.vue' }, sheets: { ...LIBRARY, ...Object.fromEntries(css.map((text, n) => [id(numbers[n]), text])) } }
    assert.deepEqual(placeOf(page, page.save, given), { to: 'rule', file: 'src/Card.vue', selector: '.lib-button', at: [], nth: 0 }, String(numbers))
    // Two rules have the same words, and the lines in them tell which is which.
    assert.deepEqual(placeOf(page, page.card, given), { to: 'rule', file: 'src/Card.vue', selector: '.card', at: [], nth: 1 }, String(numbers))
  }
})

test('Svelte names what is not its own in another way, and gives a tag of a library no mark at all', () => {
  const page = inside('.svelte-1x2', 'button.lib-button.save')
  const sheets = { ...LIBRARY, '/app/src/Card.svelte?svelte&type=style&lang.css': '.card.svelte-1x2 { display: grid }' }
  const reach = { file: 'src/Card.svelte' }
  assert.deepEqual(placeOf(page, page.save, { reach, sheets, rules: [['src/Card.svelte', '.card']] }), { to: 'new', selector: '.card :global(.lib-button)', after: '.card', file: 'src/Card.svelte' })
  // Nothing but its own rule tells what stands there without a mark.
  const own = { reach, sheets: { ...LIBRARY, '/app/src/Card.svelte?svelte&type=style&lang.css': '.save { display: grid }' }, rules: [['src/Card.svelte', ':global(.save)']] }
  assert.deepEqual(placeOf(page, page.label, own), { to: 'new', selector: ':global(.save .lib-label)', after: ':global(.save)', file: 'src/Card.svelte' })
})

const sign = (file) => `tasweer-sheet { --tasweer-file: "${file}"; }`

test('the styles of a component of Angular reach only its own tags, and all else goes to a sheet for all of the site', () => {
  const page = inside('[_ngcontent-ng-c1]')
  const given = {
    isSigned: true,
    sheets: { 'http://localhost/styles.css': `body { margin: 0 } ${sign('src/styles.css')}`, '': `.card[_ngcontent-ng-c1] { display: grid } ${sign('src/card.css')}`, ...LIBRARY },
    rules: [['src/styles.css', 'body'], ['src/theme.css', '.lib-tab'], ['src/card.css', '.card']],
    homes: ['src/styles.css', 'src/theme.css'],
    held: { 'src/card.css': ['src/card.ts#Card'] },
    reach: { home: 'src/card.ts#Card' },
  }
  assert.deepEqual(placeOf(page, page.save, given), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/card.css' })
  assert.deepEqual(placeOf(page, page.label, given), { to: 'new', selector: '.card .lib-label', file: 'src/styles.css' })
  // The library comes after it, so a rule as heavy as its own would do nothing. And a sheet that this page does not have would not help, whatever it is about.
  assert.deepEqual(placeOf({ ...page, card: page.label }, page.label, given, () => false), { to: 'new', selector: '.lib-label.lib-label', file: 'src/styles.css', isCommon: true })
  const host = { ...given, sheets: { ...given.sheets, '': `[_nghost-ng-c1] .lib-label { border-radius: 9px } ${sign('src/card.css')}` }, rules: [...given.rules, ['src/card.css', ':host ::ng-deep .lib-label']] }
  assert.deepEqual(placeOf(page, page.label, host), { to: 'rule', file: 'src/card.css', selector: ':host ::ng-deep .lib-label', at: [], nth: 0 })
  // Two components may take their styles from the same file, and what is written there is about both.
  const both = { ...given, held: { 'src/card.css': ['src/card.ts#Card', 'src/shop.ts#Shop'] } }
  assert.deepEqual(placeOf(page, page.card, { ...both, name: 'display' }, () => false), { to: 'rule', file: 'src/card.css', selector: '.card', at: [], nth: 0, isCommon: true })
  assert.deepEqual(placeOf(page, page.card, { ...given, name: 'display' }, () => false), { to: 'rule', file: 'src/card.css', selector: '.card', at: [], nth: 0 })
  assert.deepEqual(placeOf(page, page.save, both, () => false), { to: 'new', selector: '.card .lib-button', file: 'src/styles.css', isCommon: true })
})

test('a part is told from those of other components in the closest way that there is', () => {
  // In a class of this component stands a card of its own, and one that another component has there.
  const [own, foreign] = [dom('div.lib-card[_ngcontent-ng-c1]'), dom('div.lib-card[_ngcontent-ng-c2]')]
  const wide = dom('div.wide[_ngcontent-ng-c1]', [own, dom('app-frame[_ngcontent-ng-c1][_nghost-ng-c2]', [foreign])])
  const page = { card: wide, root: dom('body', [dom('app-shop[_nghost-ng-c1]', [wide])]) }
  const given = {
    isSigned: true, homes: ['src/styles.css'], held: { 'src/shop.css': ['src/shop.ts#Shop'], 'src/frame.ts?1': ['src/frame.ts#Loose'] }, reach: { home: 'src/shop.ts#Shop' },
    sheets: { 'http://localhost/styles.css': `.lib-card { border-radius: 4px } body { margin: 0 } ${sign('src/styles.css')}`, '': `.wide[_ngcontent-ng-c1] { display: grid } ${sign('src/shop.css')}` },
    rules: [['src/styles.css', 'body'], ['src/shop.css', '.wide']],
  }
  assert.deepEqual(placeOf(page, own, given, (name) => name === 'wide'), { to: 'new', selector: '.wide .lib-card', after: '.wide', file: 'src/shop.css' })
  // The styles of another class are about all of the site, but only as long as that one is there.
  const loose = { ...given, sheets: { ...given.sheets, ' ': `.lib-card { margin: 0 } ${sign('src/frame.ts?index=1')}` }, rules: [...given.rules, ['src/frame.ts', '.lib-card', { sheet: 1 }]] }
  assert.deepEqual(placeOf(page, foreign, loose, () => false), { to: 'new', selector: 'app-shop .lib-card', file: 'src/styles.css' })
  assert.deepEqual(placeOf(page, foreign, { ...loose, reach: { home: 'src/frame.ts#Loose', isBlock: true } }, () => false), { to: 'rule', file: 'src/frame.ts', selector: '.lib-card', at: [], nth: 0, isCommon: true })
})

test('what a rule is only about may stand on the very thing, or on the one that holds its words', () => {
  const sheets = { '/node_modules/lib/lib.css': '.lib-button { border-radius: 4px } .lib-button > span { font-style: normal }', '/app/src/main.css': '.big { margin: 0 }' }
  const words = dom('span')
  const button = dom('button.lib-button.big', [words])
  const given = { sheets, rules: [['src/main.css', '.big']], homes: ['src/main.css'], name: 'font-style' }
  const page = { root: dom('body', [button]), card: button }
  assert.deepEqual(placeOf(page, words, given), { to: 'new', selector: '.big > span', after: '.big', file: 'src/main.css' })
  // The library comes later: it takes both names then, and not a class of the library that is nowhere around.
  assert.equal(placeOf(page, words, { ...given, sheets: Object.fromEntries(Object.entries(sheets).reverse()) }).selector, '.lib-button.big > span')
  // The tag of a component of Angular may be given a class where it stands, and other copies have none.
  const inner = dom('span.lib-label')
  const host = dom('app-bare.plate', [inner])
  const angular = { isSigned: true, homes: ['src/styles.css'], rules: [['src/styles.css', '.plate']], reach: { isHost: true }, sheets: { ...LIBRARY, 'http://localhost/styles.css': `.plate { margin: 0 } ${sign('src/styles.css')}` } }
  const place = (one, more) => placeOf({ root: dom('body', [host]), card: host }, one, { ...angular, ...more }, () => false)
  assert.deepEqual(place(host), { to: 'new', selector: 'app-bare', after: '.plate', file: 'src/styles.css' })
  assert.deepEqual(place(host, { reach: { isHost: true, state: 'hover' } }), { to: 'new', selector: 'app-bare:hover', after: '.plate', file: 'src/styles.css' })
  assert.deepEqual(place(inner), { to: 'new', selector: 'app-bare .lib-label', file: 'src/styles.css' })
  // Its class says it now, and that one is about others too.
  assert.deepEqual(place(host, { name: 'margin-top' }), { to: 'rule', file: 'src/styles.css', selector: '.plate', at: [], nth: 0, isCommon: true })
})

test('what goes is taken from where it stands, and from nowhere else', () => {
  const page = inside('')
  const given = { rules: [['src/main.css', '.lib-button'], ['src/main.css', '.card']], homes: ['src/main.css'], sheets: { ...LIBRARY, '/app/src/main.css': '.lib-button { border-radius: 9px } .card { display: grid }' }, want: { gone: true } }
  const isOwn = (name) => name === 'card'
  assert.deepEqual(placeOf(page, page.save, given, isOwn), { to: 'rule', file: 'src/main.css', selector: '.lib-button', at: [], nth: 0, isCommon: true })
  assert.equal(placeOf(page, page.label, given, isOwn), undefined)
})

test('a rule of the page is from the file that it says, and not from another one with the same words', () => {
  const page = inside('[_ngcontent-ng-c1]')
  const place = (sheets, rules, more) => placeOf(page, page.card, { sheets, rules, isSigned: true, ...more })
  const same = { '': `.card[_ngcontent-ng-c2] { border-radius: 1px } ${sign('src/pair.ts')}`, ' ': `.card[_ngcontent-ng-c1] { border-radius: 2px } ${sign('src/pair.ts?index=1')}` }
  assert.deepEqual(place(same, [['src/pair.ts', '.card'], ['src/pair.ts', '.card', { sheet: 1, nth: 1 }]]), { to: 'rule', file: 'src/pair.ts', selector: '.card', at: [], nth: 1 })
  // Nobody can tell where this one is from: the sheet had no sign, or it is one of the library.
  const nameless = { 'http://localhost/styles.css': `body { margin: 0 } ${sign('src/styles.css')}`, '': '.card[_ngcontent-ng-c1] { border-radius: 2px }' }
  assert.deepEqual(place(nameless, [['src/styles.css', 'body'], ['src/other.css', '.card']], { homes: ['src/styles.css'] }), { to: 'new', selector: '.card.card.card', file: 'src/styles.css' })
  // Where only some have no name, it is none of those that have one.
  const vite = { '/app/src/main.css': '.lib-button { margin: 0 }', '': '.lib-button { border-radius: 2px }' }
  assert.deepEqual(placeOf(page, page.save, { sheets: vite, rules: [['src/main.css', '.lib-button']], homes: ['src/main.css'] }), { to: 'new', selector: '.lib-button.lib-button', after: '.lib-button', file: 'src/main.css' })
  // Names that end alike are told apart by the longest of them.
  const two = { '/app/projects/shop/src/main.css': '.card { border-radius: 2px }' }
  assert.equal(placeOf(page, page.card, { sheets: two, rules: [['src/main.css', '.card'], ['projects/shop/src/main.css', '.card']] }).file, 'projects/shop/src/main.css')
})

test('a sheet of the page also holds those that its file takes in', () => {
  const title = dom('h1.title')
  const root = dom('body', [title])
  const [a, b, main] = ['src/a.css', 'src/deep/_b.scss', 'src/main.scss'].map((file) => rule('.title', { file }))
  const more = { library: null, parts: { 'src/main.scss': ['src/a.css', 'src/deep/_b.scss'] } }
  const from = (sheets, rules, given = more) => {
    const { cascade, sourceOf } = writtenOn(pageOf(root, sheets), { rules, ...given })
    return cascade.rules.map((one) => sourceOf(one) && `${sourceOf(one).file} ${sourceOf(one).nth}`)
  }
  const three = '.title { color: gray } .title { color: black } .title { margin: 0 }'
  // In this order they stand on the page, in whatever order the server has read them.
  assert.deepEqual(from({ '/app/src/main.scss': three }, [main, b, a]), ['src/a.css 0', 'src/deep/_b.scss 0', 'src/main.scss 0'])
  assert.deepEqual(from({ '/app/src/main.scss': three }, [main, b, a], { library: null }), ['src/main.scss 0', 'src/main.scss 0', 'src/main.scss 0'])
  // One may be taken in only for some screens, and has conditions of its own in there.
  const narrow = rule('.title', { file: 'src/a.css', at: ['@media (min-width: 640px)'], nth: 0 })
  assert.deepEqual(from({ '/app/src/main.scss': '@media screen { .title { color: gray } @media (min-width: 640px) { .title { color: black } } }' }, [a, narrow].map((one, n) => ({ ...one, nth: n }))), ['src/a.css 0', 'src/a.css 1'])
  // Where a file says at its end that it was that one, what stands in it without a name is from its parts.
  assert.deepEqual(from({ 'http://localhost/page.css': `.title { color: gray } .x { --tasweer-file: ""; } .title { color: black } ${sign('src/main.scss')}` }, [main, a]), ['src/a.css 0', 'src/main.scss 0'])
  // Somebody else's rule in the same words is none of them, as long as the page has theirs.
  assert.deepEqual(from({ '/app/src/main.scss': '.title { color: gray }', '': '.title { margin: 0 }' }, [a]), ['src/a.css 0', null])
})

test('a condition is said in the words that the sheet has for it', () => {
  const root = dom('body', [dom('h1.title'), dom('p.lead')])
  const at = '@media (max-width: $phone)'
  const [title, narrow, lead] = [rule('.title', { file: 'src/a.scss', says: [['opacity', '1']] }), rule('.title', { file: 'src/a.scss', at: [at], says: [['gap', '2px']] }), rule('.lead', { file: 'src/a.scss', says: [['gap', '4px']] })]
  const { cascade, conditionFor, saysOf, sourceOf, turns } = writtenOn(pageOf(root, { '/app/src/a.scss': '.title { opacity: 1 } @media (max-width: 600px) { .title { gap: 2px } } .lead { gap: 4px }' }), { rules: [title, narrow, lead], library: null })
  // Nobody here knows what `$phone` is, but the page does.
  assert.deepEqual(cascade.all.map(sourceOf), [title, narrow, lead])
  assert.deepEqual([conditionFor('src/a.scss', { from: null, to: 600 }), conditionFor('src/a.scss', { from: null, to: 700 }), conditionFor('src/b.css', { from: 601, to: 700 })], [at, '@media (max-width: 700px)', '@media (min-width: 601px) and (max-width: 700px)'])
  assert.deepEqual(turns, [{ to: 600, from: 601 }])
  // What a class says for some windows is a part of what it says.
  assert.deepEqual([title, narrow, lead].map((one) => [...saysOf(one)].join()), ['opacity,gap', 'opacity,gap', 'gap'])
})

test('a rule for some screens is found in a file that is taken in, in whatever words it says which', () => {
  const root = dom('body', [dom('h1.hero')])
  const [plain, phone, wide] = [[], ['@include phone'], ['@include wide']].map((at) => rule('.hero', { file: 'src/_hero.scss', at }))
  const from = (css, rules, more = { parts: { 'src/main.scss': ['src/_hero.scss'] } }) => {
    const { cascade, sourceOf } = writtenOn(pageOf(root, { '/app/src/main.scss': css }), { rules, library: null, ...more })
    return cascade.all.map((one) => sourceOf(one)?.at.join() ?? null)
  }
  const [all, narrow] = ['.hero { gap: 40px }', '@media (max-width: 600px) { .hero { gap: 12px } }']
  assert.deepEqual(from(`${all} ${narrow}`, [plain, phone]), ['', '@include phone'])
  assert.deepEqual(from(`${narrow} ${all}`, [plain, phone]), ['@include phone', ''])
  assert.deepEqual(from(`${all} ${narrow} @media (min-width: 900px) { .hero { gap: 50px } }`, [plain, phone, wide]), ['', '@include phone', '@include wide'])
  // One word may stand for several conditions.
  assert.deepEqual(from(`${all} ${narrow} @media (max-width: 300px) { .hero { gap: 2px } }`, [plain, phone]), ['', '@include phone', '@include phone'])
  // CSS has several words for the same windows too, and the browser may say them in others.
  const [first, second] = ['@media not all and (min-width: 601px)', '@media not all and (max-width: 899px)'].map((at) => rule('.hero', { file: 'src/hero.css', at: [at] }))
  const two = `${all} ${narrow} @media (min-width: 900px) { .hero { gap: 50px } }`
  const parts = { 'src/main.scss': ['src/hero.css'] }
  assert.deepEqual(from(two, [{ ...plain, file: 'src/hero.css' }, first, second], { parts }), ['', ...[first, second].map(({ at }) => at.join())])
  assert.deepEqual(from(`${all} ${narrow}`, [{ ...plain, file: 'src/hero.css' }, first, second], { parts }), ['', null], 'nobody can tell which of them it is')
})

test('nothing new comes into a CSS module, where every name is another one on the page', () => {
  const label = dom('span.lib-label')
  const card = dom('div.card.box_x1y2z', [label])
  const page = { card, root: dom('body', [card]) }
  const [module, main] = ['src/card.module.css', 'src/main.css']
  const given = {
    reach: { file: 'src/Card.tsx' }, homes: [main], held: { [module]: ['src/Card.tsx'], [main]: [''] }, rules: [[main, '.card'], [module, '.box :global(.lib-label)', { says: [['margin', '0']] }]],
    sheets: { ...LIBRARY, [`/app/${main}`]: '.card { display: grid }', [`/app/${module}`]: '.box_x1y2z .lib-label { margin: 0 }' },
  }
  const isOwn = (name) => name === 'card'
  assert.deepEqual(placeOf(page, label, given, isOwn), { to: 'new', selector: '.card .lib-label', after: '.card', file: main })
  assert.deepEqual(placeOf(page, label, given, () => false), { to: 'rule', file: module, selector: '.box :global(.lib-label)', at: [], nth: 0, isCommon: true })
  // The page may not tell what is from where, as with Next.js.
  const nameless = { ...LIBRARY, '/_next/static/chunks/a.css': Object.values(given.sheets).slice(1).join(' ') }
  assert.deepEqual(placeOf(page, label, { ...given, sheets: nameless, rules: given.rules.slice(1) }, () => false), { to: 'new', selector: '.card .lib-label', file: main, isCommon: true })
  // What it says already is changed there.
  assert.deepEqual(placeOf(page, label, { ...given, name: 'margin-top' }, isOwn), { to: 'rule', file: module, selector: '.box :global(.lib-label)', at: [], nth: 0, isCommon: true })
})

test('what a person has done with a field is no name for it', () => {
  const field = dom('input.lib-input.ng-untouched.ng-invalid')
  const root = dom('body', [field])
  const sheets = { 'http://localhost/styles.css': `.ng-invalid.ng-touched { color: red } ${sign('src/styles.css')}`, '': '.lib-input { border-radius: 1px }' }
  const given = { sheets, rules: [['src/styles.css', '.ng-invalid.ng-touched']], homes: ['src/styles.css'], isSigned: true }
  assert.equal(placeOf({ root, card: field }, field, given, () => false).selector, '.lib-input.lib-input')
})

test('a new rule wins also over one that only sends on to the element around', () => {
  const page = inside('')
  const sheets = { '/app/src/main.css': 'body { margin: 0 }', '/node_modules/lib/lib.css': '.lib-button { font-size: 14px } .lib-label { font: inherit }' }
  const given = { sheets, rules: [['src/main.css', 'body']], homes: ['src/main.css'], name: 'font-size' }
  assert.equal(placeOf(page, page.label, given, () => false).selector, '.lib-button .lib-label')
})

test('a rule that others go by too stays the place of what it says, and all else is only about what is open', () => {
  const row = dom('div.lib-label')
  const late = dom('div.late', [row])
  const page = { ...inside(''), card: dom('div.card.lib-table', [late]) }
  page.root = dom('body', [page.card])
  const isOwn = (name) => name === 'card'
  const given = { rules: [['src/main.css', '.late > .lib-label'], ['src/main.css', '.card']], homes: ['src/main.css'], sheets: { ...LIBRARY, '/app/src/main.css': '.late > .lib-label { border-radius: 9px } .card { display: grid }' } }
  assert.deepEqual(placeOf(page, row, given, isOwn), { to: 'rule', file: 'src/main.css', selector: '.late > .lib-label', at: [], nth: 0, isCommon: true })
  assert.deepEqual(placeOf(page, row, { ...given, name: 'margin-top' }, isOwn), { to: 'new', selector: '.card .lib-label', after: '.card', file: 'src/main.css' })
  assert.deepEqual(placeOf(page, row, { ...given, name: 'margin-top' }, () => false), { to: 'rule', file: 'src/main.css', selector: '.late > .lib-label', at: [], nth: 0, isCommon: true })
  // A rule that is there already is better than a new one.
  const own = { ...given, rules: [['src/main.css', '.lib-table'], ['src/main.css', '.card']], sheets: { ...LIBRARY, '/app/src/main.css': '.lib-table { border-radius: 9px } .card { display: grid }' } }
  assert.deepEqual(placeOf(page, page.card, own, isOwn), { to: 'rule', file: 'src/main.css', selector: '.lib-table', at: [], nth: 0, isCommon: true })
  assert.deepEqual(placeOf(page, page.card, { ...own, name: 'margin-top' }, isOwn), { to: 'rule', file: 'src/main.css', selector: '.card', at: [], nth: 0 })
  // The library alone has dressed it until now. The class of the project is the one to go by, and not the one that all of the kind have.
  const [ours, theirs] = [['/app/src/main.css', '@media (min-width: 1px) { .card { display: grid } }'], ['/node_modules/antd/reset.css', '.ant-table { border-radius: 4px }']]
  const table = dom('div.ant-table.card')
  const site = { root: dom('body', [table]), card: table }
  const dressed = (...sheets) => placeOf(site, table, { rules: [['src/main.css', '.card', { at: ['@media (min-width: 1px)'] }]], homes: ['src/main.css'], sheets: Object.fromEntries(sheets) }, isOwn).selector
  assert.deepEqual([dressed(theirs, ours), dressed(ours, theirs)], ['.card', '.ant-table.card'])
  // One that names others as well is no rule for this one alone.
  const both = { ...given, name: 'margin-top', rules: [['src/main.css', '.card .lib-label, .page .lib-label']], sheets: { ...LIBRARY, '/app/src/main.css': '.card .lib-label, .page .lib-label { border-radius: 9px }' } }
  assert.deepEqual(placeOf(page, row, both, isOwn), { to: 'new', selector: '.card .lib-label', after: '.card .lib-label, .page .lib-label', file: 'src/main.css' })
})

test('no rule is written that would change nothing', () => {
  const page = inside('')
  const sheets = { '/node_modules/lib/lib.css': '.lib-button { border-radius: 4px !important }', '/app/src/main.css': '.card { display: grid }' }
  assert.equal(placeOf(page, page.save, { sheets, rules: [['src/main.css', '.card']], homes: ['src/main.css'] }), undefined)
  // What stands in a layer gives way to everything that does not.
  const layered = { '/app/src/main.css': '.card { display: grid }', '/node_modules/lib/lib.css': '@layer lib { .lib-button.lib-button.lib-button.lib-button { border-radius: 4px } }' }
  assert.deepEqual(placeOf(page, page.save, { sheets: layered, rules: [['src/main.css', '.card']], homes: ['src/main.css'] }), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/main.css' })
})

test('a copy of a component for one place is changed by the class that only it has', () => {
  const { on, off, list, root } = tabs('div.tabs.page-tabs')
  const css = '.tabs { color: gray } .tabs .tab { color: gray } .tabs .on { color: black }'
  const read = (more = '', said = []) => writtenOn(pageOf(root, { '/node_modules/kit/kit.css': '.tab { padding-left: 8px }', '/app/src/tabs.css': css + more }), { rules: [rule('.tabs'), rule('.tabs .tab'), rule('.tabs .on'), ...said.map((one) => rule(one))], library: null, homes: ['src/tabs.css'] })
  const ways = (one, names, written = read(), mark = 'page-tabs') => written.waysTo({ dom: one, names, state: '', want: null, tops: [list], isOwn: (name) => name === mark, only: mark }).map((way) => `${way.to} ${way.selector}`)
  // The rules that there are go for the others as well, and a selected tab keeps what is only its own.
  assert.deepEqual([ways(off, ['color']), ways(on, ['color']), ways(off, ['padding-left'])], [['new .page-tabs .tab:not(.on)'], ['new .page-tabs .tab.on'], ['new .page-tabs .tab']])
  assert.deepEqual(ways(list, ['color']), ['new .page-tabs'])
  // The class may be on two of its elements, and only one of them is meant.
  const inner = dom('button.tab.page-tabs')
  const outer = dom('div.tabs.page-tabs', [inner])
  const both = writtenOn(pageOf(dom('body', [outer]), { '/app/src/tabs.css': css }), { rules: [rule('.tabs'), rule('.tabs .tab'), rule('.tabs .on')], library: null })
  const [way] = both.waysTo({ dom: outer, names: ['color'], state: '', want: null, tops: [outer], isOwn: () => false, only: 'page-tabs' })
  assert.equal(way.selector, '.tabs.page-tabs')
  // What has no name is known by where it stands, and only those that are made alike are meant with it.
  const [words, line, other] = [dom('p'), dom('div.mt-1'), dom('div.mt-1')]
  const rest = dom('div.ml-2', [dom('p.small'), dom('div.mt-2', [words, dom('p.small')])])
  const plain = dom('div.mb-3.page-head', [dom('div.flex', [line, other]), rest])
  const bare = writtenOn(pageOf(dom('body', [plain]), { '/app/src/tabs.css': css }), { rules: [], library: null })
  const only = (one) => ways(one, ['color'], { waysTo: (goal) => bare.waysTo({ ...goal, tops: [plain] }) }, 'page-head')
  assert.deepEqual([plain, line, rest, words].map((one) => only(one)[0]), ['new .page-head', 'new .page-head > div:first-child > div', 'new .page-head > div:last-child', 'new .page-head > div:last-child > div > p:first-child'])
  // Once there are rules of its own they are gone on with.
  const more = '.page-tabs .tab:not(.on) { color: red }'
  const again = read(more, ['.page-tabs .tab:not(.on)'])
  assert.equal(ways(off, ['color'], again)[0], 'rule .page-tabs .tab:not(.on)')
  // All the tabs have the same room, so that is no place for it.
  assert.deepEqual(ways(off, ['padding-left'], again), ['new .page-tabs .tab'])
  // A library that has not put the class on the page leaves nothing to go by.
  assert.deepEqual(ways(off, ['color'], read(), 'other-tabs'), [])
})

test('a part is hidden by a line beside the ones there are, so that without it all is as it was', () => {
  const [arrow, icon] = [dom('span.kit-select-arrow'), dom('span.kit-date-icon')]
  const select = dom('div.kit-select', [arrow])
  const root = dom('body', [select, dom('div.kit-date', [icon])])
  const read = (css, selectors) => writtenOn(pageOf(root, { '/node_modules/kit/kit.css': '.kit-select-arrow { display: flex }', '/app/src/app.css': css }), { rules: selectors.map((one) => ({ ...rule(one), file: 'src/app.css' })), library: null, homes: ['src/app.css'] })
  const hide = (written, more) => written.waysTo({ dom: arrow, names: ['display'], state: '', want: { text: 'none' }, isBeside: true, tops: [select], isOwn: () => false, ...more }).map((way) => `${way.to} ${way.selector}`)
  // The rule that lays it out now stays as it is, and one that others go by too is no place for this.
  assert.deepEqual(hide(read('.kit-select-arrow { display: grid }', ['.kit-select-arrow'])), ['new .kit-select-arrow'])
  assert.equal(read('.kit-select-arrow { display: grid }', ['.kit-select-arrow']).waysTo({ dom: arrow, names: ['display'], state: '', want: { text: 'none' }, isBeside: true, tops: [select], isOwn: () => false })[0].isBeside, true, 'and the server is told so')
  assert.deepEqual(hide(read('.kit-select-arrow, .kit-date-icon { color: gray }', ['.kit-select-arrow, .kit-date-icon'])), ['new .kit-select-arrow'])
  assert.deepEqual(hide(read('.kit-select-arrow { color: gray }', ['.kit-select-arrow'])), ['rule .kit-select-arrow', 'new .kit-select-arrow'])

  const written = read('.kit-select-arrow { color: gray; display: none } .kit-date-icon { display: none } .kit-date .kit-date-icon { display: block } @media (min-width: 100px) { .kit-date { display: none } }', ['.kit-select-arrow', '.kit-date-icon', '.kit-date .kit-date-icon'])
  assert.ok(written.hidden().length === 2 && written.hidden()[0] === arrow && written.hidden()[1] === icon)
  assert.deepEqual([arrow, icon, select].map((one) => written.hiderOf(one)?.selector), ['.kit-select-arrow', undefined, undefined], 'a rule that loses hides nothing')
  assert.deepEqual(written.waysTo({ dom: arrow, names: ['display'], state: '', want: { gone: true }, tops: [select], isOwn: () => false }).map(({ to, selector }) => [to, selector]), [['rule', '.kit-select-arrow']])
  // Of two rules in the same words Tailwind makes one, and what hides the part is the second of them.
  const twice = writtenOn(pageOf(root, { '/app/src/app.css': '.kit-select-arrow { color: gray; display: none }' }), {
    rules: [[['color', 'gray'], ['display', 'grid']], [['display', 'none']]].map((says, nth) => ({ ...rule('.kit-select-arrow'), file: 'src/app.css', says, nth })), library: null, homes: ['src/app.css'],
  })
  const goesTo = (name) => twice.waysTo({ dom: arrow, names: [name], state: '', want: { gone: true }, tops: [select], isOwn: () => false }).map(({ nth }) => nth)
  assert.deepEqual(['display', 'color'].map(goesTo), [[1], [0]])
  // For a moment it is there as the library has it, and nobody sees that.
  assert.equal(written.asShown(arrow, () => arrow.style.getPropertyValue('display')), 'flex')
  assert.equal(arrow.style.getPropertyValue('display'), '')
  const bare = read('.kit-date { display: none }', ['.kit-date'])
  assert.equal(bare.asShown(root.children[1], () => root.children[1].style.getPropertyValue('display')), 'revert', 'nobody says how it was')
})

test('in one place a single thing is told from those that go by the same name', () => {
  const drawn = (name) => Object.assign(dom('svg.icon'), { textContent: '', innerHTML: name })
  const button = (icon) => Object.assign(dom('button', [icon]), { textContent: '' })
  const [plus, folder] = ['plus', 'folder'].map(drawn)
  const bar = dom('div.side', [plus, folder].map(button))
  const css = '.icon { width: 16px }'
  const written = writtenOn(pageOf(dom('body', [bar]), { '/app/src/app.css': css }), { rules: [{ ...rule('.icon'), file: 'src/app.css' }], library: null, homes: ['src/app.css'] })
  const hide = (isAlone) => written.waysTo({ dom: folder, names: ['display'], state: '', want: { text: 'none' }, isBeside: true, isAlone, tops: [bar], isOwn: (name) => name === 'side', only: 'side' })
  const [[wide], [narrow]] = [hide(false), hide(true)]
  assert.deepEqual([wide.selector, narrow.selector], ['.side .icon', '.side > button:last-child > svg'])
  assert.ok(written.meantBy(wide).length === 2 && written.meantBy(narrow).length === 1 && written.meantBy(narrow)[0] === folder)
})

test('a name of the theme is found also where the look goes over into another one slowly', () => {
  const words = dom('span')
  const tab = dom('div.ant-tabs-tab.ant-tabs-tab-active', [words], 'transition: color 1s')
  const tabs = dom('div.ant-tabs', [tab])
  const doc = pageOf(dom('body', [tabs]), { '/node_modules/antd/tabs.css': '.ant-tabs { --ant-color-primary: blue; --ant-tabs-item-selected-color: black } .ant-tabs-tab-active { color: var(--ant-tabs-item-selected-color) }' })
  // As in a browser: what is in a transition still has the look from before, and it goes over from the one that was asked about last.
  let last
  const isStill = () => [words, tab].every((one) => one.style.getPropertyValue('transition') === 'none')
  doc.defaultView.getComputedStyle = () => ({ getPropertyValue: () => ((last = (isStill() && tabs.style.getPropertyValue('--ant-tabs-item-selected-color')) || 'black'), last) })
  for (const one of [words, tab, tabs]) Object.defineProperty(one.style, 'transition', { get: () => one.style.getPropertyValue('transition') })
  const library = { name: 'antd', file: 'src/theme.ts', global: ['colorPrimary'], components: { Tabs: ['itemSelectedColor'] }, said: [] }
  const ways = writtenOn(doc, { rules: [], library }).waysTo({ dom: words, names: ['color'], state: '', want: { color: true }, tops: [tabs], isOwn: () => false })
  assert.deepEqual(ways[0], { to: 'library', component: 'Tabs', token: 'itemSelectedColor' })
  assert.deepEqual([[words, tab, tabs].map((one) => [...one.style]), last], [[[], ['transition'], []], 'black'], 'the page is left as it was')
  assert.equal(tab.style.transition, 'color 1s')
})

test('what a library calls a part is told from what a tool has made', () => {
  const part = dom('div.css-1x2y3z.p-4.MuiCard-root.shadow')
  const root = dom('body', [part])
  const written = writtenOn(pageOf(root, { '/app/src/app.css': '.page { color: red }' }), { rules: [rule('.page')], library: null })
  assert.deepEqual([written.nameOf(part), written.theirName(part), written.wordsFor(part)], ['MuiCard-root', 'MuiCard-root', '.MuiCard-root'])
  assert.deepEqual(['colorBgContainer', 'borderRadiusLG', 'controlHeightSM', 'fontSizeHeading1', 'paddingInlineXS'].map(variableOf), ['color-bg-container', 'border-radius-lg', 'control-height-sm', 'font-size-heading-1', 'padding-inline-xs'])
})
