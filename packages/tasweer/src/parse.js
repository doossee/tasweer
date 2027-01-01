// Reads one JSX/TSX module and describes what the editor can address in it.
import { isDart, parseDart } from './dart/module.js'
import { classIn, lookOf, lookOfAll, lookOfBoth, lookOfList, lookOfTag } from './looks.js'
import { langOf } from './dialect.js'
import { madeBy } from './names.js'
import { bare, children, isSfc, parseSource } from './nodes.js'
import { classesIn, paramsOf } from './selectors.js'
import { isSince } from './sveltefile.js'

export { bare, children, isSfc, parseSource }

/** Attribute that carries an element's id: into the browser, and from one draft edit to the next. */
export const MARK = 'data-tsv'

/** Elements React refuses extra props on, or that never produce their own output. */
const UNMARKED = new Set(['Fragment', 'StrictMode', 'Suspense', 'Profiler', 'Provider', 'Consumer'])

export const tagName = (node) =>
  node.type === 'JSXIdentifier' ? node.name
  : node.type === 'JSXMemberExpression' ? `${tagName(node.object)}.${node.property.name}`
  : `${node.namespace.name}:${node.name.name}`

const isBlank = (node) => node.type === 'JSXText' && node.value.trim() === ''

/** Whether an expression among the children may put words there, and not only other blocks: a condition around a block does not. */
function givesText(node) {
  switch (node?.type) {
    case 'JSXElement': case 'JSXEmptyExpression': case 'NullLiteral': case 'BooleanLiteral': case 'RenderExpression': case 'SnippetExpression':
      return false
    // A block of Svelte may have words of its own.
    case 'JSXFragment':
      return node.children.some((c) => (c.loose && !isBlank(c)) || (node.isBlock && c.type === 'JSXExpressionContainer' && givesText(c.expression)))
    case 'KeyedExpression':
      return givesText(node.body)
    case 'AwaitedExpression':
      return node.ways.some(({ body }) => givesText(body))
    case 'LogicalExpression':
      return givesText(node.right) || (node.operator !== '&&' && givesText(node.left))
    case 'ConditionalExpression':
      return givesText(node.consequent) || givesText(node.alternate)
    case 'ParenthesizedExpression':
      return givesText(node.expression)
    case 'CallExpression': {
      const made = ['map', 'flatMap'].includes(node.callee.property?.name) && node.arguments[0]?.body
      return !made || made.type === 'BlockStatement' || givesText(made)
    }
    // Whatever a component was given: blocks as a rule.
    case 'Identifier':
      return node.name !== 'children'
    case 'MemberExpression':
      return node.property.name !== 'children'
  }
  return true
}

/** JSXText the way React renders it. */
export function renderedText(value) {
  const lines = value.split(/\r\n|\n|\r/)
  return lines
    .map((line, i) => {
      let out = line.replace(/\t/g, ' ')
      if (i > 0) out = out.replace(/^ +/, '')
      if (i < lines.length - 1) out = out.replace(/ +$/, '')
      return out
    })
    .filter(Boolean)
    .join(' ')
}

export const isComment = (node) => node.type === 'JSXExpressionContainer' && node.expression.type === 'JSXEmptyExpression'

/** Children that can change places: elements, expressions and text, without blank gaps. */
export const unitsOf = (node) => node.children.filter((c) => !isBlank(c) && !isComment(c) && c.type !== 'VariableDeclaration')

/** What a file makes available to others, including names it only passes on. */
export function readExports(ast) {
  const exports = new Map()
  const passed = new Map()
  const stars = []
  for (const node of ast.program.body) {
    if (node.type === 'ExportAllDeclaration') stars.push(node.source.value)
    if (node.type === 'ExportDefaultDeclaration') {
      const d = node.declaration
      const inner = d.type === 'CallExpression' ? d.arguments[0] : d
      const name = inner?.type === 'Identifier' ? inner.name : inner?.id?.name
      if (name) exports.set('default', name)
    }
    if (node.type === 'ExportNamedDeclaration') {
      const d = node.declaration
      if (d?.id) exports.set(d.id.name, d.id.name)
      for (const v of d?.declarations ?? []) if (v.id.name) exports.set(v.id.name, v.id.name)
      for (const s of node.specifiers) {
        const name = s.exported.name ?? s.exported.value
        if (node.source) passed.set(name, { imported: s.local?.name ?? '*', source: node.source.value })
        else exports.set(name, s.local.name)
      }
    }
  }
  return { exports, passed, stars }
}

/** Whether an attribute gives a tag all that it shows: `dangerouslySetInnerHTML={{ __html: text }}`. */
const fills = (attr) => /^(bind:)?(dangerouslySetInnerHTML|innerHTML|innerText|textContent)\b/.test(attr.type === 'JSXAttribute' ? tagName(attr.name) : (attr.raw ?? ''))

/** Where a phrase's key is written: in one place, or in the two that a condition picks from. */
function keysIn(node) {
  if (node?.type === 'ConditionalExpression') return [...keysIn(node.consequent), ...keysIn(node.alternate)]
  if (node?.type === 'LogicalExpression') return [...keysIn(node.left), ...keysIn(node.right)]
  if (node?.type === 'TSAsExpression') return keysIn(node.expression)
  return ['StringLiteral', 'TemplateLiteral'].includes(node?.type) ? [node] : []
}
/** What is known of a key: all of it, or `status.*` where a part comes from data. */
function keyOf({ value, quasis }) {
  const key = value ?? quasis.map((q) => q.value.cooked).join('*')
  return quasis && !/\w{3}/.test(key) ? [] : [key]
}

/** The keys of the phrases an expression takes from translation files: t("home.title"), formatMessage({ id: "…" }). */
function keyNodes(node, out = []) {
  if (!node || node.type === 'JSXElement' || node.type === 'JSXFragment') return out
  if (node.type === 'CallExpression') {
    const name = node.callee.name ?? node.callee.property?.name
    const [first] = node.arguments
    if (/^(t|tr|\$t|translate)$/.test(name) || (name === '_' && node.callee.isStore)) out.push(...keysIn(first))
    if (name === 'formatMessage' && first?.type === 'ObjectExpression') out.push(...keysIn(first.properties.find((p) => p.key?.name === 'id')?.value))
  }
  for (const child of children(node)) keyNodes(child, out)
  return out
}
const phraseKeys = (node) => keyNodes(node).flatMap(keyOf)
const namesPhrase = (name, tag) => name === 'i18nKey' || (name === 'id' && tag === 'FormattedMessage') || (name === 'keypath' && /^(I18nT|I18n)$/.test(tag))

/** The keys that are written out in an element itself, so it can be given others. */
export function ownKeys({ node, tag, asked }) {
  // A file of Dart has read them already.
  if (asked) return asked.filter(({ start }) => start !== undefined)
  const attributes = node.openingElement.attributes.filter((a) => a.value)
  return attributes.flatMap((a) => (namesPhrase(a.name.name, tag) ? [a.value] : keyNodes(a.value))).concat(node.children.flatMap((child) => keyNodes(child))).filter((n) => n.type === 'StringLiteral')
}

