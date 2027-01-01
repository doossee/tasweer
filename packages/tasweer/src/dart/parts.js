// The parts that a look is made of, `p-16` for `padding: EdgeInsets.all(16)`. Each of them is made for the place where a widget is told it, and knows how it is read and written there.
import { classKey, tokens } from '../classes.js'
import { EditError } from '../errors.js'
import { letters, PARTS as LETTERS } from './letters.js'
import { alien, elsewhere, follow, isPlain, wayOf } from './pen.js'
import { isMixed, isTold, placed } from './told.js'
import { argOf, bare, canBeConst, chosenIn, colorIn, colorOf, isSettled, madeIn, madeOnce, numberOf, placesOf, sizeIn, sizeOf, sizedAs, textOf } from './values.js'
import { color, named, number, size } from './measures.js'

/**
 * A widget with a look of its own. `cover` is the same with the calls that it goes through, `Card().animate()`. `told` are the names of what its constructor takes, and `around` the widgets that only say how it stands among others: `Expanded(child: …)`.
 * All of them are as they are when nobody tells the component anything that they stand in, and `known` gives another widget of the same code in that way.
 * One that is not known here has its own `parts`, see uses.js, and `fields` is what the theme says of fields to write in.
 * `room` is what it has of that on the page, inside and outside, where the code may say nothing of it, and `asks` are the settings of the component that a property goes by.
 * @typedef {{ call: object, cover: object, tag: string, parts?: Part[] | null, told: Set<string>, needs: Set<string>, around: object[], known: (call: object) => object, inFlex: boolean, isAcross: boolean, isFixed: boolean, hasScheme: () => boolean, at: import('./values.js').Place, sizes: Map<string, number>, colors: Map<string, string | null>, fields?: import('./fields.js').Fields, isAlone?: boolean, room?: Partial<Record<'p' | 'm', Partial<Record<'l' | 't' | 'r' | 'b', number>>>>, asks?: Record<string, string[]> }} Dressed
 * @typedef {{ text: string, isConst: boolean }} Written
 * @typedef {{ classes: string[], can: string[], busy?: string[] }} Read `can` are the properties that may be changed here, and `busy` those that the code picks itself
 * @typedef {{ way: string, make(path: (string | number)[], kind?: string): Part }} End a value that a part reads, by the names on the way to it, `decoration.color`, and the same part for one that comes to it from somewhere else
 * @typedef {{ props: string[], ends?: End[], read(d: Dressed): Read, write(pen: import('./pen.js').Pen, d: Dressed, look: Map<string, string>, changed: string[]): void }} Part `look` are the classes that there will be, by what they are about
 */

/** The classes of a look by what they are about. */
export const byProperty = (classes) => new Map(tokens(classes).map((cls) => [classKey(cls)?.slice(1), cls]))

/** @returns {End} */
export const end = (path, make, more = '') => ({ way: wayOf(path) + more, make })

/** What is not told may be told, if there is a name for it. @returns {Read} */
export const unsaid = (props, d, path, missing) => ({ classes: [], can: missing.length < path.length || d.told.has(path[0]) ? props : [] })
/** @returns {Read} */
export const saidBy = (props, classes, can) => (can ? { classes, can: props } : { classes, can: [], busy: props })

/** So many names may lead from one to another. */
const DEEP = 8
/** The names on the way to a value, whatever the code calls them in between: MediaQuery, of, padding, top. */
function namesTo(node, at, deep = 0) {
  const e = bare(node)
  if (e?.type === 'Call') return namesTo(e.callee, at, deep)
  if (e?.type === 'Member') return [...namesTo(e.value, at, deep), e.name]
  if (e?.type !== 'Name') return []
  const made = deep < DEEP ? madeOnce(e.name, at) : null
  return made ? namesTo(made.node, { ...at, way: made.way }, deep + 1) : [e.name]
}
/** What a phone keeps for its bars, a notch or the keyboard. Each phone has another size for it, and nobody sees that on the page. */
const OF_PHONE = /(^|\.)(MediaQuery\.(maybeOf|of)\.padding|View\.of\.padding|\w*(view|mediaQuery)(Padding|Insets)(Of)?|(maybe)?paddingOf|(status|bottom)BarHeight)\b/i
/** Whether another value may take the place of this one: it is written out, and no phone has a say in it. */
export const isFree = (node, { at }) => isPlain(node, at) && !OF_PHONE.test(namesTo(node, at).join('.'))

