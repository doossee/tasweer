// What a thing of a list can be told, like how wide a column is: by the type that the code gives the list, or else by what its neighbours are told.
import { bare, children } from './nodes.js'
import { SAME_PROPS, toldBy, typeAbove } from './parse.js'

const choice = (name, ...values) => ({ name, kind: 'choice', values, optional: true, fallback: null })
const number = (name) => ({ name, kind: 'number', optional: true, fallback: null })
const flag = (name, fallback = null) => ({ name, kind: 'flag', optional: true, fallback })
const size = (name) => ({ name, kind: 'text', numbers: true, optional: true, fallback: null })

/** What is known of the types of libraries, which are too far to read: a list of things in brackets, or one of them. */
const ANTD = [size('width'), choice('align', 'left', 'center', 'right'), choice('fixed', 'left', 'right'), flag('ellipsis'), flag('hidden')]
const LINE = [flag('disabled'), flag('danger')]
const TAB = [flag('disabled'), flag('closable')]
const GRID = [number('width'), number('flex'), choice('align', 'left', 'center', 'right'), choice('headerAlign', 'left', 'center', 'right'), number('minWidth'), number('maxWidth'), flag('sortable', true), flag('filterable', true), flag('resizable', true)]
const TANSTACK = [number('size'), number('minSize'), number('maxSize'), flag('enableSorting', true), flag('enableHiding', true), flag('enableResizing', true)]
const LIBRARIES = {
  antd: { ColumnsType: [ANTD], TableColumnsType: [ANTD], ColumnType: ANTD, TableColumnType: ANTD, 'TableProps.columns': [ANTD], 'MenuProps.items': [LINE], 'TabsProps.items': [TAB] },
  '@mui/x-data-grid': { GridColDef: GRID, 'DataGridProps.columns': [GRID] },
  '@tanstack/react-table': { ColumnDef: TANSTACK },
}

/** What only the code tells things by. */
const INNER = /(Key|Id|Index|Field|Path)$|^(path|field|accessor|scope|permission|slug|code)$/

export const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.right?.name ?? node?.value ?? null
export const typeIn = (node) => node?.typeAnnotation?.typeAnnotation
const isFunction = (node) => /Function/.test(node?.type)

/** What a file says of types, components and constants, and where it takes the others from. */
const homes = new WeakMap()
export function homeOf({ file, ast }) {
  if (homes.has(ast)) return homes.get(ast)
  const home = { file, ast, types: new Map(), made: new Map(), values: new Map(), from: new Map(), passed: new Map(), stars: [] }
  for (const line of ast.program.body) {
    const d = line.declaration ?? line
    if (d.type === 'TSEnumDeclaration') home.values.set(d.id.name, { node: d })
    if (/^TS(TypeAlias|Interface)Declaration$/.test(d.type)) home.types.set(d.id.name, { node: d.typeAnnotation ?? { type: 'TSTypeLiteral', members: d.body.body, above: d.extends ?? [] }, params: (d.typeParameters?.params ?? []).map(nameOf) })
    if (d.type === 'FunctionDeclaration' && d.id) {
      home.made.set(d.id.name, { fn: d })
      home.values.set(d.id.name, { node: d })
    }
    for (const { id, init } of d.declarations ?? []) {
      if (d.kind === 'const' && init && id.type === 'Identifier') home.values.set(id.name, { node: init })
      const [fn, second] = init?.type === 'CallExpression' ? [init.arguments[0], init.typeParameters?.params[1]] : [bare(init)]
      if (isFunction(fn)) home.made.set(nameOf(id), { fn, given: typeIn(id)?.typeParameters?.params[0] ?? second })
    }
    for (const x of line.specifiers ?? []) {
      if (line.type === 'ImportDeclaration') home.from.set(x.local.name, { source: line.source.value, name: x.imported ? nameOf(x.imported) : 'default' })
      else home.passed.set(nameOf(x.exported), { source: line.source?.value, name: nameOf(x.local) })
    }
    if (line.type === 'ExportDefaultDeclaration') home.passed.set('default', { name: nameOf(d.id ?? d) })
    if (line.type === 'ExportAllDeclaration') home.stars.push(line.source.value)
  }
  homes.set(ast, home)
  return home
}