/** What a condition may show: the ways of `a ? b : c`, and the end of `a && b`. */
export const ways = (e) => (e.type === 'LogicalExpression' ? [...(e.operator === '&&' ? [] : [e.left]), e.right] : e.type === 'ConditionalExpression' ? [e.consequent, e.alternate] : e.type === 'KeyedExpression' ? [e.body] : [])
const leadsTo = (e, node) => e === node || ways(e).some((way) => leadsTo(way, node))
/** What stands among the neighbours for a block. `{user && <Card />}` goes anywhere together with its condition, and one of a loop goes nowhere. */
const wholeOf = ({ unitNode: unit, slot }, node) =>
  unit === node || (slot && unit.expression === node) ? node : unit?.type === 'JSXExpressionContainer' && leadsTo(unit.expression, node) ? unit : null

/** Code that makes names for what is inside it. */
const MAKES = /Function|^(Program|BlockStatement|CatchClause|SwitchStatement|For\w*Statement|ObjectMethod|ClassMethod|SnippetExpression)$/
const makesNames = (node) => MAKES.test(node.type) || Boolean(node.children?.some((c) => c.type === 'VariableDeclaration' || c.expression?.type === 'SnippetExpression'))
/** Whether a call makes the looks that a component can have. One that makes them for several parts at once says of none which one it is. */
const isLooks = ({ callee, arguments: [first] }) => callee.name === 'cva' || (callee.name === 'tv' && isWhole(first) && !first.properties.some((p) => /^(slots|extend)$/.test(p.key?.name)))
/** All of a look in one object: `tv({ base: "…", variants: {…} })`. */
const isWhole = (node) => node?.type === 'ObjectExpression' && node.properties.some((p) => /^(base|variants)$/.test(p.key?.name))
/** Context of an element that has no siblings to change places with. */
const ALONE = { parent: null, list: null, slot: null, unit: -1, unitNode: null, seat: null, isSite: false, byPage: false }

/** Words of a condition that is about the page that is open: `pathname === '/login'`, `route.meta.bare`, `!isHome`. */
const OF_PAGE = /path(?!s\b)|route|router|location|\bpage(?!s\b)|[a-z]Page(?!s)|url|href|segment|useMatch|matches|params|isHome|isLanding/i

/** Where a router keeps its pages: `{ path: '/', element: <Page /> }`, `<Route component={Page}>`. */
const PAGE = /^((error|pending|notFound|hydrateFallback)?(element|component)|layout)$/i
const isRoute = (tag) => /Route$/.test(tag)
/** Packages that show a page of the site by its address. */
export const ROUTERS = /^(react-router(-dom)?|@tanstack\/react-router|wouter|@remix-run\/react)$/
/** The place where those pages come: `<Outlet />`, `<RouterView />`, or `<slot />` in the frame that a framework puts around them. What goes to a slot with a name is a part of the page. */
const showsPages = (tag, { file, sfc, imports }, name = 'default') =>
  sfc
    ? /^(router-?(view|outlet)|nuxt-?page)$/i.test(tag) || (tag === 'slot' && name === 'default' && /(^|\/)(layouts\/|\+layout\.)/.test(file))
    : (/^(Routes|Switch|Outlet|\w*Router(Provider)?)$/.test(tag) && imports.some(({ local, source }) => local === tag && ROUTERS.test(source))) || (tag === 'Component' && /(^|\/)pages\/_app\.\w+$/.test(file))
/** The same in a frame that is given them by name: `{@render children()}` of SvelteKit, `{children}` of Next.js. */
const takesPages = (node, { file, exports }, owner) =>
  node.type === 'RenderExpression'
    ? node.argument.callee?.name === 'children' && /(^|\/)\+layout\.svelte$/.test(file)
    : node.type === 'Identifier' && node.name === 'children' && owner === exports.get('default') && /(^|\/)app\/(.+\/)?(layout|template)\.[jt]sx?$/.test(file)
const isFunction = ({ type }) => type.includes('Function')
/** The function that something is, also one that is handed on by a call: `memo(() => …)`. */
const functionOf = (node) => (node?.type === 'CallExpression' ? node.arguments : [node]).find((one) => one && isFunction(one)) ?? null
/** What the code makes in one place and shows in another: `actions = <Button />`, `render: () => <Badge />`. A name that the whole file has may be the site itself. */
const handedOn = (node, way) =>
  /^Assignment(Expression|Pattern)$/.test(node.type) ? node.right
  : node.type === 'ObjectProperty' ? node.value
  : node.type === 'VariableDeclarator' ? (way.some(isFunction) ? node.init : null)
  : node.type === 'ReturnStatement' ? node.argument
  : node.type === 'ArrowFunctionExpression' ? node.body
  : null

/**
 * @param {boolean} [draft] every known element carries a mark, so one without it is new
 * @param {string[]} [brought] what the drafts have brought into a template of Angular, by its keys
 */
