// Another size, weight or height of lines for a style of text of the whole app, written where the code says it: at the name that the code has for the style, or in the theme, which is told of the style from then on.
import MagicString from 'magic-string'
import { EditError } from '../errors.js'
import { indentAt, step } from '../layout.js'
import { toldFor } from './letters.js'
import { lookOf, redress } from './look.js'
import { librariesNow, parseDart } from './module.js'
import { aroundOf, nodeAt } from './paths.js'
import { Pen } from './pen.js'
import { indented, insert, isTall, rowOf } from './rows.js'
import { asText, asTold, isShort } from './styles.js'
import { counted, countsIn, habitOf } from './units.js'
import { argOf, bare, fixedBy, madeIn, unfix } from './values.js'

export const gone = () => new EditError('Этого места в теме приложения больше нет.')
/** So many steps are enough for any style. */
const MOST = 40

/**
 * @param {object} mod
 * @param {{ way: string[], changes: Record<string, string | null>, font?: string }} edit `way` are the names that lead to where the style is written, or would be, and `font` is how a style begins there that has its letters from a library, where each weight of them is a file of its own
 * @param {Parameters<typeof counted>[2]} units what sizes are counted in there
 */
export function restyle(mod, { way, changes, font }, units) {
  let now = mod
  let left = null
  for (let n = 0; n < MOST; n++) {
    const s = new MagicString(now.code)
    const hand = new Hand(s, now)
    const node = nodeAt(now.ast, way)
    left ??= hand.counted(node, way, changes, units)
    left = node ? hand.change(node, left, font) : hand.begin(way, left, font)
    const code = s.toString()
    if (code !== now.code) now = parseDart(mod.file, code, true)
    if (!Object.keys(left).length) return now
  }
  throw new EditError('С этой правкой код уже не прочитать, поэтому она не сделана.')
}

/** Whether a change needs other letters, and not only the same ones in another size. */
const needsLetters = (changes) => ['/weight', '/italic'].some((key) => changes[key])
/** What is there already of a way: the last thing on it, and the names that lead on from that. @param {string[]} way */
export function reach({ ast }, way) {
  let size = way.length - 1
  while (size && !nodeAt(ast, way.slice(0, size))) size--
  return { home: size ? nodeAt(ast, way.slice(0, size)) : null, rest: way.slice(size) }
}
/**
 * Tells a theme something that it says nothing of. One that is only light or dark says so in words then: `ThemeData.dark()` takes nothing else.
 * @param {Pen} pen
 * @param {{ text: string, isConst: boolean }} written
 */
export function tell(pen, call, name, written) {
  const { s, mod, at: { libraries } } = pen
  const made = madeIn(call)
  const mode = { light: 'light', dark: 'dark', fallback: 'light' }[made?.way]
  const thing = made?.name ? libraries.find(mod.unit, made.name, made.prefix) : null
  if (argOf(call, name)) throw gone()
  if (!mode || libraries.toldBy(thing ?? {}, made.way).some((one) => one.name === name)) return pen.add(call, name, written)
  const row = rowOf(call.args)
  s.overwrite(call.callee.start, call.callee.end, made.name ? mod.code.slice(call.callee.value.start, call.callee.value.end) : 'ThemeData')
  const lines = [`brightness: ${made.prefix ? `${made.prefix}.` : ''}Brightness.${mode}`, `${name}: ${pen.worded(pen.settled(written), [])}`]
  insert(s, mod, row, 0, lines.join(isTall(mod, row) || !row.items.length ? ',\n' : ', '))
}
/** What cannot be otherwise: a constant that is there before the app begins. */
const isSettled = (way) => /^(Field|Making)$/.test(fixedBy(way)?.type)

/**
 * Asks the library of the letters for a style that only says how they look. Each weight of them is a file of its own, and only the library knows which one.
 * @param {string} font how a style begins with them, `GoogleFonts.inter(`
 * @returns {boolean} whether there could be such a one
 */
