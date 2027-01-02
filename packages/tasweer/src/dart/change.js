// Applies one edit to a file of Dart, the way render.js does it with JSX.
import MagicString from 'magic-string'
import { EditError } from '../errors.js'
import { bornId, missing, placeOf } from '../ids.js'
import { indentAt } from '../layout.js'
import { setPhrase } from '../locales.js'
import { children } from '../nodes.js'
import { addressed, bring, broughtBy, copiesOf, follow, readLines, sourceWith, withoutThese, withoutUnasked } from './along.js'
import { brokenBy, isComparing } from './asserts.js'
import { givenBy } from './built.js'
import { contextFor } from './context.js'
import { checkEnds } from './endless.js'
import { inForm, isMany, NOTHING, shownIn } from './forms.js'
import { gapOf, kindOfBlock, listedAt, spacedFor } from './gaps.js'
import { handContext } from './hand.js'
import { iconNamed, isFixedIcon, placeFor, setBy, widgetFor, widgetOf } from './icons.js'
import { addImports, isFromFar, lackOf, nameConstants, stringOf } from './imports.js'
import { MARKED, markOf, written } from './lex.js'
import { OF_FLUTTER, unitOf } from './libraries.js'
import { listIn, roomsIn } from './lists.js'
import { isLone, isPicking, isSideways } from './lone.js'
import { redress } from './look.js'
import { CONTENT, librariesNow, parseDart } from './module.js'
import { freeNames, references, renames } from './names.js'
import { calledOn, isTyped, narrowAt, narrowIn, thingIn, widen } from './narrow.js'
import { withOwn } from './own.js'
import { isLed, withPairs } from './pairs.js'
import { Pen } from './pen.js'
import { repicture } from './pictures.js'
import { reach, wayToPlace } from './reach.js'
import { KIND, kindsOf, tellWithin, turn, withinOf } from './ready.js'
import { refont } from './refont.js'
import { reround } from './reround.js'
import { reshell } from './reshell.js'
import { restyle } from './restyle.js'
import { mainOf, sideBy, siteOf } from './room.js'
import { bared, insert, isTall, indented, noteOf, remove, rowOf, startOf } from './rows.js'
import { inCode, joined, joinedLook, movesAs } from './shells.js'
import { isLoose } from './spacing.js'
import { isPiece, isSpan } from './spans.js'
import { spotFor } from './spots.js'
import { homeFor, named, withRoom } from './stand.js'
import { standing } from './standing.js'
import { copyOf, inSteps, pieceOf } from './steps.js'
import { unsure } from './sure.js'
import { tint } from './tint.js'
import { addTwin, swapTo } from './twin.js'
import { counted, countsOf, habitOf, sizedAs } from './units.js'
import { argOf, bare, canBeConst, constAt, constsIn, fixedBy, fixPoints, hasUnsaid, isCounted, isUsual, madeIn, placesOf, saysConst, textOf, unfix, unready, unseen, valueOf } from './values.js'
import { topOf, ways } from './ways.js'

/**
 * A block on its way to a place.
 * @typedef {object} Block
 * @property {boolean} isConst whether it can stand where everything is made once for the whole app
 * @property {(isFixed: boolean, form?: import('./forms.js').Form) => string} code what is written in a place that is `isFixed`, or that is not, with the first line at the margin
 * @property {string} [note] what stands at the end of its line
 * @property {string | null} name the class that it is of, where it is one widget
 * @property {boolean} [isSliver] a part of a page that scrolls, and not a widget like others
 * @property {boolean} [isPiece] a part of a text, and no widget at all
 * @property {boolean} [isMany] only a list can hold it
 * @property {(place: import('./narrow.js').Narrow) => boolean} [isFit] whether it is what a place asks for that not every widget can stand in
 * @property {import('./gaps.js').Gap | null} [gap] set where all that it does is to keep others apart
 * @property {(string | null)[]} [kinds] what it is, whatever only stands around it, and for a row of neighbours what the first and the last of them are
 * @property {{ code: (isFixed: boolean) => string, note: string }[]} [things] all that goes together, where that is more than one thing
 * @property {string[]} [apart] widgets that a function gives with something around them that has no meaning in the other place, by their ids
 * @property {{ run: import('./gaps.js').Run, things?: { code: Block['code'], note: string }[], as: { areLines: boolean, isRuled: boolean } }} [own] the room that it had among the same blocks, with
 * the `things` of it when they come along, and `as` what these blocks have been then
 */

function need(mod, id) {
  const found = mod.elements.get(id)
  if (!found) throw missing(id)
  return found
}

/** The block as it stands among other blocks, where it has a place of its own. */
function movable(mod, id) {
  const element = standing(need(mod, id))
  if (isPiece(element) && !element.list) throw new EditError('Этот фрагмент текста собирается в коде, отдельно его не взять.')
  if (!element.list || element.page) throw new EditError('Это основа страницы или компонента, отдельно её не взять.')
  if (!element.whole) throw new EditError(element.loop ? 'Этот блок повторяется из списка в коде.' : 'Этот блок собирается в коде, отдельно его не взять.')
  return element
}
/** Which widget of a block is told something: the block itself, or what is around it where only that knows such a thing. */
function toldIn(mod, { id, name, joined: isWhole }) {
  const element = need(mod, id)
  const { core, members } = joined(mod, element)
  const knows = (one) => one.told.some((t) => t.name === name) || (name === KIND && kindsOf(one)) || withinOf(one, name)
  return (isWhole && core === element && members.findLast(knows)) || element
}
/** What is around a block, without the block. */
const above = (way, node) => way.slice(0, way.indexOf(node))
const isFlex = (tag) => /^(Row|Column|Flex)$/.test(tag)
/** Along which axis a row or a column goes. */
const mainBy = (tag) => (tag === 'Row' ? 'x' : 'y')
const isSliver = ({ tag, thing }) => tag.startsWith('Sliver') || Boolean(thing.parent && librariesNow().isSliver?.(thing))

const holderOf = (mod, element) => mod.elements.get(standing(element).parent) ?? null
/** What a thing in a file does when it only keeps others apart. Who moves a `Spacer` means that alone too, and not the room beside it. */
function gapAt(mod, node, way, abroad) {
  const site = siteOf(way, { unit: mod.unit, abroad })
  return gapOf({ node, site }) ?? (isLoose(node, site) ? SPRING : null)
}
const SPRING = { size: NaN, unit: null, isLine: false, isPicked: false, from: [] }

/** What says how a block stands among others has a meaning only for some of them: `Expanded` in a row, `Positioned` in a stack. */
function fitsThere(call, from, to) {
  const { name } = madeIn(call)
  if (name === 'Positioned') return to === 'Stack'
  return isFlex(to) && (from === to || !isFlex(from))
}

/** These ask for what is around them, and the app stops where that is not there. */
const HOMES = new Map([['NavigationDestination', 'NavigationBar'], ['NavigationDrawerDestination', 'NavigationDrawer'], ['FlexibleSpaceBar', 'SliverAppBar']])

/** Where a piece of a file is that has this around it. */
const placeIn = (mod, way) => ({ code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way })

/** What a size that is new in a file is counted in. */
export const unitsIn = (mod) => habitOf(countsOf(mod), librariesNow().counts?.())

/** The calls that give what a value may turn out to be, those of functions as well. */
function madeOf(node) {
  if (madeIn(node)) return [node]
  const all = ways(node)
  return all.length ? all.flatMap(madeOf) : bare(node)?.type === 'Call' ? [bare(node)] : []
}
/**
 * Tells whether a block is what a place asks for, and whether it is a piece of a text.
 * @param {import('./narrow.js').At} at what stands around the block
 * @returns {Pick<Block, 'isFit' | 'isPiece'>}
 */
function fits(node, at) {
  const all = madeOf(node).map((call) => {
    const { name, prefix } = madeIn(call) ?? {}
    return { call, thing: name ? at.libraries.find(at.scope, name, prefix) : thingIn(call, at) }
  })
  return { isFit: (place) => all.every(({ call, thing }) => place.isFit(call, thing)), isPiece: all.some(({ thing }) => isSpan(thing)) }
}

