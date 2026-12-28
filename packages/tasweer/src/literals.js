// Words on the page that the markup does not hold: `{ title: 'Orders' }` in a list, or
// `<Header title="Orders" />`. Finds them in the code and puts other words in their place.
import { children, parseSource } from './parse.js'

/** Attributes and calls whose strings are never read by a visitor. */
const TECHNICAL = new Set(['className', 'class', 'id', 'key', 'type', 'href', 'to', 'src', 'role', 'htmlFor', 'variant', 'size', 'rel', 'target', 'method', 'path'])
const CLASSES = new Set(['cn', 'clsx', 'cx', 'cva', 'twMerge', 'require', 'import'])

export const plainText = (text) => text.replace(/\s+/g, ' ').trim()
const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null

/**
 * Every string of the code that a visitor may read, in order.
 * `name` is the property or attribute it belongs to, `attribute` is set for one written right in a tag, and `markup` for plain words between tags.
 * `aside` are the hints and labels of a plain tag, which never become words on the page.
 */
export function stringsIn(file, code) {
  let ast
  try {
    ast = parseSource(code, file)
  } catch {
    return [] // The page shows what is wrong with the file.
  }
  const found = []
  let aside = false
  const add = (node, value, more) => found.push({ value, start: node.start, end: node.end, line: node.loc.start.line, aside, ...more })
  const visit = (node, name, attribute) => {
    if (/^(Import|ExportAll)/.test(node.type) || /^TS(?!AsExpression|SatisfiesExpression|NonNullExpression)/.test(node.type)) return
    if (node.type === 'JSXText') return add(node, node.value, { name: null, attribute: false, markup: true })
    if (node.type === 'JSXOpeningElement') {
      const plain = node.name.type === 'JSXIdentifier' && /^[a-z]/.test(node.name.name)
      for (const attr of node.attributes) {
        const key = nameOf(attr.name)
        if (TECHNICAL.has(key)) continue
        aside = plain || Boolean(key?.startsWith('aria-'))
        const value = attr.value ?? attr.argument
        if (value) visit(value, key, value.type === 'StringLiteral')
        aside = false
      }
      return
    }
    if (node.type === 'ObjectProperty') {
      if (node.computed) visit(node.key, null, false)
      if (!TECHNICAL.has(nameOf(node.key))) visit(node.value, nameOf(node.key), false)
      return
    }
    if (node.type === 'CallExpression' && CLASSES.has(nameOf(node.callee))) return
    const value = node.type === 'StringLiteral' ? node.value : node.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null
    if (value !== null) add(node, value, { name, attribute })
    for (const child of children(node)) visit(child, node.type === 'ArrayExpression' ? name : nameOf(node.id) ?? name, false)
  }
  visit(ast.program, null, false)
  return found
}

/** The longest word is the rarest. Most files do not have it at all, and parsing them all would take a second. */
export const rarest = (text) => text.match(/[\p{L}\p{N}]+/gu)?.sort((a, b) => b.length - a.length)[0]

/** Every string of the code that can put exactly these words on the page, in order. The markup has its own way of changing them. */
export function findLiterals(file, code, text) {
  const word = rarest(text)
  return word && code.includes(word) ? stringsIn(file, code).filter((s) => !s.markup && !s.aside && plainText(s.value) === text) : []
}

/** Written with the quotes and the blanks at both ends that were there: `{"Total: "}{sum}`. */
export function writeLiteral(code, { start, end, attribute, value: was }, words) {
  const quote = code[start]
  const value = was.match(/^\s*/)[0] + words + was.match(/\s*$/)[0]
  let text
  if (attribute) text = /["'&\\\n]/.test(value) ? `{${JSON.stringify(value)}}` : quote + value + quote
  else if (quote === '`') text = `\`${value.replace(/[`\\]|\$(?=\{)/g, '\\$&')}\``
  else text = quote + JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replaceAll(quote, `\\${quote}`) + quote
  return code.slice(0, start) + text + code.slice(end)
}