/** What says that there is nothing, where copies are told something else and the code has to say it. */
const NOTHING = { bg: 'Colors.transparent', borderColor: 'Colors.transparent', gap: '0', gapX: '0', gapY: '0', shadow: '0' }
/** One property of a look that is one value in the code, `gap-8` for `spacing: 8`. `none` is what a widget is told that cannot do without it. */
export const one = (property, prefix, path, how, none = null) => ({
  props: [property],
  ends: [end(path, (to) => one(property, prefix, to, how))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid([property], d, path, missing)
    const value = isStuck ? null : how.read(arg.value, d)
    return saidBy([property], value === null ? [] : [`${prefix}-${value}`], value !== null || (!isStuck && isFree(arg.value, d)))
  },
  write(pen, d, look) {
    const util = look.get(property)
    if (util) pen.put(d.call, path, how.write(util.slice(prefix.length + 1), d))
    else if (none && pen.needs.has(path[0])) pen.put(d.call, path, { text: none, isConst: true })
    else pen.clear(d.call, path, how.none ?? NOTHING[property])
  },
})
/** One property that is picked from a list: `text-center` for `TextAlign.center`. */
export const pick = (property, path, type, words) => ({
  props: [property],
  ends: [end(path, (to) => pick(property, to, type, words))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid([property], d, path, missing)
    const name = isStuck ? null : chosenIn(arg.value)
    return saidBy([property], words[name] ? [words[name]] : [], name)
  },
  write(pen, d, look) {
    const util = look.get(property)
    if (!util) return pen.clear(d.call, path)
    const name = Object.keys(words).find((key) => words[key] === util)
    if (!name) throw alien()
    pen.put(d.call, path, { text: `${type}.${name}`, isConst: true })
  },
})

/** The names that a place in a frame has, in the words of the look and in those of Flutter. */
const SPOTS = { center: 'center', top: 'topCenter', bottom: 'bottomCenter', left: 'centerLeft', right: 'centerRight', 'left-top': 'topLeft', 'right-top': 'topRight', 'left-bottom': 'bottomLeft', 'right-bottom': 'bottomRight' }
const spotIn = ([x, y]) => [{ 0: 'left', 100: 'right' }[x], { 0: 'top', 100: 'bottom' }[y]].filter(Boolean).join('-') || 'center'
/** Code that thinks of languages that run from the right says start and end, and goes on doing so. */
const isAlong = (node, at) => /^AlignmentDirectional\b|\.\w+(Start|End)$/.test(textOf(at, bare(node)))
/** Which part of a picture is seen in a frame that cuts it, or where something stands in a box. Flutter counts from -1 to 1 what the look has in shares of all that is cut off, or left. */
export const spot = (property, prefix, path) => ({
  props: [property],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    // Without a picture there is nothing to hold.
    if (missing) return missing.length > 1 ? { classes: [], can: [] } : unsaid([property], d, path, missing)
    // Where it is read from the left, the start is there too.
    const chosen = isStuck ? null : chosenIn(arg.value)?.replace('Start', 'Left').replace('End', 'Right')
    const word = Object.keys(SPOTS).find((key) => SPOTS[key] === chosen)
    const made = isStuck ? null : madeIn(arg.value)
    const at = made && !made.way && /^Alignment(Directional)?$/.test(made.name ?? 'Alignment') ? placesOf(made.call).map((a) => numberOf(a.value, d.at)) : []
    const [x, y] = at.map((n) => (n === null ? null : Math.round((n + 1) * 5000) / 100))
    const isTold = at.length === 2 && x !== null && y !== null
    const said = word ?? (!isTold ? null : [0, 50, 100].includes(x) && [0, 50, 100].includes(y) ? spotIn([x, y]) : `[${prefix === 'bg' ? 'position:' : ''}${x}%_${y}%]`)
    return saidBy([property], said ? [`${prefix}-${said}`] : [], !isStuck && isPlain(arg.value, d.at))
  },
  write(pen, d, look) {
    const util = look.get(property)
    if (!util) return pen.clear(d.call, path)
    const said = util.slice(prefix.length + 1).replace(/^(top|bottom)-(left|right)$/, '$2-$1')
    const [, ...shares] = said.match(/^\[(?:position:)?(-?[\d.]+)%_(-?[\d.]+)%\]$/) ?? []
    if (!SPOTS[said] && !shares.length) throw alien()
    const [x, y] = shares.map((n) => String(Math.round((Number(n) / 50 - 1) * 10000) / 10000))
    const { arg } = follow(d.call, path)
    const [type, name] = arg && isAlong(arg.value, d.at) ? ['AlignmentDirectional', SPOTS[said]?.replace('Left', 'Start').replace('Right', 'End')] : ['Alignment', SPOTS[said]]
    pen.put(d.call, path, { text: `${type}${name ? `.${name}` : `(${x}, ${y})`}`, isConst: true })
  },
})
/** The one colour that a drawing is painted in, whatever colours it has of its own. */
export const tint = {
  props: ['color'],
  ends: [end(['colorFilter'], (to) => one('color', 'text', to, color))],
  read(d) {
    const arg = argOf(d.call, 'colorFilter')
    if (!arg) return unsaid(['color'], d, ['colorFilter'], ['colorFilter'])
    const [value, how] = tintIn(arg.value)
    const said = value && /^src(In|ATop)$/.test(chosenIn(how?.value)) ? colorOf(value.value, d.at, d.colors) : null
    return saidBy(['color'], said === null ? [] : [`text-${said}`], said !== null || isPlain(value ? value.value : arg.value, d.at))
  },
  write(pen, d, look) {
    const util = look.get('color')
    if (!util) return pen.clear(d.call, ['colorFilter'])
    const written = color.write(util.slice(5), d)
    const arg = argOf(d.call, 'colorFilter')
    const [value, how] = arg ? tintIn(arg.value) : []
    if (value && /^src(In|ATop)$/.test(chosenIn(how?.value))) return pen.swap(value.value, written)
    pen.put(d.call, ['colorFilter'], { text: `ColorFilter.mode(${written.text}, BlendMode.srcIn)`, isConst: written.isConst })
  },
}
const tintIn = (node) => {
  const made = madeIn(node)
  return made?.way === 'mode' && (made.name ?? 'ColorFilter') === 'ColorFilter' ? placesOf(made.call) : []
}