/**
 * Types that the props of a component speak of, by their names, wherever they are. A name that stands for one thing here and for another there says nothing.
 * One that has no name and is a list of values all the same, like `Ticket['status']`, goes by its node.
 * @param {{ file: string, ast: object }} mod
 * @param {object} props the type of the props
 * @param {Parameters<typeof finder>[0]} read
 * @returns {Promise<{ types: Map<string | object, object>, far: Map<string, object> } | null>} `far` has the trees of the other files. Null when the file itself tells as much
 */
export async function typesFor({ file, ast }, props, read) {
  const [types, far] = [new Map(), new Map()]
  const find = finder(async (source, from) => {
    const found = await read(source, from)
    if (found?.ast) far.set(found.file, found.ast)
    return found
  })
  const { valuesOf } = reader(find)
  const gather = async (node, home, isProps, deep = 0) => {
    const each = async (nodes, isProps) => {
      for (const one of nodes) await gather(one, home, isProps, deep + 1)
    }
    if (!node || deep > DEEP) return
    if (/^TS(Union|Intersection)Type$/.test(node.type)) return each(node.types, isProps)
    if (node.type === 'TSIndexedAccessType' || node.operator === 'keyof') {
      const values = await valuesOf({ node, home })
      return void (values && types.set(node, { type: 'TSUnionType', types: values.map((value) => ({ type: 'TSLiteralType', literal: { type: typeof value === 'string' ? 'StringLiteral' : 'NumericLiteral', value } })) }))
    }
    if (/^TS(ParenthesizedType|TypeOperator)$/.test(node.type)) return each([node.typeAnnotation], isProps)
    // What the things of the props have in them is no setting.
    if (node.type === 'TSTypeLiteral') return isProps && (await each((node.above ?? []).map(typeAbove), true), each(node.members.map(typeIn), false))
    if (node.type !== 'TSTypeReference') return
    const name = nameOf(node.typeName)
    if (SAME_PROPS.test(name)) return each((node.typeParameters ?? node.typeArguments)?.params.slice(0, 1) ?? [], isProps)
    const found = await find('types', name, home)
    if (!found?.node) return
    if (types.has(name)) return void (types.get(name) !== found.node && types.set(name, null))
    types.set(name, found.node)
    await gather(found.node, found.home, isProps, deep + 1)
  }
  await gather(props, homeOf({ file, ast }), true)
  return far.size || [...types.keys()].some((key) => typeof key === 'object') ? { types, far } : null
}

const DEEP = 8
/**
 * What names of types, components and constants stand for, whatever file has them.
 * @param {(source: string, file: string) => Promise<{ file: string, ast: object } | { library: string } | null>} read what a file takes something from
 */
export function finder(read) {
  /** @param {'types' | 'made' | 'values'} kind */
  async function find(kind, name, home, deep = 0) {
    if (home[kind].has(name)) return { ...home[kind].get(name), home }
    const from = home.from.get(name)
    return from ? follow(kind, from, home, deep) : null
  }
  async function follow(kind, { source, name }, home, deep) {
    if (!source) return find(kind, name, home, deep)
    const next = deep < DEEP && (await read(source, home.file))
    if (!next) return null
    if (next.library) return { library: next.library, name }
    const there = homeOf(next)
    if (there[kind].has(name)) return { ...there[kind].get(name), home: there }
    if (there.passed.has(name)) return follow(kind, there.passed.get(name), there, deep + 1)
    for (const star of there.stars) {
      const found = await follow(kind, { source: star, name }, there, deep + 1)
      if (found?.home) return found
    }
    return null
  }
  return find
}

