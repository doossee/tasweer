// How far the blocks of a row are apart, as one thing that is told of the whole row: `gap-16`. Flutter has `spacing` for that, but most rows have an empty box between each two of their blocks instead,
// `SizedBox(height: 16)`, and there these are what is read and written. Where not all of them are as large, the look of the row has their sizes one after another: `gap-[8,16,8]`.
import { EditError } from '../errors.js'
import { indentAt, step } from '../layout.js'
import { children } from '../nodes.js'
import { gapOf } from './gaps.js'
import { MARKED, markOf } from './lex.js'
import { listIn } from './lists.js'
import { isBoxed } from './look.js'
import { size } from './measures.js'
import { comesTo, references, wayTo } from './names.js'
import { isFree, saidBy } from './parts.js'
import { elsewhere, isPlain } from './pen.js'
import { mainOf, sideBy, siteOf, widgetOf } from './room.js'
import { cut, indented, insert, isTall, remove, rowOf } from './rows.js'
import { isTold, real } from './told.js'
import { argOf, bare, constAt, countsInUnits, fixedBy, isTaken, madeIn, madeOnce, placesOf, ROOMS, textOf, unfix, valueOf, withShares } from './values.js'
import { ways } from './ways.js'

/**
 * @typedef {import('./parts.js').Dressed & { born?: () => string }} Dressed `born` gives addresses for new boxes, or the page would take one of them for what somebody has chosen there
 * @typedef {import('./room.js').Axis} Axis
 * @typedef {{ item: object, list: object, way: object[] }} Thing something in a list. `way` is all that is around it, with the list itself at the end
 * @typedef {{ text: string, isNot: boolean }} Test what something hangs on: two that say the opposite have the same words
 * What stands in a row, one after another: blocks, empty boxes that keep them apart, and lists of such things. `up` is what it stands in itself, and what has a `test` is there only at times.
 * @typedef {{ sort: 'block', node: object, thing: Thing, isWall: boolean, isMany?: boolean, test?: Test, up?: Unit }} Block `isWall` for lines, and for room that is there for as long as there is some: nobody misses a box beside them.
 * One that `isMany` is a list of its own, `cards` of `...(isOpen ? cards : [])`
 * @typedef {object} Box
 * @property {'box'} sort
 * @property {object} node the box itself, whatever is around it: `gapH8` of `if (isOpen) Center(child: gapH8)`
 * @property {Thing | null} thing null for the one that a list puts between all of its things: there has to be one
 * @property {object | null} sized what says how large it is: the 16 of `SizedBox(height: 16)`, of `verticalSpace(16)` or of `16.verticalSpace`. Null where one name says all of it, `gapH16`
 * @property {string} [unit] what the number is counted in by what is asked of it: `16.verticalSpace` is as high as `16.h`
 * @property {{ node: object, sized: object, uses: () => number }} [shared] what the code around has made for all places that ask for it, `const gap = SizedBox(height: 8)`, and how many of them there are
 * @property {string | null} value that size as a look has it, null when only the app knows
 * @property {boolean} isFree whether it may have another one
 * @property {Test} [test]
 * @property {Unit} [up]
 * @typedef {{ sort: 'list' | 'wrap' | 'ways', units: Unit[], thing: Thing | null, isLoop?: boolean, test?: Test, up?: Unit }} Nest a list that is written out, something that only stands around another one, or two of which there is one at a time
 * @typedef {Block | Box | Nest} Unit
 * What is between two blocks that are neighbours. Before the first block there is none, and none behind the last.
 * @typedef {{ earlier: Block | null, boxes: Box[], later: Block | null, isAgain: boolean }} Between `isAgain` when a loop goes from its end to its beginning
 * @typedef {{ before?: string, first?: string, last?: string, after?: string }} Fresh the sizes of new boxes beside something, `first` and `last` for those that hang on the same condition as that
 */

// --- What stands in a row ---------------------------------------------------------------------------------------------------------

