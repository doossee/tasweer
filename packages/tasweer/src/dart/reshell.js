// Changes of a block that is several widgets in the code, one around another. Each thing goes to the widget that says it. Where none of them can, one is put there that does: a size around a button, a colour
// behind a text. And one that has nothing left to say goes again, so that the code never has more than the block needs.
import { changeClasses, MADE } from '../classes.js'
import { EditError } from '../errors.js'
import { isOpen } from './forms.js'
import { markOf } from './lex.js'
import { redress } from './look.js'
import { librariesNow } from './module.js'
import { calledOn } from './narrow.js'
import { byProperty } from './parts.js'
import { alien, Pen } from './pen.js'
import { isNone, joined, joinedLook, kindOf, placeOf, roomFor, saidBy, toBlock, toShell } from './shells.js'
import { isPiece } from './spans.js'
import { around, endOf, isAtHome, isNarrow } from './stand.js'
import { argOf, constAt, fixedBy, fixPoints, saysConst, textOf, unfix } from './values.js'

/**
 * @typedef {import('./shells.js').Block} Block
 * @typedef {import('./shells.js').Role} Role
 * @typedef {{ element: object, role: Role | 'core' }} Owner the widget that says something of a block
 */
/**
 * What is known of a change beside that what changes.
 * @typedef {object} Change
 * @property {boolean} isWhole whether it is about a block, and not about one widget of it alone
 * @property {Record<'p' | 'm', Record<string, number>>} room the room that a widget has without being told, as it is on the page
 * @property {{ x?: boolean, y?: boolean }} [fixed] whether what stands around the block says how large it is there
 * @property {() => string} born gives the next id for a widget that is new
 * @property {Map<string, { id: string, role: Role | 'core' }>} made widgets that are only there since this change, by what they are there for
 */

// --- What can be put around a block -----------------------------------------------------------------------------------------------

/** These have a meaning only right where they stand, or are all that there is to see. */
const ALONE = /^(Spacer|TableCell|LayoutId|KeepAlive|(Animated)?Positioned(Directional|Transition)?|RelativePositionedTransition|(Cupertino(Page|Tab)?)?Scaffold|\w*App)$/
/** An empty box that only keeps others apart is none that anybody would paint. */
const isGap = ({ core, members }) => members.length === 1 && /^(SizedBox(\.\w+)?|Gap|MaxGap)$/.test(core.tag) && !argOf(core.node, 'child')
const placeIn = (mod, { way }) => ({ code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way })
/** Whether a block may have more around it than it has. */
function canHold(mod, block) {
  const [{ tag, thing }, core] = [block.members[0], block.core]
  return !ALONE.test(core.tag) && !isGap(block) && !isPiece(core) && !tag.startsWith('Sliver') && !(thing.parent && librariesNow().isSliver?.(thing)) && !isNarrow(mod, block.members[0]) && !isAtHome(mod, block.members[0])
    // What is called on a widget may be there only for its own class, `Animate().toggle(…)`.
    && block.members.every((one) => calledOn(one, 'Container', placeIn(mod, one)) === one.node)
}

/** @type {WeakMap<Block, Map<keyof typeof MADE, { name: string, of: object, isTurned?: boolean, isInside?: boolean, left: string[] }>>} */
const spots = new WeakMap()
/** What a block can be told that none of its widgets says now, by what it is about, and where a widget would go that does. Of some things only a part is `left`: a picture knows its width, and not the least of it. */
function spotsIn(mod, block) {
  if (!spots.has(block)) spots.set(block, new Map(canHold(mod, block) ? findSpots(block) : []))
  return spots.get(block)
}
function findSpots(block) {
  const { owners } = joinedLook(block)
  return Object.keys(MADE).flatMap((kind) => {
    const left = MADE[kind].filter((property) => !owners.has(property))
    const spot = left.length ? roomFor(block, left[0]) : null
    return spot ? [[kind, { ...spot, left }]] : []
  })
}
/**
 * What else a block can be told than what its widgets can say now.
 * @param {object} mod
 * @param {Block} block
 * @returns {(keyof typeof MADE)[]} by what it is about
 */
