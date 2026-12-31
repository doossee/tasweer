// Another colour for the whole app, written where the code says it: at the name that the code has for it, or in the theme, which gets a scheme of colours where it has none.
import { EditError } from '../errors.js'
import { indentAt, lineStart, step } from '../layout.js'
import { librariesNow } from './module.js'
import { aroundOf, nodeAt } from './paths.js'
import { Pen } from './pen.js'
import { indented, insert, isTall, rowOf } from './rows.js'
import { inSteps } from './steps.js'
import { argOf, bare, chosenIn, colorIn, madeIn, numberOf, unfix } from './values.js'

const gone = () => new EditError('Этого места в теме приложения больше нет.')
/** Lines of Dart are not longer than that. */
const WIDE = 80
/** What the older way to a scheme of colours calls what the newer one has too. */
const IN_SCHEME = { brightness: 'brightness', accentColor: 'secondary', cardColor: 'surface', errorColor: 'error' }

/**
 * The colour at the end of such a way becomes another one.
 * @param {object} mod
 * @param {{ way: string[], value: string }} edit `way` are the names that lead to where the colour is written, or would be. `value` is the colour as `#1e88e5`, or the name of a constant, and nothing when the app is to make it itself
 */
export const tint = (mod, { way, value }) => inSteps(mod, (s, now) => void new Brush(s, now).turn(way, value))

class Brush {
  constructor(s, mod) {
    Object.assign(this, { s, mod })
  }
  /** What a value has to know of its place. */
  at(node) {
    return { code: this.mod.code, scope: this.mod.unit, libraries: librariesNow().libraries, way: aroundOf(this.mod.ast, node).slice(0, -1) }
  }
  pen(node) {
    return new Pen(this.s, this.mod, [this.mod.ast], { needs: new Set(), at: this.at(node) })
  }
  slice({ start, end }) {
    return this.mod.code.slice(start, end)
  }

  turn(way, value) {
    const { ast } = this.mod
    // The first colour of a theme stands in the theme itself or in its scheme, and an edit may have brought it from one to the other.
    const other = way.at(-1) !== 'seed' ? way : way.at(-2) === 'colorScheme' ? [...way.slice(0, -2), 'seed'] : [...way.slice(0, -1), 'colorScheme', 'seed']
    const found = [way, other].find((one) => nodeAt(ast, one))
    if (!value) return this.drop(found)
    const node = found && nodeAt(ast, found)
    // What has shades takes no other colour in their place.
    const shaded = node && found.at(-1) === 'seed' ? this.shadedAt(node) : null
    if (shaded) return this.seed(shaded, value)
    if (node) return this.pen(node).swap(node, this.said(value, node))
    let size = way.length - 1
    while (size && !nodeAt(ast, way.slice(0, size))) size--
    const call = size && bare(nodeAt(ast, way.slice(0, size)))
    if (!madeIn(call) && call?.callee?.name !== 'copyWith') throw gone()
    this.add(call, way.slice(size), value)
  }
  /** The call that is told `primarySwatch`, when that is what a node is. */
  shadedAt(node) {
    const arg = aroundOf(this.mod.ast, node).findLast(({ type }) => type === 'Arg')
    return arg?.name === 'primarySwatch' ? aroundOf(this.mod.ast, arg).findLast(({ type }) => type === 'Call') : null
  }

