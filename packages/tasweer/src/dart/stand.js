// How a block stands where an edit has put it. A field takes all the room that its row has, and a list all of the page, and neither can do without an end of that. So what has none
// in its new place is told how much there is for it: a share of the row, or a size. Where neither helps, the edit is not done.
import { EditError } from '../errors.js'
import { bornId, bornIn } from '../ids.js'
import { markOf } from './lex.js'
import { redress } from './look.js'
import { librariesNow } from './module.js'
import { narrowAt } from './narrow.js'
import { Pen } from './pen.js'
import { fateOf, GONE, isEnded, isMeasured, isStretched, mainOf, siteOf, standsIn, STOPS, UNKNOWN, WANTS, WHOLE, WORSE } from './room.js'
import { remove, rowOf } from './rows.js'
import { standsFor } from './shells.js'
import { isPiece } from './spans.js'
import { standing } from './standing.js'
import { inSteps } from './steps.js'
import { countsOf, habitOf, sizedAs } from './units.js'
import { argOf, bare, fixedBy, fixPoints, isCounted, madeIn, unfix } from './values.js'

/**
 * @typedef {import('./room.js').Axis} Axis
 * @typedef {{ element: object, axis: Axis, fate: number }} Trouble a widget that has no end where it stands, and what becomes of it
 */

const AXES = /** @type {Axis[]} */ (['x', 'y'])
/** What a widget gets along an axis where nobody has said how large it is. */
const SIZE = { x: { name: 'width', property: 'w', kind: 'across', size: '200' }, y: { name: 'height', property: 'h', kind: 'along', size: '300' } }
const isFlex = ({ tag }) => /^(Row|Column|Flex)$/.test(tag)
/** All that a widget of this kind is, is a share of its row. */
const isShare = ({ tag }) => /^(Expanded|Flexible|Spacer)$/.test(tag)
const shareOf = ({ around }) => around.findLast((call) => /^(Expanded|Flexible)$/.test(madeIn(call).name)) ?? null

/** What the app begins with: `runApp(ProviderScope(…))`. */
const isApp = (element) => Boolean(element) && !element.holds && element.way.some((node) => node.type === 'Call' && /^run(App|Widget)$/.test(node.callee.name))

const valueIn = (mod, { node, way, look }) => ({ node, site: siteOf(way, { unit: mod.unit, abroad: look?.at.abroad }) })
/** What a widget of the app can only stand in, by what it says of itself: a row, or a stack. */
export const homeFor = (mod, element) => standsIn(valueIn(mod, element))
/** These stand between a row and what they hold, and a share of that row means nothing in them. */
const BOXES = /^(Row|Column|Flex|(Indexed)?Stack|Wrap|((Animated)?(Container|Padding|Align|Opacity))|Center|(Sized|Constrained|Colored|Decorated|Fitted|FractionallySized)Box|AspectRatio|Card|Material|Ink(Well|Response)?|GestureDetector|Clip\w+|SafeArea|Scaffold|ListView|GridView|SingleChildScrollView)$/
const fitsIn = { row: isFlex, stack: ({ tag }) => /^(Indexed)?Stack$/.test(tag) }
const isBox = ({ tag }) => BOXES.test(tag.split('.')[0])
/** Whether a widget stands in a row or a stack by what it says of itself, in code that works as it is: in other boxes it would mean nothing, and a page stands in none. */
export function isAtHome(mod, element) {
  const parent = mod.elements.get(element.parent)
  return !element.page && !(parent && isBox(parent) && !fitsIn.row(parent) && !fitsIn.stack(parent)) && homeFor(mod, element) !== null
}
/** What has come to stand in something by an edit has to be able to. */
function checkHomes(before, now) {
  for (const element of now.elements.values()) {
    const [parent, was] = [now.elements.get(element.parent), before.elements.get(element.id)]
    if (!parent || was?.parent === parent.id || !isBox(parent)) continue
    const home = homeFor(now, element)
    if (home && !fitsIn[home](parent)) throw new EditError(`${element.tag} ${home === 'row' ? 'делит место со своими соседями, поэтому стоять может только в ряду или в колонке.' : 'встаёт поверх других блоков на своё место, поэтому стоять может только в слоях.'}`)
  }
}
export const endOf = (mod, element, axis) => isEnded(element.way.slice(0, -1), axis, { unit: mod.unit, isShare: isShare(element) })
/** Whether there is an end where a widget stands that it can be stretched to: false where there is none, undefined when nobody can tell. */
const hasEnd = (mod, element, axis) => {
  const end = endOf(mod, element, axis)
  return end === null ? false : end
}
const fateIn = (mod, element, axis) => fateOf(valueIn(mod, element), axis, endOf(mod, element, axis) === null)
/** The row that a widget stands in, if that goes along an axis. */
function rowAlong(mod, { parent }, axis) {
  const row = parent ? mod.elements.get(parent) : null
  return row && isFlex(row) && mainOf(valueIn(mod, row)) === axis ? row : null
}
const inRow = (mod, row) => [...mod.elements.values()].filter((one) => one.parent === row.id)

