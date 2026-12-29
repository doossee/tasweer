// What the values of Dart code say of a look: sizes, colours, names out of a list. And the same the other way round.
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { madeBy } from './names.js'
import { read } from './syntax.js'

/**
 * @typedef {{ code: string, scope: object, libraries: import('./libraries.js').Libraries, way: object[] }} Place the code, and all that stands around a piece of it
 */

/** What stands behind brackets, `const` and signs that there is a value. */
export const bare = (node) => (['Brackets', 'Sure', 'Const'].includes(node?.type) ? bare(node.value) : node)
export const textOf = ({ code }, { start, end }) => code.slice(start, end)

const expressions = new Map()
/** A value of another file, read on its own. */
export function valueOf(text) {
  if (!expressions.has(text)) {
    if (expressions.size > 2000) expressions.clear()
    const code = `x = ${text};`
    const line = read(`final ${code}`).file.list[0]
    expressions.set(text, { code: `final ${code}`, node: line?.list?.[0]?.value ?? null })
  }
  return expressions.get(text)
}

/** So many names may lead from one to another. More of them is one that leads to itself. */
const DEEP = 12

/** What a name in this code stands for: a value that the code around has made once, or null. */
export function madeOnce(name, at) {
  for (let i = at.way.length - 1; i >= 0; i--) {
    const home = at.way[i]
    if (home.type === 'File' || !madeBy(home).has(name)) continue
    if (home.type === 'Class') {
      const member = home.list.find((m) => (m.type === 'Getter' && m.name === name && m.body?.type === 'Gives') || (m.type === 'Field' && /final|const/.test([...m.words]) && m.list.some((f) => f.name === name && f.value)))
      return member ? { node: member.type === 'Getter' ? member.body.value : member.list.find((f) => f.name === name).value, way: at.way.slice(0, i + 1) } : null
    }
    if (home.type !== 'Block') return null
    for (const line of home.list) {
      const made = line.type === 'Making' && /final|const/.test([...line.words]) && line.list.find((m) => m.name === name)
      if (made) return made.value ? { node: made.value, way: at.way.slice(0, i + 1) } : null
    }
    return null
  }
  return null
}

/**
 * The names that lead to a value: `Theme.of(context).colorScheme.primary` is Theme, colorScheme, primary, whatever the code has called them on the way.
 * @returns {string[] | null}
 */
