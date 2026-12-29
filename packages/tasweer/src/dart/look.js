// How a widget looks, in the words that the editor has for a look: `p-16` is its padding, `bg-primary` its colour. Flutter keeps all of
// that in what a widget is told, `padding: EdgeInsets.all(16)`, so each word knows where it is written there and how.
import { EditError } from '../errors.js'
import { changeClasses, classKey, knowSize, tokens } from '../classes.js'
import { indentAt, step } from '../layout.js'
import { cut, indented, insert, remove, rowOf, startOf } from './rows.js'
import { addedAs, argOf, bare, canBeConst, chosenIn, colorIn, colorOf, constAt, fixedBy, isSettled, isSure, madeIn, numberOf, pathOf, placesOf, sizeIn, sizeOf, sizedAs, textOf, themed, unfix } from './values.js'

/**
 * A widget with a look of its own. `told` are the names of what its constructor takes, and `around` the widgets that only say how it stands among others: `Expanded(child: …)`.
 * @typedef {{ call: object, tag: string, told: Set<string>, needs: Set<string>, around: object[], inFlex: boolean, isAcross: boolean, isFixed: boolean, hasScheme: boolean, at: import('./values.js').Place, sizes: Map<string, number>, colors: Map<string, string | null> }} Dressed
 * @typedef {{ text: string, isConst: boolean }} Written
 * @typedef {{ classes: string[], can: string[], busy?: string[] }} Read `can` are the properties that may be changed here, and `busy` those that the code picks itself
 * @typedef {{ props: string[], read(d: Dressed): Read, write(pen: Pen, d: Dressed, look: Map<string, string>, changed: string[]): void }} Part `look` are the classes that there will be, by what they are about
 */

const elsewhere = () => new EditError('Это значение собирается в коде, здесь его не изменить. Попросите Claude.')
const alien = () => new EditError('Во Flutter у этого виджета такого вида нет.')
const needed = () => new EditError('Без этого виджет не работает. Можно задать другое значение, а убрать нельзя.')

/** Whether a call makes what is wanted there: `BoxDecoration`, or `FilledButton.styleFrom` of any button. */
const isMade = (made, wanted) => (wanted.startsWith('*.') ? made.way === wanted.slice(2) : (made.name ?? wanted) === wanted && made.way === '')

/** Follows what a widget is told inwards: its `decoration`, then the `color` of the BoxDecoration that is there. A number is the place of what is told without a name. */
export function follow(call, path) {
  let node = call
  for (let i = 0; ; i += 2) {
    const arg = typeof path[i] === 'number' ? (placesOf(node)[path[i]] ?? null) : argOf(node, path[i])
    if (!arg) return { call: node, missing: path.slice(i) }
    if (i === path.length - 1) return { call: node, arg }
    const made = madeIn(arg.value)
    if (!made || !isMade(made, path[i + 1])) return { call: node, arg, isStuck: true }
    node = made.call
  }
}

/** A value that is written out, and not picked by the code: another one may take its place. */
const isPlain = (node) => !['Choice', 'Switch', 'Binary', 'Function', 'Assign', 'Cascade', 'Await', 'Throw'].includes(bare(node)?.type)

/** What a widget holds is told last. */
const HOLDS = /^(child|children|sliver|slivers|body|home)$/