  /** A colour in the words of the one before: `0xff1565c0` in small letters, or `Color.fromRGBO(21, 101, 192, 1)`. */
  said(value, node = null) {
    const code = value.startsWith('#') ? value.slice(1) : null
    const written = colorIn(code ? `[${value}]` : value, this.at(node ?? this.mod.ast))
    const made = code && node ? madeIn(node) : null
    if (made?.name !== 'Color' && !(made && made.name === null)) return written
    const [r, g, b, a = 255] = code.match(/../g).map((two) => parseInt(two, 16))
    const own = made.call.args.list.map((arg) => arg.value)
    const home = made.name ? this.slice({ start: node.start, end: made.call.callee.value?.end ?? 0 }) : ''
    if (made.way === 'fromARGB') return { ...written, text: `${home}.fromARGB(${a}, ${r}, ${g}, ${b})` }
    if (made.way === 'fromRGBO') {
      const share = Math.round((a / 255) * 100) / 100
      return { ...written, text: `${home}.fromRGBO(${r}, ${g}, ${b}, ${numberOf(own[3], this.at(node)) === share ? this.slice(own[3]) : share})` }
    }
    const isSmall = made.way === '' && /^0x[\da-f]*[a-f][\da-f]*$/.test(own.length === 1 ? this.slice(own[0]) : '')
    return isSmall ? { ...written, text: written.text.replace(/0x\w+/, (n) => n.toLowerCase()) } : written
  }
  /** One that is written where nothing around says that all is made once. */
  loose(value) {
    const { text, isConst } = this.said(value)
    return isConst && text.endsWith(')') ? `const ${text}` : text
  }

  /** Tells the call that makes the app, its theme or its scheme of a colour that nothing is said of yet. */
  add(call, [name, ...rest], value) {
    if (name === 'theme' && rest.length === 1) return this.pen(call).add(call, 'theme', this.themeOf(call, rest[0], value))
    if (name === 'seed' && !rest.length) return this.seed(call, value)
    if (name === 'colorScheme' && rest.length) return this.scheme(call, rest, value)
    if (rest.length > 1) throw gone()
    this.role(call, name, rest[0], value)
  }
  themeOf(call, name, value) {
    const made = madeIn(call)
    const prefix = made.prefix ? `${made.prefix}.` : ''
    if (/^Cupertino/.test(made.name)) return { text: `${prefix}CupertinoThemeData(${name}: ${this.said(value).text})`, isConst: this.said(value).isConst }
    return { text: `${prefix}ThemeData(${name === 'seed' ? 'colorSchemeSeed' : name}: ${this.loose(value)})`, isConst: false }
  }
  /** What is written of a colour that only one of the themes has, where both are made in one place. */
  sided(call, side, value) {
    return side ? { text: `${this.isDark(call)} ? ${side === 'yes' ? `${this.loose(value)} : null` : `null : ${this.loose(value)}`}`, isConst: false } : this.said(value)
  }
  /** What is so when the theme that a call makes is the dark one. */
  isDark(call) {
    const told = bare(argOf(call, 'brightness')?.value)
    if (!told) throw gone()
    const [yes, no] = told.type === 'Choice' ? [told.yes, told.no].map(chosenIn) : []
    if (yes === 'dark' && no === 'light') return this.slice(told.test)
    if (yes === 'light' && no === 'dark') return /^\w+$/.test(this.slice(told.test)) ? `!${this.slice(told.test)}` : `!(${this.slice(told.test)})`
    return `${this.slice(told)} == ${madeIn(call).prefix ? `${madeIn(call).prefix}.` : ''}Brightness.dark`
  }

  /** A colour of a scheme that Flutter has made of the first one until now. */
  role(call, name, side, value) {
    const written = this.sided(call, side, value)
    if (this.takes(call, name)) return this.pen(call).add(call, name, written)
    unfix(this.s, this.mod, [...aroundOf(this.mod.ast, call), { type: 'New' }])
    this.s.appendLeft(call.end, `.copyWith(${name}: ${side ? written.text : this.loose(value)})`)
  }
  /** Whether a call can be told something, and that is so when nobody knows. */
  takes(call, name) {
    const made = madeIn(call)
    const { libraries } = librariesNow()
    const thing = made?.name ? libraries?.find(this.mod.unit, made.name, made.prefix) : null
    return !thing?.ways?.has(made.way) || libraries.toldBy(thing, made.way).some((one) => one.name === name)
  }

