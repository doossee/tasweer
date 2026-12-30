// What the code of a translation file does with the phrases in it: which words it lays over which others.
import { parse } from '@babel/parser'
import { bare, children } from './parse.js'

const CODES = new Set('ab af ak am ar as az be bg bn bs ca cs cy da de el en eo es et eu fa fi fr ga gl gu he hi hr hu hy id is it ja ka kk km kn ko ky lo lt lv mk ml mn mr ms my nb ne nl nn no pa pl ps pt ro ru sd si sk sl so sq sr sv sw ta te tg th tk tl tr tt ug uk ur uz vi zh zu'.split(' '))
export const isLocale = (s) => /^[a-z]{2}([-_]\w{2,4})?$/i.test(s) && CODES.has(s.slice(0, 2).toLowerCase())

export const unwrap = (n) => {
  const node = bare(n)
  return node?.type === 'CallExpression' ? unwrap(node.arguments[0]) : node
}
export const keyOf = (p) => (p.type === 'ObjectProperty' && !p.computed ? String(p.key.name ?? p.key.value) : null)
/** The property at the end of a way through an object. */
export const propertyAt = (object, way) =>
  way.reduce((p, key) => {
    const box = unwrap(p?.value)
    return box?.type === 'ObjectExpression' ? box.properties.findLast((own) => keyOf(own) === key) : null
  }, { value: object })
export const valueAt = (object, way) => unwrap(propertyAt(object, way)?.value)
const isExports = (n) => n?.type === 'AssignmentExpression' && n.left.object?.name === 'module' && n.left.property.name === 'exports'
/** Words that are written out. Those that the code puts together are null. */
export const textOf = (n) => (n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null)
/** The phrases of an object, each with the way to it. `at` is where its words begin. */
export function phrasesOf(object, prefix = []) {
  return object.properties.flatMap((p) => {
    const key = keyOf(p)
    const value = key !== null && unwrap(p.value)
    if (!value) return []
    if (value.type === 'ObjectExpression') return phrasesOf(value, [...prefix, key])
    return textOf(value) === null ? [] : [{ path: [...prefix, key], value: textOf(value), start: p.start, end: p.end, at: value.start }]
  })
}

/**
 * The objects with phrases in a module, and `laid`: which of them, from the place `inner` on, take the place of the
 * phrases at the end of the way `to`. The code does not run here. A name stands for what the code has put into it:
 * - `way`: names on the way to phrases that were read before, `resources.ru.translation`. A name that only a running page knows is null
 * - `at`, `inner`: a place in an object of this file
 * - `word`: a string, `items`: a list
 *
 * `top` objects stand on their own, `whole` ones are given to the library as all it has to know, and `lone` is a single
 * phrase, `ru.menu.exit = "…"`, with no room for another one.
 */
