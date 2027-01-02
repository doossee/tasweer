// In Flutter a block of a page is several widgets, one around another: `SizedBox > Container > Padding > Column` has its size in the first, its colour in the next, then the room around what is in it, and
// the last one knows the way that goes. A person sees one block with all of that, as on any site. So here they are one again: the innermost of them is the block, and the others are its shells, which only
// say more of it. Nothing of this changes the code. A shell stays a widget that can be found by its own id, but what is known of a block, and what is done with it, is that of all of them together.
import { classKey, tokens } from '../classes.js'
import { OF_FLUTTER } from './libraries.js'
import { isLone } from './lone.js'
import { standing } from './standing.js'
import { argOf, bare } from './values.js'

/** Widgets that say something of the one in them, and nothing else. */
const SHELL = /^((Animated)?(Container|Padding|Align|Opacity)|Ink|Center|DecoratedBox|ColoredBox|ClipRRect|Material|Card|SizedBox|ConstrainedBox|AspectRatio)$/
/** What nobody sees at all: it answers to a finger, or keeps others out of the way of something. */
const CLEAR = /^(InkWell|InkResponse|GestureDetector|MouseRegion|Listener|RepaintBoundary|KeyedSubtree|Hero|(Merge|Exclude|Block)?Semantics|AbsorbPointer|IgnorePointer|ClipRect|IntrinsicHeight|IntrinsicWidth|Scrollbar|RefreshIndicator|SafeArea|Tooltip)$/

/**
 * What a block is by its innermost widget. What lays others out, and words, can have all that a box has. A list that scrolls keeps the room in it itself, and a picture is as large as it says. An icon
 * says its size in another way, and whatever else there is draws itself.
 * @type {[RegExp, keyof typeof TAKES][]}
 */
const SORTS = [
  [/^(Row|Column|Flex|Wrap|Stack|IndexedStack)$/, 'lays'],
  [/Text$/, 'says'],
  [/^(ListView|GridView|BoxScrollView|CustomScrollView|SingleChildScrollView)$/, 'rolls'],
  [/^(Image|FadeInImage|SvgPicture|CachedNetworkImage|ExtendedImage)$/, 'shows'],
  [/^(Icon|ImageIcon)$/, 'signs'],
]
const ALL = ['at', 'p', 'paint', 'radius', 'size', 'opacity', 'm', 'self']
/**
 * What may be said of each of them from around it: where its content stands, the room around that, what is painted there and with which corners, a size, how much is seen through it, and the room around all.
 * Each of them may also be told where it stands itself in the place that there is for it.
 */
const TAKES = { lays: ALL, says: ALL, box: ALL, rolls: ['paint', 'radius', 'size', 'opacity', 'm', 'self'], shows: ['radius', 'size', 'opacity', 'm', 'self'], signs: ['opacity', 'm', 'self'], draws: ['size', 'opacity', 'm', 'self'] }

const KINDS = { innerAt: 'at', selfAt: 'self', bg: 'paint', bgAt: 'paint', radius: 'radius', shadow: 'paint', w: 'size', h: 'size', minW: 'size', maxW: 'size', minH: 'size', maxH: 'size', aspect: 'size', opacity: 'opacity' }
/** What a property of a look is about, in the words of `TAKES`. Null for one that only the block itself can say. */
export const kindOf = (property) => KINDS[property] ?? (property.startsWith('border') ? 'paint' : /^[pm][xytrbl]?$/.test(property) ? property[0] : null)

/** What some of them have without saying so. */
const SURE = { Card: ['bg', 'radius', 'shadow', 'm'], Material: ['bg'], 'SizedBox.expand': ['w', 'h'], 'SizedBox.shrink': ['w', 'h'], 'SizedBox.square': ['w', 'h'], 'SizedBox.fromSize': ['w', 'h'] }
/** The name of a widget of Flutter, `SizedBox.expand`. Others may have such a name and be something else. */
const nameOf = ({ thing, tag }) => (OF_FLUTTER.test(thing.unit.path) ? tag : '')
const classOf = (element) => nameOf(element).split('.')[0]
/** Whether a widget may be a shell of the one in it. */
export const isShell = (element) => SHELL.test(classOf(element)) || CLEAR.test(classOf(element))

