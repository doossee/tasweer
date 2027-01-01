// Where an app on React Native says how its blocks look: tables that `StyleSheet.create` makes, objects that have a name, and those that stand in the tags.
import { called as meantBy, nameOf, returnsOf, takenFrom, workedOut } from '../looks.js'
import { bare, children } from '../nodes.js'
import { MARK } from '../parse.js'
import { isKey } from './styles.js'

/** Attributes that dress a tag or a part of it: `style`, `contentContainerStyle`. */
const DRESS = /(^s|S)tyle$/
/** What makes a table of styles, and where it has to come from. A library may have something else by such a name. */
const SHEETS = { StyleSheet: /^react-native(-web)?$/, ScaledSheet: /^react-native-size-matters$/ }
/** What makes them once it is told of a theme: `makeStyles((theme) => ({ … }))`. What is called like `useAnimatedStyle` is about something that moves. */
const MAKER = /^(?!use[A-Z]).*styles?$/i
/** So many names may lead from one to another. */
const DEEP = 8

/**
 * One style of the code. `node` is the object that says it, and null where the code works that out.
 * @typedef {{ key: string, node: import('@babel/types').ObjectExpression | null, table: string | null, entry: string | null, id?: string, prop?: string }} Place
 * @typedef {{ key: string, name: string, node: import('@babel/types').ObjectExpression, whole: import('@babel/types').Node, isMade: boolean, isInside: boolean, isOpen: boolean }} Table `whole` is the code that gives it, `isMade` where a sheet has made it, and `isInside` where a function makes it anew.
 *   One that `isOpen` can have more styles, and all of the file asks for them by its name
 * What a tag is told, in the order that it is told that: a style by its key, one of a table that only the running page knows, one that comes from whoever uses the component, or something that the code works out.
 * @typedef {{ isMaybe?: boolean } & ({ key: string } | { any: string } | { given: string } | { far: { source: string, name: string, entry?: string | null } } | { isCode: true })} Part
 * @typedef {{ id: string, prop: string, attr: object, parts: Part[], given: Set<import('@babel/types').Node> }} Dress `given` are the pieces of the code that stand for what comes from outside
 * @typedef {{ id: string } & ({ key: string } | { any: string } | { far: { source: string, name: string, entry?: string | null } })} Use a style that the code asks for in another way than as the one of a tag: `{ ...styles.card, margin: 3 }`. `id` is the block that this is for, or the file
 */

const isLook = ({ type, properties }) => type === 'ObjectExpression' && properties.some((p) => p.type === 'ObjectProperty') && properties.every((p) => p.type === 'SpreadElement' || (p.type === 'ObjectProperty' && isKey(nameOf(p))))
/** Whether an object without any sign of that is a table of styles: it has nothing else in it. */
const isTable = ({ type, properties }) =>
  type === 'ObjectExpression' && properties.length > 0 && properties.every((p) => p.type === 'ObjectProperty' && nameOf(p) !== null && bare(p.value).type === 'ObjectExpression' && (isLook(bare(p.value)) || !bare(p.value).properties.length)) && properties.some((p) => isLook(bare(p.value)))
const isFunction = (node) => /Function/.test(node?.type)
const isWrap = (node) => /^TS(As|Satisfies|NonNull)Expression$|^ParenthesizedExpression$/.test(node.type)
/** What this file calls by a name. Other files may know it too: whoever has a style is counted in all of them. */
const called = (name, at) => meantBy(name, at, true)
const calleeOf = ({ callee }) => (callee.type === 'MemberExpression' ? callee.property.name : callee.name) ?? ''

/** What the nearest thing around is called that has a name. */
function calledIn(way) {
  for (const node of way.toReversed()) {
    const name = node.type === 'AssignmentExpression' ? (node.left.property ?? node.left).name : /^(VariableDeclarator|FunctionDeclaration)$/.test(node.type) ? node.id?.name : /^Class(Private)?Property$/.test(node.type) ? node.key.name : node.type === 'ExportDefaultDeclaration' ? 'default' : null
    if (name) return name
  }
  return 'style'
}
/** Whether an object is what a name stands for, or what a function of that name gives back. */
function isNamed(node, way) {
  let [at, i] = [node, way.length - 1]
  const out = () => { while (i >= 0 && isWrap(way[i])) at = way[i--] }
  out()
  let holder = way[i]
  if (holder?.type === 'ReturnStatement' || (isFunction(holder) && holder.body === at)) {
    while (i >= 0 && !isFunction(way[i])) i--
    if (way[i]?.type === 'FunctionDeclaration') return true
    at = way[i--]
    out()
    holder = way[i]
    if (holder?.type === 'CallExpression') {
      const name = calleeOf(holder)
      if (MAKER.test(name)) return true
      if (name !== 'useMemo') return false
      at = way[i--]
      out()
      holder = way[i]
    }
  }
  return /^(VariableDeclarator|AssignmentExpression|ClassProperty|ExportDefaultDeclaration)$/.test(holder?.type) || (holder?.type === 'CallExpression' && MAKER.test(calleeOf(holder)))
}

