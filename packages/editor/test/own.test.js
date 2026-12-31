import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rulesIn, selectorOf } from '../../tasweer/src/sheets.js'
import { themeOf, withUsual } from '../../tasweer/src/theme.js'
import './alias.js'
import { dom, pageOf } from './page.js'

const { cascadeOn } = await import('../src/lib/cascade.ts')
const { ownOn } = await import('../src/lib/own.ts')
const { writtenOn } = await import('../src/lib/written.ts')

const APP = 'src/App.jsx'
const theme = { ...withUsual(themeOf('/nowhere', '')), on: false, mute: true }
const SIDES = ['top', 'right', 'bottom', 'left']
/** What the browser has for lines that nobody says. */
const USUAL = {
  display: 'block', 'font-size': '16px', 'font-weight': '400', 'line-height': 'normal', 'letter-spacing': 'normal', color: 'rgb(0, 0, 0)', opacity: '1', width: 'auto', height: 'auto',
  'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'text-decoration-line': 'none', 'font-style': 'normal', 'text-align': 'start', 'text-transform': 'none', 'box-shadow': 'none',
  ...Object.fromEntries(SIDES.flatMap((side) => [[`padding-${side}`, '0px'], [`margin-${side}`, '0px'], [`border-${side}-width`, '0px'], [`border-${side}-style`, 'none'], [`border-${side}-color`, 'rgb(0, 0, 0)']])),
  ...Object.fromEntries(['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => [`border-${corner}-radius`, '0px'])),
}
/** And for some tags it has more of them. */
const TAGS = { button: { ...Object.fromEntries(SIDES.flatMap((side) => [[`border-${side}-width`, '2px'], [`border-${side}-style`, 'outset'], [`padding-${side}`, '6px']])), 'background-color': 'rgb(239, 239, 239)' } }
/** A block of the code. `cls` are the classes in its tag, and the rest is as the server tells it. */
const block = (id, tag, { cls = '', ...more } = {}) => ({
  id, tag, file: APP, owner: `${APP}#App`, parent: null, component: null, props: {}, dynamic: [], className: { target: id, classes: cls }, hasClassName: Boolean(cls), ...more,
})
/** A site without Tailwind: what stands on its page, what its code has for that, and its stylesheets. All that they say is what the browser shows. */
function siteOf(root, sheets, blocks, { onPage = sheets, ...more } = {}) {
  const page = pageOf(root, Object.fromEntries(Object.entries(onPage).map(([file, css]) => [`/app/${file}`, css])))
  const cascade = cascadeOn(page)
  page.defaultView.getComputedStyle = (one) => {
    const get = (name) => {
      const value = cascade.said(one, name)?.value ?? 'revert'
      return value === 'revert' ? (TAGS[one.localName]?.[name] ?? USUAL[name] ?? '') : value
    }
    return new Proxy({ getPropertyValue: get }, { get: (its, key) => its[key] ?? get(String(key).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)) })
  }
  const met = new Map()
  const rules = Object.entries(sheets).flatMap(([file, css]) => rulesIn(file, css).map((rule) => {
    const key = [file, selectorOf(rule), rule.at].join()
    met.set(key, (met.get(key) ?? -1) + 1)
    return { file, line: rule.line, selector: selectorOf(rule), at: rule.at, nth: met.get(key), says: rule.says.map(({ name, value }) => [name, value]), applies: '' }
  }))
  const written = writtenOn(page, { rules, library: null, homes: Object.keys(sheets).filter((file) => !file.includes('.module.')), ...more })
  const model = { elements: Object.fromEntries(blocks.map((one) => [one.id, one])), components: { [`${APP}#App`]: { key: `${APP}#App`, name: 'App', kind: 'page', usages: [], cva: null } }, theme, colorValues: {} }
  /** The look of these blocks as one, each given with what stands for it on the page. */
  return (...some) => {
    const all = some.map(([id, ...doms]) => ({ el: model.elements[id], dom: doms[0], doms }))
    return ownOn(written, model, all[0], all)
  }
}
const about = { name: 'Блок', piece: '', id: 'one' }
/** The places for a change, in short, the best one first. */
const inShort = (ways) => ways.map(({ to, selector, file, after }) => [to, selector, file && file !== 'src/app.css' && `in ${file}`, after && `after ${after}`].filter(Boolean).join(' '))
/** The same for one class that a block is to have, or for one that is taken off: `-bg`. Null where there is no place for it. */
const placesOf = (look, said) => {
  const [, state, util] = said.match(/^(?:(hover|active):)?(.*)$/)
  const [property, given] = util.startsWith('-') ? [util.slice(1), null] : [{ rounded: 'radius', text: 'color', bg: 'bg', p: 'p' }[util.match(/^[a-z]+/)[0]], said]
  const edit = look.editOf({ [`${state ?? ''}/${property}`]: given }, about)
  return edit && inShort(Object.values(edit.changes)[0].ways)
}

const CSS_OF_ALL = `
h1 { font-size: 32px }
p { color: rgb(9, 9, 9) }
.btn { padding-top: 8px; padding-right: 8px; padding-bottom: 8px; padding-left: 8px; color: rgb(255, 255, 255); background-color: rgb(51, 102, 255) }
.btn:hover { background-color: rgb(20, 40, 120) }
.hero .title { color: rgb(1, 1, 1) }
.lonely { margin-top: 4px }
`
/** A page with two buttons that look the same, a title, some words and a box. */
const hero = (more) => {
  const doms = { one: dom('a.btn'), two: dom('a.btn'), title: dom('h1.title'), plain: dom('p'), lonely: dom('div.lonely') }
  const cls = { one: 'btn', two: 'btn', title: 'title', lonely: 'lonely' }
  const root = dom('body', [dom('section.hero', Object.values(doms))])
  const own = siteOf(root, { 'src/app.css': CSS_OF_ALL }, [
    block('hero', 'section', { cls: 'hero' }), ...Object.entries(doms).map(([id, { localName }]) => block(id, localName, { cls: cls[id], parent: 'hero', ...more?.[id] })),
  ])
  return (...ids) => own(...ids.map((id) => [id, doms[id]]))
}

test('a block that looks like others is changed with all of them, or alone', () => {
  const button = hero()('one')
  assert.deepEqual([button.places, button.hasOwn, button.alike().length], [2, false, 1])
  const [all, here] = [button.read(true), button.read(false)]
  assert.deepEqual([all.slot.classes, here.slot.classes], ['text-[#ffffff] bg-[#3366ff] p-2 hover:bg-[#142878]', ''])
  assert.deepEqual(placesOf(all, 'rounded-lg'), ['rule .btn', 'new .btn after .btn'])
  assert.deepEqual(placesOf(all, 'text-[#ff0000]'), ['rule .btn', 'new .btn after .btn'])
  // The one for the state stands behind it, and a new rule has to win over that.
  assert.deepEqual(placesOf(all, 'hover:bg-[#ff0000]'), ['rule .btn:hover', 'new a.btn:hover after .btn'])
  assert.deepEqual(placesOf(all, '-bg'), ['rule .btn'])

  assert.deepEqual([placesOf(here, 'rounded-lg'), placesOf(here, 'hover:bg-[#ff0000]')], [['own &'], ['own &:hover']])
  assert.equal(placesOf(here, '-bg'), null, 'what the others have is not taken from this one alone')
})

test('a rule that is about one block alone is the place for its look, and one without any gets a class', () => {
  const own = hero()
  const [title, plain, lonely] = ['title', 'plain', 'lonely'].map((id) => own(id))
  assert.deepEqual([title, plain, lonely].map(({ places, hasOwn }) => [places, hasOwn]), [[0, true], [0, false], [0, true]])
  // What the site says of all its headings and words is no look of this one.
  assert.deepEqual([title, plain, lonely].map((its) => its.read(false).slot.classes), ['text-[#010101]', '', 'mt-1'])
  assert.deepEqual(placesOf(title.read(false), 'rounded-lg'), ['rule .hero .title', 'new .title after .hero .title', 'own &'])
  // A new rule has to weigh as much as the one that it is to win over.
  assert.deepEqual(placesOf(title.read(false), 'text-[#ff0000]'), ['rule .hero .title', 'new .title.title after .hero .title', 'own &&'])
  assert.deepEqual(placesOf(title.read(false), 'hover:bg-[#ff0000]'), ['new .title:hover after .hero .title', 'own &:hover'])
  assert.deepEqual(placesOf(plain.read(false), 'text-[#ff0000]'), ['own &'])
  assert.deepEqual(placesOf(lonely.read(false), 'p-4'), ['rule .lonely', 'new .lonely after .lonely', 'own &'])
})

test('those that are changed together are as one, and what is only about them is their own', () => {
  const own = hero()
  const both = own('one', 'two')
  assert.deepEqual([both.places, both.hasOwn, both.read(false).slot.classes], [0, true, 'text-[#ffffff] bg-[#3366ff] p-2 hover:bg-[#142878]'])
  assert.deepEqual(placesOf(both.read(false), 'text-[#ff0000]'), ['rule .btn', 'new .btn after .btn:hover', 'own &'])
  assert.deepEqual(placesOf(both.read(false), '-bg'), ['rule .btn'])
  // With another one among them the button that is left out would change as well.
  assert.deepEqual(placesOf(own('one', 'title').read(false), 'rounded-lg'), ['own &'])
})

test('what a tag says itself is changed there, and says nothing of states', () => {
  const styled = (says, more) => {
    const one = dom('div', [], Object.entries(says).map(([name, value]) => `${name}: ${value}`).join('; '))
    // A browser tells the kind of a value by itself.
    one.ownerDocument = null
    const own = siteOf(dom('body', [one]), { 'src/app.css': CSS_OF_ALL }, [block('one', 'div', { inline: says, ...more })])
    one.ownerDocument.createElement = () => dom('div')
    return own(['one', one])
  }
  const box = styled({ color: 'rgb(255, 0, 0)' })
  assert.deepEqual([box.hasOwn, box.read(false).slot.classes], [true, 'text-[#ff0000]'])
  assert.deepEqual(['text-[#00ff00]', 'rounded-lg', '-color'].map((said) => placesOf(box.read(false), said)), [['style'], ['style', 'own &'], ['style']])
  assert.deepEqual(placesOf(box.read(false), 'hover:bg-[#ff0000]'), ['own &:hover'])
  // A rule would not win over the tag.
  assert.equal(placesOf(box.read(false), 'hover:text-[#00ff00]'), null)
  // The code knows only that something is said there, and not what.
  assert.equal(placesOf(styled({ color: 'rgb(255, 0, 0)' }, { inline: { color: null } }).read(false), 'text-[#00ff00]'), null)
})

test('there may be more on the page than what the code has a block for', () => {
  const [one, written] = [dom('a.btn'), dom('a.btn')]
  const own = siteOf(dom('body', [one, dom('article', [written])]), { 'src/app.css': CSS_OF_ALL }, [block('one', 'a', { cls: 'btn' })])
  assert.deepEqual([own(['one', one]).hasOwn, own(['one', one]).alike().length], [false, 1])
  assert.deepEqual(placesOf(own(['one', one]).read(false), 'rounded-lg'), ['own &'])
  // Its class may come to another block where the code decides about that.
  const loose = siteOf(dom('body', [one]), { 'src/app.css': CSS_OF_ALL }, [block('one', 'a', { cls: 'btn' }), block('else', 'a', { byName: ['btn?'], hasClassName: true })])
  assert.deepEqual(placesOf(loose(['one', one]).read(false), 'rounded-lg'), ['own &'])
})

test('a class of a CSS module is another one in each of them', () => {
  const [card, other] = [dom('div._card_1a2b3_1'), dom('div._card_9z8y7_1')]
  const sheets = { 'src/a.module.css': '.card { opacity: 0.5 }', 'src/b.module.css': '.card { opacity: 0.9 }', 'src/app.css': 'body { margin-top: 0px }' }
  const root = dom('body', [card, other])
  // The page has other names for them.
  const onPage = { 'src/a.module.css': '._card_1a2b3_1 { opacity: 0.5 }', 'src/b.module.css': '._card_9z8y7_1 { opacity: 0.9 }', 'src/app.css': 'body { margin-top: 0px }' }
  const own = siteOf(root, sheets, [block('one', 'div', { className: null, byName: ['src/a.module.css#card'], hasClassName: true }), block('other', 'div', { className: null, byName: ['src/b.module.css#card'], hasClassName: true })], { onPage, takes: { [APP]: ['src/a.module.css'] } })
  const its = own(['one', card])
  assert.deepEqual([its.hasOwn, its.places, its.read(false).slot.classes], [true, 0, 'opacity-50'])
  assert.deepEqual(placesOf(its.read(false), 'rounded-lg'), ['rule .card in src/a.module.css', 'new .card in src/a.module.css after .card', 'own & in src/a.module.css', 'own &'])
})

test('a look comes to another block line by line, and what has no place is told', () => {
  const own = hero()
  const taken = (from, ...to) => {
    const source = own(from)
    const { changes, missed } = own(...to).takeOn(source.lines(), source.words())
    return [Object.fromEntries(Object.entries(changes).map(([key, { css, util, ways }]) => [key, [Object.entries(css).map((line) => line.join(': ')).join('; '), util ?? null, inShort(ways)[0]]])), missed]
  }
  const [button, none] = taken('one', 'title')
  assert.deepEqual(none, [])
  assert.deepEqual(button, {
    '/fontSize': ['font-size: 16px', 'text-base', 'rule .hero .title'],
    '/color': ['color: #ffffff', 'text-[#ffffff]', 'rule .hero .title'],
    '/bg': ['background-color: #3366ff', 'bg-[#3366ff]', 'rule .hero .title'],
    '/p': [SIDES.map((side) => `padding-${side}: 8px`).join('; '), 'p-2', 'rule .hero .title'],
    'hover/bg': ['background-color: #142878', 'hover:bg-[#142878]', 'new .title:hover after .hero .title'],
  })
  assert.deepEqual(taken('two', 'one'), [{}, []], 'two that look the same have nothing to give')
  // The other way round the title has none of it, and the two buttons lose all of theirs at once.
  assert.deepEqual(taken('title', 'one', 'two'), [{
    '/fontSize': ['font-size: 32px', 'text-[32px]', 'rule .btn'],
    '/color': ['color: #010101', 'text-[#010101]', 'rule .btn'],
    '/bg': ['background-color: ', null, 'rule .btn'],
    '/p': [SIDES.map((side) => `padding-${side}: `).join('; '), null, 'rule .btn'],
    'hover/bg': ['background-color: ', null, 'rule .btn:hover'],
  }, []])
  // One button alone cannot go without what the rule says of both, so the opposite is said of it.
  const [alone] = taken('title', 'one')
  assert.deepEqual(alone['/bg'], ['background-color: transparent', 'bg-transparent', 'own &'])
  assert.deepEqual(alone['hover/bg'], ['background-color: transparent', null, 'own &:hover'])
})

test('what comes for a state wins over what comes with it for the rest of the time', () => {
  const [button, title] = [dom('a.go'), dom('h1.title')]
  const own = siteOf(dom('body', [button, dom('div.wide', [dom('div.box', [title])])]), {
    'src/app.css': '.go { color: rgb(1, 1, 1); opacity: 0.5 } .go:hover { color: rgb(2, 2, 2); opacity: 0.7 } .title:hover { opacity: 0.9 } .wide .box .title { margin-top: 0px }',
  }, [block('go', 'a', { cls: 'go' }), block('wide', 'div', { cls: 'wide' }), block('box', 'div', { cls: 'box', parent: 'wide' }), block('one', 'h1', { cls: 'title', parent: 'box' })])
  const [from, to] = [own(['go', button]), own(['one', title])]
  const { changes } = to.takeOn(from.lines(), from.words())
  const first = Object.fromEntries(Object.entries(changes).map(([key, { ways }]) => [key, inShort(ways)[0]]))
  assert.deepEqual([first['/color'], first['/opacity']], ['rule .wide .box .title', 'rule .wide .box .title'])
  assert.equal(first['hover/color'], 'new .title.title:hover after .wide .box .title', 'alone it would be `.title:hover`, and that loses')
  assert.equal(first['hover/opacity'], 'new .title.title:hover after .wide .box .title', 'the rule that says it already is too weak for this as well')
})

test('a button that is to have no frame is told so, because the browser has one for it', () => {
  const [button, quote] = [dom('button.go'), dom('blockquote.quote')]
  const edges = SIDES.map((side) => `border-${side}-width: 1px; border-${side}-style: solid; padding-${side}: 8px`).join('; ')
  const own = siteOf(dom('body', [button, quote]), { 'src/app.css': `.go { ${edges}; background-color: rgb(1, 2, 3); opacity: 0.5 } .quote { padding-top: 4px }` }, [block('one', 'button', { cls: 'go' }), block('quote', 'blockquote', { cls: 'quote' })])
  const [from, to] = [own(['quote', quote]), own(['one', button])]
  const { changes } = to.takeOn(from.lines(), from.words())
  assert.deepEqual(Object.fromEntries(Object.entries(changes).map(([key, { css }]) => [key, css])), {
    '/borderWidth': Object.fromEntries(SIDES.map((side) => [`border-${side}-width`, '0px'])), '/px': { 'padding-right': '0px', 'padding-left': '0px' }, '/pt': { 'padding-top': '4px' }, '/pb': { 'padding-bottom': '0px' },
    '/bg': { 'background-color': 'transparent' }, '/opacity': { opacity: null },
  })
  // Whatever was tried on the page for this is gone again.
  assert.equal(button.style.cssText, '')
})

test('a value that no step has is shown as well, and one that has is found in whatever words it is said', () => {
  const shown = (says) => {
    const one = dom('div.box')
    const own = siteOf(dom('body', [one]), { 'src/app.css': `.box { ${says} }` }, [block('one', 'div', { cls: 'box' })])
    return own(['one', one]).read(false).slot.classes
  }
  const all = {
    'opacity: 0.5': 'opacity-50', 'opacity: 0.55': 'opacity-[0.55]', 'z-index: 1000': 'z-[1000]', 'font-weight: 700': 'font-bold', 'font-weight: 550': 'font-[550]', 'aspect-ratio: 1 / 1': 'aspect-square', 'aspect-ratio: 4 / 3': 'aspect-[4/3]',
    'flex: 1 1 0px': 'flex-1', 'flex: 1 1 0%': 'flex-1', 'flex: 0 0 auto': 'flex-none', 'flex: 2 1 0%': 'flex-[2]', 'flex: 0 1 200px': 'flex-[0_1_200px]', 'width: 42%': 'w-[42%]', 'min-height: 100vh': 'min-h-screen', 'align-self: end': 'self-end', 'align-self: flow-start': 'self-start',
    'box-shadow: rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px': 'shadow-md', 'box-shadow: rgba(0, 0, 0, 0.1) 0px 1px 2px 0px': 'shadow-[0px_1px_2px_0px_rgba(0,0,0,0.1)]', 'box-shadow: none': 'shadow-none',
    'grid-template-columns: 1fr 1fr': 'grid-cols-2', 'grid-template-columns: 200px 1fr': 'grid-cols-[200px_1fr]',
  }
  assert.deepEqual(Object.fromEntries(Object.keys(all).map((says) => [says, shown(says)])), all)
})

test('the colour that a block has under the mouse is shown, in whatever words the code says it', () => {
  const shown = (says, vars = '') => {
    const one = dom('a.link')
    const own = siteOf(dom('body', [one]), { 'src/app.css': `body { ${vars} } .link { color: rgb(0, 0, 0) } .link:hover { color: ${says} }` }, [block('one', 'a', { cls: 'link' })])
    return own(['one', one]).read(false).slot.classes
  }
  assert.equal(shown('red'), 'text-[#000000] hover:text-[#ff0000]')
  assert.equal(shown('rgba(1, 2, 3, 0.5)'), 'text-[#000000] hover:text-[#01020380]')
  assert.equal(shown('var(--ink)', '--ink: #142878;'), 'text-[#000000] hover:text-[#142878]')
  for (const none of ['currentcolor', 'var(--none)', 'nonsense']) assert.equal(shown(none), 'text-[#000000]', none)
})
