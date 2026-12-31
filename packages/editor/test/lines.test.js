import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { dom, pageOf } from './page.js'

const { gathered, isMeantHere, linesOn, linesTo } = await import('../src/lib/lines.ts')
const { writtenOn } = await import('../src/lib/written.ts')

const SIDES = ['top', 'right', 'bottom', 'left']
const PLAIN = {
  'font-size': '16px', 'font-weight': '400', 'line-height': 'normal', color: 'rgb(0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'text-decoration-line': 'none', 'box-shadow': 'none', opacity: '1',
  ...Object.fromEntries(SIDES.flatMap((side) => [[`padding-${side}`, '0px'], [`border-${side}-width`, '0px'], [`border-${side}-style`, 'none'], [`border-${side}-color`, 'rgb(0, 0, 0)']])),
}
/** A look by what the code says of the block: a value that is seen as it is, or one of the code and what comes out of it. All the rest is as the browser has it. */
const look = (said, { states = {}, vars = {}, box = null, letters = 'all', seen = {} } = {}) => ({
  box, letters, vars,
  rest: Object.fromEntries(Object.entries({ ...PLAIN, ...seen }).map(([name, usual]) => {
    const [value, comes = value] = [said[name]].flat()
    return [name, value === undefined ? { isSaid: false, value: /-color$/.test(name) && name.startsWith('border') ? 'currentcolor' : usual, seen: usual } : { isSaid: true, value, seen: comes }]
  })),
  states: { hover: {}, active: {}, 'focus-visible': {}, disabled: {}, ...states },
})
const all = (what, value) => Object.fromEntries(SIDES.map((side) => [what.replace('*', side), value]))
/** What it takes, in short: "color: red", with the state before it, and without a value for what only goes. */
const takes = (from, to, there) =>
  linesTo(from, to, { stands: (name, value) => from.vars[name] === value, isShared: false, isAlone: () => true, comesAs: () => true, ...there })
    .map(({ state, name, value, isGone }) => `${state && `${state} `}${name}${isGone ? '' : `: ${value}`}`)

test('another block gets the lines that it lacks, and loses those that the first one does not have', () => {
  const button = look({ 'font-size': '14px', color: 'rgb(255, 255, 255)', 'background-color': 'rgb(1, 2, 3)', ...all('padding-*', '8px') })
  assert.deepEqual(takes(button, look({})), [
    'font-size: 14px', 'color: #ffffff', 'background-color: #010203', ...SIDES.map((side) => `padding-${side}: 8px`),
  ])
  assert.deepEqual(takes(button, button), [])
  assert.deepEqual(takes(look({}), look({ 'font-weight': '700', ...all('padding-*', '4px') })), ['font-weight', ...SIDES.map((side) => `padding-${side}`)])
  // Where others say it too, silence would not do.
  assert.deepEqual(takes(look({}), look({ 'font-weight': '700' }), { isAlone: () => false }), ['font-weight: 400'])
  // What neither of them says comes from what is around them, and stays another one.
  assert.deepEqual(takes(look({}), look({}, { seen: { color: 'rgb(9, 9, 9)', 'font-size': '20px' } })), [])
})

test('words of the code come along where they mean the same', () => {
  const from = look({ color: ['var(--accent)', 'rgb(1, 2, 3)'] }, { vars: { '--accent': '#010203' } })
  assert.deepEqual(takes(from, look({})), ['color: var(--accent)'])
  assert.deepEqual(takes(from, look({}), { stands: () => false }), ['color: #010203'])
  // A name that stands for nothing at all is of no use anywhere.
  assert.deepEqual(takes(look({ color: ['var(--none)', 'rgb(0, 0, 0)'] }, { vars: { '--none': '' } }), look({ color: 'rgb(5, 5, 5)' }), { isAlone: () => false }), ['color: #000000'])

  // A share of the letters is the same once those are as large, unless others get it with them.
  const airy = (size) => look({ 'font-size': size, 'padding-left': ['0.5em', `${Number.parseFloat(size) / 2}px`], 'line-height': ['1.5', `${Number.parseFloat(size) * 1.5}px`] })
  assert.deepEqual(takes(airy('20px'), look({})), ['font-size: 20px', 'line-height: 1.5', 'padding-left: 0.5em'])
  assert.deepEqual(takes(airy('20px'), look({}), { isShared: true }), ['font-size: 20px', 'line-height: 1.5', 'padding-left: 10px'])
  assert.deepEqual(takes(airy('20px'), airy('16px')), ['font-size: 20px'])
  assert.deepEqual(takes(look({ 'padding-left': ['10%', '50px'] }), look({})), ['padding-left: 50px'])
})

