// What the values of Dart code say of a look: sizes, colours, names out of a list. And the same the other way round.
import { isOwn, isShare } from '../classes.js'
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { isCounting } from './asserts.js'
import { comesTo, freeNames, homeOf, knowsItself, madeBy } from './names.js'
import { read } from './syntax.js'

/**
 * @typedef {{ code: string, scope: object, libraries: import('./libraries.js').Libraries, way: object[], abroad?: (name: string) => import('./libraries.js').Thing | null, ofContext?: boolean }} Place the code, and all that stands around a piece of it.
 *   `abroad` finds what the file does not know yet, and code `ofContext` is that of an extension on it
 */

/** What stands behind brackets, `const` and signs that there is a value. */
export const bare = (node) => (['Brackets', 'Sure', 'Const'].includes(node?.type) ? bare(node.value) : node)
export const textOf = ({ code }, { start, end }) => code.slice(start, end)
/** Tells the line and the column of a place in the code, both from one. */
export function linesOf(code) {
  const starts = [0]
  for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1)) starts.push(at + 1)
  return (at) => {
    let [a, b] = [0, starts.length - 1]
    while (a < b) {
      const mid = (a + b + 1) >> 1
      if (starts[mid] <= at) a = mid
      else b = mid - 1
    }
    return { line: a + 1, column: at - starts[a] + 1 }
  }
}

/** A value of another file, read on its own. */
export function readValue(text) {
  const code = `final x = ${text};`
  return { code, node: read(code).file.list[0]?.list?.[0]?.value ?? null }
}
const expressions = new Map()
/** The same for one that is asked for again and again. */
export function valueOf(text) {
  if (!expressions.has(text)) {
    if (expressions.size > 2000) expressions.clear()
    expressions.set(text, readValue(text))
  }
  return expressions.get(text)
}

/** So many names may lead from one to another. More of them is one that leads to itself. */
const DEEP = 12

const turned = new WeakMap()
/** Names that get another value somewhere in a piece of code: `_open = !_open`, `count++`. */
function turnedIn(home) {
  if (turned.has(home)) return turned.get(home)
  const names = new Set()
  const add = (goal) => {
    if (goal?.type === 'Name') names.add(goal.name)
    else if (goal?.type === 'Member' && goal.value.type === 'This') names.add(goal.name)
    else if (goal?.type === 'Pattern') goal.parts.forEach(add)
  }
  const visit = (node) => {
    if (node.type === 'Assign') add(node.left)
    else if (/^(Unary|Postfix)$/.test(node.type) && /^(\+\+|--)$/.test(node.sign)) add(bare(node.value))
    for (const child of children(node)) visit(child)
  }
  visit(home)
  turned.set(home, names)
  return names
}
/** Whether a name that a line of a block or of a class makes goes on standing for what it is made as: many write `var theme = Theme.of(context)` and never touch it again. */
export const isSettledBy = ({ words }, name, home) => /final|const/.test([...words]) || !turnedIn(home).has(name)
/** What a name in this code stands for: a value that the code around has made once, or null. */
export function madeOnce(name, at) {
  for (let i = at.way.length - 1; i >= 0; i--) {
    const home = at.way[i]
    if (home.type === 'File' || !madeBy(home).has(name)) continue
    if (home.type === 'Class') {
      const isAsked = [home, ...home.list].some(({ params }) => params?.list.some((p) => p.name === name && (p.from === 'this' || p.field)))
      const member = home.list.find((m) => (m.type === 'Getter' && m.name === name && comesTo(m.body)) || (m.type === 'Field' && !isAsked && isSettledBy(m, name, home) && m.list.some((f) => f.name === name && f.value)))
      return member ? { node: member.type === 'Getter' ? comesTo(member.body) : member.list.find((f) => f.name === name).value, way: at.way.slice(0, i + 1) } : null
    }
    if (home.type !== 'Block') return null
    for (const line of home.list) {
      const made = line.type === 'Making' && line.list.find((m) => m.name === name)
      if (made) return made.value && isSettledBy(line, name, home) ? { node: made.value, way: at.way.slice(0, i + 1) } : null
    }
    return null
  }
  return null
}

/** Whether a value is one that the app comes up with while it runs: what a function is told, a name that gets another value later, or the `value` of an animation. */
export function isLiving(node, at) {
  const e = bare(node)
  const root = (one) => (one?.type === 'Member' ? root(bare(one.value)) : one?.type === 'Name' ? one.name : null)
  const name = root(e)
  const home = name && at.way.findLast((one) => one.type !== 'File' && madeBy(one).has(name))
  if (!home) return false
  const param = home.params?.list.find((p) => p.name === name)
  if (param) return param.of?.name !== 'BuildContext' && name !== contextAt(at.way, false)
  return !/^(Class|Block|CaseLines)$/.test(home.type) || (e.type === 'Member' && e.name === 'value') || turnedIn(home).has(name)
}

/** The type that the code around gives to a name: a field, or what a function is told. Null where it does not say. */
export function typeAround(name, at) {
  const home = at.way.findLast((node) => node.type !== 'File' && madeBy(node).has(name))
  const param = home?.params?.list.find((p) => p.name === name)
  if (param) return param.of ?? null
  const line = home?.type === 'Class' ? home.list.find((m) => (m.type === 'Getter' && m.name === name) || (m.type === 'Field' && m.list.some((f) => f.name === name))) : home?.type === 'Block' ? home.list.find((l) => l.type === 'Making' && l.list.some((one) => one.name === name)) : null
  return line?.returns ?? line?.of ?? null
}

/**
 * What an extension says of the context, `context.colors`. In its own code that is `this.colors`, or `colors` alone.
 * @returns {{ node: object, at: Place, kind: import('./libraries.js').Kind | null } | null} the value that stands for it, and where that is
 */
function behindContext(node, at) {
  const e = bare(node)
  const of = e?.type === 'Member' ? bare(e.value) : null
  const isAsked = at.ofContext ? e?.type === 'Name' || of?.type === 'This' : of?.type === 'Name' && of.name === contextAt(at.way, false)
  const said = isAsked ? at.libraries?.ofContext(at.scope).get(e.name) : null
  if (!said) return null
  const { code, node: value } = valueOf(said.value)
  return value && { node: value, kind: said.kind, at: { code, libraries: at.libraries, scope: said.thing.unit, way: [], ofContext: true } }
}