/** What a shell is told about its look, by names. Of a picture behind a box or of a shade from one colour to another the look may have no word. */
const TOLD = { alignment: ['innerAt'], padding: ['p'], margin: ['m'], color: ['bg'], decoration: ['bg', 'borderWidth', 'shadow', 'radius'], foregroundDecoration: ['bg'], width: ['w'], height: ['h'], constraints: ['minW', 'maxW', 'minH', 'maxH', 'w', 'h'], dimension: ['w', 'h'], borderRadius: ['radius'], clipper: ['radius'], shape: ['radius'], elevation: ['shadow'], opacity: ['opacity'], aspectRatio: ['aspect'] }
export const isNone = (cls) => /^([pm][xytrbl]?-0|shadow-(0|none))$/.test(cls)
/** What a widget says of its look and a shell may say too: each property with its class, or null where the code decides. One that says that there is no room has none. */
export function saidBy(element) {
  const { classes = '', busy = [] } = element.className ?? {}
  // What is seen of one when it is pressed is not its look.
  if (CLEAR.test(classOf(element))) return new Map()
  const own = new Map(tokens(classes).map((cls) => [classKey(cls)?.slice(1), cls]).filter(([property]) => property && kindOf(property)))
  for (const property of busy) if (!own.has(property) && kindOf(property)) own.set(property, null)
  const name = nameOf(element)
  const isSaid = (property) => own.has(property) || (/^[pm]$/.test(property) && [...own.keys()].some((one) => kindOf(one) === property))
  for (const property of SURE[name] ?? SURE[name.split('.')[0]] ?? []) if (!isSaid(property)) own.set(property, null)
  if (SHELL.test(classOf(element))) for (const { name: told } of element.node.args.list) if (TOLD[told] && !TOLD[told].some(isSaid)) own.set(TOLD[told][0], null)
  // Ink needs something to be seen on, and that is not seen itself.
  if (name === 'Material' && (/^bg-(\w+\.)?transparent$/.test(own.get('bg')) || element.props.type === 'transparency')) own.delete('bg')
  return new Map([...own].filter(([, cls]) => !cls || !isNone(cls)))
}

/**
 * A widget as a shell sees it, or one that there is not yet.
 * `isPadding` and `isPlacer` are those that do nothing else: they give room to what is in them, or say where that stands.
 * @typedef {{ name: string, said: Map<string, string | null>, isClear: boolean, isPadding: boolean, isPlacer: boolean }} Shell
 */
/** @returns {Shell} */
const shellOf = (element, said = saidBy(element)) => {
  const name = classOf(element)
  return { name, said, isClear: CLEAR.test(name), isPadding: /^(Animated)?Padding$/.test(name), isPlacer: /^(Center|(Animated)?Align)$/.test(name) }
}

/**
 * What is known of a block from the inside out: what is said so far, and what it `has` of what `TAKES` counts up. `own` is what the innermost widget can say itself.
 * @typedef {{ sort: keyof typeof TAKES, said: Map<string, string | null>, has: Set<string>, own: Set<string> }} Inside
 */
/** @returns {Inside} */
function startOf(core, more = []) {
  const sort = isShell(core) ? 'box' : SORTS.find(([name]) => name.test((core.look?.tag ?? '').split('.')[0]))?.[1] ?? 'draws'
  const { can = [], busy = [] } = core.className ?? {}
  const said = new Map([...saidBy(core), ...more])
  return { sort, said, has: new Set([...said.keys()].map(kindOf)), own: new Set(sort === 'box' ? [] : [...can, ...busy]) }
}