/** Writes into the code of one widget. One pen makes one change. */
export class Pen {
  /** @param {import('magic-string').default} s @param {object[]} way from the file down to the widget @param {Dressed} d `needs` of it is what the widget has to be told */
  constructor(s, mod, way, { needs, at }) {
    Object.assign(this, { s, mod, way, needs, at })
  }
  /** What the app has to work out itself cannot be made once for all of it, whatever stands around that. */
  settled(written) {
    return { ...written, isConst: written.isConst && isSettled(written.text, this.at) }
  }
  /** What stands around a place inside of the widget. */
  wayTo(node) {
    const way = [...this.way]
    while (way.at(-1) !== node) {
      const next = inside(way.at(-1), node)
      if (!next) break
      way.push(next)
    }
    return way
  }
  /** `const` goes before a value where nothing around it says so already. */
  worded({ text, isConst }, way) {
    return isConst && /^[A-Z.]\w*[.(]/.test(text) && text.endsWith(')') && !fixedBy(way) ? `const ${text}` : text
  }
  /** Puts a value in the place of another one. */
  swap(node, value) {
    const written = this.settled(value)
    const way = this.wayTo(node)
    if (!written.isConst) unfix(this.s, this.mod, way)
    this.s.overwrite(node.start, node.end, this.worded(written, way.slice(0, -1)))
  }
  /** Tells a widget something new. What it holds stays the last. */
  add(call, name, value) {
    const written = this.settled(value)
    const way = this.wayTo(call)
    if (!written.isConst) unfix(this.s, this.mod, [...way, written])
    const row = rowOf(call.args)
    insert(this.s, this.mod, row, HOLDS.test(name) ? row.items.length : this.#placeIn(row), `${name ? `${name}: ` : ''}${this.worded(written, way)}`)
  }
  #placeIn({ items }) {
    const at = items.findIndex((arg) => HOLDS.test(arg.name))
    return at < 0 ? items.length : at
  }
  drop(call, arg) {
    remove(this.s, this.mod, rowOf(call.args), arg)
  }
  /** Writes a value at the end of a path, with all that has to be around it. */
  put(call, path, written) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (found.arg) return this.swap(found.arg.value, written)
    const [name, ...rest] = found.missing
    let { text } = written
    for (let i = rest.length - 1; i > 0; i -= 2) text = `${rest[i - 1].replace(/^\*/, () => this.nameOf(call))}(${rest[i]}: ${text})`
    this.add(found.call, name, { text, isConst: written.isConst && !path.some((part) => part.startsWith('*')) })
  }
  /** Says several plain things to one widget at once. Those without a value go. */
  many(call, told) {
    const row = rowOf(call.args)
    const [gone, fresh] = [[], []]
    if (Object.values(told).some((text) => text !== undefined && !isSettled(text, this.at))) unfix(this.s, this.mod, [...this.wayTo(call), { type: 'New' }])
    for (const [name, text] of Object.entries(told)) {
      const arg = argOf(call, name)
      if (arg && text !== undefined) this.s.overwrite(arg.value.start, arg.value.end, text)
      else if (arg) gone.push(arg)
      else if (text !== undefined) fresh.push(`${name}: ${text}`)
    }
    // What is new takes the place of what goes.
    while (gone.length && fresh.length) {
      const { start, end } = gone.shift()
      this.s.overwrite(start, end, fresh.shift())
    }
    if (gone.length) remove(this.s, this.mod, row, ...gone)
    if (fresh.length) insert(this.s, this.mod, row, this.#placeIn(row), fresh.join(', '))
  }
  /** Where the class is named that a call makes. */
  classIn(call) {
    let node = call.callee
    while (node.type === 'Member' && !/^_?[A-Z]/.test(node.name)) node = node.value
    if (node.type === 'Typed') node = node.value
    return node.type === 'Member' ? node.at : node
  }
  /** The name of it, with that of the library when the code says it. */
  nameOf(call) {
    return this.mod.code.slice(call.callee.start, this.classIn(call).end)
  }
  /** Puts a widget around another one. */
  wrap(call, name, told = '') {
    const { s, mod } = this
    const from = call.start + constAt(mod.code, call).length
    if (!mod.code.slice(call.start, call.end).includes('\n')) {
      s.appendRight(from, `${name}(${told}child: `)
      return void s.appendLeft(call.end, ')')
    }
    const indent = indentAt(mod.code, call.start)
    const inner = indent + step(mod.code)
    const lines = [told.replace(/, $/, ','), `child: ${indented(cut(mod, { start: from, end: call.end }), inner)},`].filter(Boolean)
    s.overwrite(from, call.end, `${name}(\n${lines.map((line) => `${inner}${line}\n`).join('')}${indent})`)
  }
  /** Takes away a widget that is around another one. What somebody has noted there stays. */
  unwrap(outer, call) {
    const { s, mod } = this
    const indent = indentAt(mod.code, outer.start)
    const notes = mod.notes.filter(({ s: start, e }) => start > outer.start && e < outer.end && (e <= call.start || start >= call.end)).map(({ s: start, e }) => `${mod.code.slice(start, e)}\n${indent}`)
    const text = `${notes.join('')}${outer.word === 'const' && !call.word ? 'const ' : ''}${indented(cut(mod, call), indent)}`
    s.overwrite(outer.start, outer.end, text)
  }
  /** Takes a value away, with what was there only for it. */
  clear(call, path) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (!found.arg) return
    const outer = path.length > 2 && found.call.args.list.length === 1 ? path.slice(0, -2) : null
    if (outer && !(outer.length === 1 && this.needs.has(outer[0]))) return this.clear(call, outer)
    if (path.length === 1 && this.needs.has(path[0])) throw needed()
    this.drop(found.call, found.arg)
  }
}
function inside(home, node) {
  for (const key of Object.keys(home)) {
    const value = home[key]
    for (const one of Array.isArray(value) ? value : [value]) if (one && typeof one.type === 'string' && one.start <= node.start && one.end >= node.end) return one
  }
  return null
}

// Ways to say a value.