const noEnd = (axis) => new EditError(axis === 'x' ? 'Ширина здесь ничем не ограничена, растягиваться некуда. Задайте её числом.' : 'Высота здесь ничем не ограничена, растягиваться некуда. Задайте её числом.')
const unsized = (axis) => new EditError(`Без ${axis === 'x' ? 'ширины' : 'высоты'} этому блоку здесь не хватит границы, и экран сломается. Сначала задайте размер ему или блоку вокруг.`)
const lone = () => new EditError('Свободному месту здесь некуда растянуться: оно бывает только в ряду или колонке с границей.')
const whole = () => new EditError('Это всё приложение целиком, рядом с ним ничего не поставить.')

/**
 * A widget is as wide as the row that it stands in by a share of that, and not by a size without an end.
 * @param {Record<string, string | null>} changes of a look
 */
export function asShares(mod, element, changes) {
  const next = { ...changes }
  for (const axis of AXES) {
    const { property } = SIZE[axis]
    if (next[`/${property}`] !== `${property}-full` || hasEnd(mod, element, axis) !== false) continue
    const row = rowAlong(mod, element, axis)
    if (!row || hasEnd(mod, row, axis) === false) throw noEnd(axis)
    Object.assign(next, { [`/${property}`]: null, '/stretch': 'flex-1' })
  }
  return next
}

/** Gives the widgets that an edit has brought the ids that they are going to have. */
export function named(mod, uid) {
  const fresh = [...mod.elements.values()].filter((element) => !element.mark)
  if (!fresh.length) return mod
  const next = bornIn(mod, uid)
  return inSteps(mod, (s) => fresh.forEach(({ node, id }) => s.appendLeft((node.types ?? node.args).start, markOf(uid ? next() : id))))
}

/** Writes at a widget, which may have no look of its own. */
const penOf = (s, mod, { way, look }) => new Pen(s, mod, way, look ?? { needs: new Set(), at: { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way } })
/** Puts a widget around another one. `told` is what it is told beside that, and `isConst` whether it can be made once for the whole app. */
export function around(s, mod, element, name, told = '', isConst = !isCounted(told)) {
  const { cover, way } = element
  const up = way.slice(0, way.indexOf(cover))
  const points = isConst || !fixedBy(up) ? [] : fixPoints(cover)
  const isWhole = points[0] === cover.start
  if (!isConst) unfix(s, mod, [...up, cover])
  if (!isWhole) for (const at of points) s.appendRight(at, 'const ')
  penOf(s, mod, element).wrap(cover, name, told, isConst, isWhole ? 'const ' : '')
}
/** The same for something that others can see, and that can be chosen later. */
const holding = (mod, edit, name, n) => `${name}${markOf(bornId(mod.file, edit.uid, 1010 + n))}`