/**
 * What a widget is to the block in it. `room` is a padding around something that is painted or has a size: in the words of a look that is a margin. `self` says where the block stands in the place that there is
 * for it, and not where something stands in the block.
 * @typedef {'box' | 'room' | 'self' | 'clear'} Role
 */

/** Whether corners go for all that is painted: one that only cuts them off does so for whatever is in it, and two that say them have to say the same. */
function areOne(outer, { said, has }) {
  if (said.has('radius')) return outer.said.has('radius') && said.get('radius') !== null && said.get('radius') === outer.said.get('radius')
  return !outer.said.has('radius') || !has.has('paint') || outer.name === 'ClipRRect'
}
/** Whether that what a widget says of one kind can be said around what there is. */
function isAround(kind, outer, { sort, said, has, own }) {
  if (!TAKES[sort].includes(kind)) return false
  const isTwice = [...outer.said.keys()].some((property) => kindOf(property) === kind && said.has(property))
  const hasNone = (...kinds) => !kinds.some((one) => has.has(one))
  switch (kind) {
    case 'at': return hasNone('at', 'paint', 'radius', 'size', 'm', 'self') && !own.has('innerAt')
    case 'p': return hasNone('p', 'paint', 'radius', 'size', 'm', 'self')
    case 'paint': return !isTwice && hasNone('opacity', 'm', 'self')
    case 'radius': return hasNone('opacity', 'm', 'self') && (TAKES[sort].includes('paint') || outer.name === 'ClipRRect')
    case 'size': return !isTwice && hasNone('m', 'self') && !own.has('size')
    default: return hasNone(kind)
  }
}
/** @param {Shell} outer @param {Inside} inside @param {Shell[]} further what stands around the two @returns {Role | null} null for one that is another block, with this one in it */
function roleOf(outer, inside, further) {
  const kinds = [...new Set([...outer.said.keys()].map(kindOf))]
  const isPainted = kinds.includes('paint') || kinds.includes('radius')
  if (kinds.every((kind) => isAround(kind, outer, inside)) && (!isPainted || areOne(outer, inside))) {
    if (!outer.isPlacer || isBox(withShell(inside, outer, 'box'), further)) return outer.isClear || kinds.every((kind) => kind === 'opacity') ? 'clear' : 'box'
  }
  // In a box of another block it is that one which says where something stands in it.
  if (outer.isPlacer) return inside.has.has('self') || isBox({ sort: 'box', said: outer.said, has: new Set(kinds), own: new Set() }, further) ? null : 'self'
  return outer.isPadding && !inside.has.has('m') ? 'room' : null
}
/** Whether there is a box around that in which something stands in its place: one that is painted, or has a size. Without that nobody sees more than the thing itself, somewhere on the page. */
function isBox(inside, [outer, ...further]) {
  const role = outer && roleOf(outer, inside, further)
  if (!role) return false
  return (role === 'box' && [...outer.said.keys()].some((property) => /^(paint|radius|size|p)$/.test(kindOf(property)) && !outer.isPadding)) || isBox(withShell(inside, outer, role), further)
}
/** What a property of a shell is for the block. */
const AS = { room: (property) => property.replace(/^p/, 'm'), self: (property) => property.replace(/^innerAt$/, 'selfAt') }
const asSaid = (role, property) => AS[role]?.(property) ?? property
/** @returns {Inside} */
function withShell(inside, { said }, role) {
  const next = [...said].map(([property, cls]) => [asSaid(role, property), cls])
  return { ...inside, said: new Map([...inside.said, ...next]), has: new Set([...inside.has, ...next.map(([property]) => kindOf(property))]) }
}
/** What each of some shells is to what is in it, from the inside out, as far as they belong together. */
function rolesOf(core, shells) {
  const roles = []
  for (let inside = core, i = 0; i < shells.length; i++) {
    const role = roleOf(shells[i], inside, shells.slice(i + 1))
    if (!role) break
    roles.push(role)
    inside = withShell(inside, shells[i], role)
  }
  return roles
}