test('an edge comes and goes as a whole, and has the colour of the letters where it names none', () => {
  const edge = (side, color) => ({ [`border-${side}-width`]: '1px', [`border-${side}-style`]: 'solid', ...(color && { [`border-${side}-color`]: color }) })
  assert.deepEqual(takes(look({}), look(edge('left', 'rgb(1, 1, 1)'))), ['border-left-width', 'border-left-style', 'border-left-color'])
  assert.deepEqual(takes(look({}), look(edge('left')), { isAlone: (name) => !name.endsWith('style') }), ['border-left-width: 0px'])
  assert.deepEqual(takes(look(edge('top', 'rgb(1, 1, 1)')), look(edge('left'))), [
    'border-top-width: 1px', 'border-top-style: solid', 'border-top-color: #010101', 'border-left-width', 'border-left-style',
  ])
  // The letters get another colour here, and the edge would have it too.
  const white = 'rgb(255, 255, 255)'
  const box = (ink, color) => look({ color: ink, ...edge('top', color) }, { seen: { 'border-top-color': color ?? ink } })
  assert.deepEqual(takes(box('rgb(3, 3, 3)', white), box(white)), ['color: #030303', 'border-top-color: #ffffff'])
  assert.deepEqual(takes(box('rgb(3, 3, 3)'), box(white)), ['color: #030303'])
})

test('nothing is left to a browser that has a line of its own for such a tag', () => {
  // Room, a frame and a size of letters: a button has all of them once the code is silent.
  const isPlain = (lines) => !Object.keys(lines).some((name) => /^(border|padding)/.test(name))
  const button = (said) => { const its = look(said, { seen: { 'font-size': '13px' } }); its.rest['font-size'].isUsual = true; return its }
  const framed = button({ ...all('padding-*', '8px'), ...all('border-*-width', '1px'), ...all('border-*-style', 'solid'), 'font-size': '20px', opacity: '0.5' })
  assert.deepEqual(takes(look({}), framed, { comesAs: isPlain }).toSorted(), [...SIDES.map((side) => `border-${side}-width: 0px`), 'font-size', 'opacity', ...SIDES.map((side) => `padding-${side}: 0px`)].toSorted())
  assert.deepEqual(takes(look({}), button({ 'font-size': '20px' }), { comesAs: () => false }), ['font-size: 16px'])
  // The other way round the letters of a button are no more than words have from around them.
  assert.deepEqual(takes(button({}), look({ 'font-size': '20px' }), { comesAs: () => false }), ['font-size: 13px'])
  assert.deepEqual(takes(look({}), look({ 'font-size': '20px' }), { comesAs: () => false }), ['font-size'])
})

test('a picture has no letters, and a photo stays with the block that it is in', () => {
  const said = { color: 'rgb(1, 1, 1)', 'font-size': '20px', 'padding-top': ['0.5em', '10px'], 'background-color': ['color-mix(in srgb, currentcolor 8%, transparent)', 'rgba(1, 1, 1, 0.08)'] }
  assert.deepEqual(takes(look(said), look({}, { letters: 'none' })), ['background-color: #01010114', 'padding-top: 10px'])
  assert.deepEqual(takes(look(said), look({}, { letters: 'colour' })), ['color: #010101', 'background-color: color-mix(in srgb, currentcolor 8%, transparent)', 'padding-top: 10px'])
  assert.deepEqual(takes(look({}, { letters: 'none' }), look({ 'font-size': '20px', 'padding-top': '4px' })), ['padding-top'])

  const [photo, glow] = [look({ 'background-image': 'url("a.png")' }), look({ 'background-image': 'linear-gradient(red, blue)' })]
  assert.deepEqual([takes(photo, look({})), takes(look({}), photo), takes(glow, photo)], [[], [], []])
  assert.deepEqual([takes(glow, look({})), takes(look({}), glow)], [['background-image: linear-gradient(red, blue)'], ['background-image']])
})