/** Takes away what says how the widgets of a row share the room that is left. */
function unshare(s, mod, row) {
  const pen = penOf(s, mod, row)
  const gone = new Set()
  for (const element of inRow(mod, row)) {
    const share = shareOf(element)
    if (share) pen.unwrap(share, argOf(share, 'child').value)
    if (!isShare(element)) continue
    // What it holds may be no block for the editor, `Expanded(child: _top())`, and stays all the same.
    const held = argOf(element.node, 'child')?.value
    if (held) {
      pen.unwrap(element.node, held)
      continue
    }
    const isAll = element.listNode && (element.whole === element.node || (element.whole?.type === 'IfElement' && !element.whole.no && element.whole.yes === element.node))
    if (isAll) gone.add(element.whole)
    else s.overwrite(element.node.start, element.node.end, 'SizedBox.shrink()')
  }
  if (gone.size) remove(s, mod, rowOf(argOf(row.node, 'children').value), ...gone)
}

/** How large the place was that a widget comes from, as the code there says it. */
function sizeBefore(before, id, axis) {
  for (let up = before.elements.get(id)?.holds, n = 0; up && n < 3; up = up.holds, n++) {
    const size = argOf(up.node, SIZE[axis].name)?.value
    const text = size && before.code.slice(size.start, size.end)
    if (/^\d+(\.\d+)?(\.[a-z]{1,2})?$/.test(text)) return text
  }
  return null
}
/** Tells a widget how much there is for it. A list goes on by itself, and is as long as what it shows. */
function sized(s, mod, element, axis, { edit, before, n }) {
  const { name, property, kind, size } = SIZE[axis]
  const has = (one) => element.told.some((told) => told.name === one)
  if (has('shrinkWrap') && has('physics') && mainOf(valueIn(mod, element)) === axis) {
    const physics = argOf(element.node, 'physics') ? {} : { physics: 'const NeverScrollableScrollPhysics()' }
    return penOf(s, mod, element).many(element.node, { shrinkWrap: 'true', ...physics })
  }
  const text = sizeBefore(before, element.id, axis) ?? sizedAs(size, kind, habitOf(countsOf(mod), librariesNow().counts?.()))
  // A box says itself how large it is.
  if (/^(Animated)?Container$/.test(element.tag) && element.className?.can.includes(property) && !argOf(element.node, name)) return penOf(s, mod, element).many(element.node, { [name]: text })
  around(s, mod, element, holding(mod, edit, 'SizedBox', n), `${name}: ${text}, `)
}

/** What stands in a row without being written out there, `[shell, Text('Текст')]`: no block for the editor, but it needs its room as well. */
function namedIn(mod, row) {
  const attr = argOf(row.node, 'children')
  const list = bare(attr?.value)
  if (list?.type !== 'List') return []
  const known = new Set(inRow(mod, row).flatMap(({ unitNode, whole, top, node }) => [unitNode, whole, top, node]))
  const found = []
  const visit = (way) => {
    const unit = way.at(-1)
    if (unit.type === 'IfElement') [unit.yes, unit.no].filter(Boolean).forEach((one) => visit([...way, one]))
    else if (!known.has(unit) && !/^(ForElement|Spread|Maybe)$/.test(unit.type)) found.push({ tag: '', node: unit, cover: unit, way, around: [], told: [], parent: row.id, holds: row })
  }
  for (const unit of list.list) visit([...row.way, row.node.args, attr, list, unit])
  return found
}
/**
 * All in a file that an edit may have left without an end: what it has brought or changed, what stands in that, and all around it.
 * @param {(row: object) => boolean} isFresh whether what stands in a row has come to stand in one with the edit
 */
