// What keeps the blocks of a row apart. In Flutter that stands in the row itself most often, between two of them: an empty box, `SizedBox(height: 16)`, or a line. A person sees blocks with room
// between them, so the room follows the blocks. Where one goes, the others stay as far apart as they were, and where one comes, it is as far from its neighbours as they are from each other.
import { isLone } from './lone.js'
import { librariesNow } from './module.js'
import { behindIt, mainOf, sizesOf, siteOf, widgetOf } from './room.js'
import { standing } from './standing.js'
import { argOf, bare, countsInUnits, madeIn, numberOf, placesOf, ROOMS, textOf, UNITS } from './values.js'
import { ways } from './ways.js'

/**
 * How many pixels it takes, NaN where only the app knows that, and whether a line is drawn there. Where they grow with the screen, `unit` is what they are counted in: `h` for `16.h`.
 * It `isPicked` when the app has one of several sizes for it, and `from` are other files that say what it is.
 * @typedef {{ size: number, unit: string | null, isLine: boolean, isPicked: boolean, from: import('./libraries.js').Unit[] }} Gap
 */

/** So many names may lead from one to another. */
const DEEP = 12

/** The number that a size is made of: 16 for `16.h`, which grows with the screen, and for `16.verticalSpace`. */
function countIn(node) {
  const e = bare(node)
  if (e?.type === 'Number') return Number(e.value.replace(/_/g, ''))
  return e?.type === 'Member' ? countIn(e.value) : e?.type === 'Call' && e.callee.type === 'Member' ? countIn(e.callee.value) : null
}
/** How many pixels a size is. */
function pixelsIn(node, site) {
  const sizes = sizesOf({ node, site })
  if (!sizes.some(Number.isNaN)) return Math.max(...sizes)
  return numberOf(node, { code: site.unit.code, scope: site.unit, libraries: librariesNow().libraries, way: [], home: site.home }) ?? countIn(node) ?? NaN
}
/** What a size is counted in, wherever the code says that. */
function unitIn(node, site, deep = 0) {
  const e = bare(node)
  if (e?.type === 'Member' && UNITS.has(e.name) && countIn(e.value) !== null) return e.name
  const behind = /^(Name|Member)$/.test(e?.type) && deep < DEEP ? behindIt({ node: e, site }) : null
  return behind?.length === 1 ? unitIn(behind[0].node, behind[0].site, deep + 1) : null
}

/** A line is as thin as this, and takes so much room when nobody says how much. */
const [THIN, USUAL] = [2, 16]
const room = (size, unit = null) => (size === null || size === Infinity ? null : { size, unit, isLine: false, isPicked: false, from: [] })
const line = (size) => ({ size: size ?? USUAL, unit: null, isLine: true, isPicked: false, from: [] })
/** Widgets that keep others apart when there is nothing in them. `told` are the names of all that such a one is told, `size` is what one of them says, and `along` how long it is in its row. */
const KEEPS = {
  SizedBox: ({ how, told, size, along }) => (how === 'square' ? room(size('dimension')) : how === 'shrink' || !told.length ? room(0) : how ? null : room(along())),
  Container: ({ told, along }) => (along() === null ? null : told.every((name) => /^(width|height)$/.test(name)) ? room(along()) : along() <= THIN ? line(along()) : null),
  Gap: ({ first }) => room(first()), MaxGap: ({ first }) => room(first()), SliverGap: ({ first }) => room(first()),
  Divider: ({ size }) => line(size('height')), PopupMenuDivider: ({ size }) => line(size('height')), VerticalDivider: ({ size }) => line(size('width')),
}
/** These only stand around a line, or around such a box. */
const SHELLS = /^(Padding|Center|Align|SizedBox|SliverToBoxAdapter)$/

/**
 * What something in a row is when all that it does is to keep others apart.
 * @param {import('./room.js').Value} value
 * @param {import('./room.js').Axis | null} [axis] the one that the row goes along, if that is known
 * @returns {Gap | null}
 */
