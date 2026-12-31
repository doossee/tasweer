// Reads a Svelte file into the same tree that a React component has, as sfc.js does it for Vue: the script is the body of a function,
// the markup is what it returns, `{#each}` is a `map` and `{#if}` a condition. Every node keeps its place in the file.
import { createRequire } from 'node:module'
import path from 'node:path'
import { parse, parseExpression } from '@babel/parser'
import { topNames } from './names.js'
import { Places } from './places.js'
import { alone, attrName, hidden, pascal } from './sfc.js'

export const isSvelte = (file) => /\.svelte$/i.test(file ?? '')

/** The compiler of the project knows best what its files may say, so it is the one that is asked. */
let compiler = null
/** @param {{ parse(code: string, how: { modern: true }): any }} found `svelte/compiler` of the project */
export const readWith = (found) => void (compiler = found)
/** The one that is installed in a project. A copy of the project may have none, and then it is that of the last one. */
export function readAs(root) {
  try {
    readWith(createRequire(path.join(root, 'package.json'))('svelte/compiler'))
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
  }
}
/** Whether the Svelte of the project is 5 with this number after it, or a newer one. */
export function isSince(minor) {
  const [major, own] = compiler.VERSION.split('.').map(Number)
  return major > 5 || own >= minor
}
/** The code with nothing in its styles. They may be in Sass or Less, and only a preprocessor of the project reads that. All else stays where it is. */
const bareOfStyles = (code) => code.replace(/(<style\b[^>]*>)([^]*?)(?=<\/style\s*>)/g, (_, tag, styles) => tag + styles.replace(/[^\r\n]/g, ' '))
/** The two tags that Svelte has something against, because a browser would take the first one out of the second. Null when all of them stand right. */
export function misplacedIn(code) {
  try {
    compiler.compile(bareOfStyles(code), { generate: false })
  } catch ({ code: why, message }) {
    if (why === 'node_invalid_placement') return message.match(/`<([^>]+)>`[^`]*`<([^>]+)>`/)?.slice(1) ?? null
  }
  return null
}
/** A component of ours, as a module for the browser. */
export const forBrowser = (code, name) => compiler.compile(code, { generate: 'client', filename: `${name}.svelte`, runes: true }).js.code

/** What makes nothing of its own on the page, or only hands on what it is given. */
const UNMARKED = /^Svelte(Body|Boundary|Document|Fragment|Head|Options|Window)$|^(Slot|Title)Element$/
const COMPONENT = /^(Component|SvelteComponent|SvelteSelf)$/
const ELEMENT = /^(RegularElement|SvelteElement)$/
/** Names with a dollar that are a part of the language. Any other one is what a store holds: `$page` is about `page`. */
const RUNES = /^\$(\$?(props|slots|restProps)|state|derived|effect|bindable|inspect|host)$/

const NOWHERE = { start: 0, end: 0 }
const id = (name) => ({ type: 'Identifier', name, ...NOWHERE })
const errorOf = (error) => Object.assign(new SyntaxError(error.message), { loc: error.start && { line: error.start.line, column: error.start.column }, line: error.start?.line })
const isBlank = (node) => node.type === 'Text' && !node.data.trim()
const MADE = /^(Const|Declaration)Tag$/

/** What a component is called: by its file, and a page by its address. `routes/shop/[id]/+page.svelte` is ShopIdPage. */
export function nameOfSvelte(file) {
  const parts = file.replace(/\.svelte$/i, '').split('/')
  const own = parts.at(-1)
  const said = own.startsWith('+')
    ? [...parts.slice(parts.lastIndexOf('routes') + 1 || parts.length, -1).filter((part) => !/^\(.*\)$/.test(part)), own.replace(/@.*$/, '')]
    : [own === 'index' && parts.length > 1 ? parts.at(-2) : own]
  const name = said.map((part) => pascal(part.replace(/[^\w$-]+/g, '-').replace(/^-+|-+$/g, ''))).join('')
  return /^[A-Z]/.test(name) ? name : `Page${name}`
}

/** Goes through all nodes of Babel under this one. */
function each(node, visit) {
  visit(node)
  for (const [key, value] of Object.entries(node)) {
    if (/^(loc|extra|errors|\w*[cC]omments)$/.test(key) || !value || typeof value !== 'object') continue
    for (const one of Array.isArray(value) ? value : [value]) if (typeof one?.type === 'string') each(one, visit)
  }
}
/** `$page` stands for what is in `page`, so that is the name that the code uses. */
function named(node) {
  each(node, (n) => {
    if (n.type === 'Identifier' && /^\$[^$]/.test(n.name) && !RUNES.test(n.name)) hidden(Object.assign(n, { name: n.name.slice(1), start: n.start + 1 }), { isStore: true })
  })
  return node
}

class Markup extends Places {
  constructor(code, flat) {
    super(code)
    this.flat = flat
    /** Inside of `<svelte:head>` nothing is on the page. */
    this.isAside = false
    /** Right inside of a component. */
    this.isIn = false
  }

  expression({ start, end }, [before, after] = ['', '']) {
    return named(parseExpression(before + this.code.slice(start, end) + after, this.how(start, before.length)))
  }
  /** Names that a block makes: `{#each rows as { id }, i}`. */
  names(patterns) {
    return patterns.map((pattern) => this.expression(pattern, ['(', ')=>{}']).params[0])
  }

  /** The end of a tag in braces, from a place in it that is no part of a string. */
  tagEnd(from) {
    const { code } = this
    for (let [at, deep] = [from, 0]; at < code.length; at++) {
      const letter = code[at]
      if (/["'`]/.test(letter)) while (++at < code.length && code[at] !== letter) at += code[at] === '\\'
      else if (code.startsWith('/*', at)) at = code.indexOf('*/', at) + 1
      else if (letter === '{') deep++
      else if (letter === '}' && deep-- === 0) return at + 1
    }
    return code.length
  }

  nameNode(name, start) {
    const one = (name, start) => ({ type: 'JSXIdentifier', name, ...this.at(start, start + name.length) })
    if (!name.includes('.')) return one(name, start)
    return name.split('.').reduce((object, part) => {
      if (!object) return one(part, start)
      const property = one(part, object.end + 1)
      return { type: 'JSXMemberExpression', object, property, ...this.at(start, property.end) }
    }, null)
  }

  /** The value of an attribute: a string, code in braces, or words with code between them. */
  value(value) {
    const { code } = this
    if (value === true) return null
    const [first] = Array.isArray(value) ? value : [value]
    if (!Array.isArray(value)) {
      // `{name}` has its braces around the attribute.
      return { type: 'JSXExpressionContainer', expression: this.expression(value.expression), ...this.at(value.start, value.end) }
    }
    const [from, to] = [first.start, value.at(-1).end]
    const isQuoted = /["']/.test(code[from - 1]) && code[to] === code[from - 1]
    const place = this.at(isQuoted ? from - 1 : from, isQuoted ? to + 1 : to)
    if (value.length === 1 && first.type === 'Text') {
      if (isQuoted) return { type: 'StringLiteral', value: first.data, ...place }
      return { type: 'JSXExpressionContainer', expression: { type: 'OpaqueExpression', value: first.data, ...place }, ...place }
    }
    if (value.length === 1) return { type: 'JSXExpressionContainer', expression: this.expression(first.expression), ...place }
    if (!isQuoted) return { type: 'JSXExpressionContainer', expression: { type: 'OpaqueExpression', value: code.slice(from, to), ...place }, ...place }
    const [quasis, expressions] = [[], []]
    let at = from
    const words = (end) => quasis.push({ type: 'TemplateElement', value: { raw: code.slice(at, end), cooked: code.slice(at, end) }, ...this.at(at, end) })
    for (const part of value) {
      if (part.type === 'Text') continue
      words(part.start)
      expressions.push(this.expression(part.expression))
      at = part.end
    }
    words(to)
    return { type: 'JSXExpressionContainer', expression: { type: 'TemplateLiteral', quasis, expressions, ...place }, ...place }
  }

  attribute(node, isComponent) {
    const place = this.at(node.start, node.end)
    const { type } = node
    const attr = (name, long, value) => ({ type: 'JSXAttribute', name: { type: 'JSXIdentifier', name, ...this.at(node.start, node.start + long) }, value, ...place })
    const inBraces = (e) => ({ type: 'JSXExpressionContainer', expression: this.expression(e), ...this.at(this.code.lastIndexOf('{', e.start), this.tagEnd(e.end)) })
    if (type === 'SpreadAttribute') return { type: 'JSXSpreadAttribute', argument: this.expression(node.expression), ...place }
    if (type === 'Attribute') {
      const { name } = node
      return attr(!isComponent && /^on[a-z]/.test(name) ? `on${name[2].toUpperCase()}${name.slice(3)}` : isComponent && name !== 'class' ? name : attrName(name), name.length, this.value(node.value))
    }
    if (type === 'OnDirective' && node.expression) return attr(`on${node.name[0].toUpperCase()}${node.name.slice(1)}`, `on:${node.name}`.length, inBraces(node.expression))
    const isShort = !this.code.slice(node.start, node.end).includes('=')
    if (type === 'BindDirective' && node.name !== 'this') return attr(node.name, `bind:${node.name}`.length, isShort ? { type: 'JSXExpressionContainer', expression: this.expression(node.expression), ...this.at(node.expression.start, node.expression.end) } : inBraces(node.expression))
    const made = { type: 'JSXDirective', raw: this.code.slice(node.start, node.end), ...place }
    if (type === 'StyleDirective') return { ...made, expression: node.value === true ? this.expression({ start: node.end - node.name.length, end: node.end }) : this.value(node.value) }
    if (type === 'ClassDirective') return hidden({ ...made, expression: this.expression(node.expression) }, { toggles: { name: node.name, isShort } })
    if (/^(Use|Transition|Animate)Directive$/.test(type)) {
      const start = this.code.indexOf(':', node.start) + 1
      made.action = this.expression({ start, end: start + node.name.length })
    }
    return node.expression && type !== 'LetDirective' ? { ...made, expression: this.expression(node.expression) } : made
  }

  element(node) {
    const { code } = this
    const { type, start, end, attributes, fragment } = node
    const isComponent = COMPONENT.test(type)
    const { isAside: before, isIn } = this
    if (type === 'SvelteHead') this.isAside = true
    this.isIn = isComponent
    const name = this.nameNode(node.name, start + 1)
    // Which element or component it is may be told by code: `this={tag}`.
    const said = node.tag ?? (type === 'SvelteComponent' ? node.expression : null)
    const by = typeof said === 'object' ? said : null
    const last = Math.max(name.end, ...attributes.map((a) => a.end), by ? (/["']/.test(code[by.start - 1]) ? by.end + 1 : this.tagEnd(by.end)) : 0)
    const openEnd = code.indexOf('>', last) + 1
    const close = code.slice(openEnd, end).match(/<\/[^<>]*>$/)
    const from = close && openEnd + close.index
    const given = attributes.map((a) => this.attribute(a, isComponent))
    if (by) given.push({ type: 'JSXDirective', raw: '', ...(by.type !== 'Literal' && { expression: this.expression(by) }), ...this.at(by.start, by.end) })
    const made = {
      type: 'JSXElement', ...this.at(start, end),
      openingElement: { type: 'JSXOpeningElement', name, attributes: given, selfClosing: /\/>$/.test(code.slice(0, openEnd)), ...this.at(start, openEnd) },
      closingElement: close ? { type: 'JSXClosingElement', name: this.nameNode(node.name, from + 2), ...this.at(from, end) } : null,
      children: this.children(fragment.nodes, true),
    }
    const lets = attributes.filter((a) => a.type === 'LetDirective')
    const unmarked = this.isAside || UNMARKED.test(type) || !(isComponent || ELEMENT.test(type)) || (type === 'RegularElement' && /^(script|style)$/.test(node.name))
    // What is for a place of its own, `slot="footer"`, has to stand right in the component that has the place.
    const place = attributes.find((a) => a.type === 'Attribute' && a.name === 'slot')
    Object.assign(this, { isAside: before, isIn })
    return hidden(made, {
      isComponent, unmarked, slot: isIn && place ? (place.value[0]?.data ?? 'slot') : null, passes: UNMARKED.test(type),
      ...(lets.length && { params: lets.map((one) => (one.expression ? this.names([one.expression])[0] : id(one.name))) }),
    })
  }

  /** @param {boolean} isElement whether they stand right between the tags of an element, and not in a block */
  children(nodes, isElement) {
    return nodes.flatMap((node) => {
      const place = this.at(node.start, node.end)
      const inBraces = (expression, more = {}) => ({ type: 'JSXExpressionContainer', expression, ...place, ...more })
      switch (node.type) {
        case 'Text':
          return hidden({ type: 'JSXText', value: node.data, ...place }, { loose: !isElement })
        case 'Comment':
          return inBraces({ type: 'JSXEmptyExpression', raw: node.data, ...place })
        case 'DebugTag':
          return inBraces({ type: 'JSXEmptyExpression', raw: '', ...place })
        case 'ExpressionTag': case 'HtmlTag':
          return inBraces(this.expression(node.expression))
        case 'RenderTag':
          return inBraces({ type: 'RenderExpression', argument: this.expression(node.expression), ...place })
        case 'ConstTag': case 'DeclarationTag': {
          const { start, end } = node.declaration
          return { ...named(parse(this.code.slice(start, end), this.how(start)).program.body[0]), ...place }
        }
        case 'IfBlock': case 'EachBlock': case 'AwaitBlock': case 'KeyBlock': case 'SnippetBlock':
          return this.flat ? this.plainBlock(node) : this.block(node)
      }
      return node.attributes ? this.element(node) : []
    })
  }

  /** The parts of a block: each with the tag that it begins with, up to the tag of the next one. */
  parts(node) {
    const { code } = this
    const after = (nodes, from) => nodes.at(-1)?.end ?? from
    const part = (start, end, fragment, more = {}) => ({ start, end, nodes: fragment?.nodes ?? [], ...more })
    /** The tag that begins here. What stands in it has been read already, up to `said`. */
    const tag = (start, said) => [start, this.tagEnd(said ?? start + 1)]
    if (node.type === 'IfBlock') {
      const found = []
      let one = node
      for (let start = node.start; ;) {
        found.push(part(...tag(start, one.test.end), one.consequent, { test: one.test }))
        const from = after(one.consequent.nodes, found.at(-1).end)
        const [next] = one.alternate?.nodes ?? []
        if (!one.alternate) break
        if (next?.type === 'IfBlock' && next.elseif) {
          ;[one, start] = [next, next.start]
          continue
        }
        found.push(part(...tag(from), one.alternate))
        break
      }
      return found
    }
    if (node.type === 'EachBlock') {
      const said = Math.max(node.expression.end, node.context?.end ?? 0, node.key?.end ?? 0)
      const found = [part(...tag(node.start, said), node.body)]
      if (node.fallback) found.push(part(...tag(after(node.body.nodes, found[0].end)), node.fallback))
      return found
    }
    if (node.type === 'AwaitBlock') {
      const found = []
      let said = node.expression.end
      let from = node.start
      const next = (fragment, name) => {
        found.push(part(...tag(from, said), fragment, { name }))
        from = after(fragment?.nodes ?? [], found.at(-1).end)
        said = undefined
      }
      // `{#await cart then value}` has its first two tags in one.
      if (node.pending) next(node.pending, 'pending')
      if (node.then) {
        if (node.value) said = node.value.end
        next(node.then, 'then')
      }
      if (node.catch) {
        if (node.error) said = node.error.end
        next(node.catch, 'catch')
      }
      return found
    }
    const said = node.type === 'SnippetBlock' ? (node.parameters.at(-1)?.end ?? node.expression.end) : node.expression.end
    return [part(...tag(node.start, said), node.body ?? node.fragment)]
  }

  /** What a part of a block shows: the only thing that stands in it, or all of them side by side. */
  shown({ start, end, nodes }, next, isRow = false) {
    const units = nodes.filter((n) => !isBlank(n) && n.type !== 'Comment')
    if (!isRow && units.length === 1 && units[0].type !== 'Text' && !MADE.test(units[0].type)) {
      const [one] = this.children(units, false)
      if (one && one.expression?.type !== 'JSXEmptyExpression') return one.type === 'JSXExpressionContainer' ? one.expression : one
    }
    const bounds = (type, from, to) => ({ type, ...this.at(from, to) })
    return hidden({ type: 'JSXFragment', openingFragment: bounds('JSXOpeningFragment', start, end), closingFragment: bounds('JSXClosingFragment', next, next), children: this.children(nodes, false), ...this.at(end, next) }, { isBlock: true })
  }

  block(node) {
    const parts = this.parts(node)
    const place = this.at(node.start, node.end)
    const last = this.code.lastIndexOf('{', node.end - 1)
    const nextOf = (i) => parts[i + 1]?.start ?? last
    const show = (i, isRow) => this.shown(parts[i], nextOf(i), isRow)
    const whole = (expression) => ({ type: 'JSXExpressionContainer', expression: { ...expression, ...place }, ...place })
    const fn = (params, body, more = {}) => ({ type: 'ArrowFunctionExpression', params, body, ...more, ...this.at(body.start, body.end) })
    if (node.type === 'IfBlock') {
      const ways = parts.map(({ test }, i) => ({ test: test && this.expression(test), made: show(i) }))
      const made = ways.reduceRight((rest, { test, made }, i) => {
        if (!test) return made
        const range = i ? this.at(parts[i].start, last) : place
        return rest || parts.length > 1
          ? { type: 'ConditionalExpression', test, consequent: made, alternate: rest ?? { type: 'NullLiteral', ...this.at(last, last) }, ...range }
          : { type: 'LogicalExpression', operator: '&&', left: test, right: made, ...range }
      }, null)
      const container = whole(made)
      ways.forEach(({ made: one }, i) => {
        if (one.type !== 'JSXElement') return
        const say = ({ test }) => test && this.code.slice(test.start, test.end)
        hidden(one, { branch: { start: parts[i].start, end: nextOf(i), first: i === 0, test: say(parts[i]), next: parts[i + 1] ? { end: parts[i + 1].end, test: say(parts[i + 1]) } : null, single: parts.length === 1, whole: container } })
      })
      return container
    }
    if (node.type === 'EachBlock') {
      const params = [...(node.context ? this.names([node.context]) : []), ...(node.index ? [id(node.index)] : [])]
      const list = this.expression(node.expression)
      const body = show(0)
      const key = node.key && this.expression(node.key)
      const call = { type: 'CallExpression', callee: { type: 'MemberExpression', object: list, property: { type: 'Identifier', name: 'map', ...this.at(list.end, list.end) }, computed: false, ...this.at(list.start, list.end) }, arguments: [fn(params, body, key && { each: key })], ...this.at(node.start, nextOf(0)) }
      return whole(node.fallback ? { type: 'LogicalExpression', operator: '??', left: call, right: show(1) } : call)
    }
    if (node.type === 'KeyBlock') return whole({ type: 'KeyedExpression', by: this.expression(node.expression), body: show(0) })
    if (node.type === 'SnippetBlock') {
      const made = whole({ type: 'SnippetExpression', name: node.expression.name, params: this.names(node.parameters), body: show(0, true) })
      return made
    }
    const given = { then: node.value, catch: node.error }
    return whole({ type: 'AwaitedExpression', argument: this.expression(node.expression), ways: parts.map(({ name }, i) => fn(given[name] ? this.names([given[name]]) : [], show(i, true))) })
  }

  /** For a comparison of two versions a block is a tag like any other, with its parts in it. */
  plainBlock(node) {
    const parts = this.parts(node)
    const last = this.code.lastIndexOf('{', node.end - 1)
    const tag = (name, { start, end, nodes }, to, close, more = []) => {
      const inner = this.code.slice(start, end).match(/^\{\s*[#:]\w+(\s+if\b)?/)[0].length
      const said = this.code.slice(start + inner, end - 1)
      const from = start + inner + said.match(/^\s*/)[0].length
      const attributes = said.trim() ? [{ type: 'JSXDirective', raw: said.trim().replace(/\s+/g, ' '), ...this.at(from, start + inner + said.trimEnd().length) }] : []
      return hidden({
        type: 'JSXElement', ...this.at(start, to),
        openingElement: { type: 'JSXOpeningElement', name: { type: 'JSXIdentifier', name, ...this.at(start, start + inner) }, attributes, selfClosing: false, ...this.at(start, end) },
        closingElement: { type: 'JSXClosingElement', ...this.at(close, to) },
        children: [...this.children(nodes, false), ...more],
      }, { unmarked: true })
    }
    const others = parts.slice(1).map((part, i) => { const next = parts[i + 2]?.start ?? last; return tag(`:${i}`, part, next, next) })
    return tag(`#${node.type.replace('Block', '').toLowerCase()}`, parts[0], node.end, last, others)
  }
}

const isType = (node) => /^TS(Interface|TypeAlias)Declaration$/.test((node.type === 'ExportNamedDeclaration' && node.declaration ? node.declaration : node).type)
const callOf = (node, name) => (node?.type === 'CallExpression' && node.callee.name === name ? node : null)

/** `@type {{ title: string }}` in a note above the line, for those who write without types. */
function typeInNote(line) {
  const said = line.leadingComments?.at(-1)?.value.replace(/^[ \t]*\*[ \t]?/gm, '').match(/@type\s*\{([\s\S]*)\}\s*$/)?.[1]
  if (!said) return null
  try {
    return { typeAnnotation: parseExpression(`x as (${said})`, { plugins: ['typescript'] }).typeAnnotation }
  } catch {
    return null // It is a note for people.
  }
}
const KINDS = { StringLiteral: 'TSStringKeyword', NumericLiteral: 'TSNumberKeyword', BooleanLiteral: 'TSBooleanKeyword' }

/** What a component takes, as the first parameter that a function of React would have: `let { title } = $props()`, or `export let title` as it was before. */
function propsOf(lines) {
  for (const line of lines) {
    for (const one of line.declarations ?? []) {
      const call = callOf(one.init, '$props')
      if (!call) continue
      const type = one.id.typeAnnotation ?? typeInNote(line)
      if (one.id.type !== 'ObjectPattern') return [{ ...one.id, ...(type && { typeAnnotation: type }) }]
      const properties = one.id.properties.map((p) => {
        const { left, right } = p.value?.type === 'AssignmentPattern' ? p.value : {}
        const given = callOf(right, '$bindable')
        if (!given) return p
        return { ...p, value: given.arguments[0] ? { ...p.value, right: given.arguments[0] } : left }
      })
      return [{ ...one.id, properties, ...(type && { typeAnnotation: type }) }]
    }
  }
  const old = lines.flatMap((line) => (line.type === 'ExportNamedDeclaration' && line.declaration?.kind === 'let' ? line.declaration.declarations.map((d) => ({ d, line })) : [])).filter(({ d }) => d.id.name)
  const rest = lines.flatMap((line) => (line.type === 'ExportNamedDeclaration' ? line.specifiers : [])).filter((s) => s.exported.name === 'class')
  if (!old.length && !rest.length) return []
  const members = old.map(({ d, line }) => {
    const type = d.id.typeAnnotation ?? typeInNote(line) ?? (KINDS[d.init?.type] && { typeAnnotation: { type: KINDS[d.init.type] } })
    return { type: 'TSPropertySignature', key: id(d.id.name), optional: Boolean(d.init), leadingComments: line.leadingComments, ...(type && { typeAnnotation: type }) }
  })
  const properties = [
    ...old.map(({ d }) => ({ type: 'ObjectProperty', key: id(d.id.name), value: d.init ? { type: 'AssignmentPattern', left: id(d.id.name), right: d.init, ...NOWHERE } : id(d.id.name), ...NOWHERE })),
    // `export { className as class }`
    ...rest.map((s) => ({ type: 'ObjectProperty', key: id('class'), value: id(s.local.name), ...NOWHERE })),
  ]
  return [{ type: 'ObjectPattern', properties, typeAnnotation: { typeAnnotation: { type: 'TSTypeLiteral', members } }, ...NOWHERE }]
}

/** `$: total = price * count` makes the name `total`. */
const madeByLabel = (lines) => lines.flatMap(({ type, label, body }) => (type === 'LabeledStatement' && label.name === '$' && body.expression?.type === 'AssignmentExpression' && body.expression.left.type === 'Identifier' ? [body.expression.left.name] : []))

function readBy(read, code) {
  try {
    return read(code)
  } catch (error) {
    if (!/^css_/.test(error.code) || !/<style\b[^>]*\slang=/.test(code)) throw error
    return read(bareOfStyles(code))
  }
}

/**
 * @param {boolean} [flat] only what stands in the file, one after another, for a comparison of two versions
 * @returns {object} the file as a tree of Babel. `sfc` tells where its parts are
 */
export function parseSvelte(code, file, flat = false) {
  if (!compiler) throw new Error('Компилятор Svelte ещё не загружен.')
  let found
  try {
    found = readBy((text) => compiler.parse(text, { modern: true }), code)
  } catch (error) {
    throw errorOf(error)
  }
  const { instance, module, fragment, options, css } = found
  const comments = []
  const read = (script) => {
    if (!script) return { body: [], directives: [] }
    const ast = parse(alone(code, script.content.start, script.content.end), { sourceType: 'module', plugins: ['typescript', 'decorators-legacy'], allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true })
    comments.push(...(ast.comments ?? []))
    return named(ast.program)
  }
  const [script, shared] = [read(instance).body, read(module).body]
  const markup = new Markup(code, flat)
  const all = markup.at(0, code.length)
  const fileOf = (body) => ({ type: 'File', program: { type: 'Program', sourceType: 'module', directives: [], body, ...all }, comments, ...all })
  const nodes = fragment.nodes
  if (flat) {
    const shown = markup.children(nodes.filter((n) => !isBlank(n)), false)
    // Words between blocks are no lines of code, so they stand in something that may hold them.
    const lines = shown.map((node) => (node.type === 'JSXElement' ? node : { type: 'ExpressionStatement', expression: node, start: node.start, end: node.end, loc: node.loc }))
    const words = css?.content.end > css?.content.start ? [{ type: 'Text', data: css.content.styles, start: css.content.start, end: css.content.end }] : []
    const others = markup.children([...(css ? [{ ...css, type: 'RegularElement', name: 'style', fragment: { nodes: words } }] : []), ...(options ? [{ ...options, type: 'SvelteOptions', name: 'svelte:options', fragment: { nodes: [] } }] : [])], false)
    return fileOf([...shared, ...script, ...lines, ...others].sort((a, b) => a.start - b.start))
  }

  const lines = script.filter((n) => n.type !== 'ImportDeclaration' && !isType(n))
  const outside = [...shared, ...script.filter((n) => n.type === 'ImportDeclaration' || isType(n))].sort((a, b) => a.start - b.start)
  // The markup has no tag of its own. It goes from the last of the other parts before it to the first one after it.
  const units = nodes.filter((n) => !isBlank(n) && n.type !== 'Comment')
  const others = [instance, module, css, options].filter(Boolean)
  const after = Math.max(0, ...others.map(({ end }) => end).filter((end) => units.length && end <= units[0].start))
  const before = Math.min(code.length, ...others.map(({ start }) => start).filter((start) => units.length && start >= units.at(-1).end))
  const own = nodes.filter((n) => !isBlank(n) && n.start >= after && n.end <= before)
  // Blank lines around it are between the parts of the file, and not between its blocks.
  const [from, to] = own.length ? [own[0].start, own.at(-1).end] : [after, after]
  const one = units.length === 1 && units[0].type !== 'Text' && !MADE.test(units[0].type) ? markup.children(units, false)[0] : null
  const shown = one ?? (units.length ? markup.shown({ start: from, end: from, nodes: nodes.filter((n) => n.start >= from && n.end <= to) }, to, true) : null)
  const inner = [...lines, ...(shown ? [{ type: 'ReturnStatement', argument: shown, start: from, end: to, loc: markup.at(from, to).loc }] : [])]
  const body = hidden({ type: 'BlockStatement', body: inner, directives: [], ...all }, { sfc: true })
  const name = nameOfSvelte(file)
  const fn = { type: 'FunctionDeclaration', id: id(name), body, ...all }
  hidden(fn, { params: propsOf(lines) })
  const ast = fileOf([...outside, fn])
  const top = topNames(ast)
  const made = madeByLabel(lines).filter((name) => !top.has(name))
  if (made.length) hidden(body, { made })
  const inside = (script) => script && { start: script.content.start, end: script.content.end }
  return hidden(ast, {
    sfc: {
      lang: 'svelte', name, options: null, quoted: [], setup: inside(instance), plain: inside(module), template: { start: from, end: to },
      /** Where the first script of the file goes. */
      head: module?.end ?? options?.end ?? 0,
      importEnd: script.findLast((n) => n.type === 'ImportDeclaration')?.end ?? null,
    },
  })
}