function near(mod, ids, isFresh) {
  const found = new Set()
  for (const element of mod.elements.values()) {
    if (ids.has(element.id)) for (let up = element; up; up = up.holds) found.add(up)
    if (element.holds && ids.has(element.holds.id)) found.add(element)
  }
  return [...mod.elements.values()].filter((element) => found.has(element) && !isPiece(element)).flatMap((element) => [element, ...(isFlex(element) && isFresh(element) ? namedIn(mod, element) : [])])
}
/** The widget that a new one is a copy of, where that stands beside it: the two have the same room. */
function twinOf(before, now, element) {
  const isNew = ({ id }) => !before.elements.has(id)
  const all = [...now.elements.values()]
  /** A widget and all that it holds, be it that a function gives that. */
  const within = ({ id }) => all.filter((one) => {
    for (let at = one; at; at = standing(at).holds) if (at.id === id) return true
    return false
  })
  for (let top = element; top && isNew(top); top = standing(top).holds) {
    const { listNode } = standing(top)
    const list = listNode ? within(top) : []
    const nth = list.indexOf(element)
    if (nth < 0) continue
    for (const other of all) {
      if (standing(other).listNode !== listNode || isNew(other)) continue
      const twins = within(other)
      if (twins.length === list.length && twins.every(({ tag }, n) => tag === list[n].tag)) return before.elements.get(twins[nth].id) ?? null
    }
  }
  return null
}
/** Whether only things of one kind can stand there, as the items of a menu do. Nothing goes around such a thing, and what holds it knows how large it is. */
export const isNarrow = ({ code, unit }, { way, cover }) => {
  const up = way.slice(0, way.indexOf(cover))
  const narrow = narrowAt([...up, cover], { code, scope: unit, libraries: librariesNow().libraries, way: up })
  return Boolean(narrow) && !narrow.word
}
/** @returns {Trouble[]} what has lost its end by an edit. What had none before is not for this edit to put right. */
function troublesIn(before, now, ids, isFresh) {
  return near(now, ids, isFresh).flatMap((element) => AXES.flatMap((axis) => {
    if (hasEnd(now, element, axis) !== false) return []
    const fate = fateIn(now, element, axis)
    if (fate < WORSE || isNarrow(now, element)) return []
    const isLost = (one) => hasEnd(before, one, axis) === false && fateIn(before, one, axis) >= GONE
    // A copy is as its block is: what that has done without is not for this edit to put right either.
    const was = before.elements.get(element.id) ?? twinOf(before, now, element)
    const isOld = Boolean(was) && (fate < GONE ? hasEnd(before, was, axis) === false : isLost(was))
    return isOld ? [] : [{ element, axis, fate }]
  }))
}

/**
 * Puts right what an edit has left without an end.
 * @param {object} before the file as it was
 * @param {object} now the file with the edit, where all that it has brought has an id
 * @returns {object} the file with all of it that works
 */
export function withRoom(before, now, edit) {
  const { changes = {} } = edit
  const isTurned = Object.hasOwn(changes, '/direction')
  // What somebody has told a widget himself is not told otherwise behind his back.
  const isTold = edit.type === 'prop' || (edit.type === 'class' && !isTurned)
  let mod = now
  const asked = [edit.id, edit.target, edit.last]
  if (edit.type !== 'prop' && [edit.id, edit.place?.before, edit.place?.after].some((id) => isApp(before.elements.get(id)))) throw whole()
  const ids = new Set([...mod.elements.keys()].filter((id) => !before.elements.has(id) || asked.includes(id)))
  for (const element of mod.elements.values()) if (ids.has(element.id) && element.tag === 'Spacer' && element.parent && !isFlex(mod.elements.get(element.parent))) throw lone()
  checkHomes(before, mod)

  const isNew = ({ id }) => !before.elements.has(id)
  const isFresh = (row) => isNew(row) || (isTurned && row.id === edit.target)
  for (let n = 0; n < 40; n++) {
    const troubles = troublesIn(before, mod, ids, isFresh)
    if (troubles.some(({ fate }) => fate === WHOLE)) throw whole()
    const change = mending(mod, troubles, { edit, before, n, isTurned, isTold, isNew })
    if (!change) return mod
    mod = inSteps(mod, change)
  }
  throw new EditError('С этой правкой блокам не хватит места, поэтому она не сделана.')
}