export function parseModule(file, code, draft = false, brought = undefined) {
  if (isDart(file)) return parseDart(file, code, draft)
  const ast = parseSource(code, file, false, brought)
  const mod = {
    file, code, ast,
    /** Where the parts of a Vue file are. Null for any other file. */
    sfc: ast.sfc ?? null,
    elements: new Map(),
    imports: [],
    importNodes: [],
    ...readExports(ast),
    names: new Set(),
    components: new Map(),
    cvas: new Map(),
    /** What functions are called with, by their names. In a file that is one component. */
    calls: new Map(),
  }
  // A class of Angular is given out by its own name, and its file may make several.
  if (mod.sfc && mod.sfc.lang !== 'angular') mod.exports.set('default', mod.sfc.name)
  if (mod.sfc?.lang === 'angular' && mod.sfc.template) mod.exports.set(mod.sfc.name, mod.sfc.name)
  const at = (node) => `${file}:${node.loc.start.line}:${node.loc.start.column + 1}`
  /** The classes of a look and the address edits use for them. Addresses are names, so they outlive edits. What comes from other files is left out. */
  const slotOf = (node, target, at = { code, way: [ast.program] }) => {
    const { parts = [], ...look } = (node && lookOf(node, { quote: '"', ...at }, target)) ?? {}
    const own = parts.map((part) => (part.ways?.length === 1 ? part.ways[0] : part)).filter((part) => part && !part.ways)
    return own.length ? { ...look, classes: own.flatMap((part) => part.classes || []).join(' '), parts: own } : null
  }

  for (const node of ast.program.body) {
    if (node.type === 'ImportDeclaration') {
      mod.importNodes.push(node)
      for (const s of node.specifiers) {
        const imported =
          s.type === 'ImportDefaultSpecifier' ? 'default'
          : s.type === 'ImportNamespaceSpecifier' ? '*'
          : s.imported.name ?? s.imported.value
        mod.imports.push({ local: s.local.name, imported, source: node.source.value, typeOnly: node.importKind === 'type' || s.importKind === 'type' })
        mod.names.add(s.local.name)
      }
    }
  }
  // A template of Angular names no file that its components come from.
  mod.imports.push(...(mod.sfc?.imports ?? []))

  const readCva = (name, call) => {
    const prop = (obj, key) => obj?.properties?.find((p) => (p.key?.name ?? p.key?.value) === key)?.value
    const [first] = call.arguments
    const [base, options] = isWhole(first) ? [prop(first, 'base'), first] : call.arguments
    const id = `${file}#${name}`
    const cva = { id, name, base: slotOf(base, `${id}/base`), groups: {}, defaults: {} }
    for (const g of prop(options, 'variants')?.properties ?? []) {
      const key = g.key?.name ?? g.key?.value
      if (!key) continue
      const group = (cva.groups[key] = {})
      for (const v of g.value.properties ?? []) {
        const name = v.key?.name ?? v.key?.value
        if (name === undefined) continue
        // It can be chosen also when its classes are not to be found.
        group[name] = slotOf(v.value, `${id}/${key}/${name}`)
        if (v.key.type === 'NumericLiteral') cva.numbers = [...new Set([...(cva.numbers ?? []), key])]
      }
    }
    for (const d of prop(options, 'defaultVariants')?.properties ?? []) {
      if (/^(String|Numeric|Boolean)Literal$/.test(d.value?.type)) cva.defaults[d.key.name ?? d.key.value] = String(d.value.value)
    }
    cva.node = options
    mod.cvas.set(name, cva)
  }

  /** What the names of the code stand for by the time an element uses them: `columns={columns}` says the words of its columns. */
  const values = new Map()
  const asked = (value) => phraseKeys(value.type === 'JSXExpressionContainer' && value.expression.type === 'Identifier' ? values.get(value.expression.name) : value)

  /** Functions that give no place to a block: what comes from a component is the component itself, and what comes from a loop is one of many. */
  const bases = new Set()
  /** The expression that is a place for one block, with what decides between several. */
  const seatIn = (node, way) => {
    if (mod.sfc || (node.type === 'ObjectProperty' && bases.has(node.value))) return null
    const from = /^(Return|Arrow)/.test(node.type) && way.findLast(({ type }) => /Function|Method/.test(type))
    return from && (from.type === 'ClassMethod' || bases.has(from)) ? null : handedOn(node, way)
  }

  /** Without this block and all that it stands in no page of the site would be shown. The component is the frame of those pages. */
  const holdPages = (block, owner) => {
    for (let at = block; at; at = mod.elements.get(at.parent)) at.pages = true
    if (owner) mod.components.get(owner).frame = true
  }

  /** Whether it is about the page that is open: in its own words, or in those that the names in it stand for. */
  const isOfPage = (test, left = 3) => {
    const words = test ? code.slice(test.start, test.end) : ''
    return OF_PAGE.test(words) || (left > 0 && [...new Set(words.match(/[a-z_$][\w$]*/gi))].some((name) => values.get(name) && values.get(name) !== test && isOfPage(values.get(name), left - 1)))
  }
  /** What goes one way or the other by a condition, and what comes after a way out: `if (pathname === '/login') return null`. */
  const turns = (node) => {
    if (node.type === 'LogicalExpression') return [node.left, [node.right]]
    if (/^(ConditionalExpression|IfStatement)$/.test(node.type)) return [node.test, [node.consequent, node.alternate]]
    return node.type === 'SwitchStatement' ? [node.discriminant, node.cases] : null
  }
  const isWayOut = (node) => node.type === 'IfStatement' && /^(Return|Throw)/.test((node.consequent.type === 'BlockStatement' ? node.consequent.body.at(-1) : node.consequent)?.type ?? '') && isOfPage(node.test)

  const visitElement = (node, ctx) => {
    const open = node.openingElement
    const tag = tagName(open.name)
    const mark = open.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === MARK)
    const id = mark?.value.value ?? (draft ? `new ${at(node)}` : at(node))
    const props = {}
    const dynamic = []
    const phrases = node.children.flatMap(asked)
    let className = null
    let hasClassName = false
    // A component of React in a file of Astro has one attribute for them all, and that takes nothing but words.
    const own = mod.sfc && node.isComponent !== 'jsx' && OWN[langOf(mod)]
    const here = { code, way: ctx.way, ...(own && { quote: own.quote, quoted: mod.sfc.quoted, strings: mod.sfc.strings, lists: langOf(mod) === 'svelte' && isSince(16) }) }
    const looks = []
    for (const attr of open.attributes) {
      if (attr.type === 'JSXSpreadAttribute') {
        // What comes later wins over what is written before it.
        const given = classIn(attr.argument, here)
        if (given !== undefined) [className, hasClassName] = [given && lookOf(given.node, given, id), true]
      }
      if (attr.toggles) looks.push(attr)
      if (attr.type !== 'JSXAttribute' || attr === mark) continue
      const name = tagName(attr.name)
      if (name === 'className') {
        hasClassName = true
        if (own) looks.push(attr)
        else className = attr.value && lookOf(attr.value, here, id)
        continue
      }
      const value = attr.value
      const inner = value?.type === 'JSXExpressionContainer' ? value.expression : value
      if (!value) props[name] = true
      else if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral'].includes(inner.type)) props[name] = inner.value
      else {
        dynamic.push(name)
        // What a handler says is said later and somewhere else.
        phrases.push(...(/^on[A-Z]/.test(name) ? phraseKeys(value) : asked(value)))
      }
      if (typeof props[name] === 'string' && namesPhrase(name, tag)) phrases.push(props[name])
    }
    if (looks.length) className = own.lookOf(looks, here, id)
    const units = unitsOf(node)
    // A component that comes from outside, `(Page) => (props) => <Page {...props} />`, is not the one to be taken away here.
    const seat = ctx.seat && leadsTo(ctx.seat, node) && !ctx.way.some((one) => isFunction(one) && madeBy(one).has(tag.split('.')[0])) ? ctx.seat : null
    const whole = !seat ? wholeOf(ctx, node) : seat === node ? node : { type: 'JSXExpressionContainer', start: seat.start, end: seat.end, loc: seat.loc, expression: seat, isBare: true }
    const slot = seat ? { seat } : whole && ctx.slot
    const row = seat ?? ctx.list ?? slot?.attr
    const isPage = Boolean(slot?.isPage || (ctx.parent && isRoute(ctx.parent.tag)))
    const element = {
      id, tag, file,
      line: node.loc.start.line,
      owner: ctx.owner,
      parent: ctx.parent?.id ?? null,
      // Blocks that can change places share a `list`; `unit` is the place in it. What an attribute shows, `actions={<Button />}`, is a list of one.
      // All that a template holds may begin where its first block does, `<header>…</header><main>…</main>`, and is another list than what is in that one.
      list: row ? `${file}:${row.start}${seat ? ':one' : row.type === 'JSXFragment' ? ':all' : ''}` : null,
      unit: seat ? 0 : ctx.unit,
      direct: ctx.unitNode === node,
      moves: Boolean(row && whole && !node.slot && !isPage),
      ...(slot && { alone: true }),
      ...(isPage && { page: true }),
      ...(ctx.byPage && { byPage: true }),
      loop: ctx.loop,
      props, dynamic, phrases, className, hasClassName,
      units: units.length,
      // What a page shows letter by letter is no text to edit.
      texts: node.isRaw ? [] : node.children.flatMap((c, i) => (c.type === 'JSXText' && !isBlank(c) ? [{ index: i, value: renderedText(c.value).trim() }] : [])),
      // Its text has come whole from the code, and there is no place for a block beside that.
      ...((node.says || open.attributes.some(fills)) && { takes: false }),
      hasElements: node.children.some((c) => c.type !== 'JSXText'),
      dynamicText: node.children.some((c) => c.type === 'JSXExpressionContainer' && c.expression.type !== 'StringLiteral' && givesText(c.expression)) || Boolean(node.says),
      marked: mod.sfc ? !node.unmarked : !UNMARKED.has(tag.split('.').at(-1)),
      node, mark,
      listNode: seat ? null : ctx.list,
      unitNode: seat ?? ctx.unitNode,
      whole, slot,
    }
    mod.elements.set(id, element)
    if (ctx.isSite || showsPages(tag, mod, dynamic.includes('name') ? null : props.name)) holdPages(element, ctx.owner)
    if (ctx.owner) {
      const component = mod.components.get(ctx.owner)
      component.root ??= id
      // What stands in no other block of it. What a function in it makes, `render={(row) => <Row {...props} />}`, others show.
      const isOwn = ctx.way.findLast(({ type }) => type.includes('Function')) === component.fn
      if (isOwn && !(component.shown.at(-1)?.node.end > node.start)) component.shown.push(element)
    }
    // Attributes hold their own trees (icons, route elements): no shared parent with children.
    for (const attr of open.attributes) {
      const isPage = isRoute(tag) || (attr.type === 'JSXAttribute' && PAGE.test(tagName(attr.name)))
      if (isPage && attr.value?.expression) bases.add(attr.value.expression)
      visit(attr, { ...ctx, ...ALONE, ...(attr.value && { slot: { attr, holder: element, isPage }, unit: 0, unitNode: attr.value }) })
    }
    // `<template v-if>` is not on the page, and what is in it stands in the block around. The same goes for `<svelte:boundary>`.
    const isNone = (mod.sfc && tag === 'template') || node.passes
    visitChildren(node, { ...ctx, parent: isNone && ctx.parent ? ctx.parent : element, byPage: Boolean(isNone && ctx.byPage) })
  }

  const visitChildren = (node, ctx) => {
    const units = unitsOf(node)
    // `render(<StrictMode><App /></StrictMode>)`: around the site there are only blocks that nobody sees.
    const leads = ctx.isSite && !/^[a-z]/.test(ctx.parent?.tag ?? '')
    for (const child of node.children) {
      const isSite = leads && (units.length === 1 || child.openingElement?.name.name === 'App')
      visit(child, { ...ctx, list: node, slot: null, seat: null, unit: units.indexOf(child), unitNode: child, isSite })
    }
  }

  const visit = (node, ctx) => {
    let next = makesNames(node) ? { ...ctx, way: [...ctx.way, node] } : ctx
    if (node.type === 'JSXElement') return visitElement(node, next)
    if (node.type === 'JSXFragment') return visitChildren(node, next)
    if (node.type === 'VariableDeclarator' && node.id.name) {
      mod.names.add(node.id.name)
      values.set(node.id.name, node.init)
      if (node.init?.type === 'CallExpression' && isLooks(node.init)) readCva(node.id.name, node.init)
      const init = functionOf(node.init)
      if (/^[A-Z]/.test(node.id.name) && init) next = enter(node.id.name, init, ctx)
    }
    if (node.type === 'FunctionDeclaration' && node.id) {
      mod.names.add(node.id.name)
      if (/^[A-Z]/.test(node.id.name)) next = enter(node.id.name, node, next)
    }
    if (node.type === 'ExportDefaultDeclaration') bases.add(functionOf(node.declaration))
    if (node.type === 'ObjectProperty' && PAGE.test(node.key.name ?? node.key.value)) bases.add(node.value)
    // A function that another one gives makes components: `(Page) => (props) => <Frame><Page {...props} /></Frame>`.
    if (/^(Return|Arrow)/.test(node.type)) bases.add(functionOf(node.argument ?? node.body))
    if (node.type === 'CallExpression') {
      const called = node.callee.property?.name ?? node.callee.name ?? node.callee.type
      if (['map', 'flatMap', 'from'].includes(node.callee.property?.name)) {
        next = { ...next, loop: true }
        for (const one of node.arguments) bases.add(one)
      }
      if (!next.owner && /^(render|hydrateRoot)$/.test(called)) next = { ...next, isSite: true }
      // Code that is read later may do anything.
      if (next.owner && /^(use[A-Z]|Import$)/.test(called)) mod.components.get(next.owner).hooks.add(called)
    }
    if (takesPages(node, mod, ctx.owner)) holdPages(ctx.parent, ctx.owner)
    if (mod.sfc && node.type === 'CallExpression' && node.callee.type === 'Identifier') mod.calls.set(node.callee.name, [...(mod.calls.get(node.callee.name) ?? []), node.arguments[0]])
    const seat = seatIn(node, next.way)
    if (seat) next = { ...next, seat }
    const [test, ways] = (!next.byPage && turns(node)) || []
    const byPage = ways && isOfPage(test) ? { ...next, byPage: true } : next
    for (const child of children(node)) {
      visit(child, ways?.includes(child) ? byPage : next)
      if (node.type === 'BlockStatement' && !next.byPage && isWayOut(child)) next = { ...next, byPage: true }
    }
  }

  const enter = (name, node, ctx) => {
    bases.add(node)
    if (ctx.owner) return ctx
    mod.components.set(name, { name, fn: node, root: null, shown: [], hooks: new Set(), line: node.loc.start.line, start: node.start, end: node.end })
    return { ...ctx, owner: name, ...ALONE, loop: false }
  }

  visit(ast.program, { owner: null, ...ALONE, loop: false, way: [] })

  const types = ast.types ?? typeTable(ast)
  // A file that is one component has its objects inside of that.
  if (mod.sfc) for (const [name, value] of values) addObject(types, name, value)
  for (const component of mod.components.values()) {
    const body = code.slice(component.start, component.end)
    Object.assign(component, toldTo(component, types))
    // Text and children only: safe to put on a page without knowing what else it needs.
    component.plain = !component.fn.params?.length
    component.children = /\bchildren\b/.test(body)
    component.asChild = /\basChild\b/.test(body)
    component.takesClass = takesClass(component.fn.params?.[0], body)
    component.takesChildren = takesChildren(component, mod)
    Object.assign(component, handsOn(component, mod))
    if (mod.sfc) OWN[langOf(mod)].about(component, mod)
    component.cva = [...mod.cvas.keys()].find((name) => new RegExp(`\\b${name}\\b`).test(body)) ?? null
    component.looks = component.cva ? null : readLooks(component, mod, slotOf)
    // A look that stands in a table of the code is there whether or not the types say so.
    if (component.looks) Object.assign(component, toldTo(component, types))
    component.face = faceOf(component, mod)
    // The look of the component itself is on that one, and the block needs none of its own.
    if (component.cva) component.passes = component.passes.filter((id) => !wears(mod, mod.elements.get(id), component.cva))
  }
  return mod
}