const size = {
  read: (node, { at, sizes }) => sizeOf(node, at, sizes),
  write: (value) => ({ text: sizeIn(value), isConst: true }),
}
const color = {
  read: (node, { at, colors }) => colorOf(node, at, colors),
  write: (value, { at }) => colorIn(value, at),
}
/** So many times a size, whatever it is counted in. */
const times = (said, n) => said.replace(/^[\d.]*\d/, (amount) => String(Math.round(amount * n * 1000) / 1000))
/** A circle is told how far it goes from its middle, and the look says how large it is. */
const circle = {
  read(node, d) {
    const said = sizeOf(node, d.at)
    return said && (/^\d/.test(said) ? times(said, 2) : number(2).read(node, d))
  },
  write(value) {
    const text = sizeIn(value)
    if (!/^\d/.test(text)) throw alien()
    return { text: times(text, 1 / 2), isConst: true }
  },
}
/** A plain number. `by` is how many of it make one of the look. */
const number = (by = 1, form = (n) => String(n)) => ({
  read(node, { at }) {
    const n = numberOf(node, at)
    return n === null ? null : form(Math.round(n * by * 1000) / 1000)
  },
  write(value) {
    const n = Number(value.replace(/^\[|(px)?\]$/g, ''))
    if (Number.isNaN(n)) throw alien()
    return { text: String(Math.round((n / by) * 10000) / 10000), isConst: true }
  },
})
const WEIGHTS = { thin: 'w100', extralight: 'w200', light: 'w300', normal: 'w400', medium: 'w500', semibold: 'w600', bold: 'w700', extrabold: 'w800', black: 'w900' }
const weight = {
  read(node) {
    const name = chosenIn(node)
    return name === 'normal' || name === 'bold' ? name : (Object.keys(WEIGHTS).find((key) => WEIGHTS[key] === name) ?? null)
  },
  write(value) {
    if (!WEIGHTS[value]) throw alien()
    return { text: `FontWeight.${value === 'normal' || value === 'bold' ? value : WEIGHTS[value]}`, isConst: true }
  },
}

/** What is not told may be told, if there is a name for it. @returns {Read} */
const unsaid = (props, d, path, missing) => ({ classes: [], can: missing.length < path.length || d.told.has(path[0]) ? props : [] })
/** @returns {Read} */
const saidBy = (props, classes, can) => (can ? { classes, can: props } : { classes, can: [], busy: props })

