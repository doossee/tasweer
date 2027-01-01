// What a component cannot do without, by its types, whatever file has them. The editor makes up things like that for its samples.
import { bare } from './nodes.js'
import { finder, homeOf, nameOf, reader, typeIn } from './settings.js'

/**
 * All things of a `list` and a `set` are of one shape, a `row` has its own for each place and a `thing` for each name, and `call` is a function that gives one back.
 * `one` is a certain value, `words` a function that has the words for a phrase, `block` whatever can be drawn, and `drawing` what draws an icon.
 * Whoever uses the component gives names to a `pick`, one out of several, and to all that is in a `record`: a call that `reads` takes something out of one.
 * Nothing is known of an `other`, but that something has to be there.
 * @typedef {{ is: 'text' | 'number' | 'flag' | 'date' | 'words' | 'block' | 'drawing' | 'map' | 'pick' | 'other' }
 *   | { is: 'one', value: string | number | boolean | null }
 *   | { is: 'list' | 'set', of: Shape | null }
 *   | { is: 'call', of: Shape | null, reads?: true }
 *   | { is: 'record', of: Record<string, Shape & { optional?: true }> }
 *   | { is: 'row', of: (Shape | null)[] }
 *   | { is: 'thing', of: Record<string, Shape & { optional?: true }> }} Shape
 */

/** Names of types that come with the language or a library, which are too far to read. */
const KNOWN = [
  [/^(ReactNode|ReactElement|Element|VNode|ReactPortal)$/, () => ({ is: 'block' })],
  // The address of a page, as expo-router has it.
  [/^Href$/, () => ({ is: 'text' })],
  [/^(FC|FunctionComponent|ElementType|ComponentClass|ForwardRefExoticComponent|SVGR?Icon|\w*ComponentType|\w*Icon(Type)?)$/, () => ({ is: 'drawing' })],
  [/^Date$/, () => ({ is: 'date' })],
  [/^TFunction$/, () => ({ is: 'words' })],
  [/^(Readonly)?Map$/, () => ({ is: 'map' })],
  [/^(Readonly)?Set$/, (of) => ({ is: 'set', of })],
  [/RefObject$/, () => ({ is: 'thing', of: { current: { is: 'one', value: null } } })],
  [/^(Dispatch|\w*Handler|\w*Callback)$/, () => ({ is: 'call', of: null })],
]
/** So far into things that hold others, and so far for what they may have or not. */
const DEEP = 7
const SPARE = 4

/**
 * @param {{ file: string, ast: object, name: string }} component
 * @param {Parameters<typeof finder>[0]} read
 * @returns {Promise<Record<string, Shape & { optional?: true }> | null>} what it can be told. Null when its types say nothing of that
 */