export function gapOf({ node, site }, axis = null, deep = 0) {
  if (deep > DEEP) return null
  const e = bare(node)
  const of = (one) => gapOf({ node: one, site }, axis, deep + 1)
  const most = (sizes) => Math.max(...sizes)
  /** Several that stand there one after another, or one of them at a time. */
  const all = (gaps, isAtOnce, from = []) => {
    if (!gaps.length || !gaps.every(Boolean)) return null
    const sizes = gaps.map((gap) => gap.size)
    const unit = gaps.every((gap) => gap.unit === gaps[0].unit) ? gaps[0].unit : null
    return { unit, size: isAtOnce ? sizes.reduce((sum, size) => sum + size) : most(sizes), isLine: gaps.some((gap) => gap.isLine), isPicked: gaps.some((gap) => gap.isPicked) || (!isAtOnce && new Set(sizes).size > 1), from: [...from, ...gaps.flatMap((gap) => gap.from)] }
  }
  switch (e?.type) {
    case 'IfElement': case 'Choice': case 'Maybe': return all(ways(e).map(of), false)
    case 'Spread': return bare(e.value).type === 'List' ? all(bare(e.value).list.map(of), true) : null
    case 'Name': case 'Member': case 'Call': break
    default: return null
  }
  const widget = widgetOf(e, site)
  const held = widget && (argOf(e, 'child') ?? argOf(e, 'sliver'))
  if (held) return SHELLS.test(widget.name) ? of(held.value) : null
  if (widget && Object.hasOwn(KEEPS, widget.name)) {
    let unit = null
    const sizeOf = (arg) => {
      unit ??= arg && unitIn(arg.value, site)
      return arg ? pixelsIn(arg.value, site) : null
    }
    const size = (name) => sizeOf(argOf(e, name))
    const along = () => {
      const sizes = [axis !== 'y' && 'width', axis !== 'x' && 'height'].filter(Boolean).map(size).filter((one) => one !== null)
      return sizes.length ? most(sizes) : null
    }
    const gap = KEEPS[widget.name]({ how: widget.how, told: e.args.list.flatMap((arg) => (arg.name === 'key' ? [] : [arg.name])), size, along, first: () => sizeOf(placesOf(e)[0]) })
    return gap && { ...gap, unit }
  }
  const behind = behindIt({ node: e, site })
  if (behind) return all(behind.map((value) => gapOf(value, axis, deep + 1)), false, behind.map((value) => value.site.unit))
  // What gives a widget for a number is a room of that size: `16.verticalSpace`. Behind `16.h` there is only a number again.
  if (widget || e.type === 'Name' || (e.type === 'Member' && UNITS.has(e.name)) || countIn(e) === null) return null
  return room(countIn(e), e.type === 'Member' && countsInUnits({ libraries: librariesNow().libraries, scope: site.unit }) ? ROOMS[e.name] : null)
}

/** Each thing of these has a place of its own there, or lies over the others, and an empty box is one of them. The pieces of a text are words, one after another. */
const NO_ROW = /^(Stack|IndexedStack|GridView|SliverGrid|PageView|TabBarView|CarouselView|ListWheelScrollView|CupertinoPicker|TableRow|ToggleButtons|RichText|(Selectable|AutoSize)?Text|TextSpan)$/
/** These only stand around what a person sees. */
const AROUND = /^(Expanded|Flexible|Padding|Center|Align|SafeArea|SliverToBoxAdapter|SliverPadding|GestureDetector|InkWell)$/
/** What a block is, whatever only stands around it: those of one kind belong together. @returns {string | null} */
export function kindOfBlock(node) {
  const e = bare(node)
  const inner = e?.type === 'IfElement' ? e.yes : e?.type === 'ForElement' ? e.body : null
  if (inner) return kindOfBlock(inner)
  const made = madeIn(e)
  const held = made && AROUND.test(made.name) ? (argOf(e, 'child') ?? argOf(e, 'sliver')) : null
  return (held && kindOfBlock(held.value)) ?? made?.name ?? (e?.type === 'Call' ? (e.callee.name ?? null) : null)
}

/** What a thing of a list hangs on: `isOpen`, for `if (isOpen) Text('…')`. */
const testOf = (mod, item) => (item.type === 'IfElement' && !item.no ? textOf(mod, item.test) : null)

/** @typedef {{ items: object[], lines: number, size: number, text: string, test: string | null }} Run what stands between two blocks, one thing after another, and what all of it hangs on */
/** @type {Run} */
const NONE = { items: [], lines: 0, size: 0, text: '', test: null }
const isSame = (a, b) => a.text === b.text || (a.lines === b.lines && a.size === b.size)
const isLess = (a, b) => a.lines < b.lines || (a.lines === b.lines && a.size < b.size)
/** Whether two of them can be told apart by how far they keep blocks from each other. A line does that in another way. */
const isAlike = (a, b) => !a.lines === !b.lines && !Number.isNaN(a.size + b.size)
const isMore = (a, b) => isAlike(a, b) && isLess(b, a)

/** @typedef {{ list: object, way: object[], holder: object | null }} Listed a list, all that is around it with the list itself at the end, and the widget that shows it */
/** The list that a block stands in. @returns {Listed} */
export const listedAt = ({ way, listNode, holds }) => ({ list: listNode, way: way.slice(0, way.indexOf(listNode) + 1), holder: holds })

