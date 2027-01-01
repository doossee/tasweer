// Reads what a component of Angular is made of into the same tree that a React component has, as sfc.js does it for Vue. Its class is a function,
// and its template is what that returns: `@for` is a `map`, and `@if` a condition. A template stands in the file of the class, between quotes, or
// in an .html beside it, which is a file of its own here. Every node keeps its place in the file.
import { createRequire } from 'node:module'
import path from 'node:path'
import { parseExpression } from '@babel/parser'
import { topNames } from './names.js'
import { Places } from './places.js'
import { classesIn, hasClasses, hostOf, keyOf, neededBy, paramsOf, readCode, readSelector, said, Selectors, textOf, usualTag } from './selectors.js'
import { attrName, camel, hidden, pascal } from './sfc.js'

/** The compiler of the project knows best what its templates may say, so it is the one that is asked. */
let compiler = null
/** @param {{ HtmlParser: any }} found `@angular/compiler` of the project */
export const readWith = (found) => void (compiler = found)
/** The one that is installed in a project. A copy of the project may have none, and then it is that of the last one. */
export function readAs(root) {
  try {
    readWith(createRequire(path.join(root, 'package.json'))('@angular/compiler'))
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
  }
}

/** What the tags of the templates stand for in the project that is open now. */
let known = null
export const knowTags = (found) => void (known = found)
/** What is known of them. */
export const tags = () => (known ??= new Selectors(''))
/** How a component is written in a template, on such a tag. Null for one that nobody knows. It goes by its key where that is known: another one may have the same name. */
export const writtenAs = (name, tag) => tags().written(name, tag)
/** The key of what a tag of a template stands for. */
export const keyIn = ({ sfc }, name) => (sfc.uses.has(name) ? keyOf(sfc.uses.get(name)) : name)

const isTemplate = (file) => /\.html?$/i.test(file ?? '')
/** Whether a file is one for this reader: a template, or code with classes of Angular in it. Other projects may have both, and those are none of its business. */
export const isAngular = (file, code) => Boolean(compiler) && (isTemplate(file) || (/\.[cm]?ts$/i.test(file ?? '') && hasClasses(code)))