export async function shapesOf({ file, ast, name }, read) {
  const find = finder(read)
  const types = reader(find)
  const home = homeOf({ file, ast })
  const made = home.made.get(name)
  const [param] = made?.fn.params ?? []
  const node = typeIn(param?.type === 'AssignmentPattern' ? param.left : param) ?? made?.given
  /** Names that whoever uses the component gives a meaning, with what the code asks of them: `T extends string`. */
  const open = new Map((made?.fn.typeParameters?.params ?? []).map((one) => [one.name?.name ?? one.name, one.constraint ?? null]))
  const given = node ? { node, home } : home.types.has(`${name}Props`) ? { ...home.types.get(`${name}Props`), home } : null
  if (!given) return param || !made ? null : {}
  return (await membersOf(given, 0, [])).of

  /** The open name that a type is, `T`. Null for any other type. */
  function openIn({ node, binds } = {}) {
    const called = node?.type === 'TSTypeReference' && nameOf(node.typeName)
    return binds?.has(called) ? openIn(binds.get(called)) : open.has(called) ? called : null
  }
  /** @returns {Promise<Shape | null>} */
  async function givenAs(name, deep, above) {
    const asked = open.get(name)
    const shape = asked && (await shapeOf({ node: asked, home }, deep + 1, above))
    return !asked || shape?.is === 'thing' ? { is: 'record', of: shape?.of ?? {} } : shape?.is === 'text' ? { is: 'pick' } : shape
  }
  /** A function type, or a method of an object: with what it gives back, and whether it takes that out of a record. */
  async function callOf(fn, { home, binds }, deep, above) {
    const [param] = fn.parameters ?? fn.params ?? []
    const taken = param && openIn({ node: typeIn(param), binds })
    const of = await shapeOf({ node: (fn.typeAnnotation ?? fn.returnType)?.typeAnnotation, home, binds }, deep + 1, above)
    const reads = taken && /^(text|block)$/.test(of?.is) && (await givenAs(taken, deep, above))?.is === 'record'
    return { is: 'call', of, ...(reads && { reads }) }
  }

  /** @returns {Promise<Shape | null>} */
  async function shapeOf(type, deep, above) {
    if (!type?.node || deep > DEEP) return null
    const { node, home, binds } = type
    const name = openIn(type)
    if (name) return givenAs(name, deep, above)
    const as = (node) => shapeOf({ node, home, binds }, deep + 1, above)
    if (node.type === 'TSStringKeyword' || node.type === 'TSTemplateLiteralType') return { is: 'text' }
    if (node.type === 'TSNumberKeyword' || node.type === 'TSBigIntKeyword') return { is: 'number' }
    if (node.type === 'TSBooleanKeyword') return { is: 'flag' }
    if (node.type === 'TSNullKeyword') return { is: 'one', value: null }
    if (node.type === 'TSLiteralType') return node.literal.type === 'TemplateLiteral' ? { is: 'text' } : valueIn(node.literal)
    const [value] = (await types.valuesOf(type)) ?? []
    if (value !== undefined) return { is: 'one', value }
    if (node.type === 'TSFunctionType') return callOf(node, type, deep, above)
    if (node.type === 'TSParenthesizedType') return as(node.typeAnnotation)
    if (node.type === 'TSTypeQuery') return said(await types.valueOf(type), deep)
    if (node.type === 'TSUnionType') {
      const parts = node.types.filter((t) => !/^TS(Undefined|Null)Keyword$/.test(t.type))
      for (const part of parts) {
        const shape = await as(part)
        if (shape) return shape
      }
      return null
    }
    if (node.type === 'TSTypeReference' && !binds?.has(nameOf(node.typeName))) {
      const called = nameOf(node.typeName)
      const isOwn = Boolean((await find('types', called, home))?.home)
      const known = !isOwn && KNOWN.find(([name]) => name.test(called))
      const given = (node.typeParameters ?? node.typeArguments)?.params ?? []
      if (known) return known[1](given[0] ? await as(given[0]) : null)
      const value = !isOwn && (await find('values', called, home))
      if (value?.node?.type === 'TSEnumDeclaration') return valueIn((value.node.body?.members ?? value.node.members)[0]?.initializer) ?? { is: 'one', value: 0 }
    }
    const of = await types.open(type)
    // A row may have rows of its own, and so on.
    if (!of?.node || above.includes(of.node)) return null
    // `string & { brand: 'Id' }` is still a text.
    const plain = of.node.type === 'TSIntersectionType' && of.node.types.find(({ type }) => /^TS(String|Number|BigInt|Boolean)Keyword$/.test(type))
    if (plain) return shapeOf({ ...of, node: plain }, deep + 1, above)
    const under = [...above, of.node]
    if (of.node.type === 'TSArrayType' || of.node.type === 'TSTupleType') {
      const partOf = async (i) => shapeOf(await types.elementOf(of, i), deep + 1, under)
      return of.node.type === 'TSArrayType' ? { is: 'list', of: await partOf(0) } : { is: 'row', of: await Promise.all(of.node.elementTypes.map((_, i) => partOf(i))) }
    }
    if (of.node.type === 'Record') return { is: 'thing', of: {} }
    if (/^TS(TypeLiteral|IntersectionType)$/.test(of.node.type)) return membersOf(of, deep, under)
    return of.node === node ? null : shapeOf(of, deep + 1, above)
  }

  async function membersOf(type, deep, above) {
    const found = {}
    for (const { m, home, binds } of await types.membersOf(type)) {
      const name = m.key && !m.computed && String(nameOf(m.key))
      if (!name || name in found || (m.optional && deep > SPARE)) continue
      const known = m.type === 'TSMethodSignature' ? await callOf(m, { home, binds }, deep, above) : await shapeOf({ node: typeIn(m), home, binds }, deep + 1, above)
      if (known || !m.optional) found[name] = m.optional ? { ...known, optional: true } : (known ?? { is: 'other' })
    }
    return { is: 'thing', of: found }
  }
}

const valueIn = (node) => (/^(String|Numeric|Boolean)Literal$/.test(node?.type) ? { is: 'one', value: node.value } : null)
/** The shape of a value that stands in the code. */
function said(node, deep) {
  const value = bare(node)
  if (!value || deep > DEEP) return null
  if (value.type !== 'ObjectExpression') return valueIn(value)
  const all = value.properties.flatMap((p) => (p.type === 'ObjectProperty' && !p.computed ? [[nameOf(p.key), said(p.value, deep + 1)]] : []))
  return { is: 'thing', of: Object.fromEntries(all.filter(([, shape]) => shape)) }
}