// Paddings.

const SIDES = ['l', 't', 'r', 'b']
/** Which sides a name is about. */
const REACH = { '': SIDES, x: ['l', 'r'], y: ['t', 'b'], l: ['l'], t: ['t'], r: ['r'], b: ['b'] }
const NAMED = { all: SIDES, horizontal: REACH.x, vertical: REACH.y, left: ['l'], top: ['t'], right: ['r'], bottom: ['b'], start: ['l'], end: ['r'] }
/** The same in the words of a look. */
const SHORT = { all: '', horizontal: 'x', vertical: 'y', left: 'l', top: 't', right: 'r', bottom: 'b', start: 'l', end: 'r' }

/** What a side is told by, also in a padding that goes by the way in which the words are read. */
const nameOf = (side, isDirected) => ({ l: isDirected ? 'start' : 'left', t: 'top', r: isDirected ? 'end' : 'right', b: 'bottom' })[side]
const ORDERS = { all: ['all'], fromLTRB: ['left', 'top', 'right', 'bottom'], fromSTEB: ['start', 'top', 'end', 'bottom'], symmetric: [], only: [] }
/** What says how large the sides are, each with those that it is about. Null when a padding is not written out. */
function tellersIn(node) {
  const made = madeIn(node)
  const order = made && /^EdgeInsets(Directional|Geometry)?$/.test(made.name ?? 'EdgeInsets') ? ORDERS[made.way] : null
  const found = order && made.call.args.list.map((arg, i) => ({ arg, sides: NAMED[arg.name ?? order[i]] }))
  return found?.every(({ sides }) => sides) ? { made, found } : null
}
/**
 * Changes a padding of which something has to stay as it is written: each side in the place where it is said, as long as all that goes by it changes in the same way.
 * @param {Record<string, string>} wanted
 * @param {Record<string, object>} own the sides that stay with what stands there
 * @returns {boolean} false when that cannot be done
 */
function tellSides(pen, { made, found }, wanted, own) {
  if (found.some(({ sides }) => sides.some((side) => wanted[side] !== wanted[sides[0]]))) return false
  const left = SIDES.filter((side) => wanted[side] !== '0' && !found.some(({ sides }) => sides.includes(side)))
  if (left.length && made.way !== 'only') return false
  const about = found.filter(({ sides: [side] }) => !own[side])
  const gone = about.filter(({ arg, sides: [side] }) => wanted[side] === '0' && arg.name && !isTold(arg.value))
  for (const one of about) if (!gone.includes(one)) pen.swap(one.arg.value, { text: wanted[one.sides[0]], isConst: true })
  if (gone.length) pen.drop(made.call, ...gone.map(({ arg }) => arg))
  for (const side of left) pen.add(made.call, nameOf(side, made.name === 'EdgeInsetsDirectional'), { text: wanted[side], isConst: true })
  return true
}
/**
 * The sides of a padding, or null when it is not written out side by side.
 * @returns {{ said: Record<string, string>, own: Record<string, object> } | null} `own` are those that nobody can read, with what stands there: `MediaQuery.of(context).padding.top`
 */
