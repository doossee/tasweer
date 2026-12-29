// How a Vue file writes what a React component writes in JSX: attributes, words, whole pieces of markup.
import MagicString from 'magic-string'
import { children, parseSource } from './nodes.js'

/** Attributes of a drawing that have a dash in a file and a capital in React. All others with a capital are the drawing's own: `viewBox`. */
const DASHED = /^strokeWidth$|^(stroke|fill|clip|stop|font|text|flood|marker|dominant|alignment|vector|letter|word|color|lighting|shape|image|paint|pointer|baseline)(?=[A-Z])(?!PathUnits|Length|Width$|Height$|Units$)/
const NAMES = { className: 'class', htmlFor: 'for', srcSet: 'srcset', tabIndex: 'tabindex', xlinkHref: 'xlink:href' }
/** An attribute of a tag of the browser is written in small letters, and one of a component with dashes. */
const nameIn = (name, isComponent) =>
  NAMES[name]
  ?? (/^on[A-Z]/.test(name) ? `@${name[2].toLowerCase()}${name.slice(3)}`
  : (isComponent && /^[a-z]/.test(name)) || DASHED.test(name) ? name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
  : /^(autoFocus|autoComplete|autoPlay|readOnly|maxLength|minLength|playsInline|crossOrigin|colSpan|rowSpan|spellCheck|fetchPriority|referrerPolicy)$/.test(name) ? name.toLowerCase()
  : name)

const escaped = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
/** Words between tags. */
export const wordsIn = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\{\{/g, "{{ '{{' }}")
/** Words between quotes in a tag. */
export const quotedIn = (value, quote = '"') => quote + (quote === '"' ? escaped(value) : value.replace(/&/g, '&amp;').replace(/'/g, '&#39;')) + quote

/** Code for a place between double quotes: its own strings get single ones. */
export function codeIn(code) {
  if (!code.includes('"')) return code
  const s = new MagicString(code)
  const { program } = parseSource(`(${code})`)
  const visit = (node) => {
    if (node.type === 'StringLiteral' && code[node.start - 1] === '"') s.overwrite(node.start - 1, node.end - 1, `'${node.value.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n')}'`)
    else for (const child of children(node)) visit(child)
  }
  visit(program)
  return s.toString().replace(/"/g, '&quot;')
}

/** @param {string | number | boolean | object} value true stands for an attribute without a value */
export function attrIn(name, value, isComponent = false) {
  const own = nameIn(name, isComponent)
  if (value === true) return own
  if (typeof value === 'string') return `${own}=${quotedIn(value)}`
  return `:${own}="${codeIn(JSON.stringify(value))}"`
}
/** The same for a value that is code: `:src="photo"`. */
export const boundIn = (name, code, isComponent = false) => {
  const own = nameIn(name, isComponent)
  return `${own.startsWith('@') ? '' : ':'}${own}="${codeIn(code)}"`
}

/** Markup that was made for React, as Vue has it. */
export function markupIn(jsx) {
  const s = new MagicString(jsx)
  const slice = (node) => jsx.slice(node.start - 3, node.end - 3)
  const put = (node, text) => s.overwrite(node.start - 3, node.end - 3, text)
  const visit = (node, isComponent) => {
    if (node.type === 'JSXOpeningElement') isComponent = node.name.type !== 'JSXIdentifier' || /^[A-Z]/.test(node.name.name)
    if (node.type === 'JSXAttribute') {
      const { value } = node
      const name = node.name.name.name ? `${node.name.namespace.name}:${node.name.name.name}` : node.name.name
      const inner = value?.type === 'JSXExpressionContainer' ? value.expression : value
      if (!inner) return put(node, attrIn(name, true, isComponent))
      return put(node, ['StringLiteral', 'BooleanLiteral'].includes(inner.type) ? attrIn(name, inner.value, isComponent) : boundIn(name, slice(inner), isComponent))
    }
    if (node.type === 'JSXExpressionContainer') {
      const { expression: e } = node
      if (e.type === 'JSXEmptyExpression') return put(node, `<!--${slice(e).replace(/^\s*\/\*|\*\/\s*$/g, '')}-->`)
      return put(node, e.type === 'StringLiteral' ? wordsIn(e.value) : `{{ ${slice(e)} }}`)
    }
    if (node.type === 'JSXSpreadAttribute') return put(node, `v-bind="${codeIn(slice(node.argument))}"`)
    for (const child of children(node)) visit(child, isComponent)
  }
  for (const child of parseSource(`(<>${jsx}</>)`).program.body[0].expression.children) visit(child, false)
  return s.toString()
}
