// Where the code says which picture is shown: in a string, by the name of an import, in a way of a condition.
import { parts } from './names.js'

const ENDS = '(?:png|apng|jpe?g|jfif|gif|webp|avif|svg|ico|bmp)'
/** A file that a page can show as a picture. */
export const isPicture = (file) => new RegExp(`\\.${ENDS}$`, 'i').test(file)

/** An address as a person reads it. One that has a sign of its own in it stays as it is: `100%.jpg`. */
export const decoded = (text) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
/** The same code or address with another file of the same folder in it. Null when the first one is not named there. */
export function swapped(text, from, to) {
  let found = false
  const next = text.replace(new RegExp(`([^/\\\\"'\`()\\n]+\\.${ENDS})(?:\\?[^"'\`()\\s#\\]]*)?(?:#[^"'\`()\\s\\]]*)?`, 'gi'), (all, name) => {
    if (found || decoded(name) !== from) return all
    found = true
    return to
  })
  return found ? next : null
}

const last = (file) => file.split('/').at(-1)
/** The name of a file in an address or in an import. `big-logo.svg` is not `logo.svg`. */
const named = (file) => new RegExp(`(?<![\\w.-])${last(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g')
/** Whether a piece of code names a file. */
export const names = (code, file) => named(file).test(code)
/** The same words about a file that goes by another name now. A file of another folder may be called the same: `isIt` tells by the path as it is written there. */
export const renamed = (text, from, to, isIt) => text.replace(named(from), (name, at) => (isIt(text.slice(0, at).match(/[^\s"'`(){}<>=,;]*$/)[0] + name) ? last(to) : name))

/** Addresses in the words of a style: `linear-gradient(…), url("/a.png")`. Other words are an address themselves. */
export const addressesIn = (text) => {
  const found = [...text.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)].map((m) => m[2])
  return found.length || /\burl\(/.test(text) ? found : [text]
}

/** `import.meta.env.BASE_URL`, the address that the whole site stands at. */
export const isBase = (node) => node?.type === 'MemberExpression' && node.property.name === 'BASE_URL' && node.object.type === 'MemberExpression' && node.object.object.type === 'MetaProperty'
const isUrl = (node) => node?.type === 'NewExpression' && node.callee.name === 'URL'
/** `require('./tea.png')`: an import that stands right where the picture is meant, the way that apps on React Native have it. */
export const isAsked = (node) => node?.type === 'CallExpression' && node.callee.name === 'require' && node.arguments[0]?.type === 'StringLiteral' && isPicture(node.arguments[0].value)
const isSum = (node) => node.type === 'BinaryExpression' && node.operator === '+'

/**
 * The places of an expression that may say which picture it shows, in the order of the code: strings, templates, sums of
 * them, and names: `photo` and `photos.hero`. `near` is set for `new URL('./a.png', import.meta.url)`, which looks from the
 * file and not from the page, and `given` for what a function gets: `asset('/a.png')`. In `{ uri: '/a.png' }` the address has a `holder`, which an app on React Native has in the place of a picture.
 * @returns {{ node: object, near: boolean, given: boolean, holder?: object }[]}
 */
