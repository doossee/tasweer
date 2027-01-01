// Words on the page that the markup does not hold: `{ title: 'Orders' }` in a list, or
// `<Header title="Orders" />`. Finds them in the code and puts other words in their place.
import { isDart } from './dart/module.js'
import { stringsInDart, writeString } from './dart/words.js'
import { dialects, givenTo, noBraces, noSigns, quotedIn } from './dialect.js'
import { children, parseSource } from './parse.js'
import { inQuotes } from './pen.js'

/** Attributes and calls whose strings are never read by a visitor. */
export const TECHNICAL = new Set(['className', 'class', 'id', 'key', 'type', 'href', 'to', 'src', 'role', 'htmlFor', 'variant', 'size', 'rel', 'target', 'method', 'path'])
const CLASSES = new Set(['cn', 'clsx', 'cx', 'cva', 'twMerge', 'require', 'import'])
/** Beside one of these `value` is not what is read: `{ value: '7', label: 'Неделя' }`. */
export const LABELS = new Set(['label', 'title', 'text', 'name', 'children'])
/** What only chooses or gathers values, and hands them on as they are. */
const HANDS_ON = /^(ArrayExpression|AssignmentPattern|ConditionalExpression|LogicalExpression|JSXExpressionContainer|TS\w+)$/

export const plainText = (text) => text.replace(/\s+/g, ' ').trim()
const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
/** What is no sign of its own between the quotes of a tag. */
const PLAIN = { svelte: noBraces, angular: noSigns }

/**
 * Every string of the code that a visitor may read, in order.
 * `name` is the property or attribute it belongs to, `attribute` is set for one written right in a tag, and `markup` for plain words between tags.
 * `loose` are such words in a block of Svelte: `{#if isNew}Новый{/if}`. No tag has them as its own.
 * `own` is the value of that property itself, and not what is handed to a function on the way to it.
 * `aside` are the hints and labels of a plain tag, which never become words on the page.
 * `outer` are the quotes that the markup itself stands between, in a class of Angular.
 */
export function stringsIn(file, code) {
  if (isDart(file)) return stringsInDart(code)
  let ast
  try {
    ast = parseSource(code, file)
  } catch {
    return [] // The page shows what is wrong with the file.
  }
  const found = []
  let aside = false
  /** The words are for a component of Astro. */
  let isGiven = false
  // Code of a template of Vue stands between quotes itself.
  const around = (all, { start, end }) => all?.find((q) => q.start <= start && q.end >= end)
  const add = (node, value, more) => found.push({ value, ...(ast.sfc && { lang: ast.sfc.lang, quoted: Boolean(around(ast.sfc.quoted, node)), given: isGiven, outer: around(ast.sfc.strings, node)?.quote }), start: node.start, end: node.end, line: node.loc.start.line, aside, ...more })
  const visit = (node, name, attribute, own) => {
    if (/^(Import|ExportAll)/.test(node.type) || /^TS(?!AsExpression|SatisfiesExpression|NonNullExpression)/.test(node.type)) return
    if (node.type === 'JSXText') return add(node, node.value, { name: null, attribute: false, own: true, ...(node.loose ? { loose: true } : { markup: true }) })
    if (node.type === 'JSXOpeningElement') {
      const plain = node.name.type === 'JSXIdentifier' && /^[a-z]/.test(node.name.name)
      for (const attr of node.attributes) {
        const key = nameOf(attr.name)
        if (TECHNICAL.has(key)) continue
        aside = plain || Boolean(key?.startsWith('aria-'))
        const value = attr.value ?? attr.argument
        isGiven = !plain && value?.type === 'StringLiteral' && ast.sfc?.lang === 'astro'
        if (value) visit(value, key, value.type === 'StringLiteral', true)
        aside = isGiven = false
      }
      return
    }
    if (node.type === 'ObjectExpression' || node.type === 'ObjectPattern') {
      const named = node.properties.some((p) => p.type === 'ObjectProperty' && LABELS.has(nameOf(p.key)))
      for (const p of node.properties) {
        if (p.type !== 'ObjectProperty') {
          visit(p, name, false, false)
          continue
        }
        const key = nameOf(p.key)
        if (p.computed) visit(p.key, null, false, false)
        if (!TECHNICAL.has(key) && !(named && key === 'value')) visit(p.value, key, false, true)
      }
      return
    }
    if ((node.type === 'CallExpression' && CLASSES.has(nameOf(node.callee))) || (node.type === 'ClassProperty' && TECHNICAL.has(nameOf(node.key)))) return
    const value = node.type === 'StringLiteral' ? node.value : node.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null
    if (value !== null) add(node, value, { name, attribute, own })
    const on = node.type === 'JSXExpressionContainer' || (own && HANDS_ON.test(node.type))
    for (const child of children(node)) visit(child, node.type === 'ArrayExpression' ? name : nameOf(node.id ?? (node.type === 'ClassProperty' && node.key)) ?? name, false, on)
  }
  visit(ast.program, null, false, false)
  return found
}