/** Whether a type says already what a sheet has in it: with one more it would be wrong. */
const isClosed = ({ type, typeAnnotation: said }) => /^TS(As|Satisfies|TypeAssertion)/.test(type) && said?.typeName?.name !== (type === 'TSSatisfiesExpression' ? 'Record' : 'const')
/** Whether more styles can come into a sheet, and be asked for by its name from any place of the file: `const styles = StyleSheet.create({ … })`. */
function isOpenSheet(node, way) {
  const made = way.at(-1)
  if (made?.type !== 'VariableDeclarator' || made.id.type !== 'Identifier' || made.id.typeAnnotation || node.typeParameters || node.typeArguments || isClosed(node.arguments[0])) return false
  return way.slice(0, -1).every(({ type, kind }) => /^(Program|ExportNamedDeclaration)$/.test(type) || (type === 'VariableDeclaration' && kind === 'const'))
}

/** A style in a tag goes by its number there. Among the drafts another one may come before it, or one may go: from then on each has its number with it, as blocks have their addresses, and no file gets that. */
export const numbered = (n) => ` /* ${MARK}="${n}" */`
const NUMBER = new RegExp(`^ /\\* ${MARK}="(\\d+)" \\*/`)
/** What stands behind the brace of a style with its number, and the number. */
export const numberIn = (code, { start }) => code.slice(start + 1, start + 40).match(NUMBER) ?? []

const known = new WeakMap()
/**
 * All styles of a file, and what its tags are told of them.
 * @param {ReturnType<typeof import('../parse.js').parseModule>} mod
 * @returns {{ places: Map<string, Place>, tables: Map<string, Table>, dresses: Dress[], uses: Use[] }}
 */
export function placesIn(mod) {
  if (!known.has(mod)) known.set(mod, read(mod))
  return known.get(mod)
}

/** The styles that stand in a tag, by their numbers there. */
export function numbersIn(mod, id, prop) {
  const at = `${id}/${prop}/`
  return new Map([...placesIn(mod).places.values()].flatMap((place) => (place.key.startsWith(at) ? [[Number(place.key.slice(at.length)), place]] : [])))
}