export const makesOf = (mod, block) => [...spotsIn(mod, block).keys()]

/** How deep in a box each of the things is that it can say, and what those say that can become one. */
const DEEP = { m: 0, size: 1, paint: 2, radius: 2, p: 3, at: 4 }
const SAYS = { SizedBox: 'size', ConstrainedBox: 'size', ColoredBox: 'paint', Padding: 'p', Align: 'at', Center: 'at' }
/**
 * The same for the page, which shows a look on trial before the code has the widget for it: right around which of the widgets of a block that would be seen. Corners are a `clip` where something has to be cut
 * off for them, a picture or a ground that is painted already. Of what a block has in part the others are named one by one.
 * @returns {Map<object, string[]>}
 */
export function lacksIn(mod, block) {
  const found = new Map()
  for (const [kind, { name, of, isTurned, isInside, left }] of spotsIn(mod, block)) {
    const isIn = isInside || (isTurned && DEEP[kind] > DEEP[SAYS[of.tag]])
    const at = isIn ? block.members[block.members.indexOf(of) + 1] : of
    if (at) found.set(at, [...(found.get(at) ?? []), ...(name === 'ClipRRect' || (kind === 'radius' && SAYS[of.tag] === 'paint') ? ['clip'] : left.length === MADE[kind].length ? [kind] : left)])
  }
  return found
}

// --- Changes ----------------------------------------------------------------------------------------------------------------------

const penOf = (s, mod, { way, look }) => new Pen(s, mod, way, look)
const isTap = (tag) => /^Ink(Well|Response)$/.test(tag)

/** What the code says of a widget stays as it is, but the widget is a box from now on. */
function asBox(s, mod, { node, way, look, tag }, name, more = {}) {
  const pen = penOf(s, mod, { way, look })
  const { start, end } = pen.classIn(node)
  pen.letIn(node, name)
  // A box cannot be made once for the whole app, and all that it is told still can.
  if (fixedBy(way)) {
    unfix(s, mod, way)
    if (saysConst(node)) s.remove(node.start, node.start + constAt(mod.code, node).length)
    for (const at of fixPoints(node.args)) s.appendRight(at, 'const ')
  }
  s.overwrite(start, end, name)
  const told = { ...(tag === 'Center' ? { alignment: 'Alignment.center' } : {}), ...more }
  if (Object.keys(told).length) pen.many(node, told)
}

/** In what order new things are put there: what stands in others, or around them, can only be told apart once those are there. */
const RANK = ['paint', 'radius', 'size', 'p', 'at', 'opacity', 'self', 'm']
/** Puts a widget there that can say something. What it is to say comes with the next step. */
function make(s, mod, block, property, { made, born }) {
  const spot = canHold(mod, block) ? roomFor(block, property) : null
  const { core } = block
  if (!spot) throw core.look || block.members.length > 1 ? alien() : new EditError(`Вид ${core.tag} меняется только внутри него. Откройте его или оберните в ряд.`)
  const { name, of, role, isTurned } = spot
  // What is painted has the corners that could be seen so far only of a tap.
  const tapped = kindOf(property) === 'paint' ? block.members.findLast(({ tag, node }) => isTap(tag) && argOf(node, 'borderRadius')) : null
  const box = tapped ? `BoxDecoration(borderRadius: ${textOf(placeIn(mod, tapped), argOf(tapped.node, 'borderRadius').value)})` : ''
  if (isTurned) {
    asBox(s, mod, of, name, box && { decoration: box })
    return void made.set(placeOf(property), { id: of.id, role })
  }
  const id = born()
  const told = { Padding: 'padding: EdgeInsets.zero, ', Opacity: 'opacity: 1, ', ConstrainedBox: 'constraints: const BoxConstraints(), ' }[name] ?? (box && `decoration: ${box}, `)
  around(s, mod, { ...of, cover: of.node }, `${name}${markOf(id)}`, told, !/^(Container|ConstrainedBox|Ink)$/.test(name))
  made.set(placeOf(property), { id, role })
}

