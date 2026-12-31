import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { cascadeOn, nested, posed, split, variablesIn, weigh } = await import('../src/lib/cascade.ts')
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

const tabs = () => {
  const [on, off] = ['button.tab.on', 'button.tab'].map((what) => dom(what))
  const list = dom('div.tabs', [on, off])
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
  const words = dom('span')
  words.parentElement = off
  assert.deepEqual([said(words, 'color').dom === off, said(words, 'padding-left')], [true, null])
  assert.deepEqual([value(list, 'color'), said(off, '--gap').dom === list], ['gray', true])
  assert.deepEqual(trail({ dom: off, rule: null, by: { text: '', weight: 0 }, name: 'gap', value: 'var(--gap)', important: false }).map(({ name, said }) => [name, said.value]), [['--gap', '4px']])
})

const rule = (selector, more = {}) => ({ file: 'src/tabs.css', selector, at: [], nth: 0, ...more })

test('a new look goes where the old one is written, and otherwise into a rule for this part alone', () => {
  const { on, off, list, root } = tabs()
  const css = '.tabs .tab { color: gray } .tabs .on { color: black }'
  const written = writtenOn(pageOf(root, { '/node_modules/kit/kit.css': '.tab { color: blue; padding-left: 8px }', '/app/src/tabs.css': css }), { rules: [rule('.tabs .tab'), rule('.tabs .on')], library: null })
  const ways = (one, names, own = () => true, state = '') => written.waysTo({ dom: one, names, state, want: null, tops: [list], isOwn: own }).map((way) => (way.to === 'new' ? `new ${way.selector}` : way.selector))
  assert.equal(ways(off, ['color'])[0], '.tabs .tab')
  assert.equal(ways(on, ['color'])[0], '.tabs .on')
  // The library says it now: one of the project's own rules is as good a place, where it is stronger than that.
  assert.equal(ways(off, ['padding-left'])[0], '.tabs .tab')
  // Under the mouse nothing is said yet. A class that others have too needs one before it that is only of this component.
  assert.equal(ways(off, ['color'], undefined, 'hover')[0], 'new .tab:hover')
  assert.equal(ways(off, ['color'], (name) => name === 'tabs', 'hover')[0], 'new .tabs .tab:hover')
  assert.deepEqual([written.saidBy(off, 'color', [list]).line.value, written.saidBy(off, 'padding-left', [list])], ['gray', null])
  // A line in the element itself wins over every rule.
  assert.deepEqual(ways(Object.assign(dom('button.tab', [], 'color: red'), { parentElement: list }), ['color']), [])
})

test('one sheet of the page may hold several files, and each of them ends with a rule that says which one it was', () => {
  const words = dom('h1.title')
  const root = dom('body', [words])
  const doc = pageOf(root, { 'http://localhost/styles.css': '.title { color: gray } tasweer-sheet { --file: "src/a%20b.css"; } .title { color: black } tasweer-sheet[_ngcontent-ng-c1] { --file: "src/styles.css"; } .title { margin-top: 1px }' })
  const { rules, said } = cascadeOn(doc)
  assert.deepEqual(rules.map(({ file }) => file), ['src/a b.css', 'src/styles.css', 'http://localhost/styles.css'])
  assert.equal(said(words, 'color').rule.file, 'src/styles.css')
})

/** A button of a library in a component with styles of its own. The button is a tag of that component, and the words in it are not. */
const inside = (mark, button = `button.lib-button.save${mark}`) => {
  const label = dom('span.lib-label')
  const save = dom(button, [label])
  const card = dom(`div.card${mark}`, [save])
  return { label, save, card, root: dom('body[_nghost-ng-c1]', [card]) }
}
/** Where a new look of an element goes. The library is on the page before all of the project or, as with Angular, after its common sheet. */
const placeOf = ({ card, root }, one, { sheets, rules, homes = [], isSigned = false, name = 'border-top-left-radius', reach = {} }, isOwn = () => true) => {
  const written = writtenOn(pageOf(root, sheets), { rules: rules.map(([file, selector, more]) => ({ file, selector, at: [], nth: 0, ...more })), library: null, homes, isSigned })
  const [way] = written.waysTo({ dom: one, names: [name], state: '', want: null, tops: [card], isOwn, ...reach })
  return way && { ...way }
}
const LIBRARY = { '/node_modules/lib/lib.css': '.lib-button { border-radius: 4px } .lib-label { border-radius: 2px }' }