/** Puts `const` where a place asks for it, or takes it away where all of it is said by something around already. */
function sayConst(s, mod, node, wasFixed, isFixed, move = (at) => at) {
  if (isFixed) for (const { start } of constsIn(node)) s.remove(start, start + constAt(mod.code, { start }).length)
  if (!isFixed && wasFixed) for (const at of new Set(fixPoints(node).map(move))) s.appendRight(at, 'const ')
}

/** Takes away what says how some widgets stand among others. @returns {{ from: number, to: number, isConst: boolean }[]} where that was, and whether it was made once for the whole app together with the widget */
function strip(s, mod, elements) {
  return elements.map(({ around, cover }) => {
    bared(s, mod, around[0], cover)
    return { from: around[0].start, to: cover.start, isConst: around.some(saysConst) && !saysConst(cover) }
  })
}
/**
 * The lines that go to another file with a block, each as it is written there.
 * @param {import('./reach.js').Along[]} along
 * @param {Block} block
 */
export const linesWith = (mod, along, { apart }) => broughtBy(mod, along, (s) => {
  const all = apart.map((id) => mod.elements.get(id))
  // `Positioned _footer() => …` gives something else then.
  for (const { way, look, around: [outer] } of all) new Pen(s, mod, way, look ?? { needs: new Set(), at: placeIn(mod, way) }).letIn(outer, '')
  for (const { to, isConst } of strip(s, mod, all)) if (isConst) s.appendRight(to, 'const ')
})
/**
 * A block of a file, ready for another place.
 * @param {{ mod: object, place: { into?: string, before?: string, after?: string } }} to where it goes
 * @param {Map<string, string>} [names] what stands there for names that are not known in the other place
 * @param {Set<string>} [open] those of them that may be nothing
 * @returns {Block}
 */
