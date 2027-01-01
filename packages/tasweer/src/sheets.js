// What the stylesheets of a project say of its looks: every rule with its place, and how another look is written into one.
import { isAstro } from './astrofile.js'
import { changeClasses, classKey, kinOf, tokens } from './classes.js'
import { EditError } from './errors.js'
import { isSfc } from './nodes.js'

/**
 * @typedef {{ start: number, end: number, text: string }} Put what takes the place of a piece of the code
 * @typedef {{ name: string, value: string, important: boolean, start: number, end: number, from: number, to: number }} Said a line of a rule: `start` and `end` are those of its value
 * @typedef {{ classes: string, start: number, end: number, from: number, to: number }} Applied classes that Tailwind puts there
 * @typedef {{ selectors: string[], at: string[], start: number, open: number, close: number, line: number, says: Said[], applies: Applied[], mixes: { from: number, to: number }[], inner: number | null, top: { start: number, end: number }, around?: string[], low?: { start: number, end: number }, sheet: number }} Rule
 *   `at` are the conditions around it, and `around` them with the layers, if it is in any: `low` is then all that it stands in inside of the last one. `mixes` the places where it takes in lines of others, `inner` is where the first rule in it begins, `top` all that it stands in, and `sheet` which one of its file it is in
 */

const REMARK = /("(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*')|\/\*[^]*?\*\/|(?<=^|[\s;{}])\/\/[^\n]*/g
/** The same text without its comments, so that everything in it stays where it was. In plain CSS two slashes begin none. */
export const silent = (css, isPlain) => css.replace(REMARK, (all, words) => (words !== undefined || (isPlain && all.startsWith('//')) ? all : all.replace(/[^\n]/g, ' ')))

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
/** What a rule in another one is about. Where it names that several times, each time may be another one of a list. */
const within = (outer, own) =>
  !outer.length ? own : own.flatMap((one) => {
    const [first, ...parts] = (one.includes('&') ? one : `& ${one}`).split('&')
    return parts.reduce((all, part) => all.flatMap((text) => outer.map((around) => text + around + part)), [first])
  })

const CONDITION = /^@(media|supports|container)\b/
const isLayer = (head) => /^@layer\b/.test(head)
/** The layer that a rule is in, in words. */
const layersOf = ({ around = [] }) => around.filter(isLayer).join()
const SAYS = /^(\s*)((?:--)?[a-z_-][\w-]*)(\s*:\s*)([^]+?)\s*$/i
const APPLY = /^(\s*)@apply(\s+)([^]+?)\s*$/
/** A line of Sass or Less that brings others along: `@include round(8px)`, `.round(8px)`, `@styles()`. */
const MIXES = /^\s*(@include\b|[.#][\w-]|@[\w-]+\s*\(\s*\))/

function read(css, isPlain, offset, lineAt) {
  const text = silent(css, isPlain)
  /** @type {Rule[]} */
  const rules = []
  const stack = []
  let at = { selectors: [], conditions: [], around: [], rule: null, top: null, low: null, isOdd: false }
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
      const isOdd = at.isOdd || !(utility || isCondition || isPlainRule || isLayer(head))
      const conditions = isCondition ? [...at.conditions, head] : at.conditions
      const around = isCondition || isLayer(head) ? [...at.around, head] : at.around
      const low = isLayer(head) ? null : (at.low ?? { start, end: 0 })
      const rule = !isOdd && selectors.length ? { selectors, at: conditions, ...(around.some(isLayer) && { around, low }), start, open: offset + i, close: 0, line: lineAt(start), says: [], applies: [], mixes: [], inner: null, top } : null
      if (rule) rules.push(rule)
      at = { selectors, conditions, around, rule, top, low, isOdd }
      from = i + 1
    } else if (text[i] === '}' && stack.length) {
      say(i)
      if (at.rule) at.rule.close = offset + i
      at.top.end = offset + i + 1
      if (at.low) at.low.end = at.top.end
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
  if (/\.vue$/i.test(file)) {
    const [isByName, name] = said.match(/\smodule\b(?:\s*=\s*["']?([^\s"'>]+))?/) ?? []
    return isByName ? { isByName: true, called: name ?? '$style' } : /\sscoped\b/.test(said) ? {} : { isOpen: true }
  }
  // One that is `is:inline` comes to the page as it is, and nobody makes it one of this component alone.
  return isAstro(file) && /\sis:(global|inline)\b/.test(said) ? { isOpen: true } : {}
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
/** Each `<style>` in some markup. One that takes all of its styles from another file or from the code, `set:html={css}`, has no place for any of its own. */
const besideIn = (code, more) => [...code.matchAll(BESIDE)].flatMap(({ 0: all, 2: said, 3: css, index }) => (css === undefined || /\s(src\s*=|set:(html|text)\b)/.test(said) ? [] : { css, start: index + '<style'.length + said.length + 1, ...more(said) }))
/**
 * The sheets that a file has: it is one, or it is a component with its own styles beside its markup, or between quotes in its class.
 * @returns {{ css: string, start: number, isPlain: boolean, quote?: string, isOpen?: boolean, isByName?: boolean, called?: string, isLined?: boolean }[]} `isOpen` for styles in a component that
 *   are for all of the site, `isByName` for those whose classes only its code knows by their names, where `called` is what it calls all of them, `$style`, and `isLined` for those that go by their lines and have no braces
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
 * @returns {{ sheet: number, isOpen?: true, isByName?: true } | { isNone: true } | null} null when it has no styles yet and gets some with the rule, and `isNone` when there is no place for any
 */
export function roomIn(file, code) {
  const all = sheetsIn(file, code).map((one, sheet) => ({ ...one, sheet }))
  const free = all.filter((one) => !one.isLined)
  const own = free.findLast((one) => !one.isOpen && !one.isByName) ?? free.findLast((one) => one.isByName) ?? free.at(-1)
  if (own) return { sheet: own.sheet, ...(own.isOpen && { isOpen: true }), ...(own.isByName && { isByName: true }) }
  // Svelte has room for no more than one.
  return all.some((one) => one.isLined) && /\.svelte$/i.test(file) ? { isNone: true } : null
}
/** What the code says between quotes: some signs have a slash before them there. */
const unquoted = (text) => text.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r?\n)|([^]))/gi, (_, a, b, c, gap, sign) => (gap ? '' : sign ? ({ n: '\n', t: '\t', r: '\r' }[sign] ?? sign) : String.fromCodePoint(Number.parseInt(a ?? b ?? c, 16))))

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
  const rules = sheetsIn(file, code).flatMap(({ css, isPlain, start, quote }, sheet) =>
    read(css, isPlain, start, lineAt).map((rule) => ({ ...rule, sheet, ...(quote && { selectors: rule.selectors.map(unquoted), says: rule.says.map((one) => ({ ...one, value: unquoted(one.value) })) }) }))
  )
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
/**
 * Whether a sheet takes lines from the rules about these names, `.card`: by `@extend` of Sass, as a mixin of Less, or by `composes` in a CSS module. It needs them to be there, even when they say nothing.
 * @param {string[]} names
 */
export const takesFrom = ({ css, isPlain }, names) =>
  names.some((said) => {
    const [name, word] = [`${said.replace('.', '\\.')}(?![\\w-])`, `${said.slice(1)}(?![\\w-])`]
    const mixed = `(?:^|[;{}])\\s*(?:[.#][\\w-]+\\s*>?\\s*)*${name}\\s*(?:\\([^{}]*\\))?\\s*(?:!important\\s*)?;`
    return new RegExp(`@extend\\s[^;{}]*${name}|:extend\\([^)]*${name}|\\bcomposes\\s*:[^;{}]*(?<![\\w-])${word}|${mixed}`).test(silent(css, isPlain))
  })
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
/** The rules of a file the way the editor hears of them. @returns {import('./pieces.js').SheetRule[]} */
export function toldIn(file, code) {
  const met = new Map()
  const sheets = /\.vue$/i.test(file) ? sheetsIn(file, code) : []
  return rulesIn(file, code).map((rule) => {
    const selector = selectorOf(rule)
    const key = [selector, ...rule.at].join('\n')
    met.set(key, (met.get(key) ?? -1) + 1)
    return { file, ...(rule.sheet && { sheet: rule.sheet }), ...(sheets[rule.sheet ?? 0]?.isByName && { isByName: true }), line: rule.line, selector, at: rule.at, ...(rule.around && { around: rule.around }), nth: met.get(key), says: rule.says.map(({ name, value, important }) => [name, value, ...(important ? [true] : [])]), applies: rule.applies.map(({ classes }) => classes.replace(/\s*!important$/, '')).join(' ') }
  })
}
/** Whether the code of the component works out what a rule says of these lines: `color: v-bind(tone)`. */
export const isBound = ({ says }, names) => says.some((one) => /\bv-bind\(/.test(one.value) && names.some((name) => speaks(one.name, name)))
/** All that a rule says, in its own words. */
export const wordsIn = ({ says, applies }) => [...says.map(({ name, value }) => `${name}: ${value}`), ...applies.map(({ classes }) => classes)].join('; ')
/**
 * One of the rules by what it is about. There may be several with the same words, and `nth` tells which. Somebody may have put one more before it since then, so with `had` it is the one that says that,
 * if there is only one of the kind. With null for it there has been none yet.
 */
export function ruleAt(rules, { nth = 0, had, ...wanted }) {
  if (had === null) return undefined
  const alike = alikeIn(rules, wanted)
  const same = had === undefined || (alike[nth] && wordsIn(alike[nth]) === had) ? [] : alike.filter((rule) => wordsIn(rule) === had)
  return same.length === 1 ? same[0] : alike[nth]
}

const SIDES = ['top', 'right', 'bottom', 'left']
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
const KINDS = ['width', 'style', 'color']
/** What one line may say of several things at once, in the order that it says them. */
const BOXES = {
  padding: SIDES.map((side) => `padding-${side}`),
  margin: SIDES.map((side) => `margin-${side}`),
  inset: SIDES,
  gap: ['row-gap', 'column-gap'],
  ...Object.fromEntries(['items', 'content', 'self'].map((what) => [`place-${what}`, [`align-${what}`, `justify-${what}`]])),
  'border-radius': CORNERS.map((corner) => `border-${corner}-radius`),
  ...Object.fromEntries(KINDS.map((what) => [`border-${what}`, SIDES.map((side) => `border-${side}-${what}`)])),
  overflow: ['overflow-x', 'overflow-y'],
}
/** The same sides by the way that a text goes, and by older names. */
const flowing = (left, right) => {
  const flow = { inline: [left, right], block: ['top', 'bottom'], 'inline-start': [left], 'inline-end': [right], 'block-start': ['top'], 'block-end': ['bottom'] }
  const logical = Object.fromEntries([
    ...Object.entries(flow).flatMap(([way, sides]) => [
      [`inset-${way}`, sides], ...['padding', 'margin'].map((box) => [`${box}-${way}`, sides.map((side) => `${box}-${side}`)]), ...KINDS.map((what) => [`border-${way}-${what}`, sides.map((side) => `border-${side}-${what}`)]),
    ]),
    ...[['start-start', `top-${left}`], ['start-end', `top-${right}`], ['end-end', `bottom-${right}`], ['end-start', `bottom-${left}`]].map(([corner, its]) => [`border-${corner}-radius`, [`border-${its}-radius`]]),
    ['grid-gap', ['row-gap', 'column-gap']], ['grid-row-gap', ['row-gap']], ['grid-column-gap', ['column-gap']],
  ])
  /** Lines that say of a line around how wide it is, of what kind and in what colour, with the sides that they say it for. */
  const edges = { border: SIDES, ...Object.fromEntries([...SIDES.map((side) => [side, [side]]), ...Object.entries(flow)].map(([way, sides]) => [`border-${way}`, sides])) }
  return { logical, edges }
}
/** A text goes from the left to the right, or the other way. */
const [LTR, RTL] = [flowing('left', 'right'), flowing('right', 'left')]
const boxOf = (name) => Object.keys(BOXES).find((box) => box === name || BOXES[box].includes(name)) ?? null
/** What a line says of a box: the names of those of its sides that it is about. */
function sidesIn(line, box, { logical, edges } = LTR) {
  if (line === box) return BOXES[box]
  const [, what] = box.match(/^border-(width|style|color)$/) ?? []
  const names = what && edges[line] ? edges[line].map((side) => `border-${side}-${what}`) : (logical[line] ?? [line])
  return names.filter((name) => BOXES[box].includes(name))
}

/** Words that send on to somebody else. */
const GIVEN = /^(inherit|initial|unset|revert|revert-layer)$/i
/** The value for each of the sides. Null when nobody can tell without the page. */
function spread(name, value, { logical } = LTR) {
  const names = BOXES[name] ?? logical[name] ?? [name]
  const words = wordsOf(value)
  if (names.length > 1 && (words.length > names.length || words.some((word) => GIVEN.test(word) || /^[*/%+]|[*/+-]$/.test(word)) || (words.length === 1 && /var\(|[$@#]/.test(value)))) return null
  const [first, second = first, third = first, fourth = second] = words
  return Object.fromEntries(names.map((one, i) => [one, [first, second, third, fourth][i]]))
}
/** The other way round. Two of them are said like four of which each comes twice. */
function gather(values) {
  const [top, right = top, bottom = top, left = right] = values
  return (left !== right ? [top, right, bottom, left] : bottom !== top ? [top, right, bottom] : right !== top ? [top, right] : [top]).join(' ')
}

const WORDS = {
  width: /^([-+]?[\d.]+[a-z]*|thin|medium|thick|(calc|min|max|clamp)\(.*\))$/i,
  style: /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/i,
  color: /^(#[\da-f]+|[a-z]+|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\))$/i,
}
/**
 * A line around says how wide it is, of what kind and in what colour: the same with one of them changed. Without its colour it still is one, and without the others it is none.
 * Null when nobody can tell which word says it.
 */
function lineWith(value, what, next) {
  if (next === null && what !== 'color') return ''
  const words = /^none$/i.test(value) ? [] : wordsOf(value)
  if (GIVEN.test(value) || (!words.length && what === 'color')) return null
  const kinds = words.map((word) => KINDS.find((kind) => WORDS[kind].test(word)) ?? null)
  // Of three words the one that nobody knows is the one that is missing.
  const missing = KINDS.filter((kind) => !kinds.includes(kind))
  if (words.length === 3 && missing.length === 1 && kinds.includes(null)) kinds[kinds.indexOf(null)] = missing[0]
  const at = kinds.indexOf(what)
  if (at >= 0) return (next === null ? words.toSpliced(at, 1) : words.with(at, next)).join(' ')
  if (kinds.includes(null)) return null
  const have = { ...Object.fromEntries(words.map((word, i) => [kinds[i], word])), [what]: next }
  return [have.width, have.style ?? (words.length && next === null ? null : 'solid'), have.color].filter(Boolean).join(' ')
}

/** A background that is a colour and nothing else. */
const isPaint = (value) => wordsOf(value).length === 1 && !PICTURE.test(value)
const PICTURE = /^(url|image|image-set|(repeating-)?(linear|radial|conic)-gradient)\(/i
/** Words of a background that are no colour. */
const LAYS = /^(none|repeat(-[xy])?|no-repeat|round|space|cover|contain|auto|center|top|right|bottom|left|scroll|fixed|local|text|(border|padding|content)-(box|area)|\/|[-+]?[\d.]+[a-z%]*|calc\(.*\))$/i
const DRAWN = /^(underline|overline|line-through|none)$/
/** Wider lines that say a thing together with others, or in other words. */
const ALSO = {
  ...Object.fromEntries(['font-size', 'font-weight', 'font-style', 'font-family', 'line-height'].map((name) => [name, ['font']])),
  'background-color': ['background'], 'background-image': ['background'], 'background-position': ['background'], 'text-decoration-line': ['text-decoration'],
  'flex-direction': ['flex-flow'], 'flex-wrap': ['flex-flow'], 'flex-grow': ['flex'], 'flex-shrink': ['flex'], 'flex-basis': ['flex'], 'grid-template-columns': ['grid-template', 'grid'], 'grid-column': ['grid-area'],
  ...Object.fromEntries(['', 'min-', 'max-'].flatMap((limit) => [[`${limit}width`, [`${limit}inline-size`]], [`${limit}height`, [`${limit}block-size`]]])),
}
/** And those that say only a part of it. */
const PARTS = { flex: ['flex-grow', 'flex-shrink', 'flex-basis'], 'grid-column': ['grid-column-start', 'grid-column-end'], 'background-position': ['background-position-x', 'background-position-y'] }
/** What such a wider line says when the thing is another way, or is not said any more. Null where it has to be said beside it. */
const WIDER = {
  'background-color': (value, next) => {
    if (isPaint(value)) return next ?? ''
    const words = wordsOf(value)
    const paints = words.filter((word) => !PICTURE.test(word) && !LAYS.test(word))
    if (next === null && !paints.length) return value
    // What stands behind a variable may as well be a place. Of several pictures only the last one has a colour.
    const isSure = paints.length === 1 && (next === null || !/^(var\(|[$@])/.test(paints[0])) && !words.some((word) => word.endsWith(','))
    return isSure ? words.flatMap((word) => (word === paints[0] ? (next ?? []) : [word])).join(' ') : null
  },
  'background-image': (value, next) => {
    const words = wordsOf(value)
    if (next === null || next === 'none') {
      if (!words.some((word) => PICTURE.test(word) || /^(var\(|[$@])/.test(word))) return value
      // Where a picture lies means nothing without it, but how far a background goes does for a colour as well.
      const rest = words.filter((word) => !PICTURE.test(word) && !LAYS.test(word.replace(/,$/, '')))
      if (rest.length < 2 && !words.some((word) => /^(var\(|[$@])|^(text|(border|padding|content)-(box|area)),?$/i.test(word))) return rest[0] ?? next ?? ''
    }
    return words.length === 1 && (value === 'none' || !isPaint(value) || /^(var\(|[$@])/.test(value)) ? (next ?? '') : null
  },
  'text-decoration-line': (value, next) => {
    const words = wordsOf(value)
    const at = words.findIndex((word) => DRAWN.test(word))
    if (next === null || (next === 'none' && at >= 0)) return next ?? ''
    return at < 0 ? null : words.with(at, next).join(' ')
  },
  ...Object.fromEntries(Object.keys(ALSO).filter((name) => /width|height$/.test(name) && name !== 'line-height').map((name) => [name, (_, next) => next ?? ''])),
}
/** What a line is where it is not to be anything. */
const NONE = { 'background-color': 'transparent', 'background-image': 'none', 'text-decoration-line': 'none' }

/**
 * Other values for lines of a rule. What it says in one line for several things at once is told apart only where it has to be.
 * @param {Map<string, string | null>} wanted by the names of CSS, null for what is not said any more
 * @param {{ turned?: Set<string>, strong?: Set<string> }} [marks] those of them that are meant for a text from the right to the left, and those that are important
 * @returns {{ puts: Map<Said, string>, gone: Set<Said>, more: [string, string][] }}
 */
export function tell({ says }, wanted, { turned = new Set(), strong = new Set() } = {}) {
  const [puts, gone, more] = [new Map(), new Set(), []]
  /** The one of several lines that counts in the end. */
  const deciding = (some) => some.findLast(({ important }) => important) ?? some.at(-1) ?? null
  /** One more line, as strong as the one that it is to win over. */
  const add = (name, value, over) => more.push([name, over?.important || isStrong(name) ? `${value} !important` : value])
  const isStrong = (name) => strong.has(name) || Boolean(BOXES[name]?.some((one) => strong.has(one)))
  const boxes = new Map()
  // A colour takes the place of a picture that goes.
  const isNoPicture = ([name, value]) => name === 'background-image' && value === 'none'
  for (const [name, value] of [...wanted].toSorted((a, b) => Number(isNoPicture(b)) - Number(isNoPicture(a)))) {
    const box = boxOf(name)
    if (box) {
      for (const one of box === name ? BOXES[box] : [name]) boxes.set(box, (boxes.get(box) ?? new Map()).set(one, value))
      continue
    }
    for (const one of says) if (PARTS[name]?.includes(one.name)) gone.add(one)
    const its = says.filter((one) => one.name === name)
    const wides = says.filter((one) => ALSO[name]?.includes(one.name) && !gone.has(one))
    const wide = deciding(wides)
    const line = deciding(says.filter((one) => one === wide || its.includes(one)))
    const isHid = line === wide
    const without = (one, value) => WIDER[name]?.(puts.get(one) ?? one.value, value) ?? null
    const next = wide && (value === null || isHid) ? without(wide, value) : null
    if (value === null || (isHid && next === null)) for (const one of its) gone.add(one)
    if (next !== null) next ? puts.set(wide, next) : gone.add(wide)
    else if (value === null) wide && NONE[name] && add(name, NONE[name], wide)
    else if (isHid) add(name, value, wide)
    else puts.set(line, value)
    // What older browsers are told before it would be all that is left: `background: red; background: linear-gradient(…)`.
    for (const one of value === null && next !== null ? wides.filter((one) => one !== wide) : []) {
      const rest = without(one, null)
      rest ? puts.set(one, rest) : gone.add(one)
    }
  }
  for (const [box, asked] of boxes) {
    const names = BOXES[box]
    const flow = names.some((name) => turned.has(name)) ? RTL : LTR
    const [, what] = box.match(/^border-(width|style|color)$/) ?? []
    const about = says.filter((one) => !gone.has(one) && sidesIn(one.name, box, flow).length)
    const from = new Map(names.map((name) => [name, deciding(about.filter((one) => sidesIn(one.name, box, flow).includes(name)))]))
    const isAll = asked.size === names.length
    const left = new Map(asked)
    /** What a line says for several sides is changed in it, as long as that is right for each of them that has it from there. */
    const inPlace = (line, make) => {
      const its = names.filter((name) => from.get(name) === line)
      if (!its.some((name) => left.has(name))) return
      const said = make(its)
      if (said === null) return
      said ? puts.set(line, said) : gone.add(line)
      for (const name of its) left.delete(name)
    }
    const lines = new Set([...from.values()].filter(Boolean))
    const isEdge = (line) => line !== null && line.name in flow.edges
    for (const line of lines)
      if (isEdge(line)) {
        inPlace(line, (its) => {
          const values = new Set(its.map((name) => left.get(name)))
          return values.size > 1 || values.has(undefined) ? null : lineWith(puts.get(line) ?? line.value, what, left.get(its[0]))
        })
      } else if (!isAll && flow.logical[line.name]) {
        inPlace(line, (its) => {
          const [old, sides] = [spread(line.name, line.value, flow), flow.logical[line.name]]
          const all = sides.map((name) => (left.has(name) ? left.get(name) : its.includes(name) ? old?.[name] : left.get(its[0])))
          if (all.includes(undefined)) return null
          if (!all.includes(null)) return gather(all)
          for (const [i, name] of sides.entries()) if (all[i] !== null && its.includes(name)) add(name, all[i], line)
          return ''
        })
      }
    // One side is another way than the rest of the line that it is in.
    const isOther = (line) => isEdge(line) || (!isAll && line !== null && line.name in flow.logical)
    const apart = [...left].filter(([name]) => isOther(from.get(name)))
    const values = apart.map(([, value]) => value)
    const isWhole = apart.length === names.length
    for (const [name] of apart) {
      left.delete(name)
      for (const one of about) if (one.name === name) gone.add(one)
    }
    if (isWhole && !values.includes(null)) add(box, gather(values), deciding([...lines]))
    else if (isWhole && what === 'color' && values.every((value) => value === null)) add(box, 'currentcolor', deciding([...lines]))
    else for (const [name, value] of apart) value !== null ? add(name, value, from.get(name)) : what === 'width' && add(name.replace('-width', ''), 'none', from.get(name))
    if (!left.size) continue

    const rest = about.filter((one) => !isOther(one) && !gone.has(one))
    const live = [...lines].filter((line) => rest.includes(line))
    const now = Object.fromEntries(names.filter((name) => live.includes(from.get(name))).map((name) => [name, spread(from.get(name).name, from.get(name).value, flow)?.[name] ?? null]))
    const isKnown = isAll || (!Object.values(now).includes(null) && new Set(live.map(({ important }) => important)).size < 2)
    // Where each side has a line of its own, or nobody can tell what the others have, only these sides are said anew.
    const isApart = !isKnown || [...left.keys()].every((name) => from.get(name)?.name === name)
    if (!isApart) {
      // The line that has said the most of it stays where it was. For a side that somebody else says it does not matter what stands there.
      const whole = rest.findLast(({ name }) => name === box)
      const had = whole ? spread(box, whole.value) : null
      const all = names.map((name) => (asked.has(name) ? asked.get(name) : (now[name] ?? had?.[name])) ?? null)
      const isSaid = !all.includes(null)
      const stays = isSaid && whole && (whole.important || !live.some(({ important }) => important)) ? whole : null
      const isOne = stays || (isSaid && names.every((name) => left.has(name) || name in now))
      for (const one of rest) if (one !== stays && (isOne || !names.includes(one.name))) gone.add(one)
      if (stays) puts.set(stays, gather(all))
      else if (isOne) add(box, gather(all), deciding(live))
      if (isOne) continue
    }
    for (const name of isApart ? left.keys() : names.filter((name) => left.has(name) || name in now)) {
      const [line, value] = [from.get(name), left.has(name) ? left.get(name) : now[name]]
      if (value !== null && line?.name === name) puts.set(line, value)
      else {
        for (const one of rest) if (one.name === name) gone.add(one)
        if (value !== null) add(name, value, line)
      }
    }
  }
  for (const [line, value] of puts) if (!line.important && [...strong].some((name) => speaks(line.name, name))) puts.set(line, `${value} !important`)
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

/** Whether a line says something of what goes by this name. */
export function speaks(line, name) {
  const box = boxOf(name)
  return line === name || Boolean(ALSO[name]?.includes(line) || PARTS[name]?.includes(line)) || (box !== null && sidesIn(line, box).length > 0)
}
/** What is to be known of the lines of a change: which are about the left or the right of a text that goes the other way, and which have to win over an important one. */
export function marksOf(changes) {
  const marked = (mark) => new Set(Object.values(changes).flatMap((one) => (one[mark] ? Object.keys(one.css) : [])))
  return { turned: marked('isTurned'), strong: marked('isImportant') }
}

const isKin = (key) => (cls) => kinOf(classKey(cls)) === kinOf(key)
/** Whether a rule says a property of the editor already, by these names in CSS or by a class. */
export const tells = ({ says, applies }, key, names) => says.some((one) => names.some((name) => speaks(one.name, name))) || applies.some(({ classes }) => tokens(classes).some(isKin(key)))

const FOCUS = /:focus(-visible|-within)?(?![\w-])/
/** How a selector says the states of an element. */
const STATES = { hover: /:hover(?![\w-])/, active: /:active(?![\w-])/, focus: FOCUS, 'focus-visible': FOCUS, disabled: /:disabled(?![\w-])/ }
/** A change for a state in the words of a rule that is only about that state, `.link:hover`: there it goes without saying. */
function plainIn({ selectors }, key, util) {
  const state = key.slice(0, key.indexOf('/'))
  return selectors.some((one) => STATES[state]?.test(one)) ? [key.slice(state.length), util && util.replace(`${state}:`, '')] : [key, util]
}

/** How long the remarks are that stand behind a line. */
const remarkAt = (code, place) => code.slice(place).match(/^(?:[^\S\n]*(?:\/\*(?:(?!\*\/)[^\n])*\*\/|\/\/[^\r\n]*))*/)[0].length
/** More at some place. The line before it may not have ended yet, and then it ends where `open` is. */
const behind = (open, place, text) => (open === null || open === place ? [{ start: place, end: place, text: (open === null ? '' : ';') + text }] : [{ start: open, end: open, text: ';' }, { start: place, end: place, text }])

/** @returns {Put[]} */
function changesIn(code, rule, { changes, isTaken }) {
  const [asClasses, asLines] = [{}, new Map()]
  for (const [asked, { css, util: cls = null }] of Object.entries(changes)) {
    const [key, util] = plainIn(rule, asked, cls)
    const names = Object.keys(css)
    const isAlways = key.startsWith('/')
    const applied = rule.applies.findLast(({ classes }) => tokens(classes).some(isKin(key)))
    const said = isAlways ? rule.says.findLast((one) => names.some((name) => speaks(one.name, name))) : undefined
    // A rule that is made of classes stays one, and so does what each of them is about.
    if ((applied && !(said && said.from > applied.from)) || (util && !said && rule.applies.length && !rule.says.length)) asClasses[key] = util
    else if (isAlways) for (const name of names) asLines.delete(name), asLines.set(name, css[name])
    else throw new EditError('Для этого состояния здесь нет места.')
  }
  const puts = []
  const { puts: values, gone, more } = tell(rule, asLines, marksOf(changes))
  const last = rule.applies.findLast(({ classes }) => Object.keys(asClasses).some((key) => tokens(classes).some(isKin(key)))) ?? rule.applies.at(-1)
  if (last && Object.keys(asClasses).length) {
    const [, classes, important = ''] = last.classes.match(/^([^]*?)(\s*!important)?$/)
    const next = changeClasses(classes, asClasses)
    if (!next) gone.add(last)
    else if (next !== tokens(classes).join(' ')) puts.push({ start: last.start, end: last.end, text: next + important })
  }
  for (const [one, value] of values) if (!gone.has(one) && value !== one.value) puts.push({ start: one.start, end: one.end, text: value })
  const statements = [...rule.says, ...rule.applies].sort((a, b) => a.from - b.from)
  // What takes the place of something else stands there too, but never before what it has to win over, and that is also all that others bring along.
  const over = statements.findLast((one) => one.name && !gone.has(one) && more.some(([name]) => speaks(one.name, name)))
  const instead = statements.findLast((one) => gone.has(one) && !(over && over.from > one.from)) ?? statements.at(-1)
  const place = rule.mixes.findLast(({ from }) => !instead || from > instead.from) ?? instead
  const whole = gone.size && gone.size === statements.length && !more.length && !isTaken && withoutRule(code, rule, gone)
  if (whole) return [whole]
  for (const one of gone) if (one !== place || !more.length) puts.push(without(code, one))
  if (!more.length) return puts
  const { isFlat, lead } = setting(code, rule)
  const gap = isFlat ? ' ' : `\n${lead}`
  const text = more.map(([name, value]) => `${name}: ${value};`).join(gap)
  if (gone.has(place)) puts.push({ start: place.from, end: place.to, text })
  else if (place) puts.push(...behind(code[place.to - 1] === ';' ? null : place.to, place.to + (isFlat ? 0 : remarkAt(code, place.to)), gap + text))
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

/** Where a new rule goes: behind the last one with the words of `after`, or the one of them that `behind` tells, and with `isInside` in the same layer, right above the first one with those of `before` that is not of its own kind, or to the end of its sheet. */
function spotFor(sheets, code, rules, { selector, at = [], after, behind, isInside, before, sheet: which }) {
  const isThere = (rule) => [undefined, rule.sheet].includes(which)
  const own = alikeIn(rules, { selector, at })
  const next = before === undefined ? undefined : rules.find((rule) => selectorOf(rule) === before && isThere(rule) && !own.includes(rule))?.top
  const exact = behind && !next ? alikeIn(rules, { selector: after, at: behind.at })[behind.nth] : undefined
  const last = exact && isThere(exact) ? exact : rules.findLast((rule) => isThere(rule) && (next ? rule.top.end <= next.start : selectorOf(rule) === after))
  // Where the layer itself is for some windows alone, there is no place in it for all of them.
  const isLow = Boolean(isInside && !next && last?.low) && last.around.slice(0, last.around.filter(isLayer).length).every(isLayer)
  const like = isLow ? last.low : last?.top
  const sheet = which === undefined ? sheets.findLast((one) => !(like ?? next) || isIn(one, (like ?? next).end)) : sheets[which]
  return { like, next, sheet, layers: isLow ? layersOf(last) : '', place: like?.end ?? (next ? withRemarks(code, sheet.start, next.start) : sheet ? sheet.start + sheet.css.trimEnd().length : 0) }
}
/** How much a selector weighs: its ids, its classes, its tags. Null for one that goes by what stands between its brackets. */
function weightOf(selector) {
  const text = selector.replace(/\\./g, '_').replace(/"[^"]*"|'[^']*'/g, '')
  const count = (rx) => text.match(rx)?.length ?? 0
  return text.includes('(') ? null : count(/#/g) * 1e6 + count(/\.|\[|(?<!:):(?!:)/g) * 1e3 + count(/::|(?:^|[\s>+~])[a-z]/gi)
}
/**
 * Which of the rules in the same words says the things that a new one is to say: one that stands behind its place, or else the last one above it if nothing in between may win over it.
 * Above the rule `before` it can only be one that stands there already. And where a rule further down would win over what stands between, `.btn` over `.btn-main`, there is to be another one
 * that `isNear`: in a block of its own, and not in the one that the sheet has for the same windows.
 * @param {{ selector: string, at?: string[], after?: string, behind?: { at: string[], nth: number }, isInside?: boolean, before?: string, sheet?: number, beside?: string }} edit what a rule says of the property `beside` stays as it is, and is not for the new one to say
 * @param {string[]} names of CSS
 * @param {{ isFar?: (rule: Rule) => boolean, isOther?: (rule: Rule) => boolean }} [known] whether a rule is about something else than the block that the change is for, and than all that the selector is about
 * @returns {{ nth: number, rule: Rule | null, isNear?: boolean }} without a rule it is the number that the new one has among them
 */
export function ruleFor(file, code, edit, names, { isFar = () => false, isOther = isFar } = {}) {
  const rules = rulesIn(file, code)
  const alike = alikeIn(rules, edit)
  const { like, place, next, sheet, layers } = spotFor(sheetsIn(file, code), code, rules, edit)
  const isSaid = (rule) => rule.applies.length > 0 || rule.says.some((one) => names.some((name) => speaks(one.name, name)))
  // One that weighs more wins over it wherever it stands, and one that weighs less never does.
  const isFree = (selectors, from, to, isOut) => {
    const own = selectors.map(weightOf)
    return !rules.some((rule) => rule.start > from && rule.start < to && rule.selectors.map(weightOf).some((weight) => weight === null || own.includes(weight) || own.includes(null)) && isSaid(rule) && !isOut(rule))
  }
  const above = alike.filter(({ close }) => close < place)
  // One of another layer wins over other rules than one that would stand here.
  const isApt = (rule) => layersOf(rule) === layers
  const behind = next ? undefined : alike.slice(above.length).find(isApt)
  if (behind && (!like || isSaid(behind) || isFree(behind.selectors, like.end, behind.start, isOther))) return { nth: alike.indexOf(behind), rule: behind }
  const last = above.findLast(isApt)
  if (last && !(edit.beside && tells(last, edit.beside, names)) && isFree(last.selectors, last.close, place, isFar)) return { nth: alike.indexOf(last), rule: last }
  const block = like && !layers && !next && edit.at?.length === 1 ? blockFor(code, rules, edit.at, sheet, like.end) : null
  return { nth: above.length, rule: null, isNear: Boolean(block) && !isFree(selectorsOf(edit.selector), like.end, block.end, isOther) }
}

/** Where in the code that is. */
export const placeFor = (file, code, edit) => spotFor(sheetsIn(file, code), code, rulesIn(file, code), edit).place

/** A rule that the sheet does not have yet. It stands after the one that it is like, so that it wins over it, or before the one that is to win over it. */
function newRule(file, sheets, code, rules, edit) {
  const { selector, at = [], changes } = edit
  const { more } = tell({ says: [] }, new Map(Object.values(changes).flatMap(({ css }) => Object.entries(css).filter(([, value]) => value !== null))), marksOf(changes))
  if (!more.length) return []
  // Styles whose classes have other names on the page are no place for one that the code calls by its own.
  if (!edit.after && isSfc(file) && !roomIn(file, code)) return newStyles(file, code, { selector, at }, more)
  const { like, next, sheet, layers, place } = spotFor(sheets, code, rules, edit)
  if (!sheet) throw new EditError('Этого места в файле стилей больше нет.')
  const isEmpty = !sheet.css.trim()
  // The last line of a sheet may still be open: `@use "x"`.
  const open = like || next || (outline(sheet)?.isEnded ?? true) ? null : sheet.start + silent(sheet.css, sheet.isPlain).trimEnd().length
  const last = rules.findLast(({ top }) => isIn(sheet, top.end))?.top
  const near = like ?? next ?? last
  // In the file of a component all of its styles may stand further to the right.
  const lead = near ? (leadAt(code, near.start) ?? '') : ''
  const step = unitOf(code)
  const unit = lead && step.startsWith(lead) && step !== lead ? step.slice(lead.length) : step
  // At the end means behind all that the sheet has, and not in a block with the same condition further up.
  const block = at.length === 1 && !layers && !next && !edit.isNear ? blockFor(code, rules, at, sheet, like?.end ?? last?.start) : null
  if (block) {
    const end = code.slice(0, block.end - 1).trimEnd().length
    const [isFlat, inner] = [!code.slice(end, block.end - 1).includes('\n'), (leadAt(code, block.start) ?? '') + unit]
    return [{ start: end, end, text: isFlat ? ` ${written({ selector, at: [] }, more, '').replace(/\n/g, ' ')}` : `\n\n${written({ selector, at: [] }, more, unit).replace(/^/gm, inner)}` }]
  }
  if (next && !like) return [{ start: place, end: place, text: `${written({ selector, at }, more, unit).replace(/^/gm, lead).slice(lead.length)}\n\n${lead}` }]
  return behind(open, place, `${isEmpty ? (sheet.start ? '\n' : '') : '\n\n'}${written({ selector, at }, more, unit).replace(/^/gm, lead)}${/^\r?\n/.test(code.slice(place)) ? '' : '\n'}`)
}

/** What stands between quotes in the code goes by its rules: one line has no other lines in it, and some signs have a slash before them. */
function quoted(put, sheets, code) {
  const { quote } = sheets.find((one) => isIn(one, put.start)) ?? {}
  if (!quote) return put
  // What the code puts in there by itself stays as it is.
  const text = put.text.split(/(\$\{(?:[^{}]|\{[^{}]*\})*\})/).map((part, i) => (i % 2 && quote === '`' && code.includes(part) ? part : part.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`).replaceAll('${', quote === '`' ? '\\${' : '${'))).join('')
  return { ...put, text: quote === '`' ? text : text.replace(/\s*\n\s*/g, (gap, at) => (at ? ' ' : put.start === sheets.find((one) => isIn(one, put.start)).start ? '' : ' ')).trimEnd() }
}

/**
 * What to write where for another look of what a rule is about.
 * @param {{ selector: string, at?: string[], nth?: number, had?: string | null, made?: boolean, after?: string, behind?: { at: string[], nth: number }, isNear?: boolean, before?: string, sheet?: number, isTaken?: boolean, changes: Record<string, { css: Record<string, string | null>, util?: string | null }> }} edit
 *   `changes` go by the properties of the editor, `/radius`: each says what it is in CSS, and the class that Tailwind has for it. With `made` the rule may have to be written first,
 *   behind the one that `after` names, and `behind` among several of them, or right above the first one that `before` does, and with `isNear` in a block of its own there. In a file with several sheets `sheet` tells which of them, and `nth` counts in that one. `had` is what the rule said before, and one that `isTaken` by others stays where it is
 * @returns {Put[]}
 */
export function putsFor(file, code, edit) {
  const rules = rulesIn(file, code)
  const rule = ruleAt(rules, edit)
  if (!rule && !edit.made) throw new EditError('Этого места в файле стилей больше нет.')
  const sheets = sheetsIn(file, code)
  return (rule ? changesIn(code, rule, edit) : newRule(file, sheets, code, rules, edit)).map((put) => quoted(put, sheets, code)).sort((a, b) => a.start - b.start)
}
export const putAll = (code, puts) => puts.toSorted((a, b) => b.start - a.start || b.end - a.end).reduce((text, { start, end, text: next }) => text.slice(0, start) + next + text.slice(end), code)
export const setRule = (file, code, edit) => putAll(code, putsFor(file, code, edit))