export function readModule(code, typed) {
  const { program } = parse(code, { sourceType: 'module', plugins: typed ? ['typescript'] : [] })
  const laid = []
  // An edit remembers its object by number, so each kind has numbers of its own.
  const [tops, given, others] = [[], [], []]
  const noted = new Map()
  let known = new Map()

  const note = (node, list = others, object = node) => {
    if (!noted.has(node)) {
      noted.set(node, { node: object, ...(list === tops && { top: true }), ...(object !== node && { lone: true }) })
      list.push(noted.get(node))
    }
    return noted.get(node)
  }
  const partOf = (value, name) => value && { ...(value.way && { way: [...value.way, name] }), ...(value.at && { at: value.at, inner: [...value.inner, name] }) }

  const namesIn = ({ at, inner }) => {
    const object = valueAt(at.node, inner)
    return object?.type === 'ObjectExpression' ? object.properties.map(keyOf).filter((key) => key !== null) : []
  }
  function meaning(n) {
    const node = bare(n)
    switch (node?.type) {
      case 'Identifier': return known.get(node.name) ?? { way: [node.name] }
      case 'ArrayExpression': return { items: node.elements.map(meaning) }
      case 'ObjectExpression': return { at: note(node), inner: [] }
      case 'LogicalExpression': return meaning(node.left)
      case 'MemberExpression':
      case 'OptionalMemberExpression': return partOf(meaning(node.object), node.computed ? (meaning(node.property)?.word ?? null) : node.property.name)
      case 'CallExpression': {
        const [, list] = (node.callee.object?.name === 'Object' && /^(entries|keys|values)$/.exec(node.callee.property.name)) || []
        const value = list && meaning(node.arguments[0])
        const each = { keys: (word) => word, values: (_, own) => own, entries: (word, own) => ({ items: [word, own] }) }[list]
        return value?.at && { items: namesIn(value).map((word) => each({ word }, partOf(value, word))) }
      }
      default: return textOf(node) === null ? undefined : { word: textOf(node) }
    }
  }

  /** `const ru = resources.ru.translation`: a name that is a language stands for it. */
  const called = (name, value) => {
    if (!isLocale(name)) return value
    const at = value?.way?.findIndex((s) => s !== null && isLocale(s)) ?? -1
    const rest = at < 0 ? [] : value.way.slice(at + 1)
    return { ...value, way: [at < 0 ? name : value.way[at], ...rest.slice(rest[0] === 'translation' ? 1 : 0)] }
  }
  const bind = (to, value) => {
    if (to?.type === 'Identifier') known.set(to.name, value ?? { way: [null] })
    else if (to?.type === 'AssignmentPattern') bind(to.left, value)
    else if (to?.type === 'ArrayPattern') to.elements.forEach((e, i) => bind(e, value?.items?.[i]))
    else if (to?.type === 'ObjectPattern') for (const p of to.properties) if (keyOf(p) !== null) bind(p.value, partOf(value, keyOf(p)))
  }
  /** Names that are given inside stay inside. */
  const inside = (names, body) => {
    const before = known
    known = new Map(known)
    for (const [to, value] of names) bind(to, value)
    run(body)
    known = before
  }

  /** Words from another place of the file. */
  const hand = (to, value) => value?.at && laid.push({ at: value.at, to, inner: value.inner })
  const lay = (to, n, list, line) => {
    const node = bare(n)
    if (!to) return
    if (node.type === 'ObjectExpression') {
      // `ru.menu ||= {}` says nothing yet.
      if (list === given || node.properties.length) hand(to, { at: note(node, list), inner: [] })
      const parts = (object, way) => {
        for (const p of object.properties) {
          const value = bare(p.value)
          if (p.type === 'SpreadElement') hand(way, meaning(p.argument))
          else if (value?.type === 'ObjectExpression') parts(value, [...way, keyOf(p)])
          else if (/^(Identifier|MemberExpression)$/.test(value?.type)) hand([...way, keyOf(p)], meaning(value))
        }
      }
      parts(node, to)
    } else if (textOf(node) === null) hand(to, meaning(node))
    else if (line && to.at(-1) !== null) hand(to.slice(0, -1), { at: note(node, others, { type: 'ObjectExpression', properties: [{ type: 'ObjectProperty', key: { value: to.at(-1) }, value: node, start: line.start, end: line.end }] }), inner: [] })
  }

  /** `lang !== "en"`, when it is known. */
  const isTrue = ({ type, operator, left, right }) => {
    const [a, b] = type === 'BinaryExpression' ? [meaning(left)?.word, meaning(right)?.word] : []
    return a === undefined || b === undefined ? null : /^===?$/.test(operator) ? a === b : /^!==?$/.test(operator) ? a !== b : null
  }

  /** Goes through the code the way it runs. @returns {true | void} when it goes no further here */
  function run(node) {
    switch (node.type) {
      case 'ContinueStatement': case 'BreakStatement': return true
      case 'ReturnStatement': return node.argument && run(node.argument), true
      case 'BlockStatement': return node.body.some(run) || undefined
      case 'IfStatement': {
        const sure = isTrue(node.test)
        if (sure !== null) return sure ? run(node.consequent) : node.alternate ? run(node.alternate) : undefined
        break
      }
      case 'ForOfStatement': case 'ForInStatement': {
        const over = meaning(node.right)
        const items = node.type === 'ForOfStatement' ? over?.items : over?.at && namesIn(over).map((word) => ({ word }))
        for (const item of items ?? [undefined]) inside([[node.left.declarations?.[0].id ?? node.left, item]], node.body)
        return
      }
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': case 'ObjectMethod': case 'ClassMethod':
        return void inside(node.params.map((p) => [p]), node.body)
      case 'VariableDeclarator': {
        const object = unwrap(node.init)
        const value = object?.type === 'ObjectExpression' ? { ...(node.id.name && { way: [node.id.name] }), at: note(object), inner: [] } : meaning(node.init)
        bind(node.id, node.id.name ? called(node.id.name, value) : value)
        break
      }
      case 'AssignmentExpression':
        if (/^(\|\||\?\?)?=$/.test(node.operator) && !isExports(node)) lay(meaning(node.left)?.way, node.right, others, node)
        break
      case 'CallExpression': {
        const name = node.callee.property?.name ?? node.callee.name ?? ''
        const [first, second, third] = node.arguments
        if (name === 'forEach' && meaning(node.callee.object)?.items && first?.params) {
          for (const item of meaning(node.callee.object).items) inside([[first.params[0], item]], first.body)
          return
        }
        if (name === 'addResourceBundle') third && lay([meaning(first)?.word ?? null, meaning(second)?.word ?? ''], third, given)
        else if (/assign|merge/i.test(name) && first) for (const words of node.arguments.slice(1)) lay(meaning(first)?.way, words, given)
        else if (/^(init|createInstance)$/.test(name) && bare(first)?.type === 'ObjectExpression') {
          const all = meaning(propertyAt(bare(first), ['resources'])?.value)
          if (all?.at && !all.inner.length) all.at.whole = true
        }
      }
    }
    for (const child of children(node)) run(child)
  }

  for (const node of program.body) {
    if (node.type === 'ImportDeclaration') {
      const from = node.source.value.split('/').filter((p) => !/^\.*$/.test(p))
      const way = from.slice(from.findLastIndex(isLocale))
      for (const s of node.specifiers) known.set(s.local.name, called(s.local.name, { way: s.imported?.name && s.imported.name !== from.at(-1) ? [...way, s.imported.name] : way }))
    }
    const d = node.type.startsWith('Export') ? node.declaration : isExports(node.expression) ? node.expression.right : node
    for (const [name, value] of d?.type === 'VariableDeclaration' ? d.declarations.map((v) => [v.id.name, v.init]) : [[null, d]]) {
      const object = unwrap(value)
      if (object?.type !== 'ObjectExpression') continue
      const at = Object.assign(note(object, tops), { name })
      if (name) known.set(name, { way: [name], at, inner: [] })
    }
  }
  program.body.forEach(run)
  const objects = [...tops, ...given, ...others]
  return { objects, laid: laid.map(({ at, ...place }) => ({ index: objects.indexOf(at), ...place })) }
}