/** What a list puts between all of its things: `separatorBuilder: (context, index) => SizedBox(height: 8)`. */
function separatorOf(row) {
  const make = bare(argOf(row, 'separatorBuilder')?.value)
  return make?.type === 'Function' ? comesTo(make.body) : null
}
/** The list of what a row shows, where the code has it written out. */
function listOf(row) {
  const told = argOf(row, 'children') ?? argOf(row, 'slivers')
  const delegate = madeIn(argOf(row, 'delegate')?.value)
  return told ? listIn(told.value) : delegate?.name === 'SliverChildListDelegate' ? listIn(placesOf(delegate.call)[0]?.value) : null
}
/** The list that stands there for each of some things: `items.expand((item) => [Card(item), SizedBox(height: 8)])`. */
function eachIn(e) {
  const name = e?.type === 'Call' && e.callee.type === 'Member' ? e.callee.name : ''
  if (name === 'toList') return eachIn(bare(e.callee.value))
  const make = name.startsWith('expand') ? bare(placesOf(e)[0]?.value) : null
  const made = make?.type === 'Function' ? bare(comesTo(make.body)) : null
  return made?.type === 'List' ? made : null
}

/** @returns {Test} */
function testOf(at, { test, shape, yes }) {
  if (shape) return { text: at.code.slice(test.start, yes.start), isNot: false }
  let [e, isNot] = [bare(test), false]
  for (; e.type === 'Unary' && e.sign === '!'; e = bare(e.value)) isNot = !isNot
  const isOther = e.type === 'Binary' && e.sign === '!='
  return { text: isOther ? `${textOf(at, e.left)} == ${textOf(at, e.right)}` : textOf(at, e), isNot: isNot !== isOther }
}

/** The number that something is asked of: the 16 of `16.verticalSpace`. */
function rootOf(node) {
  const e = bare(node)
  return e?.type === 'Number' ? e : e?.type === 'Member' ? rootOf(e.value) : e?.type === 'Call' && e.callee.type === 'Member' ? rootOf(e.callee.value) : null
}
const roomOf = (core, sized, at) => (core.type === 'Member' && bare(core.value) === sized && countsInUnits(at) ? ROOMS[core.name] : undefined)
/** A size the way it is written there, or null where it cannot be said so: `24.h` is the 24 of `24.verticalSpace`, and `24.w` is nothing there. */
const writtenIn = ({ unit }, value) => (!unit || value === '0' ? value : value.endsWith(`.${unit}`) ? value.slice(0, -unit.length - 1) : null)
/** No box is as large as this. */
const PROBE = 98_765
/** What says how large a box is. A function or a widget of the app may do anything with what it is told, so it is told something else, and the box has to follow. */
function sizedIn(e, axis, site, known) {
  if (e.type !== 'Call') return rootOf(e)
  const call = known(e)
  const told = (arg) => ({ ...call, args: { ...call.args, list: call.args.list.map((one) => (one === arg ? { ...arg, value: { type: 'Number', value: String(PROBE) } } : one)) } })
  const own = call.args.list.filter((arg) => arg.name !== 'key' && gapOf({ node: told(arg), site }, axis)?.size === PROBE)
  return own.length ? (own.length === 1 ? own[0].value : null) : rootOf(e)
}
/** A box without what only stands around it there. */
function coreOf(node) {
  const e = bare(node)
  const held = e.type === 'IfElement' ? e.yes : e.type === 'Call' ? (argOf(e, 'child') ?? argOf(e, 'sliver'))?.value : null
  return held ? coreOf(held) : e
}
/** What a name stands for that the code around has made once, if it is a box that is told its size there. */
function sharedAs(name, at, sizedOf) {
  const made = madeOnce(name, at)
  const node = bare(made?.node)
  const sized = node?.type === 'Call' ? sizedOf(node) : null
  return sized && { node, sized, uses: () => [...children(made.way.at(-1))].flatMap(references).filter((one) => one.name === name).length }
}
const round = (n) => String(Math.round(n * 1000) / 1000)

const isNested = (node) => node?.type === 'Spread' || (node?.type === 'IfElement' && ways(node).some(isNested))
/** Room that is there for as long as there is some: `Spacer()`, `Expanded(child: SizedBox())`. */
export function isLoose(node, site, axis = null) {
  const e = bare(node.type === 'IfElement' ? node.yes : node)
  const name = e.type === 'Call' ? widgetOf(e, site)?.name : null
  if (name !== 'Expanded' && name !== 'Flexible') return name === 'Spacer'
  const held = argOf(e, 'child')?.value
  return !held || Boolean(gapOf({ node: held, site }, axis))
}