/**
 * The next thing to put right.
 * @param {Trouble[]} troubles from the outermost widget to the innermost
 * @returns {((s: import('magic-string').default) => void) | null}
 */
function mending(mod, troubles, { edit, before, n, isTurned, isTold, isNew }) {
  /** The shares in a row that has no end for them. */
  const sharesIn = ({ element, axis }) => (isFlex(element) && mainOf(valueIn(mod, element)) === axis ? inRow(mod, element).filter((one) => shareOf(one) || isShare(one)) : [])
  /** Whether one of them cannot do without. */
  const isNeeded = (axis) => (one) => (isShare(one) ? !isTurned : fateIn(mod, one, axis) >= WANTS)
  const isLoose = (trouble) => sharesIn(trouble).length > 0 && !sharesIn(trouble).some(isNeeded(trouble.axis))
  const target = mod.elements.get(edit.target)
  /** A row that has come from somewhere else has its blocks as somebody has written them. */
  const isWritten = (row) => Boolean(edit.from) && isNew(row)

  for (const trouble of troubles) {
    const { element, axis, fate } = trouble
    if (isLoose(trouble) && !isTold) return (s) => unshare(s, mod, element)
    const row = rowAlong(mod, element, axis)
    if (!row || shareOf(element) || isShare(element)) continue
    const end = hasEnd(mod, row, axis)
    // A line between two blocks is not for the other direction.
    if (fate >= WANTS && !(isTurned && fate === GONE)) {
      if (end !== false && target && element === standsFor(mod, target) && edit.changes?.['/stretch'] === null) throw unsized(axis)
      if (end !== false) return (s) => around(s, mod, element, 'Expanded')
    } else if ((axis === 'x' || fate === UNKNOWN) && fate <= UNKNOWN && (end || (end !== false && isNew(row))) && !isWritten(row) && !inRow(mod, row).some((one) => shareOf(one) || isShare(one))) return (s) => around(s, mod, element, 'Flexible')
  }

  const trouble = troubles.findLast(({ fate }) => fate >= (isTurned ? STOPS : GONE))
  if (!trouble) return null
  const { element, axis } = trouble
  if (sharesIn(trouble).length) {
    const isMoved = ['insert', 'move'].includes(edit.type) && sharesIn(trouble).some(isShare)
    if (isMoved) throw lone()
    if (isTold) throw noEnd(axis)
    return (s) => unshare(s, mod, element)
  }
  if (isFlex(element) && mainOf(valueIn(mod, element)) !== axis && isStretched(valueIn(mod, element))) {
    const isAsked = edit.changes?.['/items'] === 'items-stretch' && element.id === edit.target
    if (isAsked && !isMeasured(valueIn(mod, element))) throw noEnd(axis)
    if (isAsked || (!isTurned && isMeasured(valueIn(mod, element)))) return (s) => around(s, mod, element, holding(mod, edit, axis === 'x' ? 'IntrinsicWidth' : 'IntrinsicHeight', n))
    if (isTold) throw noEnd(axis)
    return (s) => void redress(s, mod, { ...element.look, room: {}, asks: element.className.asks }, element.way, { '/items': 'items-start' })
  }
  if (isTold) throw unsized(axis)
  // At the end of a tile a row is as wide as what it holds.
  if (isFlex(element) && mainOf(valueIn(mod, element)) === axis && endOf(mod, element, axis) === null) return (s) => penOf(s, mod, element).many(element.node, { mainAxisSize: 'MainAxisSize.min' })
  return (s) => sized(s, mod, element, axis, { edit, before, n })
}