export function blockOf(mod, element, { mod: there, place }, names = new Map(), open = new Set()) {
  const { whole, way, listNode } = element
  const wasFixed = Boolean(fixedBy(above(way, whole)))
  const from = holderOf(mod, element)?.tag ?? null
  const goal = standing(need(there, place.into ?? place.before ?? place.after))
  // Null when only the code knows what will hold it. Beside one that stands alone it is something new.
  const parent = place.into ? goal.tag : (holderOf(there, goal)?.tag ?? null)
  const home = place.into || goal.listNode ? parent : 'Column'
  const all = [...mod.elements.values()].filter((el) => standing(el).whole === whole)
  const lost = home === null || home === from ? null : all.find(({ tag }) => HOMES.has(tag) && HOMES.get(tag) !== home)
  if (lost) throw new EditError(`${lost.tag} может стоять только в ${HOMES.get(lost.tag)}.`)
  const row = listNode && rowOf(listNode)
  const start = row ? startOf(mod, whole) : whole.start
  // One condition may show several blocks, and each of them has its own place in the row.
  const [stripped, apart] = [false, true].map((isApart) => (parent === null ? [] : all.filter((el) => Boolean(el.stand) === isApart && el.around.some((call) => !fitsThere(call, from, parent)))))
  const at = placeIn(mod, above(way, whole))
  return {
    isConst: wasFixed || saysConst(whole) || canBeConst(whole, at),
    code(isFixed, form) {
      const s = new MagicString(mod.code)
      for (const { start: from, end, text, name } of renames(whole, names)) s.overwrite(from, end, open.has(name) && /^\s*[.[]/.test(mod.code.slice(end)) ? `${text}!` : text)
      const heads = strip(s, mod, stripped)
      sayConst(s, mod, whole, wasFixed, isFixed, (at) => heads.find(({ from, to }) => at >= from && at < to)?.to ?? at)
      if (!isFixed) for (const { to, isConst } of heads) if (isConst) s.appendRight(to, 'const ')
      if (form) inForm(s, whole, form, { ...at, isFixed })
      return pieceOf(s, mod, start, whole.end)
    },
    note: row ? noteOf(mod, row, whole) : '',
    name: madeIn(whole)?.name ?? null,
    isMany: isMany(whole),
    ...fits(whole, at),
    isSliver: all.some(isSliver),
    gap: gapAt(mod, whole, way),
    kinds: [whole, whole].map(kindOfBlock),
    apart: apart.map(({ id }) => id),
  }
}
/** Takes away what says how a widget stands in a row, where a function gives both of them: `Widget _left() => Expanded(child: …)`. */
function unshare(s, mod, ids) {
  for (const { way, look, around: [outer], cover } of ids.map((id) => need(mod, id))) {
    new Pen(s, mod, way, look).unwrap(outer, cover)
  }
}

/** Where code that Tasweer has written itself says that something is made once for the whole app: all is that can be. */
const constPoints = (node, at) => (canBeConst(node, at) ? fixPoints(node) : [...children(node)].flatMap((child) => constPoints(child, at)))
/** A block out of code that comes from elsewhere, where it may have been one of many: `if (isNew) Badge()`. `needs` tells where its names come from, `isOurs` that nobody has written it yet, and `lines` what comes along with it to the place that `way` leads to. */
function newBlock(mod, code, names, { needs = [], isOurs = false, way = [], lines = [] } = {}) {
  const made = valueOf(`[${code}]`)
  const [node] = made.node?.list ?? []
  if (!node) throw new EditError('Этот блок в коде не прочитать.')
  const { libraries, ...here } = placeIn(mod, [])
  const along = unitOf(mod.unit.path, lines.flatMap((one) => (one.isMember ? [] : one.code)).join('\n'))
  along.imports = [...mod.unit.imports, ...needs.flatMap(({ component, importPath: uri, isPrefix }) => (uri ? { uri, as: isPrefix ? component : null, only: isPrefix ? null : [component], but: [] } : []))]
  const brought = (name, prefix = null) => (prefix ? null : along.things.get(name)) ?? libraries.gives(along, name, prefix)?.thing ?? null
  // What it brings along is known here as well, though the file does not have it yet, or has something else by that name.
  const all = Object.create(libraries, { find: { value: (unit, name, prefix) => (unit === mod.unit && !prefix && along.things.get(name)) || (libraries.find(unit, name, prefix) ?? brought(name, prefix)) } })
  const at = { ...here, libraries: all, code: made.code }
  return {
    isConst: saysConst(node) || canBeConst(node, at),
    code(isFixed, form) {
      const s = new MagicString(made.code)
      for (const { start, end, text } of renames(node, names)) s.overwrite(start, end, text)
      if (isFixed) sayConst(s, made, node, false, true)
      else if (isOurs) for (const point of constPoints(node, at)) s.appendRight(point, 'const ')
      else if (!saysConst(node) && canBeConst(node, at) && fixPoints(node)[0] === node.start) {
        // Nothing in there has to say it any more.
        sayConst(s, made, node, false, true)
        s.appendRight(node.start, 'const ')
      }
      if (form) inForm(s, node, form, { ...at, way, isFixed })
      return s.snip(node.start, node.end).toString()
    },
    name: madeIn(node)?.name ?? null,
    isMany: isMany(node),
    ...fits(node, { ...at, way }),
    isSliver: /^Sliver/.test(madeIn(node)?.name),
    gap: gapAt(mod, node, [], brought),
    kinds: [node, node].map(kindOfBlock),
  }
}

/** Something new that only holds blocks together. The page selects what the edit is about, and not this. */
const holding = (mod, edit, name, n) => `${name}${markOf(bornId(mod.file, edit.uid, 1000 + n))}`
/**
 * A widget that holds others, each on lines of its own.
 * @param {{ code: string, note?: string }[]} list
 */
const listed = (name, told, list, key = 'children') => `${name}(\n${[...told, `${key}: [\n${list.map(({ code, note = '' }) => `  ${indented(code, '  ')},${note}\n`).join('')}],`].map((line) => `  ${indented(line, '  ')}\n`).join('')})`

/** A block for a place that holds one thing. What only a list can hold brings a list along. */
const alone = (mod, edit, block, isFixed, form) => (block.isMany ? listed(holding(mod, edit, 'Column', 2), ['mainAxisSize: MainAxisSize.min,'], [{ code: block.code(isFixed, 'one of many'), note: block.note }]) : block.code(isFixed, form))

/** What a widget must stand in to be a part of a page that scrolls, and the other way round. */
function suited(mod, edit, block, inSlivers) {
  if (!inSlivers && block.isSliver) throw new EditError('Это часть прокручиваемой страницы, она может стоять только среди таких же частей.')
  return inSlivers && !block.isSliver ? { ...block, isMany: false, isFit: undefined, code: (isFixed) => `${holding(mod, edit, 'SliverToBoxAdapter', 1)}(child: ${alone(mod, edit, block, isFixed, 'maybe')})` } : block
}
/** A menu takes only its items, and a table its rows. */
function checkFit(s, narrow, block) {
  if (narrow && block.isFit?.(narrow) === false) widen(s, narrow)
}

/** Whether all is made once for the whole app at the end of a way. If it is and the block cannot be, it is so no longer. */
function fixedFor(s, mod, way, block) {
  if (!fixedBy(way)) return false
  if (block.isConst) return true
  unfix(s, mod, [...way, { type: 'New' }])
  return false
}

/** All that a screen shows stands in one of these, and has its colours and letters from there. */
const SCREEN = /^(Scaffold|Cupertino(Page|Tab)Scaffold)$/

/** What stands in a place of its own, without the condition that says whether that place is there: `if (isAdmin) AdminPage()`. */
const placedIn = ({ listNode, whole, unitNode, top }, node = whole ?? unitNode) => (listNode && node.type === 'IfElement' ? top : node)

/**
 * What keeps blocks apart, for another place in the same row.
 * @param {import('./gaps.js').Listed} listed
 * @param {(() => string)} [born] gives addresses for copies, or the page would take one for the block that comes with it. A copy hangs on nothing, `if (isOpen) SizedBox(height: 8)`.
 */
const roomsOf = (mod, { list, way }, { items }, born) => items.map((item) => ({
  note: born ? '' : noteOf(mod, rowOf(list), item),
  code: (isFixed) => {
    const s = born ? copyOf(mod, item) : new MagicString(mod.code)
    const node = born && item.type === 'IfElement' && !item.no ? item.yes : item
    sayConst(s, mod, node, Boolean(fixedBy(way)), isFixed)
    const text = pieceOf(s, mod, born ? node.start : startOf(mod, item), node.end)
    return born ? text.replace(MARKED, () => markOf(born())) : text
  },
}))
/** Puts things into a list, one after another. @param {{ code: string, note?: string }[]} things each with what stands at the end of its line */
function insertAll(s, mod, row, at, things) {
  const hasLines = isTall(mod, row) || things.some(({ code, note = '' }) => code.includes('\n') || note.includes('//'))
  const last = things.at(-1)
  insert(s, mod, row, at, things.slice(0, -1).map(({ code, note = '' }) => `${code},${note}${hasLines ? '\n' : ' '}`).join('') + last.code, last.note)
}
/**
 * A list as it is for something that is put there. A line is a block like others when it comes itself, and when something is to stand on the other side of it.
 * @param {import('./gaps.js').Gap | null} gap what comes, when it only keeps others apart
 * @param {object | null} goal the thing that it is put to
 * @param {'before' | 'after'} side
 * @param {object[]} [ends] the first and the last of what comes, when it stands in that list already
 */
function rowFor(mod, listed, gap, goal, side, ends) {
  const row = spacedFor(mod, listed, gap)
  const isOver = row && !gap && goal && !row.isRuled && gapAt(mod, goal, listed.way)?.isLine && (row.isBeyond(goal, side) || (ends && row.isThere(ends, goal, side)))
  return isOver ? spacedFor(mod, listed, gap, { areLines: true }) : row
}
/**
 * Puts a block or a row of them into a list, as far from its new neighbours as they are from each other.
 * @param {import('./gaps.js').Listed} listed
 * @param {object | null} goal the thing that it is put to, or null for the first one or the last one there
 * @param {'before' | 'after'} side
 * @param {Block} block
 */
function among(s, mod, edit, listed, goal, side, block) {
  const { list, way } = listed
  const isFixed = fixedFor(s, mod, way, block)
  const row = isLone(mod, { listNode: list, way }) ? null : block.own ? spacedFor(mod, listed, block.gap, block.own.as) : rowFor(mod, listed, block.gap, goal, side)
  const to = goal ?? (side === 'before' ? row?.blocks[0] : row?.blocks.at(-1))
  const written = (things) => things.map(({ code, note }) => ({ code: code(isFixed), note }))
  const things = block.things ? written(block.things) : [{ code: block.code(isFixed, 'one of many'), note: block.note }]
  if (!row || !to) return void insertAll(s, mod, rowOf(list), goal ? list.list.indexOf(goal) + (side === 'after' ? 1 : 0) : side === 'before' ? 0 : list.list.length, things)
  const { at, before, after } = row.arriving(to, side, { kinds: block.kinds, own: block.own?.run, isCopy: !block.own?.things })
  let n = 0
  const born = () => bornId(mod.file, edit.uid, 2000 + n++)
  const [first, last] = [before, after].map((run) => written((run === block.own?.run && block.own.things) || roomsOf(mod, listed, run, born)))
  insertAll(s, mod, rowOf(list), at, [...first, ...things, ...last])
}

/** Puts a block beside another one. What holds only one thing gets something that holds both. */
function beside(s, mod, edit, goal, side, block, n = 0) {
  const { listNode, slot, way } = goal
  const attr = listNode ? way[way.indexOf(listNode) - 1] : slot.attr
  const piece = suited(mod, edit, block, /^slivers?$/.test(attr?.name))
  if (listNode && (!isLone(mod, goal) || edit.isNear)) {
    const { unitNode } = goal
    const listed = listedAt(goal)
    checkFit(s, narrowAt([...listed.way, unitNode], placeIn(mod, listed.way)), piece)
    return among(s, mod, edit, listed, unitNode, side, piece)
  }
  if (SCREEN.test(goal.tag)) throw new EditError('Это весь экран целиком, рядом с ним ничего не поставить. Выберите место внутри него.')
  const kind = slot?.holder?.told.find((t) => t.name === attr.name)?.kind?.name
  if (kind && kind !== 'Widget') throw new EditError('Здесь есть место только для одного блока, рядом с ним ничего не поставить.')
  const unitNode = listNode ? placedIn(goal, goal.unitNode) : goal.unitNode
  const up = listNode ? [...above(way, listNode), listNode] : [...above(way, attr), attr]
  if (isNothing(bare(unitNode)) && listNode) return void s.overwrite(unitNode.start, unitNode.end, indented(alone(mod, edit, piece, fixedFor(s, mod, up, piece), 'sure'), indentAt(mod.code, unitNode.start)))
  // An icon stands in one line with the words that it belongs to, also when it comes from another place.
  const [holds, told] = attr.name === 'sliver' ? ['SliverMainAxisGroup', []]
    : edit.icon || /Icon$/.test(block.name ?? '') || isSideways(goal) ? ['Row', ['mainAxisSize: MainAxisSize.min,', `spacing: ${sizedAs('8', 'across', unitsIn(mod))},`]]
    : ['Column', ['mainAxisSize: MainAxisSize.min,']]
  // A gap that grows with the screen is not known before the app runs.
  const isKnown = piece.isConst && !isCounted(told.join(' '))
  const wasFixed = Boolean(fixedBy(up))
  const isFixed = fixedFor(s, mod, up, { isConst: isKnown })
  const narrow = narrowAt([...up, unitNode], placeIn(mod, up))
  if (narrow && narrow.name !== holds) {
    if (!narrow.word) throw new EditError(`Здесь в коде может стоять только ${narrow.name}, поэтому рядом с ним ничего не поставить.`)
    widen(s, narrow)
  }
  // Where each of the two is made once for the whole app, both are together.
  const isOnce = !isFixed && saysConst(unitNode) && isKnown
  const old = new MagicString(mod.code)
  sayConst(old, mod, unitNode, wasFixed, isFixed || isOnce)
  inForm(old, unitNode, 'one of many', { ...placeIn(mod, up), isFixed })
  const both = [{ code: pieceOf(old, mod, unitNode.start, unitNode.end) }, { code: piece.code(isFixed || isOnce, 'one of many'), note: piece.note }]
  if (side === 'before') both.reverse()
  const text = listed(holding(mod, edit, holds, n), told, both, attr.name === 'sliver' ? 'slivers' : 'children')
  s.overwrite(unitNode.start, unitNode.end, (isOnce ? 'const ' : '') + indented(text, indentAt(mod.code, listNode ? unitNode.start : attr.start)))
}

/** What takes room and shows nothing. */
const isNothing = (e) => e?.type === 'Null' || (madeIn(e)?.name === 'SizedBox' && (madeIn(e).way === 'shrink' || !e.args.list.length)) || (madeIn(e)?.name === 'SliverToBoxAdapter' && !e.args.list.length)

/** Where among all that a widget is told a new place by name stands, so that the code reads the way the widget looks. What happens at a press is told last. */
function rankOf({ args: { list } }, name) {
  const nth = (names) => list.findIndex((arg) => names.test(arg.name ?? ''))
  const title = nth(/^(title|middle|label)$/)
  if (title >= 0 && /^(leading|avatar)$/.test(name)) return title
  if (title >= 0 && name === 'subtitle') return title + 1
  return nth(/^on[A-Z]/) < 0 ? list.length : nth(/^on[A-Z]/)
}

/** Puts a block into a widget, by the name of the place that it has for such a thing, or by the first of the names that widgets hold others by. */
function within(s, mod, edit, goal, side, block) {
  const { node, told, way } = goal
  const spot = spotFor(goal, block.name)
  if (spot?.length > 1) return new Pen(s, mod, way, goal.look).put(node, spot, { text: block.code(block.isConst), isConst: block.isConst })
  const name = spot?.[0] ?? ['children', 'child', 'slivers', 'sliver', 'body', 'home'].find((one) => told.some((t) => t.name === one))
  if (!name) throw new EditError('Внутрь этого элемента ничего не положить.')
  const about = told.find((t) => t.name === name)
  const nth = told.filter((t) => !t.named).indexOf(about)
  const arg = about.named ? argOf(node, name) : placesOf(node)[nth]
  const isList = /^(children|slivers|actions)$/.test(name)
  const value = arg && ((isList && listIn(arg.value)) || bare(arg.value))
  const piece = suited(mod, edit, block, /^slivers?$/.test(name))
  if (isList && value && value.type !== 'List') throw new EditError('Содержимое этого блока собирается в коде. Попросите Claude.')
  if (isPicking(goal)) throw new EditError(goal.tag === 'TabBarView' ? 'Страниц здесь столько же, сколько вкладок. Положите блок в одну из них или скопируйте вкладку.' : 'Здесь видна только одна страница, и какую показать, решает код. Положите блок в одну из них.')
  const at = placeIn(mod, way)
  // A list may say itself what it holds, `<LabeledRadio>[…]`.
  checkFit(s, isList && value ? narrowAt([...way, node.args, arg, value, null], at) : narrowIn(goal, name, isList, at), piece)
  if (isList && value) return among(s, mod, edit, { list: value, way: [...way, node.args, arg, value], holder: goal }, null, side === 'first' ? 'before' : 'after', piece)
  if (value && !isNothing(value)) {
    // What takes blocks itself has a place for one more, and then nothing has to stand around both. What a function gives is written where other things may be known than here.
    const held = [...mod.elements.values()].find(({ slot, whole, top }) => slot?.attr === arg && whole && bare(whole) === top)
    if (held?.takes) return within(s, mod, edit, held, side, block)
    return beside(s, mod, edit, { way: [...way, node.args, arg, arg.value], unitNode: arg.value, slot: { attr: arg, holder: goal } }, side === 'first' ? 'before' : 'after', block)
  }
  const isFixed = fixedFor(s, mod, [...way, node.args, ...(arg ? [arg] : [])], piece)
  const code = isList ? piece.code(isFixed, 'one of many') : alone(mod, edit, piece, isFixed, about.kind?.maybe === false ? 'sure' : 'maybe')
  if (arg) return void s.overwrite(arg.value.start, arg.value.end, indented(code, indentAt(mod.code, arg.start)))
  if (!about.named && nth > placesOf(node).length) throw new EditError('Внутрь этого элемента ничего не положить.')
  const text = isList ? (code.includes('\n') ? `[\n  ${indented(code, '  ')},\n]` : `[${code}]`) : code
  insert(s, mod, rowOf(node.args), !about.named ? nth : spot ? rankOf(node, name) : node.args.list.length, about.named ? `${name}: ${text}` : text)
}

function put(s, mod, edit, block) {
  const { into, before, after, first } = edit.place
  if (block.isPiece && !isPiece(need(mod, into ?? before ?? after))) throw new EditError('Это фрагмент текста, он может стоять только среди других фрагментов.')
  if (into) return within(s, mod, edit, need(mod, into), first ? 'first' : 'last', block)
  const goal = standing(need(mod, before ?? after))
  if (!goal.list) throw new EditError('Рядом с основой страницы или компонента ничего не поставить. Выберите место внутри неё.')
  if (!goal.whole) throw new EditError(goal.loop ? 'Рядом с тем, что повторяется из списка в коде, ничего не поставить.' : 'Рядом с тем, что собирается в коде, ничего не поставить. Выберите блок, который стоит вокруг.')
  beside(s, mod, edit, goal, before ? 'before' : 'after', block)
}

/** Something that nobody sees can stand for a widget that is gone, but not for one of a certain kind. A list that only says so itself can say another thing. */
function checkGone(s, mod, element, node, { way } = element) {
  const up = above(way, node)
  const narrow = narrowAt([...up, node], placeIn(mod, up))
  if (!narrow || narrow.name === 'SizedBox' || isPiece(element)) return
  if (narrow.word) widen(s, narrow)
  else throw new EditError(`Здесь в коде должен стоять ${narrow.name}, поэтому убрать его нельзя.`)
}
/** With nothing in them these take all the room that they can get, unless they are told how large they are. */
const FILLS = /^((Raw)?GestureDetector|InkWell|InkResponse|MouseRegion|Listener|Ink|ColoredBox|(Animated)?Container)$/
const isFilling = ({ tag, node }) => FILLS.test(tag) && node.args.list.length > 1 && !['width', 'height'].every((name) => argOf(node, name))
/** A widget of a package may ask for what it holds only once the app runs, `BlocProvider(create: …)`. */
const isForeign = ({ thing }) => !OF_FLUTTER.test(thing.unit.path) && !thing.unit.path.startsWith(`${librariesNow().root}/`)
/** The room that a block has to itself among others, and takes along. */
const roomAt = (mod, element, as) => (isLone(mod, element) ? null : spacedFor(mod, listedAt(element), gapAt(mod, element.whole, element.way), as))?.leaving([element.whole, element.whole]) ?? { items: [] }
/** A list that is left empty has to say what it is for, where the code around it does not: `final rows = []` could hold anything, and fits nowhere. */
function nameEmpty(s, mod, { way, listNode, thing, node }) {
  const around = way.slice(0, way.indexOf(listNode) + 1)
  if (listNode.types || isTyped(around)) return
  const { name: asked = '' } = narrowAt([...around, node], placeIn(mod, way)) ?? {}
  const { name, prefix } = madeIn(node)
  const own = librariesNow().libraries.sortOf(thing) === 'widget' ? 'Widget' : prefix ? `${prefix}.${name}` : name
  s.appendLeft(listNode.open, `<${/^\w+$/.test(asked) ? asked : own}>`)
}
/** What stands where there has to be something, and nobody sees it. In a page that scrolls that is a part of one as well, and in a text a piece without words. */
const emptyFor = (mod, element) => (isPiece(element) ? `${textOf(mod, element.node.callee)}()` : isSliver(element) || element.slot?.attr.name === 'sliver' ? 'SliverToBoxAdapter()' : NOTHING)
/** Leaves its place in the code. What has to hold something gets something that nobody sees. */
function takeOut(s, mod, element, isNear = false, as = undefined) {
  const { whole, listNode, slot, way } = element
  if (listNode && (!isLone(mod, element) || isNear)) {
    const gone = [whole, ...roomAt(mod, element, as).items]
    if (listNode.list.every((item) => gone.includes(item))) nameEmpty(s, mod, element)
    return remove(s, mod, rowOf(listNode), ...gone)
  }
  if (listNode) {
    const node = placedIn(element)
    checkGone(s, mod, element, node)
    return void s.overwrite(node === whole ? startOf(mod, whole) : node.start, node.end, (fixedBy(above(way, node)) ? '' : 'const ') + emptyFor(mod, element))
  }
  const { attr, holder } = slot
  const needs = holder.told.find((t) => t.name === attr.name)?.required || isFilling(holder) || (attr.name === 'child' && isForeign(holder))
  if (attr.name && !needs) return remove(s, mod, rowOf(holder.node.args), attr)
  checkGone(s, mod, element, attr.value)
  s.overwrite(attr.value.start, attr.value.end, (fixedBy(above(way, attr)) ? '' : 'const ') + emptyFor(mod, element))
}

/**
 * The room that goes along with neighbours to another place among the same ones.
 * @param {import('./gaps.js').Listed} listed
 * @param {object[]} ends the first and the last of them
 * @param {import('./gaps.js').Gap | null} gap what goes there, when that only keeps others apart itself
 * @param {{ goal: object, side: 'before' | 'after' } | null} to the thing that they are put to
 * @returns {Block['own'] | null} null when they stand there already
 */
function roomFor(mod, listed, ends, gap, to) {
  const row = rowFor(mod, listed, gap, to?.goal, to?.side, ends)
  if (!row) return undefined
  if (to && row.isThere(ends, to.goal, to.side)) return null
  const run = row.leaving(ends)
  return { run, things: roomsOf(mod, listed, run), as: row }
}

/** What only stands around something else: without that nobody sees it. */
const HOLLOW = /^((Sliver|Animated)?Padding|Center|(Animated)?Align|(Sliver)?SafeArea|GestureDetector|InkWell|InkResponse|SliverToBoxAdapter|(Sliver|Animated)?Opacity|Clip(RRect|Oval|Rect|Path)|FittedBox|AspectRatio|FractionallySizedBox|Intrinsic(Width|Height)|RepaintBoundary|Transform|Tooltip|MouseRegion|Listener|Semantics)$/
/** A button without its words, a text without any, or a place for something that is gone, is of no use either: the outermost of all that goes together with a widget. */
function withHolders(mod, element) {
  const { slot, listNode } = element
  const { attr } = slot ?? {}
  const holder = standing(slot?.holder)
  // Something else is shown in the same place at another time.
  if (oneOf(element)) return element
  if (listNode || !holder || holder.thing.unit.path.startsWith(`${librariesNow().root}/`) || !holder.list || !holder.whole || holder.page) return element
  const [tag] = holder.tag.split('.')
  const isNeeded = holder.told.find((t) => t.name === attr.name)?.required
  const isAll = isPiece(element) || (attr.name === 'child' ? isNeeded || HOLLOW.test(tag) : isNeeded && /^(IconButton|\w*Chip)$/.test(tag))
  return isAll ? withHolders(mod, holder) : element
}

/** What answers to a finger goes along with what can be seen of it: a button is an icon in one of these. */
const ACTS = /^(GestureDetector|InkWell|InkResponse|Tooltip|MouseRegion|Listener|Semantics|Hero|Dismissible)$/
function withActs(element) {
  const { attr } = element.slot ?? {}
  const holder = standing(element.slot?.holder)
  return !element.listNode && attr?.name === 'child' && ACTS.test(holder.tag) && holder.list && holder.whole && !holder.page ? withActs(holder) : element
}

/** A part of a page that scrolls may only hold a box, and that box can stand in something else like any other block. */
function boxedIn(mod, element) {
  const isIn = ({ slot }) => slot?.holder === element && /^(child|sliver)$/.test(slot.attr.name)
  const inner = /^Sliver(ToBoxAdapter|FillRemaining|Padding|SafeArea|Opacity)$/.test(element.tag) ? [...mod.elements.values()].find((one) => isIn(standing(one))) : null
  return inner ? boxedIn(mod, inner) : element
}

/** Whether a condition still has something to show when this block is gone. */
const shows = (e, node) => e !== node && !isNothing(bare(e)) && (!ways(e).length || ways(e).some((way) => shows(way, node)))

const OTHER = { '==': '!=', '!=': '==', '<': '>=', '>': '<=', '<=': '>', '>=': '<' }
/** The same condition the other way round. */
function negated(mod, test) {
  const text = mod.code.slice(test.start, test.end)
  const e = bare(test)
  if (e.type === 'Unary' && e.sign === '!') return mod.code.slice(e.value.start, e.value.end)
  if (e.type === 'Binary' && OTHER[e.sign]) return `${mod.code.slice(e.left.start, e.left.end)} ${OTHER[e.sign]} ${mod.code.slice(e.right.start, e.right.end)}`
  return ['Name', 'Member', 'Call', 'Index', 'Brackets'].includes(test.type) ? `!${text}` : `!(${text})`
}

/**
 * Where a block is only one of several things that are shown in its place: at the end of a way of a function, or of a condition. Null where it stands there for itself.
 * @returns {{ way: object[], node: object } | null}
 */
function oneOf({ steps = [], whole, top, way }) {
  const step = steps.find(({ fn, given }) => givenBy(fn).some((value) => shows(value, given)))
  if (step) return { way: step.way, node: topOf(step.way) }
  return shows(whole, top) ? { way, node: top } : null
}
/** One of these ways goes, and the others stay. */
function takeWay(s, mod, element, { way, node }) {
  const { whole, listNode } = element
  let home = way === element.way ? whole : null
  for (let next = home; next && next !== node; next = ways(next).find((one) => one.start <= node.start && one.end >= node.end)) if (ways(next).length > 1) home = next
  if (home?.type === 'IfElement' && listNode && !isLone(mod, element)) {
    if (home.no && home.no.start <= node.start) return void s.remove(home.yes.end, home.no.end)
    if (home.no && !home.shape) {
      s.overwrite(home.test.start, home.test.end, negated(mod, home.test))
      return void s.remove(home.yes.start, home.no.start)
    }
  }
  checkGone(s, mod, element, node, { way })
  s.overwrite(node.start, node.end, (fixedBy(above(way, node)) ? '' : 'const ') + emptyFor(mod, element))
}

/** Neighbours from the first to the last. */
function run(first, last) {
  if (first === last) return [first.whole]
  const { listNode } = first
  if (!listNode || listNode !== last.listNode || first.unit > last.unit) throw new EditError('Вместе это можно сделать только с соседними блоками.')
  return listNode.list.slice(first.unit, last.unit + 1)
}

/** Neighbours go to another place in their own row, with all that stands between them. */
function moveRow(mod, edit) {
  const side = edit.place.before ? 'before' : 'after'
  const [first, last, goal] = [movable(mod, edit.id), movable(mod, edit.last), standing(need(mod, edit.place[side]))]
  const items = run(first, last)
  if (goal.listNode !== first.listNode || isLone(mod, first)) throw new EditError('Вместе эти блоки переставляются только в своём ряду. В другое место их переносят по одному.')
  if (items.includes(goal.unitNode)) return mod
  const [listed, ends] = [listedAt(first), [items[0], items.at(-1)]]
  const own = roomFor(mod, listed, ends, null, { goal: goal.unitNode, side })
  if (!own) return mod
  const block = { isConst: true, things: roomsOf(mod, listed, { items }), gap: null, kinds: ends.map(kindOfBlock), own }
  return inSteps(mod, (s) => remove(s, mod, rowOf(first.listNode), ...items, ...own.run.items), (s, now) => {
    const to = standing(need(now, goal.id))
    among(s, now, edit, listedAt(to), to.unitNode, side, block)
  })
}

/** The room that a widget has without being told, side by side, but for the sides that a change takes away. */
function roomOf({ room = {}, changes }) {
  const isTaken = (box, side) => [side, /[lr]/.test(side) ? 'x' : 'y', ''].some((code) => changes[`/${box}${code}`] === null)
  return Object.fromEntries(Object.entries(room).map(([box, sides]) => [box, Object.fromEntries(Object.entries(sides).filter(([side]) => !isTaken(box, side)))]))
}

/** Whether a widget is a block or stands in it, be it that a function gives what is there. */
function isInside(mod, { id, node }, { whole }) {
  for (let at = mod.elements.get(id); at; at = standing(at).holds) if (standing(at).whole === whole) return true
  return node.start >= whole.start && node.end <= whole.end
}

const change = {
  token: tint,
  style: (mod, edit) => (edit.changes['/radius'] ? reround : restyle)(mod, edit, unitsIn(mod)),
  font: refont,
  text(mod, edit) {
    const { pieces, texts } = need(mod, edit.id)
    const piece = pieces?.[placeOf(texts, edit)]
    if (!piece?.at) throw new EditError(edit.was === undefined ? 'Этот текст приходит из данных, а не из разметки.' : 'Этого текста здесь уже нет: код изменился.')
    const [, lead, tail] = piece.words.match(/^(\s*)[\s\S]*?(\s*)$/)
    const words = lead + edit.value + tail
    return inSteps(mod, (s) => {
      const [{ part, piece: string }, ...others] = piece.at
      const text = written(words, string)
      // Quotes that take letters as they are have no way to write some of them.
      if (text === null) s.overwrite(string.start, string.end, stringOf(words, mod.code))
      else s.overwrite(part.start, part.end, text)
      for (const { part: rest, piece: next } of others) {
        if (next === string) continue
        if (next.parts.length > 1) s.remove(rest.start, rest.end)
        else s.remove(next.start - mod.code.slice(0, next.start).match(/\s*$/)[0].length, next.end)
      }
    })
  },
  /** Other words of a phrase that the code has in itself. */
  locale(mod, edit) {
    const code = setPhrase(mod.file, mod.code, edit)
    if (code === null) throw new EditError('Для этого текста нет места в файле перевода.')
    return parseDart(mod.file, code, true)
  },
  /** The widget asks for another phrase. */
  phrase(mod, { id, was, value }) {
    const keys = need(mod, id).asked.filter((one) => one.value === was && one.start !== undefined)
    if (!keys.length) throw new EditError('Этот текст в коде уже другой.')
    return inSteps(mod, (s) => {
      for (const { start, end, isName } of keys) s.overwrite(start, end, isName ? value : stringOf(value, mod.code))
    })
  },
  prop(mod, edit) {
    const element = toldIn(mod, edit)
    const { node, told, thing } = element
    const about = told.find((t) => t.name === edit.name)
    if (!about && edit.name === KIND && kindsOf(element)) return inSteps(mod, (s) => turn(s, mod, element, edit.value))
    const path = withinOf(element, edit.name)
    if (path) return inSteps(mod, (s) => tellWithin(s, mod, element, path, edit.value))
    if (!about) throw new EditError('Этот виджет такого не принимает.')
    if (about.kind?.name === 'int' && typeof edit.value === 'number' && !Number.isInteger(edit.value)) throw new EditError('Здесь может стоять только целое число.')
    const places = node.args.list.filter((a) => !a.name)
    const nth = told.filter((t) => !t.named).indexOf(about)
    const arg = about.named ? argOf(node, edit.name) : places[nth]
    return inSteps(mod, (s) => {
      const { libraries } = librariesNow()
      if (edit.value === null) {
        if (about.required) throw new EditError('Без этого виджет не работает. Можно задать другое значение, а убрать нельзя.')
        return arg && remove(s, mod, rowOf(node.args), arg)
      }
      const list = libraries.choicesOf(thing, about.kind)
      if (list && !list.values.includes(edit.value)) throw new EditError('Такого варианта у виджета нет.')
      const isShort = list && arg && bare(arg.value).type === 'Short'
      if (list && !isShort) addImports(s, mod, lackOf(mod, list.name))
      const text = list ? `${isShort ? '' : list.name}.${edit.value}` : typeof edit.value === 'string' ? stringOf(edit.value, mod.code) : String(edit.value)
      if (arg) return s.overwrite(arg.value.start, arg.value.end, text)
      if (!about.named && nth > places.length) throw new EditError('Сначала задайте то, что стоит перед этим.')
      const holds = node.args.list.findIndex((a) => CONTENT.test(a.name))
      insert(s, mod, rowOf(node.args), about.named ? (holds < 0 ? node.args.list.length : holds) : places.length, about.named ? `${edit.name}: ${text}` : text)
    })
  },
  /** Another icon where one stands: another name of its set, or one of another set. */
  icon(mod, edit) {
    const { libraries, homes } = librariesNow()
    const set = setBy(edit.source, libraries)
    const icon = set && iconNamed(set, edit.name, libraries)
    if (!icon) throw new EditError('Такой иконки в наборе нет.')
    if (edit.id) need(mod, edit.id)
    const place = placeFor(mod, edit, libraries)
    if (!place) throw new EditError(edit.was === null ? 'Какую иконку здесь показать, решает код. Попросите Claude.' : 'Иконка в коде уже другая.')
    const { path, start, end, at, thing, glyph } = place
    const top = isFixedIcon(set, edit.name) ? null : fixedBy(path)
    if (top?.type === 'Making' || top?.type === 'Field') throw new EditError('Здесь в коде могут стоять только постоянные значения, а в этом наборе иконки не такие. Выберите из другого набора или попросите Claude.')
    return inSteps(mod, (s) => {
      if (top) unfix(s, mod, path)
      if (thing === set) return s.overwrite(at.start, at.end, edit.name)
      const [uri] = edit.source.split('#')
      const widget = icon.kind === glyph.kind ? null : widgetOf(place, libraries)
      const other = widget && widgetFor(icon.kind, uri, libraries, homes)
      const locals = addImports(s, mod, [{ component: set.name, importPath: uri }, ...(other ? [{ component: other.name, importPath: other.uri }] : [])])
      s.overwrite(start, end, `${locals.get(set.name)}.${edit.name}${set.gives?.has(edit.name) ? '()' : ''}`)
      if (other) s.overwrite(widget.call.callee.start, widget.call.callee.end, locals.get(other.name))
    })
  },
  /** Another picture where one stands. */
  picture(mod, edit) {
    if (edit.id) need(mod, edit.id)
    return inSteps(mod, (s) => repicture(s, mod, edit))
  },
  class(mod, edit) {
    let now = mod
    const element = need(mod, edit.target)
    const block = joined(mod, element)
    const isWhole = Boolean(edit.joined) && block.core === element
    let left = counted(isWhole ? joinedLook(block).classes : element.className?.classes ?? '', edit.changes, unitsIn(mod))
    let boxes = 0
    const d = { isWhole, room: roomOf(edit), fixed: edit.fixed, made: new Map(), born: () => bornId(mod.file, edit.uid, 2000 + boxes++) }
    for (let n = 0; Object.keys(left).length; n++) {
      if (n > 40) throw new EditError('С этой правкой код уже не прочитать, поэтому она не сделана.')
      const s = new MagicString(now.code)
      // The widget that the block went by may be gone by now, or have another one in it that does more.
      const found = isWhole ? block.members.findLast(({ id }) => now.elements.has(id)) : null
      left = reshell(s, now, found ? joined(now, need(now, found.id)).core : need(now, edit.target), d, left)
      const code = s.toString()
      if (code !== now.code) now = parseDart(mod.file, code, true)
    }
    return now
  },
  move(mod, edit) {
    const { place } = edit
    if (edit.last && edit.last !== edit.id) return moveRow(mod, edit)
    const element = withActs(movable(mod, edit.id))
    const { id } = element
    const own = need(mod, place.into ?? place.before ?? place.after)
    const goal = place.into ? own : standing(own)
    const { whole, listNode } = element
    if (!place.into && (goal.id === id || goal.unitNode === whole)) return mod
    if (isInside(mod, own, element)) throw new EditError('Блок нельзя положить внутрь него самого.')
    // Pages may change places among themselves.
    const isNear = !place.into && Boolean(listNode) && goal.listNode === listNode
    // It stands there already.
    if (isNear && goal.unit - element.unit === (place.before ? 1 : -1)) return mod
    const { names, open, along } = reach(mod, whole, mod, place)
    const block = blockOf(mod, element, { mod, place }, names, open)
    if (listNode && !isLone(mod, element) && (isNear || goal.node === element.holds?.node)) block.own = roomFor(mod, listedAt(element), [whole, whole], block.gap, isNear ? { goal: goal.unitNode, side: place.before ? 'before' : 'after' } : null)
    if (block.own === null) return mod
    return inSteps(mod, (s, now) => unshare(s, now, block.apart), (s, now) => takeOut(s, now, standing(need(now, id)), isNear, block.own?.as), (s, now) => {
      if (along.length) for (const [name, next] of follow(s, now, wayToPlace(now, place), along)) names.set(name, next)
      put(s, now, { ...edit, isNear }, block)
    })
  },
  remove(mod, edit) {
    const block = movable(mod, edit.id)
    const { along = [] } = edit
    if (edit.was !== undefined && sourceWith(mod, block.whole, along) !== edit.was) throw new EditError('Блок в коде уже другой.')
    // One that goes to another file takes all of the condition along, and leaves what it stood in.
    const element = edit.to ? block : withHolders(mod, block)
    const spot = edit.to ? null : oneOf(element)
    return withoutThese(inSteps(mod, (s) => (spot ? takeWay(s, mod, element, spot) : takeOut(s, mod, element))), along)
  },
  duplicate(mod, edit) {
    const first = movable(mod, edit.id)
    const last = edit.last ? movable(mod, edit.last) : first
    const items = run(first, last)
    const { listNode } = last
    if (isLone(mod, last)) {
      const all = items.map((item) => (item === last.whole ? last : [...mod.elements.values()].map(standing).find((el) => el.whole === item)))
      // Where there may be nothing, there is nothing still when the condition says so.
      const shown = all.map((element) => shownIn(placedIn(element)))
      const copies = copiesOf(mod, shown, edit)
      return inSteps(mod, (s) => {
        copies.write(s)
        all.forEach((element, n) => {
          const way = above(element.way, shown[n])
          const code = (isFixed, form) => {
            const copy = copies.of(shown[n])
            sayConst(copy, mod, shown[n], Boolean(fixedBy(way)), isFixed)
            if (form) inForm(copy, shown[n], form, { ...placeIn(mod, way), isFixed })
            return copies.words(shown[n], { s: copy, start: shown[n].start })
          }
          beside(s, mod, edit, { ...element, unitNode: shown[n] }, 'after', { name: madeIn(shown[n])?.name, isConst: true, isSliver: isSliver(element), code }, n)
        })
      })
    }
    return inSteps(mod, (s) => {
      const row = rowOf(listNode)
      const copies = copiesOf(mod, items, edit)
      copies.write(s)
      const texts = items.map((item) => copies.words(item))
      const hasLines = isTall(mod, row) || texts.some((text) => text.includes('\n'))
      const [listed, gap] = [listedAt(last), items.length > 1 ? null : gapAt(mod, items[0], last.way)]
      const spaced = spacedFor(mod, listed, gap)
      // The copy of a row stands to its last one as that does to those of its kind.
      among(s, mod, edit, listed, items.at(-1), 'after', { isConst: true, code: () => texts.join(hasLines ? ',\n' : ', '), note: noteOf(mod, row, items.at(-1)), gap, kinds: [items.at(-1), items[0]].map(kindOfBlock), own: spaced && { run: spaced.leaving([items[0], items.at(-1)]), as: spaced } })
    })
  },
  wrap(mod, edit) {
    const isAlone = !edit.last || edit.last === edit.id
    if (isPiece(need(mod, edit.id))) throw new EditError('Фрагмент текста обернуть нельзя. Выберите весь текст.')
    const first = isAlone ? boxedIn(mod, need(mod, edit.id)) : standing(need(mod, edit.id))
    if (first.loop && !first.list && argOf(first.node, 'key')) throw new EditError('Этот блок повторяется из списка в коде.')
    const kind = /\bflex-col\b/.test(edit.classes) ? 'Column' : /\bflex\b/.test(edit.classes) ? 'Row' : 'Container'
    const id = bornId(mod.file, edit.uid)
    const name = `${kind}${markOf(id)}`
    const items = isAlone ? [calledOn(first, kind, placeIn(mod, first.way))] : run(movable(mod, edit.id), movable(mod, edit.last))
    const own = isAlone ? [first] : [...mod.elements.values()].filter((el) => items.includes(standing(el).whole))
    if (own.some(isSliver)) throw new EditError('Части прокручиваемой страницы в ряд не собрать.')
    const up = above(first.way, items[0])
    const narrow = narrowAt([...up, items[0]], placeIn(mod, up))
    const isOther = Boolean(narrow) && narrow.name !== kind
    if (isOther && !narrow.word) throw new EditError(`Здесь в коде может стоять только ${narrow.name}, поэтому обернуть его нельзя.`)
    if (!isAlone && (isLone(mod, first) || isLed(mod, first))) throw new EditError('Каждый из этих блоков стоит здесь на своём месте, поэтому вместе их не собрать. Оберните каждый отдельно.')
    if (kind === 'Container' && !isAlone) throw new EditError('В блок с отступами кладут что-то одно. Сначала соберите эти блоки в ряд или в колонку.')
    if (!isAlone && own.some((el) => el.around.some((call) => madeIn(call).name === 'Positioned'))) throw new EditError('Эти блоки стоят поверх других, каждый на своём месте. В ряд их не собрать.')
    const parent = holderOf(mod, first)?.tag ?? null
    // What the code says around a block can go around the new one, and what a component says itself cannot.
    const led = own.find((el) => ({ row: kind !== parent, stack: true })[homeFor(mod, el)])
    if (led) throw new EditError(`${led.tag} сам решает, где ему стоять среди соседей, поэтому обернуть его нельзя. Откройте его и оберните то, что внутри.`)
    // Nothing around the usual value of a setting says `const` for it, so the new one has to say that itself.
    const isBase = isUsual(up) && !fixedBy(up)
    if (isBase && kind === 'Container') throw unready()
    // What takes the room that is left takes it in the row that it stands in, so the new one has to do it for them.
    const isWide = !isAlone && own.some((el) => el.around.length)
    const wrapped = inSteps(mod, (s) => {
      if (isOther) widen(s, narrow)
      const from = isAlone ? items[0].start : startOf(mod, items[0])
      const end = items.at(-1).end
      const code = new MagicString(mod.code)
      if (isBase) for (const item of items) sayConst(code, mod, item, false, true)
      if (kind === 'Container') {
        // It is the only one of them that cannot be made once for the whole app.
        const up = above(first.way, first.node)
        const wasFixed = Boolean(fixedBy(up))
        sayConst(code, mod, first.node, wasFixed, fixedFor(s, mod, up, { isConst: false }))
      }
      if (isWide && parent !== kind) {
        for (const { around: [first], cover, stand } of own) {
          if (first && !stand) bared(code, mod, first, cover)
        }
      }
      // The note of the last one stays at the end of its line, behind all of them.
      const list = items.map((item, i) => ({ code: pieceOf(code, mod, i ? startOf(mod, item) : from, item.end), note: i < items.length - 1 ? noteOf(mod, rowOf(first.listNode), item) : '' }))
      const inside = list.map((one) => one.code).join(', ')
      const isShort = !/\n/.test(inside + list.map((one) => one.note).join('')) && inside.length < 40
      const text = kind === 'Container' ? (isShort ? `${name}(child: ${inside})` : `${name}(\n  child: ${indented(inside, '  ')},\n)`)
        : isShort ? `${name}(mainAxisSize: MainAxisSize.min, children: [${inside}])` : listed(name, ['mainAxisSize: MainAxisSize.min,'], list)
      const outer = isWide ? (text.includes('\n') ? `Expanded(\n  child: ${indented(text, '  ')},\n)` : `Expanded(child: ${text})`) : text
      s.overwrite(from, end, (isBase ? 'const ' : '') + indented(outer, indentAt(mod.code, from)))
    })
    // A file that only says which page is where knows no rows yet.
    return inSteps(withImports(mod, wrapped), (s, now) => {
      if (isWide && parent !== kind) unshare(s, now, own.flatMap(({ id, around, stand }) => (stand && around.length ? [id] : [])))
    }, (s, now) => {
      // What keeps them apart goes the way of the new row. A box that cannot, `gapH8`, is of no use there.
      const [was, is] = [first.listNode && first.holds && mainOf({ node: first.holds.node, site: siteOf(first.holds.way, { unit: mod.unit }) }), mainBy(kind)]
      const { node, way } = need(now, id)
      const list = argOf(node, 'children')?.value
      if (!list || !was || was === is) return
      const rooms = roomsIn(node).filter(({ name }) => name === sideBy(was))
      for (const { start, name } of rooms) s.overwrite(start, start + name.length, sideBy(is))
      const site = siteOf(way, { unit: now.unit })
      const gone = list.list.filter((item) => !rooms.some(({ start }) => start > item.start && start < item.end) && gapOf({ node: item, site }, was)?.isLine === false && !gapOf({ node: item, site }, is))
      if (gone.length) remove(s, now, rowOf(list), ...gone)
    }, (s, now) => {
      const { look, way, className, node } = need(now, id)
      const [, room, property] = edit.classes.match(/\b((gap|p)-[\w.]+)/) ?? []
      // What has boxes in it to keep it apart needs no other room.
      const arg = property === 'gap' ? argOf(node, 'children') : null
      const row = arg && spacedFor(now, { list: arg.value, way: [...way, node.args, arg, arg.value], holder: need(now, id) }, null, { areLines: true })
      if (row && row.blocks.length < row.items.length) return
      if (room && look.told.has(property === 'gap' ? 'spacing' : 'padding')) redress(s, now, look, way, counted(className.classes, { [`/${property}`]: room }, unitsIn(mod)))
    })
  },
  insert(mod, edit) {
    const { into, before, after } = edit.place
    need(mod, into ?? before ?? after)
    const way = wayToPlace(mod, edit.place)
    const context = contextFor(placeIn(mod, way))
    const code = addressed(edit.code, mod, edit.uid)
    return inSteps(mod, (s) => {
      const { node } = valueOf(code)
      const lines = (edit.lines ?? []).map((line) => ({ ...line, code: addressed(line.code, mod, edit.uid) }))
      const locals = addImports(s, mod, edit.needs, [node, ...readLines(lines)].flatMap((one) => (one ? freeNames(one) : [])))
      for (const [name, next] of bring(s, mod, way, lines, locals)) locals.set(name, next)
      if (node && freeNames(node).includes('context')) {
        if (!context) throw new EditError('Здесь код не знает темы приложения, а блоку она нужна.')
        locals.set('context', context)
      }
      const block = newBlock(mod, code, locals, { needs: edit.needs, isOurs: Boolean(edit.block || edit.icon || edit.componentKey), way: [...way, { type: 'File', list: readLines(lines) }], lines })
      put(s, mod, edit, block)
    })
  },
  /** A widget of the project gets a copy, for one of its places. */
  twin: (mod, edit) => inSteps(mod, (s) => addTwin(s, mod, edit)),
  /** The same place shows another widget, and tells it the same. */
  swap: (mod, edit) => inSteps(mod, (s) => swapTo(s, mod, need(mod, edit.id), edit)),
  replace() {
    throw new EditError('Для Flutter этого пока нет. Попросите Claude.')
  },
}

/** Whatever an edit has written, the names in it have to be known in the file. */
export function withImports(before, now) {
  const known = new Set(freeNames(before.ast))
  const fresh = freeNames(now.ast).filter((name) => isFromFar(name) && !known.has(name))
  // A size that grows with the screen has no name to be found by, and comes from a package all the same.
  if (isCounted(now.code) && !isCounted(before.code) && librariesNow().homes?.('ScreenUtil')) fresh.push('ScreenUtil')
  return fresh.length ? inSteps(now, (s, mod) => {
    const locals = addImports(s, mod, lackOf(mod, fresh.join(' ')))
    // The file may have the library already, by a name of its own: `badges.BadgeStyle`.
    for (const { name, start, end } of references(mod.ast)) if ((locals.get(name) ?? name) !== name) s.overwrite(start, end, locals.get(name))
  }) : now
}

/** What the code has known of its names, it knows after an edit as well. */
const withSureNames = (before, now) => inSteps(now, (s) => { for (const at of unsure(before, now, placeIn)) s.appendLeft(at, '!') })

/** In code from before Dart 3 a row cannot be made once for the whole app. What an edit has put one into, is not any more, and all else in there still is. */
function withoutRowsIn(now) {
  const { libraries } = librariesNow()
  if (!libraries.isOld(now.unit)) return now
  const row = [...now.elements.values()].find(({ node, way }) => fixedBy(way) && isComparing(node, placeIn(now, way)))
  return row ? withoutRowsIn(inSteps(now, (s) => unfix(s, now, [...row.way, { type: 'New' }]))) : now
}

/** Widgets that say no to what they are told, with the words that they say it by. */
const brokenIn = (mod) => [...mod.elements.values(), ...mod.objects].flatMap(({ tag, node, thing, how, way }) => brokenBy(node, thing.ways?.get(how), placeIn(mod, way)).map((text) => ({ tag, text })))
/** An app stops at a widget that says no: a tab without words and without an icon is none. */
function checkAsserts(before, now) {
  const broken = brokenIn(now)
  const known = broken.length ? brokenIn(before) : []
  for (const { tag, text } of broken) {
    const nth = known.findIndex((one) => one.tag === tag && one.text === text)
    if (nth < 0) throw new EditError(`С этой правкой ${tag} перестанет работать, поэтому она не сделана.`)
    known.splice(nth, 1)
  }
  return now
}

/** What of a look says how much room a widget has, or gives to those in it. */
const ROOM = /^\/(w|h|size|minW|minH|maxW|maxH|stretch|direction|items)$/
/** Whether an edit may leave a widget where the room has no end. */
const isMoving = ({ type, changes = {} }) => ['insert', 'move', 'duplicate', 'wrap', 'prop'].includes(type) || Object.keys(changes).some((key) => ROOM.test(key))

/** What the editor says of a block, in the words for the widgets that it is made of. */
function ofBlocks(mod, edit) {
  if (!edit.joined) return edit
  const isWrap = edit.type === 'wrap' && (!edit.last || edit.last === edit.id)
  const headOf = (id) => (mod.elements.has(id) ? movesAs(mod, mod.elements.get(id), isWrap).id : id)
  const ends = /^(move|remove|duplicate|wrap)$/.test(edit.type) ? { id: headOf(edit.id), ...(edit.last && { last: headOf(edit.last) }) } : {}
  return { ...edit, ...ends, ...(edit.place && { place: inCode(mod, edit.place) }) }
}

/** The file after one edit, read already. */
export function applyDart(mod, told) {
  if (!Object.hasOwn(change, told.type)) throw new EditError('Во Flutter такую правку сделать нельзя. Попросите Claude.')
  const edit = ofBlocks(mod, told)
  const handed = (now) => inSteps(now, (s, one) => handContext(s, one, mod))
  const changed = withoutUnasked(mod, handed(withOwn(mod, withPairs(mod, handed(change[edit.type](mod, edit)), edit))))
  const moved = () => {
    const now = named(changed, edit.uid)
    if (/^(move|insert)$/.test(edit.type)) checkEnds(mod, now, edit)
    return withRoom(mod, now, edit)
  }
  const placed = inSteps(isMoving(edit) ? moved() : changed, nameConstants)
  const now = checkAsserts(mod, withoutRowsIn(withSureNames(mod, withImports(mod, placed))))
  if (hasUnsaid(now.code) && !hasUnsaid(mod.code)) throw unseen()
  return now
}
