// What the stylesheets of a project say of its looks: every rule with its place, and how another look is written into one.
import { isAstro } from './astrofile.js'
import { changeClasses, classKey, kinOf, tokens } from './classes.js'
import { EditError } from './errors.js'
import { isSfc } from './nodes.js'

/**
 * @typedef {{ start: number, end: number, text: string }} Put what takes the place of a piece of the code
 * @typedef {{ name: string, value: string, important: boolean, start: number, end: number, from: number, to: number }} Said a line of a rule: `start` and `end` are those of its value
 * @typedef {{ classes: string, start: number, end: number, from: number, to: number }} Applied classes that Tailwind puts there
 * @typedef {{ selectors: string[], at: string[], start: number, open: number, close: number, line: number, says: Said[], applies: Applied[], inner: number | null, top: { start: number, end: number }, sheet: number }} Rule
 *   `at` are the conditions around it, `inner` is where the first rule in it begins, `top` all that it stands in, and `sheet` which one of its file it is in
 */

const REMARK = /("(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*')|\/\*[^]*?\*\/|(?<=^|[\s;{}])\/\/[^\n]*/g
/** The same text without its comments, so that everything in it stays where it was. In plain CSS two slashes begin none. */
const silent = (css, isPlain) => css.replace(REMARK, (all, words) => (words !== undefined || (isPlain && all.startsWith('//')) ? all : all.replace(/[^\n]/g, ' ')))

const CLOSES = { '(': ')', '[': ']' }
/** Where the thing that begins here ends: words, brackets or an escaped sign. Nothing in there opens a rule or ends one. */
function past(text, i) {
  const sign = text[i]
  if (sign === '\\') return i + 1
  if (sign === '"' || sign === "'") {
    while (++i < text.length && text[i] !== sign) if (text[i] === '\\') i++
    return i
  }
  // A name of Sass, of Less or of the code around it.
  const isCode = /[#@$]/.test(sign) && text[i + 1] === '{'
  const close = isCode ? '}' : CLOSES[sign]
  if (!close) return i
  if (isCode) i++
  while (++i < text.length && text[i] !== close) i = past(text, i)
  return i
}

/** Parts of a text between such signs, but not between those that stand in brackets. */
function split(text, isGap) {
  const parts = []
  let from = 0
  for (let i = 0; i < text.length; i++) {
    const end = past(text, i)
    if (end > i) i = end
    else if (isGap.test(text[i])) {
      parts.push(text.slice(from, i))
      from = i + 1
    }
  }
  return [...parts, text.slice(from)].map((part) => part.trim()).filter(Boolean)
}
/** Words of a value: `1px solid rgb(0 0 0)` are three. */
export const wordsOf = (value) => split(value, /\s/)

/** One way to write a selector, however it is written in the code. */
function plain(selector) {
  let out = ''
  for (let i = 0; i < selector.length; i++) {
    const end = Math.min(past(selector, i), selector.length - 1)
    if (end > i) {
      out += selector.slice(i, end + 1)
      i = end
    } else out += /[>+~]/.test(selector[i]) ? ` ${selector[i]} ` : selector[i]
  }
  return out.replace(/\s+/g, ' ').trim()
}
const selectorsOf = (head) => split(head, /,/).map(plain)
/** What a rule in another one is about. */
const within = (outer, own) => (outer.length ? own.flatMap((one) => outer.map((around) => (one.includes('&') ? one.replaceAll('&', around) : `${around} ${one}`))) : own)

const CONDITION = /^@(media|supports|container)\b/
const SAYS = /^(\s*)((?:--)?[a-z_-][\w-]*)(\s*:\s*)([^]+?)\s*$/i
const APPLY = /^(\s*)@apply(\s+)([^]+?)\s*$/
/** A line of Sass or Less that brings others along: `@include round(8px)`, `.round(8px)`, `@styles()`. */
const MIXES = /^\s*(@include\b|[.#][\w-]|@[\w-]+\s*\(\s*\))/

function read(css, isPlain, offset, lineAt) {
  const text = silent(css, isPlain)
  /** @type {Rule[]} */
  const rules = []
  const stack = []
  let at = { selectors: [], conditions: [], rule: null, top: null, isOdd: false }
  let from = 0
  const say = (i) => {
    const statement = text.slice(from, i)
    const to = offset + (text[i] === ';' ? i + 1 : from + statement.trimEnd().length)
    const [, gap, , classes] = (at.rule && statement.match(APPLY)) || []
    if (classes) {
      const start = offset + from + statement.indexOf(classes, gap.length + 6)
      at.rule.applies.push({ classes, start, end: start + classes.length, from: offset + from + gap.length, to })
    }
    const [, before, name, sign, whole] = (at.rule && !classes && statement.match(SAYS)) || []
    if (name) {
      const value = whole.replace(/\s*!\s*important$/i, '')
      const start = offset + from + before.length + name.length + sign.length
      at.rule.says.push({ name: name.startsWith('--') ? name : name.toLowerCase(), value, important: value !== whole, start, end: start + value.length, from: offset + from + before.length, to })
    } else if (!isPlain && at.rule && !classes && MIXES.test(statement)) at.rule.mixes.push({ from: offset + from + statement.search(/\S/), to })
    from = i + 1
  }
  for (let i = 0; i < text.length; i++) {
    const end = past(text, i)
    if (end > i) i = end
    else if (text[i] === ';') say(i)
    else if (text[i] === '{') {
      const raw = text.slice(from, i)
      const head = raw.trim().replace(/\s+/g, ' ')
      const start = offset + from + raw.length - raw.trimStart().length
      if (at.rule) at.rule.inner ??= start
      stack.push(at)
      const top = at.top ?? { start, end: 0 }
      const utility = head.match(/^@utility ([\w-]+)$/)?.[1]
      const isCondition = CONDITION.test(head)
      const isPlainRule = !head.startsWith('@') && !head.endsWith(':')
      const selectors = utility ? [`.${utility}`] : isPlainRule ? within(at.selectors, selectorsOf(head)) : at.selectors
      const isOdd = at.isOdd || !(utility || isCondition || isPlainRule || /^@layer\b/.test(head))
      const conditions = isCondition ? [...at.conditions, head] : at.conditions
      const rule = !isOdd && selectors.length ? { selectors, at: conditions, start, open: offset + i, close: 0, line: lineAt(start), says: [], applies: [], mixes: [], inner: null, top } : null
      if (rule) rules.push(rule)
      at = { selectors, conditions, rule, top, isOdd }
      from = i + 1
    } else if (text[i] === '}' && stack.length) {
      say(i)
      if (at.rule) at.rule.close = offset + i
      at.top.end = offset + i + 1
      at = stack.pop()
    }
  }
  return rules.filter((rule) => rule.close)
}

/** The styles of a component beside its markup, and all that may hold such words without being them: remarks, code, and what goes to the head of the page as it is. */
const BESIDE = /<!--[^]*?-->|\{\/\*[^]*?\*\/\}|<(script|svelte:head)\b(?:[^>"']|"[^"]*"|'[^']*')*?(?:\/>|>[^]*?<\/\1\s*>)|<style\b((?:[^>"'{]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*?)(?:\/>|>([^]*?)<\/style\s*>)/gi
/** Code of a page of Astro that stands before its markup. */
const FRONT = /^\s*---[^]*?\n---/
/** A template of Angular. Only one that belongs to a class is ever asked about here. */
const isTemplate = (file) => /\.html?$/i.test(file)
/** Whether a file of Angular has styles in it: a class that says them itself, or a template with a `<style>`. */
export const hasStyles = (file, code) => (isTemplate(file) ? /<style\b/i.test(code) : /\.[cm]?ts$/.test(file) && /@Component\s*\(/.test(code) && /\bstyles\s*:|\btemplate\s*:[^]*?<style\b/i.test(code))
/** Whose the styles of a component are, by what its `<style>` says. */
function ownIn(file, said) {
  if (/\.vue$/i.test(file)) return /\smodule\b/.test(said) ? { isByName: true } : /\sscoped\b/.test(said) ? {} : { isOpen: true }
  return isAstro(file) && /\sis:global\b/.test(said) ? { isOpen: true } : {}
}
/** The words between quotes that begin at a place, and all that come after them in the same list. */
function* wordsFrom(code, at) {
  for (let i = at; /["'`]/.test(code[i] ?? ''); ) {
    const start = i
    while (++i < code.length && code[i] !== code[start]) if (code[i] === '\\') i++
    yield [start + 1, i]
    i += code.slice(i + 1).match(/^(?:[\s,]|\/\/.*|\/\*[^]*?\*\/)*/)[0].length + 1
  }
}
/** Each `<style>` in some markup. One that takes all of its styles from another file has no place for any of its own. */
const besideIn = (code, more) => [...code.matchAll(BESIDE)].flatMap(({ 0: all, 2: said, 3: css, index }) => (css === undefined || /\ssrc\s*=/.test(said) ? [] : { css, start: index + '<style'.length + said.length + 1, ...more(said) }))
/**
 * The sheets that a file has: it is one, or it is a component with its own styles beside its markup, or between quotes in its class.
 * @returns {{ css: string, start: number, isPlain: boolean, quote?: string, isOpen?: boolean, isByName?: boolean, isLined?: boolean }[]} `isOpen` for styles in a component that are for all
 *   of the site, `isByName` for those whose classes only its code knows by their names, and `isLined` for those that go by their lines and have no braces
 */
export function sheetsIn(file, code) {
  if (isSfc(file)) {
    const front = isAstro(file) ? (code.match(FRONT)?.[0].length ?? 0) : 0
    return besideIn(code.slice(front), (said) => ({ isPlain: !/\blang\s*=/.test(said), ...ownIn(file, said), ...(/\blang\s*=\s*["']?(sass|styl)/.test(said) && { isLined: true }) })).map((one) => ({ ...one, start: front + one.start }))
  }
  // Angular may give them to Sass, like all others that are not in a file of their own.
  if (isTemplate(file)) return besideIn(code, () => ({ isPlain: false }))
  if (!/\.[cm]?ts$/.test(file)) return [{ css: code, start: 0, isPlain: /\.css$/.test(file), ...(/\.(sass|styl)$/.test(file) && { isLined: true }) }]
  if (!hasStyles(file, code)) return []
  const quoted = [...code.matchAll(/\bstyles\s*:\s*(\[(?:\s|\/\/.*|\/\*[^]*?\*\/)*)?/g)].flatMap(({ 0: said, 1: isList, index }) => {
    const all = [...wordsFrom(code, index + said.length)]
    return (isList ? all : all.slice(0, 1)).map(([start, end]) => ({ css: code.slice(start, end), start, isPlain: false, quote: code[start - 1] }))
  })
  const inTemplates = [...code.matchAll(/\btemplate\s*:\s*(?=["'`])/g)].flatMap(({ 0: said, index }) => {
    const [[start, end]] = wordsFrom(code, index + said.length)
    return besideIn(code.slice(start, end), () => ({ isPlain: false, quote: code[start - 1] })).map((one) => ({ ...one, start: start + one.start }))
  })
  return [...quoted, ...inTemplates]
}
/**
 * Where in the file of a component a rule about one of its own blocks goes: into its last sheet that nobody else has a say in, or else into one that is for all of the site.
 * @returns {{ sheet: number, isOpen?: true } | { isNone: true } | null} null when it has no styles yet and gets some with the rule, and `isNone` when there is no place for any
 */
export function roomIn(file, code) {
  const all = sheetsIn(file, code).map((one, sheet) => ({ ...one, sheet }))
  const free = all.filter((one) => !one.isByName && !one.isLined)
  const own = free.findLast((one) => !one.isOpen) ?? free.at(-1)
  if (own) return { sheet: own.sheet, ...(own.isOpen && { isOpen: true }) }
  // Svelte has room for no more than one.
  return all.some((one) => one.isLined) && /\.svelte$/i.test(file) ? { isNone: true } : null
}
/** The last versions of each file: the one on the disk, and the ones with drafts. */
const known = new Map()
const KEPT = 4
/**
 * Every rule of a stylesheet, or of those that a component has in its own file.
 * @returns {Rule[]}
 */
export function rulesIn(file, code) {
  const versions = known.get(file) ?? []
  const found = versions.find((one) => one.code === code)
  if (found) return found.rules
  const ends = [...code.matchAll(/\n/g)].map(({ index }) => index)
  const lineAt = (place) => {
    let [low, high] = [0, ends.length]
    while (low < high) {
      const middle = (low + high) >> 1
      if (ends[middle] < place) low = middle + 1
      else high = middle
    }
    return low + 1
  }
  const rules = sheetsIn(file, code).flatMap(({ css, isPlain, start }, sheet) => read(css, isPlain, start, lineAt).map((rule) => ({ ...rule, sheet })))
  known.set(file, [{ code, rules }, ...versions].slice(0, KEPT))
  return rules
}

/** Other sheets come here, with rules of theirs. */
const BRINGS = /^\s*@(import|include\s+([\w-]+\.)?load-css)\b/
/** Where a sheet takes in others, where its first block begins, and whether its last line has ended. Null when not all that is opened in it is closed too: somebody may be in the middle of writing it. */
function outline({ css, isPlain }) {
  const text = silent(css, isPlain)
  const brings = []
  let [depth, from, first] = [0, 0, null]
  for (let i = 0; i <= text.length; i++) {
    const end = past(text, i)
    if (end > i) {
      if (end >= text.length) return null
      i = end
    } else if (i === text.length || /[;{}]/.test(text[i])) {
      const line = text.slice(from, i)
      // In plain CSS they all stand before the first rule.
      if (!isPlain && BRINGS.test(line)) brings.push(from + line.search(/\S/))
      if (text[i] === '{') first ??= from + line.search(/\S/)
      depth += { '{': 1, '}': -1 }[text[i]] ?? 0
      if (depth < 0) return null
      if (i === text.length) return depth || text.includes('/*') || /^\s*[^\s@$]/.test(line) ? null : { brings, first, isEnded: !line.trim() }
      from = i + 1
    }
  }
}
/** The names that a sheet takes others in by, and where they stand in it. Sass may take several with one word, and gives those that it uses some values, which are no names. */
export function namedIn(css, isPlain) {
  return [...silent(css, isPlain).matchAll(/@(use|forward|import|include\s+[\w-]+\.load-css)\b([^;{}]*)/g)].flatMap(({ 0: all, 1: word, 2: said, index }) => {
    const names = [...said.matchAll(/(?:^|[,(])\s*(?:\([^)]*\)\s*)?(?:\burl\(\s*)?(?:(["'])((?:(?!\1)[^\n])+)\1|(?<=\burl\(\s*)([^"')\s]+))/dg)]
    return (word === 'import' ? names : names.slice(0, 1)).map(({ indices }) => (indices[2] ?? indices[3]).map((at) => index + all.length - said.length + at)).map(([start, end]) => ({ name: css.slice(start, end), start, end }))
  })
}
/** The others that each sheet of a file takes in, as it calls them there. */
export const broughtIn = (file, code) => sheetsIn(file, code).map(({ css, isPlain }) => namedIn(css, isPlain).map(({ name }) => name))
/** What stands in a sheet of Sass that goes by its lines and has no braces: a line that begins a rule. */
const LINED = /^(?![\s$@=+%/)}])\S/m
/**
 * The page may have the rules of many files in one sheet, or in one without a name. So each of them ends with a rule about nothing that says which one it was,
 * and the editor finds the place of a rule by that. With `isMixed` it may stand behind some that nobody has signed, and they get a sign without a name.
 * @returns {{ start: number, text: string }[]} what to add to a file, and where
 */
export function signsFor(file, code, isMixed = false) {
  const name = encodeURI(file).replaceAll("'", '%27')
  // In a CSS module every rule has to be about a name of its own. And of two rules in the same words only the last one would be left.
  const [sheet, others] = ['sheet', 'others'].map((kind) => `${/\.module\.\w+$/.test(file) ? '.' : ''}tasweer-${kind}`)
  if (/\.sass$/.test(file)) {
    const first = code.search(LINED)
    if (first < 0) return []
    // Such a file has all of its lines set in by tabs, or all of them by spaces.
    const said = (head, name) => `${head}\n${/^\t[^\S\n]*\S/m.test(code) ? '\t' : '  '}--tasweer-file: "${name}"\n`
    return [...(isMixed ? [{ start: first, text: said(others, '') }] : []), { start: code.length, text: `\n${said(sheet, name)}` }]
  }
  const rules = rulesIn(file, code)
  return sheetsIn(file, code).flatMap((one, n) => {
    // One with nothing but values for the others puts nothing on the page.
    const own = rules.filter(({ sheet }) => sheet === n)
    const all = own.length ? outline(one) : null
    if (!all) return []
    const { css, start, quote } = one
    const mark = quote === '"' ? "'" : '"'
    const said = `${sheet} { --tasweer-file: ${mark}${name}${n ? `?index=${n}` : ''}${mark}; }`
    // What stands before the rules of another one is not from there.
    const before = all.brings.map((at) => start + at).filter((at) => own.some((rule) => rule.start < at)).map((at) => ({ start: at, text: `${said} ` }))
    // Between quotes it may all stand in one line, as long as that does not end with a remark.
    const gap = quote && !(quote === '`' && /\/\/[^\n]*$/.test(css)) ? ' ' : '\n'
    return [...(isMixed ? [{ start: start + all.first, text: `${others} { --tasweer-file: ${mark}${mark}; } ` }] : []), ...before, { start: start + css.length, text: `${all.isEnded ? '' : `${gap};`}${gap}${said}${quote ? '' : '\n'}` }]
  })
}
export const signed = (file, code, isMixed = false) => putAll(code, signsFor(file, code, isMixed).map((one) => ({ ...one, end: one.start })))

export const selectorOf = (rule) => rule.selectors.join(', ')
/** The rules with these very words, in one sheet of the file or in all of them. */
export const alikeIn = (rules, { selector, at = [], sheet }) => rules.filter((rule) => selectorOf(rule) === selector && String(rule.at) === String(at) && (sheet === undefined || rule.sheet === sheet))
/** One of the rules by what it is about. There may be several with the same words, and `nth` tells which. */
export const ruleAt = (rules, wanted) => alikeIn(rules, wanted)[wanted.nth ?? 0]

const SIDES = ['top', 'right', 'bottom', 'left']
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
/** What one line may say of several things at once, in the order that it says them. */
const BOXES = {
  padding: SIDES.map((side) => `padding-${side}`),
  margin: SIDES.map((side) => `margin-${side}`),
  inset: SIDES,
  gap: ['row-gap', 'column-gap'],
  ...Object.fromEntries(['items', 'content', 'self'].map((what) => [`place-${what}`, [`align-${what}`, `justify-${what}`]])),
  'border-radius': CORNERS.map((corner) => `border-${corner}-radius`),
  ...Object.fromEntries(['width', 'style', 'color'].map((what) => [`border-${what}`, SIDES.map((side) => `border-${side}-${what}`)])),
}
/** The same sides by the way that a text goes. */
const LOGICAL = Object.fromEntries(['padding', 'margin'].flatMap((box) => [
  [`${box}-inline`, [`${box}-left`, `${box}-right`]], [`${box}-block`, [`${box}-top`, `${box}-bottom`]],
  [`${box}-inline-start`, [`${box}-left`]], [`${box}-inline-end`, [`${box}-right`]], [`${box}-block-start`, [`${box}-top`]], [`${box}-block-end`, [`${box}-bottom`]],
]))
const boxOf = (name) => Object.keys(BOXES).find((box) => box === name || BOXES[box].includes(name)) ?? null

/** The value for each of the sides. Null when nobody can tell without the page. */
function spread(name, value) {
  const names = BOXES[name] ?? LOGICAL[name] ?? [name]
  const words = wordsOf(value)
  if (names.length > 1 && (words.length > names.length || words.includes('/') || (words.length === 1 && /var\(|[$@#]/.test(value)))) return null
  const [first, second = first, third = first, fourth = second] = words
  return Object.fromEntries(names.map((one, i) => [one, [first, second, third, fourth][i]]))
}
const gather = ([top, right, bottom, left]) => (left !== right ? [top, right, bottom, left] : bottom !== top ? [top, right, bottom] : right !== top ? [top, right] : [top]).join(' ')

const STYLE = /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/
const WIDTH = /^(-?[\d.]+[a-z]*|thin|medium|thick)$/
/** A line around says how wide it is, of what kind and in what colour: the same with one of them changed. */
function lineWith(value, what, next) {
  const words = value === 'none' ? [] : wordsOf(value)
  const is = { width: (word) => WIDTH.test(word), style: (word) => STYLE.test(word), color: (word) => !WIDTH.test(word) && !STYLE.test(word) }
  const at = words.findIndex(is[what])
  if (at >= 0) return words.with(at, next).join(' ')
  const have = { width: words.find(is.width), style: words.find(is.style), color: words.find(is.color), [what]: next }
  return [have.width, have.style ?? 'solid', have.color].filter(Boolean).join(' ')
}
/** A background that is a colour and nothing else. */
const isPaint = (value) => wordsOf(value).length === 1 && !PICTURE.test(value)
const PICTURE = /^(url|image|image-set|(repeating-)?(linear|radial|conic)-gradient)\(/i
/** Words of a background that are no colour. */
const LAYS = /^(none|repeat(-[xy])?|no-repeat|round|space|cover|contain|auto|center|top|right|bottom|left|scroll|fixed|local|text|(border|padding|content)-(box|area)|\/|[-+]?[\d.]+[a-z%]*|calc\(.*\))$/i
const DRAWN = /^(underline|overline|line-through|none)$/
/** Lines that people mostly say by a wider name, together with others: what that says when this is another way, or is not said any more. Null where it has to be said beside it. */
const WIDER = {
  'background-color': ['background', (value, next) => {
    if (isPaint(value)) return next ?? ''
    const words = wordsOf(value)
    const paints = words.filter((word) => !PICTURE.test(word) && !LAYS.test(word))
    if (next === null && !paints.length) return value
    // What stands behind a variable may as well be a place. Of several pictures only the last one has a colour.
    const isSure = paints.length === 1 && (next === null || !/^(var\(|[$@])/.test(paints[0])) && !words.some((word) => word.endsWith(','))
    return isSure ? words.flatMap((word) => (word === paints[0] ? (next ?? []) : [word])).join(' ') : null
  }],
  'background-image': ['background', (value, next) => {
    const words = wordsOf(value)
    if (next === null && !words.some((word) => PICTURE.test(word) || /^(var\(|[$@])/.test(word))) return value
    return words.length === 1 && (value === 'none' || !isPaint(value) || /^(var\(|[$@])/.test(value)) ? (next ?? '') : null
  }],
  'text-decoration-line': ['text-decoration', (value, next) => {
    const words = wordsOf(value)
    const at = words.findIndex((word) => DRAWN.test(word))
    if (next === null || (next === 'none' && at >= 0)) return next ?? ''
    return at < 0 ? null : words.with(at, next).join(' ')
  }],
}
/** What a line is where it is not to be anything. */
const NONE = { 'background-color': 'transparent', 'background-image': 'none', 'text-decoration-line': 'none' }

/**
 * Other values for lines of a rule. What it says in one line for several things at once is told apart only where it has to be.
 * @param {Map<string, string | null>} wanted by the names of CSS, null for what is not said any more
 * @returns {{ puts: Map<Said, string>, gone: Set<Said>, more: [string, string][] }}
 */
export function tell({ says }, wanted) {
  const [puts, gone, more] = [new Map(), new Set(), []]
  const last = (names) => says.findLast((one) => names.includes(one.name) && !gone.has(one))
  const boxes = new Map()
  for (const [name, value] of wanted) {
    const box = boxOf(name)
    if (box) for (const one of box === name ? BOXES[box] : [name]) boxes.set(box, (boxes.get(box) ?? new Map()).set(one, value))
    else {
      const own = last([name])
      const [wider, inside] = WIDER[name] ?? []
      const whole = wider ? last([wider]) : null
      const next = whole && (value === null || !(own && says.indexOf(own) > says.indexOf(whole))) ? inside(puts.get(whole) ?? whole.value, value) : null
      if (value === null) for (const one of says) if (one.name === name) gone.add(one)
      if (next !== null) next ? puts.set(whole, next) : gone.add(whole)
      else if (value === null) whole && more.push([name, NONE[name]])
      else if (own && !(whole && says.indexOf(whole) > says.indexOf(own))) puts.set(own, value)
      else more.push([name, value])
    }
  }
  for (const [box, next] of boxes) {
    const names = BOXES[box]
    const about = says.filter(({ name }) => name === box || names.includes(name) || LOGICAL[name]?.some((one) => names.includes(one)))
    const line = box.match(/^border-(width|style|color)$/)?.[1]
    const whole = line && last(['border'])
    // `border: 1px solid red` says it for all the sides.
    if (whole && !about.length && next.size === 4 && new Set(next.values()).size === 1) {
      const [value] = next.values()
      if (value === null) gone.add(whole)
      else puts.set(whole, lineWith(puts.get(whole) ?? whole.value, line, value))
      continue
    }
    const sides = [...next].filter(([, value]) => value !== null)
    /** What one side says for itself: `border-top: 1px solid red`. */
    const edges = line && !about.length ? [...next].map(([name, value]) => ({ side: name.split('-')[1], value })).map((one) => ({ ...one, own: last([`border-${one.side}`]) })) : []
    if (edges.length && edges.every(({ own }) => own)) {
      for (const { own, value } of edges) value === null ? gone.add(own) : puts.set(own, lineWith(puts.get(own) ?? own.value, line, value))
      continue
    }
    // Where all sides have the same edge, one that has none any more says so. Its kind and its colour go with it.
    if (whole && edges.length && edges.every(({ value }) => value === null)) {
      if (line === 'width') for (const { side, own } of edges) own ? gone.add(own) : more.push([`border-${side}`, 'none'])
      continue
    }
    // Each side has a line of its own, and nothing else speaks of it.
    const alone = new Map([...next.keys()].map((name) => [name, about.filter((one) => one.name === name)]))
    if (about.length && [...alone].every(([name, lines]) => lines.length && !about.some((one) => one.name !== name && says.indexOf(one) > says.indexOf(lines.at(-1)) && (one.name === box || LOGICAL[one.name]?.includes(name))))) {
      for (const [name, lines] of alone) next.get(name) === null ? lines.forEach((one) => gone.add(one)) : puts.set(lines.at(-1), next.get(name))
      continue
    }
    // Where all sides get something else, it does not matter what they had.
    const now = next.size === names.length ? {} : about.reduce((sum, one) => {
      const said = spread(one.name, one.value)
      return sum && said && { ...sum, ...said }
    }, {})
    if (!now) {
      more.push(...sides)
      continue
    }
    const all = { ...now, ...Object.fromEntries(next) }
    const values = names.map((name) => all[name] ?? null)
    const isWhole = values.every((value) => value !== null)
    const lines = isWhole ? [[box, box === 'gap' && values[0] !== values[1] ? values.join(' ') : gather(names.length === 2 ? [...values, ...values] : values)]] : names.flatMap((name) => (all[name] == null ? [] : [[name, all[name]]]))
    // The line that has said the most of it stays where it was.
    const stays = isWhole ? about.findLast(({ name }) => name === box) : null
    for (const one of about) if (one !== stays) gone.add(one)
    if (stays) puts.set(stays, lines[0][1])
    else more.push(...lines)
  }
  return { puts, gone, more }
}

/** The room before the first letter of a line. Nothing when something else stands there. */
const leadAt = (code, place) => code.slice(code.lastIndexOf('\n', place - 1) + 1, place).match(/^[ \t]*$/)?.[0]
/** How the code is set in: a rule in one line stays in one line. */
function setting(code, rule) {
  const lines = [...rule.says, ...rule.applies, ...rule.mixes]
  const inner = lines.map(({ from }) => leadAt(code, from)).find((gap) => gap !== undefined)
  const isFlat = inner === undefined && !code.slice(rule.open, rule.close).includes('\n') && lines.length > 0
  return { isFlat, lead: inner ?? `${leadAt(code, rule.start) ?? ''}${unitOf(code)}` }
}
/** One step to the right, as this file does it. */
const unitOf = (code) => code.match(/\{[^\S\n]*\r?\n([ \t]+)\S/)?.[1].replace(/^(\t).*$/, '$1') ?? '  '

/** A line that goes, together with the room that it took. */
function without(code, { from, to }) {
  const start = code.lastIndexOf('\n', from - 1) + 1
  const end = code.indexOf('\n', to)
  const isAlone = !code.slice(start, from).trim() && !(end < 0 ? code.slice(to) : code.slice(to, end)).trim()
  if (isAlone) return { start, end: end < 0 ? code.length : end + 1, text: '' }
  return { start: from, end: to + (code.slice(to).match(/^[ \t]+(?=\S)/)?.[0].length ?? 0), text: '' }
}

/** A rule that says nothing any more goes as a whole, and so does the empty line beside it. Null for one with something else in it, or with a remark about it. */
function withoutRule(code, rule, gone) {
  const inside = [...gone].reduce((text, { from, to }) => text.slice(0, from) + ' '.repeat(to - from) + text.slice(to), code).slice(rule.open + 1, rule.close)
  if (code[rule.open] !== '{' || !/^[\s;]*$/.test(inside) || /\*\/\s*$/.test(code.slice(0, rule.start))) return null
  const put = without(code, { from: rule.start, to: rule.close + 1 })
  const above = code.slice(0, put.start).match(/\n([ \t]*\r?\n)$/)?.[1].length ?? 0
  const below = above ? 0 : (code.slice(put.end).match(/^[ \t]*\r?\n/)?.[0].length ?? 0)
  return { ...put, start: put.start - above, end: put.end + below }
}

const isBorder = (name) => /^border-.*(width|style|color)$/.test(name)
/** Whether a line says something of what goes by this name. */
export function speaks(line, name) {
  const box = boxOf(name)
  if (line === name || (box && (boxOf(line) === box || LOGICAL[line]?.some((one) => boxOf(one) === box)))) return true
  return (line === 'background' && name === 'background-color') || (isBorder(name) && /^border(-(top|right|bottom|left))?$/.test(line))
}

const FOCUS = /:focus(-visible|-within)?(?![\w-])/
/** How a selector says the states of an element. */
const STATES = { hover: /:hover(?![\w-])/, active: /:active(?![\w-])/, focus: FOCUS, 'focus-visible': FOCUS, disabled: /:disabled(?![\w-])/ }
/** A change for a state in the words of a rule that is only about that state, `.link:hover`: there it goes without saying. */
function plainIn({ selectors }, key, util) {
  const state = key.slice(0, key.indexOf('/'))
  return selectors.some((one) => STATES[state]?.test(one)) ? [key.slice(state.length), util && util.replace(`${state}:`, '')] : [key, util]
}

/** @returns {Put[]} */
function changesIn(code, rule, changes) {
  const [asClasses, asLines] = [{}, new Map()]
  const isKin = (key) => (cls) => kinOf(classKey(cls)) === kinOf(key)
  for (const [asked, { css, util: cls = null }] of Object.entries(changes)) {
    const [key, util] = plainIn(rule, asked, cls)
    const names = Object.keys(css)
    const isAlways = key.startsWith('/')
    const applied = rule.applies.findLast(({ classes }) => tokens(classes).some(isKin(key)))
    const said = isAlways ? rule.says.findLast((one) => names.some((name) => speaks(one.name, name))) : undefined
    // A rule that is made of classes stays one, and so does what each of them is about.
    if ((applied && !(said && said.from > applied.from)) || (util && !said && rule.applies.length && !rule.says.length)) asClasses[key] = util
    else if (isAlways) for (const name of names) asLines.set(name, css[name])
    else throw new EditError('Для этого состояния здесь нет места.')
  }
  const puts = []
  const { puts: values, gone, more } = tell(rule, asLines)
  const last = rule.applies.findLast(({ classes }) => Object.keys(asClasses).some((key) => tokens(classes).some(isKin(key)))) ?? rule.applies.at(-1)
  if (last && Object.keys(asClasses).length) {
    const [, classes, important = ''] = last.classes.match(/^([^]*?)(\s*!important)?$/)
    const next = changeClasses(classes, asClasses)
    if (!next) gone.add(last)
    else if (next !== tokens(classes).join(' ')) puts.push({ start: last.start, end: last.end, text: next + important })
  }
  for (const [one, value] of values) if (!gone.has(one) && value !== one.value) puts.push({ start: one.start, end: one.end, text: value })
  const statements = [...rule.says, ...rule.applies].sort((a, b) => a.from - b.from)
  // What takes the place of something else stands there too, but never before what others bring along: that would win.
  const instead = statements.findLast((one) => gone.has(one)) ?? statements.at(-1)
  const place = rule.mixes.findLast(({ from }) => !instead || from > instead.from) ?? instead
  const whole = gone.size && gone.size === statements.length && !more.length && withoutRule(code, rule, gone)
  if (whole) return [whole]
  for (const one of gone) if (one !== place || !more.length) puts.push(without(code, one))
  if (!more.length) return puts
  const { isFlat, lead } = setting(code, rule)
  const gap = isFlat ? ' ' : `\n${lead}`
  const text = more.map(([name, value]) => `${name}: ${value};`).join(gap)
  if (gone.has(place)) puts.push({ start: place.from, end: place.to, text })
  else if (place) puts.push({ start: place.to, end: place.to, text: `${code[place.to - 1] === ';' ? '' : ';'}${gap}${text}` })
  else if (code.slice(rule.open + 1, rule.close).trim()) puts.push({ start: rule.open + 1, end: rule.open + 1, text: gap + text })
  else puts.push({ start: rule.open + 1, end: rule.close, text: `${gap}${text}\n${lead.slice(unitOf(code).length)}` })
  return puts
}

const isIn = ({ css, start }, place) => place >= start && place <= start + css.length

/** A rule as text, with the conditions around it. */
function written({ selector, at }, says, unit) {
  const heads = [...at, selector.replaceAll(', ', ',\n')]
  return [
    ...heads.map((head, i) => `${head.replace(/^/gm, unit.repeat(i))} {`),
    ...says.map(([name, value]) => `${unit.repeat(heads.length)}${name}: ${value};`),
    ...heads.map((_, i) => `${unit.repeat(heads.length - 1 - i)}}`),
  ].join('\n')
}

/** Styles for a component that has none yet. They stand at the end of its file, and are set in like its script, or the way that such files usually are. */
function newStyles(file, code, rule, says) {
  const isVue = /\.vue$/i.test(file)
  const unit = code.match(/^(\t| {2,8})\S/m)?.[1] ?? '  '
  const lead = code.match(/<script\b[^>]*>\r?\n([ \t]*)\S/)?.[1] ?? (isVue ? '' : unit)
  const place = code.trimEnd().length
  return [{ start: place, end: code.length, text: `${place ? '\n\n' : ''}<style${isVue ? ' scoped' : ''}>\n${written(rule, says, unit).replace(/^/gm, lead)}\n</style>\n` }]
}

/** The block of a sheet that has rules for some windows, `@media (max-width: 600px) { … }`, and nothing else around them: the last one that comes after a place. */
const blockFor = (code, rules, at, sheet, from) => rules.findLast(({ at: its, top }) => String(its) === String(at) && isIn(sheet, top.end) && top.start >= from && code.slice(top.start, top.end).replace(/\s+/g, ' ').startsWith(at[0]))?.top

/** Where something begins with the remarks that stand right above it. */
const withRemarks = (code, from, start) => start - (code.slice(from, start).match(/(?:^[ \t]*(?:\/\*(?:(?!\*\/)[^])*\*\/[ \t]*|\/\/[^\n]*)\r?\n)+[ \t]*(?![^])/m)?.[0].trimStart().length ?? 0)

/** A rule that the sheet does not have yet. It stands after the one that it is like, so that it wins over it, or before the one that is to win over it. */
function newRule(file, sheets, code, rules, { selector, at = [], after, before, sheet: which, changes }) {
  const { more } = tell({ says: [] }, new Map(Object.values(changes).flatMap(({ css }) => Object.entries(css).filter(([, value]) => value !== null))))
  if (!more.length) return []
  const isThere = (rule) => [undefined, rule.sheet].includes(which)
  const next = before === undefined ? null : rules.find((rule) => selectorOf(rule) === before && isThere(rule))?.top
  const like = rules.findLast((rule) => isThere(rule) && (next ? rule.top.end <= next.start : selectorOf(rule) === after))?.top
  // Styles whose classes have other names on the page are no place for one that the code calls by its own.
  if (!after && isSfc(file) && !roomIn(file, code)) return newStyles(file, code, { selector, at }, more)
  const sheet = which === undefined ? sheets.findLast((one) => !(like ?? next) || isIn(one, (like ?? next).end)) : sheets[which]
  if (!sheet) throw new EditError('Этого места в файле стилей больше нет.')
  const isEmpty = !sheet.css.trim()
  const last = rules.findLast(({ top }) => isIn(sheet, top.end))?.top
  const place = like?.end ?? (next && withRemarks(code, sheet.start, next.start)) ?? sheet.start + sheet.css.trimEnd().length
  const near = like ?? next ?? last
  // In the file of a component all of its styles may stand further to the right.
  const lead = near ? (leadAt(code, near.start) ?? '') : ''
  const step = unitOf(code)
  const unit = lead && step.startsWith(lead) && step !== lead ? step.slice(lead.length) : step
  // At the end means behind all that the sheet has, and not in a block with the same condition further up.
  const block = at.length === 1 && !next ? blockFor(code, rules, at, sheet, like?.end ?? last?.start) : null
  if (block) {
    const end = code.slice(0, block.end - 1).trimEnd().length
    const [isFlat, inner] = [!code.slice(end, block.end - 1).includes('\n'), (leadAt(code, block.start) ?? '') + unit]
    return [{ start: end, end, text: isFlat ? ` ${written({ selector, at: [] }, more, '').replace(/\n/g, ' ')}` : `\n\n${written({ selector, at: [] }, more, unit).replace(/^/gm, inner)}` }]
  }
  if (next && !like) return [{ start: place, end: place, text: `${written({ selector, at }, more, unit).replace(/^/gm, lead).slice(lead.length)}\n\n${lead}` }]
  return [{ start: place, end: place, text: `${isEmpty ? (sheet.start ? '\n' : '') : '\n\n'}${written({ selector, at }, more, unit).replace(/^/gm, lead)}${/^\r?\n/.test(code.slice(place)) ? '' : '\n'}` }]
}

/** What stands between quotes in the code goes by its rules: one line has no other lines in it, and some signs have a slash before them. */
function quoted(put, sheets) {
  const { quote } = sheets.find((one) => isIn(one, put.start)) ?? {}
  if (!quote) return put
  const text = put.text.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`)
  return { ...put, text: quote === '`' ? text.replaceAll('${', '\\${') : text.replace(/\s*\n\s*/g, (gap, at) => (at ? ' ' : put.start === sheets.find((one) => isIn(one, put.start)).start ? '' : ' ')).trimEnd() }
}

/**
 * What to write where for another look of what a rule is about.
 * @param {{ selector: string, at?: string[], nth?: number, made?: boolean, after?: string, before?: string, sheet?: number, changes: Record<string, { css: Record<string, string | null>, util?: string | null }> }} edit
 *   `changes` go by the properties of the editor, `/radius`: each says what it is in CSS, and the class that Tailwind has for it. With `made` the rule may have to be written first,
 *   behind the one that `after` names, or right before the first one that `before` does. In a file with several sheets `sheet` tells which of them, and `nth` counts in that one
 * @returns {Put[]}
 */
export function putsFor(file, code, edit) {
  const rules = rulesIn(file, code)
  const rule = ruleAt(rules, edit)
  if (!rule && !edit.made) throw new EditError('Этого места в файле стилей больше нет.')
  const sheets = sheetsIn(file, code)
  return (rule ? changesIn(code, rule, edit.changes) : newRule(file, sheets, code, rules, edit)).map((put) => quoted(put, sheets)).sort((a, b) => a.start - b.start)
}
export const putAll = (code, puts) => puts.toSorted((a, b) => b.start - a.start || b.end - a.end).reduce((text, { start, end, text: next }) => text.slice(0, start) + next + text.slice(end), code)
export const setRule = (file, code, edit) => putAll(code, putsFor(file, code, edit))