  /** Flutter makes all the colours of a theme, or of a scheme, out of this one from now on. */
  seed(call, value) {
    const { s, mod } = this
    const made = madeIn(call)
    const color = this.loose(value)
    if (made.way === 'fromSwatch') return this.over(call, this.fromSeed(call, { seedColor: color, ...this.asRoles(call) }, indentAt(mod.code, call.start)))
    const swatch = argOf(call, 'primarySwatch')
    // The theme cannot be told both that and the first colour, only its scheme can.
    const isApart = Boolean(argOf(call, 'primaryColor'))
    const mode = /^(light|dark)$/.exec(made.way)?.[0] ?? (made.way && 'light')
    const known = argOf(call, 'brightness')
    const brightness = known ? this.slice(known.value) : mode ? `${made.prefix ? `${made.prefix}.` : ''}Brightness.${mode}` : null
    const row = rowOf(call.args)
    const text = isApart ? `colorScheme: ${this.fromSeed(call, { seedColor: color, ...(brightness && { brightness }) }, isTall(mod, row) ? indentAt(mod.code, row.items[0].start) : null, 'colorScheme: ')}` : `colorSchemeSeed: ${color}`
    if (mode) s.overwrite(call.callee.start, call.callee.end, made.name ? this.slice(call.callee.value) : 'ThemeData')
    const fresh = [...(mode ? [`brightness: ${brightness}`] : []), text]
    if (swatch) {
      s.overwrite(swatch.start, swatch.end, indented(text, indentAt(mod.code, swatch.start)))
      if (mode) insert(s, mod, row, 0, fresh[0])
    } else insert(s, mod, row, known ? row.items.indexOf(known) + 1 : 0, fresh.join(isTall(mod, row) ? ',\n' : ', '))
  }
  /** What the older way to a scheme was told, in the words of the newer. */
  asRoles(call) {
    return Object.fromEntries(call.args.list.flatMap((arg) => (Object.hasOwn(IN_SCHEME, arg.name ?? '') ? [[IN_SCHEME[arg.name], this.slice(arg.value)]] : [])))
  }
  /** A theme that is told only the first colour gets a scheme that is made of the same, where others can be told too. */
  scheme(call, [name, side], value) {
    const seed = argOf(call, 'colorSchemeSeed')
    if (!seed) throw gone()
    const brightness = argOf(call, 'brightness')
    const indent = lineStart(this.mod.code, seed.start) + indentAt(this.mod.code, seed.start).length === seed.start ? indentAt(this.mod.code, seed.start) : null
    const told = { seedColor: this.slice(seed.value), ...(brightness && { brightness: this.slice(brightness.value) }), [name]: side ? this.sided(call, side, value).text : this.loose(value) }
    this.over(seed, `colorScheme: ${this.fromSeed(call, told, indent, 'colorScheme: ')}`)
  }
  /** @param {string | null} indent of the line that it stands on alone, or null when it shares one with others */
  fromSeed(call, told, indent, before = '') {
    const name = `${madeIn(call)?.prefix ? `${madeIn(call).prefix}.` : ''}ColorScheme.fromSeed`
    const lines = Object.entries(told).map(([key, text]) => `${key}: ${text}`)
    const short = `${name}(${lines.join(', ')})`
    return indent === null || `${indent}${before}${short},`.length <= WIDE ? short : `${name}(\n${lines.map((line) => `${step(this.mod.code)}${line},\n`).join('')})`
  }
  over(node, text) {
    this.s.overwrite(node.start, node.end, indented(text, indentAt(this.mod.code, node.start)))
  }

  /** The app makes a colour itself again that the code has said. */
  drop(way) {
    const { ast } = this.mod
    const isSided = /^(yes|no)$/.test(way?.at(-1))
    const call = way && bare(nodeAt(ast, way.slice(0, isSided ? -2 : -1)))
    const arg = call?.type === 'Call' ? argOf(call, way.at(isSided ? -2 : -1)) : null
    if (!arg) throw gone()
    const choice = bare(arg.value)
    const other = isSided && choice[way.at(-1) === 'yes' ? 'no' : 'yes']
    if (isSided && bare(other).type !== 'Null') this.pen(call).swap(choice[way.at(-1)], { text: 'null', isConst: true })
    else this.pen(call).drop(call, arg)
  }
}