export function placesOf(node, out = [], near = false, given = false) {
  const each = (list, isGiven = given) => {
    for (const one of list) placesOf(one, out, false, isGiven)
    return out
  }
  const add = () => out.push({ node, near, given })
  switch (node?.type) {
    case 'JSXExpressionContainer': case 'ParenthesizedExpression': case 'TSAsExpression': case 'TSSatisfiesExpression': case 'TSNonNullExpression': case 'ChainExpression':
      return placesOf(node.expression, out, false, given)
    case 'ConditionalExpression':
      return each([node.consequent, node.alternate])
    case 'LogicalExpression':
      return each([node.left, node.right])
    case 'StringLiteral': case 'Identifier':
      add()
      return out
    case 'TemplateLiteral':
      add()
      return each(node.expressions)
    case 'BinaryExpression':
      if (isSum(node)) add()
      return isSum(node) ? each([node.left, node.right]) : out
    case 'MemberExpression': case 'OptionalMemberExpression':
      if (isUrl(node.object)) return placesOf(node.object, out)
      add()
      return out
    case 'NewExpression':
      return isUrl(node) ? placesOf(node.arguments[0], out, node.arguments.length > 1) : out
    case 'CallExpression': case 'OptionalCallExpression':
      if (isAsked(node)) {
        add()
        return out
      }
      return isUrl(node.callee.object) ? placesOf(node.callee.object, out) : each(node.arguments, true)
    case 'ArrayExpression':
      return each(node.elements, false)
    case 'ObjectExpression': {
      const from = out.length
      each(node.properties.map((p) => p.value), false)
      if (node.properties.some((p) => nameOf(p.key) === 'uri')) for (const one of out.slice(from)) one.holder = node
      return out
    }
  }
  return out
}

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
/** What an object says of itself. */
const aboutOf = (node) => node.properties.find((p) => /^(title|name|label|heading|alt)$/.test(nameOf(p.key)) && p.value?.type === 'StringLiteral')?.value.value ?? null

/** What `photos.hero` or `photos[0]` is in the object or the list behind `photos`. Null when the code does not write it out. */
export function partOf(node, { property, computed }) {
  while (/^(TS(As|Satisfies)|Parenthesized)Expression$/.test(node.type)) node = node.expression
  const key = computed && !/^(String|Numeric)Literal$/.test(property.type) ? null : nameOf(property)
  if (key === null) return null
  if (node.type === 'ArrayExpression') return node.elements[key] ? { value: node.elements[key], name: null, about: null, short: false } : null
  const found = node.type === 'ObjectExpression' && node.properties.find((p) => p.type === 'ObjectProperty' && !p.computed && nameOf(p.key) === key)
  return found ? { value: found.value, name: key, about: aboutOf(node), short: found.shorthand } : null
}

/**
 * The same all over a file. `lists` are the arrays that a place stands in, from the outer one, `name` is the property or
 * the constant it belongs to, `about` what an object says of itself, `tag` is set inside of a tag, and `short` for `{ photo }`.
 * @returns {Generator<{ node: object, near: boolean, given: boolean, name: string | null, about: string | null, tag: boolean, short: boolean, lists: { at: number, size: number }[] }>}
 */
export function* placesIn(ast) {
  function* visit(node, on) {
    if (/^(Import|ExportAll)/.test(node.type) || (node.type === 'ExportNamedDeclaration' && node.source)) return
    if (/^TS/.test(node.type) && !/(Expression|Assertion)$/.test(node.type)) return
    if (['StringLiteral', 'TemplateLiteral', 'Identifier'].includes(node.type) || isSum(node) || isAsked(node)) yield { node, ...on }
    if (isAsked(node)) return
    if (node.type === 'ArrayExpression') {
      for (const [at, one] of node.elements.entries()) if (one) yield* visit(one, { ...on, lists: [...on.lists, { at, size: node.elements.length }] })
      return
    }
    if (isUrl(node) && node.arguments.length > 1) return yield* visit(node.arguments[0], { ...on, near: true })
    let next = { ...on, near: false, short: false, given: /Call/.test(node.type) || (on.given && !/^(Object|Array|JSX)|Function/.test(node.type)) }
    if (node.type === 'ObjectExpression') next.about = aboutOf(node) ?? on.about
    if (node.type === 'ObjectProperty') next = { ...next, name: nameOf(node.key) ?? on.name, short: node.shorthand }
    if (node.type === 'VariableDeclarator') next.name = nameOf(node.id) ?? on.name
    if (node.type === 'JSXAttribute') next = { ...next, name: nameOf(node.name), tag: true }
    if (node.type === 'JSXElement') next.tag = false
    // The names that a line makes are not places where something stands.
    for (const child of parts(node)) if (!(node.type === 'VariableDeclarator' && child === node.id) && !(/Function|Method/.test(node.type) && node.params?.includes(child))) yield* visit(child, next)
  }
  yield* visit(ast.program, { near: false, given: false, name: null, about: null, tag: false, short: false, lists: [] })
}