const MARKUP = { tokenizeExpansionForms: true, tokenizeBlocks: true, tokenizeLet: true, preserveLineEndings: true }
const NOWHERE = { start: 0, end: 0 }
const id = (name) => ({ type: 'Identifier', name, ...NOWHERE })
const offsetOf = ({ start, end }) => [start.offset, end.offset]
const kindOf = (node) => node.constructor.name.replace(/^_/, '')
const isBlank = (node) => kindOf(node) === 'Text' && !node.value.trim()
/** The element that is all of this, whatever it asks before it is there. */
const elementOf = (node) => (node.type === 'JSXElement' ? node : node.element)
/** What makes nothing of its own on the page, or only hands on what it is given. */
const UNMARKED = /^(ng-(content|template|container)|router-outlet|script|style|link)$/
/** What the page has no tag for: whatever is in it stands in the block around. */
const PASSES = /^ng-(content|template|container)$/
/** How an attribute is written tells what it is for: `[src]`, `(click)`, `[(ngModel)]`, `#list`, `*ngIf`, or the long way with words. */
const SIGNS = [[/^\[\((.+)\)\]$|^bindon-(.+)$/, 'both'], [/^\[(.+)\]$|^bind-(.+)$/, 'bind'], [/^\((.+)\)$|^on-(.+)$/, 'on'], [/^([*#@].+)$|^((?:ref|let)-.+)$/, 'none']]
const signOf = (name) => {
  for (const [sign, kind] of SIGNS) {
    const found = name.match(sign)
    if (found) return { kind, name: found[1] ?? found[2] }
  }
  return { kind: 'said', name }
}

/** What stands in a string of the code, where a sign may be there for another one: `\'short\'`. Every place stays where it is. */
const unescaped = (text) => text.replace(/\\([^])/g, (_, sign) => (/[nrt]/.test(sign) ? '  ' : ` ${sign}`))

/** What `@defer` waits for somebody to do, with the block to do it with when it is named: `hover(more)`, `viewport({trigger: more, rootMargin: '100px'})`. */
const WAITS = /\b(?:viewport|hover|interaction)\b(?:\s*\((?:\s*(?<one>[\w$]+)\s*|[^)]*?\btrigger\s*:\s*(?<other>[\w$]+)[^)]*|[^)]*)\))?/dg

/** What a component is called whose class nobody has found: by its file. `home/home.component.html` is HomeComponent. */
export function nameOfTemplate(file) {
  const name = pascal(file.split('/').at(-1).replace(/\.html?$/i, '').replace(/[^\w$]+/g, '-').replace(/^-+|-+$/g, ''))
  return /^[A-Z]/.test(name) ? name : `Page${name}`
}

/** Words that a template may use for its names, and JavaScript for none: `(click)="delete(row)"`. */
const KEPT = /(?<![\w$.])(await|break|case|catch|class|const|continue|debugger|default|delete|do|enum|export|extends|finally|for|function|implements|import|interface|new|package|private|protected|public|return|static|super|switch|throw|try|while|with|yield)(?![\w$])/
const KEPT_HERE = new RegExp(KEPT, 'y')
/** What such a name starts with while Babel reads it. */
const STAND_IN = 'ꝺ'

/**
 * Finds the pipes in code of a template: `price | currency:'EUR':0`. Nothing else has such signs there.
 * @returns {{ text: string, pipes: number[] }} the same code with commas in their place, so that Babel can read it, and the places of the pipes
 */
function piped(code) {
  if (!code.includes('|') && !KEPT.test(code)) return { text: code, pipes: [] }
  const letters = [...code.split('')]
  const pipes = []
  const around = []
  let here = { isPiped: false, asks: 0 }
  // Words between backticks may have values among them, `${price | number} zł`, and those are code again.
  const words = (at) => {
    while (++at < code.length && code[at] !== '`') {
      if (code[at] === '\\') at++
      else if (code[at] === '$' && code[at + 1] === '{') return around.push(here), (here = { isPiped: false, asks: 0, isAmongWords: true }), at + 1
    }
    return at
  }
  for (let at = 0; at < code.length; at++) {
    const letter = code[at]
    const next = code[at + 1]
    if (letter === '`') at = words(at)
    else if (/["']/.test(letter)) while (++at < code.length && code[at] !== letter) at += code[at] === '\\'
    else if (/[([{]/.test(letter)) around.push(here), (here = { isPiped: false, asks: 0 })
    else if (/[)\]}]/.test(letter)) {
      const { isAmongWords } = here
      here = around.pop() ?? here
      if (isAmongWords) at = words(at)
    } else if (letter === '|' && next === '|') at++
    else if (letter === '|') pipes.push(at), (letters[at] = ','), (here.isPiped = true)
    else if (/[a-z]/.test(letter) && ((KEPT_HERE.lastIndex = at), KEPT_HERE.test(code))) letters[at] = STAND_IN
    else if (letter === '?' && (next === '?' || (next === '.' && !/\d/.test(code[at + 2] ?? '')))) at++
    else if (letter === '?') here.asks++
    else if (letter === ':' && here.asks) here.asks--
    else if (letter === ':' && here.isPiped) letters[at] = ','
    else if (/[,;]/.test(letter)) here = { isPiped: false, asks: 0 }
  }
  return { text: letters.join(''), pipes }
}
/** `price, currency, 'EUR'`, where the first comma was a pipe, is a call. */
function called(list, pipes) {
  const out = []
  let isIn = false
  for (const node of list) {
    const last = out.at(-1)
    const isPipe = last && node?.type === 'Identifier' && pipes.some((at) => at >= (last.extra?.parenEnd ?? last.end) && at < node.start)
    if (isPipe) out[out.length - 1] = { type: 'CallExpression', callee: node, arguments: [last], isPipe: true, start: last.start, end: node.end, loc: { start: last.loc.start, end: node.loc.end } }
    else if (isIn && last.isPipe) last.arguments.push(node), (last.end = node.end), (last.loc = { ...last.loc, end: node.loc.end })
    else out.push(node)
    isIn ||= isPipe
  }
  return out
}
function each(node, change) {
  for (const key of Object.keys(node)) {
    if (/^(loc|extra|errors|\w*[cC]omments)$/.test(key)) continue
    const value = node[key]
    if (Array.isArray(value)) node[key] = change(node, key, value.map((one) => (typeof one?.type === 'string' ? each(one, change) : one)))
    else if (typeof value?.type === 'string') node[key] = each(value, change)
  }
  return change(node, null, node)
}
/** The code of a class and that of its template name the same things: `this.title` is `title`. */
const plain = (node) => each(node, (_, key, value) => (key === null && value.type === 'MemberExpression' && value.object.type === 'ThisExpression' && !value.computed && value.property.type === 'Identifier' ? value.property : value))
function withPipes(node, pipes) {
  if (!pipes.length) return node
  const lists = { SequenceExpression: 'expressions', ArrayExpression: 'elements', CallExpression: 'arguments', OptionalCallExpression: 'arguments' }
  return each(node, (holder, key, value) => {
    if (key !== null) return key === lists[holder.type] ? called(value, pipes) : value
    return value.type === 'SequenceExpression' && value.expressions.length === 1 ? Object.assign(value.expressions[0], value.extra && { extra: value.extra }) : value
  })
}

class Markup extends Places {
  /** @param {{ flat?: boolean, near?: () => Set<string>, used?: Map<string, import('./selectors.js').Known> }} how `near` tells what the class of the template takes, by its keys */
  constructor(code, { flat = false, near = undefined, used = new Map() } = {}) {
    super(code)
    Object.assign(this, { flat, near })
    /** Where code stands between quotes, and which ones: a string in it needs others. */
    this.quoted = []
    /** Whether Angular shows what is being read as it is written: `<pre ngNonBindable>`. */
    this.isAsItIs = false
    /** Classes that the tags of the file stand for, by the names that they go by in the tree. */
    this.used = used
    /**
     * Everything that the template may have from its class, with the place that shows it: components, directives and pipes. `isTag` is what a tag stands for.
     * @type {{ at: number, one: import('./selectors.js').Known, isTag?: boolean }[]}
     */
    this.helps = []
    /**
     * What goes by a name in the part of the template that is being read, with the tag or the line that says so. Each branch of `@if` is such a part, and so are
     * an `<ng-template>` and a tag with a star: a name is known all over its part and in those inside of it, and nowhere else.
     * @type {{ name: string, at: number, start: number, end: number, said: string, isLet?: boolean, asks?: object }[]} `at` is where the name stands, and `said` tells two things with one name apart
     */
    this.called = []
  }

  /** Reads such a part. `make` returns what stands for it in the tree. */
  apart(make) {
    const around = this.called
    this.called = []
    const node = make()
    hidden(node, { called: [...(node.called ?? []), ...this.called] })
    this.called = around
    return node
  }

  opaque = (start, end, more = {}) => ({ type: 'OpaqueExpression', raw: this.code.slice(start, end), ...more, ...this.at(start, end) })
  container = (expression, start, end) => ({ type: 'JSXExpressionContainer', expression, ...this.at(start, end) })

  /** Code of the template. A pipe is a call here: `price | currency:'EUR'` is `currency(price, 'EUR')`. Some of what a template may say is no JavaScript. */
  expression(start, end, around = ['', '']) {
    const own = this.code.slice(start, end)
    if (!own.trim()) return { type: 'JSXEmptyExpression', raw: own, ...this.at(start, end) }
    const first = this.read(own, start, around)
    const isInWords = !first.node && own.includes('\\')
    const { node, pipes, text } = isInWords ? this.read(unescaped(own), start, around) : first
    if (!this.flat) for (const at of pipes) for (const one of tags().byPipe.get(text.slice(at + 1).match(/^\s*([\w$]+)/)?.[1]) ?? []) this.helps.push({ at: start + at, one })
    if (!node) return this.opaque(start, end)
    // What it asks for is known then, but its own words have signs in them that are not to be told from here.
    return isInWords ? each(node, (_, key, one) => (key === null && /^(String|Template)Literal$/.test(one.type) ? { type: 'OpaqueExpression', values: one.expressions ?? [], start: one.start, end: one.end, loc: one.loc } : one)) : node
  }
  /** @returns {{ node: object | null, pipes: number[], text: string }} no node for what is no JavaScript */
  read(own, start, [before, after]) {
    const { text, pipes } = piped(own)
    try {
      const made = parseExpression(before + text + after, this.how(start, before.length))
      if (text.includes(STAND_IN)) each(made, (_, key, node) => (key === null && node.name?.[0] === STAND_IN ? Object.assign(node, { name: this.code.slice(node.start, node.end) }) : node))
      return { node: plain(withPipes(made, pipes.map((at) => start + at))), pipes, text: own }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return { node: null, pipes, text: own }
    }
  }
  /** What an event does may be several lines, and not only an expression. */
  handler(start, end) {
    const made = this.expression(start, end)
    return made.type === 'OpaqueExpression' ? Object.assign(this.expression(start, end, ['()=>{', '}']), this.at(start, end)) : made
  }
  name = (name, start) => ({ type: 'Identifier', name, ...this.at(start, start + name.length) })

  nameNode(name, start, long = name.length) {
    return { type: 'JSXIdentifier', name, ...this.at(start, start + long) }
  }

  /** Reads what stands between two places of the file. A string of the code may have signs in it that stand for others. */
  nodes(start, end, isInString) {
    const { line, column } = this.place(start)
    const { rootNodes, errors } = new compiler.HtmlParser().parse(this.code, '', { ...MARKUP, escapedString: isInString && this.code.slice(start, end).includes('\\'), range: { startPos: start, startLine: line - 1, startCol: column, endPos: end } })
    const [error] = errors
    if (error) {
      const loc = this.place(error.span.start.offset)
      throw Object.assign(new SyntaxError(`${error.msg} (${loc.line}:${loc.column + 1})`), { loc, line: loc.line })
    }
    return rootNodes
  }

  /** What a tag stands for: a component, or an element that a directive of the project dresses. Two versions of a file are compared by what is written there. */
  meant(tag, attrs, at) {
    if (this.flat) return null
    const given = new Map(attrs.filter(({ name }) => !/^[*#@]|^(ref|let)-/.test(name)).map(({ name, value }) => [signOf(name).name, value]))
    const all = tags().meant({ tag, attrs: given, classes: (given.get('class') ?? '').split(/\s+/) }, this.near)
    // `*ngFor="let row of rows"` is a directive as well, on a template that Angular puts around the tag.
    const star = attrs.find(({ name }) => name.startsWith('*'))
    const around = star ? tags().meant({ tag: 'ng-template', attrs: new Map(this.toldBy(star).filter(({ isName }) => !isName).map(({ key }) => [key, ''])), classes: [] }, this.near) : []
    const one = all.find(({ kind, file, name }) => kind === 'Component' || (file && tags().classes.get(`${file}#${name}`).isDressed)) ?? null
    for (const each of [...all, ...around]) this.helps.push({ at, one: each, isTag: each === one })
    return one && { name: this.calledHere(one), key: keyOf(one) }
  }
  /** What a class goes by in this file: its own name, but for the second one of that name, such as the Card of a package beside that of the project. */
  calledHere(one) {
    let name = one.name
    for (let i = 2; this.used.has(name) && keyOf(this.used.get(name)) !== keyOf(one); i++) name = one.name + i
    this.used.set(name, one)
    return name
  }

  /** The value of an attribute between its quotes: words, or words with values among them. */
  value(node) {
    if (!node.valueSpan) return null
    const [from, to] = offsetOf(node.valueSpan)
    // In a string of the code the quote may have a sign before it.
    const lead = this.code.slice(0, from).match(/\\?["']$/)?.[0].length ?? 0
    const place = this.at(from - lead, to + lead)
    const values = (node.valueTokens ?? []).filter(({ parts }) => parts[0] === '{{')
    if (!values.length) return lead ? { type: 'StringLiteral', value: node.value, ...place } : { type: 'JSXExpressionContainer', expression: { type: 'OpaqueExpression', value: node.value, ...place }, ...place }
    const [quasis, expressions] = [[], []]
    let at = from
    const words = (end) => quasis.push({ type: 'TemplateElement', value: { raw: this.code.slice(at, end), cooked: this.code.slice(at, end) }, ...this.at(at, end) })
    for (const { sourceSpan } of values) {
      const [start, end] = offsetOf(sourceSpan)
      words(start)
      expressions.push(this.expression(start + 2, end - 2))
      at = end
    }
    words(to)
    return { type: 'JSXExpressionContainer', expression: { type: 'TemplateLiteral', quasis, expressions, ...place }, ...place }
  }

  attribute(node, isComponent) {
    const place = this.at(...offsetOf(node.sourceSpan))
    const { kind, name } = signOf(node.name)
    const [from, to] = node.valueSpan ? offsetOf(node.valueSpan) : [place.end, place.end]
    const attr = (name, value) => ({ type: 'JSXAttribute', name: { type: 'JSXIdentifier', name, ...this.at(place.start, place.start + node.name.length) }, value, ...place })
    const directive = (expression) => ({ type: 'JSXDirective', raw: this.code.slice(place.start, place.end), ...(expression && { expression }), ...place })
    if (kind === 'said') return attr(isComponent && !/^(class|tabindex)$/.test(name) ? name : attrName(name), this.value(node))
    if (kind === 'none' || !node.valueSpan) return directive()
    const quote = this.code[from - 1]
    this.quoted.push({ start: from, end: to, quote })
    const lead = /["']/.test(quote) ? (this.code[from - 2] === '\\' ? 2 : 1) : 0
    const inQuotes = (expression) => this.container(expression, from - lead, to + lead)
    if (kind === 'on') return attr(camel(`on-${name.replace(/[^\w$]+/g, '-')}`), inQuotes(this.handler(from, to)))
    const expression = this.expression(from, to)
    if (kind === 'both') return attr(name, inQuotes(expression))
    const [, cls] = name.match(/^class\.(.+)$/) ?? []
    if (cls) return hidden(directive(expression), { toggles: { name: cls, write: (one, on) => `[class.${one}]="${on}"` } })
    if (/^(class|className|ngClass)$/.test(name)) return attr('className', inQuotes(expression))
    if (/^(style|ngStyle)$/.test(name)) return attr('style', inQuotes(expression))
    if (/^(style\.|@|animate\.)/.test(name)) return directive(expression)
    const own = name.replace(/^attr\./, '')
    return attr(isComponent && own === name ? name : attrName(own), inQuotes(expression))
  }

  element(node) {
    const star = this.flat ? null : node.attrs.find(({ name }) => name.startsWith('*'))
    if (!star) return this.tag(node)
    return this.starred(this.apart(() => this.tag(node)), star)
  }
  tag(node) {
    const { code } = this
    const [start, said] = offsetOf(node.sourceSpan)
    const [, openEnd] = offsetOf(node.startSourceSpan)
    const tag = node.name.replace(/^:[^:]*:/, '')
    for (const { name, value, sourceSpan } of node.attrs) {
      const [sign] = name.match(/^(#|ref-)(?=.)/) ?? []
      if (sign) this.called.push({ name: name.slice(sign.length), at: sourceSpan.start.offset + sign.length, start, end: openEnd, said: `<${tag} #="${value}">` })
    }
    const ends = node.endSourceSpan && node.endSourceSpan.start.offset >= openEnd ? offsetOf(node.endSourceSpan) : null
    const meant = this.meant(tag, node.attrs, start)
    const isComponent = Boolean(meant)
    const { isAsItIs } = this
    this.isAsItIs ||= node.attrs.some(({ name }) => name === 'ngNonBindable')
    const inner = tag === 'ng-template' ? this.apart(() => ({ children: this.children(node.children, true) })) : { children: this.children(node.children, true) }
    const { children, called } = inner
    // A tag that nobody has ended goes as far as what is in it.
    const end = Math.max(said, ends?.[1] ?? 0, children.at(-1)?.end ?? 0)
    const nameAt = (from) => this.nameNode(meant?.name ?? tag, from, tag.length)
    const made = {
      type: 'JSXElement', ...this.at(start, end),
      openingElement: { type: 'JSXOpeningElement', name: nameAt(start + 1), attributes: node.attrs.map((a) => this.attribute(a, isComponent)), selfClosing: /\/>$/.test(code.slice(start, openEnd)), ...this.at(start, openEnd) },
      closingElement: ends ? { type: 'JSXClosingElement', name: nameAt(ends[0] + 2), ...this.at(...ends) } : null,
      children,
    }
    const lets = node.attrs.filter(({ name }) => name.startsWith('let-'))
    hidden(made, {
      ...(meant && { known: tags().waysOf(meant.key).flatMap(({ attrs }) => attrs.map(([name]) => name)) }),
      isComponent, unmarked: UNMARKED.test(tag), passes: PASSES.test(tag), said: tag, isAsItIs: this.isAsItIs,
      says: node.attrs.some(({ name }) => /^\[(innerHTML|innerText|textContent)\]$/.test(name)),
      ...(lets.length && { params: lets.map(({ name }) => id(name.slice(4))) }),
      ...(called && { called }),
    })
    this.isAsItIs = isAsItIs
    return made
  }

  /**
   * What an attribute with a star says to its directive, as Angular takes it apart: `*ngFor="let row of rows; let i = index; trackBy: idOf"` is `ngFor`, `row`,
   * `ngForOf`, `i` and `ngForTrackBy`.
   * @returns {{ key: string, at: number, isName: boolean, said: [number, number] | null }[]} `isName` is set for what the directive gives, and `said` is where the code for one of its settings stands
   */
  toldBy({ name, valueSpan, sourceSpan }) {
    const [from, to] = valueSpan ? offsetOf(valueSpan) : [sourceSpan.end.offset, sourceSpan.end.offset]
    const text = unescaped(this.code.slice(from, to))
    const { templateBindings } = new compiler.Parser(new compiler.Lexer()).parseTemplateBindings(name.slice(1), text, sourceSpan, sourceSpan.start.offset + 1, from)
    return templateBindings.map((one) => {
      const isName = one instanceof compiler.VariableBinding
      return { key: one.key.source, at: one.key.span.start, isName, said: isName || !one.value ? null : [one.value.sourceSpan.start, one.value.sourceSpan.end] }
    })
  }

  /** `*ngIf="isOpen"` and the like: the element is there only when its code says so, or once for each of the things. */
  starred(element, star) {
    const { start, end } = element
    const place = this.at(start, end)
    const whole = (expression) => hidden({ type: 'JSXExpressionContainer', expression: { ...expression, ...place }, ...place }, { element })
    const [from, to] = star.valueSpan ? offsetOf(star.valueSpan) : [end, end]
    if (star.valueSpan) this.quoted.push({ start: from, end: to, quote: this.code[from - 1] })
    const told = this.toldBy(star)
    const names = told.flatMap(({ key, at, isName }) => (isName ? [this.name(key, at)] : []))
    const codes = told.flatMap(({ key, said }) => (said ? [{ key: key.slice(star.name.length - 1), node: this.expression(...said) }] : []))
    const loop = codes.find(({ key }) => key === 'Of')
    const main = loop ?? codes.find(({ key }) => !key)
    // What else it says: `else other`, `trackBy: idOf`.
    const asks = codes.flatMap((one) => (one === main ? [] : [one.node]))
    const more = asks.length ? { asks } : {}
    hidden(element, { star: { name: star.name.slice(1), start: star.sourceSpan.start.offset, end: star.sourceSpan.end.offset } })
    if (loop) return whole(this.eachOf(loop.node, names, element, more))
    if (names.length) hidden(element, { params: names, given: { words: `${star.name}=${this.code.slice(from, to)}`, asks: codes.map(({ node }) => node) } })
    return whole({ type: 'LogicalExpression', operator: '&&', left: main?.node ?? this.opaque(from, to), right: element, ...more })
  }

  /** What a function gives for each of the things. */
  eachOf(list, params, body, more = {}) {
    const fn = { type: 'ArrowFunctionExpression', params, body, ...more, ...this.at(body.start, body.end) }
    return { type: 'CallExpression', callee: { type: 'MemberExpression', object: list, property: { type: 'Identifier', name: 'map', ...this.at(list.end, list.end) }, computed: false, ...this.at(list.start, list.end) }, arguments: [fn] }
  }

  /** Words, and the values among them. In a `<textarea>` each sign like `&amp;` ends a piece of them, and a value is not told from words. */
  texts(nodes, isElement) {
    const out = []
    let from = null
    let value = ''
    const words = (to) => {
      if (from !== null && to > from) out.push(hidden({ type: 'JSXText', value, ...this.at(from, to) }, { loose: !isElement }))
      ;[from, value] = [null, '']
    }
    let last = nodes[0].sourceSpan.start.offset
    for (const { parts, sourceSpan } of nodes.flatMap(({ tokens }) => tokens)) {
      const [start, end] = offsetOf(sourceSpan)
      if (parts[0] === '{{') {
        words(start)
        out.push(this.container(this.expression(start + 2, end - 2), start, end))
      } else if (/\{\{[^]*\}\}/.test(parts[0])) {
        words(start)
        const values = [...this.code.slice(start, end).matchAll(/\{\{([^]*?)\}\}/g)].map(({ index, 1: { length } }) => this.expression(start + index + 2, start + index + 2 + length))
        out.push(this.container(this.opaque(start, end, { values }), start, end))
      } else if (end > start) {
        from ??= start
        // `&ngsp;` is a space that Angular is to keep.
        value += parts[0].replaceAll('\uE500', ' ')
      }
      last = end
    }
    words(last)
    return out
  }

  /** The values that a plural form asks for, `{count, plural, =1 {one cup} other {{{ count }} cups}}`. Its words stay as they are. */
  askedIn(node) {
    if (kindOf(node) === 'Expansion') return [this.expression(...offsetOf(node.switchValueSourceSpan)), ...node.cases.flatMap(({ expression }) => expression.flatMap((one) => this.askedIn(one)))]
    const own = kindOf(node) === 'Text' ? this.texts([node], false) : (node.attrs ?? []).map((one) => this.value(one))
    return [...own.flatMap((one) => (one?.type === 'JSXExpressionContainer' ? [one.expression] : [])), ...(node.children ?? []).flatMap((one) => this.askedIn(one))]
  }

  /** @param {boolean} isElement whether they stand right between the tags of an element, and not in a block */
  children(nodes, isElement) {
    const out = []
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const [start, end] = offsetOf(node.sourceSpan)
      const kind = kindOf(node)
      if (kind === 'Text') {
        const all = [node]
        while (i + 1 < nodes.length && kindOf(nodes[i + 1]) === 'Text') all.push(nodes[++i])
        out.push(...this.texts(all, isElement))
      } else if (kind === 'Comment') out.push(this.container({ type: 'JSXEmptyExpression', raw: node.value, ...this.at(start, end) }, start, end))
      else if (kind === 'Expansion') out.push(this.container(this.opaque(start, end, { values: this.askedIn(node) }), start, end))
      else if (kind === 'LetDeclaration') out.push(this.named(node))
      else if (kind === 'Block') {
        const parts = this.partsOf(nodes, i)
        i = parts.last
        out.push(this.flat ? this.plainBlock(parts.all) : this.block(parts.all))
      } else if (node.attrs) out.push(this.element(node))
    }
    return out
  }

  /** `@let total = price * count;` */
  named(node) {
    const [start, end] = offsetOf(node.sourceSpan)
    const place = this.at(start, end)
    const [from, to] = offsetOf(node.valueSpan)
    const made = { type: 'VariableDeclarator', id: this.name(node.name, node.nameSpan.start.offset), init: this.expression(from, to), ...place }
    this.called.push({ name: node.name, at: made.id.start, start, end, said: this.code.slice(from, to).replace(/\s+/g, ' '), isLet: true, asks: made.init })
    return hidden({ type: 'VariableDeclaration', kind: 'const', declarations: [made], ...place }, { isForAll: true })
  }

  /** A block with all that go on with it: `@if`, `@else if`, `@else`. */
  partsOf(nodes, first) {
    const kindOfBlock = ({ name }) => name.replace(/\s+/g, ' ')
    const next = { if: /^else( if)?$/, for: /^empty$/, defer: /^(placeholder|loading|error)$/ }[kindOfBlock(nodes[first])]
    const all = [nodes[first]]
    let last = first
    for (let i = first + 1; next && i < nodes.length; i++) {
      const isOne = kindOf(nodes[i]) === 'Block' && next.test(kindOfBlock(nodes[i]))
      if (isOne) all.push(nodes[i]), (last = i)
      else if (kindOf(nodes[i]) !== 'Comment' && !isBlank(nodes[i])) break
    }
    return { all: all.map((node) => this.part(node, kindOfBlock(node))), last }
  }
  part(node, name) {
    const [start, end] = offsetOf(node.sourceSpan)
    const [, open] = offsetOf(node.startSourceSpan)
    const close = node.endSourceSpan ? node.endSourceSpan.start.offset : end
    return { name, node, start, end, open, close, said: node.parameters.map(({ expression, sourceSpan }) => ({ text: expression, start: sourceSpan.start.offset, end: sourceSpan.end.offset })), nodes: node.children }
  }

  /** The parts of `@switch`. One that ends without braces of its own, `@case (1) @case (2) {`, is there for the same as the next: `also` of that. */
  casesOf({ nodes }) {
    const cases = []
    let also = []
    for (const node of nodes.filter((n) => kindOf(n) === 'Block')) {
      const part = this.part(node, node.name)
      const [from, to] = node.endSourceSpan ? offsetOf(node.endSourceSpan) : [0, 0]
      if (from === to && /^(case|default)$/.test(part.name)) {
        also.push(part)
        continue
      }
      cases.push({ ...part, start: (also[0] ?? part).start, also })
      also = []
    }
    return cases
  }

  /** What a part of a block shows: the only thing that stands in it, or all of them side by side. */
  shown(part, isRow = false) {
    return this.apart(() => this.shownIn(part, isRow))
  }
  shownIn({ open, close, nodes }, isRow) {
    const units = nodes.filter((n) => !isBlank(n) && kindOf(n) !== 'Comment')
    if (!isRow && units.length === 1 && !/^(Text|LetDeclaration)$/.test(kindOf(units[0]))) {
      const [one] = this.children(units, false)
      if (one) return one.type === 'JSXExpressionContainer' ? hidden(one.expression, { element: one.element }) : one
    }
    const bounds = (type, from, to) => ({ type, ...this.at(from, to) })
    return hidden({ type: 'JSXFragment', openingFragment: bounds('JSXOpeningFragment', open, open), closingFragment: bounds('JSXClosingFragment', close, close), children: this.children(nodes, false), ...this.at(open, close) }, { isBlock: true })
  }

  /** What a block asks: `user(); as one`. */
  asked(said) {
    const [test, ...rest] = said
    const as = rest.map(({ text, start }) => ({ start, name: text.match(/^as\s+([\w$]+)/)?.[1] })).find(({ name }) => name)
    return { test: test ? this.expression(test.start, test.end) : null, names: as ? [this.name(as.name, this.code.indexOf(as.name, as.start + 2))] : [] }
  }

  block(parts) {
    const [first] = parts
    const place = this.at(first.start, parts.at(-1).end)
    const whole = (expression) => ({ type: 'JSXExpressionContainer', expression: { ...expression, ...place }, ...place })
    if (first.name === 'if') return this.choice(parts, whole, parts.map(({ said }) => this.asked(said)))
    if (first.name === 'switch') {
      const [on] = first.said
      const by = on ? this.expression(on.start, on.end) : this.opaque(first.start, first.open)
      const cases = this.casesOf(first)
      if (!cases.length) return whole(by)
      const fits = ({ name, said: [one] }) => (name === 'default' || !one ? null : { type: 'BinaryExpression', operator: '===', left: by, right: this.expression(one.start, one.end), ...this.at(one.start, one.end) })
      const asked = cases.map((part) => {
        const all = [...part.also, part].map(fits)
        return { test: all.includes(null) ? null : all.reduce((left, right) => ({ type: 'LogicalExpression', operator: '||', left, right, ...this.at(left.start, right.end) })), names: [] }
      })
      return this.choice(cases, whole, asked, true)
    }
    if (first.name === 'for') {
      const [head, ...rest] = first.said
      const [, name, gap] = head?.text.match(/^\(?\s*([\w$]+)(\s+of\s+)/) ?? []
      const others = rest.filter(({ text }) => /^let\s/.test(text)).flatMap(({ text, start }) => [...text.matchAll(/([\w$]+)\s*=(?!=)/g)].map((m) => this.name(m[1], start + m.index)))
      const track = rest.find(({ text }) => /^track\s/.test(text))
      const from = name ? head.start + head.text.indexOf(name) : first.start
      const list = name ? this.expression(from + name.length + gap.length, head.end) : this.opaque(first.start, first.open)
      const params = [...(name ? [this.name(name, from)] : []), ...others, ...['$index', '$count', '$first', '$last', '$even', '$odd'].map(id)]
      const call = { ...this.eachOf(list, params, this.shown(first), track && { each: this.expression(track.start + track.text.match(/^track\s+/)[0].length, track.end) }), ...this.at(first.start, first.end) }
      if (!parts[1]) return whole(call)
      const empty = this.shown(parts[1])
      const both = whole({ type: 'LogicalExpression', operator: '??', left: call, right: empty })
      const alone = elementOf(empty)
      if (alone) hidden(alone, { branch: { start: parts[1].start, end: parts[1].end, first: false, test: null, next: null, single: false, whole: both } })
      return both
    }
    // `@defer` with what is there until it comes, and any block that only a newer Angular knows.
    const fn = (body) => ({ type: 'ArrowFunctionExpression', params: [], body, ...this.at(body.start, body.end) })
    const shown = parts.map((part) => this.shown(part, true))
    const asks = this.waited(first, shown[parts.findIndex(({ name }) => name === 'placeholder')])
    return whole({ type: 'AwaitedExpression', argument: { type: 'NullLiteral', ...this.at(first.start, first.start) }, ways: shown.map(fn), asks })
  }

  /**
   * What `@defer` waits for: `when isReady()`, or for somebody to do something with a block, `on hover(more)`. Without a name that is what stands there until then,
   * and only one block may.
   * @param {object} [holder] what stands there until then
   */
  waited({ said }, holder) {
    return said.flatMap(({ text, start, end }) => {
      const [lead, how] = text.match(/^(?:(?:prefetch|hydrate)\s+)?(on|when)\s+/) ?? []
      if (how === 'when') return this.expression(start + lead.length, end)
      // To wake up what the server has sent, any of what stands there will do.
      if (how !== 'on' || text.startsWith('hydrate')) return []
      return [...text.matchAll(WAITS)].flatMap(({ groups, indices }) => {
        const key = groups.other ? 'other' : 'one'
        if (!groups[key]) {
          if (holder) hidden(holder, { isAlone: true })
          return []
        }
        const target = this.name(groups[key], start + indices.groups[key][0])
        return hidden({ type: 'TriggerExpression', target, ...this.at(target.start, target.end) }, { called: holder?.called.filter(({ isLet }) => !isLet) ?? [] })
      })
    })
  }

  /** The parts of a block of which the page shows one. */
  choice(parts, whole, asked, isSwitch = false) {
    const end = parts.at(-1).end
    const shown = parts.map((part) => this.shown(part))
    const say = ({ said }) => (said.length ? said.map(({ text }) => text).join('; ') : null)
    const made = parts.reduceRight((rest, part, i) => {
      const { test, names } = asked[i]
      if (names.length) hidden(shown[i], { params: names, given: { words: say(part), asks: [test] } })
      if (!test && !isSwitch) return shown[i]
      const range = this.at(part.start, end)
      const by = test ?? this.opaque(part.start, part.open)
      return rest || parts.length > 1
        ? { type: 'ConditionalExpression', test: by, consequent: shown[i], alternate: rest ?? { type: 'NullLiteral', ...this.at(end, end) }, ...range }
        : { type: 'LogicalExpression', operator: '&&', left: by, right: shown[i], ...range }
    }, null)
    const container = whole(made)
    shown.map(elementOf).forEach((one, i) => {
      if (!one) return
      const [part, next] = [parts[i], parts[i + 1]]
      hidden(one, { branch: { start: part.start, end: part.end, first: i === 0, isSwitch, test: part.said[0]?.text ?? null, next: next ? { end: next.open, test: say(next) } : null, single: parts.length === 1, whole: container } })
    })
    return container
  }

  /** For a comparison of two versions a block is a tag like any other. What goes on with it, such as `} @else {`, comes in it after what is its own. */
  plainBlock(parts) {
    const last = parts.at(-1)
    const tag = ({ name, node, open, said }, start, close, end, more = []) => hidden({
      type: 'JSXElement', ...this.at(start, end),
      openingElement: {
        type: 'JSXOpeningElement', name: { type: 'JSXIdentifier', name: `@${name}`, ...this.at(start, node.nameSpan.end.offset) }, selfClosing: false, ...this.at(start, open),
        attributes: said.map(({ text, start, end }) => ({ type: 'JSXDirective', raw: text.replace(/\s+/g, ' '), ...this.at(start, end) })),
      },
      closingElement: { type: 'JSXClosingElement', ...this.at(close, end) },
      children: [...this.children(node.children, false), ...more],
    }, { unmarked: true })
    return tag(parts[0], parts[0].start, last.close, last.end, parts.slice(1).map((part, i) => tag(part, parts[i].close, part.close, part.close)))
  }
}

/** The names that a template takes from elsewhere: all classes that its tags stand for, as an import of them would have it. `meant` tells that nobody has written it. */
const importsOf = (used, file) => [...used].map(([local, { name, file: home, source }]) => ({ local, imported: name, source: source ?? path.posix.relative(path.posix.dirname(file), home).replace(/^(?!\.\.?\/)/, './').replace(/\.[cm]?ts$/, ''), typeOnly: false, meant: true }))

/** The value of a member as the page has it: `computed(() => …)` is what the function gives. */
const settled = (value) => (value?.type === 'CallExpression' && /^(computed|linkedSignal)$/.test(value.callee.name) && /Function/.test(value.arguments[0]?.type) ? value.arguments[0] : value)
/** What a getter gives, when that is all that there is in it. It goes by its name, as a value does. */
const givenBy = ({ kind, body }) => (kind === 'get' && body.body.length === 1 && body.body[0].type === 'ReturnStatement' ? body.body[0].argument : null)
/** A member of a class as a line of a function. */
function lineOf(member) {
  const { start, end, loc, key, leadingComments } = member
  const place = { start, end, loc, leadingComments }
  const given = member.type === 'ClassMethod' && key.type === 'Identifier' ? givenBy(member) : null
  if (given) return { type: 'VariableDeclaration', kind: 'const', declarations: [{ type: 'VariableDeclarator', id: key, init: given, start, end, loc }], ...place }
  if (member.type === 'ClassMethod') return { type: 'FunctionDeclaration', id: member.kind === 'constructor' ? null : key, params: member.params.map((p) => p.parameter ?? p), body: member.body, ...place }
  if (member.type === 'ClassProperty' && key.type === 'Identifier') {
    const value = settled(member.value) ?? null
    return { type: 'VariableDeclaration', kind: value ? 'const' : 'let', declarations: [{ type: 'VariableDeclarator', id: key, init: value, start, end, loc }], ...place }
  }
  return { type: 'ExpressionStatement', expression: member.value ?? { type: 'NullLiteral', start: end, end, loc }, ...place }
}

/** The place for a mark of the tag that a component stands in: a note in its settings. The tag itself is written by whoever uses it. */
const NOTED = / \/\* data-tsv="([^"]*)" \*\//y

/**
 * The tag that a component stands in. It is no part of its template, but of what the page shows of it: `host: { class: 'block' }` says what it looks like.
 * @param {{ open: number, close: number, nodes: object[] } | null} part its template, when that is in this file
 */
function hostElement(one, markup, part) {
  const { code } = markup
  const { by, meta } = one
  const [way] = readSelector(textOf(said(meta, 'selector')))
  const tag = way?.tag ?? usualTag(one.name)
  const place = markup.at(by.start, one.node.end)
  const nameAt = markup.at(by.start, by.start + 1)
  const attrs = hostOf(one).flatMap(({ name: written, value, member, made, start, end }) => {
    const { kind, name } = signOf(written)
    if (kind === 'on' || kind === 'none') return []
    const at = markup.at(start, end)
    // In the settings of a class a new one may stand beside it.
    const attr = (name, given) => hidden({ type: 'JSXAttribute', name: { type: 'JSXIdentifier', name, ...markup.at(start, start + 1) }, value: given, ...at }, { isSetting: Boolean(value) })
    const isText = textOf(value) !== null
    if (kind === 'said') return value ? [attr(attrName(name), value.type === 'StringLiteral' ? value : markup.container(value, value.start, value.end))] : []
    const [from, to] = isText ? [value.start + 1, value.end - 1] : [start, end]
    const given = made?.body ?? (isText ? markup.expression(from, to) : member?.type === 'ClassProperty' ? settled(member.value) : member ? { type: 'Identifier', name: member.key?.name, ...markup.at(member.key.start, member.key.end) } : value)
    if (!given) return []
    const [, cls] = name.match(/^class\.(.+)$/) ?? []
    if (cls) return [hidden({ type: 'JSXDirective', raw: code.slice(start, end), expression: given, ...at }, { toggles: { name: cls, write: null }, isSetting: Boolean(value) })]
    if (/^(style\.|@|animate\.)/.test(name)) return []
    return [attr(/^(class|className|ngClass)$/.test(name) ? 'className' : attrName(name.replace(/^attr\./, '')), markup.container(given, given.start, given.end))]
  })
  const markAt = meta ? meta.start + 1 : null
  if (markAt !== null) {
    NOTED.lastIndex = markAt
    const mark = NOTED.exec(code)
    if (mark) attrs.push({ type: 'JSXAttribute', name: { type: 'JSXIdentifier', name: 'data-tsv' }, value: { type: 'StringLiteral', value: mark[1], ...markup.at(markAt, NOTED.lastIndex) }, ...markup.at(markAt + 1, NOTED.lastIndex) })
  }
  const [open, close] = part ? [part.open, part.close] : [by.end, by.end]
  return hidden({
    type: 'JSXElement', ...place,
    openingElement: { type: 'JSXOpeningElement', name: { type: 'JSXIdentifier', name: tag, ...nameAt }, attributes: attrs, selfClosing: false, ...markup.at(open, open) },
    closingElement: { type: 'JSXClosingElement', name: { type: 'JSXIdentifier', name: tag, ...markup.at(close, close) }, ...markup.at(close, close) },
    children: part ? markup.children(part.nodes, true) : [],
  }, { isComponent: false, unmarked: true, isHost: true, markAt, settings: meta, by: one.name, called: markup.called })
}

/** What a class shows: its template, in the tag that it stands in when that has something of its own to show. */
function shownBy(one, markup, part, isDressed) {
  const units = part?.nodes.filter((n) => !isBlank(n) && kindOf(n) !== 'Comment') ?? []
  if (isDressed || !part || !units.length || units.some((n) => /^(Text|Expansion)$/.test(kindOf(n)) || /^ng-content$/.test(n.name))) return hostElement(one, markup, part)
  return markup.shown(part, true)
}

/** The template that stands in the settings of a class, and the quotes around it. */
function templateOf({ meta }) {
  const node = said(meta, 'template')
  return node && textOf(node) !== null ? { start: node.start + 1, end: node.end - 1 } : null
}

/** What the class of a template has taken, and what the drafts have brought into it before any class takes that. Only few tags ask for it. */
function nearTo(by, brought) {
  let all = null
  return () => (all ??= new Set([...(by ? tags().reaches(by) : []), ...brought]))
}

/** Code with classes of Angular in it. Each class that shows something is a function here. */
function parseClasses(code, file, flat, brought) {
  const ast = readCode(code)
  const all = classesIn(ast).filter(({ kind }) => /^(Component|Directive)$/.test(kind))
  const used = new Map()
  const [quoted, strings] = [[], []]
  /** @type {Map<object, object>} */
  const made = new Map()
  for (const one of all) {
    const at = templateOf(one)
    const isDressed = hostOf(one).some(({ name }) => /^\[?(class|className|ngClass)(\]|\.|$)/.test(name))
    if (!at && !isDressed) continue
    const markup = new Markup(code, { flat, used, near: nearTo(tags().classes.get(`${file}#${one.name}`), brought) })
    const part = at && { open: at.start, close: at.end, nodes: markup.nodes(at.start, at.end, true) }
    if (at) strings.push({ ...at, quote: code[at.start - 1] })
    if (flat) {
      if (part) said(one.meta, 'template') && replaceValue(one.meta, 'template', hidden({ type: 'JSXFragment', openingFragment: markup.at(at.start - 1, at.start), closingFragment: markup.at(at.end, at.end + 1), children: markup.children(part.nodes, false), ...markup.at(at.start - 1, at.end + 1) }, { isBlock: true }))
      continue
    }
    const place = markup.at(one.by.start, one.node.end)
    const params = paramsOf(one)
    for (const member of one.node.body.body) plain(member)
    const shown = shownBy(one, markup, part, isDressed)
    const body = hidden({ type: 'BlockStatement', body: [...one.node.body.body.map(lineOf), { type: 'ReturnStatement', argument: shown, start: shown.start, end: shown.end, loc: shown.loc }], directives: [], ...place }, { sfc: true })
    made.set(one.node, hidden({ type: 'FunctionDeclaration', id: one.node.id, body, leadingComments: one.line.leadingComments, ...place }, { params, kind: one.kind, settings: one.meta, whole: one.node, needs: neededBy(one), helps: markup.helps }))
    quoted.push(...markup.quoted)
  }
  if (flat || !made.size) return ast
  ast.program.body = ast.program.body.map((line) => (made.has(line) ? made.get(line) : line.declaration && made.has(line.declaration) ? { ...line, declaration: made.get(line.declaration) } : line))
  const [main] = made.values()
  return hidden(ast, { sfc: { lang: 'angular', name: main.id.name, options: null, uses: used, quoted, strings, setup: null, plain: null, template: null, head: 0, importEnd: null, imports: importsOf(used, file).filter((i) => !topNames(ast).has(i.local)) } })
}
function replaceValue(object, name, value) {
  for (const p of object.properties) if ((p.key?.name ?? p.key?.value) === name) p.value = value
}

/** A template in a file of its own. What its class takes from outside is known from there. */
function parseTemplate(code, file, flat, brought) {
  const by = tags().of(file)
  const markup = new Markup(code, { flat, near: nearTo(by, brought) })
  const nodes = markup.nodes(code.startsWith('\uFEFF') ? 1 : 0, code.length, false)
  const all = markup.at(0, code.length)
  const fileOf = (body) => ({ type: 'File', program: { type: 'Program', sourceType: 'module', directives: [], body, ...all }, comments: [], ...all })
  if (flat) {
    // Words between blocks are no lines of code, so they stand in something that may hold them.
    const lines = markup.children(nodes.filter((n) => !isBlank(n)), false).map((node) => (node.type === 'JSXElement' ? node : { type: 'ExpressionStatement', expression: node, start: node.start, end: node.end, loc: node.loc }))
    return fileOf(lines)
  }
  const own = nodes.filter((n) => !isBlank(n))
  // Blank lines around it are the ends of the file, and not a place between its blocks.
  const [from, to] = own.length ? [own[0].sourceSpan.start.offset, own.at(-1).endSourceSpan?.end.offset ?? markup.children(own.slice(-1), false).at(-1)?.end ?? own.at(-1).sourceSpan.end.offset] : [0, code.length]
  const shown = markup.shown({ open: from, close: to, nodes: own.length ? nodes.slice(nodes.indexOf(own[0]), nodes.indexOf(own.at(-1)) + 1) : [] }, true)
  const name = by?.name ?? nameOfTemplate(file)
  // What its class has is known here, and nowhere else.
  const body = hidden({ type: 'BlockStatement', body: [{ type: 'ReturnStatement', argument: shown, start: from, end: to, loc: markup.at(from, to).loc }], directives: [], ...all }, { sfc: true, made: by?.members ?? [] })
  const fn = hidden({ type: 'FunctionDeclaration', id: id(name), body, ...all }, { params: by?.params ?? [], kind: 'Component', needs: by ? neededBy(by.one) : [], helps: markup.helps })
  return hidden(fileOf([fn]), { types: by?.types(), sfc: { lang: 'angular', name, options: null, uses: markup.used, quoted: markup.quoted, strings: [], setup: null, plain: null, template: { start: from, end: to }, head: 0, importEnd: null, by, imports: importsOf(markup.used, file) } })
}

/**
 * @param {boolean} [flat] only what stands in the file, one after another, for a comparison of two versions
 * @param {string[]} [brought] keys of what has come into its templates before any class takes it
 * @returns {object} the file as a tree of Babel. `sfc` tells where its parts are. A file of code without anything to show has none
 */
export const parseAngular = (code, file, flat = false, brought = []) => (isTemplate(file) ? parseTemplate : parseClasses)(code, file, flat, brought)
