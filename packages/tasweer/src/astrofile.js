// Reads an Astro file into the same tree that a React component has, as sfc.js does it for Vue and sveltefile.js for Svelte: what stands
// between the fences is the body of a function, and the markup is what it returns. The markup is JSX, but for what HTML allows besides.
// Astro has no reader of its own that all its versions share, and this one keeps the place of every node in the file.
import { parse, parseExpression } from '@babel/parser'
import { decodeHTML, decodeHTMLAttribute } from 'entities'
import { alone, attrName, hidden, pascal } from './sfc.js'

export const isAstro = (file) => /\.astro$/i.test(file ?? '')

/** Tags that have nothing between them, so nothing ends them. */
const EMPTY = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
/** What ends the one before it, where the page leaves out its end. */
const ENDS = Object.entries({ li: 'li', 'dt dd': 'dt dd', option: 'option optgroup', tr: 'tr tbody tfoot', 'td th': 'td th tr tbody tfoot', 'thead tbody tfoot': 'tbody tfoot' })
  .map(([open, next]) => [new Set(open.split(' ')), new Set(next.split(' '))])
/** Words after which a value begins, so what comes next divides nothing and is not less than anything. */
const BEFORE = new Set('return typeof instanceof in of new delete void throw case do else await yield default extends'.split(' '))
/** What shows nothing of its own on the page. */
const UNMARKED = /^(head|slot|script|style|template|Fragment)$/
/** Attributes that tell Astro what to do with the tag. */
const DIRECTIVE = /^(client|server|set|is|define|transition):|^slot$/

/** Whether what comes from there is taken for components of React. All others take `class`, as the tags of a page do. */
export const isOfReact = (source) => !/\.(astro|vue|svelte)$|^astro[:/-]|[@/-]astro\b|^@astrojs\//.test(source)

const NOWHERE = { start: 0, end: 0 }
const id = (name) => ({ type: 'Identifier', name, ...NOWHERE })
const isBlank = (node) => node.type === 'JSXText' && !node.value.trim()
const isComment = (node) => node.type === 'JSXExpressionContainer' && node.expression.type === 'JSXEmptyExpression'

/** What a component is called: by its file, and a page by its address. `pages/shop/[id].astro` is ShopIdPage. */
export function nameOfAstro(file) {
  const parts = file.replace(/\.astro$/i, '').split('/')
  const pages = parts.lastIndexOf('pages')
  const isIndex = parts.at(-1) === 'index' && parts.length > 1
  const said = pages >= 0 && pages < parts.length - 1 ? [...parts.slice(pages + 1, isIndex ? -1 : undefined), 'page'] : [isIndex ? parts.at(-2) : parts.at(-1)]
  const name = said.map((part) => pascal(part.replace(/[^\w$-]+/g, '-').replace(/^-+|-+$/g, ''))).join('')
  return /^[A-Z]/.test(name) ? name : `Page${name}`
}

/** Where the code between the fences is. Nothing but blank lines may stand before it. */
function fencesOf(code) {
  const open = code.match(/^\uFEFF?\s*---/)
  if (!open) return null
  const start = open[0].length
  const rest = code.slice(start)
  const close = rest.match(/^[^\S\n]*---/m) ?? rest.match(/---/)
  return close ? { start, end: start + close.index, from: open[0].length - 3, to: start + close.index + close[0].length } : null
}

