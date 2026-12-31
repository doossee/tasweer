// What a thing of a list can be told, like how wide a column is: by the type that the code gives the list, or else by what its neighbours are told.
import { bare, children } from './nodes.js'
import { toldBy } from './parse.js'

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

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.right?.name ?? node?.value ?? null
const typeIn = (node) => node?.typeAnnotation?.typeAnnotation
const isFunction = (node) => /Function/.test(node?.type)

/** What a file says of types, components and constants, and where it takes the others from. */
const homes = new WeakMap()
export function homeOf({ file, ast }) {
  if (homes.has(ast)) return homes.get(ast)
  const home = { file, ast, types: new Map(), made: new Map(), values: new Map(), from: new Map(), passed: new Map(), stars: [] }
  for (const line of ast.program.body) {
    const d = line.declaration ?? line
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
function reader(find) {
  async function open(type, deep = 0) {
    if (!type?.node || deep > DEEP) return type?.library ? type : null
    const { node, home, binds } = type
    const as = (node) => open({ node, home, binds }, deep + 1)
    if (/^TS(Parenthesized|Optional|Rest)Type$|^TSTypeOperator$/.test(node.type)) return as(node.typeAnnotation)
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
    const above = await all((node.above ?? []).map((x) => ({ type: 'TSTypeReference', typeName: x.expression, typeParameters: x.typeParameters })))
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
  return { open, membersOf, memberOf, elementOf }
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