/** Colours that a theme had before it got a scheme of them, `Theme.of(context).cardColor`. */
export const BESIDE_SCHEME = new Set([
  'primaryColor', 'primaryColorLight', 'primaryColorDark', 'scaffoldBackgroundColor', 'cardColor', 'canvasColor', 'dividerColor', 'hintColor', 'disabledColor', 'unselectedWidgetColor', 'secondaryHeaderColor', 'shadowColor',
  'focusColor', 'hoverColor', 'highlightColor', 'splashColor',
])
/** GetX has the theme at hand anywhere, `Get.theme.cardColor`, and the screen too: `Get.width`. */
const AT_HAND = { theme: ['Theme'], textTheme: ['Theme', 'textTheme'], mediaQuery: ['MediaQuery'], size: ['MediaQuery', 'size'], width: ['MediaQuery', 'size', 'width'], height: ['MediaQuery', 'size', 'height'] }
/** What the code may ask the screen, and what of it that is: `MediaQuery.sizeOf(context)` is the same as `MediaQuery.of(context).size`. */
const OF_SCREEN = { of: [], sizeOf: ['size'], widthOf: ['size', 'width'], heightOf: ['size', 'height'] }

/**
 * The names that lead to a value: `Theme.of(context).colorScheme.primary` is Theme, colorScheme, primary, whatever the code has called them on the way.
 * @returns {string[] | null}
 */
export function pathOf(node, at, deep = 0) {
  const e = bare(node)
  if (deep > DEEP) return null
  const said = behindContext(e, at)
  if (said) return pathOf(said.node, said.at, deep + 1)
  if (e?.type === 'Name') {
    const made = madeOnce(e.name, at)
    if (made) return pathOf(made.node, { ...at, way: made.way }, deep + 1) ?? [e.name]
    return [e.name]
  }
  if (e?.type === 'Member') {
    const path = pathOf(e.value, at, deep)
    if (path?.length === 1 && path[0] === 'Get' && Object.hasOwn(AT_HAND, e.name)) return AT_HAND[e.name]
    return path && [...path, e.name]
  }
  if (e?.type !== 'Call' || e.callee.type !== 'Member') return null
  // What an app has added to its theme goes by the name of the class: `Theme.of(context).extension<Palette>()!`.
  if (e.callee.name === 'extension') {
    const [added, ...more] = e.types?.list ?? []
    return added && !more.length && pathOf(e.callee.value, at, deep)?.join('.') === 'Theme' ? ['Theme', added.name] : null
  }
  if (e.callee.value.type !== 'Name') return null
  if (e.callee.value.name === 'MediaQuery') return Object.hasOwn(OF_SCREEN, e.callee.name) ? ['MediaQuery', ...OF_SCREEN[e.callee.name]] : null
  if (e.callee.name !== 'of' || placesOf(e).length !== 1) return null
  const { name } = e.callee.value
  return { Theme: ['Theme'], ColorScheme: ['Theme', 'colorScheme'], TextTheme: ['Theme', 'textTheme'], CupertinoTheme: ['CupertinoTheme'] }[name] ?? (at.libraries?.heldBy(at.libraries.find(at.scope, name)) ? ['Theme', name] : null)
}

/** A part of the theme that the app has added itself goes by the name of its class. */
const isAdded = (part) => /^[A-Z]/.test(part)
/** Whether a name is that of something which an app has added to its theme, `Palette.success`, and what kind of thing it is. */
export function addedAs(name, { libraries, scope, abroad }) {
  const [home, ...way] = name.split('.')
  const held = way.length ? libraries?.heldBy(libraries.find(scope, home) ?? abroad?.(home)) : null
  return (held && libraries.paletteOf(held).get(way.join('.'))) ?? null
}

/** Whether the code has said of a value that it is there, `titleLarge!`, maybe where it made a name for it. */
export function isSure(node, at, deep = 0) {
  if (node.type === 'Sure') return true
  if (node.type === 'Brackets') return isSure(node.value, at, deep)
  if (deep > DEEP) return false
  const given = node.type === 'Call' && node.callee.name === 'of' && node.callee.value?.type === 'Name' ? at.libraries?.find(at.scope, node.callee.value.name)?.of : null
  if (given) return !given.maybe
  const said = behindContext(node, at)
  if (said) return said.kind ? !said.kind.maybe : isSure(said.node, said.at, deep + 1)
  const made = node.type === 'Name' ? madeOnce(node.name, at) : null
  return Boolean(made) && isSure(made.node, { ...at, way: made.way }, deep + 1)
}

/** A constant by its name, `AppSpacing.md` or `kGap`: where it is written, and what stands there. */
function constantOf(path, at) {
  const { libraries, scope } = at
  const [first, second] = path
  if (!libraries || path.length > 2) return null
  const thing = libraries.find(scope, first)
  if (path.length === 1) return thing?.sort === 'value' && thing.value ? { value: thing.value, unit: thing.unit, home: null } : null
  const value = thing?.fixed?.get(second)?.value
  return value ? { value, unit: thing.unit, home: thing } : null
}
/** Whether something around a place has taken a name for itself, so that it is not that of the file there. */
export const isTaken = (name, way) => way.some((home) => home.type !== 'File' && madeBy(home).has(name))
/**
 * What a look calls that which the code there calls `path`: `AppColors.brand`, and `lib_ui_colors.kBrand` for a constant that is in no class. Both may stand behind the name that the file has given to a library.
 * @param {string[]} path
 */