test('a rule in the styles of a component of Vue reaches what is not its own by a word for that', () => {
  const page = inside('[data-v-1]')
  const given = { sheets: { ...LIBRARY, '/app/src/Card.vue?vue&type=style&index=0&lang.css': '.card[data-v-1] { display: grid }' }, rules: [['src/Card.vue', '.card']] }
  const place = (one, more) => placeOf(page, one, { ...given, ...more })
  assert.deepEqual(place(page.save), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/Card.vue' })
  assert.deepEqual(place(page.label), { to: 'new', selector: '.card :deep(.lib-label)', after: '.card', file: 'src/Card.vue' })
  // The rule that says it by such a word is found, and changed.
  const deep = { sheets: { ...given.sheets, '/app/src/Card.vue?vue&type=style&index=1&lang.css': '.card[data-v-1] .lib-label { border-radius: 9px }' }, rules: [...given.rules, ['src/Card.vue', '.card :deep(.lib-label)', { sheet: 1 }]] }
  assert.deepEqual(place(page.label, deep), { to: 'rule', file: 'src/Card.vue', selector: '.card :deep(.lib-label)', at: [], nth: 0 })
  // Where no class is only of this component, the rule is one for all of the site.
  const [common, main] = [{ '/app/src/main.css': 'body { margin: 0 }' }, ['src/main.css', 'body']]
  assert.deepEqual(placeOf(page, page.save, { sheets: { ...given.sheets, ...common }, rules: [...given.rules, main], homes: ['src/main.css'] }, () => false), { to: 'new', selector: '.lib-button', file: 'src/main.css' })
  assert.deepEqual(placeOf(page, page.save, given, () => false), { to: 'new', selector: ':global(.lib-button)', after: '.card', file: 'src/Card.vue' })
})

test('Svelte names what is not its own in another way, and gives a tag of a library no mark at all', () => {
  const page = inside('.svelte-1x2', 'button.lib-button.save')
  const sheets = { ...LIBRARY, '/app/src/Card.svelte?svelte&type=style&lang.css': '.card.svelte-1x2 { display: grid }' }
  assert.deepEqual(placeOf(page, page.save, { sheets, rules: [['src/Card.svelte', '.card']] }), { to: 'new', selector: '.card :global(.lib-button)', after: '.card', file: 'src/Card.svelte' })
  // Nothing but its own rule tells what stands there without a mark.
  const own = { sheets: { ...LIBRARY, '/app/src/Card.svelte?svelte&type=style&lang.css': '.save { display: grid }' }, rules: [['src/Card.svelte', ':global(.save)']] }
  assert.deepEqual(placeOf(page, page.label, own), { to: 'new', selector: ':global(.save .lib-label)', after: ':global(.save)', file: 'src/Card.svelte' })
})

const sign = (file) => `tasweer-sheet { --file: "${file}"; }`

test('the styles of a component of Angular reach only its own tags, and all else goes to a sheet for all of the site', () => {
  const page = inside('[_ngcontent-ng-c1]')
  const given = {
    isSigned: true,
    sheets: { 'http://localhost/styles.css': `body { margin: 0 } ${sign('src/styles.css')}`, '': `.card[_ngcontent-ng-c1] { display: grid } ${sign('src/card.css')}`, ...LIBRARY },
    rules: [['src/styles.css', 'body'], ['src/theme.css', '.lib-tab'], ['src/card.css', '.card']],
    homes: ['src/styles.css', 'src/theme.css'],
  }
  assert.deepEqual(placeOf(page, page.save, given), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/card.css' })
  assert.deepEqual(placeOf(page, page.label, given), { to: 'new', selector: '.card .lib-label', file: 'src/styles.css' })
  // The library comes after it, so a rule as heavy as its own would do nothing. And a sheet that this page does not have would not help, whatever it is about.
  assert.deepEqual(placeOf({ ...page, card: page.label }, page.label, given, () => false), { to: 'new', selector: '.lib-label.lib-label', file: 'src/styles.css' })
  const host = { ...given, sheets: { ...given.sheets, '': `[_nghost-ng-c1] .lib-label { border-radius: 9px } ${sign('src/card.css')}` }, rules: [...given.rules, ['src/card.css', ':host ::ng-deep .lib-label']] }
  assert.deepEqual(placeOf(page, page.label, host), { to: 'rule', file: 'src/card.css', selector: ':host ::ng-deep .lib-label', at: [], nth: 0 })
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

test('a rule that others go by too waits for one that is only about what is open', () => {
  const row = dom('div.lib-label')
  const late = dom('div.late', [row])
  const page = { ...inside(''), card: dom('div.card.lib-table', [late]) }
  page.root = dom('body', [page.card])
  const isOwn = (name) => name === 'card'
  const given = { rules: [['src/main.css', '.late > .lib-label'], ['src/main.css', '.card']], homes: ['src/main.css'], sheets: { ...LIBRARY, '/app/src/main.css': '.late > .lib-label { border-radius: 9px } .card { display: grid }' } }
  // The same parts, and not all that the library calls so.
  assert.deepEqual(placeOf(page, row, given, isOwn), { to: 'new', selector: '.card .late > .lib-label', after: '.card', file: 'src/main.css' })
  assert.deepEqual(placeOf(page, row, given, () => false), { to: 'rule', file: 'src/main.css', selector: '.late > .lib-label', at: [], nth: 0 })
  // The class may stand on the part itself, and a rule that is there already is better than a new one.
  const own = (main) => ({ ...given, rules: [['src/main.css', '.lib-table'], ['src/main.css', '.card']], sheets: { ...LIBRARY, '/app/src/main.css': main } })
  assert.deepEqual(placeOf(page, page.card, own('.card { display: grid } .lib-table { border-radius: 9px }'), isOwn), { to: 'new', selector: '.lib-table.card', after: '.card', file: 'src/main.css' })
  assert.deepEqual(placeOf(page, page.card, own('.lib-table { border-radius: 9px } .card { display: grid }'), isOwn), { to: 'rule', file: 'src/main.css', selector: '.card', at: [], nth: 0 })
  // The library alone has dressed it until now. The class of the project is the one to go by, and not the one that all of the kind have.
  const [ours, theirs] = [['/app/src/main.css', '@media (min-width: 1px) { .card { display: grid } }'], ['/node_modules/antd/reset.css', '.ant-table { border-radius: 4px }']]
  const table = dom('div.ant-table.card')
  const site = { root: dom('body', [table]), card: table }
  const dressed = (...sheets) => placeOf(site, table, { rules: [['src/main.css', '.card', { at: ['@media (min-width: 1px)'] }]], homes: ['src/main.css'], sheets: Object.fromEntries(sheets) }, isOwn).selector
  assert.deepEqual([dressed(theirs, ours), dressed(ours, theirs)], ['.card', '.ant-table.card'])
  // One that names others as well is no rule for this one alone.
  const both = { ...given, rules: [['src/main.css', '.card .lib-label, .page .lib-label']], sheets: { ...LIBRARY, '/app/src/main.css': '.card .lib-label, .page .lib-label { border-radius: 9px }' } }
  assert.equal(placeOf(page, row, both, isOwn).selector, '.card.card .lib-label')
})

test('no rule is written that would change nothing', () => {
  const page = inside('')
  const sheets = { '/node_modules/lib/lib.css': '.lib-button { border-radius: 4px !important }', '/app/src/main.css': '.card { display: grid }' }
  assert.equal(placeOf(page, page.save, { sheets, rules: [['src/main.css', '.card']], homes: ['src/main.css'] }), undefined)
  // What stands in a layer gives way to everything that does not.
  const layered = { '/app/src/main.css': '.card { display: grid }', '/node_modules/lib/lib.css': '@layer lib { .lib-button.lib-button.lib-button.lib-button { border-radius: 4px } }' }
  assert.deepEqual(placeOf(page, page.save, { sheets: layered, rules: [['src/main.css', '.card']], homes: ['src/main.css'] }), { to: 'new', selector: '.card .lib-button', after: '.card', file: 'src/main.css' })
})

test('a name of the theme is found also where the look goes over into another one slowly', () => {
  const words = dom('span')
  const tab = dom('div.ant-tabs-tab.ant-tabs-tab-active', [words], 'transition: color 1s')
  const tabs = dom('div.ant-tabs', [tab])
  const doc = pageOf(dom('body', [tabs]), { '/node_modules/antd/tabs.css': '.ant-tabs { --ant-color-primary: blue; --ant-tabs-item-selected-color: black } .ant-tabs-tab-active { color: var(--ant-tabs-item-selected-color) }' })
  // As in a browser: what is in a transition still has the look from before.
  doc.defaultView.getComputedStyle = () => ({ getPropertyValue: () => ([words, tab].every((one) => one.style.getPropertyValue('transition') === 'none') && tabs.style.getPropertyValue('--ant-tabs-item-selected-color')) || 'black' })
  for (const one of [words, tab, tabs]) Object.defineProperty(one.style, 'transition', { get: () => one.style.getPropertyValue('transition') })
  const library = { name: 'antd', file: 'src/theme.ts', global: ['colorPrimary'], components: { Tabs: ['itemSelectedColor'] }, said: [] }
  const ways = writtenOn(doc, { rules: [], library }).waysTo({ dom: words, names: ['color'], state: '', want: { color: true }, tops: [tabs], isOwn: () => false })
  assert.deepEqual(ways[0], { to: 'library', component: 'Tabs', token: 'itemSelectedColor' })
  assert.deepEqual([words, tab, tabs].map((one) => [...one.style]), [[], ['transition'], []], 'the page is left as it was')
  assert.equal(tab.style.transition, 'color 1s')
})

test('what a library calls a part is told from what a tool has made', () => {
  const part = dom('div.css-1x2y3z.p-4.MuiCard-root.shadow')
  const root = dom('body', [part])
  const written = writtenOn(pageOf(root, { '/app/src/app.css': '.page { color: red }' }), { rules: [rule('.page')], library: null })
  assert.deepEqual([written.nameOf(part), written.theirName(part), written.wordsFor(part)], ['MuiCard-root', 'MuiCard-root', '.MuiCard-root'])
  assert.deepEqual(['colorBgContainer', 'borderRadiusLG', 'controlHeightSM', 'fontSizeHeading1', 'paddingInlineXS'].map(variableOf), ['color-bg-container', 'border-radius-lg', 'control-height-sm', 'font-size-heading-1', 'padding-inline-xs'])
})