/**
 * The looks of a component that asks no function for them. What is different between its variants may stand in a table of the code, `TONES[tone]`, with a
 * prop to pick one, and what stands beside that always is what they share. Nothing can be added to them, so they are `typed` as well.
 */
function readLooks(component, mod, slotOf) {
  const { groups = {}, defaults = {}, required = [] } = component.options ?? {}
  const pattern = patternOf(component)
  const given = new Map(pattern?.type === 'ObjectPattern' ? pattern.properties.map((p) => [(p.value?.left ?? p.value)?.name, p.key?.name]) : [])
  const known = new Set([...Object.keys(groups), ...component.props.map(({ name }) => name)])
  const propOf = (by) => {
    const [name, holder] = by.split('.').reverse()
    return (!holder && given.get(name)) || (known.has(name) || (holder && holder === pattern?.name) ? name : null)
  }
  const tablesOf = (el) => (el?.className?.parts ?? []).filter(({ table }) => table && propOf(table.by)).map(({ table }) => table)
  const el = [...mod.elements.values()].find((one) => one.owner === component.name && tablesOf(one).length) ?? mod.elements.get(component.root)
  const id = `${mod.file}#${component.name}`
  const found = {}
  for (const { by, lines } of tablesOf(el)) {
    const values = (found[propOf(by)] ??= {})
    for (const [value, place] of lines) {
      const [was, slot] = [values[value], slotOf(place.node, `${id}/${propOf(by)}/${value}`, place)]
      values[value] = was && slot ? { ...was, classes: `${was.classes} ${slot.classes}`, parts: [...was.parts, ...slot.parts] } : (was ?? slot)
    }
  }
  const more = Object.keys(found).filter((name) => !(name in groups))
  if (![...Object.keys(groups), ...more].length) return null
  const always = (el?.className?.parts ?? []).filter((part) => !part.ways)
  const numbers = more.filter((name) => Object.keys(found[name]).every((value) => /^\d+$/.test(value)))
  return {
    id, typed: true,
    base: always.length ? { target: `${id}/base`, classes: always.map((part) => part.classes).join(' '), parts: always } : null,
    groups: {
      ...Object.fromEntries(Object.entries(groups).map(([name, values]) => [name, Object.fromEntries(Object.keys(values).map((value) => [value, found[name]?.[value] ?? null]))])),
      ...Object.fromEntries(more.map((name) => [name, found[name]])),
    },
    defaults: { ...defaults, ...Object.fromEntries(more.map((name) => [name, String(fallbackOf(component, name) ?? Object.keys(found[name])[0])])) },
    required: [...required, ...more.filter((name) => fallbackOf(component, name) === null)],
    ...(numbers.length && { numbers }),
  }
}