export function calledIn(path, at) {
  const { libraries, scope, way, home } = at
  if (!libraries || isTaken(path[0], way)) return path
  if (home?.fixed.has(path[0])) return [home.name, ...path]
  const prefix = scope.imports?.some(({ as }) => as === path[0]) ? path[0] : null
  const names = prefix ? path.slice(1) : path
  const thing = names.length ? libraries.find(scope, names[0], prefix) : null
  if (thing?.sort !== 'value') return thing ? names : path
  const head = libraries.host.headOf(thing.unit.path)
  return head ? [head, ...names] : path
}
/** The type that the code tells of a thing which all of the app shares, `static TextStyle? title;`. */
export function sharedAs(path, at) {
  const [home, name, ...more] = isTaken(path[0], at.way) ? [] : calledIn(path, at)
  return (name && !more.length && at.libraries?.find(at.scope, home)?.fixed?.get(name)?.kind) || null
}
/** The same place for the value that a constant has. */
const inside = ({ libraries }, { unit, home, code }) => ({ code, libraries, scope: unit, way: [], home })

/** What a constant says, whatever constants it is made of. `say` reads the value. */
function behind(path, at, say, deep) {
  const found = constantOf(calledIn(path, at), at)
  if (!found || deep > DEEP) return null
  const { code, node } = valueOf(found.value)
  return node && say(node, inside(at, { ...found, code }), deep + 1)
}

/** What the package flutter_screenutil adds to numbers: `16.w` is as much of the screen as 16 pixels were of the one that the app was drawn for. */
export const UNITS = new Set(['w', 'h', 'r', 'sp', 'spMin', 'spMax', 'sm', 'dm', 'dg'])
/** What it makes of a number for a row, and what that is counted in there: `16.verticalSpace` is as high as `16.h`. */
export const ROOMS = {
  verticalSpace: 'h', verticalSpaceFromWidth: 'w', horizontalSpace: 'w', horizontalSpaceRadius: 'r', verticalSpacingRadius: 'r',
  horizontalSpaceDiameter: 'dm', verticalSpacingDiameter: 'dm', horizontalSpaceDiagonal: 'dg', verticalSpacingDiagonal: 'dg',
}
/** Whether a file has them. */
export const countsInUnits = ({ libraries, scope }) => /\bflutter_screenutil\b/.test(libraries?.find(scope, 'ScreenUtil')?.unit.path ?? '')
/** Whether some code asks for them, whether it has them or not. */
export const isCounted = (text) => [...text.matchAll(/(?<![\w$.])\d[\d.]*\.([a-z]\w*)/g)].some(([, unit]) => UNITS.has(unit))
/** @returns {{ n: number, unit: string } | null} a size that grows with the screen */
function countedIn(node, at) {
  const e = bare(node)
  if (e?.type === 'Unary' && e.sign === '-') {
    const found = countedIn(e.value, at)
    return found && { ...found, n: -found.n }
  }
  if (e?.type !== 'Member' || !UNITS.has(e.name)) return null
  const n = ['Number', 'Unary'].includes(bare(e.value).type) ? numberOf(e.value, at) : null
  return n !== null && countsInUnits(at) ? { n, unit: e.name } : null
}

/**
 * Several sizes may be counted in something as one, `EdgeInsets.all(16).w`.
 * @returns {{ made: object, sized: (said: string | null) => string | null }} what is made there, and what its sizes are then
 */
export function sizedAs(node, at) {
  const e = bare(node)
  if (e?.type !== 'Member' || !UNITS.has(e.name) || !madeIn(e.value) || !countsInUnits(at)) return { made: node, sized: (said) => said }
  return { made: e.value, sized: (said) => (Number(said) ? `${said}.${e.name}` : said === '0' ? said : null) }
}

/** @returns {number | null} what a number of the code comes to */
export function numberOf(node, at, deep = 0) {
  const e = bare(node)
  if (e?.type === 'Number') return Number(e.value.replace(/_/g, ''))
  if (e?.type === 'Unary' && e.sign === '-') {
    const n = numberOf(e.value, at, deep)
    return n === null ? null : -n
  }
  if (e?.type === 'Binary') {
    const [a, b] = [e.left, e.right].map((one) => numberOf(one, at, deep))
    if (a === null || b === null) return null
    return { '+': a + b, '-': a - b, '*': a * b, '/': a / b }[e.sign] ?? null
  }
  if (e?.type !== 'Name' && e?.type !== 'Member') return null
  // Behind a name it is only told how large it is.
  if (deep && e.type === 'Member' && UNITS.has(e.name)) return countedIn(e, at)?.n ?? null
  const path = pathOf(e, at)
  if (!path) return null
  if (path.join('.') === 'double.infinity') return Infinity
  const made = e.type === 'Name' ? madeOnce(e.name, at) : null
  if (made) return deep > DEEP ? null : numberOf(made.node, { ...at, way: made.way }, deep + 1)
  // What a widget is told may go by the name of a constant too.
  return e.type === 'Name' && isTaken(e.name, at.way) ? null : behind(path, at, numberOf, deep)
}

const round = (n) => String(Math.round(n * 1000) / 1000)

/** The two sides of the screen, and what a look counts a share of each in. */
const SIDES = { width: 'vw', height: 'vh' }
/** The side of the screen that a value is, whatever names lead to it. @returns {'vw' | 'vh' | null} */
function sideOf(node, at, deep = 0) {
  const e = bare(node)
  const path = pathOf(e, at)
  if (path?.[0] === 'MediaQuery') return path.length === 3 && path[1] === 'size' ? (SIDES[path[2]] ?? null) : null
  return path && !(e.type === 'Name' && isTaken(e.name, at.way)) ? behind(path, at, sideOf, deep) : null
}
/**
 * A share of a side in code.
 * @param {string} side
 * @param {number} n
 * @param {{ isFirst?: boolean, isPart?: boolean, isBare?: boolean }} [how] whether the number stands first, `0.5 * width`, whether the code takes a part, `width / 3`, and whether it writes `.5`
 */