/** Reads what stands in the row that a widget is. @param {Dressed} d @returns {{ row: Unit, hasBoxes: boolean }} */
function unitsIn(d, node, axis, site) {
  let hasBoxes = false
  /** @returns {Box} */
  const boxOf = (one, way, gap, thing) => {
    hasBoxes = true
    d.reads?.(gap.from)
    const core = coreOf(one)
    const sized = sizedIn(core, axis, site, d.known)
    const here = { ...d, at: { ...d.at, way: [...way, ...wayTo(one, core)] } }
    const unit = sized ? roomOf(core, sized, here.at) : undefined
    const said = sized ? size.read(sized, here) : gap.isPicked || Number.isNaN(gap.size) ? null : round(gap.size) + (gap.unit ? `.${gap.unit}` : '')
    const value = unit && Number(said) ? `${said}.${unit}` : said
    const shared = core.type === 'Name' ? sharedAs(core.name, here.at, (e) => sizedIn(e, axis, site, d.known)) : null
    // `if (isOpen) SizedBox(height: 4) else Card()` is a box only at times.
    return { sort: 'box', node: core, thing, sized, value, ...(unit && { unit }), ...(shared && { shared }), isFree: !gap.isPicked && !one.no && (sized ? value !== null || isFree(sized, here) : isPlain(core, here.at)) }
  }
  /** @returns {Nest} */
  const nest = (sort, units, thing, more) => {
    const unit = { sort, units, thing, ...more }
    for (const one of units) one.up = unit
    return unit
  }
  const within = (unit, thing, more) => (unit.test || unit.sort === 'ways' ? nest('wrap', [unit], thing, more) : Object.assign(unit, more))
  /** @param {object} one a thing of a list, or what it comes to at times @param {object[]} way all that is around it @returns {Unit} */
  const unitOf = (one, thing, way) => {
    const inner = [...way, one]
    if (one.type === 'Spread') return spread(one.value, thing, inner)
    if (one.type === 'ForElement' && isNested(one.body)) return within(unitOf(one.body, thing, inner), thing, { isLoop: true })
    const test = one.type === 'IfElement' ? testOf(d.at, one) : null
    if (isNested(one)) return one.no ? nest('ways', [one.yes, one.no].map((it) => unitOf(it, thing, inner)), thing, { test }) : within(unitOf(one.yes, thing, inner), thing, { test })
    const gap = gapOf({ node: one, site }, axis)
    const atTimes = test && !one.no ? { test } : null
    if (gap && !gap.isLine) return { ...boxOf(one, way, gap, thing), ...atTimes }
    return { sort: 'block', node: atTimes ? one.yes : one, thing, isWall: Boolean(gap) || isLoose(one, site, axis), ...atTimes }
  }
  const spread = (value, thing, way) => {
    const e = bare(value)
    const to = (inner) => [...way, ...wayTo(value, inner)]
    if (e.type === 'List') return each(e, thing, to(e))
    if (e.type === 'Choice') return nest('ways', [e.yes, e.no].map((one) => spread(one, thing, to(e))), thing, { test: testOf(d.at, e) })
    const made = eachIn(e)
    if (made) return Object.assign(each(made, thing, to(made)), { isLoop: true })
    return { sort: 'block', thing, isWall: false, ...(way.at(-1).value === value ? { node: way.at(-1) } : { node: value, isMany: true }) }
  }
  const each = (list, thing, way) => nest('list', list.list.map((item) => unitOf(item, { item, list, way }, way)), thing)

  const around = d.at.way.slice(0, -1)
  const between = separatorOf(node)
  const gap = between && gapOf({ node: between, site }, axis)
  if (gap && !gap.isLine) return { row: boxOf(between, [...around, ...wayTo(node, between).slice(0, -1)], gap, null), hasBoxes }
  const list = listOf(node)
  return { row: list ? each(list, null, [...around, ...wayTo(node, list)]) : nest('list', [], null), hasBoxes }
}

/**
 * What is between the blocks of a row, one after another.
 * @param {Unit} row
 * @param {((test: Test) => boolean) | null} [holds] which conditions do. Without that all is there that there may be, and of two ways both are
 * @param {Map<Unit, Fresh>} [fresh]
 * @returns {Between[]}
 */
