// The parts that a look is made of, `p-16` for `padding: EdgeInsets.all(16)`. Each of them is made for the place where a widget is told it, and knows how it is read and written there.
import { classKey, tokens } from '../classes.js'
import { EditError } from '../errors.js'
import { letters, PARTS as LETTERS } from './letters.js'
import { alien, follow, isPlain, wayOf } from './pen.js'
import { argOf, bare, chosenIn, colorIn, colorOf, isSettled, madeIn, numberOf, placesOf, sizeIn, sizeOf, sizedAs } from './values.js'
import { color, named, number, size } from './measures.js'

/**
 * A widget with a look of its own. `cover` is the same with the calls that it goes through, `Card().animate()`. `told` are the names of what its constructor takes, and `around` the widgets that only say how it stands among others: `Expanded(child: …)`.
 * One that is not known here has its own `parts`, see uses.js, and `fields` is what the theme says of fields to write in.
 * `room` is what it has of that on the page, inside and outside, where the code may say nothing of it.
 * @typedef {{ call: object, cover: object, tag: string, parts?: Part[] | null, told: Set<string>, needs: Set<string>, around: object[], inFlex: boolean, isAcross: boolean, isFixed: boolean, hasScheme: boolean, at: import('./values.js').Place, sizes: Map<string, number>, colors: Map<string, string | null>, fields?: import('./fields.js').Fields, room?: Partial<Record<'p' | 'm', Partial<Record<'l' | 't' | 'r' | 'b', number>>>> }} Dressed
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

/** One property of a look that is one value in the code, `gap-8` for `spacing: 8`. `none` is what a widget is told that cannot do without it. */
export const one = (property, prefix, path, how, none = null) => ({
  props: [property],
  ends: [end(path, (to) => one(property, prefix, to, how))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid([property], d, path, missing)
    const value = isStuck ? null : how.read(arg.value, d)
    return saidBy([property], value === null ? [] : [`${prefix}-${value}`], value !== null || (!isStuck && isPlain(arg.value)))
  },
  write(pen, d, look) {
    const util = look.get(property)
    if (util) pen.put(d.call, path, how.write(util.slice(prefix.length + 1), d))
    else if (none && pen.needs.has(path[0])) pen.put(d.call, path, { text: none, isConst: true })
    else pen.clear(d.call, path)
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
/** Which part of a picture is seen in a frame that cuts it. Flutter counts from -1 to 1 what the look has in shares of all that is cut off. */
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
    return saidBy([property], said ? [`${prefix}-${said}`] : [], !isStuck && isPlain(arg.value))
  },
  write(pen, d, look) {
    const util = look.get(property)
    if (!util) return pen.clear(d.call, path)
    const said = util.slice(prefix.length + 1).replace(/^(top|bottom)-(left|right)$/, '$2-$1')
    const [, ...shares] = said.match(/^\[(?:position:)?(-?[\d.]+)%_(-?[\d.]+)%\]$/) ?? []
    if (!SPOTS[said] && !shares.length) throw alien()
    const [x, y] = shares.map((n) => String(Math.round((Number(n) / 50 - 1) * 10000) / 10000))
    pen.put(d.call, path, { text: SPOTS[said] ? `Alignment.${SPOTS[said]}` : `Alignment(${x}, ${y})`, isConst: true })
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
    return saidBy(['color'], said === null ? [] : [`text-${said}`], said !== null || isPlain(value ? value.value : arg.value))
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

/** The sides of a padding, or null when it is not written out. */
function insetsOf(node, d) {
  const isZero = chosenIn(node) === 'zero'
  if (isZero) return Object.fromEntries(SIDES.map((side) => [side, '0']))
  const whole = sizedAs(node, d.at)
  const made = madeIn(whole.made)
  if (!made || !/^EdgeInsets(Directional|Geometry)?$/.test(made.name ?? 'EdgeInsets')) return null
  const found = {}
  const list = made.call.args.list
  const orders = { all: ['all'], fromLTRB: ['left', 'top', 'right', 'bottom'], fromSTEB: ['start', 'top', 'end', 'bottom'], symmetric: [], only: [] }[made.way]
  if (!orders) return null
  for (const [i, { name, value }] of list.entries()) {
    const said = whole.sized(sizeOf(value, d.at, d.sizes))
    const sides = NAMED[name ?? orders[i]]
    if (said === null || !sides) return null
    for (const side of sides) found[side] = said
  }
  return found
}
export const insets = (box, path, kind = '') => ({
  props: Object.keys(REACH).map((side) => box + side),
  ends: [end(path, (to, kind) => insets(box, to, kind)), ...Object.entries(SHORT).map(([name, side]) => end(path, (to) => one(box + side, box + side, to, size), `.${name}`))],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const found = isStuck ? null : insetsOf(arg.value, d)
    if (!found) return saidBy(this.props, [], !isStuck && isPlain(arg.value))
    const { l, t, r, b } = found
    const classes = [l, t, r, b].every((v) => v === l && v !== undefined) ? [`${box}-${l}`]
      : [...(l !== undefined && l === r ? [`${box}x-${l}`] : [l && `${box}l-${l}`, r && `${box}r-${r}`]), ...(t !== undefined && t === b ? [`${box}y-${t}`] : [t && `${box}t-${t}`, b && `${box}b-${b}`])]
    return { classes: classes.filter(Boolean), can: this.props }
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
    const isTold = SIDES.some((side) => sides[side] !== undefined)
    // All sides are told together. Where nobody has told any yet, the rest of them stay as the theme has them.
    if (!arg) for (const side of SIDES) if (d.room?.[box]?.[side] > 0) sides[side] ??= String(d.room[box][side])
    if (!isTold) {
      // What has to be there says that there is none.
      return pen.needs.has(path[0]) ? pen.put(d.call, path, { text: 'EdgeInsets.zero', isConst: true }) : pen.clear(d.call, path)
    }
    const [l, t, r, b] = SIDES.map((side) => sides[side] ?? '0')
    const isDirected = (made?.name ?? kind) === 'EdgeInsetsDirectional'
    const name = isDirected ? 'EdgeInsetsDirectional' : 'EdgeInsets'
    const told = (entries) => entries.filter(([, v]) => v !== '0').map(([name, v]) => `${name}: ${v}`).join(', ')
    const text = [t, r, b].every((v) => v === l) ? (l === '0' ? `${name}.zero` : `${name}.all(${l})`)
      : /^from(LTRB|STEB)$/.test(made?.way) ? `${name}.${made.way}(${[l, t, r, b].join(', ')})`
      : l === r && t === b ? `${name}.symmetric(${told([['horizontal', l], ['vertical', t]])})`
      : `${name}.only(${told([[isDirected ? 'start' : 'left', l], ['top', t], [isDirected ? 'end' : 'right', r], ['bottom', b]])})`
    pen.put(d.call, path, { text, isConst: true })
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
  read(node, d) {
    const said = size.read(node, d)
    return said && Number.parseFloat(said) >= ROUND ? 'full' : said
  },
  write: (value) => ({ text: value === 'none' ? '0' : value === 'full' ? String(ROUND) : sizeIn(value), isConst: true }),
}
export const radius = (path) => ({
  ...one('radius', 'rounded', path, { read: radiusOf, write: radiusIn }),
  ends: [end(path, radius), end(path, (to) => one('radius', 'rounded', to, corner), '.circular')],
})
/** The same for what has a form: `shape: RoundedRectangleBorder(borderRadius: …)`. */
export const shape = (path) => {
  const inner = [...path, 'RoundedRectangleBorder', 'borderRadius']
  const plain = radius(inner)
  return {
    props: ['radius'],
    ends: [end(path, shape), ...plain.ends, ...lined([...path, 'RoundedRectangleBorder', 'side'])],
    read(d) {
      const { arg } = follow(d.call, path)
      const form = arg && madeIn(arg.value)?.name
      return form === 'StadiumBorder' ? { classes: ['rounded-full'], can: ['radius'] } : plain.read(d)
    },
    write(pen, d, look) {
      const { arg } = follow(d.call, path)
      const util = look.get('radius')
      if (util === 'rounded-full') return pen.put(d.call, path, { text: 'StadiumBorder()', isConst: true })
      if (util && arg && madeIn(arg.value)?.name === 'StadiumBorder') {
        const { text, isConst } = radiusIn(util.slice(8), d)
        return pen.put(d.call, path, { text: `RoundedRectangleBorder(borderRadius: ${text})`, isConst })
      }
      plain.write(pen, d, look)
    },
  }
}

const EDGES = { T: 'top', R: 'right', B: 'bottom', L: 'left' }
/** One line of a frame. */
export function sideOf(node, d) {
  if (chosenIn(node) === 'none') return { width: '0', color: null }
  const made = madeIn(node)
  if (made && (made.name ?? 'BorderSide') !== 'BorderSide') return null
  if (!made) return null
  const [w, c] = ['width', 'color'].map((name) => argOf(made.call, name)?.value)
  return { width: w ? sizeOf(w, d.at, d.sizes) : '1', color: c ? colorOf(c, d.at, d.colors) : null, hasColor: Boolean(c) }
}
export const lineIn = ({ width, color }, d) => [color && `color: ${colorIn(color, d.at).text}`, width !== '1' && `width: ${width}`].filter(Boolean).join(', ')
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
    return saidBy(this.props, width === null ? [] : [wide({ width })], width !== null || (!isStuck && isPlain(arg.value)))
  },
  write(pen, d, look) {
    const util = look.get('borderWidth')
    util ? pen.put(d.call, path, { text: widthIn(util), isConst: true }) : pen.clear(d.call, path)
  },
})
/** One line that is the same on all sides, `side: BorderSide(…)`. */
export const side = (path) => ({
  props: ['borderWidth', 'borderColor'],
  ends: lined(path),
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const line = isStuck ? null : sideOf(arg.value, d)
    if (!line || line.width === null) return saidBy(this.props, [], !isStuck && isPlain(arg.value))
    if (isUnseen(line)) return saidBy(this.props, [], true)
    return saidBy(this.props, [wide(line), ...(line.color ? [`border-${line.color}`] : line.hasColor ? [] : ['border-[#000000]'])], true)
  },
  write(pen, d, look) {
    const [thick, colour] = ['borderWidth', 'borderColor'].map((property) => look.get(property))
    const width = thick ? widthIn(thick) : '1'
    if ((!thick && !colour) || width === '0') return pen.needs.has(wayOf(path)) ? pen.put(d.call, path, { text: 'BorderSide.none', isConst: true }) : pen.clear(d.call, path)
    const color = colour ? colour.slice(7) : d.hasScheme ? 'outlineVariant' : null
    pen.put(d.call, path, { text: `BorderSide(${lineIn({ width, color }, d)})`, isConst: !color || colorIn(color, d.at).isConst })
  },
})
/** What a line may be told from somewhere else: all of it, or its colour and its width. */
export function lined(path, whole = side) {
  return [end(path, (to, kind) => (kind === 'BorderSide' ? side : whole)(to)), end(path, (to) => one('borderColor', 'border', to, color), '.color'), end(path, breadth, '.width')]
}
export const frame = (path) => ({
  props: ['borderWidth', 'borderColor', ...Object.keys(EDGES).map((side) => `border${side}`)],
  ends: lined(path, frame),
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const made = isStuck ? null : madeIn(arg.value)
    const can = !isStuck && isPlain(arg.value)
    if (made && (made.name ?? 'Border') === 'Border' && made.way === 'all') {
      const { width, color, hasColor } = sideOf({ ...made.call, callee: { type: 'Name', name: 'BorderSide' } }, d)
      if (width === null) return saidBy(this.props, [], can)
      return saidBy(this.props, [wide({ width }), ...(color ? [`border-${color}`] : hasColor ? [] : ['border-[#000000]'])], can)
    }
    if (made && (made.name ?? 'Border') === 'Border' && made.way === '') {
      const sides = Object.entries(EDGES).flatMap(([side, name]) => (argOf(made.call, name) ? [[side, sideOf(argOf(made.call, name).value, d)]] : []))
      if (sides.some(([, line]) => !line || line.width === null)) return saidBy(this.props, [], can)
      const colors = [...new Set(sides.map(([, line]) => line.color))]
      return saidBy(this.props, [...sides.map(([side, { width }]) => `border-${side.toLowerCase()}${width === '1' ? '' : `-${named(width)}`}`), ...(colors.length === 1 && colors[0] ? [`border-${colors[0]}`] : [])], can)
    }
    return saidBy(this.props, [], can)
  },
  write(pen, d, look) {
    const all = look.get('borderWidth')
    const sides = Object.entries(EDGES).flatMap(([side, name]) => (look.get(`border${side}`) ? [[name, widthIn(look.get(`border${side}`), `border-${side.toLowerCase()}`)]] : []))
    const colour = look.get('borderColor')
    // Flutter draws a line in black when nobody tells it a colour, and nobody means that.
    const color = colour ? colour.slice(7) : d.hasScheme ? 'outlineVariant' : null
    if (!all && !sides.length) {
      if (!colour) return pen.clear(d.call, path)
    }
    if (all && widthIn(all) === '0') return pen.clear(d.call, path)
    const isConst = !color || colorIn(color, d.at).isConst
    if (all || !sides.length) return pen.put(d.call, path, { text: `Border.all(${lineIn({ width: all ? widthIn(all) : '1', color }, d)})`, isConst: false })
    const lines = sides.filter(([, width]) => width !== '0')
    if (!lines.length) return pen.clear(d.call, path)
    pen.put(d.call, path, { text: `Border(${lines.map(([name, width]) => `${name}: BorderSide(${lineIn({ width, color }, d)})`).join(', ')})`, isConst })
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
    const can = ['maxLines', 'overflow'].every((name) => d.told.has(name)) && [lines, over, wraps].every((node) => !node || isPlain(node)) ? ['long'] : []
    if (wraps && bare(wraps).value === false && n === null) return { classes: ['whitespace-nowrap'], can }
    if (n === null || !over || chosenIn(over) !== 'ellipsis') return { classes: [], can }
    return { classes: [n === 1 ? 'truncate' : `line-clamp-${n}`], can }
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
    return saidBy([property], value === null ? [] : [value], value !== null || (!isStuck && isPlain(arg.value)))
  },
  write(pen, d, look) {
    const util = look.get(property)
    util ? pen.put(d.call, path, how.write(util, d)) : pen.clear(d.call, path)
  },
})
/** What a widget can be told as well, and nobody has asked for it yet but the widgets that are made of it. */
export const besides = (...parts) => ({ props: [], ends: parts.flatMap((part) => part.ends), read: () => ({ classes: [], can: [] }), write() {} })
