// Words of an app that no text on the page holds itself: `AppButton(label: 'В корзину')`, or the names in a list of data.
import { children } from '../nodes.js'
import { stringOf } from './imports.js'
import { said, written } from './lex.js'
import { read } from './syntax.js'
import { bare } from './values.js'

/** What is told by these names is never read by a person. */
const TECHNICAL = /^(key|\w*[iI]d|package|fontFamily|debugLabel|heroTag|tag|route(Name)?|initialRoute|location|path|asset|url|uri|src|locale|languageCode|countryCode|type)$/
/** Hints for those who hear the page, and those that come up over it by themselves. */
const ASIDE = /^(semantic\w*|\w*Semantics?Label|tooltip|\w*Tooltip|barrierLabel|onTapHint|excludeFromSemantics)$/
/** What is made or called with a name that only the code reads. */
const NAMED = /^(\w*Key|\w+Image|RegExp|Uri|Locale|\w+Channel|\w*(Exception|Error)|\w+Format|print|debugPrint|log|assert)$/
const ASKED = /^(asset|network|file|memory|parse|tryParse|\w*[nN]amed|go|push|replace|(get|set)[A-Z]\w*|get|post|put|delete|patch|load\w*|startsWith|endsWith|contains|containsKey|split|replaceAll|indexOf|compareTo|remove|fromEnvironment)$/
/** The words of these are changed right where they stand. */
const TEXT = /^(Selectable|AutoSize)?Text$/
/** Beside one of these `value` is not what is read: `value: 'week', label: 'Неделя'`. */
const LABELS = /^(label|title|text|name|child)$/
/** What only chooses or gathers values, and hands them on as they are. */
const HANDS_ON = new Set(['List', 'Choice', 'Binary', 'IfElement', 'Brackets', 'Const', 'Switch', 'Case', 'Gives', 'Spread', 'ForElement', 'Maybe'])

const calledBy = (callee) => {
  const node = callee.type === 'Typed' ? callee.value : callee
  return node.type === 'Member' ? { name: node.name, of: bare(node.value)?.name ?? null } : { name: node.name ?? null, of: null }
}

/** @typedef {{ value: string, start: number, end: number, name: string | null, attribute: false, own: boolean, aside: boolean, markup: boolean, dart: object }} Said */

/**
 * Every string that a person may read in a piece of code, in order. One that values are put into is not among them.
 * @param {string} code
 * @param {object[]} nodes
 * @returns {Said[]}
 */
export function stringsIn(code, nodes) {
  const found = []
  const add = (node, name, { own, aside = false, markup = false }) => {
    const parts = node.pieces.flatMap((piece) => piece.parts.map((part) => ({ part, piece })))
    if (parts.some(({ part }) => part.type !== 'Text')) return
    found.push({ value: parts.map(({ part, piece }) => said(code, { s: part.start, e: part.end }, piece)).join(''), start: node.start, end: node.end, name, attribute: false, own, aside, markup, dart: node })
  }
  /** @param {{ name: string | null, own: boolean, aside?: boolean, markup?: boolean }} at what the value belongs to */
  const visit = (node, at) => {
    switch (node.type) {
      case 'Import': case 'Export': case 'Part': case 'Library': case 'Address': case 'Note': case 'Pattern': case 'Assert': return
      case 'String':
        add(node, at.name, at)
        for (const { parts } of node.pieces) for (const part of parts) if (part.value) visit(part.value, { name: at.name, own: false })
        return
      case 'Call': {
        const { name, of } = calledBy(node.callee)
        visit(node.callee, { ...at, own: false })
        const isAsked = NAMED.test(of ?? name) || (of !== null || node.callee.type === 'Member' ? ASKED.test(name) : NAMED.test(name))
        const isText = of === null && TEXT.test(name)
        const hasLabel = node.args.list.some((arg) => LABELS.test(arg.name))
        for (const arg of node.args.list) {
          const isPlain = bare(arg.value)?.type === 'String'
          if (arg.name ? TECHNICAL.test(arg.name) || (hasLabel && arg.name === 'value') : isAsked && isPlain) continue
          visit(arg.value, { name: arg.name ?? null, own: true, aside: ASIDE.test(arg.name), markup: isText && !arg.name && isPlain })
        }
        return
      }
      case 'Entry': {
        // A name that the code asks by has no blanks in it, and no letters but plain ones.
        const key = bare(node.key)?.type === 'String' ? code.slice(node.key.start + 1, node.key.end - 1) : null
        if (key === null || !/^[\w.-]*$/.test(key)) visit(node.key, { name: null, own: true })
        if (key === null || !TECHNICAL.test(key)) visit(node.value, { name: key ?? at.name, own: true })
        return
      }
      case 'Index': return void visit(node.value, { ...at, own: false })
      case 'Binary':
        if (/^[!=]=$/.test(node.sign)) return
        break
      case 'Made': case 'Param': case 'Field': {
        const own = node.name ?? at.name
        if (TECHNICAL.test(own)) return
        for (const child of children(node)) visit(child, { name: own, own: true })
        return
      }
      // `(id: 'tea', name: 'Чай')` has names for what is in it.
      case 'Record':
        for (const { name, value } of node.list) if (name === null || !TECHNICAL.test(name)) visit(value, { name: name ?? at.name, own: true })
        return
      // `week('Неделя')` of an enum is told its words the way a call is.
      case 'Constant':
        for (const { name = null, value } of node.args?.list ?? []) if (!TECHNICAL.test(name)) visit(value, { name, own: true })
        return
    }
    for (const child of children(node)) visit(child, { ...at, own: at.own && HANDS_ON.has(node.type), markup: at.markup && node.type === 'Brackets' })
  }
  for (const node of nodes) visit(node, { name: null, own: false })
  return found.sort((a, b) => a.start - b.start)
}

/** The same for a whole file, told in the way of other languages: see `stringsIn` in literals.js. */
export function stringsInDart(code) {
  let tree
  try {
    const { file, errors } = read(code)
    if (errors.length) return []
    tree = file
  } catch {
    return [] // The page shows what is wrong with the file.
  }
  let [line, at] = [1, 0]
  const lineAt = (start) => {
    for (; at < start; at++) if (code[at] === '\n') line++
    return line
  }
  return stringsIn(code, tree.list).map((one) => ({ ...one, line: lineAt(one.start) }))
}

/** A string that says these words, between the quotes that this one has. */
export function stringLike({ pieces: [{ raw, quote }] }, words, code) {
  const inside = written(words, { raw, quote })
  return inside === null ? stringOf(words, code) : `${raw ? 'r' : ''}${quote}${inside}${quote}`
}
/** Other words in a string, between the quotes and with the blanks at both ends that were there. */
export const writeString = (code, { start, end, value, dart }, words) => code.slice(0, start) + stringLike(dart, value.match(/^\s*/)[0] + words + value.match(/\s*$/)[0], code) + code.slice(end)
