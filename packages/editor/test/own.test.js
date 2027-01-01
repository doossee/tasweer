import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toldIn } from '../../tasweer/src/sheets.js'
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
  'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'background-size': 'auto', 'background-repeat': 'repeat', 'background-clip': 'border-box', 'text-decoration-line': 'none', 'font-style': 'normal', 'text-align': 'start', 'text-transform': 'none', 'box-shadow': 'none',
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
function siteOf(root, sheets, blocks, { onPage = sheets, width, stands = {}, ...more } = {}) {
  const page = pageOf(root, Object.fromEntries(Object.entries(onPage).map(([file, css]) => [`/app/${file}`, css])), width)
  const cascade = cascadeOn(page)
  page.defaultView.getComputedStyle = (one) => {
    const get = (name) => {
      const value = cascade.said(one, name)?.value ?? 'revert'
      return value === 'revert' ? (TAGS[one.localName]?.[name] ?? USUAL[name] ?? '') : value
    }
    return new Proxy({ getPropertyValue: get }, { get: (its, key) => its[key] ?? get(String(key).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)) })
  }
  const rules = Object.entries(sheets).flatMap(([file, css]) => toldIn(file, css))
  const written = writtenOn(page, { rules, library: null, homes: Object.keys(sheets).filter((file) => !file.includes('.module.')), ...more })
  const model = { elements: Object.fromEntries(blocks.map((one) => [one.id, one])), components: { [`${APP}#App`]: { key: `${APP}#App`, name: 'App', kind: 'page', usages: [], cva: null } }, theme, colorValues: {} }
  /** The look of these blocks as one, each given with what stands for it on the page. */
  return (...some) => {
    const all = some.map(([id, ...doms]) => ({ el: model.elements[id], dom: doms[0], doms }))
    return ownOn(written, model, all[0], (id) => stands[id] ?? [], all)
  }
}
const about = { name: 'Блок', piece: '', id: 'one' }
/** The places for a change, in short, the best one first. */
const inShort = (ways) => ways.map(({ to, selector, file, after, isInside, before, at }) => [to, selector, file && file !== 'src/app.css' && `in ${file}`, after && `after ${after}`, isInside && 'inside', before && `before ${before}`, at?.length && `at ${at.join(' ').replace('@media ', '')}`].filter(Boolean).join(' '))
/** The same for one class that a block is to have, or for one that is taken off: `-bg`. Null where there is no place for it. */
const placesOf = (look, said) => {
  const [, state, util] = said.match(/^(?:(hover|active|max-narrow):)?(.*)$/)
  const [property, given] = util.startsWith('-') ? [util.slice(1), null] : [/^text-\[\d/.test(util) ? 'fontSize' : { rounded: 'radius', text: 'color', bg: 'bg', p: 'p' }[util.match(/^[a-z]+/)[0]], said]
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
  // The one for the state stands behind it, and a new rule has to win over that, on whatever tag the class is.
  assert.deepEqual(placesOf(all, 'hover:bg-[#ff0000]'), ['rule .btn:hover', 'new .btn.btn:hover after .btn'])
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

test('a class of its own is not called by a word that other styles of the page have rules about', () => {
  const nav = dom('nav')
  const site = (sheets, shut) => {
    const root = dom('main', [nav])
    const look = siteOf(root, sheets, [block('one', 'nav')], { onPage: { ...sheets, 'node_modules/bootstrap/bootstrap.css': '.nav, .nav-item { gap: 0 } .row > * { gap: 0 } .card[data-v-1a2b3c4d] { gap: 0 }' } })
    if (shut) nav.ownerDocument.styleSheets.push({ get cssRules() { throw new Error('SecurityError') }, media: { mediaText: '' } })
    return look(['one', nav]).read(false).editOf({ '/radius': 'rounded-lg' }, about).changes['/radius'].ways.find(({ to }) => to === 'own')
  }
  const css = { 'src/app.css': '.title { gap: 0 }' }
  assert.deepEqual(site(css).busy.toSorted(), ['nav', 'row', 'title'])
  assert.equal(site(css, true).busy, true, 'nobody can read what comes from another site')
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
    return siteOf(dom('body', [one]), { 'src/app.css': CSS_OF_ALL }, [block('one', 'div', { inline: says, ...more })])(['one', one])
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

test('what is typed in the unit of the page is counted by it', () => {
  const one = dom('p.note')
  const rem = (css) => siteOf(dom('body', [one]), { 'src/app.css': css }, [block('one', 'p', { cls: 'note' })])(['one', one]).theme.rem
  assert.deepEqual([rem('html { font-size: 10px; color: black } .note { color: red }'), rem('.note { color: red }')], [10, 16])
})

test('what comes for a state wins over what comes with it for the rest of the time', () => {
  const [button, title] = [dom('a.go'), dom('h1.title')]
  const own = siteOf(dom('body', [button, dom('div.wide', [dom('div.box', [title])])]), {
    'src/app.css': '.go { color: rgb(1, 1, 1); opacity: 0.5 } .go:hover { color: rgb(2, 2, 2); opacity: 0.7 } .title:hover { opacity: 0.9 } .wide .box .title { margin-top: 0px; opacity: 1 }',
  }, [block('go', 'a', { cls: 'go' }), block('wide', 'div', { cls: 'wide' }), block('box', 'div', { cls: 'box', parent: 'wide' }), block('one', 'h1', { cls: 'title', parent: 'box' })])
  const [from, to] = [own(['go', button]), own(['one', title])]
  const { changes } = to.takeOn(from.lines(), from.words())
  const first = Object.fromEntries(Object.entries(changes).map(([key, { ways }]) => [key, inShort(ways)[0]]))
  assert.deepEqual([first['/color'], first['/opacity']], ['rule .wide .box .title', 'rule .wide .box .title'])
  assert.equal(first['hover/color'], 'new .title.title:hover after .wide .box .title', 'alone it would be `.title:hover`, and that loses')
  assert.equal(first['hover/opacity'], 'new .title.title:hover after .wide .box .title', 'the rule that says it already is too weak for this as well')
})

test('a look for all the time leaves the one under the mouse, in the dark and on paper alone', () => {
  const at = (css, said = 'bg-[#ff0000]', what = 'b.btn') => {
    const doms = { one: dom(what), two: dom(what) }
    const root = dom('html', [dom('body', [dom('main', Object.values(doms))])])
    return placesOf(siteOf(root, { 'src/app.css': css }, Object.entries(doms).map(([id, { localName, className }]) => block(id, localName, { cls: className })))(['one', doms.one]).read(false), said)
  }
  const [white, blue, black] = ['background-color: rgb(255, 255, 255)', 'background-color: rgb(1, 2, 255)', 'background-color: rgb(1, 1, 1)']
  // What has more weight, or says something else, goes on by itself.
  for (const css of [`.btn { ${white} } .btn:hover { ${blue} }`, `.btn { ${white} } .dark .btn { ${black} }`, `.btn { ${white} } @media print { .btn { opacity: 1 } }`]) assert.deepEqual([css, at(css)], [css, ['own &']])
  // Further down a rule of its own would win over these.
  assert.equal(at(`.btn { ${white} } @media (prefers-color-scheme: dark) { .btn { ${black} } }`)[0], 'own & after .btn')
  assert.equal(at(`.btn { ${white} } @media print { .btn { ${black} } }`)[0], 'own & after .btn')
  assert.equal(at(`.btn { ${white} } :where([data-theme]) .btn { ${black} }`)[0], 'own & after .btn')
  assert.equal(at(`.btn { ${white}; margin-top: 1px } .box .btn { opacity: 1 } :where(.btn:hover) .btn { color: red } @media (prefers-color-scheme: dark) { .btn { ${black} } }`, 'text-[#ff0000]')[0], 'own &')
  // One in a layer wins over no other there, and one that weighs nothing neither.
  assert.equal(at(`@layer parts { .btn { ${white} } .btn:hover { ${blue} } }`)[0], 'own & after .btn inside')
  assert.equal(at(`@layer parts { @media (min-width: 10px) { .btn { ${white} } } .btn:hover { ${blue} } }`)[0], 'own & after .btn inside at (min-width: 10px)')
  assert.equal(at(`@media (min-width: 10px) { @layer parts { .btn { ${white} } .btn:hover { ${blue} } } }`)[0], 'own & at (min-width: 10px)', 'a place in there would be for these windows alone')
  assert.equal(at(`:where(.btn) { ${white} } :where(.btn:focus) { ${blue} }`)[0], 'own :where(&) after :where(.btn)')
  // For a state there is no other way than to win over that.
  assert.equal(at(`.btn { ${white} } .btn:hover { ${blue} }`, 'hover:bg-[#ff0000]')[0], 'own &:hover')
  assert.equal(at(`.btn:hover { ${blue} } .btn:active { ${black} }`, 'hover:bg-[#ff0000]')[0], 'own &:hover after .btn:hover')
  // What the tag says wins over everything, so a look that the site has for the mouse goes elsewhere.
  const inTag = (css) => {
    const one = dom('b.btn', [], 'color: red')
    return placesOf(siteOf(dom('body', [one, dom('b.btn')]), { 'src/app.css': css }, [block('one', 'b', { cls: 'btn', inline: { color: 'red' } }), block('two', 'b', { cls: 'btn' })])(['one', one]).read(false), 'bg-[#ff0000]')[0]
  }
  assert.deepEqual([inTag(`.btn { ${white} }`), inTag(`.btn { ${white} } .btn:hover { ${blue} }`)], ['style', 'own &'])
})

test('a side that stays what it is keeps the words that the code has for it', () => {
  const one = dom('div.hero')
  const says = (along, across) => ({ 'src/app.css': `.hero { padding-top: ${along}; padding-right: ${across}; padding-bottom: ${along}; padding-left: ${across} }` })
  const look = siteOf(dom('body', [one]), says('6vw', '4vw'), [block('one', 'div', { cls: 'hero' })], { onPage: says('72px', '48px') })(['one', one]).read(false)
  const linesFor = (changes) => Object.entries(look.editOf(changes, about).changes).map(([key, { css }]) => [key, css])
  const [across, along] = ['px-12', 'py-18']
  assert.equal(look.slot.classes, `${across} ${along}`)
  // The panel and the handles say all four sides, whichever of them is another one.
  assert.deepEqual(linesFor({ '/px': across, '/py': 'py-[40px]' }), [['/py', { 'padding-top': '40px', 'padding-bottom': '40px' }]])
  assert.deepEqual(linesFor({ '/px': null, '/py': along, '/pl': 'pl-[10px]', '/pr': across.replace('px', 'pr') }), [['/pl', { 'padding-left': '10px' }]])
  // What is said once more on purpose comes to the code.
  assert.deepEqual(linesFor({ '/px': across })[0][0], '/px')
})

test('only an important line wins over one that is, and nothing over what the code works out', () => {
  const two = (css, { onPage = css } = {}) => {
    const doms = [dom('p.note'), dom('p.note')]
    return siteOf(dom('body', [dom('div.box', doms)]), { 'src/app.css': css }, [block('one', 'p', { cls: 'note' }), block('two', 'p', { cls: 'note' })], { onPage: { 'src/app.css': onPage } })(['one', doms[0]])
  }
  const firstOf = (own, isAll, changes) => Object.values(own.read(isAll).editOf(changes, about)?.changes ?? {}).map(({ ways: [{ to, selector, isImportant }] }) => [to, selector, isImportant])[0]
  const css = '.note { color: rgb(1, 1, 1) !important; opacity: 0.5 }'
  const [color, opacity] = [{ '/color': 'text-[#ff0000]' }, { '/opacity': 'opacity-80' }]
  assert.deepEqual([firstOf(two(css), false, color), firstOf(two(css), false, opacity)], [['own', '&', true], ['own', '&', undefined]])
  assert.deepEqual(firstOf(two(css), true, color), ['rule', '.note', undefined], 'the line stays as important as it is')
  assert.deepEqual(firstOf(two(`${css} .box .note { color: rgb(2, 2, 2) !important }`), false, color), ['own', '&&', true])
  assert.deepEqual(firstOf(two(`${css} .note:hover { color: rgb(2, 2, 2) }`), false, { 'hover/color': 'hover:text-[#ff0000]' }), ['own', '&:hover', true])
  // `v-bind()` of Vue is a variable on the page.
  const bound = two('.note { color: v-bind(tone); opacity: 0.5 }', { onPage: '.note { color: var(--7a7a37b1-tone); opacity: 0.5 }' })
  for (const isAll of [true, false]) assert.deepEqual([firstOf(bound, isAll, color), firstOf(bound, isAll, { 'hover/color': 'hover:text-[#ff0000]' })?.[0]], [undefined, isAll ? 'new' : 'own'])
  assert.deepEqual([bound.isBound('color', ''), bound.isBound('color', 'hover'), bound.isBound('opacity', '')], [true, false, false])
})

test('a block in the slot of another component gets no rule there that cannot reach it', () => {
  const inner = dom('p.inner[data-v-1][data-v-2-s]')
  const root = dom('body', [dom('div.page[data-v-1]', [dom('article.card[data-v-2]', [inner])])])
  const at = (file) => `src/${file}.vue?vue&type=style&index=0&lang.css`
  const look = siteOf(root, {
    'src/App.vue': '<template>\n  <p class="inner" />\n</template>\n\n<style scoped>\n.page { gap: 0 }\n</style>\n',
    'src/Card.vue': '<template>\n  <slot />\n</template>\n\n<style scoped>\n.card { gap: 0 }\n:slotted(.inner) { font-size: 14px }\n</style>\n',
  }, [block('one', 'p', { cls: 'inner', file: 'src/App.vue' })], { width: 390, onPage: { [at('App')]: '.page[data-v-1] { gap: 0 }', [at('Card')]: '.card[data-v-2] { gap: 0 } .inner[data-v-2-s] { font-size: 14px }' } })(['one', inner]).read(false)
  assert.equal(placesOf(look, 'max-narrow:p-5')[0], 'new .inner in src/App.vue at (max-width: 767px)')
  assert.equal(placesOf(look, 'max-narrow:text-[20px]')[0], 'new :slotted(.inner) in src/Card.vue after :slotted(.inner) at (max-width: 767px)')
})

test('the page is asked which class of a CSS module a block has where the code does not say it', () => {
  const file = 'src/Panel.module.css'
  const css = (name) => `.${name('panel')} { padding-top: 18px } .${name('warm')} { color: #820000; opacity: 0.9 } .${name('head')} { font-size: 18px }`
  const made = (name) => `_${name}_1a2b3_1`
  const title = dom(`h3.${made('head')}`)
  const box = dom(`section.${made('panel')}.${made('warm')}`, [title])
  // `styles[tone]` may be any of them.
  const blocks = [block('box', 'section', { byName: [`${file}#panel`, `${file}#*`] }), block('one', 'h3', { byName: [`${file}#head`], parent: 'box' })]
  const on = (stands) => siteOf(dom('body', [box]), { [file]: css((name) => name) }, blocks, { onPage: { [file]: css(made) }, stands })
  const [known, unknown] = [on({ box: [box] }), on({})].map((own) => own(['one', title]))
  assert.deepEqual([known.places, known.hasOwn, unknown.places], [0, true, 2])
  assert.equal(placesOf(known.read(false), 'rounded-lg')[0], `rule .head in ${file}`)
  // The one with such a class shares what it does have.
  assert.deepEqual([on({ box: [box] })(['box', box]).places, on({ box: [box], one: [title] })(['box', box]).hasOwn], [0, true])
  const warm = dom(`h3.${made('head')}.${made('warm')}`)
  assert.equal(siteOf(dom('body', [box, warm]), { [file]: css((name) => name) }, [blocks[0], block('one', 'h3', { byName: [`${file}#head`, `${file}#warm`] })], { onPage: { [file]: css(made) }, stands: { box: [box] } })(['one', warm]).places, 2)
})

test('a component of Vue has styles in its own file whose classes only its code knows by their names', () => {
  const file = 'src/Card.vue'
  const made = (name) => `_${name}_1a2b3_1`
  const css = (name) => `.${name('card')} { padding-top: 18px } .${name('note')} { color: #112233; font-style: italic } .${name('card')} .${name('note')} { opacity: 0.9 }`
  const code = (...more) => `<template></template>\n<style module>\n${css((name) => name)}\n</style>\n${more.join('')}`
  const [one, two, last] = [dom(`p.${made('note')}`), dom(`p.${made('note')}`), dom('p.note')]
  const box = dom(`div.${made('card')}`, [one, two, last])
  const its = (id, tag, more) => block(id, tag, { file, owner: `${file}#Card`, ...more })
  const blocks = [its('box', 'div', { byName: [`${file}#card`] }), its('one', 'p', { byName: [`${file}#note`], parent: 'box' }), its('two', 'p', { byName: [`${file}#note`], parent: 'box' }), its('last', 'p', { cls: 'note', parent: 'box' })]
  const page = (index, more) => `${file}?vue&type=style&index=${index}&lang${more}.css`
  const rooms = { [file]: { sheet: 0, isByName: true } }
  const own = siteOf(dom('body', [box]), { [file]: code() }, blocks, { onPage: { [page(0, '.module')]: css(made) }, rooms, homes: [] })
  // Two of them go by the class, and the one that only has such a word does not.
  const look = own(['one', one])
  assert.deepEqual([look.places, look.hasOwn, look.alike(), own(['last', last]).places], [2, false, [two], 0])
  assert.equal(look.read(true).slot.classes.includes('text-[#112233]'), true)
  assert.equal(placesOf(look.read(true), 'text-[#ff0000]')[0], `rule .note in ${file}`)
  assert.deepEqual(placesOf(look.read(false), 'text-[#ff0000]')[0], `own & in ${file}`)
  // A class that only one block has goes on being its own.
  assert.equal(placesOf(own(['box', box]).read(false), 'rounded-lg')[0], `rule .card in ${file}`)

  // The same words in the styles beside it are about the word itself.
  const scoped = '.note { color: #445566 }'
  const mark = (code) => code.replace('.note', '.note[data-v-7a]')
  const [named, plain] = [dom(`p.${made('note')}[data-v-7a]`), dom('p.note[data-v-7a]')]
  const both = siteOf(dom('body', [dom(`div.${made('card')}[data-v-7a]`, [named, plain])]), { [file]: code('<style scoped>\n', scoped, '\n</style>\n') }, [blocks[0], blocks[1], blocks[3]], { onPage: { [page(0, '.module')]: css(made), [page(1, '')]: mark(scoped) }, rooms: { [file]: { sheet: 1 } }, homes: [] })
  const ways = (its) => its.read(false).editOf({ '/color': 'text-[#ff0000]' }, about).changes['/color'].ways[0]
  assert.deepEqual([both(['one', named]), both(['last', plain])].map(ways).map(({ to, selector, nth }) => [to, selector, nth]), [['rule', '.note', 0], ['rule', '.note', 1]])
})

test('a colour takes the place of a gradient', () => {
  const image = 'linear-gradient(90deg, rgb(255, 0, 102), rgb(102, 0, 255))'
  const [one, two, veil] = [dom('div.hero'), dom('div.plain'), dom('div.veil')]
  const css = `.hero { background-image: ${image} } .hero:hover { opacity: 0.9 } .plain { background-color: #fff } .plain:hover { background-image: ${image} } .veil { background-image: linear-gradient(rgba(0, 0, 0, 0), rgb(0, 0, 0)) }`
  const own = siteOf(dom('body', [one, two, veil]), { 'src/app.css': css }, [['one', 'hero'], ['two', 'plain'], ['veil', 'veil']].map(([id, cls]) => block(id, 'div', { cls })))
  const look = own(['one', one]).read(false)
  assert.equal(look.slot.classes, 'bg-[linear-gradient(90deg,_rgb(255,_0,_102),_rgb(102,_0,_255))] hover:opacity-90')
  const wish = (its, changes) => Object.entries(its.editOf(changes, about).changes).map(([key, { css, color, ways }]) => [key, css, color, inShort(ways)[0]])
  const plain = { 'background-image': 'none', 'background-color': '' }
  assert.deepEqual(wish(look, { '/bg': 'bg-[#ff0000]' }), [['/bg', plain, '[#ff0000]', 'rule .hero']])
  // The gradient goes as a whole, and it would be seen under the mouse as well.
  assert.deepEqual(wish(look, { '/bg': null }), [['/bg', { 'background-image': null, 'background-color': null }, undefined, 'rule .hero']])
  assert.deepEqual(wish(look, { 'hover/bg': 'hover:bg-[#ff0000]' }), [['hover/bg', plain, '[#ff0000]', 'rule .hero:hover']])
  assert.deepEqual(look.tryOn({ backgroundColor: '#ff0000' }, null).look, { backgroundColor: '#ff0000', backgroundImage: 'none' })
  // One that is there under the mouse alone, and one that the colour is seen through.
  const other = own(['two', two]).read(false)
  assert.deepEqual([wish(other, { '/bg': 'bg-[#ff0000]' })[0][1], wish(other, { 'hover/bg': 'hover:bg-[#ff0000]' })[0][1]], [{ 'background-color': '' }, plain])
  assert.deepEqual(wish(own(['veil', veil]).read(false), { '/bg': 'bg-[#ff0000]' })[0][1], { 'background-color': '' })
})

test('a text from the right to the left has its first side on the right', () => {
  const [one, two] = [dom('p.old'), dom('p.new')]
  const own = siteOf(dom('body', [one, two]), { 'src/app.css': '.old { direction: rtl; padding-inline-start: 30px; margin-inline: var(--a) var(--b); text-align: start } .new { direction: rtl }' }, [block('one', 'p', { cls: 'old' }), block('two', 'p', { cls: 'new' })])
  const look = own(['one', one]).read(false)
  assert.equal(look.slot.classes, 'text-right pr-7.5')
  const { changes } = look.editOf({ '/pl': 'pl-[9px]', '/opacity': 'opacity-50' }, about)
  assert.deepEqual(Object.entries(changes).map(([key, { css, isTurned }]) => [key, css, isTurned]), [['/pl', { 'padding-left': '9px' }, true], ['/opacity', { opacity: '0.5' }, undefined]])
  const taken = own(['two', two]).takeOn(own(['one', one]).lines(), '').changes
  assert.deepEqual(Object.values(taken).filter(({ css }) => 'padding-right' in css).map(({ css, isTurned }) => [css['padding-right'], isTurned]), [['30px', true]])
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

/** One block with such a look, in a window of some width. */
const single = (css, { width = 390, what = 'h1.title', sheets = {}, onPage, ...more } = {}) => {
  const one = dom(what)
  const all = { 'src/app.css': css, ...sheets }
  const own = siteOf(dom('body', [dom('div.top', [one])]), all, [block('top', 'div', { cls: 'top' }), block('one', one.localName, { cls: one.className, parent: 'top' })], { width, onPage: onPage ? { ...all, ...onPage } : all, ...more })
  return own(['one', one])
}

test('another look that is given on a phone is for narrow screens alone', () => {
  const at = (css, width) => {
    const its = single(css, { width })
    const look = its.read(false)
    return [its.limit.to, ...['max-narrow:text-[30px]', 'max-narrow:bg-[#ff0000]'].map((said) => placesOf(look, said)[0])]
  }
  const fresh = (until) => `new .title after .title at ${until}`
  assert.deepEqual(at('.title { font-size: 32px }'), [767, fresh('(max-width: 767px)'), fresh('(max-width: 767px)')])
  // The site has its own idea of what is narrow, and says it in its own words.
  assert.deepEqual(at('.title { font-size: 32px } .row { gap: 8px } @media (width < 800px) { .row { gap: 4px } }'), [799, fresh('(width < 800px)'), fresh('(width < 800px)')])
  // What the block has for phones already is the place for more of that.
  assert.deepEqual(at('.title { font-size: 32px } @media (max-width: 600px) { .title { opacity: 0.5 } }'), [600, 'rule .title at (max-width: 600px)', 'rule .title at (max-width: 600px)'])
  // Where the wide look is the one that is said apart, a line that it has too is changed where it stands, and any other one is not.
  assert.deepEqual(at('.title { font-size: 20px } @media (min-width: 900px) { .title { font-size: 40px } }'), [899, 'rule .title', fresh('(max-width: 899px)')])
  // However much weighs what says it now, the same words weigh as much.
  assert.deepEqual(at('.top h1.title { font-size: 32px; background-color: rgb(1, 1, 1) } .title { opacity: 0.5 }'), [767, ...Array(2).fill('new .top h1.title after .top h1.title at (max-width: 767px)')])
  // On a tablet the look of phones stays as it is, if it has one.
  assert.deepEqual(at('.title { font-size: 32px } @media (max-width: 600px) { .title { font-size: 20px } }', 768), [1023, fresh('(min-width: 601px) and (max-width: 1023px)'), fresh('(max-width: 1023px)')])
})

test('another look that is given on a computer leaves alone what phones have for themselves', () => {
  const at = (css, said = 'text-[30px]') => {
    const its = single(css, { width: 1280 })
    assert.equal(its.limit, null)
    return placesOf(its.read(false), said)
  }
  assert.equal(at('.title { font-size: 32px } @media (max-width: 600px) { .title { font-size: 20px } }')[0], 'rule .title')
  // A new rule goes right before the one for phones, as people write it.
  assert.deepEqual(at('.row { gap: 8px } @media (max-width: 600px) { .title { font-size: 20px } }'), ['new .title before .title', 'own & at (min-width: 601px)'])
  assert.equal(at('@media (max-width: 600px) { .title { font-size: 20px } }', 'bg-[#ff0000]')[0], 'new .title after .title')
  // One that weighs more wins there, wherever the other stands.
  assert.equal(at('.title { opacity: 1 } @media (max-width: 600px) { h1.title { font-size: 20px } }')[0], 'rule .title')
  assert.equal(at('.title { color: rgb(1, 1, 1) } @media (min-width: 900px) { .title { font-size: 40px } }')[0], 'rule .title at (min-width: 900px)')
})

test('the look on a phone is shown as one of this screen only where nobody else has it', () => {
  const shown = (css, width) => single(css, { width }).read(false).slot.classes
  const css = '.title { font-size: 32px; opacity: 0.5 } @media (max-width: 600px) { .title { font-size: 20px } }'
  assert.deepEqual([shown(css, 390), shown(css, 768), shown(css, 1280)], ['opacity-50 max-narrow:text-xl', 'text-[32px] opacity-50', 'text-[32px] opacity-50'])
  // The edit knows nothing of the word for that.
  const edit = single(css).read(false).editOf({ 'max-narrow/fontSize': 'max-narrow:text-[30px]' }, about)
  assert.deepEqual(Object.entries(edit.changes).map(([key, { css, util }]) => [key, css, util]), [['/fontSize', { 'font-size': '30px' }, 'text-[30px]']])
})

test('a state looks the same on all screens, and a tag has one look for all of them', () => {
  const css = '.title { opacity: 0.5 }'
  assert.equal(placesOf(single(css).read(false), 'hover:bg-[#ff0000]')[0], 'new .title:hover after .title')
  const one = dom('div', [], 'color: rgb(255, 0, 0)')
  const own = siteOf(dom('body', [one]), { 'src/app.css': css }, [block('one', 'div', { inline: { color: 'rgb(255, 0, 0)' } })], { width: 390 })
  const look = own(['one', one]).read(false)
  assert.equal(placesOf(look, 'max-narrow:text-[#00ff00]'), null)
  assert.deepEqual(placesOf(look, 'max-narrow:rounded-lg'), ['own & at (max-width: 767px)'])
})

test('all that go by a rule get another look on a phone together, and the next one comes to the same place', () => {
  const look = (css, other = 'b.act') => {
    const doms = { one: dom('a.go'), two: dom(other) }
    const own = siteOf(dom('body', Object.values(doms)), { 'src/app.css': css }, Object.entries(doms).map(([id, { localName, className }]) => block(id, localName, { cls: className })), { width: 390 })
    return own(['one', doms.one]).read(true)
  }
  const both = '.go, .act { opacity: 0.5; color: rgb(1, 1, 1) }'
  assert.deepEqual(placesOf(look(both), 'max-narrow:text-[30px]'), ['new .go, .act after .go, .act at (max-width: 767px)'])
  // A rule with one line is a class for just that, unless the same words say more elsewhere.
  assert.equal(placesOf(look(`${both} @media (max-width: 767px) { .go, .act { font-size: 30px } }`), 'max-narrow:bg-[#ff0000]')[0], 'rule .go, .act at (max-width: 767px)')
  // One further down stays out of it if it would win over what others have by rules of their own.
  const main = `${both} .b { background-color: rgb(2, 2, 2) }`
  const phone = '@media (max-width: 767px) { .go, .act { font-size: 30px; opacity: 1 } }'
  assert.equal(placesOf(look(`${main} ${phone}`), 'max-narrow:bg-[#ff0000]')[0], 'rule .go, .act at (max-width: 767px)')
  assert.equal(placesOf(look(`${main} ${phone}`, 'b.act.b'), 'max-narrow:bg-[#ff0000]')[0], 'new .go, .act after .go, .act at (max-width: 767px)')
  const [{ ways }] = Object.values(look(`${main} ${phone}`, 'b.act.b').editOf({ 'max-narrow/bg': 'max-narrow:bg-[#ff0000]' }, about).changes)
  assert.deepEqual(ways[0].behind, { at: [], nth: 0 })
  assert.equal(placesOf(look(`${main} ${phone}`, 'b.act.b'), 'max-narrow:rounded-lg')[0], 'rule .go, .act at (max-width: 767px)')
  // What is said of it by now is said in the same words, and in others all of the list has to weigh enough, each part in the same way.
  assert.deepEqual(placesOf(look(`${both} b.act, a.go { font-size: 10px }`), 'max-narrow:text-[30px]'), ['new b.act, a.go after b.act, a.go at (max-width: 767px)', 'new .go.go, .act.act after .go, .act at (max-width: 767px)'])
})

test('another look of all that look the same is seen at no others, and it is told at how many', () => {
  const at = (css, selectors, property) => {
    const doms = Object.fromEntries(selectors.map((one, i) => [i ? `b${i}` : 'one', dom(one)]))
    const own = siteOf(dom('body', Object.values(doms)), { 'src/app.css': css }, Object.entries(doms).map(([id, { localName, className }]) => block(id, localName, { cls: className })))(['one', doms.one])
    const look = own.read(true)
    const seen = look.alikeBy(property, null).map((one) => Object.keys(doms).find((id) => doms[id] === one))
    return { look, places: own.places, times: own.timesFor(look, [property], (id) => [doms[id]]), seen }
  }
  const css = '.note { opacity: 0.5; font-size: 14px; background-color: rgb(1, 1, 1) } .muted { color: rgb(8, 8, 8); letter-spacing: 1px }'
  const notes = ['p.note.muted', 'p.note.muted', 'li.muted', 'small.muted', 'p.note']
  const muted = at(css, notes, 'color')
  // Small print is not what was pressed, and it stays as it is.
  assert.deepEqual(placesOf(muted.look, 'text-[#ff0000]'), ['new .note.note after .note'])
  assert.deepEqual([muted.places, muted.times, muted.seen], [3, 3, ['one', 'b1', 'b4']])
  assert.equal(muted.look.slot.classes, 'text-sm bg-[#010101] opacity-50')
  const size = at(css, notes, 'fontSize')
  assert.deepEqual([placesOf(size.look, 'text-[20px]')[0], size.times, size.seen], ['rule .note', 3, ['one', 'b1', 'b4']])

  // What only some of them have by a rule of their own is another look of those, and the others keep what they have.
  const buttons = '.btn { opacity: 0.5; color: rgb(1, 1, 1); font-size: 14px } .main { color: rgb(2, 2, 2); letter-spacing: 1px } .big { font-size: 20px }'
  const main = at(buttons, ['a.btn.main', 'a.btn.main', 'a.btn', 'a.btn.big'], 'color')
  assert.deepEqual([placesOf(main.look, 'text-[#ff0000]')[0], main.places, main.times, main.seen], ['rule .main', 4, 2, ['one', 'b1']])
  const plain = ['a.btn', 'a.btn.main', 'a.btn.main', 'a.btn.big']
  for (const [property, times, seen] of [['color', 2, ['one', 'b3']], ['fontSize', 3, ['one', 'b1', 'b2']], ['opacity', 4, ['one', 'b1', 'b2', 'b3']], ['radius', 4, ['one', 'b1', 'b2', 'b3']]]) {
    const its = at(buttons, plain, property)
    assert.deepEqual([property, its.times, its.seen], [property, times, seen])
  }
})

test('a tag without a class says its look itself where a first class would switch other styles', () => {
  const at = (css, what = 'p', said = 'bg-[#ff0000]', width = 1200) => {
    const [one, link] = [dom(what), dom('a')]
    const root = dom('body', [dom('main', [one, link])])
    const look = siteOf(root, { 'src/app.css': css }, [block('one', one.localName, { cls: one.className })], { width })(['one', one]).read(false)
    return placesOf(look, said)
  }
  const fresh = ['own & at (max-width: 767px)']
  assert.deepEqual(at('p { color: rgb(1, 1, 1) }'), ['own &'])
  for (const css of ['p:not([class]) { margin-top: 8px }', 'p[class] { margin-top: 8px }', ':where(p, li):not([class]) { margin-top: 8px }', 'p:not([class]):hover { opacity: 0.5 }', '@media (max-width: 600px) { main > p[class] { margin-top: 8px } }', 'p:not([class]) ~ a { margin-top: 8px }'])
    assert.deepEqual([css, at(css)], [css, ['style']])
  // What goes by the class of something else, or is about a tag that has one, is no matter.
  for (const css of ['a:not([class]) { margin-top: 8px }', 'main[class] p { margin-top: 8px }', 'main:not([class]) > p { margin-top: 8px }', 'ul[class] { margin-top: 8px }']) assert.deepEqual([css, at(css)], [css, ['own &']])
  assert.deepEqual(at('p:not([class]) { margin-top: 8px } p[class] { opacity: 0.5 }', 'p.lead'), at('p { opacity: 0.5 }', 'p.lead'))
  // A tag has no words for a state or for some windows.
  const css = 'p:not([class]) { margin-top: 8px }'
  assert.deepEqual([at(css, 'p', 'hover:bg-[#ff0000]'), at(css, 'p', 'max-narrow:bg-[#ff0000]', 390), at('p { margin-top: 8px }', 'p', 'max-narrow:bg-[#ff0000]', 390)], [null, null, fresh])
})

test('a look that is given to a block on a phone goes to phones only', () => {
  const [from, to] = [dom('a.go'), dom('h1.title')]
  const own = siteOf(dom('body', [from, to]), { 'src/app.css': '.go { font-size: 20px; opacity: 0.5 } .title { font-size: 32px; color: rgb(1, 1, 1) } @media (max-width: 600px) { .title { color: rgb(2, 2, 2) } }' }, [block('from', 'a', { cls: 'go' }), block('one', 'h1', { cls: 'title' })], { width: 390 })
  const source = own(['from', from])
  const { changes, missed } = own(['one', to]).takeOn(source.lines(), source.words())
  assert.deepEqual(missed, [])
  assert.deepEqual(Object.fromEntries(Object.entries(changes).map(([key, { css, ways }]) => [key, [Object.entries(css).map((line) => line.join(': ')).join('; '), inShort(ways)[0]]])), {
    '/fontSize': ['font-size: 20px', 'rule .title at (max-width: 600px)'],
    '/opacity': ['opacity: 0.5', 'rule .title at (max-width: 600px)'],
    '/color': ['color: #000000', 'rule .title at (max-width: 600px)'],
  })
})

test('a sheet that is brought into a layer, or for some screens, is so for what comes there later', () => {
  const [quote, more] = ['.title { padding-top: 8px; padding-right: 8px; padding-bottom: 8px; padding-left: 8px; opacity: 0.5 }', '.title { opacity: 0.7; color: rgb(1, 1, 1) }']
  // `@import "quote.css" layer(quotes)`, and that one takes in another sheet before all that it says itself. Nothing that comes into this one wins over it.
  const sheets = { 'src/quote.css': quote, 'src/more.css': more }
  const layered = single('', { sheets, parts: { 'src/app.css': ['src/more.css', 'src/quote.css'] }, onPage: { 'src/app.css': `@layer quotes { ${more} ${quote} }`, 'src/quote.css': '', 'src/more.css': '' }, homes: [] })
  assert.deepEqual(placesOf(layered.read(false), 'max-narrow:p-4'), ['new .title in src/quote.css after .title at (max-width: 767px)', 'own & in src/quote.css at (max-width: 767px)', 'own h1& in src/more.css at (max-width: 767px)'])
  // What is in no layer wins over both of them, however little it weighs.
  const outside = single('.title { opacity: 0.5 }', { width: 1280, sheets: { 'src/quote.css': quote.replace('.title', 'h1.title.title') }, onPage: { 'src/quote.css': `@layer quotes { ${quote.replace('.title', 'h1.title.title')} }` }, homes: ['src/app.css'] })
  assert.deepEqual(placesOf(outside.read(false), 'p-4'), ['rule h1.title.title in src/quote.css', 'rule .title', 'new .title.title.title in src/quote.css after h1.title.title', 'own &'])
  // A sheet for phones has nothing to say to a computer.
  const phones = { sheets: { 'src/phone.css': '.title { opacity: 0.5 }' }, parts: { 'src/app.css': ['src/phone.css'] }, onPage: { 'src/app.css': '@media (max-width: 600px) { .title { opacity: 0.5 } }', 'src/phone.css': '' } }
  assert.deepEqual(placesOf(single('', { width: 1280, ...phones }).read(false), 'p-4'), ['new .title', 'own &'])
  assert.deepEqual(placesOf(single('', phones).read(false), 'max-narrow:p-4'), ['rule .title in src/phone.css', 'new .title in src/phone.css after .title', 'own & in src/phone.css', 'own & at (max-width: 600px)'])
  // One that this page does not have has nothing to say at all.
  assert.deepEqual(placesOf(single('', { width: 1280, sheets: phones.sheets, onPage: { 'src/phone.css': '' }, homes: ['src/app.css'] }).read(false), 'p-4'), ['new .title', 'own &'])
})