/** The longest word is the rarest. Most files do not have it at all, and parsing them all would take a second. */
export const rarest = (text) => text.match(/[\p{L}\p{N}]+/gu)?.sort((a, b) => b.length - a.length)[0]

/** The markup has its own way of changing its words. */
const isOwn = (s) => !s.markup && !s.aside

/** Words in one kind of letters: they are the same whether they are large or small. */
export const inAnyCase = (text) => text.toUpperCase().toLowerCase()
const firstLarge = (text, words = /^\p{L}/u) => text.replace(words, (letter) => letter.toUpperCase())
/** Whether code makes the one of the other, the way that it turns letters: all of them large or small, or the first ones large. */
const isTurnedTo = (said, shown) => inAnyCase(said) === inAnyCase(shown) && [said, said.toLowerCase()].some((text) => [text.toUpperCase(), text, firstLarge(text), firstLarge(text, /(?<=^|[\s-])\p{L}/gu)].includes(shown))
/** What puts words into other letters on their way to the page: `title.toUpperCase()`, `name.capitalize()`. */
const TURNS = /\b\w*(?:upper|lower|title|sentence)_?case|\b\w*capitali[sz]e|\w*(?:In|All)Caps\b/i
export const turnsLetters = (code) => TURNS.test(code)

/** Every string of the code that can put exactly these words on the page, in order. With `isTurned` those as well that the code puts into other letters first. */
export function findLiterals(file, code, text, isTurned = false) {
  const word = rarest(text)
  const isThere = Boolean(word) && (isTurned ? inAnyCase(code).includes(inAnyCase(word)) : code.includes(word))
  const isIt = (words) => (isTurned ? isTurnedTo(words, text) : words === text)
  return isThere ? stringsIn(file, code).filter((s) => isOwn(s) && isIt(plainText(s.value))) : []
}

/** The same the other way round, by the place in the code: the words, and which of the strings with them this one is. */
export function literalsBy(file, code) {
  const count = new Map()
  return new Map(
    stringsIn(file, code).filter(isOwn).map(({ start, value }) => {
      const was = plainText(value)
      const index = count.get(was) ?? 0
      count.set(was, index + 1)
      return [start, { index, was }]
    }),
  )
}

/** Written with the quotes and the blanks at both ends that were there: `{"Total: "}{sum}`. */
export function writeLiteral(code, { start, end, attribute, value: was, lang = 'jsx', quoted, given, loose, outer, dart }, words) {
  if (dart) return writeString(code, { start, end, value: was, dart }, words)
  const quote = code[start] === '\\' ? code[start + 1] : code[start]
  const value = was.match(/^\s*/)[0] + words + was.match(/\s*$/)[0]
  let text
  if (loose) text = dialects[lang].words(value)
  else if (attribute && lang !== 'jsx' && !given) text = (PLAIN[lang] ?? String)(quotedIn(value, quote))
  else if (attribute && given) text = givenTo(value, quote)
  else if (attribute) text = /["'&\\\n]/.test(value) ? `{${JSON.stringify(value)}}` : quote + value + quote
  else if (quote === '`') text = `\`${value.replace(/[`\\]|\$(?=\{)/g, '\\$&')}\``
  else text = quote + JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replaceAll(quote, `\\${quote}`) + quote
  // The quotes around the code would end there.
  if (quoted && !attribute) text = quote + text.slice(1, -1).replace(/"/g, '&quot;') + quote
  if (outer) text = inQuotes(text.replace(/\\/g, '\\\\'), outer, code[end])
  return code.slice(0, start) + text + code.slice(end)
}