/** All the looks that a file has: those that a function gives, and those that stand in tables of its components. */
export const looksIn = (mod) => [...mod.cvas.values(), ...[...mod.components.values()].flatMap((component) => component.looks ?? [])]

/** What a component of Svelte takes: only that which its script says. What is put into it comes as `children`, or to `<slot />` as it was before. */
function aboutSvelte(component, mod) {
  const pattern = patternOf(component)
  const isObject = pattern?.type === 'ObjectPattern'
  const [named, rest] = [(name) => isObject && pattern.properties.some((p) => p.key?.name === name), isObject ? pattern.properties.some((p) => p.type === 'RestElement') : Boolean(pattern)]
  const elements = [...mod.elements.values()]
  const isOpen = (el) => el.tag === 'slot' && !el.props.name
  // `<Primitive {...rest} />` hands them on together with everything else.
  const isHanded = !named('children') && (rest || /\$\$(restProps|props)\b/.test(mod.code)) && elements.some(({ node }) => node.isComponent && !unitsOf(node).length && node.openingElement.attributes.some((a) => a.type === 'JSXSpreadAttribute'))
  component.plain = !component.fn.params.length
  component.children = /\{@render\s+[^}]*\bchildren\b/.test(mod.code) || elements.some(isOpen)
  component.takesChildren = component.children || isHanded
  component.takesClass = named('class') || rest || /\$\$(restProps\b|props\b)/.test(mod.code)
  component.asChild = false
}

/** What is true of every component of Vue: classes from outside come to its root by themselves, and `<slot />` shows what is put into it. */
function aboutVue(component, mod) {
  const slots = [...mod.elements.values()].filter((el) => el.tag === 'slot' && !el.props.name && !el.dynamic.includes('name'))
  component.plain = !component.fn.params.length
  component.children = slots.length > 0
  component.takesChildren = slots.length > 0
  component.takesClass = !/\binheritAttrs\s*:\s*false/.test(mod.code) || /\$attrs\b|useAttrs|\bclass\??\s*:/.test(mod.code)
  component.asChild = /\basChild\b|\bas-child\b|PrimitiveProps|<Primitive\b/.test(mod.code)
}