function read(mod) {
  const { ast, code, file, imports } = mod
  const places = new Map()
  const tables = new Map()
  const dresses = []
  const uses = []
  if (!ast?.program || mod.sfc || mod.dart) return { places, tables, dresses, uses }
  const sourceOf = (name) => imports.find(({ local }) => local === name)
  /** What each object stands for, by the key of a table or of a single style. */
  const byNode = new Map()
  const free = (name) => {
    let [key, n] = [`${file}#${name}`, 1]
    while (tables.has(key) || places.has(key)) key = `${file}#${name}~${++n}`
    return key
  }
  const isSheet = ({ callee, arguments: [given] }) => {
    if (callee.type !== 'MemberExpression' || callee.property.name !== 'create' || !given) return false
    const name = callee.object.property?.name ?? callee.object.name
    const from = sourceOf(callee.object.object?.name ?? callee.object.name)
    return Object.hasOwn(SHEETS, name ?? '') && (!from || SHEETS[name].test(from.source)) && bare(given).type === 'ObjectExpression'
  }
  const addTable = (node, whole, way, isMade) => {
    const name = calledIn(way)
    const key = free(name)
    tables.set(key, { key, name, node, whole, isMade, isInside: way.some(isFunction), isOpen: isMade && key === `${file}#${name}` && isOpenSheet(whole, way) })
    byNode.set(node, key)
    for (const p of node.properties) {
      const entry = p.type === 'ObjectProperty' ? nameOf(p) : null
      if (entry === null) continue
      const said = bare(p.value)
      const own = said.type === 'ObjectExpression' ? said : null
      if (own) byNode.set(own, `${key}.${entry}`)
      places.set(`${key}.${entry}`, { key: `${key}.${entry}`, node: own, table: key, entry: String(entry) })
    }
  }
  const ids = new Map([...mod.elements.values()].map((el) => [el.node, el.id]))
  const attrs = []
  const visit = (node, way) => {
    if (node.type === 'CallExpression' && isSheet(node)) addTable(bare(node.arguments[0]), node, way, true)
    else if (node.type === 'ObjectExpression' && !byNode.has(node) && (isTable(node) || isLook(node)) && isNamed(node, way)) {
      if (isTable(node)) addTable(node, node, way, false)
      else {
        const key = free(calledIn(way))
        places.set(key, { key, node, table: null, entry: null })
        byNode.set(node, key)
      }
    }
    if (node.type === 'JSXElement' && ids.has(node))
      for (const attr of node.openingElement.attributes)
        if (attr.type === 'JSXAttribute' && DRESS.test(attr.name.name) && attr.value?.type === 'JSXExpressionContainer') attrs.push({ id: ids.get(node), prop: attr.name.name, attr, way: [...way, node] })
    const next = [...way, node]
    for (const child of children(node)) visit(child, next)
  }
  visit(ast.program, [])

  /** What a name of another file stands for. */
  const farOf = (name) => { const from = sourceOf(name); return from ? { source: from.source, name: from.imported } : null }
  /** The tables that an expression may be, and null for what is none. */
  const tablesAt = (node, at, deep = 0) => {
    const e = bare(node)
    if (!e || deep > DEEP) return [null]
    if (e.type === 'CallExpression' && isSheet(e)) return [{ key: byNode.get(bare(e.arguments[0])) }]
    if (byNode.has(e)) return tables.has(byNode.get(e)) ? [{ key: byNode.get(e) }] : [null]
    const through = (all) => all.flatMap((found) => (found ? tablesAt(found.node, found, deep + 1) : [null]))
    if (e.type === 'Identifier') {
      const found = called(e.name, at)
      if (found) return through([found])
      const far = farOf(e.name)
      return [far && { far }]
    }
    // `import * as Sheets` has all that the other file gives.
    const whole = /^(Optional)?MemberExpression$/.test(e.type) && !e.computed && bare(e.object).type === 'Identifier' ? farOf(bare(e.object).name) : null
    if (whole?.name === '*') return [{ far: { source: whole.source, name: e.property.name } }]
    const own = workedOut(e)
    if (own) return through(isFunction(own) ? returnsOf(own, at) : [{ ...at, node: own }])
    if (e.type === 'ConditionalExpression') return through([e.consequent, e.alternate].map((way) => ({ ...at, node: way })))
    if (e.type !== 'CallExpression') return [null]
    if (MAKER.test(calleeOf(e)) && e.arguments.length && /Function|^Object/.test(bare(e.arguments[0]).type)) return through(isFunction(bare(e.arguments[0])) ? returnsOf(bare(e.arguments[0]), at) : [{ ...at, node: e.arguments[0] }])
    if (e.callee.type !== 'Identifier') return [null]
    const made = called(e.callee.name, at)
    if (!made) { const far = farOf(e.callee.name); return [far && { far }] }
    // `const useStyles = makeStyles(…)` gives a function that gives the table.
    return isFunction(made.node) ? through(returnsOf(made.node, made)) : through([made])
  }

  /** Which styles the code means by `styles.card`, or by `styles[name]`, when the name is null. */
  const asked = (node, name, at) => tablesAt(node, at).flatMap((one) => (!one ? [] : one.far ? [{ far: { ...one.far, entry: name } }] : name === null ? [{ any: one.key }] : [places.has(`${one.key}.${name}`) ? { key: `${one.key}.${name}` } : { isCode: true }]))
  const entryOf = ({ computed, property }) => (computed ? (property.type === 'StringLiteral' ? property.value : null) : property.name)
  /** What the styles of the tags have asked for. */
  const met = new Set()

  const read = (dress, at) => {
    let n = 0
    const isCode = [{ isCode: true }]
    const maybe = (parts) => parts.map((part) => ({ ...part, isMaybe: true }))
    const given = (node, name) => { dress.given.add(node); return [{ given: name }] }
    /** @returns {Part[]} */
    const partsOf = (node, at, deep = 0) => {
      const e = bare(node)
      if (!e || deep > DEEP) return isCode
      const go = (next, where = at) => partsOf(next, where, deep)
      const through = (all) => { const parts = all.flatMap((found) => (found ? partsOf(found.node, found, deep + 1) : isCode)); return all.length > 1 ? maybe(parts) : parts }
      if (e.type === 'ObjectExpression') {
        if (!byNode.has(e)) {
          const keyOf = (number) => `${dress.id}/${dress.prop}/${number}`
          let key = keyOf(numberIn(code, e)[1] ?? n++)
          while (places.has(key)) key = keyOf(n++)
          byNode.set(e, key)
          places.set(key, { key, node: e, table: null, entry: null, id: dress.id, prop: dress.prop })
        }
        return [{ key: byNode.get(e) }]
      }
      if (e.type === 'ArrayExpression') return e.elements.filter(Boolean).flatMap((one) => (one.type === 'SpreadElement' ? isCode : go(one)))
      if (e.type === 'ConditionalExpression') return maybe([...go(e.consequent), ...go(e.alternate)])
      if (e.type === 'LogicalExpression') return maybe([...(e.operator === '&&' ? [] : go(e.left)), ...go(e.right)])
      if (isFunction(e)) return through(returnsOf(e, at))
      if (e.type === 'NullLiteral' || e.type === 'BooleanLiteral' || e.name === 'undefined') return []
      if (e.type === 'Identifier') {
        const found = called(e.name, at)
        if (found) return through([found])
        const far = farOf(e.name)
        if (far) return [{ far }]
        // `const { card } = styles`
        const out = takenFrom(e.name, at)
        const its = out && asked(out.node, out.key, out)
        if (its?.length) { met.add(out.node); return its.length > 1 ? maybe(its) : its }
        return DRESS.test(e.name) ? given(e, e.name) : isCode
      }
      if (e.type === 'CallExpression') {
        // What is meant for phones alone is not what the page shows.
        if (calleeOf(e) === 'select' && e.callee.object?.name === 'Platform' && bare(e.arguments[0])?.type === 'ObjectExpression') {
          const ways = bare(e.arguments[0]).properties
          const its = ways.some(({ type }) => type !== 'ObjectProperty') ? null : (ways.find((way) => nameOf(way) === 'web') ?? ways.find((way) => nameOf(way) === 'default'))
          return its === null ? isCode : its ? go(its.value) : []
        }
        if (/^(flatten|compose)$/.test(calleeOf(e)) && e.arguments.every((one) => one.type !== 'SpreadElement')) return e.arguments.flatMap((one) => go(one))
        const own = workedOut(e)
        if (own) return through(isFunction(own) ? returnsOf(own, at) : [{ ...at, node: own }])
        const made = e.callee.type === 'Identifier' ? called(e.callee.name, at) : null
        if (made && isFunction(made.node)) return through(returnsOf(made.node, made))
        // `themed($box)`: what becomes of a style there only the code knows, and the page shows whether it is this one.
        const told = e.arguments.flatMap((one) => (/^(Identifier|MemberExpression|ArrayExpression)$/.test(bare(one).type) ? go(one) : [])).filter((part) => part.key || part.given)
        return told.length ? [...told, ...isCode] : isCode
      }
      if (!/^(Optional)?MemberExpression$/.test(e.type)) return isCode
      const name = entryOf(e)
      const parts = asked(e.object, name, at)
      if (!parts.length) return name && DRESS.test(name) ? given(e, name) : isCode
      met.add(e)
      return parts.length > 1 || name === null ? maybe(parts) : parts
    }
    dress.parts = partsOf(dress.attr.value.expression, at)
  }
  for (const { way, ...one } of attrs) {
    const dress = { ...one, parts: [], given: new Set() }
    read(dress, { code, way })
    dresses.push(dress)
  }
  /** Whoever has a style without wearing it himself. */
  const seek = (node, way) => {
    const isAsked = /^(Optional)?MemberExpression$/.test(node.type)
    const isOut = node.type === 'VariableDeclarator' && node.id.type === 'ObjectPattern' && node.init && !met.has(bare(node.init))
    const names = isOut ? node.id.properties.map((p) => (p.type === 'ObjectProperty' ? nameOf(p) : null)) : isAsked && !met.has(node) ? [entryOf(node)] : []
    const found = names.flatMap((name) => asked(isOut ? node.init : node.object, name, { code, way }))
    const near = found.length ? way.findLast((one) => ids.has(one)) : null
    for (const one of found) if (!one.isCode) uses.push({ ...one, id: near ? ids.get(near) : file })
    // `Sheets.main` is a part of `Sheets.main.card`, and says nothing by itself.
    for (const child of children(node)) if (child !== node.object || !(met.has(node) || found.length)) seek(child, [...way, node])
  }
  seek(ast.program, [])
  return { places, tables, dresses, uses }
}

const SIGN = '__tsvLook'
/** Signs for the page, by which it is known there which of its styles comes from where in the code. Nothing moves to another line with them. */
export function signLooks(s, mod) {
  const { places, tables } = placesIn(mod)
  const sign = ({ start, end }, key, isTable) => s.appendLeft(start, `${SIGN}(${JSON.stringify(key)}, `).prependRight(end, isTable ? ', true)' : ')')
  for (const { key, whole } of tables.values()) sign(whole, key, true)
  for (const { key, node, table } of places.values()) if (!table && node) sign(node, key, false)
  if (tables.size || places.size) s.append(`\nfunction ${SIGN}(key, made, isTable) { return globalThis.__tasweerLook ? globalThis.__tasweerLook(key, made, isTable) : made }`)
}