function shareAs(side, n, { isFirst = false, isPart = false, isBare = false } = {}) {
  const [sign, size] = [n < 0 ? '-' : '', Math.abs(n)]
  if (size === 100) return sign + side
  const parts = Math.round(100 / size)
  // Of `width / 3` a look has 33.3 per cent.
  if (isPart && parts > 1 && Math.abs(size - 100 / parts) < 0.06) return `${sign}${side} / ${parts}`
  const times = isBare ? round(size / 100).replace(/^0\./, '.') : round(size / 100)
  return isFirst ? `${sign}${times} * ${side}` : `${sign}${side} * ${times}`
}
/** The package flutter_screenutil has a word of its own for it: `0.5.sw`. */
const OF_SIDE = { vw: 'sw', vh: 'sh' }
const ofSide = (unit) => (n) => `${round(n / 100)}.${OF_SIDE[unit]}`
/**
 * A share of the screen, `size.width * 0.5`.
 * @typedef {{ n: number, unit: 'vw' | 'vh', side: string, as: ((n: number) => string) | null }} Share how many per cent it is, what the code there says for the whole side, and how it says another number of them. Null where it cannot say that
 * @returns {Share | null}
 */
export function shareIn(node, at, deep = 0) {
  const e = bare(node)
  if (!e || deep > DEEP) return null
  /** The whole side, or as much below nothing: `-size.width`. */
  const sideIn = (one) => {
    const inner = bare(one)
    const isMinus = inner.type === 'Unary' && inner.sign === '-'
    const side = isMinus ? inner.value : inner
    const unit = /^(Name|Member|Call)$/.test(bare(side).type) ? sideOf(side, at) : null
    return unit && { unit, by: isMinus ? -1 : 1, side: textOf(at, side) }
  }
  const told = ({ unit, by, side }, times, how) => ({ n: Math.round(by * times * 1000) / 10, unit, side, as: (n) => shareAs(side, n, how) })
  const whole = sideIn(e)
  if (whole) return told(whole, 1)
  if (e.type === 'Binary' && (e.sign === '*' || e.sign === '/')) {
    const isFirst = e.sign === '*' && !sideIn(e.left)
    const [found, times] = isFirst ? [sideIn(e.right), bare(e.left)] : [sideIn(e.left), bare(e.right)]
    const n = found && times.type === 'Number' ? numberOf(times, at) : null
    return n ? told(found, e.sign === '/' ? 1 / n : n, { isFirst, isPart: e.sign === '/', isBare: textOf(at, times).startsWith('.') }) : null
  }
  const unit = e.type === 'Member' ? Object.keys(OF_SIDE).find((one) => OF_SIDE[one] === e.name) : null
  if (unit) {
    const n = /^(Number|Unary)$/.test(bare(e.value).type) && countsInUnits(at) ? numberOf(e.value, at) : null
    return n === null ? null : { n: Math.round(n * 1000) / 10, unit, side: `1.${e.name}`, as: ofSide(unit) }
  }
  const said = behindContext(e, at)
  if (said) return withoutWords(shareIn(said.node, said.at, deep + 1))
  // What has a name is said anew in the place where that is used, as long as all that it is made of is known there.
  const made = e.type === 'Name' ? madeOnce(e.name, at) : null
  if (made) {
    const found = shareIn(made.node, { ...at, way: made.way }, deep + 1)
    const isKnown = found?.as && freeNames(valueOf(found.side).node).every((name) => homeOf(at.way, name) === homeOf(made.way, name))
    return isKnown ? found : withoutWords(found)
  }
  const path = /^(Name|Member)$/.test(e.type) && !(e.type === 'Name' && isTaken(e.name, at.way)) ? pathOf(e, at) : null
  return path && withoutWords(behind(path, at, shareIn, deep))
}
const withoutWords = (share) => share && { ...share, as: null }
/** All of them in a piece of code. @returns {Share[]} */
const sharesIn = (node, at) => {
  const own = shareIn(node, at)
  return own ? [own] : [...children(node)].flatMap((child) => sharesIn(child, at))
}
/** A share of the screen until it is known how the code says it, `50.$vw`. No code has such a word. */
const SHARED = /(-?)(\d[\d.]*)\.\$(v[wh])(?![\w$])/g
export const hasUnsaid = (code) => code.search(SHARED) >= 0
export const unseen = () => new EditError('Здесь код не знает размера экрана. Задайте размер в пикселях.')
/** The one that all of a text is. @returns {{ n: number, unit: string } | null} */
export function shareBy(text) {
  const [, amount, unit] = text.match(/^(-?\d[\d.]*)\.\$(v[wh])$/) ?? []
  return unit ? { n: Number(amount), unit } : null
}
/**
 * The shares of the screen in a piece of new code, in words that are known in that place: those that have stood there until now, or by a name that the code around has for the size of the screen.
 * @param {string} text
 * @param {Place} at
 * @param {object | null} [node] what the new code takes the place of
 * @returns {string | null} null where the code does not know the screen
 */
export function withShares(text, at, node = null) {
  if (!text.includes('.$v')) return text
  const before = node ? sharesIn(node, at).filter((one) => one.as) : []
  let isKnown = true
  const said = text.replace(SHARED, (_, minus, amount, unit) => {
    const as = before.find((one) => one.unit === unit)?.as ?? sharesBy(unit, at)
    isKnown &&= Boolean(as)
    return as?.(Number(minus + amount)) ?? ''
  })
  return isKnown ? said : null
}

/**
 * A size as the look has it: `16`, `16.w`, or the name of a constant. The numbers behind the names are kept in `sizes`.
 * @returns {string | null} null when only the page that runs knows it
 */