function insetsOf(node, d) {
  if (chosenIn(node) === 'zero') return { said: Object.fromEntries(SIDES.map((side) => [side, '0'])), own: {} }
  const whole = sizedAs(node, d.at)
  const tellers = tellersIn(whole.made)
  if (!tellers) return null
  const [said, own] = [{}, {}]
  for (const { arg, sides } of tellers.found) {
    const value = whole.sized(sizeOf(arg.value, d.at, d.sizes))
    if (value === null && whole.made !== node) return null
    for (const side of sides) value === null ? (own[side] = arg.value) : (said[side] = value)
  }
  return { said, own }
}
export const insets = (box, path, kind = '') => ({
  props: Object.keys(REACH).map((side) => box + side),
  ends: [end(path, (to, kind) => insets(box, to, kind)), ...Object.entries(SHORT).map(([name, side]) => end(path, (to) => one(box + side, box + side, to, size), `.${name}`))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const found = isStuck ? null : insetsOf(arg.value, d)
    if (!found) return saidBy(this.props, [], !isStuck && isFree(arg.value, d))
    const { said: { l, t, r, b }, own } = found
    const isBusy = (name) => REACH[name].some((side) => own[side] && !isFree(own[side], d))
    const classes = [l, t, r, b].every((v) => v === l && v !== undefined) ? [`${box}-${l}`]
      : [...(l !== undefined && l === r ? [`${box}x-${l}`] : [l && `${box}l-${l}`, r && `${box}r-${r}`]), ...(t !== undefined && t === b ? [`${box}y-${t}`] : [t && `${box}t-${t}`, b && `${box}b-${b}`])]
    const [busy, can] = [true, false].map((is) => Object.keys(REACH).filter((name) => isBusy(name) === is).map((name) => box + name))
    return { classes: classes.filter(Boolean), can, busy }
  },
  write(pen, d, look) {
    const sides = {}
    for (const [name, reach] of Object.entries(REACH)) {
      const util = look.get(box + name)
      if (!util) continue
      if (util.startsWith('-')) throw new EditError('Отступ во Flutter не может быть меньше нуля.')
      const value = sizeIn(util.slice(box.length + name.length + 1))
      if (value === 'double.infinity') throw alien()
      for (const side of reach) sides[side] = value
    }
    const { arg } = follow(d.call, path)
    const made = arg && madeIn(arg.value)
    const before = arg ? insetsOf(arg.value, d) : null
    const own = Object.fromEntries(Object.entries(before?.own ?? {}).filter(([side]) => sides[side] === undefined))
    for (const side of Object.keys(own)) sides[side] = textOf(d.at, placed(own[side]))
    const isSaid = SIDES.some((side) => sides[side] !== undefined)
    // All sides are told together. Where nobody can tell what they are, the rest of them stay as they are on the page.
    if (!before) for (const side of SIDES) if (d.room?.[box]?.[side] > 0) sides[side] ??= String(d.room[box][side])
    const tellers = arg && (isMixed(arg.value) || Object.keys(own).length) ? tellersIn(arg.value) : null
    const wanted = Object.fromEntries(SIDES.map((side) => [side, sides[side] ?? '0']))
    if (tellers && tellSides(pen, tellers, wanted, own)) return
    const isDirected = (made?.name ?? kind) === 'EdgeInsetsDirectional'
    const name = isDirected ? 'EdgeInsetsDirectional' : 'EdgeInsets'
    if (!isSaid) {
      // What has to be there says that there is none.
      return pen.needs.has(path[0]) ? pen.put(d.call, path, { text: `${name}.zero`, isConst: true }) : pen.clear(d.call, path, `${name}.zero`)
    }
    if (tellers) {
      // The sides that stay go on by what copies are told.
      for (const { arg: told, sides: about } of tellers.found) for (const side of about) if (before?.said[side] === wanted[side]) wanted[side] = textOf(d.at, placed(told.value))
    }
    const { l, t, r, b } = wanted
    const told = (entries) => entries.filter(([, v]) => v !== '0').map(([name, v]) => `${name}: ${v}`).join(', ')
    const text = [t, r, b].every((v) => v === l) ? (l === '0' ? `${name}.zero` : `${name}.all(${l})`)
      : /^from(LTRB|STEB)$/.test(made?.way) ? `${name}.${made.way}(${[l, t, r, b].join(', ')})`
      : l === r && t === b ? `${name}.symmetric(${told([['horizontal', l], ['vertical', t]])})`
      : `${name}.only(${told(SIDES.map((side) => [nameOf(side, isDirected), wanted[side]]))})`
    pen.put(d.call, path, { text, isConst: !(arg && isMixed(arg.value)) && Object.values(own).every((node) => canBeConst(node, d.at)), isWhole: Boolean(tellers) })
  },
})