/** What a component of Astro takes: only that which its script says. What is put into it comes to `<slot />`. */
function aboutAstro(component, mod) {
  const pattern = patternOf(component)
  const isObject = pattern?.type === 'ObjectPattern'
  const given = ['Astro.props', ...(isObject || !pattern ? [] : [pattern.name])].map((name) => name.replace(/[.$]/g, '\\$&')).join('|')
  component.plain = !component.fn.params.length
  component.children = [...mod.elements.values()].some((el) => el.tag === 'slot' && !el.props.name && !el.dynamic.includes('name')) || /\bAstro\.slots\.render\(\s*["']default["']/.test(mod.code)
  component.takesChildren = component.children
  component.takesClass = (isObject && pattern.properties.some((p) => p.type === 'RestElement' || (p.key?.name ?? p.key?.value) === 'class')) || new RegExp(`(\\.\\.\\.(${given})(?![\\w$.])|(^|[^\\w$.])(${given})(\\.class\\b|\\[["']class["']\\]))`).test(mod.code)
  component.asChild = false
}

/** What is true of a component of Angular: its tag is on the page, so classes from outside get there by themselves, and `<ng-content />` shows what is put into it. */
function aboutAngular(component, mod) {
  const isOpen = (el) => el.owner === component.name && el.tag === 'ng-content' && !el.props.select
  component.plain = !component.fn.params.length
  component.children = component.fn.kind === 'Directive' || [...mod.elements.values()].some(isOpen)
  component.takesChildren = component.children
  component.takesClass = true
  component.asChild = false
}

/** Files that are one component each, by how they are written: the quotes that new classes get, how to read those of a tag, and what is true of the component. */
const OWN = {
  vue: { quote: "'", lookOf: lookOfBoth, about: aboutVue },
  svelte: { quote: "'", lookOf: lookOfTag, about: aboutSvelte },
  astro: { quote: '"', lookOf: lookOfList, about: aboutAstro },
  angular: { quote: "'", lookOf: lookOfAll, about: aboutAngular },
}

/**
 * What a component can look like, by the looks that its code asks for: `class={button({ variant, size })}`. Its parts may have several of
 * them, and of each only that can be chosen from outside which the code hands over. One where it makes the choice by itself,
 * `buttonVariants()`, is the look of another component.
 * @param {{ local: string, cva: object }[]} all by the names that they have here
 */
export function looksOf(mod, component, all) {
  const says = (node, name) => new RegExp(`(?<![\\w$-])${name}(?![\\w$-])`).test(mod.code.slice(node.start, node.end))
  const pattern = patternOf(component)
  // It may be worked on before it is handed over: `const shown = tone ? null : variant`.
  const isGiven = (name, value) => (pattern?.type === 'ObjectPattern' ? pattern.properties.some((p) => p.key?.name === name) : says(value, name) || mod.code.includes(`props.${name}`))
  const takes = (given, name) => {
    if (given?.type !== 'ObjectExpression') return Boolean(given)
    const own = given.properties.findLast((p) => p.type === 'SpreadElement' || (p.key?.name ?? p.key?.value) === name)
    return own?.type === 'SpreadElement' || Boolean(own && !/Literal$/.test(own.value.type) && isGiven(name, own.value))
  }
  const found = all.flatMap(({ local, cva }) => {
    const calls = mod.calls.get(local)
    const names = Object.keys(cva.groups)
    const taken = names.filter((name) => !calls || calls.some((given) => takes(given, name)))
    return names.length && !taken.length ? [] : [{ local, cva, taken }]
  })
  if (!found.length) return null
  const look = classAttr(mod.elements.get(component.root))
  const main = found.find(({ local }) => look && says(look, local)) ?? found[0]
  const [groups, defaults, numbers] = [{}, {}, []]
  for (const { cva, taken } of found) {
    for (const name of taken.filter((one) => !(one in groups))) {
      groups[name] = cva.groups[name]
      const usual = fallbackOf(component, name) ?? cva.defaults[name]
      if (usual !== undefined) defaults[name] = String(usual)
      if (cva.numbers?.includes(name)) numbers.push(name)
    }
  }
  // A new variant goes to where the others are.
  const home = found.find(({ taken }) => taken.includes('variant')) ?? found.find(({ taken }) => taken.length) ?? main
  return { id: home.cva.id, base: main.cva.base, groups, defaults, ...(numbers.length && { numbers }) }
}

/** Whether a className given from outside gets anywhere. */
function takesClass(param, body) {
  const pattern = param?.type === 'AssignmentPattern' ? param.left : param
  if (!pattern) return false
  if (pattern.type === 'Identifier') {
    const all = `${pattern.name.replaceAll('$', '\\$')}(?![\\w$])`
    // `props.className`, `{...props}`, and `const { className } = props`. A `className` by itself is one of its own tags.
    return new RegExp(`(?<![\\w$.])${all}\\.className\\b|\\.\\.\\.${all}|\\{(?:[^{}]|\\{[^{}]*\\})*(?:\\bclassName\\b|\\.\\.\\.)(?:[^{}]|\\{[^{}]*\\})*\\}\\s*=\\s*${all}`).test(body)
  }
  if (pattern.type !== 'ObjectPattern') return true
  return pattern.properties.some((p) => p.type === 'RestElement' || p.key?.name === 'className')
}

/** What a component calls all that it is told, `props` or `rest`, and what it has taken out of that for itself. */
export function toldIn(component) {
  const [names, takes] = [new Set(), []]
  const take = (pattern) => {
    const isObject = pattern?.type === 'ObjectPattern'
    const all = isObject ? pattern.properties.find((p) => p.type === 'RestElement')?.argument : pattern
    if (all?.type !== 'Identifier') return
    names.add(all.name)
    if (isObject) takes.push(...pattern.properties.flatMap((p) => p.key?.name ?? p.key?.value ?? []))
  }
  take(patternOf(component))
  // `const { label, ...rest } = props`
  for (const { declarations = [] } of component.fn.body.body ?? []) for (const { id, init } of declarations) if (names.has(init?.name)) take(id)
  return { names, takes }
}

/**
 * The blocks that a component hands all that it is told on to, `<Button size="lg" {...props}>`: the page then takes such a one for the copy itself.
 * `hands` is the one that it starts with, null when that is one of several. `passes` are those that stand in others of its blocks, and `takes` is
 * what it keeps to itself.
 */
function handsOn(component, mod) {
  const { names, takes } = toldIn(component)
  const isGiven = ({ node }) => node.openingElement.attributes.some(({ type, argument }) => type === 'JSXSpreadAttribute' && names.has(argument.name))
  const first = component.shown.filter(isGiven)
  const passes = [...mod.elements.values()].filter((el) => el.owner === component.name && !component.shown.includes(el) && isGiven(el))
  return { hands: first.length === 1 ? first[0].id : null, passes: passes.map(({ id }) => id), takes }
}

/** The code of the classes that a block has. */
const classAttr = (el) => el?.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className')
/** Whether a name is spoken of there. */
const wears = (mod, el, name) => {
  const at = classAttr(el)
  return Boolean(at) && new RegExp(`(?<![\\w$-])${name}(?![\\w$-])`).test(mod.code.slice(at.start, at.end).replace(/^className/, ''))
}
/** The block that wears what a component is given to wear, where the one that it starts with has no classes: the window in `<Portal><Content className={cn('…', className)}>`. */
function faceOf(component, mod) {
  if (mod.sfc || component.cva || !component.takesClass || classAttr(mod.elements.get(component.root))) return null
  const pattern = patternOf(component)
  const given = pattern?.type === 'ObjectPattern' ? pattern.properties.find((p) => p.key?.name === 'className')?.value : null
  const name = (given?.type === 'AssignmentPattern' ? given.left : given)?.name ?? 'className'
  return [...mod.elements.values()].find((el) => el.owner === component.name && el.id !== component.root && wears(mod, el, name))?.id ?? null
}

/** Elements that hold no markup of their own. */
export const VOID = new Set(['input', 'img', 'br', 'hr', 'textarea', 'select', 'video', 'iframe', 'svg'])

/** Whether markup put between its tags gets anywhere. */
function takesChildren(component, mod) {
  if (!component.fn.params?.length) return false
  if (component.children) return true
  return [...mod.elements.values()].some(({ owner, tag, node }) => owner === component.name && !VOID.has(tag)
    && !node.children.some((c) => c.type !== 'JSXText' || c.value.trim())
    && node.openingElement.attributes.some((a) => a.type === 'JSXSpreadAttribute'))
}

/** Local type aliases and interfaces by name, and objects of the code by the name that types have for them: `typeof TONES`. */
export function typeTable(ast) {
  const table = new Map()
  for (const node of ast.program.body) {
    const d = node.type === 'ExportNamedDeclaration' ? node.declaration : node
    if (d?.type === 'TSTypeAliasDeclaration') table.set(d.id.name, d.typeAnnotation)
    if (d?.type === 'TSInterfaceDeclaration') table.set(d.id.name, { type: 'TSTypeLiteral', members: d.body.body, above: d.extends ?? [] })
    if (d?.type === 'VariableDeclaration') for (const { id, init } of d.declarations) addObject(table, id.name, init)
  }
  return table
}
const addObject = (types, name, value) => {
  const made = value && bare(value)
  if (name && made?.type === 'ObjectExpression') types.set(`typeof ${name}`, { type: 'TSTypeLiteral', members: made.properties })
}
/** The strings that a type is made of, `'sm' | 'md'` or `keyof typeof SIZES`, and null for any other. */
function stringsIn(type, types, depth = 0) {
  if (!type || depth > 6) return null
  if (types.has(type)) return stringsIn(types.get(type), types, depth + 1)
  if (type.type === 'TSParenthesizedType') return stringsIn(type.typeAnnotation, types, depth + 1)
  if (type.type === 'TSTypeReference') return stringsIn(types.get(type.typeName.name), types, depth + 1)
  const keys = type.type === 'TSTypeOperator' && type.operator === 'keyof' ? membersOf(type.typeAnnotation, types).map(({ computed, key }) => (computed ? null : (key?.name ?? key?.value))) : []
  const values = type.type === 'TSUnionType' ? type.types.map((t) => (t.type === 'TSLiteralType' ? t.literal.value : null)) : keys
  return values.length && values.every((value) => typeof value === 'string') ? values : null
}
/** The values that a type names one by one, `'sm' | 'md' | undefined`, when nothing else fits it. */
function saidBy(type, types, depth = 0) {
  if (!type || depth > 6) return null
  if (type.type === 'TSParenthesizedType') return saidBy(type.typeAnnotation, types, depth + 1)
  if (type.type === 'TSTypeReference') return saidBy(types.get(typeName(type)), types, depth + 1)
  const parts = (type.type === 'TSUnionType' ? type.types : [type]).filter((t) => !/^TS(Undefined|Null)Keyword$/.test(t.type))
  if (parts.length === 1 && parts[0] !== type) return saidBy(parts[0], types, depth + 1)
  return parts.every((t) => t.type === 'TSLiteralType') ? parts.filter((t) => t.literal.type === 'StringLiteral') : null
}
/** What the components of a file that take a look from it have as the type of one of its groups: `tone?: 'sm' | 'md'`. */
function askedFor(mod, name, group, types) {
  // A class of Angular with its template in another file is no component here.
  const classes = classesIn(mod.ast).map((one) => ({ name: one.name, fn: { params: paramsOf(one) }, start: one.node.start, end: one.node.end }))
  const isMeant = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$&')}(?![\\w$])`)
  return [...mod.components.values(), ...classes].filter(({ start, end }) => isMeant.test(mod.code.slice(start, end)))
    .flatMap((one) => membersOf(propsType(one, types), types).find((m) => (m.key?.name ?? m.key?.value) === group)?.typeAnnotation?.typeAnnotation ?? [])
}
/**
 * Where the types of a file name each look of a group, `tone?: 'sm' | 'md'`, for those components that take it from there. Whoever adds a look says it in them too.
 * @param {{ name: string, groups: object }} cva with the name that it has in this file
 * @param {string[]} [also] types that others take from this file
 * @returns {object[][]} the values that each of these types has
 */
export function namedIn(mod, { name, groups }, group, also = []) {
  const types = mod.ast.types ?? typeTable(mod.ast)
  const found = [...askedFor(mod, name, group, types), ...also.map((one) => types.get(one))].flatMap((type) => {
    const all = saidBy(type, types)?.filter((t) => t.literal.value in groups[group]) ?? []
    return all.length ? [all] : []
  })
  return [...new Map(found.map((all) => [all[0].start, all])).values()]
}
/** The names of types that such a component has from other files: `tone?: Tone`. */
export function typesAsked(mod, { name }, group) {
  const types = mod.ast.types ?? typeTable(mod.ast)
  const named = (type) => (type.type === 'TSUnionType' ? type.types.flatMap(named) : type.type === 'TSParenthesizedType' ? named(type.typeAnnotation) : type.type !== 'TSTypeReference' ? [] : types.has(typeName(type)) ? named(types.get(typeName(type))) : [typeName(type)])
  return askedFor(mod, name, group, types).flatMap(named)
}
/** One more value after the last of those: `| 'lg'`, written as they are. */
export function oneMore(code, all, name) {
  const [one, before = one] = all.toReversed()
  const [between = ' | '] = code.slice(before.end, one.start).match(/^\s*\|\s*$/) ?? []
  return { at: one.end, text: between + code[one.start] + name + code[one.start] }
}

/** `extends Base<T>` names a type like any other place does. */
export const typeAbove = (x) => ({ type: 'TSTypeReference', typeName: x.expression, typeParameters: x.typeParameters ?? x.typeArguments })
/** Props with something done to them are the same props. */
export const SAME_PROPS = /^(Readonly|Partial|Required|PropsWithChildren|Omit|Pick)$/
/** Names in a list of them: `Omit<Props, 'size' | 'tone'>`. */
const namesOf = (type) => (type?.type === 'TSUnionType' ? type.types : [type]).flatMap((t) => t?.literal?.value ?? [])

/** What an object of the code has in it, also one that stands in another: `typeof COLORS.light`. */
const objectAt = (name, types) => {
  if (name.type !== 'TSQualifiedName') return types.get(`typeof ${name.name}`)?.members ?? []
  const own = bare(objectAt(name.left, types).find((p) => !p.computed && (p.key?.name ?? p.key?.value) === name.right.name)?.value)
  return own?.type === 'ObjectExpression' ? own.properties : []
}
const membersOf = (type, types, depth = 0) => {
  if (depth > 12) return []
  const deeper = (t) => membersOf(t, types, depth + 1)
  if (type?.type === 'TSParenthesizedType') return deeper(type.typeAnnotation)
  if (type?.type === 'TSTypeQuery') return objectAt(type.exprName, types)
  if (type?.type === 'TSTypeLiteral') {
    const own = new Set(type.members.map((m) => m.key?.name))
    return [...type.members, ...(type.above ?? []).flatMap((x) => deeper(typeAbove(x))).filter((m) => !own.has(m.key?.name))]
  }
  if (type?.type === 'TSIntersectionType') return type.types.flatMap(deeper)
  if (type?.type !== 'TSTypeReference') return []
  const name = typeName(type)
  if (!SAME_PROPS.test(name)) return deeper(types.get(name))
  const [of, names] = (type.typeParameters ?? type.typeArguments)?.params ?? []
  const all = deeper(of)
  if (name === 'Partial') return all.map((m) => ({ ...m, optional: true }))
  return names ? all.filter((m) => namesOf(names).includes(m.key?.name) === (name === 'Pick')) : all
}
const typeName = ({ typeName: name }) => name.name ?? name.right?.name
export const patternOf = (component) => {
  const first = component.fn.params?.[0]
  return first?.type === 'AssignmentPattern' ? first.left : first
}
export const propsType = (component, types) => patternOf(component)?.typeAnnotation?.typeAnnotation ?? types.get(`${component.name}Props`)
/** The value a prop has when nobody gives one, if it is written right in the function's parameters. */
const fallbackOf = (component, name) => {
  const pattern = patternOf(component)
  const own = pattern?.type === 'ObjectPattern' ? pattern.properties.find((p) => p.key?.name === name)?.value : null
  const value = own?.type === 'AssignmentPattern' ? own.right : null
  return ['StringLiteral', 'NumericLiteral', 'BooleanLiteral'].includes(value?.type) ? value.value : null
}

/** Props that only mean something to the code, to React or to the browser. */
const INNER = /^(key|ref|className|style|children|id|type|role|name|htmlFor|as|asChild|form|tabIndex|autoComplete|testId)$|^on[A-Z]|class(es|Names?)?$/i
/** What `type` stands for in the browser. With other words it is a setting like any other: `type?: 'title' | 'link'`. */
const TYPES = /^(button|submit|reset|text|password|email|number|search|tel|url|date|time|datetime-local|month|week|color|file|checkbox|radio|range|hidden|image|module)$/
const isOwnType = (name, { kind, values }) => name === 'type' && kind === 'choice' && !values.every((value) => TYPES.test(value))
/** Any markup fits here, and a name like this says that words are meant. */
const WORDS = /label|title|text|description|sub|hint|note|caption|heading|message|name$/i

/** Types of what is drawn, and of what draws it. */
const DRAWN = /(Node|Element|Component|ComponentType|Icon)$/

/** What kind of value a prop takes, of those that can be given without writing code. */
function kindOf(type, types, name, depth = 0) {
  if (!type || depth > 6) return null
  const deeper = (t) => kindOf(t, types, name, depth + 1)
  if (types.has(type)) return deeper(types.get(type))
  const literal = type.type === 'TSLiteralType' ? type.literal.value : undefined
  if (type.type === 'TSBooleanKeyword' || typeof literal === 'boolean') return { kind: 'flag' }
  if (type.type === 'TSStringKeyword') return { kind: 'text' }
  if (type.type === 'TSNumberKeyword') return { kind: 'number' }
  if (type.type === 'TSParenthesizedType') return deeper(type.typeAnnotation)
  if (type.type === 'TSTypeReference') return typeName(type) === 'ReactNode' ? (WORDS.test(name) ? { kind: 'text' } : null) : deeper(types.get(typeName(type)))
  if (type.type === 'TSTypeOperator') {
    const values = stringsIn(type, types)
    return values && { kind: 'choice', values }
  }
  // `keyof typeof COLORS.light & keyof typeof COLORS.dark`
  if (type.type === 'TSIntersectionType') {
    const all = type.types.map(deeper)
    const values = all.every((one) => one?.kind === 'choice') ? all[0].values.filter((value) => all.every((one) => one.values.includes(value))) : []
    return values.length ? { kind: 'choice', values } : null
  }
  if (type.type !== 'TSUnionType') return null
  const parts = type.types.filter((t) => !['TSUndefinedKeyword', 'TSNullKeyword'].includes(t.type))
  if (parts.length === 1) return deeper(parts[0])
  const values = parts.map((t) => (t.type === 'TSLiteralType' ? t.literal.value : null))
  if (values.every((v) => ['string', 'number'].includes(typeof v))) return { kind: 'choice', values }
  const kinds = parts.map((t) => deeper(t)?.kind)
  // `width: number | string` is a number, or one with its unit.
  if (kinds.includes('text') && kinds.includes('number') && !kinds.includes('flag')) return { kind: 'text', numbers: true }
  return ['flag', 'text', 'number'].filter((kind) => kinds.includes(kind)).map((kind) => ({ kind }))[0] ?? null
}

/** The only thing that a prop takes when it is there at all: `fixed?: 'left'`. */
const onlyOne = ({ optional, typeAnnotation }) => {
  const value = typeAnnotation?.typeAnnotation.literal?.value
  return optional && ['string', 'number'].includes(typeof value) ? { kind: 'choice', values: [value] } : null
}

/** The names of all that a component can be told, where its type says each of them in words. Null where there may be more: `ComponentProps<typeof Icon>`. */
export function settingsIn({ ast }, component) {
  const types = ast.types ?? typeTable(ast)
  const isSaid = (type, depth = 0) => {
    const deeper = (one) => depth < 12 && isSaid(one, depth + 1)
    if (type?.type === 'TSParenthesizedType') return deeper(type.typeAnnotation)
    if (type?.type === 'TSTypeLiteral') return type.members.every((m) => m.type !== 'TSIndexSignature') && (type.above ?? []).every((x) => deeper(typeAbove(x)))
    if (type?.type === 'TSIntersectionType') return type.types.every(deeper)
    return type?.type === 'TSTypeReference' && deeper(SAME_PROPS.test(typeName(type)) ? (type.typeParameters ?? type.typeArguments)?.params[0] : types.get(typeName(type)))
  }
  const type = propsType(component, types)
  return isSaid(type) ? new Set(membersOf(type, types).map((m) => m.key?.name ?? m.key?.value)) : null
}

/** What can be told by the members of a type: switches, words, numbers and choices. `isOwn` where they are what a component takes, and not a thing of a list. */
export function toldBy(members, types, fallbackOf = () => null, isOwn = false) {
  const seen = new Set()
  return members.flatMap((m) => {
    const name = m.key?.name
    const found = m.type === 'TSPropertySignature' && name && !seen.has(name) && (kindOf(m.typeAnnotation?.typeAnnotation, types, name) ?? onlyOne(m))
    if (!found || (INNER.test(name) && !(isOwn && isOwnType(name, found)))) return []
    seen.add(name)
    const note = m.leadingComments?.at(-1)?.value.split('\n').map((l) => l.replace(/^[\s*]+/, '').trim()).find((l) => l && !l.startsWith('@'))
    return [{ name, ...found, optional: Boolean(m.optional), fallback: fallbackOf(name), ...(note && { note }) }]
  })
}
/** The same for a copy of a component, by its props type. */
const readProps = (component, types) => toldBy(membersOf(propsType(component, types), types), types, (name) => fallbackOf(component, name), true)

/** Props that a new instance could not do without, and that nobody but the developer can fill in. */
function requiredIn(component, types) {
  const [groups, numbers] = [{ ...component.options?.groups, ...component.looks?.groups }, component.looks?.numbers ?? []]
  return membersOf(propsType(component, types), types).filter((m) => {
    const name = m.key?.name
    if (!name || m.optional || (name in groups && !numbers.includes(name))) return false
    return name !== 'children' || m.typeAnnotation?.typeAnnotation.type === 'TSFunctionType'
  })
}

/** What stands for the data among them in a sample: a list that is empty, or a thing that nothing is known of. */
function stubsOf(component, types) {
  const known = (type, depth = 0) => {
    const inner = /^TS(ParenthesizedType|TypeOperator)$/.test(type?.type) ? type.typeAnnotation : type?.type === 'TSTypeReference' && types.get(typeName(type))
    return inner && depth < 6 ? known(inner, depth + 1) : type
  }
  return Object.fromEntries(requiredIn(component, types).flatMap((m) => {
    const type = known(m.typeAnnotation?.typeAnnotation)
    const name = type?.type === 'TSTypeReference' ? typeName(type) : ''
    if (!type || type.type === 'TSFunctionType' || m.type !== 'TSPropertySignature' || DRAWN.test(name) || kindOf(type, types, m.key.name)) return []
    return [[m.key.name, /^TS(Array|Tuple)Type$/.test(type.type) || /^(Readonly)?Array$/.test(name) ? [] : {}]]
  }))
}

/** What a component can be told, and what it must be, as far as `types` tell that by name: those of its own file, or of others too. */
export function toldTo(component, types) {
  const options = readOptions(component, types)
  const known = { ...component, options }
  return { options, props: readProps(component, types), needs: requiredIn(known, types).map((m) => m.key.name), stubs: stubsOf(known, types) }
}

/**
 * Variants of a component that does not use cva, read from its props type: every prop that is a
 * union of plain strings. The values have no classes of their own, so `typed` closes style editing.
 */
const MANY = 24
function readOptions(component, types) {
  const groups = {}
  const defaults = {}
  const required = []
  for (const m of membersOf(propsType(component, types), types)) {
    const name = m.key?.name
    const values = name && stringsIn(m.typeAnnotation?.typeAnnotation, types)
    // The HTML type of a button is behaviour, not a look, and so is one of all countries.
    if (!values || values.length > MANY || name === 'type') continue
    groups[name] = Object.fromEntries(values.map((v) => [v, null]))
    const fallback = fallbackOf(component, name)
    defaults[name] = fallback ?? values[0]
    if (fallback === null) required.push(name)
  }
  return Object.keys(groups).length ? { id: null, base: null, typed: true, groups, defaults, required } : null
}