/** Types as they are when all names in them are looked up. One is `{ node, home, binds }`, with what stands for the names in its brackets, or `{ library, name }`. */
export function reader(find) {
  async function open(type, deep = 0) {
    if (!type?.node || deep > DEEP) return type?.library ? type : null
    const { node, home, binds } = type
    const as = (node) => open({ node, home, binds }, deep + 1)
    if (/^TS(Parenthesized|Optional|Rest)Type$|^TSTypeOperator$/.test(node.type) && node.operator !== 'keyof') return as(node.typeAnnotation)
    if (node.type === 'TSUnionType') {
      const some = node.types.filter((t) => !/^TS(Undefined|Null)Keyword$/.test(t.type))
      return some.length === 1 ? as(some[0]) : type
    }
    if (node.type === 'TSIndexedAccessType') {
      const of = { node: node.objectType, home, binds }
      return open(node.indexType.type === 'TSNumberKeyword' ? await elementOf(of) : await memberOf(of, node.indexType.literal?.value), deep + 1)
    }
    if (node.type !== 'TSTypeReference') return type
    const name = nameOf(node.typeName)
    const given = (node.typeParameters ?? node.typeArguments)?.params ?? []
    if (binds?.has(name)) return open(binds.get(name), deep + 1)
    if (/^(Readonly)?Array$/.test(name)) return { ...type, node: { type: 'TSArrayType', elementType: given[0] } }
    if (name === 'Record') return { ...type, node: { type: 'Record', each: given[1] } }
    if (/^(Readonly|Partial|Required|NonNullable|NoInfer|PropsWithChildren|Omit|Pick|FC|FunctionComponent)$/.test(name)) return as(given[0])
    const found = await find('types', name, home)
    if (!found?.home) return found
    return open({ node: found.node, home: found.home, binds: new Map(found.params.flatMap((p, i) => (given[i] ? [[p, { node: given[i], home, binds }]] : []))) }, deep + 1)
  }
  /** @returns {Promise<{ m: object, home: object, binds?: Map<string, object> }[]>} */
  async function membersOf(type, deep = 0) {
    const of = await open(type, deep)
    if (!of?.node || deep > DEEP) return []
    const { node, home, binds } = of
    const all = (nodes) => Promise.all(nodes.map((node) => membersOf({ node, home, binds }, deep + 1)))
    if (/^TS(Intersection|Union)Type$/.test(node.type)) return (await all(node.types)).flat()
    if (node.type !== 'TSTypeLiteral') return []
    const above = await all((node.above ?? []).map(typeAbove))
    return [...node.members.map((m) => ({ m, home, binds })), ...above.flat()]
  }
  async function memberOf(type, name) {
    const of = await open(type)
    if (of?.library) return { library: of.library, name: `${of.name}.${name}` }
    if (of?.node.type === 'Record') return { ...of, node: of.node.each }
    const all = await membersOf(of)
    const own = all.find(({ m }) => m.key && String(nameOf(m.key)) === String(name)) ?? all.find(({ m }) => m.type === 'TSIndexSignature')
    return own ? { ...own, node: typeIn(own.m) } : null
  }
  async function elementOf(type, index = 0) {
    const of = await open(type)
    if (of?.library) return of
    if (of?.node.type === 'TSArrayType') return { ...of, node: of.node.elementType }
    const one = of?.node.type === 'TSTupleType' && of.node.elementTypes[index]
    return one ? { ...of, node: one.type === 'TSNamedTupleMember' ? one.elementType : one } : null
  }
  /** The values that a type allows, where it names them all: `Ticket['status']`, `(typeof TABS)[number]` and `keyof typeof TONES` do that too. */
  async function valuesOf(type, deep = 0) {
    if (!type?.node || deep > DEEP) return null
    const { node, home, binds } = type
    const all = async (nodes) => {
      const found = await Promise.all(nodes.map((node) => valuesOf({ node, home, binds }, deep + 1)))
      return found.length && !found.includes(null) ? found.flat() : null
    }
    if (node.type === 'TSLiteralType') return ['string', 'number'].includes(typeof node.literal.value) ? [node.literal.value] : null
    if (node.type === 'TSUnionType') return all(node.types.filter((t) => !/^TS(Undefined|Null)Keyword$/.test(t.type)))
    if (node.type === 'TSIntersectionType') {
      const [first, ...rest] = await Promise.all(node.types.map((node) => valuesOf({ node, home, binds }, deep + 1)))
      return first && rest.every(Boolean) ? first.filter((value) => rest.every((one) => one.includes(value))) : null
    }
    if (node.type === 'TSParenthesizedType') return all([node.typeAnnotation])
    if (node.operator === 'keyof') {
      const value = await valueOf({ ...type, node: node.typeAnnotation })
      const names = value ? value.type === 'ObjectExpression' && value.properties.map((p) => (p.type === 'ObjectProperty' && !p.computed ? nameOf(p.key) : null)) : (await membersOf({ ...type, node: node.typeAnnotation })).map(({ m }) => nameOf(m.key))
      return names?.length && !names.includes(null) ? names : null
    }
    const listed = node.type === 'TSIndexedAccessType' && (await valueOf({ ...type, node: node.objectType }))
    if (listed) {
      const nodes = listed.type === 'ArrayExpression' ? listed.elements : listed.type === 'ObjectExpression' ? listed.properties.map((p) => p.value) : []
      const values = nodes.map((one) => bare(one)?.value)
      return values.length && values.every((value) => ['string', 'number'].includes(typeof value)) ? values : null
    }
    const of = /^TS(TypeReference|IndexedAccessType)$/.test(node.type) ? await open(type) : null
    return of?.node && of.node !== node ? valuesOf(of, deep + 1) : null
  }
  /** What stands in the code behind `typeof LIST`. Null for any other type. */
  async function valueOf({ node, home }) {
    if (node.type === 'TSParenthesizedType') return valueOf({ node: node.typeAnnotation, home })
    const inside = async (name) => {
      if (name?.type !== 'TSQualifiedName') { const found = await find('values', nameOf(name), home); return found?.node ? bare(found.node) : null }
      const of = await inside(name.left)
      const own = of?.type === 'ObjectExpression' && of.properties.find((p) => p.type === 'ObjectProperty' && !p.computed && nameOf(p.key) === nameOf(name.right))
      return own ? bare(own.value) : null
    }
    return node.type === 'TSTypeQuery' ? inside(node.exprName) : null
  }
  return { open, membersOf, memberOf, elementOf, valuesOf, valueOf }
}