function runsIn(row, holds = null, fresh = new Map()) {
  const runs = []
  let open = [{ earlier: null, boxes: [] }]
  let isAgain = false
  const add = (box) => (open = open.map((run) => ({ ...run, boxes: [...run.boxes, box] })))
  const addNew = (value) => value !== undefined && add({ sort: 'box', isNew: true, value })
  const enter = (unit) => {
    if (unit.sort === 'box') return void add(unit)
    if (unit.sort === 'block') {
      runs.push(...open.map((run) => ({ ...run, later: unit, isAgain })))
      open = [{ earlier: unit, boxes: [] }]
    } else if (unit.sort === 'ways') {
      const from = open
      const taken = holds ? [unit.units[holds(unit.test) ? 0 : 1]] : unit.units
      open = taken.flatMap((way) => {
        open = from
        visit(way)
        return open
      })
    } else {
      unit.units.forEach(visit)
      if (!unit.isLoop) return
      const was = isAgain
      isAgain = true
      unit.units.forEach(visit)
      isAgain = was
    }
  }
  const visit = (unit) => {
    const { before, first, last, after } = fresh.get(unit) ?? {}
    addNew(before)
    if (!unit.test || unit.sort === 'ways' || !holds || holds(unit.test)) {
      addNew(first)
      enter(unit)
      addNew(last)
    }
    addNew(after)
  }
  visit(row)
  return [...runs, ...open.map((run) => ({ ...run, later: null, isAgain }))]
}

const isSame = (a, b) => a.length === b.length && a.every((box, i) => box === b[i])
const read = new WeakMap()
/**
 * A row by its gaps. What stands beside a line, or beside room that is as large as it can be, is a gap only where there is a box.
 * @param {Dressed} d
 * @returns {{ row: Unit, gaps: Between[], hasBoxes: boolean, axis: Axis, site: import('./room.js').Site }}
 */
function rowIn(d) {
  if (!read.has(d)) {
    const node = real(d.call)
    const site = siteOf(d.at.way, { unit: d.at.scope, abroad: d.at.abroad })
    const axis = mainOf({ node, site }) ?? 'y'
    const { row, hasBoxes } = unitsIn(d, node, axis, site)
    const gaps = row.sort === 'box' ? [{ earlier: null, boxes: [row], later: null, isAgain: false }] : []
    if (!gaps.length) {
      for (const run of runsIn(row)) {
        const { earlier, boxes, later, isAgain } = run
        if (!earlier || !later || (!boxes.length && (isAgain || earlier.isWall || later.isWall))) continue
        if (!gaps.some((gap) => (boxes.length ? isSame(gap.boxes, boxes) : !gap.boxes.length && gap.later === later))) gaps.push(run)
      }
    }
    read.set(d, { row, gaps, hasBoxes, axis, site })
  }
  return read.get(d)
}

// --- What the row looks like ------------------------------------------------------------------------------------------------------

const COUNT = /^(-?[\d.]*\d)(\.[a-z]\w*)?$/
/** Several boxes one after another are as large as all of them together. */
function sumOf(boxes) {
  if (boxes.length === 1) return boxes[0].value
  const parts = boxes.map(({ value }) => value?.match(COUNT))
  const units = [...new Set(parts.map((part) => part?.[2] ?? ''))]
  return parts.every(Boolean) && units.length < 2 ? round(parts.reduce((sum, [, n]) => sum + Number(n), 0)) + (units[0] ?? '') : null
}
/** Whether empty boxes keep the blocks of a row apart. @param {Dressed} d */
export const isApart = (d) => rowIn(d).hasBoxes
/** What the code has between each two blocks, one thing of a list for each gap, and null where there is none or more of them. @param {Dressed} d @returns {(object | null)[]} */
export const thingsIn = (d) => rowIn(d).gaps.map(({ boxes }) => (boxes.length === 1 ? (boxes[0].thing?.item ?? null) : null))
/** Widgets that may have nothing in them. */
const HOLLOW = /^(SizedBox|Gap|MaxGap|SliverGap|Container|Padding|Center|Align|SliverToBoxAdapter)\b/
/**
 * What the page has to know of a widget to show how far others are apart.
 * @returns {{ gap?: true, apart?: true }} `gap` for one that only keeps others apart, and `apart` for a row that has such ones between its blocks. A line is a thing of its own: there is something to see
 */