// Corners, lines and shadows.

const ROUND = 999
/** How round the corners are: all of them in the same way. */
export function radiusOf(node, d) {
  if (chosenIn(node) === 'zero') return '0'
  const whole = sizedAs(node, d.at)
  const made = madeIn(whole.made)
  if (made && /^BorderRadius(Directional|Geometry)?$/.test(made.name ?? 'BorderRadius')) {
    const [first] = placesOf(made.call)
    const inner = made.way === 'all' && first ? madeIn(first.value) : null
    const value = made.way === 'circular' ? first?.value : inner?.way === 'circular' ? placesOf(inner.call)[0]?.value : null
    const said = value && whole.sized(sizeOf(value, d.at, d.sizes))
    return said && Number.parseFloat(said) >= ROUND ? 'full' : (said ?? null)
  }
  return null
}
/** In a widget that is made once for the whole app they are written in the longer way, which may stand there. */
export function radiusIn(value, { isFixed, at }) {
  if (value === 'none' || value === '0') return { text: 'BorderRadius.zero', isConst: true }
  const text = value === 'full' ? String(ROUND) : sizeIn(value)
  return isFixed && isSettled(text, at) ? { text: `BorderRadius.all(Radius.circular(${text}))`, isConst: true } : { text: `BorderRadius.circular(${text})`, isConst: false }
}
/** Corners that a widget is told as a number. */
export const corner = {
  none: '0',
  read(node, d) {
    const said = size.read(node, d)
    return said && Number.parseFloat(said) >= ROUND ? 'full' : said
  },
  write: (value) => ({ text: value === 'none' ? '0' : value === 'full' ? String(ROUND) : sizeIn(value), isConst: true }),
}
export const radius = (path) => ({
  ...one('radius', 'rounded', path, { read: radiusOf, write: radiusIn, none: 'BorderRadius.zero' }),
  ends: [end(path, radius), end(path, (to) => one('radius', 'rounded', to, corner), '.circular')],
})
const PILL = 'StadiumBorder'
/** Another form, with the line around it that there has been. @param {Written | null} corners @returns {Written} */
function formWith(name, line, corners, pen) {
  const told = [line && ['side', { text: textOf(pen.at, line), isConst: canBeConst(line, pen.at) }], corners && ['borderRadius', corners]].filter(Boolean)
  return { text: `${name}(${told.map(([name, part]) => `${name}: ${pen.worded(part, [])}`).join(', ')})`, isConst: told.every(([, { isConst }]) => isConst) }
}
/** The same for what has a form: `shape: RoundedRectangleBorder(borderRadius: …)`. */
export const shape = (path) => {
  const inner = [...path, 'RoundedRectangleBorder', 'borderRadius']
  const plain = radius(inner)
  return {
    props: ['radius'],
    ends: [end(path, shape), ...plain.ends, ...lined([...path, 'RoundedRectangleBorder', 'side'])],
    read(d) {
      const { arg } = follow(d.call, path)
      return arg && madeIn(arg.value)?.name === PILL ? { classes: ['rounded-full'], can: ['radius'] } : plain.read(d)
    },
    write(pen, d, look) {
      const { arg } = follow(d.call, path)
      const form = arg && madeIn(arg.value)
      const util = look.get('radius')
      const line = form && argOf(form.call, 'side')?.value
      const isOne = !arg || !isMixed(arg.value)
      if (util === 'rounded-full' && (isOne || form?.name === PILL)) return pen.put(d.call, path, formWith(PILL, line, null, pen))
      if (form?.name !== PILL) return plain.write(pen, d, look)
      if (!util && !line) return pen.clear(d.call, path)
      const corners = util ? radiusIn(util.slice(8), d) : null
      if (isOne) return pen.put(d.call, path, formWith('RoundedRectangleBorder', line, corners, pen))
      // Copies are told something of its line, which stays where it is.
      const { start, end } = pen.classIn(form.call)
      pen.s.overwrite(start, end, 'RoundedRectangleBorder')
      if (corners) pen.add(form.call, 'borderRadius', corners)
    },
  }
}

const EDGES = { T: 'top', R: 'right', B: 'bottom', L: 'left' }
/**
 * One line of a frame, with what the code says of it. What nobody can read stays as it is while something else of the frame changes.
 * @typedef {{ width: string | null, color: string | null, own: { width?: object, color?: object }, more: object[] }} Line
 */