export function pathOf(node, at, deep = 0) {
  const e = bare(node)
  if (deep > DEEP) return null
  if (e?.type === 'Name') {
    const made = madeOnce(e.name, at)
    if (made) return pathOf(made.node, { ...at, way: made.way }, deep + 1) ?? [e.name]
    return [e.name]
  }
  if (e?.type === 'Member') {
    const path = pathOf(e.value, at, deep)
    return path && [...path, e.name]
  }
  if (e?.type !== 'Call' || e.callee.type !== 'Member' || e.callee.value.type !== 'Name') return null
  const told = e.args.list.map((a) => a.value)
  if (e.callee.name !== 'of' || told.length !== 1) return null
  return { Theme: ['Theme'], ColorScheme: ['Theme', 'colorScheme'], TextTheme: ['Theme', 'textTheme'], CupertinoTheme: ['CupertinoTheme'] }[e.callee.value.name] ?? null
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
/** The same place for the value that a constant has. */
const inside = ({ libraries }, { unit, home, code }) => ({ code, libraries, scope: unit, way: [], home })

/** What a constant says, whatever constants it is made of. `say` reads the value. */
function behind(path, at, say, deep) {
  // Inside of a class its own constants go by their short names.
  const found = (at.home && path.length === 1 && constantOf([at.home.name, path[0]], at)) || constantOf(path, at)
  if (!found || deep > DEEP) return null
  const { code, node } = valueOf(found.value)
  return node && say(node, inside(at, { ...found, code }), deep + 1)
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
  const path = pathOf(e, at)
  if (!path) return null
  if (path.join('.') === 'double.infinity') return Infinity
  const made = e.type === 'Name' ? madeOnce(e.name, at) : null
  if (made) return deep > DEEP ? null : numberOf(made.node, { ...at, way: made.way }, deep + 1)
  return behind(path, at, numberOf, deep)
}

const round = (n) => String(Math.round(n * 1000) / 1000)
/**
 * A size as the look has it: `16`, or the name of a constant. The numbers behind the names are kept in `sizes`.
 * @returns {string | null} null when only the page that runs knows it
 */
export function sizeOf(node, at, sizes) {
  const n = numberOf(node, at)
  if (n === null || Number.isNaN(n)) return null
  if (n === Infinity) return 'full'
  const e = bare(node)
  const path = e.type === 'Member' ? pathOf(e, at) : null
  if (path?.length === 2 && constantOf(path, at)) {
    sizes?.set(path.join('.'), n)
    return path.join('.')
  }
  return round(n)
}
/** A size of a look the way it is written in code. */
export function sizeIn(value) {
  if (value === 'full') return 'double.infinity'
  const [, exact] = value.match(/^\[(-?[\d.]+)(?:px)?\]$/) ?? []
  if (exact ?? /^-?[\d.]+$/.test(value)) return round(Number(exact ?? value))
  if (/^[A-Z_]\w*\.\w+$/.test(value)) return value
  throw new EditError('Такого размера во Flutter нет.')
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
  const path = e?.type === 'Name' || e?.type === 'Member' ? pathOf(e, at) : null
  if (!path) return null
  if (path[0] === 'Theme') return path[1] === 'colorScheme' && path.length === 3 ? path[2] : null
  if (path.join('.') === 'Colors.transparent') return 'transparent'
  if (path.length === 1) {
    const own = madeOnce(path[0], at)
    if (own && deep < DEEP) return colorOf(own.node, { ...at, way: own.way }, colors, deep + 1)
  }
  const isKnown = /^[A-Z]/.test(path[0]) && (path.length === 2 || (path.length === 3 && /^shade\d+$/.test(path[2]))) && constantOf(path.slice(0, 2), at)
  if (!isKnown) return null
  const name = path.join('.')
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
    const value = colorOf(node, inner, null, n)
    if (!value) return null
    return value.startsWith('[') ? solidOf(value) : value.includes('.') && n < DEEP ? solid(value, inner, n + 1) : null
  }
  return behind([home, key], at, say, deep)
}
const solidOf = (value) => (value?.startsWith('[#') ? value.slice(1, -1) : null)

/** Colours of the scheme of the app, which a constant cannot hold. */
export const isRole = (value) => /^[a-z]\w*$/.test(value.replace(/\/.*$/, '')) && value !== 'transparent'

/** What the code there calls the thing that tells a widget where it stands, or null where there is none. */
export function contextAt(way) {
  for (const node of [...way].reverse()) {
    const params = node.params?.list ?? []
    const own = params.find((p) => p.of?.name === 'BuildContext') ?? params.find((p) => p.name === 'context')
    if (own && own.name !== '_') return own.name
    if (node.type === 'Class') return madeBy(node).has('context') ? 'context' : null
  }
  return null
}