class Markup {
  /** @param {Set<string>} [theirs] names of components that React makes */
  constructor(code, from, theirs = new Set()) {
    this.code = code
    this.theirs = theirs
    /** The place that has been read up to. */
    this.now = from
    /** Tags that have no end yet. Code between them begins anew. */
    this.open = []
    /** In the head nothing is on the page. */
    this.isAside = false
    this.lines = [0]
    for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1)) this.lines.push(at + 1)
  }

  place(index) {
    let [low, high] = [0, this.lines.length - 1]
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.lines[middle] <= index) low = middle
      else high = middle - 1
    }
    return { line: low + 1, column: index - this.lines[low], index }
  }
  at = (start, end) => ({ start, end, loc: { start: this.place(start), end: this.place(end) } })
  error(words, index) {
    const loc = this.place(index)
    return Object.assign(new SyntaxError(`${words} (${loc.line}:${loc.column + 1})`), { loc, line: loc.line })
  }
  isHere = (words) => this.code.startsWith(words, this.now)
  /** What fits right here. */
  take(pattern) {
    pattern.lastIndex = this.now
    const found = pattern.exec(this.code)
    if (found) this.now = pattern.lastIndex
    return found
  }
  /** Goes on to the end of these words, or of the file. */
  past(words, from = this.now) {
    const at = this.code.indexOf(words, from)
    this.now = at < 0 ? this.code.length : at + words.length
  }

  /** The end of a piece of text between quotes that begins here. */
  quoted() {
    const quote = this.code[this.now++]
    for (; this.now < this.code.length; this.now++) {
      const letter = this.code[this.now]
      if (letter === '\\') this.now++
      else if (quote === '`' && this.isHere('${')) {
        this.now += 2
        this.scan()
      } else if (letter === quote) return void this.now++
    }
  }
  regex() {
    let isIn = false
    for (this.now++; this.now < this.code.length && this.code[this.now] !== '\n'; this.now++) {
      const letter = this.code[this.now]
      if (letter === '\\') this.now++
      else if (letter === '[') isIn = true
      else if (letter === ']') isIn = false
      else if (letter === '/' && !isIn) {
        this.now++
        return void this.take(/\w*/y)
      }
    }
  }

  /** Goes through code up to the brace that ends it, which it leaves for others. @returns the markup in it */
  scan() {
    const found = []
    let deep = 0
    /** A value stands before this place, so `<` means less, and `/` divides. */
    let isAfter = false
    while (this.now < this.code.length) {
      const letter = this.code[this.now]
      if (this.take(/\s+/y)) continue
      if (this.isHere('//')) this.past('\n')
      else if (this.isHere('/*')) this.past('*/', this.now + 2)
      else if (/["'`]/.test(letter)) {
        this.quoted()
        isAfter = true
      } else if (letter === '/' && !isAfter) {
        this.regex()
        isAfter = true
      } else if (letter === '<' && !isAfter && /[A-Za-z_$>!]/.test(this.code[this.now + 1])) {
        const made = this.group()
        found.push(made)
        isAfter = made.type !== 'JSXEmptyExpression'
      } else if (/[([{]/.test(letter)) {
        deep++
        this.now++
        isAfter = false
      } else if (/[)\]}]/.test(letter)) {
        if (letter === '}' && !deep) return found
        deep--
        this.now++
        isAfter = true
      } else {
        const word = this.take(/[\p{ID_Start}$_\d][\p{ID_Continue}$\u200c\u200d]*/uy)?.[0]
        if (word) isAfter = !BEFORE.has(word)
        else if (!this.take(/\+\+|--/y)) {
          this.now++
          isAfter = false
        }
      }
    }
    throw this.error('Скобка { не закрыта', this.code.length)
  }

  /** Markup among code. Several blocks may stand side by side there without anything around them. */
  group() {
    const start = this.now
    const nodes = []
    const { open } = this
    this.open = []
    let end = start
    do {
      if (end > start && this.now > end) nodes.push(this.text(end, this.now))
      nodes.push(this.isHere('<!--') ? this.comment() : this.element())
      end = this.now
      this.take(/\s+/y)
    } while (this.isHere('<!--') || (this.isHere('<') && /[A-Za-z_$>]/.test(this.code[this.now + 1])))
    this.now = end
    this.open = open
    const shown = nodes.filter((node) => !isComment(node) && !isBlank(node))
    if (!shown.length) return { type: 'JSXEmptyExpression', raw: '', ...this.at(start, end) }
    if (nodes.length === 1) return nodes[0]
    return this.fragment(nodes, start, end)
  }
  /** Blocks beside one another as one, though nothing says so in the file. */
  fragment(children, start, end) {
    const bounds = (type, at) => ({ type, ...this.at(at, at) })
    return hidden({ type: 'JSXFragment', openingFragment: bounds('JSXOpeningFragment', start), closingFragment: bounds('JSXClosingFragment', end), children, ...this.at(start, end) }, { isBlock: true })
  }

  /** Code between braces as an expression. Markup takes the place of what stood for it while the rest was read. */
  expression(start, end, found) {
    let text = ''
    let from = start
    const stands = new Map()
    for (const made of found) {
      const inner = this.code.slice(made.start, made.end)
      text += this.code.slice(from, made.start)
      // A note is no value, and has to go without a trace. A value may have several lines only as words between such quotes.
      if (made.type === 'JSXEmptyExpression') text += inner.replace(/[^\r\n]/g, ' ')
      else {
        text += `\`${inner.slice(1, -1).replace(/[^\r\n]/g, ' ')}\``
        stands.set(made.start, made)
      }
      from = made.end
    }
    text += this.code.slice(from, end)
    if (!text.replace(/\/\*[^]*?\*\/|\/\/.*/g, '').trim()) return { type: 'JSXEmptyExpression', raw: this.code.slice(start, end), ...this.at(start, end) }
    const { line, column } = this.place(start)
    const node = parseExpression(text, { sourceType: 'module', plugins: ['typescript'], allowAwaitOutsideFunction: true, startIndex: start, startLine: line, startColumn: column })
    return stands.size ? replaced(node, stands) : node
  }
  /** `{…}` from the brace that stands here. */
  braces() {
    const start = this.now++
    const found = this.scan()
    this.now++
    return { start, end: this.now, found }
  }
  container({ start, end, found }) {
    return { type: 'JSXExpressionContainer', expression: this.expression(start + 1, end - 1, found), ...this.at(start, end) }
  }

  text(start, end) {
    return { type: 'JSXText', value: decodeHTML(this.code.slice(start, end)), ...this.at(start, end) }
  }
  comment() {
    const start = this.now
    this.past('-->', start + 4)
    const place = this.at(start, this.now)
    return { type: 'JSXExpressionContainer', expression: { type: 'JSXEmptyExpression', raw: this.code.slice(start + 4, this.now - 3), ...place }, ...place }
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

  attributes(isComponent) {
    const given = []
    while (this.now < this.code.length) {
      this.take(/\s+/y)
      if (this.isHere('/*')) this.past('*/', this.now + 2)
      else if (this.isHere('//')) this.past('\n')
      else if (this.take(/\/?>/y)) return given
      else if (this.isHere('{')) {
        const braces = this.braces()
        const own = this.code.slice(braces.start + 1, braces.end - 1)
        const [lead, name] = own.match(/^\s*([\w$]+)\s*$/) ?? []
        if (/^(\s|\/\*[^]*?\*\/)*\.\.\./.test(own)) given.push({ type: 'JSXSpreadAttribute', argument: this.expression(braces.start + 1 + own.indexOf('...') + 3, braces.end - 1, braces.found), ...this.at(braces.start, braces.end) })
        else if (name) given.push(this.attribute(name, braces.start + 1 + lead.indexOf(name), braces.start + 1 + lead.indexOf(name) + name.length, this.container(braces), isComponent, braces))
      } else {
        const start = this.now
        const name = this.take(/[^\s=>/{}"'`]+/y)?.[0]
        if (!name) {
          this.now++
          continue
        }
        const end = this.now
        if (this.take(/\s*=\s*/y)) given.push(this.attribute(name, start, end, this.value(), isComponent))
        else given.push(this.attribute(name, start, end, null, isComponent))
      }
    }
    return given
  }
  value() {
    const start = this.now
    const { code } = this
    const letter = code[start]
    const inBraces = (expression) => ({ type: 'JSXExpressionContainer', expression, ...this.at(start, this.now) })
    if (letter === '{') return this.container(this.braces())
    if (letter === '`') {
      this.quoted()
      return inBraces(this.expression(start, this.now, []))
    }
    if (letter === '"' || letter === "'") {
      this.past(letter, start + 1)
      const words = code.slice(start + 1, this.now - 1)
      return { type: 'StringLiteral', value: decodeHTMLAttribute(words), ...this.at(start, this.now) }
    }
    const value = this.take(/[^\s>"'`{}]*/y)[0]
    return inBraces({ type: 'OpaqueExpression', value, ...this.at(start, this.now) })
  }
  attribute(name, start, end, value, isComponent, { start: from, end: to } = { start, end: value?.end ?? end }) {
    const place = this.at(from, to)
    if (DIRECTIVE.test(name)) {
      const inner = value?.type === 'JSXExpressionContainer' ? value.expression : null
      return hidden({ type: 'JSXDirective', raw: this.code.slice(from, to), ...(inner && inner.type !== 'OpaqueExpression' && { expression: inner }), ...place }, { name, said: value?.type === 'StringLiteral' ? value.value : null })
    }
    const own = name === 'class:list' ? 'className' : isComponent && name !== 'class' ? name : attrName(name)
    return { type: 'JSXAttribute', name: { type: 'JSXIdentifier', name: own, ...this.at(start, end) }, value, ...place }
  }

  element() {
    const { code } = this
    const start = this.now++
    const tag = this.take(/[A-Za-z_$][^\s/>={}"'`<]*/y)?.[0] ?? ''
    const isComponent = (/^[A-Z]/.test(tag) || tag.includes('.')) && (this.theirs.has(tag.split('.')[0]) ? 'jsx' : true)
    const { isAside } = this
    const name = tag && this.nameNode(tag, start + 1)
    const given = tag ? this.attributes(isComponent) : (this.take(/\s*>/y), [])
    const openEnd = this.now
    const isClosed = code[openEnd - 2] === '/' && !!tag
    // There are no elements in these, and a mark would be read as words.
    if (/^(head|title|textarea)$/.test(tag)) this.isAside = true
    const isRaw = /^(script|style)$/i.test(tag) || given.some((a) => a.type === 'JSXDirective' && a.name === 'is:raw')
    const isEmpty = isClosed || EMPTY.has(tag)
    const children = isEmpty ? [] : isRaw ? this.raw(tag) : this.children(tag)
    const from = this.now
    // What ends here may be another tag that this one stands in, and then this one has no end of its own.
    const close = isEmpty ? null : this.take(/<\/([^\s>]*)[^>]*>/y)
    if (close && close[1] !== tag) this.now = from
    const isEnded = close?.[1] === tag
    this.isAside = isAside
    const [end, place] = [this.now, this.at(start, this.now)]
    if (!tag) {
      if (!isEnded) throw this.error('Нет закрывающего </>', start)
      return { type: 'JSXFragment', openingFragment: { type: 'JSXOpeningFragment', ...this.at(start, openEnd) }, closingFragment: { type: 'JSXClosingFragment', ...this.at(from, end) }, children, ...place }
    }
    const seat = given.find((a) => a.type === 'JSXDirective' && a.name === 'slot')
    return hidden({
      type: 'JSXElement',
      openingElement: { type: 'JSXOpeningElement', name, attributes: given, selfClosing: isClosed, ...this.at(start, openEnd) },
      closingElement: isEnded ? { type: 'JSXClosingElement', name: this.nameNode(tag, from + 2), ...this.at(from, end) } : null,
      children, ...place,
    }, {
      isComponent, isRaw, unmarked: this.isAside || UNMARKED.test(tag), passes: tag === 'Fragment', seat, says: given.some((a) => a.type === 'JSXDirective' && /^set:/.test(a.name)),
    })
  }
  /** All up to the end of a tag whose words are no markup. */
  raw(tag) {
    const start = this.now
    const at = this.code.slice(start).search(new RegExp(`</${tag.replace(/[$.]/g, '\\$&')}\\s*>`, 'i'))
    this.now = at < 0 ? this.code.length : start + at
    return this.now > start ? [{ type: 'JSXText', value: this.code.slice(start, this.now), ...this.at(start, this.now) }] : []
  }

  /** What stands from here on, up to the end of the tag that it stands in, or of the file. */
  children(tag) {
    const { code, open } = this
    const nodes = []
    if (tag !== undefined) open.push(tag)
    let from = this.now
    const words = () => {
      if (this.now > from) nodes.push(this.text(from, this.now))
    }
    const done = () => {
      words()
      if (tag !== undefined) open.pop()
      return nodes
    }
    while (this.now < code.length) {
      const letter = code[this.now]
      const next = code[this.now + 1] ?? ''
      if (letter !== '{' && !(letter === '<' && /[A-Za-z_$>/!]/.test(next))) {
        this.now++
        continue
      }
      if (letter === '<' && next === '/') {
        const [, name] = code.slice(this.now).match(/^<\/([^\s>]*)/)
        if (open.includes(name)) return done()
        // Nobody has begun it. A browser goes on as if it was not there.
        words()
        this.past('>')
      } else if (letter === '<' && ENDS.some(([ends, by]) => ends.has(tag) && by.has(code.slice(this.now + 1).match(/^[\w-]*/)[0]))) return done()
      else {
        words()
        if (letter === '{') nodes.push(this.container(this.braces()))
        else if (this.isHere('<!--')) nodes.push(this.comment())
        else if (next === '!') this.past('>')
        else nodes.push(this.element())
      }
      from = this.now
    }
    return done()
  }
}

/** Puts nodes in the place of others, by where they begin. */
function replaced(node, stands) {
  if (node.type === 'TemplateLiteral' && stands.has(node.start)) return Object.assign(stands.get(node.start), node.extra && { extra: node.extra })
  for (const [key, value] of Object.entries(node)) {
    if (/^(loc|extra|errors|\w*[cC]omments)$/.test(key) || !value || typeof value !== 'object') continue
    if (Array.isArray(value)) node[key] = value.map((one) => (typeof one?.type === 'string' ? replaced(one, stands) : one))
    else if (typeof value.type === 'string') node[key] = replaced(value, stands)
  }
  return node
}

const isType = (node) => /^TS(Interface|TypeAlias|Enum)Declaration$/.test((node.type === 'ExportNamedDeclaration' && node.declaration ? node.declaration : node).type)
/** Lines that belong to the file and not to one use of the component: Astro takes them out of the rest by itself. */
const isOutside = (node) => node.type === 'ImportDeclaration' || /^Export/.test(node.type) || isType(node)
const isProps = (node) => (/^TS(As|Satisfies|NonNull)Expression$/.test(node?.type) ? isProps(node.expression) : node?.type === 'MemberExpression' && node.object.name === 'Astro' && node.property.name === 'props')

/** What a component takes, as the first parameter that a function of React would have: `const { title } = Astro.props`. */
function propsOf(lines, outside) {
  const typeOf = (name) => outside.some((line) => (line.declaration ?? line).id?.name === name && isType(line)) && { typeAnnotation: { type: 'TSTypeReference', typeName: id(name) } }
  for (const line of lines) {
    for (const one of line.declarations ?? []) {
      if (!isProps(one.init)) continue
      const said = one.id.typeAnnotation ?? (one.init.typeAnnotation && { typeAnnotation: one.init.typeAnnotation }) ?? typeOf('Props')
      return [{ ...one.id, ...(said && { typeAnnotation: said }) }]
    }
  }
  const type = typeOf('Props')
  return type ? [{ ...id('props'), typeAnnotation: type }] : []
}

/**
 * @param {boolean} [flat] only what stands in the file, one after another, for a comparison of two versions
 * @returns {object} the file as a tree of Babel. `sfc` tells where its parts are
 */
export function parseAstro(code, file, flat = false) {
  const fences = fencesOf(code)
  const comments = []
  let script = []
  if (fences) {
    const ast = parse(alone(code, fences.start, fences.end), { sourceType: 'module', plugins: ['typescript', 'decorators-legacy'], allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true })
    comments.push(...(ast.comments ?? []))
    script = [...ast.program.directives, ...ast.program.body]
  }
  const theirs = script.filter((n) => n.type === 'ImportDeclaration' && isOfReact(n.source.value)).flatMap((n) => n.specifiers.map((s) => s.local.name))
  const markup = new Markup(code, fences?.to ?? 0, new Set(theirs))
  const nodes = markup.children()
  const all = markup.at(0, code.length)
  const fileOf = (body) => ({ type: 'File', program: { type: 'Program', sourceType: 'module', directives: [], body, ...all }, comments, ...all })
  if (flat) {
    // Words between blocks are no lines of code, so they stand in something that may hold them.
    const shown = nodes.filter((n) => !isBlank(n)).map((node) => (node.type === 'JSXElement' ? node : { type: 'ExpressionStatement', expression: node, start: node.start, end: node.end, loc: node.loc }))
    return fileOf([...script, ...shown])
  }
  const lines = script.filter((n) => !isOutside(n))
  const outside = script.filter(isOutside)
  // Styles and scripts stand beside the markup.
  const isAside = (n) => n.type === 'JSXElement' && /^(style|script)$/.test(n.openingElement.name.name)
  const units = nodes.filter((n) => !isBlank(n) && !isComment(n) && !isAside(n))
  const own = nodes.filter((n) => !isBlank(n) && !isAside(n))
  const [from, to] = own.length ? [own[0].start, own.at(-1).end] : [fences?.to ?? 0, fences?.to ?? 0]
  const inside = nodes.filter((n) => n.start >= from && n.end <= to)
  const shown = units.length === 1 && units[0].type !== 'JSXText' ? units[0] : units.length ? markup.fragment(inside, from, to) : null
  const inner = [...lines, ...(shown ? [{ type: 'ReturnStatement', argument: shown, start: from, end: to, loc: markup.at(from, to).loc }] : [])]
  const body = hidden({ type: 'BlockStatement', body: inner, directives: [], ...all }, { sfc: true })
  const name = nameOfAstro(file)
  const fn = { type: 'FunctionDeclaration', id: id(name), body, ...all }
  hidden(fn, { params: propsOf(lines, outside) })
  return hidden(fileOf([...outside, fn]), {
    sfc: {
      lang: 'astro', name, options: null, quoted: [], setup: fences && { start: fences.start, end: fences.end }, plain: null, template: { start: from, end: to },
      importEnd: script.findLast((n) => n.type === 'ImportDeclaration')?.end ?? null,
    },
  })
}