/** @returns {Line | null} null when it is not written out */
export function sideOf(node, d) {
  if (chosenIn(node) === 'none') return { width: '0', color: null, own: {}, more: [] }
  const made = madeIn(node)
  if (!made || (made.name ?? 'BorderSide') !== 'BorderSide') return null
  const [width, color] = ['width', 'color'].map((name) => argOf(made.call, name)?.value)
  const more = made.call.args.list.filter(({ name }) => name !== 'width' && name !== 'color')
  return { width: width ? sizeOf(width, d.at, d.sizes) : '1', color: color ? colorOf(color, d.at, d.colors) : null, own: { width, color }, more }
}
/**
 * What a line is told from now on. All that does not change stands there in the words of the code.
 * @param {Line | null} was
 * @param {{ width: string | null, color: string | null }} wanted null for what the look has no word for: it stays, and where there is none it becomes the usual one
 * @param {{ isAlike?: boolean, usual?: string }} [how] one that is not `isAlike` is made in another way than before, so what copies are told goes by its name
 * @returns {Written}
 */
function toldOf(was, { width, color }, d, { isAlike = true, usual = 'outlineVariant' } = {}) {
  const { own = {}, more = [] } = was ?? {}
  /** @returns {Written} */
  const asItIs = (node) => ({ text: textOf(d.at, isAlike ? node : placed(node)), isConst: canBeConst(placed(node), d.at) })
  const thick = own.width && (width === null || width === was.width) ? asItIs(own.width) : width === null || width === '1' ? null : { text: width, isConst: true }
  // Flutter draws a line in black when nobody tells it a colour, and nobody means that.
  const paint = own.color && (color === null || color === was.color) ? asItIs(own.color) : color ? colorIn(color, d.at) : d.hasScheme() ? colorIn(usual, d.at) : null
  const told = [paint && ['color', paint], thick && ['width', thick], ...more.map((arg) => [arg.name, asItIs(arg.value)])].filter(Boolean)
  return { text: told.map(([name, { text }]) => `${name}: ${text}`).join(', '), isConst: told.every(([, { isConst }]) => isConst) }
}
/** The same line without its colour, when that has just been taken off. */
const unpainted = (line) => line && { ...line, own: { ...line.own, color: undefined } }
/** One that nobody sees is told only to have none. */
export const isUnseen = ({ width, color }) => width === '0' || /^(transparent|\[#[\dA-F]{6}00\])$/i.test(color ?? '')
/** In a look the usual line has no number. */
export const wide = ({ width }) => (width === '1' ? 'border' : `border-${named(width)}`)
export const widthIn = (util, prefix = 'border') => (util === prefix ? '1' : sizeIn(util.slice(prefix.length + 1)))
/** How wide a line is, told as a number. */
export const breadth = (path) => ({
  ...one('borderWidth', 'border', path, size),
  ends: [end(path, breadth)],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const width = isStuck ? null : size.read(arg.value, d)
    return saidBy(this.props, width === null ? [] : [wide({ width })], width !== null || (!isStuck && isPlain(arg.value, d.at)))
  },
  write(pen, d, look) {
    const util = look.get('borderWidth')
    util ? pen.put(d.call, path, { text: widthIn(util), isConst: true }) : pen.clear(d.call, path, '0')
  },
})
/** What the look has of a line, and what of that may be changed. `widths` are the names that are about how wide it is. @returns {Read} */
export function lineRead({ width, color, own }, widths, d) {
  const isOpen = (value, node) => value !== null || !node || isFree(node, d)
  const parts = [saidBy(widths, width === null ? [] : [wide({ width })], isOpen(width, own.width)), saidBy(['borderColor'], color ? [`border-${color}`] : own.color ? [] : ['border-[#000000]'], isOpen(color, own.color))]
  return { classes: parts.flatMap((part) => part.classes), can: parts.flatMap((part) => part.can), busy: parts.flatMap((part) => part.busy ?? []) }
}
export const NO_LINE = { text: 'BorderSide.none', isConst: true }
/**
 * A line as the look has it, or null when there is to be none.
 * @param {Map<string, string>} look
 * @param {Line | null} said what stands there now
 * @param {string} [usual] the colour of one that is not told any
 * @returns {Written | null}
 */
export function lineAs(look, said, d, usual) {
  const was = said && !isUnseen(said) ? said : null
  const [thick, colour] = ['borderWidth', 'borderColor'].map((property) => look.get(property))
  const width = thick ? widthIn(thick) : was?.width === null ? null : '1'
  if (width === '0' || (!thick && !colour && width !== null)) return null
  const { text, isConst } = toldOf(!colour && was?.color ? unpainted(was) : was, { width, color: colour?.slice('border-'.length) ?? null }, d, { usual })
  return { text: `BorderSide(${text})`, isConst }
}
/** One line that is the same on all sides, `side: BorderSide(…)`. */
export const side = (path) => ({
  props: ['borderWidth', 'borderColor'],
  ends: lined(path),
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const line = isStuck ? null : sideOf(arg.value, d)
    if (!line) return saidBy(this.props, [], !isStuck && isPlain(arg.value, d.at))
    return isUnseen(line) ? saidBy(this.props, [], true) : lineRead(line, ['borderWidth'], d)
  },
  write(pen, d, look) {
    const { arg } = follow(d.call, path)
    const line = lineAs(look, arg ? sideOf(arg.value, d) : null, d)
    if (line) return pen.put(d.call, path, line)
    pen.needs.has(wayOf(path)) ? pen.put(d.call, path, NO_LINE) : pen.clear(d.call, path, NO_LINE.text)
  },
})
/** What a line may be told from somewhere else: all of it, or its colour and its width. */
export function lined(path, whole = side) {
  return [end(path, (to, kind) => (kind === 'BorderSide' ? side : whole)(to)), end(path, (to) => one('borderColor', 'border', to, color), '.color'), end(path, breadth, '.width')]
}
/**
 * The lines of a frame by their sides, or null when it is not written out. One that `isWhole` is the same all around.
 * @returns {{ isWhole: boolean, lines: Record<string, Line> } | null}
 */