export function apartBy(mod, { tag, node, way, look }) {
  const gap = HOLLOW.test(tag) ? gapOf({ node, site: siteOf(way, { unit: mod.unit }) }) : null
  if (gap) return gap.isLine ? {} : { gap: true }
  return look && isBoxed(look) ? { apart: true } : {}
}
/** How many pixels a size is, or its name where nobody knows that here. */
const pixelsOf = (value, { sizes }) => (Number.isNaN(Number(value)) ? (sizes?.get(value) ?? value) : Number(value))

/** All things in such a list are as long as one of them is, also the empty ones. */
const EXTENTS = ['itemExtent', 'itemExtentBuilder', 'prototypeItem']
/**
 * @param {Dressed} d
 * @param {boolean} isNew whether boxes may be put there where the row has none yet
 * @returns {import('./parts.js').Read | null} null for a row without such boxes
 */
export function readGaps(d, isNew) {
  const { gaps, hasBoxes } = rowIn(d)
  if (!hasBoxes) return isNew && gaps.length && !EXTENTS.some((name) => argOf(d.call, name)) ? { classes: [], can: ['gap'] } : null
  if (!gaps.length) return { classes: [], can: [] }
  const values = gaps.map(({ boxes }) => sumOf(boxes))
  const count = (value) => values.filter((one) => one === value).length
  const isEven = new Set(values.map((value) => value && pixelsOf(value, d))).size === 1
  const said = isEven ? values.toSorted((a, b) => count(b) - count(a))[0] : `[${values.join(',')}]`
  return saidBy(['gap'], values.includes(null) ? [] : [`gap-${said}`], gaps.every(({ boxes }) => boxes.every((box) => box.isFree)))
}

// --- What has to be done for another look -----------------------------------------------------------------------------------------

/** How large each gap is to be. */
function wantedOf(util, gaps) {
  const said = util?.slice('gap-'.length) ?? '0'
  const [, list] = said.match(/^\[([^\]]*,[^\]]*)\]$/) ?? []
  if (!list) return gaps.map(() => said.replace(/^\[(-?[\d.]+)(px)?\]$/, '$1'))
  const wanted = list.split(',').map((one) => one.replace(/px$/, ''))
  if (wanted.length !== gaps.length)
    throw new EditError(gaps.length > 1 ? `Промежутков между блоками здесь ${gaps.length}, а размеров задано ${wanted.length}. Напишите один размер для всех или по одному на каждый.` : `Промежуток между блоками здесь один, а размеров задано ${wanted.length}. Напишите один размер.`)
  return wanted
}

/** So many conditions may stand in a row for all that comes out of them to be looked at. */
const MANY = 5
/** What may hold together of all that the things in a row hang on. @returns {((test: Test) => boolean)[]} */
function statesOf(row) {
  const texts = new Set()
  const visit = (unit) => {
    if (unit.test) texts.add(unit.test.text)
    unit.units?.forEach(visit)
  }
  visit(row)
  const all = [...texts]
  const some = all.length > MANY ? [all, [], ...all.flatMap((text) => [[text], all.filter((one) => one !== text)])] : all.reduce((sets, text) => sets.flatMap((set) => [set, [...set, text]]), [[]])
  return some.map((held) => ({ text, isNot }) => held.includes(text) !== isNot)
}
/** How many conditions something hangs on. */
const depthOf = (unit) => (unit ? (unit.test ? 1 : 0) + depthOf(unit.up) : 0)
const isIn = (unit, one) => Boolean(one) && (one === unit || isIn(unit, one.up))

/**
 * How large each box of a row has to be, and where there have to be new ones. What stands there only at times takes the room beside it along, so of all the places for a new box it gets the one where
 * the fewest gaps are wrong, whatever holds of the conditions.
 * @param {Dressed} d
 * @param {string[]} wanted
 * @returns {{ sizes: Map<Box, string>, fresh: Map<Unit, Fresh> }}
 */