// --- Which widgets are one block --------------------------------------------------------------------------------------------------

/**
 * A block of a page: the widgets that it is made of, from the outside in, and what each of the shells is to it. The last of them is the block itself.
 * @typedef {{ core: object, members: object[], roles: (Role | 'core')[], sort: keyof typeof TAKES }} Block
 */

/** The widget that holds another one and nothing else, where the code says both right there. */
function aroundOf(element) {
  const { holds, slot, around, node } = element
  return holds && slot?.holder === holds && slot.attr.name === 'child' && !around.length && bare(slot.attr.value) === node && isShell(holds) ? holds : null
}
const held = new WeakMap()
/** What each shell in a file holds. */
function innersOf(mod) {
  if (!held.has(mod)) held.set(mod, new Map([...mod.elements.values()].flatMap((element) => { const outer = aroundOf(element); return outer ? [[outer, element]] : [] })))
  return held.get(mod)
}

const known = new WeakMap()
/**
 * The block that a widget belongs to.
 * @param {object} mod
 * @param {object} element
 * @returns {Block}
 */
export function joined(mod, element) {
  if (known.has(element)) return known.get(element)
  const inners = innersOf(mod)
  let core = element
  while (inners.has(core)) core = inners.get(core)
  const outers = []
  for (let outer = aroundOf(core); outer; outer = aroundOf(outer)) outers.push(outer)
  for (const shells = outers.map((outer) => shellOf(outer)); core; core = outers.shift()) {
    const start = startOf(core)
    const roles = rolesOf(start, shells)
    const around = outers.splice(0, roles.length)
    shells.splice(0, roles.length + 1)
    const block = { core, members: [...around.toReversed(), core], roles: [...roles.toReversed(), 'core'], sort: start.sort }
    for (const member of block.members) known.set(member, block)
  }
  return known.get(element)
}
/** What stands on the page for a block: the outermost of its widgets. A widget that is asked for and only says more of one is meant itself. */
export function standsFor(mod, element) {
  const { core, members } = joined(mod, element)
  return core === element ? members[0] : element
}
/** Whether there is a place for one alone. In a list a block has its place among others. */
const isOnly = (mod, element) => !element.list || isLone(mod, element)
/**
 * What goes along with a block, and what others come to stand beside. In a list that is all of it. In a place for one alone, a page or a card, the widget that says where something stands there belongs to the
 * place, and so does one that keeps it clear of the edges of the screen: whatever comes there next stands in the same way.
 * @param {boolean} [isInside] whether it is about what comes between a block and its place: that takes over from the block where it stands
 */
export function movesAs(mod, element, isInside = false) {
  const { core, members, roles } = joined(mod, element)
  if (core !== element) return element
  const isAlone = isOnly(mod, standing(members[0]))
  return isAlone || isInside ? members[members.findLastIndex((one, i) => roles[i] === 'self' || (isAlone && one !== core && classOf(one) === 'SafeArea')) + 1] : members[0]
}
/** The widget of a block that is as large as the block is on the page: the outermost box of one that holds others, or words. What draws itself is seen by itself, whatever room there is around it. @param {Block} block */
export const faceOf = ({ core, members, roles, sort }) => (/^(lays|says|box)$/.test(sort) ? members[roles.findIndex((role) => role === 'box' || role === 'core')] : core)
/** Whether a widget only says more of a block. */
export const isPartOf = (mod, element) => joined(mod, element).core !== element
/** What holds the words of a badge, or nothing where there is none: an icon may come to them, and then that holds both. So it is with words that are a whole page or component, as nothing comes beside one. @param {Block} block */
export function holderIn(mod, block) {
  const isBadge = () => shellsIn(block).some(({ role, shell }) => role === 'box' && [...shell.said.keys()].some((property) => kindOf(property) === 'paint'))
  return block.sort === 'says' && block.roles.includes('box') && (isBadge() || !standing(movesAs(mod, block.core)).list) ? block.members[block.roles.lastIndexOf('box')] : null
}
/**
 * A place beside a block or in it, by the widgets that stand for that in the code.
 * @template {{ into?: string, before?: string, after?: string }} Place
 * @param {Place} place
 * @returns {Place}
 */