function linesIn(node, d) {
  const made = madeIn(node)
  if (!made || (made.name ?? 'Border') !== 'Border') return null
  if (made.way === 'all' || made.way === 'fromBorderSide') {
    const line = sideOf(made.way === 'all' ? { ...made.call, callee: { type: 'Name', name: 'BorderSide' } } : placesOf(made.call)[0]?.value, d)
    return line && { isWhole: true, lines: Object.fromEntries(Object.keys(EDGES).map((side) => [side, line])) }
  }
  const told = Object.entries(EDGES).flatMap(([side, name]) => (argOf(made.call, name) ? [[side, sideOf(argOf(made.call, name).value, d)]] : []))
  return made.way === '' && told.every(([, line]) => line) ? { isWhole: false, lines: Object.fromEntries(told) } : null
}
/** The one colour of all lines, or null where nobody can read it or each has another. */
const oneColor = ({ lines }) => {
  const [first, ...rest] = Object.values(lines)
  return first && rest.every(({ color }) => color === first.color) ? first.color : null
}
export const frame = (path) => ({
  props: ['borderWidth', 'borderColor', ...Object.keys(EDGES).map((side) => `border${side}`)],
  ends: lined(path, frame),
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const found = isStuck ? null : linesIn(arg.value, d)
    if (!found) return saidBy(this.props, [], !isStuck && isPlain(arg.value, d.at))
    if (found.isWhole) return lineRead(found.lines.T, this.props.filter((property) => property !== 'borderColor'), d)
    const lines = Object.entries(found.lines)
    const color = oneColor(found)
    const busy = lines.flatMap(([side, line]) => lineRead(line, [`border${side}`, 'borderWidth'], d).busy)
    return {
      classes: [...lines.flatMap(([side, { width }]) => (width === null ? [] : [`border-${side.toLowerCase()}${width === '1' ? '' : `-${named(width)}`}`])), ...(color ? [`border-${color}`] : [])],
      can: this.props.filter((property) => !busy.includes(property)), busy: [...new Set(busy)],
    }
  },
  write(pen, d, look) {
    const { arg } = follow(d.call, path)
    const before = arg ? linesIn(arg.value, d) : null
    const [all, colour] = ['borderWidth', 'borderColor'].map((property) => look.get(property))
    /** Whether a side stays as wide as the code has it. */
    const isKept = (side) => !all && !look.get(`border${side}`) && before?.lines[side]?.width === null
    const isBare = !all && !Object.keys(EDGES).some((side) => look.get(`border${side}`) || isKept(side))
    const widths = Object.keys(EDGES).flatMap((side) => {
      const util = look.get(`border${side}`)
      const width = util ? widthIn(util, `border-${side.toLowerCase()}`) : all ? widthIn(all) : isKept(side) ? null : isBare && colour ? '1' : '0'
      return width === '0' ? [] : [[side, width]]
    })
    if (!widths.length) return pen.clear(d.call, path)
    const isTakenOff = !colour && before && oneColor(before)
    const [first] = Object.values(before?.lines ?? {})
    /** What there is on a side now. A new one gets the colour of another. */
    const wasOn = (side) => {
      const line = before?.lines[side] ?? (first && { ...first, width: null, own: { color: first.own.color } })
      return isTakenOff ? unpainted(line) : (line ?? null)
    }
    const linesAs = (isAlike) => widths.map(([side, width]) => ({ side, ...toldOf(wasOn(side), { width, color: colour?.slice('border-'.length) ?? null }, d, { isAlike }) }))
    const next = linesAs(false)
    const isWhole = next.length === 4 && next.every(({ text }) => text === next[0].text)
    const isAlike = !before || (before.isWhole ? isWhole : !isWhole && next.length === Object.keys(before.lines).length && next.every(({ side }) => before.lines[side]))
    const lines = isAlike ? linesAs(true) : next
    if (isWhole) return pen.put(d.call, path, { text: `Border.all(${lines[0].text})`, isConst: false, isWhole: !isAlike })
    pen.put(d.call, path, { text: `Border(${lines.map(({ side, text }) => `${EDGES[side]}: BorderSide(${text})`).join(', ')})`, isConst: lines.every(({ isConst }) => isConst), isWhole: !isAlike })
  },
})

