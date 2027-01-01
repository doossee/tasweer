// Reads a Vue file into the same tree that a React component has, so that the rest works on both. The script is the body
// of a function, the template is what it returns, `v-for` is a `map` and `v-if` a condition. Every node keeps its place in the
// file. Only what is written back differs, and dialect.js knows how.
import { parse, parseExpression } from '@babel/parser'
import { parse as parseVue } from '@vue/compiler-dom'
import { freeNames, topNames } from './names.js'

export const isVueFile = (file) => /\.vue$/i.test(file ?? '')

/** Kinds of nodes and tags, as the compiler of Vue numbers them. */
const [ELEMENT, TEXT, COMMENT, INTERPOLATION, ATTRIBUTE] = [1, 2, 3, 5, 6]
const COMPONENT = 1
/** What makes nothing of its own on the page, or hands all that it is given to what it shows. */
const UNMARKED = new Set(['template', 'slot', 'Transition', 'TransitionGroup', 'BaseTransition', 'KeepAlive', 'Teleport', 'Suspense', 'RouterView', 'NuxtPage', 'NuxtLayout'])
/** The place of a component that `<template #name>` fills. Null for any other element. */
const slotOf = ({ tag, props }) => {
  const slot = tag === 'template' && props.find((p) => p.type !== ATTRIBUTE && p.name === 'slot')
  return slot ? (slot.arg?.content ?? 'default') : null
}
/** Names that every template knows without the script. */
const KNOWN = new Set('undefined Infinity NaN isFinite isNaN parseFloat parseInt decodeURI decodeURIComponent encodeURI encodeURIComponent Math Number Date Array Object Boolean String RegExp Map Set JSON Intl BigInt console Error Symbol'.split(' '))

/** Something that the tree knows of a node, and that nobody meets who only goes through it. */
export const hidden = (node, more) => {
  for (const [name, value] of Object.entries(more)) Object.defineProperty(node, name, { value, enumerable: false, writable: true })
  return node
}
export const camel = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
export const pascal = (name) => camel(name).replace(/^./, (letter) => letter.toUpperCase()).replace(/[^\w$]/g, '')
/** The names that attributes go by in the tree: those that React has for them. */
const THEIRS = { class: 'className', tabindex: 'tabIndex' }
export const attrName = (name) => THEIRS[name] ?? (/^(data|aria)-/.test(name) ? name : camel(name))

/** What a component is called: by its file, or by the folder of an `index.vue`. */
export function nameOfSfc(file) {
  const parts = file.replace(/\.vue$/i, '').split('/')
  const own = parts.at(-1) === 'index' && parts.length > 1 ? parts.at(-2) : parts.at(-1)
  const name = pascal(own.replace(/[^\w$-]+/g, '-').replace(/^-+|-+$/g, ''))
  return /^[A-Z]/.test(name) ? name : `Page${name}`
}

/** Code of one script, with everything else blank, so that each letter stands where it does in the file. */
export const alone = (code, from, to) => code.slice(0, from).replace(/[^\r\n]/g, ' ') + code.slice(from, to)

const attrOf = (block, name) => block.props.find((p) => p.type === ATTRIBUTE && p.name === name)
const errorOf = (error, line = error.loc?.start.line) => Object.assign(new SyntaxError(error.message), { loc: error.loc?.start, line })

/** The parts of a file: `setup` and `plain` scripts, the template, and what is no code for us: styles, words in `<i18n>`. */
function blocksOf(code) {
  const root = parseVue(code, {
    parseMode: 'sfc', comments: true, whitespace: 'preserve',
    onError: (error) => { throw errorOf(error) },
  })
  const blocks = root.children.filter((c) => c.type === ELEMENT)
  const scripts = blocks.filter((b) => b.tag === 'script' && !attrOf(b, 'src') && b.innerLoc)
  const template = blocks.find((b) => b.tag === 'template' && !attrOf(b, 'src') && ['html', undefined].includes(attrOf(b, 'lang')?.value?.content))
  const [setup, plain] = [scripts.find((b) => attrOf(b, 'setup')), scripts.find((b) => !attrOf(b, 'setup'))]
  return { setup, plain, template, others: blocks.filter((b) => ![setup, plain, template].includes(b)) }
}

