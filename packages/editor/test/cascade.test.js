import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { cascadeOn, hasRules, nested, posed, split, variablesIn, weigh } = await import('../src/lib/cascade.ts')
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
  // Under the mouse nothing is said yet. A class that others have too needs one before it that is only of this component.
  assert.equal(ways(off, ['color'], undefined, 'hover')[0], 'new .tab:hover')
  assert.equal(ways(off, ['color'], (name) => name === 'tabs', 'hover')[0], 'new .tabs .tab:hover')
  assert.deepEqual([written.saidBy(off, 'color', [list]).line.value, written.saidBy(off, 'padding-left', [list])], ['gray', null])
  // A line in the element itself wins over every rule.
  assert.deepEqual(ways(Object.assign(dom('button.tab', [], 'color: red'), { parentElement: list }), ['color']), [])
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