/** The nodes from a file down to one of them. */
function wayTo(node, goal) {
  if (node === goal) return [node]
  for (const child of children(node)) {
    const way = child.start <= goal.start && child.end >= goal.end ? wayTo(child, goal) : null
    if (way) return [node, ...way]
  }
  return null
}

/** Calls that give back what they are given, or what a function in them does. */
const SAME = /^(useMemo|useState|useRef|useCallback|computed|ref|shallowRef|reactive|signal|filter|concat|toReversed|toSorted|slice)$/

/** The type that the code around a list gives it. */
async function typeAt(way, home, types, find) {
  const given = (node) => node && { node, home }
  /** What a component takes under this name. */
  const propOf = async (tag, name) => {
    const found = await find('made', tag, home)
    if (found?.library) return { library: found.library, name: `${tag}Props.${name}` }
    if (!found) return null
    const [param] = found.fn.params
    const type = typeIn(param?.type === 'AssignmentPattern' ? param.left : param) ?? found.given
    return types.memberOf(type ? { node: type, home: found.home } : { ...(await find('types', `${tag}Props`, found.home)) }, name)
  }
  let type = null
  for (const [i, node] of way.slice(0, -1).entries()) {
    const next = way[i + 1]
    if (node.type === 'VariableDeclarator') {
      type = given(typeIn(node.id))
      // One without a type is what the component that gets it takes.
      if (!type && node.id.type === 'Identifier') for (const use of usesOf(way[0], node.id.name)) type ??= await propOf(use.tag, use.name)
    } else if (node.type === 'ClassProperty') type = given(typeIn(node))
    else if (/^TS(As|Satisfies)Expression$/.test(node.type)) type = nameOf(node.typeAnnotation.typeName) === 'const' ? type : given(node.typeAnnotation)
    else if (isFunction(node) || node.type === 'ObjectMethod' || node.type === 'ClassMethod') {
      const of = node.returnType ? null : await types.open(type)
      type = given(node.returnType?.typeAnnotation) ?? (of?.node?.type === 'TSFunctionType' ? { ...of, node: (of.node.typeAnnotation ?? of.node.returnType)?.typeAnnotation } : type)
    } else if (node.type === 'CallExpression') {
      const name = nameOf(node.callee.property ?? node.callee)
      type = given((node.typeParameters ?? node.typeArguments)?.params[0]) ?? (SAME.test(name) ? type : null)
    } else if (node.type === 'ArrayExpression') type = next.type === 'SpreadElement' ? type : await types.elementOf(type, node.elements.indexOf(next))
    else if (node.type === 'ObjectExpression') type = next.type === 'SpreadElement' || next.computed ? null : await types.memberOf(type, nameOf(next.key))
    else if (node.type === 'JSXOpeningElement') type = next.type === 'JSXAttribute' ? await propOf(nameOf(node.name), nameOf(next.name)) : null
    else if (/^(Program|File|ExportNamedDeclaration|VariableDeclaration|JSXElement|JSXFragment|IfStatement)$/.test(node.type)) type = /^(JSX|If)/.test(node.type) ? null : type
    if (type === undefined) type = null
  }
  return type
}
/** Where a component gets what stands under a name of the file: `<Table columns={columns} />`. */
function usesOf(program, name) {
  const found = []
  const visit = (node) => {
    if (node.type === 'JSXOpeningElement') for (const a of node.attributes) if (a.value?.type === 'JSXExpressionContainer' && nameOf(bare(a.value.expression)) === name) found.push({ tag: nameOf(node.name), name: nameOf(a.name) })
    for (const child of children(node)) visit(child)
  }
  visit(program)
  return found
}