export function sizeOf(node, at, sizes) {
  const counted = countedIn(node, at)
  if (counted) return counted.n ? `${round(counted.n)}.${counted.unit}` : '0'
  const n = numberOf(node, at)
  if (n === null || Number.isNaN(n)) {
    const share = shareIn(node, at)
    return share && (share.n ? `${share.n}.${share.unit}` : '0')
  }
  if (n === Infinity) return 'full'
  const e = bare(node)
  const path = e.type === 'Member' ? pathOf(e, at) : e.type === 'Name' ? [e.name] : null
  const called = path && calledIn(path, at)
  if (called?.length === 2 && constantOf(called, at)) {
    sizes?.set(called.join('.'), n)
    return called.join('.')
  }
  return round(n)
}
/** A size of a look the way it is written in code. */
export function sizeIn(value) {
  if (value === 'full') return 'double.infinity'
  const [, exact] = value.match(/^\[(-?[\d.]+)(?:px)?\]$/) ?? []
  if (exact ?? /^-?[\d.]+$/.test(value)) return round(Number(exact ?? value))
  const [, amount, unit] = value.match(/^(-?\d[\d.]*?)\.([a-z]\w*)$/) ?? []
  if (UNITS.has(unit)) return `${round(Number(amount))}.${unit}`
  if (isShare(unit)) return `${round(Number(amount))}.$${unit}`
  if (/^([A-Z_]|lib_)\w*\.\w+$/.test(value)) return value
  throw new EditError('Такого размера во Flutter нет.')
}
/** Whether a piece of a look is known before the app runs. A size that grows with the screen is not, and what goes by a name may be made each time that it is asked for. */
export function isSettled(text, { libraries, scope, abroad }) {
  if (isCounted(text) || text.includes('.$v')) return false
  return [...text.matchAll(/(?<![\w$.])((?:[A-Z_]|lib_)\w*)\.(\w+)(?!\w*\()/g)].every(([, home, key]) => (libraries.find(scope, home) ?? abroad?.(home))?.fixed?.get(key)?.isConst ?? true)
}

/** The name that is chosen from a list: `TextAlign.center` or `.center`. */
export function chosenIn(node) {
  const e = bare(node)
  if (e?.type === 'Short') return e.name
  return e?.type === 'Member' && bare(e.value).type === 'Name' && /^[A-Z]/.test(bare(e.value).name) ? e.name : e?.type === 'Member' && e.value.type === 'Member' && /^[A-Z]/.test(e.value.name) ? e.name : null
}

/** What a call makes: the class, and the way it is made. A short one, `.all(16)`, does not name the class, and `prefix` is the name that the file has given to the library. */
export function madeIn(node) {
  const e = bare(node)
  if (e?.type !== 'Call') return null
  let at = e.callee
  if (at.type === 'Short') return { call: e, prefix: null, name: null, way: at.name === 'new' ? '' : at.name }
  const path = []
  for (; at.type === 'Member'; at = at.value) path.unshift(at.name)
  if (at.type === 'Typed') at = at.value
  if (at.type !== 'Name') return null
  path.unshift(at.name)
  const i = path.findIndex((name) => /^_?[A-Z]/.test(name))
  if (i < 0 || i > 1 || path.length > i + 2) return null
  return { call: e, prefix: i ? path[0] : null, name: path[i], way: path[i + 1] ?? '' }
}
export const argOf = (call, name) => call?.args.list.find((a) => a.name === name) ?? null
export const placesOf = (call) => call.args.list.filter((a) => !a.name)

const hex = (n, size = 2) => Math.round(n).toString(16).padStart(size, '0').toUpperCase()
const colorBy = (argb) => {
  const all = hex(argb >>> 0, 8)
  return `[#${all.slice(2)}${all.startsWith('FF') ? '' : all.slice(0, 2)}]`
}

/**
 * A colour that a project makes of a string, `HexColor('#FF7643')` or `'#FF7643'.toColor()`: Flutter itself has nothing for that, so many have written it, and a package has it too.
 * @returns {{ words: object, value: number } | null} the words in the string, and the number that Flutter would take
 */
function spelledIn(node, { code }) {
  const e = bare(node)
  if (e?.type !== 'Call' || e.args.list.length > 1) return null
  const of = e.callee.type === 'Member' ? bare(e.callee.value) : null
  const called = [of?.type === 'Name' ? of.name : '', e.callee.name].join('.')
  const strings = [of, bare(e.args.list[0]?.value)].filter((one) => one?.type === 'String')
  const words = strings.length === 1 && strings[0].pieces.length === 1 && strings[0].pieces[0].parts.length === 1 ? strings[0].pieces[0].parts[0] : null
  const [, sign, alpha, rest] = (words?.type === 'Text' && code.slice(words.start, words.end).match(/^(#|0x)?([\da-f]{2})?([\da-f]{6})$/i)) || []
  // Six letters may be anything where nothing says that a colour is meant.
  return rest && (/colou?r/i.test(called) || (sign === '#' && /hex/i.test(called))) ? { words, value: parseInt((alpha ?? 'FF') + rest, 16) } : null
}
/**
 * A colour that is written out, in the words of the one before it: `0xff1565c0` in small letters, `Color.fromRGBO(21, 101, 192, 1)` or `HexColor('#1565c0')`.
 * @param {object} node the one before
 * @param {{ text: string, isConst: boolean }} written
 */
export function inWordsOf(node, written, at) {
  const [, code] = written.text.match(/^Color\(0x([\dA-F]{8})\)$/) ?? []
  if (!code) return written
  const spelled = spelledIn(node, at)
  if (spelled) {
    const { start, end } = spelled.words
    const before = at.code.slice(start, end)
    const [, sign, alpha] = before.match(/^(#|0x|)([\da-f]{2}(?=[\da-f]{6}$))?/i)
    // One that takes six letters may know nothing of a colour that is seen through.
    if (!alpha && !code.startsWith('FF')) return written
    const next = sign + (alpha ? code : code.slice(2))
    return { text: at.code.slice(node.start, start) + (/[a-f]/.test(before.slice(sign.length)) ? next.toLowerCase() : next) + at.code.slice(end, node.end), isConst: false }
  }
  const made = madeIn(node)
  if (made?.name !== 'Color' && !(made && made.name === null)) return written
  const [a, r, g, b] = code.match(/../g).map((two) => parseInt(two, 16))
  const own = made.call.args.list.map((arg) => arg.value)
  const home = made.name ? at.code.slice(node.start, made.call.callee.value?.end ?? 0) : ''
  if (made.way === 'fromARGB') return { ...written, text: `${home}.fromARGB(${a}, ${r}, ${g}, ${b})` }
  if (made.way === 'fromRGBO') {
    const share = Math.round((a / 255) * 100) / 100
    return { ...written, text: `${home}.fromRGBO(${r}, ${g}, ${b}, ${numberOf(own[3], at) === share ? textOf(at, own[3]) : share})` }
  }
  const isSmall = made.way === '' && /^0x[\da-f]*[a-f][\da-f]*$/.test(own.length === 1 ? textOf(at, own[0]) : '')
  return isSmall ? { ...written, text: written.text.replace(/0x\w+/, (n) => n.toLowerCase()) } : written
}

/** How much of a colour is seen, in per cent. */
function shareOf({ callee, args }, at) {
  const [first] = args.list
  const n = first && numberOf(first.value, at)
  if (n === null || n === undefined || args.list.length !== 1) return null
  if (callee.name === 'withOpacity' || (callee.name === 'withValues' && first.name === 'alpha')) return Math.round(n * 100)
  return callee.name === 'withAlpha' ? Math.round((n / 255) * 100) : null
}

/**
 * A colour as the look has it: `primary` for one of the scheme, `[#FF0000]` for one that is written out, or the name of a constant.
 * @returns {string | null}
 */
export function colorOf(node, at, colors, deep = 0) {
  const e = bare(node)
  const made = madeIn(e)
  if (made && (made.name === 'Color' || made.name === null)) {
    const told = placesOf(made.call).map((a) => numberOf(a.value, at))
    if (!told.length || told.some((n) => n === null)) return null
    if (made.way === '') return colorBy(told[0])
    if (made.way === 'fromARGB') return colorBy(((told[0] << 24) | (told[1] << 16) | (told[2] << 8) | told[3]) >>> 0)
    if (made.way === 'fromRGBO') return colorBy(((Math.round(told[3] * 255) << 24) | (told[0] << 16) | (told[1] << 8) | told[2]) >>> 0)
    return null
  }
  const spelled = spelledIn(e, at)
  if (spelled) return colorBy(spelled.value)
  if (e?.type === 'Call' && e.callee.type === 'Member') {
    const share = shareOf(e, at)
    const whole = share === null ? null : colorOf(e.callee.value, at, colors, deep)
    if (!whole || whole.includes('/')) return null
    return share === 100 ? whole : whole.startsWith('[') ? `[${whole.slice(1, 8)}${hex((share / 100) * 255)}]` : `${whole}/${share}`
  }
  if (e?.type === 'Index') {
    const shade = numberOf(e.at, at)
    const whole = colorOf(e.value, at, colors, deep)
    return whole && shade !== null ? `${whole}.shade${shade}` : null
  }
  const said = behindContext(e, at)
  if (said) return deep > DEEP ? null : colorOf(said.node, said.at, colors, deep + 1)
  const path = e?.type === 'Name' || e?.type === 'Member' ? pathOf(e, at) : null
  if (!path) return null
  if (path[0] === 'Theme') {
    if (path[1] === 'colorScheme') return path.length === 3 ? path[2] : null
    if (path.length === 2 && BESIDE_SCHEME.has(path[1])) return path[1]
    const name = path.slice(1).join('.')
    return path.length > 2 && isAdded(path[1]) && addedAs(name, at)?.name === 'Color' ? name : null
  }
  if (path.join('.') === 'Colors.transparent') return 'transparent'
  if (path.length === 1) {
    const own = madeOnce(path[0], at)
    if (own && deep < DEEP) return colorOf(own.node, { ...at, way: own.way }, colors, deep + 1)
  }
  const called = calledIn(path, at)
  const name = called.join('.')
  const isKnown = isOwn(name) && (called.length === 2 || (called.length === 3 && /^shade\d+$/.test(called[2]))) && constantOf(called.slice(0, 2), at)
  if (!isKnown) return null
  if (colors && !colors.has(name)) colors.set(name, solid(name, at))
  return name
}

/** A colour of a constant in CSS, or null when only the app knows it. */
export function solid(name, at, deep = 0) {
  const [home, key, shade] = name.split('.')
  const say = (node, inner, n) => {
    const made = madeIn(node)
    if (made && /^Material(Accent)?Color$/.test(made.name)) {
      // A colour with shades: the first number is the colour itself, and a table has the others.
      const [main, table] = placesOf(made.call).map((a) => a.value)
      const wanted = shade && Number(shade.slice(5))
      const line = shade && table?.type === 'Table' && table.list.find((entry) => numberOf(entry.key, inner) === wanted)
      if (shade) return line ? solidOf(colorOf(line.value, inner, null, n)) : null
      const value = numberOf(main, inner)
      return value === null ? null : solidOf(colorBy(value))
    }
    if (shade) return null
    // One of an iPhone is another colour in the dark, and says the one for the light first.
    const usual = made?.name === 'CupertinoDynamicColor' ? argOf(made.call, 'color')?.value : null
    const value = colorOf(usual ?? node, inner, null, n)
    if (!value) return null
    if (value.startsWith('[')) return solidOf(value)
    // Another constant, or so much of it: `Colors.black.withValues(alpha: 0.1)`.
    const [other, share] = value.split('/')
    const whole = other.includes('.') && n < DEEP ? solid(other, inner, n + 1) : null
    return whole && share ? whole.slice(0, 7) + hex((Number(share) / 100) * (parseInt(whole.slice(7) || 'FF', 16))) : whole
  }
  return behind([home, key], at, say, deep)
}
const solidOf = (value) => (value?.startsWith('[#') ? value.slice(1, -1) : null)

/** Colours of the theme of the app, which a constant cannot hold. */
export const isRole = (value) => /^[a-z]\w*$/.test(value.replace(/\/.*$/, '')) && value !== 'transparent'

/**
 * What the code there calls the thing that tells a widget where it stands, or null where there is none.
 * @param {object[]} way
 * @param {boolean} [isSure] false to name also one that may be missing, `BuildContext? context`: nothing new can count on that
 */
export function contextAt(way, isSure = true) {
  for (const [i, node] of [...way.entries()].reverse()) {
    const params = node.params?.list ?? []
    const own = params.find((p) => p.of?.name === 'BuildContext') ?? params.find((p) => p.name === 'context')
    if (own && own.name !== '_') return isSure && own.of?.maybe ? null : own.name
    // A state that is only being made has a context, but may ask nothing of it yet.
    if (node.type === 'Class') return madeBy(node).has('context') && !(isSure && typeAround('context', { way: way.slice(0, i + 1) })?.maybe) && knowsItself(way) && (way[i + 1]?.name !== 'initState' || way.slice(i + 2).some((one) => one.type === 'Function')) ? 'context' : null
  }
  return null
}

/**
 * The names that the code around a place has for the beginning of a way: `colors` for that of Theme, colorScheme, primary. Those that stand for the most of it come first.
 * @param {string[]} wanted
 * @param {Place} at
 * @param {number} most so many steps of the way one may stand for
 * @returns {{ name: string, size: number, isSure: () => boolean }[]}
 */
function namesFor(wanted, at, most) {
  const found = []
  const offer = (name, node, place = at) => {
    const path = node && pathOf(node, place)
    if (path?.length && path.length <= most && path.every((step, i) => step === wanted[i])) found.push({ name, size: path.length, isSure: () => isSure(node, place) })
  }
  for (let i = at.way.length - 1; i >= 0; i--) {
    const home = at.way[i]
    const place = { ...at, way: at.way.slice(0, i + 1) }
    if (home.type === 'Class') {
      for (const m of home.list) if (m.type === 'Getter') offer(m.name, comesTo(m.body), place)
      break
    }
    if (home.type !== 'Block') continue
    for (const line of home.list) {
      if (line.type !== 'Making' || line.start >= (at.way[i + 1]?.start ?? Infinity)) continue
      // A name that something nearer has taken for itself means another thing there.
      for (const { name, value } of line.list) if (isSettledBy(line, name, home) && !at.way.slice(i + 1).some((n) => madeBy(n).has(name))) offer(name, value, place)
    }
  }
  const context = contextAt(at.way)
  if (context) for (const name of at.libraries?.ofContext(at.scope).keys() ?? []) offer(`${context}.${name}`, { type: 'Member', name, value: { type: 'Name', name: context } })
  return found.sort((a, b) => b.size - a.size)
}
/** The shortest way to something of the theme: by a name that the code around has for a part of it already, or from the beginning. */
export function themed(parts, at) {
  const wanted = ['Theme', ...parts]
  const [best] = namesFor(wanted, at, parts.length)
  if (best) {
    // What an app has added may be missing, and the code has to say that it is not.
    const isOpen = isAdded(wanted[best.size - 1]) && best.size > 1 && !best.isSure()
    return [best.name + (isOpen ? '!' : ''), ...wanted.slice(best.size)].join('.')
  }
  const context = contextAt(at.way)
  if (!context) throw new EditError('Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.')
  const [first, ...rest] = parts
  const given = isAdded(first) && (at.libraries?.find(at.scope, first) ?? at.abroad?.(first))?.of
  if (given) return [`${first}.of(${context})${given.maybe ? '!' : ''}`, ...rest].join('.')
  return [`Theme.of(${context})`, isAdded(first) ? `extension<${first}>()!` : first, ...rest].join('.')
}
/** GetX knows the screen anywhere, `Get.width`. */
const hasGet = ({ libraries, scope }) => /\/get(-[\w.+-]+)?\/lib\//.test(libraries?.find(scope, 'Get')?.unit.path ?? '')
/** The same for a share of the screen: the way that this file says it most often, or by a name that the code around has for the size of that. @param {'vw' | 'vh'} unit @returns {((n: number) => string) | null} */
function sharesBy(unit, at) {
  const [side, other] = Object.keys(SIDES).sort((one) => (SIDES[one] === unit ? -1 : 1))
  const wanted = ['MediaQuery', 'size', side]
  const named = namesFor(wanted, at, wanted.length).map(({ name, size }) => [name, ...wanted.slice(size)].join('.'))
  const context = contextAt(at.way)
  const usual = [...(context ? [`MediaQuery.sizeOf(${context}).${side}`, `MediaQuery.of(${context}).size.${side}`, `MediaQuery.${side}Of(${context})`] : []), ...(hasGet(at) ? [`Get.${side}`] : [])]
  /** How often the file says it, for this side or for the other one. */
  const times = (words) => [...new Set([words, words.replace(side, other)])].reduce((n, one) => n + [...at.code.matchAll(new RegExp(`(?<![\\w$.])${one.replace(/[$.()]/g, '\\$&')}(?![\\w$])`, 'g'))].length, 0)
  const ways = [...named.map((words) => ({ words, n: times(words) })), ...(countsInUnits(at) ? [{ n: [...at.code.matchAll(/\d\.s[wh]\b/g)].length }] : []), ...usual.map((words) => ({ words, n: times(words) }))]
  if (!ways.length) return null
  const { words } = ways.reduce((best, one) => (one.n > best.n ? one : best))
  return words ? (n) => shareAs(words, n) : ofSide(unit)
}

/** Newer Flutter tells the share of a colour in another way. */
const shared = (at, share) => (at.libraries?.find(at.scope, 'Color') && !withValues(at) ? `.withOpacity(${round(share / 100)})` : `.withValues(alpha: ${round(share / 100)})`)
const withValues = ({ libraries, scope }) => /\bwithValues\s*\(/.test(libraries.find(scope, 'Color').unit.code)

/** A colour of a look the way it is written in code. */
export function colorIn(value, at) {
  const [, name, share] = value.match(/^(\[[^\]]+\]|[^/]+)(?:\/(?:\[)?([\d.]+)%?\]?)?$/) ?? []
  const [, code] = name?.match(/^\[#([\da-f]{3,8})\]$/i) ?? []
  if (code) {
    const full = code.length < 6 ? [...code].map((c) => c + c).join('') : code
    const alpha = share ? hex((Number(share) / 100) * 255) : (full.slice(6) || 'FF').toUpperCase()
    return { text: `Color(0x${alpha}${full.slice(0, 6).toUpperCase()})`, isConst: true }
  }
  if (!name) throw new EditError('Такого цвета во Flutter нет.')
  if (name === 'transparent') return { text: 'Colors.transparent', isConst: true }
  const tail = share && share !== '100' ? shared(at, Number(share)) : ''
  if (isRole(name)) return { text: themed(BESIDE_SCHEME.has(name) ? [name] : ['colorScheme', name], at) + tail, isConst: false }
  if (!isOwn(name) || !/^\w+(\.\w+){1,3}$/.test(name)) throw new EditError('Такого цвета во Flutter нет.')
  if (addedAs(name, at)) return { text: themed(name.split('.'), at) + tail, isConst: false }
  return { text: name + tail, isConst: !tail && name.split('.').length === 2 }
}

/** Whether something here is made once for the whole app: the outermost place that says so, or null. */
export const fixedBy = (way) => way.find((n) => saysConst(n) || ((n.type === 'Making' || n.type === 'Field') && n.words.has('const'))) ?? null

/** Whether `const` may stand before it. */
export const takesConst = (node) => (node.type === 'Call' && madeIn(node) && !node.word) || ((node.type === 'List' || node.type === 'Table') && !node.fixed)

/** Places where `const` has to say what something around has said until now. */
export function fixPoints(node) {
  if (takesConst(node)) return [node.start]
  if (node.fixed || node.word === 'const' || node.type === 'Const') return []
  return [...children(node)].flatMap((child) => (child.type === 'Name' ? [] : fixPoints(child)))
}
/** The word `const` with the gap after it. */
export const constAt = (code, { start }) => code.slice(start).match(/^const\s*/)?.[0] ?? ''
export const saysConst = (node) => node.word === 'const' || Boolean(node.fixed) || node.type === 'Const'
/** All in a piece of code that says it. */
export const constsIn = (node) => [...(saysConst(node) ? [node] : []), ...[...children(node)].flatMap(constsIn)]

/** Whether a name leads to something that is known before the app runs. */
function isKnownBefore(path, at) {
  const [first, second, ...more] = path
  if (more.length) return false
  if (second === undefined) {
    for (const home of [...at.way].reverse()) {
      if (home.type === 'File' || !madeBy(home).has(first)) continue
      const lines = home.type === 'Block' ? home.list.filter((l) => l.type === 'Making') : home.type === 'Class' ? home.list.filter((m) => m.type === 'Field' && m.words.has('static')) : []
      return lines.some((l) => l.words.has('const') && l.list.some((made) => made.name === first))
    }
  }
  const thing = at.libraries.find(at.scope, first)
  if (second === undefined) return Boolean(thing?.isConst) || ['class', 'enum', 'function', 'type'].includes(thing?.sort)
  return Boolean(thing?.values?.includes(second) || thing?.fixed?.get(second)?.isConst)
}
/** The names of `AppSpacing.md` one by one, or null for any other code. */
function namesIn(node) {
  const names = []
  let from = node
  for (; from.type === 'Member' && from.sign === '.'; from = from.value) names.unshift(from.name)
  return from.type === 'Name' ? [from.name, ...names] : null
}
/** Whether something that is known before the app runs is a word or a number. In a string that is made once for the whole app nothing else can stand. */
function isWord(node, at, deep = 0) {
  const e = bare(node)
  const all = (...list) => list.every((one) => isWord(one, at, deep))
  switch (e?.type) {
    case 'Number': case 'String': case 'Bool': case 'Null': case 'Unary': return true
    case 'Binary': return /^([<>]=?|[!=]=|&&|\|\|)$/.test(e.sign) || all(e.left, e.right)
    case 'Choice': return all(e.yes, e.no)
    case 'Name': case 'Member': {
      const names = namesIn(e)
      const made = names?.length === 1 && deep <= DEEP ? madeOnce(names[0], at) : null
      return Boolean(made ? isWord(made.node, { ...at, way: made.way }, deep + 1) : names && behind(names, at, isWord, deep))
    }
  }
  return false
}
/** Whether an expression can be made once for the whole app: `const` may stand before it then. When in doubt it cannot. */
export function canBeConst(node, at) {
  const e = bare(node)
  const all = (list) => [...list].every((one) => canBeConst(one, at))
  switch (e?.type) {
    case 'Number': case 'Bool': case 'Null': case 'Symbol': return true
    case 'String': return e.pieces.every((piece) => piece.parts.every((part) => part.type === 'Text' || (canBeConst(part.value, at) && isWord(part.value, at))))
    case 'Name': case 'Member': {
      const names = namesIn(e)
      return Boolean(names) && isKnownBefore(names, at)
    }
    case 'Short': return true
    case 'Unary': return e.sign !== '++' && e.sign !== '--' && canBeConst(e.value, at)
    case 'Binary': return all([e.left, e.right])
    case 'Choice': return all([e.test, e.yes, e.no])
    case 'List': case 'Table': return all(e.list)
    case 'Entry': return all([e.key, e.value])
    case 'Call': {
      const made = madeIn(e)
      const thing = made?.name && at.libraries.find(at.scope, made.name, made.prefix)
      const way = thing?.ways?.get(made.way)
      return e.word !== 'new' && Boolean(way?.isConst) && all(e.args.list.map((a) => a.value)) && !isCounting(e, way, at)
    }
  }
  return false
}

/** The usual value of a setting stands where a component or a function says what it is told, and has to be known there before the app runs. */
export const isUsual = (way) => way.some(({ type }) => type === 'Param' || type === 'Start')
export const unready = () => new EditError('В этом месте кода может стоять только то, что известно ещё до запуска приложения, а это собирается на экране. Попросите Claude.')
/**
 * Something at the end of the way is no longer made once for the whole app, so nothing around it can be. All else that was, stays so.
 * @param {import('magic-string').default} s
 * @param {object[]} way from the file down to the code that changes, which is the last
 */
export function unfix(s, mod, way) {
  const top = way.indexOf(fixedBy(way))
  if (top < 0) return
  if (isUsual(way)) throw unready()
  if (way[top].type === 'Making' || way[top].type === 'Field') throw new EditError('Этот блок в коде один на всё приложение, и того, что решается на экране, в нём быть не может.')
  for (let i = top; i < way.length - 1; i++) {
    const node = way[i]
    if (saysConst(node)) s.remove(node.start, node.start + constAt(mod.code, node).length)
    for (const child of children(node)) if (child !== way[i + 1] && child.type !== 'Name' && !(node.type === 'Call' && child === node.callee)) for (const at of fixPoints(child)) s.appendRight(at, 'const ')
  }
}