export function inCode(mod, place) {
  const [side] = ['into', 'before', 'after'].filter((one) => place[one])
  const element = mod.elements.get(place[side])
  if (!element) return place
  const block = joined(mod, element)
  return { ...place, [side]: (side === 'into' ? (block.core === element && holderIn(mod, block)) || element : movesAs(mod, element)).id }
}

// --- What is known of a block -----------------------------------------------------------------------------------------------------

/** The shells of a block from the inside out. @param {Block} block */
const shellsIn = ({ members, roles }) => members.slice(0, -1).map((element, i) => ({ element, role: roles[i], shell: shellOf(element) })).reverse()
/** Whether widgets are to one another what they have been. One that has said nothing so far may be a box from now on, and no more than that. */
const isSame = (roles, before) => roles.length === before.length && roles.every((role, i) => (AS[role] ?? AS[before[i]] ? role === before[i] : true))
/** Whether a block stays what it is when one of its widgets says one thing more: a colour for a box inside of a padding would leave that outside. */
function isWholeWith(block, element, property) {
  const shells = shellsIn(block)
  const more = [[property, null]]
  const next = shells.map((one) => (one.element === element ? { ...one.shell, said: new Map([...one.shell.said, ...more]) } : one.shell))
  return isSame(rolesOf(startOf(block.core, element === block.core ? more : []), next), shells.map((one) => one.role))
}

/** All that is said of the room on one side of a box is said in one place, and so is whatever belongs to what is painted, or to a size. */
export const placeOf = (property) => (/^[pm]$/.test(kindOf(property)) ? kindOf(property) : property)
const GROUPS = { radius: 'paint' }
const groupOf = (property) => GROUPS[kindOf(property)] ?? kindOf(property)

/** A class of a shell in the words for the block, and back. @type {Record<string, [RegExp, string][]>} */
const WORDS = { room: [[/^p(?=[xytrbl]?-)/, 'm'], [/^m(?=[xytrbl]?-)/, 'p']], self: [[/^place-/, 'stand-'], [/^stand-/, 'place-']] }
const said = (role, cls) => (WORDS[role] ? cls.replace(...WORDS[role][0]) : cls)
const OWN = { room: (property) => property.replace(/^m(?=[xytrbl]?$)/, 'p'), self: (property) => (property === 'selfAt' ? 'innerAt' : property) }
/** The name that a property of a block has in the look of the shell. */
const askedOf = (role, property) => OWN[role]?.(property) ?? property
const each = (changes, name, word) => Object.fromEntries(Object.entries(changes).map(([key, cls]) => [`/${name(key.slice(1))}`, cls && word(cls)]))
/** Changes of a block in the words of the shell that says it. @param {Role | 'core'} role @param {Record<string, string | null>} changes */
export const toShell = (role, changes) => each(changes, (property) => askedOf(role, property), (cls) => (WORDS[role] ? cls.replace(...WORDS[role][1]) : cls))
/** The other way round. */
export const toBlock = (role, changes) => each(changes, (property) => asSaid(role, property), (cls) => said(role, cls))

/**
 * The look of one of them, in the words for the whole block.
 * @typedef {{ element: object, role: Role | 'core', isClear: boolean, all: { cls: string, property: string }[], can: Set<string>, busy: Set<string>, says: Set<string>, mentions: Set<string>, asks: Map<string, string[]> }} Voice
 */