/** A list of the code as a person sees it: blocks, and what keeps them apart. */
export class Spaced {
  #mod
  /** What stands before each of the blocks, and behind the last one. @type {Run[]} */
  #runs
  #runOf
  /**
   * @param {object} mod
   * @param {Listed} listed
   * @param {{ areLines?: boolean, isRuled?: boolean }} [as] whether its lines are blocks like all others, and `isRuled` if that is known from before
   */
  constructor(mod, { list, way, holder }, { areLines = false, isRuled } = {}) {
    this.#mod = mod
    const [site, tag] = [siteOf(way, { unit: mod.unit }), holder?.tag.split('.')[0]]
    const axis = holder && mainOf({ node: holder.node, site: siteOf(holder.way, { unit: mod.unit }) })
    const gaps = new Map(NO_ROW.test(tag) ? [] : list.list.map((item) => [item, gapOf({ node: item, site }, axis)]))
    const isGap = (item) => Boolean(gaps.get(item)) && !(areLines && gaps.get(item).isLine)
    this.#runOf = (items) => {
      const all = items.map((item) => gaps.get(item))
      const tests = new Set(items.map((item) => testOf(mod, item)))
      return { items, lines: all.filter((gap) => gap.isLine).length, size: all.reduce((sum, gap) => sum + gap.size, 0), text: items.map((item) => textOf(mod, item)).join(), test: tests.size === 1 ? [...tests][0] : null }
    }
    const runs = [[]]
    for (const item of list.list) isGap(item) ? runs.at(-1).push(item) : runs.push([])
    this.items = list.list
    this.areLines = areLines
    this.blocks = this.items.filter((item) => !isGap(item))
    this.#runs = runs.map(this.#runOf)
    this.isRuled = isRuled ?? this.#hasLines()
    /** `if (isOpen) ...[SizedBox(height: 8), Text('…')]` stands among others, and what is at its ends keeps it apart from them. */
    this.isInner = way.at(-2)?.type === 'Spread'
  }

  /** Before the how manieth block something comes that is put to this thing, and whether it is put to the earlier one of its neighbours. One that is put to a gap comes to the block on that side of it. */
  #spotAt(goal, side) {
    const nth = this.blocks.indexOf(goal)
    return nth < 0 ? { nth: this.#runs.findIndex(({ items }) => items.includes(goal)), isEarlier: side === 'before' } : { nth: nth + (side === 'after' ? 1 : 0), isEarlier: side === 'after' }
  }
  /** Whether neighbours stand there already. */
  isThere([first, last], goal, side) {
    const { nth } = this.#spotAt(goal, side)
    return nth >= this.blocks.indexOf(first) && nth <= this.blocks.indexOf(last) + 1
  }
  /** Whether something that is put to the room at an end of the list is meant to stand on the outer side of it. */
  isBeyond(goal, side) {
    const { nth } = this.#spotAt(goal, side)
    return !this.blocks.includes(goal) && !this.isRuled && !this.#runBetween(nth) && nth === (side === 'before' ? 0 : this.blocks.length)
  }
  /** What keeps two blocks apart, by the number of the later one, or null where there is nobody on one side of it. */
  #runBetween(nth) {
    const run = this.#runs[nth]
    const isEnd = nth <= 0 || nth >= this.blocks.length
    return run && (!isEnd || (this.isInner && run.items.length)) ? run : null
  }
  /**
   * Whether each block has a line of its own, and one more gets one as well: all have it between them, or all of one kind. A single line between blocks of two kinds is there for something else, and of two
   * texts nobody can tell.
   */
  #hasLines() {
    const runs = this.#runs.slice(1, -1).map(({ lines }, i) => ({ lines, kinds: this.blocks.slice(i, i + 2).map(kindOfBlock) }))
    const alike = runs.filter(({ kinds: [one, next] }) => one !== null && one === next)
    const isMade = (some) => some.length > 0 && some.every(({ lines }) => lines)
    return (isMade(alike) && (alike.length > 1 || !/Text$/.test(alike[0].kinds[0]))) || (isMade(runs) && runs.length > 1)
  }
  /** What of a gap can stand there once more. `isEarlier` is for the room right behind the earlier block. */
  #again(run, isEarlier) {
    if (!run.lines || this.isRuled) return run
    const items = isEarlier ? run.items : run.items.toReversed()
    const own = items.slice(0, items.findIndex((item) => this.#runOf([item]).lines))
    return this.#runOf(isEarlier ? own : own.toReversed())
  }

  /**
   * The room that goes along with neighbours when they leave: the one that they had to those that they belong to. What has kept them apart from others goes on doing that.
   * @returns {Run}
   */
  leaving([first, last]) {
    const [from, to] = [this.blocks.indexOf(first), this.blocks.indexOf(last) + 1]
    if (from < 0) return NONE
    if (to - from === this.blocks.length) return this.isInner ? this.#runOf([...this.#runs[from].items, ...this.#runs[to].items]) : NONE
    const [before, after] = [this.#runBetween(from), this.#runBetween(to)]
    if (!before || !after) return before ?? after ?? NONE
    // `if (isOpen) SizedBox(height: 8), if (isOpen) Text('…')`: these come and go together.
    const [test] = new Set([first, last].map((one) => testOf(this.#mod, one)))
    const own = test === null ? null : [before, after].find((run) => run.test === test)
    if (own) return own
    const [early, late] = [[first, this.blocks[from - 1]], [last, this.blocks[to]]].map(([own, other]) => Boolean(other) && kindOfBlock(own) === kindOfBlock(other))
    return (isAlike(before, after) || early === late ? isLess(after, before) : late) ? after : before
  }

  /**
   * Where a block or a row of them comes to stand, and the room that it gets there.
   * @param {object} goal the thing that it is put to
   * @param {'before' | 'after'} side
   * @param {{ kinds: (string | null)[], own?: Run | null, isCopy?: boolean }} about `kinds` are those of the first and of the last of them, and `own` is the room that they had among these blocks before.
   * Copies have it from what they are made of
   * @returns {{ at: number, before: Run, after: Run }} its number in the list, and what comes along right before and right after it
   */
  arriving(goal, side, { kinds, own: had = null, isCopy = false }) {
    const { nth, isEarlier } = this.#spotAt(goal, side)
    if (this.isBeyond(goal, side)) return { at: side === 'before' ? 0 : this.items.length, before: NONE, after: NONE }
    const [earlier, later] = [this.blocks[nth - 1], this.blocks[nth]]
    const [isKin, isKinLater] = [earlier, later].map((one, i) => Boolean(one && kinds[i]) && kindOfBlock(one) === kinds[i])
    const gap = this.#runBetween(nth)
    // It joins those of its kind, or the one that it is put to. On which side of a line it stands anybody can see.
    const isToEarlier = !gap ? Boolean(earlier) : isKin === isKinLater || gap.lines ? isEarlier : isKin
    const own = had && isCopy ? this.#again(had, isToEarlier) : had
    const there = this.#runBetween(isToEarlier ? nth - 1 : nth + 1)
    const usual = there && this.#again(there, isToEarlier)
    let run
    if (!gap) run = own && (isKin || isKinLater || !usual || !isMore(usual, own)) ? own : (usual ?? NONE)
    else {
      const near = (isToEarlier ? isKin : isKinLater) && !(there && isSame(there, gap)) ? (own ?? usual) : null
      run = near && !isMore(near, gap) ? near : this.#again(gap, isToEarlier)
    }
    if (own?.text === run.text) run = own
    return isToEarlier ? { at: earlier ? this.items.indexOf(earlier) + 1 : 0, before: run, after: NONE } : { at: later ? this.items.indexOf(later) : this.items.length, before: NONE, after: run }
  }
}

/**
 * A row as it is for one of its things: who moves a line sees a block in it, and who moves an empty box means that alone.
 * @param {Gap | null} gap what the thing is
 * @param {{ areLines?: boolean, isRuled?: boolean }} [as]
 * @returns {Spaced | null}
 */
export const spacedFor = (mod, listed, gap, as) => (gap && !gap.isLine ? null : new Spaced(mod, listed, { areLines: Boolean(gap), ...as }))

const steps = new WeakMap()
/** The blocks of a list by their numbers, and what is stepped over when one of them goes to another place. That is no line that stands there only once. */
function stepsIn(mod, listed) {
  const all = new Spaced(mod, listed)
  const row = all.isRuled ? all : new Spaced(mod, listed, { areLines: true })
  return row.blocks.length < row.items.length ? new Map(row.items.map((item) => [item, row.blocks.includes(item) ? { nth: row.blocks.indexOf(item) } : { gap: true }])) : null
}
/**
 * What the editor is told of a block in a list where something keeps the blocks apart.
 * @returns {{ gap: true } | { nth: number } | null} `gap` for what does that, and for the others which of them it is
 */
export function stepOf(mod, one) {
  const element = standing(one)
  const { listNode, whole } = element
  if (!listNode || isLone(mod, element)) return null
  if (!steps.has(listNode)) steps.set(listNode, stepsIn(mod, listedAt(element)))
  return steps.get(listNode)?.get(whole) ?? null
}