function planOf(d, wanted) {
  const { row, gaps } = rowIn(d)
  const names = []
  const lengthOf = (value) => {
    const n = pixelsOf(value, d)
    if (typeof n === 'number') return n
    const [, count] = value?.match(COUNT) ?? []
    if (count) return Number(count)
    // Nobody can tell how large it is, but it is as large as itself.
    if (!names.includes(value)) names.push(value)
    return 1e6 * (names.indexOf(value) + 1)
  }
  const sizes = new Map()
  const sum = (boxes, of = (box) => sizes.get(box) ?? box.value) => boxes.reduce((all, box) => all + lengthOf(of(box)), 0)
  for (const [i, { boxes }] of [...gaps.entries()].sort(([, a], [, b]) => a.boxes.length - b.boxes.length)) {
    const own = boxes.filter((box) => !sizes.has(box))
    const others = boxes.filter((box) => sizes.has(box))
    if (sumOf(boxes) === wanted[i] && others.every((box) => sizes.get(box) === box.value)) {
      for (const box of own) sizes.set(box, box.value)
      continue
    }
    const rest = lengthOf(wanted[i]) - sum(others)
    if (boxes.length && (rest < 0 || (rest && !own.length))) throw elsewhere()
    // One of them gets the size, best one that is always there, and the others go.
    own.toSorted((a, b) => depthOf(a) - depthOf(b)).forEach((box, n) => sizes.set(box, n ? '0' : others.length ? round(rest) : wanted[i]))
  }

  /** @type {Map<Unit, Fresh>} */
  let fresh = new Map()
  const isAll = new Set(wanted).size === 1
  const goalOf = ({ earlier, boxes, later, isAgain }) => {
    const own = boxes.filter((box) => !box.isNew)
    if (!earlier || !later || (!own.length && (isAgain || earlier.isWall || later.isWall))) return sum(own)
    const nth = isAll ? 0 : gaps.findIndex((gap) => (own.length ? isSame(gap.boxes, own) : gap.earlier === earlier && gap.later === later))
    return nth < 0 ? sum(own, (box) => box.value) : lengthOf(wanted[nth])
  }
  const isWrong = (run) => Math.abs(sum(run.boxes) - goalOf(run)) > 0.01
  const states = gaps.some(({ boxes }) => !boxes.length) ? statesOf(row) : []
  const wrongWith = (some) => states.reduce((n, holds) => n + runsIn(row, holds, some).filter(isWrong).length, 0)
  gaps.forEach(({ earlier, boxes, later }, i) => {
    if (boxes.length || !lengthOf(wanted[i])) return
    // One that is there for the gap before may do for this one too.
    if (runsIn(row, null, fresh).some((run) => run.earlier === earlier && run.later === later && run.boxes.length)) return
    const places = []
    const climb = (from, to, outside, inside) => {
      for (let unit = from; !isIn(unit, to); unit = unit.up) {
        if (unit.up.sort === 'list') places.push([unit, outside])
        if (unit.sort === 'block' && (unit.test || unit.up.sort !== 'list')) places.push([unit, inside])
      }
    }
    climb(later, earlier, 'before', 'first')
    climb(earlier, later, 'after', 'last')
    const tries = places.map(([unit, side]) => new Map(fresh).set(unit, { ...fresh.get(unit), [side]: wanted[i] }))
    const wrong = tries.map(wrongWith)
    fresh = tries[wrong.indexOf(Math.min(...wrong))]
  })
  return { sizes, fresh }
}

// --- Doing it ---------------------------------------------------------------------------------------------------------------------