/** These have a look that is not the block's: that of a hint which comes up, or of a sign that something is loading. Only what is seen of a tap lies on the block itself. */
const isAside = (name) => CLEAR.test(name) && !/^Ink/.test(name)
/** How a widget stands among others, whatever it is. */
const STANDS = /^(stretch|position|top|right|bottom|left)$/
/** @returns {Voice} */
function voiceOf(element, role) {
  const look = element.className ?? {}
  const isMeant = (property) => !isAside(classOf(element)) || STANDS.test(property)
  const [can, busy] = [look.can ?? [], look.busy ?? []].map((list) => list.filter(isMeant))
  const [classes, asks] = [tokens(look.classes ?? '').filter((cls) => !classKey(cls) || isMeant(classKey(cls).slice(1))).join(' '), look.asks ?? {}]
  const named = (property) => asSaid(role, property)
  const all = tokens(classes).flatMap((cls) => (classKey(cls) ? [{ cls: said(role, cls), property: named(classKey(cls).slice(1)) }] : []))
  const [may, decided] = [can, busy].map((list) => new Set(list.map(named)))
  const says = new Set([...all.filter(({ cls }) => !isNone(cls)).map((one) => one.property), ...decided].map(placeOf))
  return { element, role, isClear: CLEAR.test(classOf(element)), all, can: may, busy: decided, says, mentions: new Set(all.map(({ property }) => placeOf(property))), asks: new Map(Object.entries(asks).map(([property, names]) => [named(property), names])) }
}

const wholes = new WeakMap()
/**
 * The look of a block: the classes of all its widgets, and which of them has each property. What one of them says is there to be changed. What nobody says goes to one that says something like it already, and else
 * to the innermost one that can have it.
 * @param {Block} block
 * @returns {{ classes: string, can: string[], busy: string[], asks: Record<string, string[]>, owners: Map<string, Voice> }}
 */
export function joinedLook(block) {
  if (wholes.has(block)) return wholes.get(block)
  const voices = block.members.map((element, i) => voiceOf(element, block.roles[i])).reverse()
  const owners = new Map()
  const isPainted = voices.some((voice) => !voice.isClear && [...voice.says].some((property) => kindOf(property) === 'paint'))
  const ownerOf = (property) => {
    const place = placeOf(property)
    // What is seen of a tap has the corners of what is painted, and does not say them for that.
    const able = voices.filter((voice) => (voice.can.has(property) || voice.busy.has(property)) && !(voice.isClear && isPainted))
    const own = able.find((voice) => voice.says.has(place)) ?? able.find((voice) => voice.mentions.has(place))
    if (own || !able.length || !kindOf(property)) return own ?? able[0]
    // Who lays out what is in it, or rolls it, says itself where that stands.
    if (property === 'innerAt' && /^(lays|rolls)$/.test(block.sort) && able[0] !== voices[0]) return null
    const fit = able.filter((voice) => isWholeWith(block, voice.element, askedOf(voice.role, property)))
    return fit.find((voice) => [...voice.says].some((one) => groupOf(one) === groupOf(property))) ?? fit[0]
  }
  for (const property of new Set(voices.flatMap((voice) => [...voice.can, ...voice.busy]))) {
    const voice = ownerOf(property)
    if (voice) owners.set(property, voice)
  }
  const has = (key) => [...owners].filter(([property, voice]) => voice[key].has(property)).map(([property]) => property)
  const whole = {
    // One that nobody can change, `flex`, is of the widget that says it.
    classes: voices.toReversed().flatMap((voice) => voice.all.filter(({ property }) => (owners.get(property) ?? voice) === voice).map((one) => one.cls)).join(' '),
    can: has('can'), busy: has('busy'), owners,
    asks: Object.fromEntries([...owners].flatMap(([property, voice]) => (voice.asks.has(property) ? [[property, voice.asks.get(property)]] : []))),
  }
  wholes.set(block, whole)
  return whole
}

// --- What else it can be told -----------------------------------------------------------------------------------------------------

