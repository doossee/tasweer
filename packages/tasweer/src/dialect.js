// How the markup of a file is written: attributes, words, whole pieces. A React component writes JSX, and Vue, Svelte and Astro have ways of their own.
import MagicString from 'magic-string'
import { children, parseSource } from './nodes.js'

/** Attributes of a drawing that have a dash in a file and a capital in React. All others with a capital are the drawing's own: `viewBox`. */
const DASHED = /^strokeWidth$|^(stroke|fill|clip|stop|font|text|flood|marker|dominant|alignment|vector|letter|word|color|lighting|shape|image|paint|pointer|baseline)(?=[A-Z])(?!PathUnits|Length|Width$|Height$|Units$)/
const NAMES = { className: 'class', htmlFor: 'for', srcSet: 'srcset', tabIndex: 'tabindex', xlinkHref: 'xlink:href' }
/** Attributes of the browser that React writes with a capital. */
const SMALL = /^(autoFocus|autoComplete|autoPlay|readOnly|maxLength|minLength|playsInline|crossOrigin|colSpan|rowSpan|spellCheck|fetchPriority|referrerPolicy)$/
const dashed = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/** Words between quotes in a tag. */
export const quotedIn = (value, quote = '"') => quote + (quote === '"' ? value.replace(/&/g, '&amp;').replace(/"/g, '&quot;') : value.replace(/&/g, '&amp;').replace(/'/g, '&#39;')) + quote

/**
 * @typedef {'jsx' | 'vue' | 'svelte' | 'astro'} Lang
 * @typedef {boolean | 'jsx'} Kind whether a tag is one of a component. In a file of Astro it may be one of React, and then it is 'jsx'
 * @typedef {object} Dialect
 * @property {Lang} lang
 * @property {string} classWord what the attribute with the classes is called
 * @property {(name: string, value: string | number | boolean | object, isComponent?: Kind) => string} attr an attribute with a value; true stands for one without any
 * @property {(name: string, code: string, isComponent?: Kind) => string} bound the same for a value that is code: `src={photo}`
 * @property {(code: string) => string} code code for a place in an attribute
 * @property {(value: string) => string} words words between tags
 * @property {(jsx: string, theirs?: Set<string>) => string} markup markup that was made for React. `theirs` are names of components in it that are of React themselves
 */

/** @type {Dialect} */
const jsx = {
  lang: 'jsx',
  classWord: 'className',
  attr(name, value) {
    if (value === true) return name
    if (typeof value !== 'string') return `${name}={${JSON.stringify(value)}}`
    return /["&\\\n]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`
  },
  bound: (name, code) => `${name}={${code}}`,
  code: (code) => code,
  words: (value) => (/[{}<>&]/.test(value) || value !== value.trim() ? `{${JSON.stringify(value)}}` : value),
  markup: (code) => code,
}

/** Writes every part of a piece of JSX the way another dialect has it. `spread` and `value` are what it does with code. */
function rewritten(jsx, { attr, bound, words }, { spread, value, theirs = new Set() }) {
  const s = new MagicString(jsx)
  const slice = (node) => jsx.slice(node.start - 3, node.end - 3)
  const put = (node, text) => s.overwrite(node.start - 3, node.end - 3, text)
  const visit = (node, isComponent) => {
    if (node.type === 'JSXOpeningElement') isComponent = node.name.type !== 'JSXIdentifier' || (/^[A-Z]/.test(node.name.name) && (theirs.has(node.name.name) ? 'jsx' : true))
    if (node.type === 'JSXAttribute') {
      const name = node.name.name.name ? `${node.name.namespace.name}:${node.name.name.name}` : node.name.name
      const inner = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : node.value
      if (!inner) return put(node, attr(name, true, isComponent))
      return put(node, ['StringLiteral', 'BooleanLiteral'].includes(inner.type) ? attr(name, inner.value, isComponent) : bound(name, slice(inner), isComponent))
    }
    if (node.type === 'JSXExpressionContainer') {
      const { expression: e } = node
      if (e.type === 'JSXEmptyExpression') return put(node, `<!--${slice(e).replace(/^\s*\/\*|\*\/\s*$/g, '')}-->`)
      return put(node, e.type === 'StringLiteral' ? words(e.value) : value(slice(e)))
    }
    if (node.type === 'JSXSpreadAttribute') return put(node, spread(slice(node.argument)))
    for (const child of children(node)) visit(child, isComponent)
  }
  for (const child of parseSource(`(<>${jsx}</>)`).program.body[0].expression.children) visit(child, false)
  return s.toString()
}

/** Code for a place between double quotes: its own strings get single ones. */
function betweenQuotes(code) {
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
/** An attribute of a tag of the browser is written in small letters, and one of a component with dashes. */
const nameInVue = (name, isComponent) =>
  NAMES[name]
  ?? (/^on[A-Z]/.test(name) ? `@${name[2].toLowerCase()}${name.slice(3)}`
  : (isComponent && /^[a-z]/.test(name)) || DASHED.test(name) ? dashed(name)
  : SMALL.test(name) ? name.toLowerCase()
  : name)
/** @type {Dialect} */
const vue = {
  lang: 'vue',
  classWord: 'class',
  attr(name, value, isComponent = false) {
    const own = nameInVue(name, isComponent)
    if (value === true) return own
    return typeof value === 'string' ? `${own}=${quotedIn(value)}` : `:${own}="${betweenQuotes(JSON.stringify(value))}"`
  },
  bound(name, code, isComponent = false) {
    const own = nameInVue(name, isComponent)
    return `${own.startsWith('@') ? '' : ':'}${own}="${betweenQuotes(code)}"`
  },
  code: betweenQuotes,
  words: (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\{\{/g, "{{ '{{' }}"),
  markup: (jsx) => rewritten(jsx, vue, { spread: (code) => `v-bind="${betweenQuotes(code)}"`, value: (code) => `{{ ${code} }}` }),
}

/** In Svelte a brace begins code wherever it stands. */
export const noBraces = (text) => text.replace(/[{}]/g, (sign) => (sign === '{' ? '&#123;' : '&#125;'))
/** A component is given its settings by the names that it has for them itself. */
const nameInSvelte = (name, isComponent) =>
  NAMES[name]
  ?? (/^on[A-Z]/.test(name) ? (name === 'onDoubleClick' ? 'ondblclick' : name.toLowerCase())
  : isComponent ? name
  : DASHED.test(name) ? dashed(name)
  : SMALL.test(name) ? name.toLowerCase()
  : name)
/** `{ backgroundColor: 'red' }` as the style of a tag of the browser: a plain line, where nothing in it is code. */
function styleIn(code) {
  const { properties = [] } = parseSource(`(${code})`).program.body[0].expression
  const said = properties.map(({ key, computed, value }) => (!computed && /^(String|Numeric)Literal$/.test(value?.type) && (key.name ?? key.value) ? `${dashed(key.name ?? key.value)}: ${value.value}${value.type === 'NumericLiteral' && value.value && !/^(opacity|zIndex|flex\w*|order|lineHeight|fontWeight|zoom)$/.test(key.name) ? 'px' : ''}` : null))
  return said.length && !said.includes(null) ? said.join('; ') : null
}
/** @type {Dialect} */
const svelte = {
  lang: 'svelte',
  classWord: 'class',
  attr(name, value, isComponent = false) {
    const own = nameInSvelte(name, isComponent)
    if (value === true) return own
    return typeof value === 'string' ? `${own}=${noBraces(quotedIn(value))}` : `${own}={${JSON.stringify(value)}}`
  },
  bound(name, code, isComponent = false) {
    const own = nameInSvelte(name, isComponent)
    const style = own === 'style' && !isComponent && code.startsWith('{') ? styleIn(code) : null
    return style ? `style=${noBraces(quotedIn(style))}` : own === code ? `{${code}}` : `${own}={${code}}`
  },
  code: (code) => code,
  words: (value) => noBraces(value.replace(/&/g, '&amp;').replace(/</g, '&lt;')),
  markup: (jsx) => rewritten(jsx, svelte, { spread: (code) => `{...${code}}`, value: (code) => `{${code}}` }),
}

/** Words for a component of Astro. Before version 7 `&amp;` between the quotes was one letter to it, and since then it is five, so such words are given as code. */
export const givenTo = (value, quote = '"') => (value.includes(quote) || /[\\\n]|&[#\w]/.test(value) ? `{${JSON.stringify(value)}}` : quote + value + quote)
/** In Astro a component of React keeps the names that React has. */
const nameInAstro = (name, isComponent) => (isComponent === 'jsx' ? name : nameInSvelte(name, isComponent))
/** @type {Dialect} */
const astro = {
  lang: 'astro',
  classWord: 'class',
  attr(name, value, isComponent = false) {
    const own = nameInAstro(name, isComponent)
    if (value === true) return own
    if (typeof value !== 'string') return `${own}={${JSON.stringify(value)}}`
    return isComponent ? `${own}=${givenTo(value)}` : `${own}=${quotedIn(value)}`
  },
  bound(name, code, isComponent = false) {
    const own = nameInAstro(name, isComponent)
    const style = own === 'style' && !isComponent && code.startsWith('{') ? styleIn(code) : null
    return style ? `style=${quotedIn(style)}` : own === code ? `{${code}}` : `${own}={${code}}`
  },
  code: (code) => code,
  words: svelte.words,
  markup: (jsx, theirs) => rewritten(jsx, astro, { spread: (code) => `{...${code}}`, value: (code) => `{${code}}`, theirs }),
}

export const dialects = { jsx, vue, svelte, astro }
/** The dialect of a file of the code. @returns {Lang} */
export const langOf = (mod) => mod.sfc?.lang ?? 'jsx'
/** Whether code among the markup is an expression that may have markup in it again. */
export const isInCode = (mod) => /^(jsx|astro)$/.test(langOf(mod))
export const dialectOf = (mod) => dialects[langOf(mod)]