export function reletter(s, mod, node, around, font) {
  const made = madeIn(node)
  const from = !made && node.callee?.type === 'Member' && node.callee.name === 'copyWith' ? node.callee : null
  if (!(made?.name === 'TextStyle' && !made.way) && !from) return false
  if (isSettled(around)) return false
  const { libraries } = librariesNow()
  const [, prefix, name, way] = /^(?:(\w+)\.)?([A-Z]\w*)\.(\w+)\(/.exec(font)
  const told = new Set((libraries.styleBy(libraries.find(mod.unit, name, prefix ?? null) ?? homeOf(name), way) ?? []).map((one) => one.name))
  unfix(s, mod, [...around, { type: 'New' }])
  // What the library is not told may be said in a style all the same.
  if (node.args.list.some((arg) => !told.has(arg.name))) s.appendRight(node.start, `${font}textStyle: `).appendLeft(node.end, ')')
  else s.overwrite(node.start, node.args.start + 1, `${font}${from ? `textStyle: ${mod.code.slice(from.value.start, from.value.end)}${node.args.list.length ? ', ' : ''}` : ''}`)
  return true
}
/** A class that this file does not know yet. */
function homeOf(name) {
  const { libraries, homes } = librariesNow()
  const uri = homes?.(name)
  return uri ? libraries.named(libraries.host.resolve(uri), name) : null
}

class Hand {
  constructor(s, mod) {
    Object.assign(this, { s, mod, libraries: librariesNow().libraries })
  }
  at(way) {
    return { code: this.mod.code, scope: this.mod.unit, libraries: this.libraries, way }
  }
  slice({ start, end }) {
    return this.mod.code.slice(start, end)
  }
  /** What is made once for the whole app knows nothing of the screen, so its sizes do not grow with that. A new one in a theme is counted as the others there. */
  counted(node, way, changes, units) {
    const home = node ?? reach(this.mod, way).home ?? this.mod.ast
    const around = aroundOf(this.mod.ast, home)
    const classesOf = (one, up) => lookOf(asText(one, this.at(up))).classes
    if (node) return counted(classesOf(node, around.slice(0, -1)), changes, fixedBy(around) ? null : units)
    const beside = countsIn(home.type === 'Call' ? home.args.list.map((arg) => classesOf(arg.value, [...around, arg])) : [])
    return counted('', changes, fixedBy(around) ? null : beside.text ? habitOf(beside) : units)
  }

  /** A style that the code says already. */
  change(node, changes, font) {
    const around = aroundOf(this.mod.ast, node)
    if (font && needsLetters(changes) && reletter(this.s, this.mod, node, around, font)) return changes
    const i = around.findLastIndex(({ type }) => type === 'Arg')
    const call = around.slice(0, Math.max(i, 0)).findLast(({ type }) => type === 'Call')
    // A theme that is told nothing of a style has the one of Flutter.
    if (call && bare(around[i].value) === node && (madeIn(call)?.name === 'TextTheme' || call.callee.name === 'copyWith')) return redress(this.s, this.mod, asTold(call, around[i].name, this.at(around)), around.slice(0, around.indexOf(call) + 1), changes)
    const nth = around.findIndex((one) => bare(one) === node)
    const way = around.slice(0, nth)
    return redress(this.s, this.mod, asText(around[nth], this.at(way)), way, changes)
  }
  /** A style of the theme that nobody has said anything of. The rest of it stays as Flutter has it, or what the theme is made of. */
  begin(way, changes, font) {
    const { s, mod } = this
    const { home, rest } = reach(mod, way)
    const name = rest.at(-1)
    const around = home && aroundOf(mod.ast, home)
    const d = { at: this.at(around ?? []) }
    const said = Object.entries(changes).flatMap(([key, util]) => (util ? [toldFor(key.slice(1), util, d)] : []))
    if (!said.length) return {}
    if (!home) throw gone()
    const words = said.map((one) => `${one.name}: ${one.text}`).join(', ')
    const isLettered = Boolean(font) && needsLetters(changes) && !isSettled(around)
    /** @param {string} [from] the style that it is made of */
    const style = (from) => {
      if (isLettered) return { text: `${font}${from ? `textStyle: ${from}, ` : ''}${words})`, isConst: false }
      return from ? { text: `${from}?.copyWith(${words})`, isConst: false } : { text: `TextStyle(${words})`, isConst: said.every((one) => one.isConst) }
    }
    const pen = new Pen(s, mod, [mod.ast], { needs: new Set(), at: d.at })
    const isCopy = home.type === 'Call' && home.callee.name === 'copyWith' && home.callee.type === 'Member'
    const from = isCopy && isShort(home.callee.value) ? `${this.slice(home.callee.value)}${home.callee.sign}` : ''
    const inTheme = (one) => ({ text: `TextTheme(\n${step(mod.code)}${name}: ${one.text},\n)`, isConst: one.isConst })
    const merged = () => `.merge(${pen.worded(pen.settled(inTheme(style())), [])})`
    const goes = rest.slice(0, -1).join(' ')
    if (!goes && isCopy) pen.add(home, name, style(from && `${from}${name}`))
    else if (!goes && madeIn(home)?.name === 'TextTheme') pen.add(home, name, style())
    else if (goes === 'merge') {
      unfix(s, mod, [...around, { type: 'New' }])
      s.appendLeft(home.end, indented(merged(), indentAt(mod.code, home.start)))
    } else if (goes === 'textTheme merge' && from) pen.add(home, 'textTheme', { text: `${from}textTheme${merged()}`, isConst: false })
    else if (goes === 'textTheme' && madeIn(home)) tell(pen, home, 'textTheme', inTheme(style()))
    else if (goes === 'theme textTheme' && madeIn(home)) {
      const { prefix } = madeIn(home)
      const text = `${prefix ? `${prefix}.` : ''}ThemeData(\n${step(mod.code)}textTheme: ${indented(pen.worded(pen.settled(inTheme(style())), []), step(mod.code))},\n)`
      pen.add(home, 'theme', { text, isConst: false })
    } else throw gone()
    return {}
  }
}