/** One property of a look that is one value in the code, `gap-8` for `spacing: 8`. `none` is what a widget is told that cannot do without it. */
const one = (property, prefix, path, how, none = null) => ({
  props: [property],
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
const pick = (property, path, type, words) => ({
  props: [property],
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
const spot = (property, prefix, path) => ({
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
const tint = {
  props: ['color'],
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
const insets = (box, path) => ({
  props: Object.keys(REACH).map((side) => box + side),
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
    if (!isTold) {
      // What has to be there says that there is none.
      return pen.needs.has(path[0]) ? pen.put(d.call, path, { text: 'EdgeInsets.zero', isConst: true }) : pen.clear(d.call, path)
    }
    const [l, t, r, b] = SIDES.map((side) => sides[side] ?? '0')
    const isDirected = made?.name === 'EdgeInsetsDirectional'
    const kind = isDirected ? 'EdgeInsetsDirectional' : 'EdgeInsets'
    const named = (entries) => entries.filter(([, v]) => v !== '0').map(([name, v]) => `${name}: ${v}`).join(', ')
    const text = [t, r, b].every((v) => v === l) ? (l === '0' ? `${kind}.zero` : `${kind}.all(${l})`)
      : l === r && t === b ? `${kind}.symmetric(${named([['horizontal', l], ['vertical', t]])})`
      : `${kind}.only(${named([[isDirected ? 'start' : 'left', l], ['top', t], [isDirected ? 'end' : 'right', r], ['bottom', b]])})`
    pen.put(d.call, path, { text, isConst: true })
  },
})

// Corners, lines and shadows.

const ROUND = 999
/** How round the corners are: all of them in the same way. */
function radiusOf(node, d) {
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
function radiusIn(value, { isFixed, at }) {
  if (value === 'none' || value === '0') return { text: 'BorderRadius.zero', isConst: true }
  const text = value === 'full' ? String(ROUND) : sizeIn(value)
  return isFixed && isSettled(text, at) ? { text: `BorderRadius.all(Radius.circular(${text}))`, isConst: true } : { text: `BorderRadius.circular(${text})`, isConst: false }
}
const radius = (path) => one('radius', 'rounded', path, { read: radiusOf, write: radiusIn })
/** The same for what has a form: `shape: RoundedRectangleBorder(borderRadius: …)`. */
const shape = (path) => {
  const inner = [...path, 'RoundedRectangleBorder', 'borderRadius']
  const plain = radius(inner)
  return {
    props: ['radius'],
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
function sideOf(node, d) {
  if (chosenIn(node) === 'none') return { width: '0', color: null }
  const made = madeIn(node)
  if (made && (made.name ?? 'BorderSide') !== 'BorderSide') return null
  if (!made) return null
  const [w, c] = ['width', 'color'].map((name) => argOf(made.call, name)?.value)
  return { width: w ? sizeOf(w, d.at, d.sizes) : '1', color: c ? colorOf(c, d.at, d.colors) : null, hasColor: Boolean(c) }
}
const lineIn = ({ width, color }, d) => [color && `color: ${colorIn(color, d.at).text}`, width !== '1' && `width: ${width}`].filter(Boolean).join(', ')
const frame = (path) => ({
  props: ['borderWidth', 'borderColor', ...Object.keys(EDGES).map((side) => `border${side}`)],
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return unsaid(this.props, d, path, missing)
    const made = isStuck ? null : madeIn(arg.value)
    const can = !isStuck && isPlain(arg.value)
    if (made && (made.name ?? 'Border') === 'Border' && made.way === 'all') {
      const { width, color, hasColor } = sideOf({ ...made.call, callee: { type: 'Name', name: 'BorderSide' } }, d)
      if (width === null) return saidBy(this.props, [], can)
      return saidBy(this.props, [width === '1' ? 'border' : `border-${named(width)}`, ...(color ? [`border-${color}`] : hasColor ? [] : ['border-[#000000]'])], can)
    }
    if (made && (made.name ?? 'Border') === 'Border' && made.way === '') {
      const sides = Object.entries(EDGES).flatMap(([side, name]) => (argOf(made.call, name) ? [[side, sideOf(argOf(made.call, name).value, d)]] : []))
      if (sides.some(([, line]) => !line || line.width === null)) return saidBy(this.props, [], can)
      const colors = [...new Set(sides.map(([, line]) => line.color))]
      return saidBy(this.props, [...sides.map(([side, { width }]) => `border-${side.toLowerCase()}${width === '1' ? '' : `-${width}`}`), ...(colors.length === 1 && colors[0] ? [`border-${colors[0]}`] : [])], can)
    }
    return saidBy(this.props, [], can)
  },
  write(pen, d, look) {
    const widthIn = (util, prefix) => (util === prefix ? '1' : sizeIn(util.slice(prefix.length + 1)))
    const all = look.get('borderWidth')
    const sides = Object.entries(EDGES).flatMap(([side, name]) => (look.get(`border${side}`) ? [[name, widthIn(look.get(`border${side}`), `border-${side.toLowerCase()}`)]] : []))
    const colour = look.get('borderColor')
    // Flutter draws a line in black when nobody tells it a colour, and nobody means that.
    const color = colour ? colour.slice(7) : d.hasScheme ? 'outlineVariant' : null
    if (!all && !sides.length) {
      if (!colour) return pen.clear(d.call, path)
    }
    if (all && widthIn(all, 'border') === '0') return pen.clear(d.call, path)
    const isConst = !color || colorIn(color, d.at).isConst
    if (all || !sides.length) return pen.put(d.call, path, { text: `Border.all(${lineIn({ width: all ? widthIn(all, 'border') : '1', color }, d)})`, isConst: false })
    const lines = sides.filter(([, width]) => width !== '0')
    if (!lines.length) return pen.clear(d.call, path)
    pen.put(d.call, path, { text: `Border(${lines.map(([name, width]) => `${name}: BorderSide(${lineIn({ width, color }, d)})`).join(', ')})`, isConst })
  },
})

/** Heights that Flutter has shadows for. */
const HEIGHTS = ['0', '1', '2', '3', '4', '6', '8', '9', '12', '16', '24']
const height = (path) => one('shadow', 'shadow', path, {
  read(node, d) {
    const said = number().read(node, d)
    return said === '0' ? 'none' : said
  },
  write: (value) => ({ text: value === 'none' ? '0' : sizeIn(value), isConst: true }),
})
/** A box that only is painted has a list of shadows, and Flutter knows which of them goes with which height. */
const cast = (path) => one('shadow', 'shadow', path, {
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

// Letters.

/** What a style of text is made of: one that has a name, and what is changed in it. */
function styleOf(node) {
  const e = bare(node)
  const made = madeIn(e)
  if (made && (made.name ?? 'TextStyle') === 'TextStyle' && made.way === '') return { base: null, call: made.call }
  if (e?.type === 'Call' && e.callee.type === 'Member' && e.callee.name === 'copyWith') return { base: e.callee.value, call: e }
  return isPlain(e) && e?.type !== 'Call' ? { base: e, call: null } : { base: e, call: null, isOther: true }
}
/** What has a style by name: `titleLarge` of the theme, or a constant of the project. */
function typeOf(node, at) {
  const path = pathOf(node, at)
  if (path?.[0] === 'Theme' && path[1] === 'textTheme' && path.length === 3) return path[2]
  // The rest of the theme are parts that the app has added, by their classes.
  const own = path?.[0] === 'Theme' ? path.slice(1) : path
  return own?.length === 2 && /^[A-Z]/.test(own[0]) ? own.join('.') : null
}
/** A style of the theme may be missing, and then there is nothing to change in it. */
function isMaybe(node, at) {
  const path = pathOf(node, at)
  if (path?.[0] !== 'Theme' || isSure(node, at)) return false
  return path[1] === 'textTheme' || Boolean(addedAs(path.slice(1).join('.'), at)?.maybe)
}
function typeIn(value, at) {
  if (/^[a-z]/.test(value)) return { text: themed(['textTheme', value], at), isConst: false, isMaybe: true }
  const kind = addedAs(value, at)
  return kind ? { text: themed(value.split('.'), at), isConst: false, isMaybe: kind.maybe } : { text: value, isConst: true, isMaybe: false }
}

/** The colour of a text and its size are written in the same way, so a constant that is a size has to be known for one. */
const named = (value) => {
  if (value?.includes('.') && /^[A-Z]/.test(value)) knowSize(value)
  return value
}
const LETTERS = {
  fontSize: ['text', 'fontSize', { ...size, read: (node, d) => named(size.read(node, d)) }],
  weight: ['font', 'fontWeight', weight],
  color: ['text', 'color', color],
  leading: ['leading', 'height', number()],
  tracking: ['tracking', 'letterSpacing', number(1, (n) => `[${n}px]`)],
}
const SLANT = { italic: 'italic', 'not-italic': 'normal' }
const LINES = { underline: 'underline', 'line-through': 'lineThrough', 'no-underline': 'none' }
const letters = (path) => {
  const part = (property) => {
    const [prefix, name, how] = LETTERS[property] ?? {
      italic: ['', 'fontStyle', { read: (node) => Object.keys(SLANT).find((key) => SLANT[key] === chosenIn(node)) ?? null, write: (value) => ({ text: `FontStyle.${SLANT[value]}`, isConst: true }) }],
      line: ['', 'decoration', { read: (node) => Object.keys(LINES).find((key) => LINES[key] === chosenIn(node)) ?? null, write: (value) => ({ text: `TextDecoration.${LINES[value]}`, isConst: true }) }],
    }[property]
    return { prefix: prefix && `${prefix}-`, name, how }
  }
  const props = ['typo', ...Object.keys(LETTERS), 'italic', 'line']
  /** The code that has the style, and what it is made of. */
  const found = (d) => {
    const { arg, isStuck, missing } = follow(d.call, path)
    return { arg, isStuck, isOpen: missing ? missing.length < path.length || d.told.has(path[0]) : false, ...(arg && !isStuck && styleOf(arg.value)) }
  }
  return {
    props,
    read(d) {
      const { arg, isStuck, isOpen, base, call, isOther } = found(d)
      if (!arg) return { classes: [], can: isOpen ? props : [] }
      if (isStuck || (isOther && !call && !isPlain(arg.value))) return { classes: [], can: [], busy: props }
      const type = base && typeOf(base, d.at)
      const classes = type ? [`textstyle-${type}`] : []
      const can = ['typo']
      const busy = []
      for (const property of props.slice(1)) {
        const { prefix, name, how } = part(property)
        const own = call && argOf(call, name)
        const value = own ? how.read(own.value, d) : null
        if (value !== null) classes.push(prefix + value)
        ;(!own || value !== null || isPlain(own.value) ? can : busy).push(property)
      }
      return { classes, can, busy }
    },
    write(pen, d, look, changed) {
      const { arg, isStuck, base, call } = found(d)
      if (isStuck) throw elsewhere()
      const { at } = d
      const isTyped = changed.includes('typo')
      const said = changed.filter((property) => property !== 'typo').map((property) => {
        const { prefix, name, how } = part(property)
        const util = look.get(property)
        return { name, written: util ? how.write(util.slice(prefix.length), d) : null }
      })
      const next = isTyped ? (look.get('typo') ? typeIn(look.get('typo').slice(10), at) : null) : base && { text: textOf(at, base), isConst: false, isMaybe: isMaybe(base, at) }
      // What is changed in the style, as it is written now and with the news.
      const kept = (call?.args.list ?? []).filter((a) => !said.some((one) => one.name === a.name)).map((a) => ({ text: textOf(at, a), isConst: canBeConst(a.value, at) }))
      const fresh = said.filter(({ written }) => written).map(({ name, written }) => ({ text: `${name}: ${written.text}`, isConst: written.isConst }))
      const all = [...kept, ...fresh]
      if (!next && !all.length) return pen.clear(d.call, path)
      const text = all.map((one) => one.text).join(', ')
      const written = !next ? { text: `TextStyle(${text})`, isConst: all.every((one) => one.isConst) } : !all.length ? { text: next.text, isConst: next.isConst } : { text: `${next.text}${next.isMaybe ? '?' : ''}.copyWith(${text})`, isConst: false }
      if (!isTyped && call && said.length === 1) {
        // Nothing but one thing of the style changes, and all around it stays the way it was written.
        const [{ name, written: value }] = said
        const own = argOf(call, name)
        if (own && value) return pen.swap(own.value, value)
        if (!own && value) return pen.add(call, name, value)
        if (own && call.args.list.length > 1) return pen.drop(call, own)
        if (!own) return
      }
      arg ? pen.swap(arg.value, written) : pen.put(d.call, path, written)
    },
  }
}
/** How many lines a text may take, and what becomes of the rest. */
const long = {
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

// Which widget has what.

/** A box that is painted: its colour stands right in the widget until something else has to be painted too. */
const painted = (() => {
  const inner = ['decoration', 'BoxDecoration']
  const parts = { bg: one('bg', 'bg', [...inner, 'color'], color), at: spot('bgAt', 'bg', [...inner, 'image', 'DecorationImage', 'alignment']), radius: radius([...inner, 'borderRadius']), frame: frame([...inner, 'border']), shadow: cast([...inner, 'boxShadow']) }
  const alone = one('bg', 'bg', ['color'], color)
  const all = Object.values(parts)
  const isRound = (d) => {
    const { arg, missing } = follow(d.call, [...inner, 'shape'])
    return !missing && arg && chosenIn(arg.value) === 'circle'
  }
  return {
    props: all.flatMap((part) => part.props),
    read(d) {
      const hasBox = argOf(d.call, 'decoration')
      const read = [hasBox || !d.told.has('color') ? parts.bg : alone, ...all.slice(1)].map((part) => part.read(d))
      const classes = read.flatMap((r) => r.classes)
      return { classes: isRound(d) ? [...classes, 'rounded-full'] : classes, can: read.flatMap((r) => r.can), busy: read.flatMap((r) => r.busy ?? []) }
    },
    write(pen, d, look, changed) {
      const hasBox = argOf(d.call, 'decoration')
      const own = argOf(d.call, 'color')
      const others = changed.filter((property) => property !== 'bg')
      if (!hasBox && own && others.some((property) => look.get(property))) {
        // Both cannot be told at once, so the colour goes into the box first.
        return pen.again(() => pen.s.overwrite(own.start, own.end, `decoration: BoxDecoration(color: ${textOf(d.at, own.value)})`), changed)
      }
      if (changed.includes('radius') && isRound(d)) return pen.again(() => pen.clear(d.call, [...inner, 'shape']), changed)
      const [first, ...rest] = [...new Set(changed.map((property) => (property === 'bg' && !hasBox && d.told.has('color') && !others.some((p) => look.get(p)) ? alone : all.find((part) => part.props.includes(property)))))]
      const about = (part) => changed.filter((property) => part.props.includes(property))
      if (rest.length) return pen.again(() => first.write(pen, d, look, about(first)), changed.filter((property) => !first.props.includes(property)))
      first.write(pen, d, look, changed)
    },
  }
})()

const bounds = (path) => [['minW', 'min-w', 'minWidth'], ['maxW', 'max-w', 'maxWidth'], ['minH', 'min-h', 'minHeight'], ['maxH', 'max-h', 'maxHeight']].map(([property, prefix, name]) => one(property, prefix, [...path, 'BoxConstraints', name], size))
const JUSTIFY = { start: 'justify-start', center: 'justify-center', end: 'justify-end', spaceBetween: 'justify-between', spaceAround: 'justify-around', spaceEvenly: 'justify-evenly' }
const ITEMS = { start: 'items-start', center: 'items-center', end: 'items-end', stretch: 'items-stretch', baseline: 'items-baseline' }
const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify', start: 'text-start', end: 'text-end' }
const FIT = { cover: 'object-cover', contain: 'object-contain', fill: 'object-fill', none: 'object-none', scaleDown: 'object-scale-down' }
const width = one('w', 'w', ['width'], size)
const tall = one('h', 'h', ['height'], size)
const opacity = one('opacity', 'opacity', ['opacity'], number(100), '1')
const align = pick('align', ['textAlign'], 'TextAlign', ALIGN)

/** Words of a look that a widget has by what it is. */
const always = (...classes) => ({ props: [], read: () => ({ classes, can: [] }), write() {} })
/** A row that may become a column. */
const direction = {
  props: ['direction'],
  read: ({ tag }) => ({ classes: ['flex', tag === 'Row' ? 'flex-row' : 'flex-col'], can: ['direction'] }),
  write(pen, d, look) {
    const util = look.get('direction') ?? 'flex-row'
    if (!/^flex-(row|col)$/.test(util)) throw alien()
    const { callee } = d.call
    const name = callee.type === 'Member' ? callee.at : callee
    pen.s.overwrite(name.start, name.end, util === 'flex-row' ? 'Row' : 'Column')
  },
}
const flex = [direction, pick('justify', ['mainAxisAlignment'], 'MainAxisAlignment', JUSTIFY), pick('items', ['crossAxisAlignment'], 'CrossAxisAlignment', ITEMS), one('gap', 'gap', ['spacing'], size)]

const aspect = {
  props: ['aspect'],
  read(d) {
    const arg = argOf(d.call, 'aspectRatio')
    const n = arg && numberOf(arg.value, d.at)
    if (!n) return { classes: [], can: [], busy: ['aspect'] }
    return { classes: [Math.abs(n - 1) < 0.001 ? 'aspect-square' : Math.abs(n - 16 / 9) < 0.01 ? 'aspect-video' : `aspect-[${Math.round(n * 1000) / 1000}]`], can: ['aspect'] }
  },
  write(pen, d, look) {
    const util = look.get('aspect')
    const text = { 'aspect-square': '1', 'aspect-video': '16 / 9' }[util] ?? util?.match(/^aspect-\[([\d.\s/]+)\]$/)?.[1]
    if (!text) throw alien()
    pen.put(d.call, ['aspectRatio'], { text, isConst: true })
  },
}

/** A button is told its look all in one. */
const button = [
  one('bg', 'bg', ['style', '*.styleFrom', 'backgroundColor'], color), one('color', 'text', ['style', '*.styleFrom', 'foregroundColor'], color),
  insets('p', ['style', '*.styleFrom', 'padding']), shape(['style', '*.styleFrom', 'shape']), height(['style', '*.styleFrom', 'elevation']),
]
const icon = [one('size', 'size', ['size'], size), one('color', 'text', ['color'], color)]
const picture = [width, tall, pick('fit', ['fit'], 'BoxFit', FIT), spot('fitAt', 'object', ['alignment'])]
/** A photo has its own colours, so nobody is offered another one for it. An icon that is kept in a file is told one. */
const ink = one('color', 'text', ['color'], color)
const photo = [...picture, { ...ink, read: (d) => (argOf(d.call, 'color') ? ink.read(d) : { classes: [], can: [] }) }]
const text = [letters(['style']), align, long]
const box = [insets('p', ['padding']), insets('m', ['margin']), painted, width, tall, ...bounds(['constraints'])]
const grid = (path) => [always('grid'), one('cols', 'grid-cols', [...path, 'crossAxisCount'], number()), one('gapX', 'gap-x', [...path, 'crossAxisSpacing'], size), one('gapY', 'gap-y', [...path, 'mainAxisSpacing'], size)]
const padded = [insets('p', ['padding'])]
/** What keeps two others apart in a row goes the way of the row. */
const between = (() => {
  const [wide, high] = [one('w', 'w', [0], size), one('h', 'h', [0], size)]
  const partOf = ({ isAcross }) => (isAcross ? wide : high)
  return { props: ['w', 'h'], read: (d) => partOf(d).read(d), write: (pen, d, look) => partOf(d).write(pen, d, look) }
})()
/** An empty box that keeps two others apart has a size of one way, and nobody would see another. */
const apart = (part, name, other) => ({ ...part, read: (d) => (argOf(d.call, 'child') || argOf(d.call, name) || !argOf(d.call, other) ? part.read(d) : { classes: [], can: [] }) })

/** @type {Record<string, Part[]>} */
const PARTS = {
  Text: text, SelectableText: text, RichText: [align],
  Icon: icon, ImageIcon: icon,
  Image: photo, FadeInImage: picture, SvgPicture: [...picture, tint], CachedNetworkImage: photo, ExtendedImage: photo,
  Container: box, AnimatedContainer: box, Ink: box, DecoratedBox: [painted], ColoredBox: [one('bg', 'bg', ['color'], color, 'Colors.transparent')],
  Padding: padded, AnimatedPadding: padded, SliverPadding: padded,
  Row: flex, Column: flex,
  Wrap: [always('flex', 'flex-wrap'), pick('justify', ['alignment'], 'WrapAlignment', { ...JUSTIFY }), one('gapX', 'gap-x', ['spacing'], size), one('gapY', 'gap-y', ['runSpacing'], size)],
  SizedBox: [apart(width, 'width', 'height'), apart(tall, 'height', 'width')], Gap: [between], SliverGap: [between], ConstrainedBox: bounds(['constraints']), LimitedBox: [], AspectRatio: [aspect], Opacity: [opacity], AnimatedOpacity: [opacity],
  ClipRRect: [radius(['borderRadius'])],
  Card: [one('bg', 'bg', ['color'], color), shape(['shape']), height(['elevation']), insets('m', ['margin'])],
  Material: [one('bg', 'bg', ['color'], color), radius(['borderRadius']), height(['elevation'])],
  CircleAvatar: [one('size', 'size', ['radius'], circle), one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color)],
  ListView: padded, SingleChildScrollView: padded, BoxScrollView: padded,
  GridView: [...padded, ...grid([])], 'GridView.builder': [...padded, ...grid(['gridDelegate', 'SliverGridDelegateWithFixedCrossAxisCount'])],
  Scaffold: [one('bg', 'bg', ['backgroundColor'], color)],
  AppBar: [one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color), height(['elevation'])],
  FilledButton: button, ElevatedButton: button, OutlinedButton: button, TextButton: button,
  IconButton: [one('size', 'size', ['iconSize'], size), one('color', 'text', ['color'], color)],
  FloatingActionButton: [one('bg', 'bg', ['backgroundColor'], color), one('color', 'text', ['foregroundColor'], color), height(['elevation']), shape(['shape'])],
  Chip: [one('bg', 'bg', ['backgroundColor'], color), insets('p', ['padding']), shape(['shape'])],
  ListTile: [insets('p', ['contentPadding']), one('bg', 'bg', ['tileColor'], color), shape(['shape'])],
  Divider: [one('color', 'text', ['color'], color), one('h', 'h', ['height'], size)], VerticalDivider: [one('color', 'text', ['color'], color), one('w', 'w', ['width'], size)],
  CircularProgressIndicator: [one('color', 'text', ['color'], color), one('bg', 'bg', ['backgroundColor'], color)], LinearProgressIndicator: [one('color', 'text', ['color'], color), one('bg', 'bg', ['backgroundColor'], color)],
}
PARTS['GridView.extent'] = padded
PARTS['GridView.custom'] = padded

/** What only says how a widget stands among others, and draws nothing itself. */
export const AROUND = new Set(['Expanded', 'Flexible', 'Positioned'])

/** The share of the room that a widget takes in its row. */
const share = {
  props: ['stretch'],
  read({ around, inFlex, at, tag }) {
    const own = around.findLast((call) => /^(Expanded|Flexible)$/.test(madeIn(call).name))
    // A spacer is nothing but such a share itself.
    if (!own) return { classes: [], can: inFlex && tag !== 'Spacer' ? ['stretch'] : [] }
    const n = argOf(own, 'flex') ? numberOf(argOf(own, 'flex').value, at) : 1
    const isLoose = madeIn(own).name === 'Flexible' && chosenIn(argOf(own, 'fit')?.value) !== 'tight'
    return { classes: [isLoose ? 'flex-auto' : `flex-${n ?? 1}`], can: ['stretch'] }
  },
  write(pen, { around, call }, look) {
    const own = around.findLast((one) => /^(Expanded|Flexible)$/.test(madeIn(one).name))
    const util = look.get('stretch')
    const name = !util || /^flex-(none|initial)$/.test(util) ? null : util === 'flex-auto' ? 'Flexible' : 'Expanded'
    const n = util?.match(/^flex-(\d+)$/)?.[1]
    if (!name) return own && pen.unwrap(own, call)
    if (!own) return pen.wrap(call, name, n && n !== '1' ? `flex: ${n}, ` : '')
    const { start, end } = pen.classIn(own)
    pen.s.overwrite(start, end, name)
    pen.many(own, { flex: n && n !== '1' ? n : undefined, fit: undefined })
  },
}
/** Where a widget is kept over what is under it. */
const kept = {
  props: ['position', 'top', 'right', 'bottom', 'left'],
  read({ around, at, sizes }) {
    const own = around.findLast((call) => madeIn(call).name === 'Positioned')
    if (!own || madeIn(own).way) return { classes: own ? ['absolute'] : [], can: [] }
    const sides = this.props.slice(1)
    const said = sides.flatMap((side) => (argOf(own, side) ? [[side, sizeOf(argOf(own, side).value, at, sizes)]] : []))
    return { classes: ['absolute', ...said.flatMap(([side, value]) => (value === null ? [] : value.startsWith('-') ? `-${side}-${value.slice(1)}` : `${side}-${value}`))], can: sides.filter((side) => !argOf(own, side) || isPlain(argOf(own, side).value)) }
  },
  write(pen, { around }, look, changed) {
    const own = around.findLast((call) => madeIn(call).name === 'Positioned')
    if (!own || changed.includes('position')) throw alien()
    pen.many(own, Object.fromEntries(changed.map((side) => {
      const util = look.get(side)
      const [, sign, value] = util?.match(/^(-?)[a-z]+-(.+)$/) ?? []
      return [side, value && value !== 'auto' ? sign + sizeIn(value) : undefined]
    })))
  },
}

const partsOf = (d) => [...(PARTS[d.tag] ?? PARTS[d.tag.split('.')[0]] ?? []), share, kept]

/** Whether the look of a widget is known here at all. */
export const isDressed = (tag) => Boolean(PARTS[tag] ?? PARTS[tag.split('.')[0]])

const readBy = (parts, d) => parts.map((part) => part.read(d))
/**
 * What a widget looks like, and what of it can be changed.
 * @param {Dressed} d
 */
export function lookOf(d) {
  const read = readBy(partsOf(d), d)
  const [can, busy] = ['can', 'busy'].map((key) => [...new Set(read.flatMap((r) => r[key] ?? []))])
  return { classes: read.flatMap((r) => r.classes).join(' '), can, busy }
}

const byProperty = (classes) => new Map(tokens(classes).map((cls) => [classKey(cls)?.slice(1), cls]))
/**
 * The next step of a change of the look: one part of it is written at a time.
 * @param {Record<string, string | null>} changes
 * @returns {Record<string, string | null>} what is left for the steps after it
 */
export function redress(s, mod, d, way, changes) {
  const pen = new Pen(s, mod, way, d)
  const parts = partsOf(d)
  const { classes, can } = lookOf(d)
  const next = changeClasses(classes, changes)
  if (Object.keys(changes).some((key) => !key.startsWith('/'))) throw new EditError('Во Flutter вид не меняется по ширине экрана или по нажатию. Попросите Claude.')
  const [was, look] = [classes, next].map(byProperty)
  const changed = Object.keys(changes).map((key) => key.slice(1)).filter((property) => look.get(property) !== was.get(property))
  if (!changed.length) return {}
  const part = parts.find((one) => one.props.includes(changed[0]))
  if (!part) throw alien()
  const own = changed.filter((property) => part.props.includes(property))
  if (own.some((property) => !can.includes(property))) throw own.some((property) => part.read(d).busy?.includes(property)) ? elsewhere() : alien()
  let left = changed.filter((property) => !own.includes(property))
  pen.again = (step, rest) => {
    step()
    left = [...rest, ...left]
  }
  part.write(pen, d, look, own)
  return Object.fromEntries(left.map((property) => [`/${property}`, look.get(property) ?? null]))
}