/** What an object of the code tells in plain values, and what it leaves to other code. */
export function toldIn(object) {
  const props = {}
  const codes = []
  for (const p of object?.type === 'ObjectExpression' ? object.properties : []) {
    if (p.type !== 'ObjectProperty' || p.computed) p.key && !p.computed && codes.push(nameOf(p.key))
    else {
      const value = bare(p.value)
      const minus = value.type === 'UnaryExpression' && value.operator === '-' && value.argument.type === 'NumericLiteral'
      if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral'].includes(value.type)) props[nameOf(p.key)] = value.value
      else if (minus) props[nameOf(p.key)] = -value.argument.value
      else codes.push(nameOf(p.key))
    }
  }
  return { props, codes }
}

const SIDES = { align: ['left', 'center', 'right'], fixed: ['left', 'right'] }
/** Where no type tells it, the things of a list tell of each other. */
function byOthers(objects) {
  const found = new Map()
  for (const { props } of objects)
    for (const [name, value] of Object.entries(props)) {
      if (found.has(name) || /^(key|id|type|role|className|style)$/.test(name)) continue
      const kind = { string: 'text', number: 'number', boolean: 'flag' }[typeof value]
      found.set(name, SIDES[name]?.includes(value) ? choice(name, ...SIDES[name]) : { name, kind, optional: objects.some((o) => !(name in o.props) && !o.codes.includes(name)), fallback: null })
    }
  return [...found.values()]
}

/**
 * What the things of a list can be told.
 * @param {{ file: string, ast: object, node: object, objects: { props: object, codes: string[] }[] }} list its array in the tree of its file, and what its things are told now
 * @param {Parameters<typeof finder>[0]} read
 * @returns {Promise<import('./parse.js').Prop[]>}
 */
export async function settingsOf({ file, ast, node, objects }, read) {
  const find = finder(read)
  const types = reader(find)
  const home = homeOf({ file, ast })
  const way = wayTo(ast.program, node)
  const type = way && (await types.elementOf(await typeAt(way, home, types, find)))
  const all = await typed(type)
  return (all ?? byOthers(objects)).filter(({ name }) => !INNER.test(name))

  async function typed(type) {
    const of = await types.open(type)
    if (!of) return null
    if (of.library) {
      const known = LIBRARIES[of.library]?.[of.name]
      return (Array.isArray(known?.[0]) ? known[0] : known) ?? null
    }
    const members = await types.membersOf(of)
    if (!members.length) return null
    // The names in them are looked up before, and what is read is read at once.
    const names = new Map()
    const gather = async (node, home, deep = 0) => {
      const name = node.type === 'TSTypeReference' && nameOf(node.typeName)
      const found = name && !names.has(name) && deep < DEEP && (await find('types', name, home))
      if (found?.node) {
        names.set(name, found.node)
        await gather(found.node, found.home, deep + 1)
      }
      for (const child of children(node)) await gather(child, home, deep)
    }
    for (const { m, home } of members) if (m.type === 'TSPropertySignature' && m.typeAnnotation) await gather(typeIn(m), home)
    return toldBy(members.map(({ m }) => m), names)
  }
}
