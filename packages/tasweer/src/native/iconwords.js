// Icons that the code calls by words: `<Ionicons name="cart" />`, and `{ icon: 'cart' }` where a tag takes the name of its icon from there.
import { bare, children } from '../nodes.js'

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
const isMember = ({ type }) => /^(Optional)?MemberExpression$/.test(type)
/** What a value is asked by: `icon` for `item.icon`, and `ICONS` for `ICONS[item.type]`. */
function askedBy(node) {
  const e = bare(node)
  if (e.type === 'Identifier') return [e.name]
  if (/^(Optional)?CallExpression$/.test(e.type)) return askedBy(e.callee)
  return !isMember(e) ? [] : !e.computed ? [e.property.name] : e.property.type === 'StringLiteral' ? [e.property.value] : askedBy(e.object)
}
/**
 * The words that a value of the code may be, in their order, and by which names it is asked for otherwise: `isOpen ? 'close' : icon`.
 * @returns {{ words: import('@babel/types').StringLiteral[], asked: string[] }}
 */
export function meantBy(node) {
  const e = bare(node?.type === 'JSXExpressionContainer' ? node.expression : node)
  if (e?.type === 'StringLiteral') return { words: [e], asked: [] }
  const ways = e?.type === 'ConditionalExpression' ? [e.consequent, e.alternate] : e?.type === 'LogicalExpression' ? [...(e.operator === '&&' ? [] : [e.left]), e.right] : null
  const all = ways?.map(meantBy)
  return { words: all?.flatMap(({ words }) => words) ?? [], asked: all?.flatMap(({ asked }) => asked) ?? (e ? askedBy(e) : []) }
}

const isWord = (node) => meantBy(node).words.length > 0
const calledBy = (node) => (node?.type === 'ArrayPattern' ? calledBy(node.elements[0]) : node?.type === 'AssignmentPattern' ? calledBy(node.left) : isMember(node ?? {}) ? askedBy(node)[0] : node?.type === 'Identifier' ? node.name : null)
/** What a word goes by where it stands: `icon` for `icon="cart"`, `{ icon: 'cart' }` and `icon = isOpen ? 'cart' : 'bag'`. In a table that has nothing but words that is its key and the name of the table. Nothing for words that are compared, or stand for something else. */
function namesOver(way, word) {
  const names = []
  const add = (name) => [...names, ...(name === null || name === undefined ? [] : [String(name)])]
  let at = word
  /** Whether it is what the function around gives back. */
  let isBack = false
  for (const node of way.toReversed()) {
    const { type } = node
    const isFunction = /Function|^(Object|Class)(Private)?Method$/.test(type)
    if (isBack && !isFunction) { at = node; continue }
    if (type === 'ConditionalExpression' && node.test === at) return []
    if (type === 'VariableDeclarator') return add(calledBy(node.id))
    if (type === 'AssignmentExpression' || type === 'AssignmentPattern') return node.right === at ? add(calledBy(node.left)) : []
    if (type === 'JSXAttribute') return add(node.name.name)
    if (/^Class(Private)?Property$/.test(type)) return node.value === at ? add(nameOf(node.key)) : []
    if (type === 'ObjectProperty') {
      if (node.value !== at) return []
      if (!node.computed) names.push(String(nameOf(node.key)))
    } else if (type === 'ObjectExpression') {
      if (!node.properties.every((p) => p.type === 'ObjectProperty' && isWord(p.value))) return names
    } else if (type === 'ReturnStatement') isBack = true
    else if (isFunction) {
      if (!isBack && node.body !== at) return []
      isBack = false
      if (/Declaration$|Method$/.test(type)) return add(nameOf(node.id ?? node.key))
    } else if (/^(Optional)?CallExpression$/.test(type)) {
      if (node.callee === at) return []
      // `useState('cart')` and `useMemo(() => …)` give it back themselves, and any other one is told it.
      const [called] = askedBy(node.callee)
      if (!/^use[A-Z]/.test(called ?? '')) return add(called)
    } else if (!/^(LogicalExpression|ConditionalExpression|ArrayExpression|JSXExpressionContainer|TS(As|Satisfies|NonNull)Expression|ParenthesizedExpression)$/.test(type)) return names
    at = node
  }
  return names
}

const OF_ICON = /icon|glyph|symbol/i
/**
 * Places of a file where one of these words names something by it.
 * @param {ReturnType<typeof import('../parse.js').parseModule>} mod
 * @param {string[] | null} words null for any
 * @param {Set<string>} [asked] by what the tag of the icon asks for its name
 * @returns {{ start: number, end: number, was: string, way: object[], line: number, isAsked: boolean, isOfIcon: boolean }[]} `isOfIcon` where the code says itself that it is an icon
 */
export function wordsIn(mod, words, asked = new Set()) {
  const found = []
  const way = []
  const visit = (node) => {
    if (node.type === 'StringLiteral' && (words?.includes(node.value) ?? true)) {
      const names = namesOver(way, node)
      if (names.length) found.push({ start: node.start, end: node.end, was: node.value, way: [...way, node], line: node.loc.start.line, isAsked: names.some((name) => asked.has(name)), isOfIcon: names.some((name) => OF_ICON.test(name)) })
    }
    way.push(node)
    for (const child of children(node)) visit(child)
    way.pop()
  }
  visit(mod.ast.program)
  return found
}