/** What stands beside a name and is as large as is wanted: `gapH8` for `gapH16`, `Gaps.h8` for `Gaps.h16`. @returns {string | null} */
function besideOf(node, value, d) {
  const { libraries, scope, way } = d.at
  const [, count, unit = ''] = String(pixelsOf(value, d)).match(COUNT) ?? []
  const { axis, site } = rowIn(d)
  const isCall = node.type === 'Call'
  if (!count || (isCall && node.args.list.length)) return null
  const called = isCall ? node.callee : node
  const [home, name] = called.type === 'Member' && called.value.type === 'Name' ? [called.value.name, called.name] : [null, called.name]
  const thing = name ? libraries.find(scope, home ?? name) : null
  if (!thing || (home && !thing.fixed?.has(name))) return null
  // The sizes themselves may stand there as well, `static double four = 4.r;`.
  const isSize = ({ kind }) => /^(double|int|num)$/.test(kind?.name)
  const names = home ? [...thing.fixed].flatMap(([key, one]) => (isSize(one) ? [] : [key])) : [...thing.unit.things].flatMap(([key, one]) => (one.sort === thing.sort && !isSize(one) && libraries.find(scope, key) === one && !isTaken(key, way) ? [key] : []))
  /** How much of its name another one has. */
  const alike = (key) => [...key].findIndex((letter, i) => letter !== name[i]) >>> 0
  const texts = names.toSorted((a, b) => alike(b) - alike(a) || a.length - b.length).map((key) => `${home ? `${home}.` : ''}${key}${isCall ? '()' : ''}`)
  return (
    texts.find((text) => {
      const gap = gapOf({ node: valueOf(text).node, site }, axis)
      return gap && !gap.isLine && !gap.isPicked && Math.abs(gap.size - count) < 0.01 && (gap.unit ? `.${gap.unit}` : '') === unit
    }) ?? null
  )
}

/** Whether a widget or a function is told one thing only, so that another one can be made in the same way: `SizedBox(height: 16)`, `verticalSpace(16)`, `16.verticalSpace`. */
function isBareBox(node, sized) {
  const e = bare(node)
  if (e === sized) return true
  if (e.type === 'Member') return isBareBox(e.value, sized)
  if (e.type !== 'Call') return false
  const [arg, ...others] = e.args.list
  return arg ? !others.length && isBareBox(arg.value, sized) : e.callee.type === 'Member' && isBareBox(e.callee.value, sized)
}
const unmarked = (code) => code.replace(MARKED, '')
/** These take any size. What the app makes itself may only do with a whole number, and what is asked of a number only with one that is written out. */
const ANY = /^(SizedBox|Container|Gap|MaxGap|SliverGap)$/
function takes(box, value) {
  const [{ node, unit }, said] = [box, writtenIn(box, value)]
  return said !== null && (ANY.test(madeIn(node)?.name) || /^\d+$/.test(said) || (unit ? /^[\d.]+$/.test(said) : node.type === 'Call' && node.args.list.length > 0 && !/^[\d.]+$/.test(said)))
}

/** The code of a box that is so large, made in the way of another one. @param {string} value @param {Box} [like] */
function codeOf(value, like, { mod }, d) {
  if (like?.sized && takes(like, value)) {
    const { node, sized } = like
    return unmarked(mod.code.slice(node.start + constAt(mod.code, node).length, sized.start) + size.write(writtenIn(like, value)).text + mod.code.slice(sized.end, node.end))
  }
  if (like && !like.sized && like.value === value) return unmarked(textOf(mod, like.node))
  return (like && !like.sized && besideOf(like.node, value, d)) || `SizedBox(${sideBy(rowIn(d).axis)}: ${size.write(value).text})`
}