/**
 * Along which axes a box is only as large as what is in it, or may be. One that says where something stands in it takes all the room that there is, unless it is told not to.
 * @returns {('width' | 'height')[]}
 */
function looseIn(mod, block, { fixed }) {
  const { classes, busy } = joinedLook(block)
  const look = byProperty(classes)
  const isGiven = (property) => look.has(property) || busy.includes(property) || look.has('aspect')
  return [['x', 'w', 'width'], ['y', 'h', 'height']].flatMap(([axis, property, name]) => (isGiven(property) || fixed?.[axis] || endOf(mod, block.members[0], axis) === false ? [] : [name]))
}
/** Says for the first time where something stands in a box. */
function stand(s, mod, block, util, d) {
  const { owners } = joinedLook(block)
  const own = owners.get('innerAt')
  const loose = looseIn(mod, block, d)
  if (own && !(loose.length && /Container$/.test(own.element.tag))) return false
  const spot = own ? { of: own.element, isInside: true } : canHold(mod, block) ? roomFor(block, 'innerAt') : null
  if (!spot) throw alien()
  // In a mere padding it would be the block that has a place, and not what is in it.
  if (spot.isTurned && (!loose.length || spot.isNoBox)) {
    asBox(s, mod, spot.of, spot.name)
    if (!loose.length) d.made.set('innerAt', { id: spot.of.id, role: spot.role })
    return true
  }
  const held = spot.isInside || spot.isTurned ? argOf(spot.of.node, 'child') : null
  const { node, way, look } = held ? { node: held.value, way: [...spot.of.way, spot.of.node.args, held, held.value], look: spot.of.look } : spot.of
  const isMiddle = util === 'place-center'
  const id = d.born()
  around(s, mod, { cover: node, way, look }, `${isMiddle ? 'Center' : 'Align'}${markOf(id)}`, `${isMiddle ? '' : 'alignment: Alignment.center, '}${loose.map((name) => `${name}Factor: 1, `).join('')}`)
  d.made.set('innerAt', { id, role: 'box' })
  return true
}

/** What a widget may be told beside its look and still has nothing to say. */
const EMPTY = { child: () => true, clipBehavior: () => true, widthFactor: isOne, heightFactor: isOne }
function isOne(text) {
  return Number(text) === 1
}
/** Whether a shell says nothing any more with these changes, so that nothing is lost without it. */
function isIdle(mod, block, element, changes) {
  const held = argOf(element.node, 'child')
  // Of a box with another block in it there has to be something left.
  if (!held || (element === block.core && (block.sort !== 'box' || block.members.length < 2))) return false
  const gone = (property) => `/${property}` in changes && (!changes[`/${property}`] || isNone(changes[`/${property}`]))
  const said = saidBy(element)
  // What others may set stays there for them, and only the usual value of it goes.
  const { asks = {} } = element.className
  if (!said.size || ![...said.keys()].every((property) => gone(property) && !(property in asks)) || Object.values(changes).some((cls) => cls && !isNone(cls))) return false
  // `SizedBox(child: isDark ? null : Banner())` holds its place where there is nothing in it.
  if (isOpen(held.value, placeIn(mod, element))) return false
  return element.node.args.list.every(({ name, value }) => (EMPTY[name] ? EMPTY[name](mod.code.slice(value.start, value.end)) : SAID.test(name)))
}
/** What the look of a shell is told by. */
const SAID = /^(alignment|padding|margin|color|decoration|width|height|constraints|borderRadius|opacity)$/

/** What `Expanded` and `Positioned` say. */
const AMONG = /^(stretch|position|top|right|bottom|left)$/

/** The others in a block that have the same corners: one that cuts off what sticks out, and what is seen of a tap. */
function cornersIn(block, own) {
  return block.members.filter((element) => element !== own && element.className?.can.includes('radius') && !argOf(element.node, 'customBorder') && (/\brounded\b/.test(element.className.classes) || isTap(element.tag)))
}