/** What stands in the styles of a file, each in the place that Vue counts it by: those with nothing in them are none, and one that is taken from a file has only its place. */
export const stylesOf = (code) =>
  blocksOf(code).others.filter((b) => b.tag === 'style').flatMap((b) => {
    const said = b.innerLoc ? code.slice(b.innerLoc.start.offset, b.innerLoc.end.offset) : ''
    return attrOf(b, 'src') ? [null] : said.trim() ? [said] : []
  })

class Template {
  constructor(code, plugins, imports, flat) {
    Object.assign(this, { code, plugins, imports, flat })
    /** Where code stands between quotes, and which ones: a string in it needs others. */
    this.quoted = []
  }

  at(start, end) {
    const place = (p) => ({ line: p.line, column: p.column - 1, index: p.offset })
    return { start: start.offset, end: end.offset, loc: { start: place(start), end: place(end) } }
  }

  /** An expression of the template. `around` makes one of what is none by itself: `(` and `) => {}` for names. */
  expression({ loc: { start, end }, content }, [before, after] = ['', '']) {
    // Written with `&quot;` it is another text than the one in the file.
    if (this.code.slice(start.offset, end.offset) !== content) return { type: 'OpaqueExpression', raw: content, ...this.at(start, end) }
    const at = { startIndex: start.offset - before.length, startLine: start.line, startColumn: start.column - 1 - before.length }
    return parseExpression(before + content + after, { sourceType: 'module', plugins: this.plugins, ...at })
  }

  /** What an event does may be several lines, and not only an expression. */
  handler(exp) {
    try {
      return this.expression(exp)
    } catch {
      const { start, end } = exp.loc
      const made = this.expression(exp, ['()=>{', '}'])
      return Object.assign(made, this.at(start, end))
    }
  }

  tag(node) {
    const { tag, tagType } = node
    if (tagType !== COMPONENT) return tag
    if (tag.includes('.') || tag === 'component') return tag
    return pascal(tag)
  }

  nameNode(node, offset) {
    const name = this.tag(node)
    const { line, column } = node.loc.start
    // The tag begins right after the bracket of an opening tag. Of the other one only the place in the file matters.
    const place = { start: offset, end: offset + node.tag.length, loc: { start: { line, column }, end: { line, column: column + node.tag.length } } }
    if (!name.includes('.')) return { type: 'JSXIdentifier', name, ...place }
    return name.split('.').reduce((object, property) => {
      const from = object.end === undefined ? offset : object.end + 1
      const one = { type: 'JSXIdentifier', name: property, ...place, start: from, end: from + property.length }
      return object.type ? { type: 'JSXMemberExpression', object, property: one, ...place, end: one.end } : one
    }, {})
  }