/** A new box has an address of its own, or the page would take it for what somebody has chosen there. */
const bornIn = (text, d) => (d.born && widgetOf(valueOf(text).node, rowIn(d).site) ? text.replace(/^[\w.]+(?=\()/, (name) => name + markOf(d.born())) : text)

/** Puts new boxes in: all that only stand beside something, or one that needs a list for itself and that. */
function putIn(pen, d, fresh, like) {
  const { s, mod } = pen
  let loose = null
  /** @returns {string | null} null for one that has to wait until the code has been read again */
  const made = (value, list, way) => {
    const text = codeOf(value, like, pen, d)
    const isConst = pen.isOnce(text)
    const told = pen.said(bornIn(text, d), way, like?.sized)
    if (!isConst && fixedBy(way)) {
      if (loose && loose !== list) return null
      if (!loose) unfix(s, mod, [...way, { type: 'New' }])
      loose = list
    }
    return pen.worded({ text: told, isConst }, way)
  }
  const inside = [...fresh].find(([, { first, last }]) => first ?? last)
  if (inside) {
    const [{ node, thing, isMany }, { first, last }] = inside
    const { item, list, way } = thing
    const [before, after] = [first, last].map((value) => (value === undefined ? [] : [made(value, list, [...way, item])]))
    const things = [...before, isMany ? `...${cut(mod, node)}` : cut(mod, node), ...after]
    const dots = isMany ? '' : '...'
    // The list begins in the line of its condition, also where the block had one of its own.
    const [blank] = mod.code.slice(0, node.start).match(/[ \t]*\r?\n\s*$/) ?? ['']
    const from = node.start - (mod.notes.some(({ e }) => e === node.start - blank.length) ? 0 : blank.length)
    const indent = indentAt(mod.code, from)
    const inner = indent + step(mod.code)
    const isLong = isTall(mod, rowOf(list)) || things.some((one) => one.includes('\n'))
    return void s.overwrite(from, node.end, (from < node.start ? ' ' : '') + (isLong ? `${dots}[\n${things.map((one) => `${inner}${indented(one, inner)},\n`).join('')}${indent}]` : `${dots}[${things.join(', ')}]`))
  }
  for (const [{ thing }, { before, after }] of fresh) {
    const { item, list, way } = thing
    const at = list.list.indexOf(item)
    for (const [value, nth] of [[before, at], [after, at + 1]]) {
      const text = value === undefined ? null : made(value, list, way)
      if (text) insert(s, mod, rowOf(list), nth, text)
    }
  }
}

/** Takes boxes out. A list with nothing left in it goes with them. */
function takeOut({ s, mod }, gone) {
  /** @type {Map<object, { items: object[], way: object[] }>} */
  const lists = new Map()
  const drop = ({ item, list, way }) => {
    if (!lists.has(list)) lists.set(list, { items: [], way })
    const { items } = lists.get(list)
    items.push(item)
    const at = way.findLastIndex((node, i) => node.type === 'List' && i < way.length - 1)
    if (items.length < list.list.length || at < 0 || way[at + 1].no) return
    lists.delete(list)
    drop({ item: way[at + 1], list: way[at], way: way.slice(0, at + 1) })
  }
  gone.forEach((box) => drop(box.thing))
  for (const [list, { items }] of lists) remove(s, mod, rowOf(list), ...items)
}

/**
 * Writes how far the blocks of a row are apart.
 * @param {import('./pen.js').Pen} pen
 * @param {Dressed} d
 * @param {string | undefined} util the class that says it, if there is one
 */
export function writeGaps(pen, d, util) {
  const { gaps } = rowIn(d)
  const { sizes, fresh } = planOf(d, wantedOf(util, gaps))
  const boxes = [...new Set(gaps.flatMap((gap) => gap.boxes))]
  // New ones come first: so there are as many gaps as before when the code has been read again.
  if (fresh.size) {
    putIn(pen, d, fresh, boxes.find(({ node, sized }) => (sized ? !isTold(sized) && isBareBox(node, sized) : /^(Name|Member|Call)$/.test(node.type))))
    return pen.more()
  }
  const isGone = (box) => Boolean(box.thing) && Number(sizes.get(box)) === 0
  const changed = boxes.filter((box) => sizes.get(box) !== box.value)
  const others = changed.filter((box) => !isGone(box))
  const tops = new Set()
  let isLeft = others.length > 0 && others.length < changed.length
  for (const box of others) {
    const value = sizes.get(box)
    // What only these boxes ask for is said anew where it is made.
    const alike = box.shared ? others.filter((one) => one.shared?.sized === box.shared.sized) : []
    // That may be a place where the code does not know the screen, and the size is a share of it.
    const isSaid = () => withShares(size.write(value).text, { ...d.at, way: pen.wayTo(box.shared.sized) }, box.shared.sized) !== null
    const told = alike.length && alike.length === box.shared.uses() && alike.every((one) => sizes.get(one) === value) && isSaid() ? box.shared : box
    if (told === box.shared && takes(told, value) && alike[0] !== box) continue
    const isInside = told.sized && takes(told, value)
    const goal = isInside ? told.sized : box.node
    const text = isInside ? null : codeOf(value, box.sized ? undefined : box, pen, d)
    const written = isInside ? size.write(writtenIn(told, value)) : { text: bornIn(text, d), isConst: pen.isOnce(text) }
    // What is made once for the whole app is taken apart for one box at a time.
    const top = pen.settled(written).isConst ? null : fixedBy(pen.wayTo(goal))
    if (top && tops.has(top)) isLeft = true
    else pen.swap(goal, written)
    tops.add(top)
  }
  if (isLeft) pen.more()
  else if (!others.length) takeOut(pen, changed)
}