/**
 * The next step of a change of a block's look: one of its widgets is written at a time.
 * @param {import('magic-string').default} s
 * @param {object} mod
 * @param {object} element the block, or the widget that is meant alone
 * @param {Change} d
 * @param {Record<string, string | null>} changes
 * @returns {Record<string, string | null>} what is left for the steps after it
 */
export function reshell(s, mod, element, d, changes) {
  if (Object.keys(changes).some((key) => !key.startsWith('/'))) throw new EditError('Во Flutter вид не меняется по ширине экрана или по нажатию. Попросите Claude.')
  const block = joined(mod, element)
  const isAlone = !d.isWhole || block.core !== element
  const { classes, owners } = isAlone ? { classes: element.className?.classes ?? '', owners: new Map() } : joinedLook(block)
  const [was, look] = [classes, changeClasses(classes, changes)].map(byProperty)
  const changed = Object.keys(changes).map((key) => key.slice(1)).filter((property) => look.get(property) !== was.get(property))
  if (!changed.length) return {}
  /** @returns {Owner | undefined} */
  const ownerOf = (property) => {
    if (isAlone) return { element, role: 'core' }
    const fresh = d.made.get(placeOf(property))
    return fresh && mod.elements.has(fresh.id) ? { element: mod.elements.get(fresh.id), role: fresh.role } : owners.get(property)
  }
  const told = (list) => Object.fromEntries(list.map((property) => [`/${property}`, look.get(property) ?? null]))
  // What is painted comes first, as others go by that.
  const first = changed.some((property) => kindOf(property) === 'paint' && look.get(property) && !ownerOf(property)) ? null : changed.find(ownerOf)
  if (!first) {
    // Room around a block can only be told apart from that in it once something is painted there, or has a size.
    const next = changed.filter((property) => !ownerOf(property)).toSorted((a, b) => RANK.indexOf(kindOf(a)) - RANK.indexOf(kindOf(b)))[0]
    if (!look.get(next)) throw alien()
    if (next !== 'innerAt' || !stand(s, mod, block, look.get(next), d)) make(s, mod, block, next, d)
    return told(changed)
  }
  if (first === 'innerAt' && !isAlone && look.get(first) && !was.has(first) && !d.made.has(first) && stand(s, mod, block, look.get(first), d)) return told(changed)
  const owner = ownerOf(first)
  const own = changed.filter((property) => ownerOf(property)?.element === owner.element)
  const rest = changed.filter((property) => !own.includes(property))
  const write = ({ element: one, role }, words) => {
    if (!one.look) throw new EditError(`Вид ${one.tag} меняется только внутри него. Откройте его или оберните в ряд.`)
    const room = role === 'room' ? { p: d.room.m } : d.room
    return toBlock(role, redress(s, mod, { ...one.look, room, asks: one.className.asks, born: d.born }, one.way, words))
  }
  const others = own.includes('radius') && !isAlone ? cornersIn(block, owner.element) : []
  const isGoing = (one, next) => !isAlone && isIdle(mod, block, one, next)
  // How a block stands among others is said around it, and stays there without this one.
  const among = own.filter((property) => AMONG.test(property))
  const inside = own.filter((property) => !among.includes(property))
  if (inside.length && isGoing(owner.element, toShell(owner.role, told(inside)))) {
    const { node } = owner.element
    penOf(s, mod, owner.element).unwrap(node, argOf(node, 'child').value)
    return told([...rest, ...among])
  }
  const left = write(owner, toShell(owner.role, told(own)))
  // The corners of all of them change in one step, so that they stay one block.
  if (!others.length || left['/radius'] !== undefined) return { ...told(rest), ...left }
  const corner = { '/radius': look.get('radius') ?? null }
  // One that is only there for the corners goes with them, once the others have none.
  const going = others.filter((one) => isGoing(one, corner))
  for (const one of others) if (!going.includes(one)) write({ element: one, role: 'core' }, corner)
  return { ...told(rest), ...left, ...(going.length ? corner : {}) }
}