  attribute(prop) {
    const place = this.at(prop.loc.start, prop.loc.end)
    const nameAt = (name, start, end) => ({ type: 'JSXIdentifier', name, start, end, loc: place.loc })
    if (prop.type === ATTRIBUTE) {
      const name = nameAt(attrName(prop.name), place.start, place.start + prop.name.length)
      if (!prop.value) return { type: 'JSXAttribute', name, value: null, ...place }
      const at = this.at(prop.value.loc.start, prop.value.loc.end)
      const raw = this.code.slice(at.start, at.end)
      const isQuoted = /^["']/.test(raw)
      const string = { type: isQuoted ? 'StringLiteral' : 'OpaqueExpression', value: prop.value.content, ...at }
      return { type: 'JSXAttribute', name, value: isQuoted ? string : { type: 'JSXExpressionContainer', expression: string, ...at }, ...place }
    }
    const { exp, arg, name } = prop
    const directive = (expression = null) => ({ type: 'JSXDirective', raw: this.code.slice(place.start, place.end), ...(expression && { expression }), ...place })
    if (exp) {
      const quote = this.code[exp.loc.start.offset - 1]
      this.quoted.push({ start: exp.loc.start.offset, end: exp.loc.end.offset, quote })
    }
    // The first three have their code around the element, and names for a slot are known to what is in it.
    if (/^(if|else-if|for|slot)$/.test(name)) return directive()
    if (!exp && name === 'bind' && arg?.isStatic) return { type: 'JSXAttribute', name: nameAt(attrName(arg.content), place.start, place.end), value: { type: 'JSXExpressionContainer', expression: { type: 'Identifier', name: camel(arg.content), ...this.at(arg.loc.start, arg.loc.end) }, ...place }, ...place }
    if (!exp) return directive()
    const expression = name === 'on' ? this.handler(exp) : this.expression(exp)
    if (/^(bind|on)$/.test(name) && !arg) return { type: 'JSXSpreadAttribute', argument: expression, ...place }
    if (!/^(bind|on)$/.test(name) || !arg.isStatic) return directive(expression)
    const own = name === 'on' ? camel(`on-${arg.content.replace(/:/g, '-')}`) : attrName(arg.content)
    const { start, end } = expression.loc && exp.loc
    const isQuoted = /["']/.test(this.code[start.offset - 1])
    const value = { type: 'JSXExpressionContainer', expression, ...this.at(start, end) }
    if (isQuoted) Object.assign(value, { start: value.start - 1, end: value.end + 1 })
    return { type: 'JSXAttribute', name: nameAt(own, place.start, place.start + prop.rawName.length), value, ...place }
  }

  element(node) {
    const place = this.at(node.loc.start, node.loc.end)
    const { code } = this
    const name = this.nameNode(node, place.start + 1)
    const attributes = node.props.filter((p) => p.name !== 'pre').map((p) => this.attribute(p))
    const last = node.props.at(-1)?.loc.end.offset ?? name.end
    const openEnd = code.indexOf('>', last) + 1
    const closeStart = code.slice(openEnd, place.end).match(/<\/[^<>]*>$/)
    const from = closeStart && openEnd + closeStart.index
    const isComponent = node.tagType === COMPONENT
    const made = {
      type: 'JSXElement', ...place,
      openingElement: { type: 'JSXOpeningElement', name, attributes, selfClosing: /\/>$/.test(code.slice(0, openEnd)), start: place.start, end: openEnd, loc: place.loc },
      closingElement: closeStart ? { type: 'JSXClosingElement', name: this.nameNode(node, from + 2), start: from, end: place.end, loc: place.loc } : null,
      children: this.children(node.children),
    }
    const slot = node.props.find((p) => p.type !== ATTRIBUTE && p.name === 'slot' && p.exp)
    const says = node.props.some((p) => p.type !== ATTRIBUTE && /^(html|text|t)$/.test(p.name))
    return hidden(made, {
      isComponent, says, unmarked: UNMARKED.has(this.tag(node)), slot: slotOf(node),
      ...(slot && { params: this.names(slot.exp) }),
    })
  }

  /** Names that `v-slot="{ item }"` or `v-for="(row, i) in rows"` makes. */
  names(exp) {
    const made = this.expression(exp, ['(', ')=>{}'])
    return made.params ?? []
  }

  children(nodes) {
    const out = []
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const place = this.at(node.loc.start, node.loc.end)
      if (node.type === TEXT) out.push({ type: 'JSXText', value: node.content, ...place })
      else if (node.type === COMMENT) out.push({ type: 'JSXExpressionContainer', expression: { type: 'JSXEmptyExpression', raw: node.content, ...place }, ...place })
      else if (node.type === INTERPOLATION) out.push({ type: 'JSXExpressionContainer', expression: this.expression(node.content), ...place })
      else if (node.type === ELEMENT) {
        const chain = this.flat ? null : this.chain(nodes, i)
        if (!chain) out.push(this.flat ? this.element(node) : this.repeated(node))
        else {
          out.push(chain.made)
          i = chain.last
        }
      }
    }
    return out
  }

  /** `v-if` with all its `v-else` as one condition. */
  chain(nodes, first) {
    const said = (node, names) => node?.type === ELEMENT && node.props.find((p) => p.type !== ATTRIBUTE && names.includes(p.name))
    if (!said(nodes[first], ['if'])) return null
    const ways = [{ node: nodes[first], by: said(nodes[first], ['if']) }]
    let last = first
    for (let i = first + 1; i < nodes.length; i++) {
      const by = said(nodes[i], ['else-if', 'else'])
      if (by) {
        ways.push({ node: nodes[i], by })
        last = i
        if (by.name === 'else') break
      } else if (nodes[i].type !== COMMENT && !(nodes[i].type === TEXT && !nodes[i].content.trim())) break
    }
    const branches = ways.map(({ node, by }) => ({ by: { name: by.name, exp: by.exp ? this.code.slice(by.exp.loc.start.offset, by.exp.loc.end.offset) : null, ...this.at(by.loc.start, by.loc.end) }, made: this.repeated(node), test: by.exp && this.expression(by.exp) }))
    const end = this.at(nodes[last].loc.start, nodes[last].loc.end)
    const made = branches.reduceRight((rest, { made: one, test }, i) => {
      const place = { start: one.start, end: end.end, loc: { start: one.loc.start, end: end.loc.end } }
      const consequent = one.type === 'JSXExpressionContainer' ? one.expression : one
      if (!test) return consequent
      return rest || i || branches.length > 1
        ? { type: 'ConditionalExpression', test, consequent, alternate: rest ?? { type: 'NullLiteral', ...end, start: end.end }, ...place }
        : { type: 'LogicalExpression', operator: '&&', left: test, right: consequent, ...place }
    }, null)
    const whole = { type: 'JSXExpressionContainer', expression: made, start: made.start, end: made.end, loc: made.loc }
    // All that stands between the ways, for the case that one of them goes.
    const parts = []
    for (let i = first; i <= last; i++) {
      const way = ways.findIndex(({ node }) => node === nodes[i])
      parts.push(way >= 0 ? branches[way].made : this.children([nodes[i]])[0])
    }
    branches.forEach(({ made: one, by }, i) => {
      const element = one.type === 'JSXExpressionContainer' ? one.element : one
      hidden(element, { branch: { by, next: branches[i + 1]?.by ?? null, single: branches.length === 1, parts, whole, node: one } })
    })
    return { made: whole, last }
  }

  /** An element with `v-for` is what a function gives for each of the things. */
  repeated(node) {
    const loop = node.props.find((p) => p.type !== ATTRIBUTE && p.name === 'for' && p.exp)
    const element = this.element(node)
    if (!loop) return element
    const { start, end, loc } = element
    const [all, names, gap] = loop.exp.content.match(/^([\s\S]*?)(\s+(?:in|of)\s+)[\s\S]+$/) ?? []
    const opaque = { type: 'OpaqueExpression', raw: loop.exp.content, ...this.at(loop.exp.loc.start, loop.exp.loc.end) }
    let [list, params] = [opaque, []]
    if (all && this.code.slice(loop.exp.loc.start.offset, loop.exp.loc.end.offset) === all) {
      const part = (from, to) => {
        const before = all.slice(0, from).split('\n')
        const { line, column, offset } = loop.exp.loc.start
        const at = { offset: offset + from, line: line + before.length - 1, column: before.length > 1 ? before.at(-1).length + 1 : column + from }
        return { content: all.slice(from, to), loc: { start: at, end: { ...at, offset: offset + to } } }
      }
      const isWrapped = /^\s*\(/.test(names) && /\)\s*$/.test(names)
      const lead = isWrapped ? names.indexOf('(') + 1 : 0
      params = this.names(part(lead, isWrapped ? names.lastIndexOf(')') : names.length))
      list = this.expression(part(names.length + gap.length, all.length))
    }
    const place = { start, end, loc }
    const made = { type: 'ArrowFunctionExpression', params, body: element, ...place }
    const call = { type: 'CallExpression', callee: { type: 'MemberExpression', object: list, property: { type: 'Identifier', name: 'map', ...place, end: start }, computed: false, ...this.at(loop.exp.loc.start, loop.exp.loc.end) }, arguments: [made], ...place }
    return hidden({ type: 'JSXExpressionContainer', expression: call, ...place }, { element })
  }
}

const isType = (node) => /^TS(Interface|TypeAlias)Declaration$/.test((node.type === 'ExportNamedDeclaration' && node.declaration ? node.declaration : node).type)
const callOf = (node, name) => (node?.type === 'CallExpression' && node.callee.name === name ? node : null)
const property = (object, name) => (object?.type === 'ObjectExpression' ? object.properties.find((p) => (p.key?.name ?? p.key?.value) === name)?.value ?? null : null)
const NOWHERE = { start: 0, end: 0 }
const id = (name) => ({ type: 'Identifier', name, ...NOWHERE })

/** `{ size: { type: String as PropType<'s' | 'l'>, default: 's' } }` as the type that it stands for. */
function typeOfProps(node) {
  if (node?.type === 'ArrayExpression') return { type: 'TSTypeLiteral', members: node.elements.flatMap((e) => (e?.type === 'StringLiteral' ? [{ type: 'TSPropertySignature', key: id(camel(e.value)), optional: true }] : [])) }
  if (node?.type !== 'ObjectExpression') return null
  const typeOf = (type) => {
    if (type?.type === 'TSAsExpression') return (type.typeAnnotation.typeParameters ?? type.typeAnnotation.typeArguments)?.params[0] ?? null
    return { String: { type: 'TSStringKeyword' }, Number: { type: 'TSNumberKeyword' }, Boolean: { type: 'TSBooleanKeyword' } }[type?.name] ?? null
  }
  const members = node.properties.flatMap((p) => {
    const name = p.key?.name ?? p.key?.value
    if (p.type !== 'ObjectProperty' || p.computed || !name) return []
    const full = p.value.type === 'ObjectExpression'
    const type = typeOf(full ? property(p.value, 'type') : p.value)
    const optional = !(full && property(p.value, 'required')?.value === true)
    return [{ type: 'TSPropertySignature', key: id(camel(name)), optional, leadingComments: p.leadingComments, ...(type && { typeAnnotation: { typeAnnotation: type } }) }]
  })
  return { type: 'TSTypeLiteral', members }
}

/** What a component takes, as the first parameter that a function of React would have. */
function propsOf(setup, options, free) {
  let [type, defaults, own] = [null, null, null]
  const calls = setup.flatMap((line) => (line.type === 'ExpressionStatement' ? [{ call: line.expression }] : (line.declarations ?? []).map((d) => ({ call: d.init, id: d.id }))))
  for (const { call, id: name } of calls) {
    const around = callOf(call, 'withDefaults')
    const props = callOf(around ? around.arguments[0] : call, 'defineProps')
    if (!props) continue
    type = (props.typeParameters ?? props.typeArguments)?.params[0] ?? typeOfProps(props.arguments[0])
    if (around) defaults = around.arguments[1]
    else if (props.arguments[0]) defaults = props.arguments[0]
    if (name?.type === 'ObjectPattern') own = name
  }
  if (!type && options) [type, defaults] = [typeOfProps(property(options, 'props')), property(options, 'props')]
  const given = new Map()
  for (const p of defaults?.type === 'ObjectExpression' ? defaults.properties : []) {
    if (p.type !== 'ObjectProperty') continue
    const value = p.value.type === 'ObjectExpression' ? property(p.value, 'default') : p.value
    if (/Literal$/.test(value?.type)) given.set(camel(p.key.name ?? p.key.value ?? ''), value)
  }
  for (const p of own?.properties ?? []) if (p.value?.type === 'AssignmentPattern') given.set(p.key.name, p.value.right)
  const members = type?.type === 'TSTypeLiteral' ? type.members.flatMap((m) => m.key?.name ?? []) : []
  const names = new Set([...members, ...given.keys(), ...free])
  if (!names.size && !type) return []
  const properties = [...names].map((name) => ({ type: 'ObjectProperty', key: id(name), value: given.has(name) ? { type: 'AssignmentPattern', left: id(name), right: given.get(name), ...NOWHERE } : id(name), ...NOWHERE }))
  return [{ type: 'ObjectPattern', properties, ...(type && { typeAnnotation: { typeAnnotation: type } }), ...NOWHERE }]
}

/** The object that a plain script gives out: `export default {…}` or `defineComponent({…})`. */
function optionsOf(body) {
  const given = body.find((n) => n.type === 'ExportDefaultDeclaration')?.declaration
  const object = given?.type === 'CallExpression' ? given.arguments[0] : given?.type === 'TSAsExpression' ? given.expression : given
  return object?.type === 'ObjectExpression' ? object : null
}

/**
 * @param {boolean} [flat] only what stands in the file, one after another, for a comparison of two versions
 * @returns {object} the file as a tree of Babel. `sfc` tells where its parts are
 */
export function parseSfc(code, file, flat = false) {
  const { setup, plain, template, others } = blocksOf(code)
  const comments = []
  const pluginsOf = (block) => ['typescript', 'decorators-legacy', ...(/x$/.test(attrOf(block, 'lang')?.value?.content ?? '') ? ['jsx'] : [])]
  const read = (block) => {
    if (!block) return { body: [], directives: [] }
    const ast = parse(alone(code, block.innerLoc.start.offset, block.innerLoc.end.offset), { sourceType: 'module', plugins: pluginsOf(block), allowAwaitOutsideFunction: true })
    comments.push(...(ast.comments ?? []))
    return ast.program
  }
  const [own, shared] = [read(setup).body, read(plain).body]
  const imports = [...shared, ...own].filter((n) => n.type === 'ImportDeclaration')
  const reader = new Template(code, ['typescript'], imports, flat)
  const end = { line: code.split('\n').length, column: 0 }
  const all = { start: 0, end: code.length, loc: { start: { line: 1, column: 0 }, end } }
  const file_ = (body) => ({ type: 'File', program: { type: 'Program', sourceType: 'module', directives: [], body, ...all }, comments, ...all })
  if (flat) {
    const markup = [...(template ? [reader.element(template)] : []), ...others.map((block) => hidden(reader.element(block), { isRaw: true }))]
    return file_([...shared, ...own, ...markup].sort((a, b) => a.start - b.start))
  }

  const lines = own.filter((n) => n.type !== 'ImportDeclaration' && !isType(n))
  const outside = [...shared.filter((n) => n.type !== 'ExportDefaultDeclaration'), ...own.filter((n) => n.type === 'ImportDeclaration' || isType(n))].sort((a, b) => a.start - b.start)
  const options = optionsOf(shared)
  let shown = null
  if (template) {
    const root = reader.element(template)
    const units = root.children.filter((c) => !(c.type === 'JSXText' && !c.value.trim()) && !(c.type === 'JSXExpressionContainer' && c.expression.type === 'JSXEmptyExpression'))
    const { openingElement: open, closingElement: close, children } = root
    const whole = { start: root.start, end: root.end, loc: root.loc }
    // One block at the top is the root of the component. Several stand beside one another like any others.
    shown = units.length === 1 && units[0].type !== 'JSXText' ? units[0] : close && { type: 'JSXFragment', openingFragment: { type: 'JSXOpeningFragment', start: open.start, end: open.end, loc: open.loc }, closingFragment: { type: 'JSXClosingFragment', start: close.start, end: close.end, loc: close.loc }, children, ...whole }
    shown &&= { type: 'ReturnStatement', argument: shown, ...whole }
  }
  const name = nameOfSfc(file)
  const inner = [...lines, ...(shown ? [shown] : [])]
  const body = hidden({ type: 'BlockStatement', body: inner, directives: [], ...all }, { sfc: true })
  const fn = { type: 'FunctionDeclaration', id: id(name), body, ...all }
  hidden(fn, { params: [] })
  const ast = file_([...outside, ...(options ? [{ type: 'ExpressionStatement', expression: options, start: options.start, end: options.end, loc: options.loc }] : []), fn])
  // What the script makes known in other ways, `data()` for one, is known only by its use.
  const top = topNames(ast)
  const free = shown ? freeNames(body).filter((n) => !top.has(n) && !KNOWN.has(n) && !n.startsWith('$') && usedIn(shown, n)) : []
  hidden(fn, { params: propsOf(lines, options, free) })
  const inside = (block) => block && { start: block.innerLoc.start.offset, end: block.innerLoc.end.offset }
  return hidden(ast, {
    sfc: {
      lang: 'vue', name, options, quoted: reader.quoted, setup: inside(setup), plain: inside(plain), template: inside(template),
      importEnd: own.findLast((n) => n.type === 'ImportDeclaration')?.end ?? null,
    },
  })
}

/** Names of a template begin with small letters unless they are components, and those are told by their tags. */
const usedIn = (shown, name) => freeNames(shown).includes(name) && /^[a-z_]/.test(name)