/** Heights that Flutter has shadows for. */
const HEIGHTS = ['0', '1', '2', '3', '4', '6', '8', '9', '12', '16', '24']
export const height = (path) => one('shadow', 'shadow', path, {
  read(node, d) {
    const said = number().read(node, d)
    return said === '0' ? 'none' : said
  },
  write: (value) => ({ text: value === 'none' ? '0' : sizeIn(value), isConst: true }),
})
/** A box that only is painted has a list of shadows, and Flutter knows which of them goes with which height. */
export const cast = (path) => one('shadow', 'shadow', path, {
  read(node, { at }) {
    const e = bare(node)
    return e.type === 'Index' && bare(e.value).name === 'kElevationToShadow' ? String(numberOf(e.at, at) ?? '') || null : null
  },
  write(value) {
    if (value === 'none') return { text: '[]', isConst: true }
    if (!HEIGHTS.includes(value)) throw alien()
    return { text: `kElevationToShadow[${value}]`, isConst: false }
  },
})

/** How many lines a text may take, and what becomes of the rest. */
export const long = {
  props: ['long'],
  read(d) {
    const [lines, over, wraps] = ['maxLines', 'overflow', 'softWrap'].map((name) => argOf(d.call, name)?.value)
    const n = lines ? numberOf(lines, d.at) : null
    if (!['maxLines', 'overflow'].every((name) => d.told.has(name))) return { classes: [], can: [] }
    const isWritten = [lines, over, wraps].every((node) => !node || isPlain(node, d.at))
    if (wraps && bare(wraps).value === false && n === null) return saidBy(['long'], ['whitespace-nowrap'], isWritten)
    if (n === null || !over || chosenIn(over) !== 'ellipsis') return saidBy(['long'], [], isWritten)
    return saidBy(['long'], [n === 1 ? 'truncate' : `line-clamp-${n}`], isWritten)
  },
  write(pen, d, look) {
    const util = look.get('long')
    const lines = util === 'truncate' ? '1' : util?.match(/^line-clamp-(\d+)$/)?.[1]
    const wanted = { maxLines: lines, overflow: lines && 'TextOverflow.ellipsis', softWrap: util === 'whitespace-nowrap' ? 'false' : undefined }
    if (util && !lines && util !== 'whitespace-nowrap' && util !== 'whitespace-normal') throw alien()
    pen.many(d.call, wanted)
  },
}

/** Letters, whose style may be told in one or piece by piece. */
export const styled = (path) => ({
  ...letters(path),
  ends: [end(path, styled), ...Object.entries(LETTERS).map(([property, [prefix, name, how]]) => end(path, (to) => (prefix ? one(property, prefix.slice(0, -1), to, how) : plainly(property, to, how)), `.${name}`))],
})
/** One property whose words stand for themselves: `italic`. */
export const plainly = (property, path, how) => ({
  props: [property],
  ends: [end(path, (to) => plainly(property, to, how))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid([property], d, path, missing)
    const value = isStuck ? null : how.read(arg.value, d)
    return saidBy([property], value === null ? [] : [value], value !== null || (!isStuck && isPlain(arg.value, d.at)))
  },
  write(pen, d, look) {
    const util = look.get(property)
    util ? pen.put(d.call, path, how.write(util, d)) : pen.clear(d.call, path)
  },
})
/** What a widget can be told as well, and nobody has asked for it yet but the widgets that are made of it. */
export const besides = (...parts) => ({ props: [], ends: parts.flatMap((part) => part.ends), read: () => ({ classes: [], can: [] }), write() {} })