/** The shortest way to something of the theme: by a name that the code around has for a part of it already, or from the beginning. */
export function themed(parts, at) {
  const wanted = ['Theme', ...parts]
  let best = null
  for (let i = at.way.length - 1; i >= 0; i--) {
    const home = at.way[i]
    if (home.type === 'Class') {
      for (const m of home.list) {
        if (m.type !== 'Getter' || m.body?.type !== 'Gives') continue
        const path = pathOf(m.body.value, { ...at, way: at.way.slice(0, i + 1) })
        if (path && fits(path, wanted) && path.length > (best?.size ?? 0)) best = { name: m.name, size: path.length }
      }
      break
    }
    if (home.type !== 'Block') continue
    for (const line of home.list) {
      if (line.type !== 'Making' || !/final|const/.test([...line.words]) || line.start >= (at.way[i + 1]?.start ?? Infinity)) continue
      for (const { name, value } of line.list) {
        const path = value && pathOf(value, { ...at, way: at.way.slice(0, i + 1) })
        // A name that something nearer has taken for itself means another thing there.
        const isHidden = at.way.slice(i + 1).some((n) => madeBy(n).has(name))
        if (path && !isHidden && fits(path, wanted) && path.length > (best?.size ?? 0)) best = { name, size: path.length }
      }
    }
  }
  if (best) return [best.name, ...wanted.slice(best.size)].join('.')
  const context = contextAt(at.way)
  if (!context) throw new EditError('Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.')
  return `Theme.of(${context}).${parts.join('.')}`
}
const fits = (path, wanted) => path[0] === 'Theme' && path.length < wanted.length && path.every((name, i) => name === wanted[i])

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
  if (isRole(name)) return { text: themed(['colorScheme', name], at) + tail, isConst: false }
  if (!/^[A-Z]\w*(\.\w+){1,2}$/.test(name)) throw new EditError('Такого цвета во Flutter нет.')
  return { text: name + tail, isConst: !tail && name.split('.').length === 2 }
}

/** Whether something here is made once for the whole app: the outermost place that says so, or null. */
export const fixedBy = (way) => way.find((n) => saysConst(n) || ((n.type === 'Making' || n.type === 'Field') && n.words.has('const'))) ?? null

/** Whether `const` may stand before it. */
const takesConst = (node) => (node.type === 'Call' && madeIn(node) && !node.word) || ((node.type === 'List' || node.type === 'Table') && !node.fixed)

/** Places where `const` has to say what something around has said until now. */
export function fixPoints(node) {
  if (takesConst(node)) return [node.start]
  if (node.fixed || node.word === 'const' || node.type === 'Const') return []
  return [...children(node)].flatMap((child) => (child.type === 'Name' ? [] : fixPoints(child)))
}
/** The word `const` with the gap after it. */
export const constAt = (code, { start }) => code.slice(start).match(/^const\s*/)?.[0] ?? ''
export const saysConst = (node) => node.word === 'const' || Boolean(node.fixed) || node.type === 'Const'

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
/** Whether an expression can be made once for the whole app: `const` may stand before it then. When in doubt it cannot. */
export function canBeConst(node, at) {
  const e = bare(node)
  const all = (list) => [...list].every((one) => canBeConst(one, at))
  switch (e?.type) {
    case 'Number': case 'Bool': case 'Null': case 'Symbol': return true
    case 'String': return e.pieces.every((piece) => piece.parts.every((part) => part.type === 'Text' || canBeConst(part.value, at)))
    case 'Name': case 'Member': {
      const path = []
      let from = e
      for (; from.type === 'Member' && from.sign === '.'; from = from.value) path.unshift(from.name)
      return from.type === 'Name' && isKnownBefore([from.name, ...path], at)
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
      return e.word !== 'new' && Boolean(thing?.ways?.get(made.way)?.isConst) && all(e.args.list.map((a) => a.value))
    }
  }
  return false
}

/**
 * Something at the end of the way is no longer made once for the whole app, so nothing around it can be. All else that was, stays so.
 * @param {import('magic-string').default} s
 * @param {object[]} way from the file down to the code that changes, which is the last
 */
export function unfix(s, mod, way) {
  const top = way.indexOf(fixedBy(way))
  if (top < 0) return
  if (way[top].type === 'Making' || way[top].type === 'Field') throw new EditError('Этот блок в коде один на всё приложение, и того, что решается на экране, в нём быть не может.')
  for (let i = top; i < way.length - 1; i++) {
    const node = way[i]
    if (saysConst(node)) s.remove(node.start, node.start + constAt(mod.code, node).length)
    for (const child of children(node)) if (child !== way[i + 1] && child.type !== 'Name' && !(node.type === 'Call' && child === node.callee)) for (const at of fixPoints(child)) s.appendRight(at, 'const ')
  }
}