test('the look under the mouse goes along, and stays off a block that is not to have one', () => {
  const link = look({ color: 'rgb(0, 0, 255)' }, { states: { hover: { color: 'red', 'text-decoration-line': 'underline' } } })
  assert.deepEqual(takes(link, look({})), ['color: #0000ff', 'hover color: red', 'hover text-decoration-line: underline'])
  assert.deepEqual(takes(look({ color: 'rgb(0, 0, 255)' }), link), ['hover color', 'hover text-decoration-line'])
  assert.deepEqual(takes(look({ color: 'rgb(0, 0, 255)' }), link, { isAlone: () => false }), ['hover color: #0000ff', 'hover text-decoration-line: none'])
  // What is said once more is no other look, until the rest of the time is another one.
  const again = look({ color: 'rgb(0, 0, 255)' }, { states: { hover: { color: 'rgb(0, 0, 255)' } } })
  assert.deepEqual([takes(again, look({ color: 'rgb(0, 0, 255)' })), takes(look({ color: 'rgb(0, 0, 255)' }), again)], [[], []])
  assert.deepEqual(takes(look({ color: 'rgb(9, 9, 9)' }), again), ['color: #090909', 'hover color'])
})

test('lines are told together the way that people would say them', () => {
  const line = (name, value, more) => ({ state: '', name, value, isGone: false, ...more })
  const told = (...given) => gathered(given).map(({ state, property, lines }) => [`${state}/${property}`, lines.length])
  assert.deepEqual(told(...SIDES.map((side) => line(`padding-${side}`, '4px'))), [['/p', 4]])
  assert.deepEqual(told(...SIDES.map((side, i) => line(`padding-${side}`, i % 2 ? '8px' : '4px'))), [['/px', 2], ['/py', 2]])
  assert.deepEqual(told(line('padding-top', '4px'), line('padding-bottom', '4px', { isGone: true })), [['/pt', 1], ['/pb', 1]])
  // An edge that comes and one that goes are of one property here, and nothing of it is lost.
  assert.deepEqual(told(line('border-top-style', 'solid'), line('border-left-style', 'none', { isGone: true }), line('color', 'red', { state: 'hover' })), [['/borderStyle', 2], ['hover/color', 1]])
})

test('a look is read line by line from the page', () => {
  const said = `
    body { color: var(--ink) }
    .box { font-size: 18px; background: var(--glow); border-top-width: 1px; border-top-style: solid }
    .box:hover { color: red; background: var(--tint) }
    .in { font: 14px/1.5 var(--mono) }`
  const [inner, bold] = [dom('p.in'), dom('b')]
  const box = dom('div.box', [inner, bold])
  const root = dom('body', [box])
  const page = pageOf(root, { '/app/src/a.css': said })
  const vars = { '--ink': '#222', '--glow': 'linear-gradient(red, blue)', '--tint': '#eee', '--mono': 'monospace' }
  const inks = new Map([[root, '#111']])
  page.defaultView.getComputedStyle = (one) => ({
    display: one === box ? 'flex' : 'block',
    getPropertyValue: (name) => (name === '--ink' ? (inks.get(one) ?? vars[name]) : name.startsWith('--') ? (vars[name] ?? '') : name === 'color' ? 'rgb(17, 17, 17)' : name === 'line-height' ? '21px' : (PLAIN[name] ?? '')),
  })
  const { cascade } = writtenOn(page, { rules: [], library: null })
  const { box: laid, rest, states, letters } = linesOn(cascade, box)
  assert.deepEqual([laid, letters, rest['font-size'].isSaid, rest['font-weight'].isSaid], ['flex', 'all', true, false])
  // One word that stands for a picture is the picture, and one that stands for a colour is that.
  assert.deepEqual([rest['background-image'].value, rest['background-color'].value], ['var(--glow)', 'rgba(0, 0, 0, 0)'])
  assert.deepEqual(states.hover, { color: 'red', 'background-color': 'var(--tint)' })
  // The name for the colour of the page stands for another one in here.
  assert.deepEqual([rest.color.isSaid, rest.color.value], [false, 'rgb(17, 17, 17)'])
  assert.equal(isMeantHere(cascade.said(box, 'color'), box), false)
  inks.clear()
  assert.equal(linesOn(cascade, box).rest.color.value, 'var(--ink)')
  // Of `font` with a variable in it only the family can be told, the rest is known by the browser alone.
  const its = linesOn(cascade, inner).rest
  assert.deepEqual([its['font-family'].value, its['line-height'].value], ['var(--mono)', '21px'])
})

test('a shadow is no colour, though the browser begins it with one', () => {
  const seen = 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px'
  const card = look({ 'box-shadow': seen }, { states: { hover: { 'box-shadow': 'rgba(0, 0, 0, 0.5) 0px 4px 8px 0px', color: 'rgb(20, 40, 120)' } } })
  const flat = look({ 'box-shadow': 'none' })
  assert.deepEqual(takes(card, flat), [`box-shadow: ${seen}`, 'hover color: #142878', 'hover box-shadow: rgba(0, 0, 0, 0.5) 0px 4px 8px 0px'])
})