/** Widgets that say one thing of what is in them, and can all be a box that says more. What such a box is told, and what `Ink` is, which does not hide what is seen of a tap. */
const ONES = /^(Padding|SizedBox|Align|Center|ConstrainedBox|ColoredBox)$/
const BOXES = { Container: ['key', 'child', 'padding', 'width', 'height', 'color', 'alignment', 'constraints'], Ink: ['key', 'child', 'padding', 'width', 'height', 'color'] }
const canBe = (name, { tag, node }) => ONES.test(tag) && node.args.list.every((arg) => BOXES[name].includes(arg.name)) && (name !== 'Ink' || tag !== 'Center')

/** What says a thing where nothing does so far. */
const SAYS = { at: 'Align', p: 'Padding', m: 'Padding', paint: 'Container', radius: 'Container', size: 'SizedBox', opacity: 'Opacity' }
const nameFor = (property, { sort }, box) => {
  const kind = kindOf(property)
  if (kind === 'radius' && sort === 'shows') return 'ClipRRect'
  if (kind === 'size' && /^(min|max)/.test(property)) return 'ConstrainedBox'
  return SAYS[kind] === 'Container' ? box : SAYS[kind]
}

/**
 * Where a widget can be put that says what none of a block can, so that all the others stay what they are to it.
 * @param {Block} block
 * @param {string} property
 * @returns {{ name: string, of: object, role: Role | 'core', isTurned?: boolean, isInside?: boolean, isNoBox?: boolean } | null} `of` is the widget to put it around, or the one that becomes it itself when it
 *   `isTurned`. What stands in a box goes right into that, and `of` is the box then. One that `isNoBox` is not seen as such before it is turned into one
 */
export function roomFor(block, property) {
  const kind = kindOf(property)
  const { core, sort } = block
  if (!kind || !SAYS[kind] || !TAKES[sort].includes(kind) || (kind === 'at' && /^(lays|rolls)$/.test(sort))) return null
  const shells = shellsIn(block)
  const before = shells.map((one) => one.role)
  const box = shells.some(({ shell }) => /^Ink(Well|Response)$/.test(shell.name)) ? 'Ink' : 'Container'
  const more = [[property, null]]
  const name = nameFor(property, block, box)
  const canSay = !/^(m|opacity)$/.test(kind) && name !== 'ClipRRect' && !(box === 'Ink' && (kind === 'at' || name === 'ConstrainedBox'))
  const fresh = { name, said: new Map([[kind === 'm' ? askedOf('room', property) : kind === 'at' ? 'innerAt' : property, null]]), isClear: false, isPadding: name === 'Padding', isPlacer: name === 'Align' }
  const wanted = kind === 'm' ? 'room' : kind === 'opacity' ? 'clear' : 'box'
  /** Whether the new one is what it is meant to be right around so many of the shells, and all of them stay what they are. */
  const fitsAround = (many) => {
    const roles = rolesOf(startOf(core), shells.map((one) => one.shell).toSpliced(many, 0, fresh))
    return roles[many] === wanted && isSame(roles.toSpliced(many, 1), before)
  }
  if (canSay) {
    if (sort === 'box' && canBe(box, core) && argOf(core.node, 'child') && isSame(rolesOf(startOf(core, more), shells.map((one) => one.shell)), before)) return { name: box, of: core, role: 'core', isTurned: true }
    // What is painted goes around as much as it can, and all else stays close to the block.
    const all = [...shells.entries()]
    for (const [i, { element, role, shell }] of kind === 'paint' ? all.toReversed() : all) {
      if (role === 'box' && canBe(box, element) && isSame(rolesOf(startOf(core), shells.map((one, n) => (n === i ? { ...shell, name: box, said: new Map([...shell.said, ...more]), isPadding: false, isPlacer: false } : one.shell))), before)) return { name: box, of: element, role, isTurned: true, isNoBox: kind === 'at' && !fitsAround(i) }
    }
  }
  if (kind === 'at' && sort === 'box') return argOf(core.node, 'child') ? { name: 'Align', of: core, role: 'core', isInside: true } : null
  for (let i = 0; i <= shells.length; i++) if (fitsAround(i)) return { name, of: i ? shells[i - 1].element : core, role: wanted }
  return null
}
