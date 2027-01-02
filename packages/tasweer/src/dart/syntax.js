// Reads a Dart file into a tree. What it cannot make sense of becomes a piece without a shape, and all around it is still read:
// nothing that is written goes to the disk before the compiler of Dart itself has taken it.
import { DartError, END, lex, NAME, NUMBER, SIGN, STRING } from './lex.js'

/** Words that cannot be the name of anything. */
const RESERVED = new Set('assert break case catch class const continue default do else enum extends false final finally for if in is new null rethrow return super switch this throw true try var void while with'.split(' '))
const MODIFIERS = new Set('abstract augment base covariant external final interface late sealed static var const required'.split(' '))
/** How tight the signs between two values hold. */
const TIGHT = { '??': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '<=': 5, '>': 5, '>=': 5, '|': 6, '^': 7, '&': 8, '<<': 9, '>>': 9, '>>>': 9, '+': 10, '-': 10, '*': 11, '/': 11, '%': 11, '~/': 11 }
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '~/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=', '??='])
/** After these `a<b>` is a name with its types, and not two comparisons. */
const AFTER_TYPES = new Set(['(', '.', '==', '!=', ')', ']', '}', ';', ':', ',', ''])
/** After these `x is Foo?` ends, and there is no choice between two values. */
const AFTER_MAYBE = new Set([')', ']', '}', ',', ';', ':', '?', '??', '==', '!=', '&&', '||', '..', '?..', '=>', '=', 'is', 'as', 'when', 'in', ''])
const OPERATORS = new Set(['==', '<', '>', '<=', '-', '+', '/', '~/', '*', '%', '|', '^', '&', '<<', '~', '['])

class Reader {
  constructor(code, words, errors) {
    this.code = code
    this.words = words
    this.errors = errors
    this.i = 0
    /** Set where `(a) {` is a value with the body of a constructor after it, and not a function. */
    this.plain = false
    /** Set inside `final (a, b)`, where a name alone is a new one. */
    this.isFresh = false
  }

  get w() {
    return this.words[this.i]
  }
  peek(n = 1) {
    return this.words[Math.min(this.i + n, this.words.length - 1)]
  }
  /** Where the last word ended. */
  get last() {
    return this.words[this.i - 1]?.e ?? 0
  }
  is(v) {
    const { w } = this
    return w.v === v && w.t !== STRING
  }
  isName(w = this.w) {
    return w.t === NAME && !RESERVED.has(w.v)
  }
  fail(what = 'код') {
    throw new DartError(`Здесь ожидается ${what}`, this.w.s)
  }
  next() {
    return this.words[this.i++]
  }
  eat(v) {
    return this.is(v) ? this.next() : null
  }
  need(v) {
    return this.eat(v) ?? this.fail(`«${v}»`)
  }
  node(type, start, more) {
    return { type, start, end: this.last, ...more }
  }
  name() {
    const { w } = this
    if (!this.isName()) this.fail('имя')
    this.i++
    return { type: 'Name', name: w.v, start: w.s, end: w.e }
  }
  /** Several of them with commas between, up to a closing bracket, which stays. */
  list(close, read) {
    const found = []
    while (!this.is(close)) {
      found.push(read())
      if (!this.eat(',')) break
    }
    return found
  }

  // Types. `skip…` only tells where one ends, and gives -1 where there is none.

  skipTypes(i) {
    const { words } = this
    if (words[i].v !== '<' || words[i].t !== SIGN) return -1
    do {
      i++
      while (words[i].v === '@') i = this.skipNote(i)
      i = this.skipType(i)
      if (i < 0) return -1
      if (words[i].v === 'extends') {
        i = this.skipType(i + 1)
        if (i < 0) return -1
      }
    } while (words[i].v === ',')
    return words[i].v === '>' ? i + 1 : -1
  }
  skipNote(i) {
    const { words } = this
    i += 2
    while (words[i].v === '.' && words[i + 1].t === NAME) i += 2
    const types = this.skipTypes(i)
    if (types > 0) i = types
    return words[i].v === '(' && words[i].s === words[i - 1].e ? words[i].m + 1 : i
  }
  skipType(i, maybe = true) {
    const { words } = this
    const first = words[i]
    if (first.t === SIGN && first.v === '(') {
      i = this.skipRecord(i)
      if (i < 0) return -1
    } else if (first.t !== NAME || (RESERVED.has(first.v) && first.v !== 'void')) return -1
    else if (first.v === 'Function' && ['(', '<'].includes(words[i + 1].v)) i = this.skipShape(i)
    else {
      i++
      if (first.v !== 'void') {
        if (words[i].v === '.' && words[i + 1].t === NAME && words[i + 1].v !== 'new') i += 2
        if (words[i].v === '<') i = this.skipTypes(i)
      }
    }
    if (i < 0) return -1
    for (;;) {
      const isMaybe = maybe && words[i].v === '?' && words[i].t === SIGN
      const next = words[i + (isMaybe ? 1 : 0)]
      const isShape = next.v === 'Function' && ['(', '<'].includes(words[i + (isMaybe ? 2 : 1)].v)
      if (isShape) {
        i = this.skipShape(i + (isMaybe ? 1 : 0))
        if (i < 0) return -1
      } else return isMaybe ? i + 1 : i
    }
  }
  /** `Function<T>(int a, {String b})` */
  skipShape(i) {
    const { words } = this
    i++
    if (words[i].v === '<') i = this.skipTypes(i)
    return i >= 0 && words[i].v === '(' ? words[i].m + 1 : -1
  }
  /** `(int, {String name})` */
  skipRecord(i) {
    const { words } = this
    const end = words[i].m
    i++
    let isNamed = false
    while (i < end) {
      if ((words[i].v === '{' && !isNamed) || (words[i].v === '}' && isNamed)) {
        isNamed = true
        i++
        continue
      }
      while (words[i].v === '@') i = this.skipNote(i)
      i = this.skipType(i)
      if (i < 0) return -1
      if (words[i].t === NAME) i++
      if (words[i].v === ',') i++
      else if (isNamed && words[i].v === '}') i++
      else if (i < end) return -1
    }
    return end + 1
  }

  types() {
    const { s: start, mark = null } = this.w
    this.need('<')
    const list = []
    do {
      this.notes()
      list.push(this.type())
    } while (this.eat(','))
    this.need('>')
    return this.node('Types', start, { list, mark })
  }
  /** Names of types that a class or a function makes: `<T extends Object>`. */
  makes() {
    const start = this.w.s
    this.need('<')
    const list = []
    while (!this.is('>')) {
      const notes = this.notes()
      const name = this.w
      this.name()
      const bound = this.eat('extends') ? this.type() : null
      list.push({ type: 'Made', name: name.v, bound, notes, start: name.s, end: this.last })
      if (!this.eat(',')) break
    }
    this.need('>')
    return this.node('MadeTypes', start, { list })
  }
  makesMaybe() {
    return this.is('<') ? this.makes() : null
  }
  type(maybe = true) {
    const start = this.w.s
    let type
    if (this.is('(')) type = this.recordType()
    else if (this.is('Function') && ['(', '<'].includes(this.peek().v)) type = this.shape(start, null)
    else {
      if (!this.isName() && !this.is('void')) this.fail('тип')
      const path = [this.next().v]
      if (path[0] !== 'void' && this.is('.') && this.peek().t === NAME && this.peek().v !== 'new') {
        this.next()
        path.push(this.next().v)
      }
      const args = path[0] !== 'void' && this.skipTypes(this.i) > 0 ? this.types() : null
      type = this.node('Type', start, { name: path.at(-1), prefix: path.length > 1 ? path[0] : null, args, maybe: false })
    }
    for (;;) {
      const isMaybe = maybe && this.is('?')
      const [next, after] = [this.peek(isMaybe ? 1 : 0), this.peek(isMaybe ? 2 : 1)]
      const isShape = next.v === 'Function' && next.t === NAME && ['(', '<'].includes(after.v)
      if (isMaybe) {
        this.next()
        type.maybe = true
        type.end = this.last
      }
      if (!isShape) return type
      type = this.shape(start, type)
    }
  }
  shape(start, returns) {
    this.need('Function')
    const makes = this.makesMaybe()
    const params = this.shapeParams()
    return this.node('Shape', start, { name: 'Function', returns, makes, params, maybe: false })
  }
  /** What a function type takes: names say nothing there and may be left out. */
  /** What a function takes that is told by its type. In the old way of telling it, `each(item, done(result))`, a word alone is a name and not a type. */
  shapeParams(isOld = false) {
    const start = this.w.s
    this.need('(')
    const list = []
    for (let close = ')', kind = null; !this.is(')'); ) {
      if (!kind && (this.is('{') || this.is('['))) {
        kind = this.next().v
        close = kind === '{' ? '}' : ']'
        continue
      }
      if (this.is(close)) {
        this.next()
        break
      }
      const from = this.w.s
      this.notes()
      while (this.is('required') || this.is('covariant') || this.is('final')) this.next()
      const type = isOld && this.isName() && ['(', ',', ')', ']', '}'].includes(this.peek().v) ? null : this.type()
      const name = this.isName() ? this.next().v : null
      if (isOld && this.is('(')) (this.shapeParams(true), this.eat('?'))
      list.push(this.node('ShapeParam', from, { of: type, name, named: kind === '{' }))
      if (!this.eat(',') && !this.is(close)) this.fail()
    }
    this.need(')')
    return this.node('ShapeParams', start, { list })
  }
  recordType() {
    const start = this.w.s
    const params = this.shapeParams()
    return this.node('RecordType', start, { name: null, params, maybe: false })
  }

  // Notes for the compiler: `@override`.

  notes() {
    const found = []
    while (this.is('@')) {
      const start = this.next().s
      let name = this.next().v
      while (this.is('.') && this.peek().t === NAME) name += this.next().v + this.next().v
      const types = this.is('<') && this.skipTypes(this.i) > 0 ? this.types() : null
      if (this.is('.')) name += this.next().v + this.next().v
      const args = this.is('(') && this.w.s === this.last ? this.args() : null
      found.push(this.node('Note', start, { name, types, args }))
    }
    return found
  }

  // Parameters.

  params() {
    const start = this.w.s
    this.need('(')
    const list = []
    let kind = null
    while (!this.is(')')) {
      if (!kind && (this.is('{') || this.is('['))) {
        kind = this.next().v
        continue
      }
      if (kind && this.is(kind === '{' ? '}' : ']')) {
        this.next()
        this.eat(',')
        break
      }
      list.push(this.param(kind))
      if (!this.eat(',') && !this.is(')') && !(kind && this.is(kind === '{' ? '}' : ']'))) this.fail('запятая')
    }
    this.need(')')
    return this.node('Params', start, { list })
  }
  param(kind) {
    const start = this.w.s
    const notes = this.notes()
    const words = new Set()
    while (['required', 'covariant', 'final', 'var', 'const', 'late'].includes(this.w.v) && (this.peek().t === NAME || this.peek().v === '(')) words.add(this.next().v)
    const own = () => ((this.is('this') || this.is('super')) && this.peek().v === '.' ? this.next().v : null)
    let from = own()
    let of = null
    if (!from) {
      const after = this.skipType(this.i)
      const next = after > 0 ? this.words[after] : null
      if (next && next.t === NAME && (!RESERVED.has(next.v) || ((next.v === 'this' || next.v === 'super') && this.words[after + 1].v === '.'))) {
        of = this.type()
        from = own()
      } else if (this.is('void')) of = this.type()
    }
    if (from) this.need('.')
    const at = this.w
    const name = this.name()
    // The old way to tell the type of a function: `void onTap(int index)`.
    let shape = null
    if (this.is('(') || (this.is('<') && this.skipTypes(this.i) > 0)) {
      const makes = this.makesMaybe()
      shape = this.shapeParams(true)
      this.eat('?')
      of = { type: 'Shape', name: 'Function', returns: of, makes, params: shape, maybe: false, start: of?.start ?? at.s, end: this.last }
    }
    const value = this.eat('=') || (kind && this.eat(':')) ? this.expression() : null
    return this.node('Param', start, { name: name.name, at: name, of, from, value, named: kind === '{', optional: kind === '[' || (kind === '{' && !words.has('required')), field: words.has('final') || words.has('var'), notes })
  }

  // Values.

  args() {
    const { s: start, mark = null } = this.w
    const plain = this.plain
    this.plain = false
    this.need('(')
    const list = this.list(')', () => {
      const from = this.w.s
      const isNamed = this.w.t === NAME && this.peek().v === ':' && this.peek().t === SIGN
      const name = isNamed ? this.next() : null
      if (isNamed) this.next()
      const value = this.expression()
      return this.node('Arg', from, { name: name?.v ?? null, at: name && { start: name.s, end: name.e }, value })
    })
    this.need(')')
    this.plain = plain
    return this.node('Args', start, { list, mark })
  }

  expression(cascades = true) {
    const start = this.w.s
    if (this.is('throw')) {
      this.next()
      return this.node('Throw', start, { value: this.expression(cascades) })
    }
    let value = this.conditional()
    const sign = this.assignSign()
    if (sign) {
      this.i += sign.n
      const right = this.expression(cascades)
      value = { type: 'Assign', sign: sign.v, left: value, right, start, end: this.last }
    }
    if (!cascades || !(this.is('..') || this.is('?..'))) return value
    const parts = []
    while (this.is('..') || this.is('?..')) parts.push(this.cascade())
    return this.node('Cascade', start, { value, parts })
  }
  /** `>` stands alone, so `>>=` is three words side by side. */
  joined(first, ...rest) {
    if (!this.is(first)) return false
    let { e } = this.w
    return rest.every((v, k) => {
      const w = this.peek(k + 1)
      const fits = w.v === v && w.s === e
      e = w.e
      return fits
    })
  }
  assignSign() {
    const { v, t } = this.w
    if (t !== SIGN) return null
    if (ASSIGN.has(v)) return { v, n: 1 }
    if (v !== '>') return null
    if (this.joined('>', '>', '>', '=')) return { v: '>>>=', n: 4 }
    return this.joined('>', '>', '=') ? { v: '>>=', n: 3 } : null
  }
  binarySign() {
    const { v, t } = this.w
    if (t === NAME) return v === 'is' || v === 'as' ? { v, n: 1, tight: 5 } : null
    if (t !== SIGN) return null
    if (v === '>') {
      if (this.assignSign()) return null
      if (this.joined('>', '>', '>')) return { v: '>>>', n: 3, tight: 9 }
      if (this.joined('>', '>')) return { v: '>>', n: 2, tight: 9 }
      if (this.joined('>', '=')) return { v: '>=', n: 2, tight: 5 }
    }
    return Object.hasOwn(TIGHT, v) ? { v, n: 1, tight: TIGHT[v] } : null
  }
  conditional() {
    const start = this.w.s
    const test = this.binary(1)
    if (!this.is('?')) return test
    this.next()
    const yes = this.expression(false)
    this.need(':')
    const no = this.expression(false)
    return this.node('Choice', start, { test, yes, no })
  }
  binary(least) {
    const start = this.w.s
    let left = this.unary()
    for (;;) {
      const sign = this.binarySign()
      if (!sign || sign.tight < least) return left
      if (sign.v === 'is' || sign.v === 'as') {
        this.next()
        const not = sign.v === 'is' && Boolean(this.eat('!'))
        const of = this.testedType()
        left = this.node(sign.v === 'is' ? 'Is' : 'As', start, { value: left, of, not })
        continue
      }
      this.i += sign.n
      const right = this.binary(sign.tight + 1)
      left = this.node('Binary', start, { sign: sign.v, left, right })
    }
  }
  /** After `is` and `as` a question mark may begin a choice. */
  testedType() {
    const end = this.skipType(this.i, false)
    // `x as int < 5` compares, and the types that it seems to open are none.
    if (end < 0) return this.type(false)
    const { v, t } = this.words[end]
    const after = this.words[end + 1]
    const isMaybe = t === SIGN && v === '?' && (AFTER_MAYBE.has(after?.v) || (after?.v === 'Function' && this.words[end + 2].v === '('))
    return this.type(isMaybe)
  }
  unary() {
    const { w } = this
    if (w.t === SIGN && ['-', '!', '~', '++', '--'].includes(w.v)) {
      this.next()
      return this.node('Unary', w.s, { sign: w.v, value: this.unary() })
    }
    if (w.t === NAME && w.v === 'await' && this.begins(this.peek())) {
      this.next()
      return this.node('Await', w.s, { value: this.unary() })
    }
    return this.postfix()
  }
  /** Whether a value may begin with this word. */
  begins(w) {
    if (w.t === SIGN) return ['(', '[', '{', '-', '!', '~', '<', '.', '++', '--', '#'].includes(w.v) && !(w.v === '.' || w.v === '-')
    if (w.t === NAME) return !['is', 'as', 'in'].includes(w.v)
    return w.t !== END
  }
  postfix() {
    const start = this.w.s
    let value = this.selectors(this.primary(), start)
    if ((this.is('++') || this.is('--')) && this.w.t === SIGN) value = this.node('Postfix', start, { sign: this.next().v, value })
    return value
  }
  selectors(value, start) {
    for (;;) {
      const { w } = this
      if (w.t !== SIGN) return value
      if (w.v === '!' ) {
        // `a != b` is one sign, so this one says that there is a value.
        this.next()
        value = this.node('Sure', start, { value })
      } else if (w.v === '.' || w.v === '?.') {
        this.next()
        const at = this.w
        if (at.t !== NAME) this.fail('имя')
        this.next()
        value = this.node('Member', start, { value, sign: w.v, name: at.v, at: { start: at.s, end: at.e } })
      } else if (w.v === '[') value = this.index(value, start, false)
      else if (w.v === '?' && this.peek().v === '[' && this.peek().s === w.e && w.s === this.last && this.words[this.peek().m + 1].v !== ':') {
        this.next()
        value = this.index(value, start, true)
      } else if (w.v === '(') value = this.node('Call', start, { callee: value, types: null, args: this.args() })
      else if (w.v === '<') {
        const end = this.skipTypes(this.i)
        if (end < 0 || !AFTER_TYPES.has(this.words[end].v) || this.words[end].t === STRING) return value
        const types = this.types()
        value = this.is('(') ? { type: 'Call', start, callee: value, types, args: this.args(), end: this.last } : this.node('Typed', start, { value, types })
      } else return value
    }
  }
  index(value, start, maybe) {
    const plain = this.plain
    this.plain = false
    this.need('[')
    const at = this.expression()
    this.need(']')
    this.plain = plain
    return this.node('Index', start, { value, at, maybe })
  }
  cascade() {
    const start = this.next().s
    let value = { type: 'Self', start, end: this.last }
    if (this.is('[')) value = this.index(value, start, false)
    else {
      const at = this.next()
      if (at.t !== NAME) this.fail('имя')
      value = this.node('Member', start, { value, sign: '..', name: at.v, at: { start: at.s, end: at.e } })
    }
    value = this.selectors(value, start)
    const sign = this.assignSign()
    if (!sign) return value
    this.i += sign.n
    return { type: 'Assign', sign: sign.v, left: value, right: this.expression(false), start, end: this.last }
  }

  string() {
    const start = this.w.s
    const pieces = []
    while (this.w.t === STRING) {
      const w = this.next()
      const parts = w.parts.map((part) => {
        if (part.text) return { type: 'Text', start: part.s, end: part.e }
        if (part.name) return { type: 'Slot', start: part.s, end: part.e, value: { type: this.code.slice(part.s + 1, part.e) === 'this' ? 'This' : 'Name', name: this.code.slice(part.s + 1, part.e), start: part.s + 1, end: part.e } }
        const inner = new Reader(this.code, part.words, this.errors)
        const value = inner.expression()
        if (inner.w.t !== END) inner.fail()
        return { type: 'Slot', start: part.s, end: part.e, value }
      })
      pieces.push({ type: 'Piece', start: w.s, end: w.e, raw: w.raw, quote: w.quote, parts })
    }
    return this.node('String', start, { pieces })
  }

  primary() {
    const { w } = this
    const start = w.s
    const one = (type, more) => (this.next(), this.node(type, start, more))
    if (w.t === STRING) return this.string()
    if (w.t === NUMBER) return one('Number', { value: w.v })
    if (w.t === SIGN) {
      if (w.v === '(') return this.isFunction() ? this.function(start) : this.brackets()
      if (w.v === '[' || w.v === '{') return this.collection(start, null, false)
      if (w.v === '<') {
        const end = this.skipTypes(this.i)
        if (end < 0) this.fail()
        if (this.words[end].v === '(') return this.function(start, this.makes())
        return this.collection(start, this.types(), false)
      }
      if (w.v === '.') {
        this.next()
        const at = this.next()
        if (at.t !== NAME) this.fail('имя')
        return this.node('Short', start, { name: at.v, at: { start: at.s, end: at.e } })
      }
      if (w.v === '#') {
        this.next()
        if (this.is('[')) (this.next(), this.need(']'), this.eat('='))
        else if (this.w.t === SIGN) while (this.w.t === SIGN && this.w.s === this.last && OPERATORS.has(this.w.v)) this.next()
        else {
          this.next()
          while (this.is('.')) (this.next(), this.next())
        }
        return this.node('Symbol', start)
      }
      this.fail('значение')
    }
    if (w.t === END) this.fail('значение')
    switch (w.v) {
      case 'true': case 'false': return one('Bool', { value: w.v === 'true' })
      case 'null': return one('Null')
      case 'this': return one('This')
      case 'super': return one('Super')
      case 'new': return this.creation()
      case 'const': {
        const { v, t } = this.peek()
        if (t !== SIGN) return this.creation()
        this.next()
        if (v === '(') return { ...this.brackets(), start, fixed: true }
        if (v === '.') {
          const value = this.selectors(this.primary(), start)
          return { type: 'Const', value, start, end: this.last }
        }
        return this.collection(start, v === '<' ? this.types() : null, true)
      }
      case 'switch': return this.switchValue()
      case 'assert': case 'if': case 'for': this.fail('значение')
    }
    if (RESERVED.has(w.v)) this.fail('значение')
    const name = this.name()
    // `Function()` as a value of a type, and nothing else, looks like a call and is one here.
    return name
  }
  /** `const Text('a')`, `new m.Row<int>.of()` */
  creation() {
    const word = this.next()
    const start = word.s
    const first = this.w
    let callee = this.name()
    for (;;) {
      if (this.is('.')) {
        this.next()
        const at = this.next()
        if (at.t !== NAME) this.fail('имя')
        callee = this.node('Member', first.s, { value: callee, sign: '.', name: at.v, at: { start: at.s, end: at.e } })
      } else if (this.is('<')) callee = this.node('Typed', first.s, { value: callee, types: this.types() })
      else break
    }
    const { value, types } = callee.type === 'Typed' ? callee : { value: callee, types: null }
    return { type: 'Call', start, word: word.v, callee: value, types, args: this.args(), end: this.last }
  }
  /** Whether brackets hold what a function takes: its body comes right after. */
  isFunction() {
    const next = this.words[this.w.m + 1]
    if (next.t === STRING) return false
    if (next.v === '=>' ) return !this.plain
    if (next.v === '{') return !this.plain
    const after = this.words[this.w.m + 2]
    return (next.v === 'async' || next.v === 'sync') && next.t === NAME && (['=>', '{', '*'].includes(after?.v)) && !this.plain
  }
  function(start, makes = null) {
    const params = this.params()
    const body = this.body(true)
    return this.node('Function', start, { makes, params, body })
  }
  /** Brackets around a value, or several values together: `(a, b)`, `(x: 1)`. */
  brackets() {
    const start = this.w.s
    const plain = this.plain
    this.plain = false
    this.need('(')
    const fields = []
    let comma = false
    while (!this.is(')')) {
      const from = this.w.s
      const name = this.w.t === NAME && this.peek().v === ':' ? (this.next(), this.next(), this.words[this.i - 2]) : null
      const value = this.expression()
      fields.push(this.node('Arg', from, { name: name?.v ?? null, at: name && { start: name.s, end: name.e }, value }))
      comma = Boolean(this.eat(','))
      if (!comma) break
    }
    this.need(')')
    this.plain = plain
    if (fields.length === 1 && !comma && !fields[0].name) return this.node('Brackets', start, { value: fields[0].value })
    return this.node('Record', start, { list: fields })
  }
  collection(start, types, fixed) {
    const plain = this.plain
    this.plain = false
    const open = this.next()
    if (open.v !== '[' && open.v !== '{') this.fail('список')
    const close = open.v === '[' ? ']' : '}'
    const list = this.list(close, () => this.element())
    this.need(close)
    this.plain = plain
    return this.node(open.v === '[' ? 'List' : 'Table', start, { types, fixed, open: open.s, list })
  }
  /** What stands in a list or a table: `if (a) b else c`, `for (final x in y) z`, `...more`, `?maybe`, `key: value`. */
  element() {
    const start = this.w.s
    if (this.is('...') || this.is('...?')) {
      this.next()
      return this.node('Spread', start, { value: this.expression() })
    }
    if (this.is('if')) {
      this.next()
      const test = this.test()
      const yes = this.element()
      const no = this.eat('else') ? this.element() : null
      return this.node('IfElement', start, { ...test, yes, no })
    }
    if (this.is('for') || (this.is('await') && this.peek().v === 'for')) {
      this.eat('await')
      this.next()
      const head = this.forHead()
      const body = this.element()
      return this.node('ForElement', start, { ...head, body })
    }
    if (this.is('?')) {
      this.next()
      const value = this.entry(this.expression())
      return this.node('Maybe', start, { value })
    }
    return this.entry(this.expression())
  }
  entry(key) {
    if (!this.is(':')) return key
    this.next()
    const maybe = Boolean(this.eat('?'))
    const value = this.expression()
    return { type: 'Entry', key, value, maybe, start: key.start, end: this.last }
  }

  /** `(a)` of a condition, or `(a case final b when c)`. */
  test() {
    this.need('(')
    const test = this.expression()
    const shape = this.eat('case') ? this.pattern() : null
    const guard = shape && this.eat('when') ? this.expression() : null
    this.need(')')
    return { test, shape, guard }
  }
  forHead() {
    this.need('(')
    const start = this.w.s
    let made = null
    let of = null
    let test = null
    let steps = []
    if (!this.is(';')) {
      this.notes()
      const isIn = this.isName() && this.peek().v === 'in'
      if (isIn) made = this.name()
      else if (this.isMaking()) made = this.making()
      else made = this.expression()
    }
    const head = this.last
    if (this.eat('in')) of = this.expression()
    else {
      this.need(';')
      if (!this.is(';')) test = this.expression()
      this.need(';')
      steps = this.list(')', () => this.expression())
    }
    this.need(')')
    return { made: made && { ...made, start, end: head }, of, test, steps }
  }

  switchValue() {
    const start = this.next().s
    this.need('(')
    const value = this.expression()
    this.need(')')
    const plain = this.plain
    this.plain = false
    this.need('{')
    const cases = this.list('}', () => {
      const from = this.w.s
      const shape = this.pattern()
      // The arrow after `when (a)` belongs to the case and makes no function of what is in the brackets.
      this.plain = true
      const guard = this.eat('when') ? this.expression() : null
      this.plain = false
      this.need('=>')
      const body = this.expression()
      return this.node('Case', from, { shape, guard, body })
    })
    this.need('}')
    this.plain = plain
    return this.node('Switch', start, { value, cases })
  }

  // Patterns: `[final a, ...]`, `Box(:final size)`, `int n && > 0`.

  pattern(least = 0) {
    const start = this.w.s
    let left = least < 2 ? this.pattern(least + 1) : this.patternTail()
    const sign = ['||', '&&'][least]
    while (sign && this.is(sign)) {
      this.next()
      left = this.node('Pattern', start, { parts: [left, this.pattern(least + 1)] })
    }
    return left
  }
  patternTail() {
    const start = this.w.s
    let value = this.patternHead()
    for (;;) {
      if (this.is('as')) {
        this.next()
        value = { type: 'Pattern', parts: [value, this.type()], start, end: this.last }
      } else if ((this.is('?') || this.is('!')) && this.w.t === SIGN) {
        this.next()
        value = this.node('Pattern', start, { parts: [value] })
      } else return value
    }
  }
  patternHead() {
    const { w } = this
    const start = w.s
    if (w.t === SIGN) {
      if (['==', '!=', '<', '<=', '>'].includes(w.v) && !(w.v === '<' && ['[', '{'].includes(this.words[this.skipTypes(this.i)]?.v))) {
        this.i += this.joined('>', '=') ? 2 : 1
        return { type: 'Pattern', parts: [this.binary(6)], start, end: this.last }
      }
      const after = w.v === '(' ? this.skipType(this.i) : -1
      if (after > 0 && this.isName(this.words[after]) && !['when', 'as'].includes(this.words[after].v)) return this.newName(start)
      const types = w.v === '<' ? this.types() : null
      if (this.is('[') || this.is('{') || this.is('(')) {
        const close = { '[': ']', '{': '}', '(': ')' }[this.next().v]
        const parts = this.list(close, () => this.patternField(close))
        this.need(close)
        return this.node('Pattern', start, { parts: [...(types ? [types] : []), ...parts] })
      }
      return { type: 'Pattern', parts: [this.binary(6)], start, end: this.last }
    }
    if (w.t === NAME && (w.v === 'final' || w.v === 'var')) {
      this.next()
      const after = this.skipType(this.i)
      const of = after > 0 && this.isName(this.words[after]) && !['when', 'as'].includes(this.words[after].v) ? this.type() : null
      if (!of && (this.w.t === SIGN || ['(', '<', '.'].includes(this.peek().v))) return this.fresh(() => this.patternHead())
      const name = this.name()
      return this.node('NewName', start, { name: name.name, of })
    }
    if (this.isName() || this.is('void')) {
      const after = this.skipType(this.i)
      const next = this.words[after]
      if (after > 0 && this.isName(next) && !['when', 'as'].includes(next.v)) return this.newName(start)
      // `Box(size: final s)`, with types or a prefix.
      if (after > 0 && next.v === '(' && next.t === SIGN) {
        const of = this.type()
        this.next()
        const parts = this.list(')', () => this.patternField(')'))
        this.need(')')
        return this.node('Pattern', start, { parts: [of, ...parts] })
      }
    }
    if (this.isFresh && this.isName() && this.peek().t !== NAME && !['(', '<', '.'].includes(this.peek().v)) return this.node('NewName', start, { name: this.name().name, of: null })
    return { type: 'Pattern', parts: [this.binary(6)], start, end: this.last }
  }
  /** `var (a, b)`: all the names inside are new. */
  fresh(read) {
    const { isFresh } = this
    this.isFresh = true
    const pattern = read()
    this.isFresh = isFresh
    return pattern
  }
  newName(start) {
    const of = this.type()
    return this.node('NewName', start, { name: this.name().name, of })
  }
  patternField(close) {
    const start = this.w.s
    if (this.is('...')) {
      this.next()
      const inner = this.is(',') || this.is(close) ? [] : [this.pattern()]
      return this.node('Pattern', start, { parts: inner })
    }
    if (this.is(':')) {
      this.next()
      return { type: 'Pattern', parts: [this.pattern()], short: true, start, end: this.last }
    }
    if (close === ')' && this.w.t === NAME && this.peek().v === ':') {
      this.next()
      this.next()
      return { type: 'Pattern', parts: [this.pattern()], start, end: this.last }
    }
    if (close !== '}') return this.pattern()
    const { isFresh } = this
    this.isFresh = false
    const key = this.pattern()
    this.isFresh = isFresh
    if (!this.eat(':')) return key
    return { type: 'Pattern', parts: [key, this.pattern()], start, end: this.last }
  }

  // Lines of code.

  /** Whether a line makes a name, and does not only do something. */
  isMaking() {
    const { w } = this
    if (w.t === NAME) {
      if (w.v === 'final' || w.v === 'var') return true
      if (w.v === 'late') return this.peek().t === NAME && this.peek().v !== 'is'
      if (w.v === 'const') {
        const after = this.skipType(this.i + 1)
        const next = this.words[after]
        return (this.isName(this.peek()) && this.peek(2).v === '=') || (after > 0 && this.isName(next) && ['=', ';', ','].includes(this.words[after + 1].v))
      }
    } else if (w.t !== SIGN || w.v !== '(') return false
    const after = this.skipType(this.i)
    if (after < 0 || !this.isName(this.words[after])) return false
    const { v, t } = this.words[after + 1]
    return t !== STRING && ['=', ';', ',', 'in'].includes(v)
  }
  /** Where the body of a function made in the middle of the code begins, or -1. */
  localFunction() {
    const from = this.is('external') || this.is('static') ? this.i + 1 : this.i
    const typed = this.skipType(from)
    for (const at of [typed, from]) {
      if (at < 0 || !this.isName(this.words[at])) continue
      let i = at + 1
      if (this.words[i].v === '<') i = this.skipTypes(i)
      if (i < 0 || this.words[i].v !== '(' || this.words[i].t !== SIGN) continue
      const next = this.words[this.words[i].m + 1]
      if (next.t !== STRING && (['{', '=>'].includes(next.v) || (['async', 'sync'].includes(next.v) && ['{', '=>', '*'].includes(this.words[this.words[i].m + 2].v)))) return at
    }
    return -1
  }
  making() {
    const start = this.w.s
    const words = new Set()
    while (['late', 'final', 'var', 'const', 'static', 'external', 'covariant', 'abstract', 'augment'].includes(this.w.v)) {
      const { v, t } = this.peek()
      if (!RESERVED.has(this.w.v) && t === SIGN && v !== '(' && v !== '[' && v !== '{') break
      words.add(this.next().v)
    }
    const after = this.skipType(this.i)
    const next = this.words[after]
    const typed = after > 0 && this.isName(next)
    const isShape = !typed && (words.has('final') || words.has('var')) && !(this.isName() && ['=', ';', ',', 'in', ')', ':'].includes(this.peek().v))
    if (isShape) {
      const shape = this.fresh(() => this.pattern())
      const value = this.eat('=') ? this.expression() : null
      return this.node('Making', start, { words, of: null, shape, list: [{ type: 'Made', name: null, value, start: shape.start, end: this.last }] })
    }
    const of = typed ? this.type() : null
    const list = []
    do {
      const at = this.w
      const name = this.name().name
      const value = this.eat('=') ? this.expression() : null
      list.push({ type: 'Made', name, at: { start: at.s, end: at.e }, value, start: at.s, end: this.last })
    } while (this.eat(','))
    return this.node('Making', start, { words, of, shape: null, list })
  }
  block() {
    const start = this.w.s
    const plain = this.plain
    this.plain = false
    const open = this.i
    this.need('{')
    const list = []
    while (!this.is('}')) {
      const at = this.i
      try {
        list.push(this.line())
      } catch (error) {
        list.push(this.unknown(error, at, this.words[open].m))
      }
    }
    this.need('}')
    this.plain = plain
    return this.node('Block', start, { list })
  }
  /** A piece that cannot be read, up to the end of its line or block. */
  unknown(error, from, to) {
    if (!(error instanceof DartError)) throw error
    this.errors.push(error)
    const start = this.words[from].s
    this.i = from
    while (this.i < to && this.w.t !== END) {
      const w = this.next()
      if (w.v === ';' && w.t === SIGN) break
      if (w.t !== SIGN || w.m < this.i) continue
      const isBody = w.v === '{'
      this.i = w.m + 1
      if (isBody && !['.', ')', ',', ';', '?', ':', '(', '['].includes(this.w.v) && !['else', 'catch', 'finally', 'on', 'while'].includes(this.w.v)) break
    }
    if (this.i === from) this.i++
    return this.node('Unknown', start)
  }
  line() {
    if (!this.is('@')) return this.act()
    const { s: start } = this.w
    const notes = this.notes()
    return { ...this.act(), start, notes }
  }
  act() {
    const start = this.w.s
    const { w } = this
    if (w.t === SIGN) {
      if (w.v === '{') return this.block()
      if (w.v === ';') return this.next(), this.node('Empty', start)
    }
    if (this.w.t === NAME) {
      const { v } = this.w
      if (this.isName() && this.peek().v === ':' ) {
        this.next()
        this.next()
        return { type: 'Labeled', body: this.line(), start, end: this.last }
      }
      switch (v) {
        case 'if': {
          this.next()
          const test = this.test()
          const yes = this.line()
          const no = this.eat('else') ? this.line() : null
          return this.node('If', start, { ...test, yes, no })
        }
        case 'for': return this.next(), this.loop(start)
        case 'while': {
          this.next()
          this.need('(')
          const test = this.expression()
          this.need(')')
          return { type: 'While', test, body: this.line(), start, end: this.last }
        }
        case 'do': {
          this.next()
          const body = this.line()
          this.need('while')
          this.need('(')
          const test = this.expression()
          this.need(')')
          this.need(';')
          return this.node('While', start, { test, body })
        }
        case 'switch': {
          const line = this.switchLine()
          if (line) return line
          break
        }
        case 'try': return this.tried()
        case 'return': {
          this.next()
          const value = this.is(';') ? null : this.expression()
          this.need(';')
          return this.node('Return', start, { value })
        }
        case 'rethrow': case 'break': case 'continue':
          this.next()
          if (this.isName()) this.next()
          this.need(';')
          return this.node('Leave', start, { word: v })
        case 'assert': {
          this.next()
          const { list } = this.args()
          this.need(';')
          return this.node('Assert', start, { list })
        }
        case 'await':
          if (this.peek().v === 'for') return this.next(), this.next(), this.loop(start)
          break
        case 'yield':
          if (this.peek().v === '*' || this.begins(this.peek()) || this.peek().v === '-') {
            this.next()
            this.eat('*')
            const value = this.expression()
            this.need(';')
            return this.node('Do', start, { value })
          }
      }
    }
    const at = this.localFunction()
    if (at >= 0 && !(this.is('await') && this.begins(this.peek()))) {
      this.eat('external')
      return this.functionAt(start, at)
    }
    if (this.isMaking() && !(this.is('await') && this.peek(2).v === ';')) {
      const from = this.i
      const making = this.making()
      if (!this.is(':')) return this.need(';'), { ...making, end: this.last }
      // `a ? b = 1 : c = 1` begins like `a? b = 1`.
      this.i = from
    }
    const value = this.isGiving() ? this.giving(start) : this.expression()
    this.need(';')
    return this.node('Do', start, { value })
  }
  /** `(a, :b) = value` and `Box(:a) = value`: names that are already there get new values. */
  isGiving() {
    const i = this.is('(') ? this.i : this.skipType(this.i)
    return i >= 0 && this.words[i].v === '(' && this.words[i].t === SIGN && this.words[this.words[i].m + 1].v === '='
  }
  giving(start) {
    const left = this.pattern()
    const sign = this.next().v
    return this.node('Assign', start, { sign, left, right: this.expression() })
  }
  loop(start) {
    const head = this.forHead()
    const body = this.line()
    return this.node('For', start, { ...head, body })
  }
  /** `switch` at the start of a line, or null when it is a value there. */
  switchLine() {
    const from = this.i
    const start = this.next().s
    this.need('(')
    const value = this.expression()
    this.need(')')
    const { v } = this.peek()
    if (this.w.v !== '{' || !(v === 'case' || v === 'default' || v === '}' || v === '@' || this.peek(2).v === ':')) return (this.i = from), null
    const close = this.w.m
    this.need('{')
    const cases = []
    while (!this.is('}')) {
      const from = this.w.s
      const shapes = []
      const guards = []
      let isCase = false
      for (;;) {
        if (this.isName() && !this.is('default') && this.peek().v === ':') (this.next(), this.next())
        else if (this.is('case')) {
          this.next()
          shapes.push(this.pattern())
          if (this.eat('when')) guards.push(this.expression())
          this.need(':')
          isCase = true
        } else if (this.is('default')) {
          this.next()
          this.need(':')
          isCase = true
        } else break
      }
      if (!isCase) this.fail('case')
      const list = []
      while (!this.is('}') && !this.is('case') && !this.is('default') && !(this.isName() && this.peek().v === ':' && ['case', 'default'].includes(this.peek(2).v))) {
        const at = this.i
        try {
          list.push(this.line())
        } catch (error) {
          list.push(this.unknown(error, at, close))
        }
      }
      cases.push(this.node('CaseLines', from, { shapes, guards, list }))
    }
    this.need('}')
    return this.node('SwitchLine', start, { value, cases })
  }
  tried() {
    const start = this.next().s
    const body = this.block()
    const catches = []
    while (this.is('on') || this.is('catch')) {
      const from = this.w.s
      const of = this.eat('on') ? this.type() : null
      const names = []
      if (this.eat('catch')) {
        this.need('(')
        names.push(...this.list(')', () => this.name()))
        this.need(')')
      }
      catches.push(this.node('Catch', from, { of, names, body: this.block() }))
    }
    const last = this.eat('finally') ? this.block() : null
    return this.node('Try', start, { body, catches, last })
  }

  // Functions and what they do.

  /** @param {boolean} [isValue] a function as a value has no `;` after `=> x` */
  body(isValue = false) {
    const start = this.w.s
    let later = ''
    if ((this.is('async') || this.is('sync')) && this.w.t === NAME && ['{', '=>', '*'].includes(this.peek().v)) {
      later = this.next().v
      if (this.eat('*')) later += '*'
    }
    if (this.is('=>')) {
      this.next()
      const value = this.expression()
      if (!isValue) this.need(';')
      return this.node('Gives', start, { value, later })
    }
    if (this.is('{')) {
      const block = this.block()
      return { ...block, start, later }
    }
    if (isValue) this.fail('тело функции')
    if (this.eat('native')) this.eat(this.w.v)
    this.need(';')
    return this.node('NoBody', start)
  }
  /** A function with its name at a word known by now. */
  functionAt(start, at, more = {}) {
    const returns = at > this.i ? this.type() : null
    const name = this.next()
    const makes = this.makesMaybe()
    const params = this.params()
    const body = this.body()
    return this.node('NamedFunction', start, { name: name.v, at: { start: name.s, end: name.e }, returns, makes, params, body, ...more })
  }

  // The file, its classes and what is in them.

  file() {
    const lines = []
    while (this.w.t !== END) {
      const at = this.i
      try {
        lines.push(this.top())
      } catch (error) {
        lines.push(this.unknown(error, at, this.words.length - 1))
      }
    }
    return { type: 'File', start: 0, end: this.code.length, list: lines }
  }
  address() {
    if (this.w.t !== STRING) this.fail('адрес')
    const w = this.w
    const node = this.string()
    return { type: 'Address', start: node.start, end: node.end, value: node.pieces.map((p) => this.code.slice(p.start + (p.raw ? 1 : 0) + p.quote.length, p.end - p.quote.length)).join(''), quote: w.quote }
  }
  top() {
    const start = this.w.s
    const notes = this.notes()
    const { v, t } = this.w
    const next = this.peek()
    if (t === NAME && (v === 'import' || v === 'export') && next.t === STRING) {
      this.next()
      const address = this.address()
      const others = []
      while (this.eat('if')) {
        this.need('(')
        while (!this.is(')')) this.next()
        this.next()
        others.push(this.address())
      }
      const isLater = Boolean(this.eat('deferred'))
      const as = this.eat('as') ? this.name().name : null
      const only = []
      const but = []
      while (this.is('show') || this.is('hide')) {
        const into = this.next().v === 'show' ? only : but
        do into.push(this.name()); while (this.eat(','))
      }
      this.need(';')
      return this.node(v === 'import' ? 'Import' : 'Export', start, { address, others, as, isLater, only, but, notes })
    }
    if (v === 'library' && (next.v === ';' || this.isName(next)) && this.peek(2).v !== '(' && this.peek(2).v !== '=') {
      while (!this.eat(';')) this.next()
      return this.node('Library', start, { notes })
    }
    if (v === 'part' && (next.t === STRING || next.v === 'of')) {
      this.next()
      const isOf = Boolean(this.eat('of'))
      const address = this.w.t === STRING ? this.address() : null
      // `part of shop.pages;` calls the library by its name.
      let name = ''
      while (!this.eat(';')) name += this.next().v
      return this.node(isOf ? 'PartOf' : 'Part', start, { address, name: address ? null : name })
    }
    // `abstract base mixin class`
    let i = this.i
    while (['abstract', 'base', 'final', 'interface', 'sealed', 'mixin', 'augment', 'macro'].includes(this.words[i].v) && this.words[i + 1].t === NAME) i++
    const word = this.words[i]
    if (word.v === 'class' || (word.v === 'enum' && this.isName(this.words[i + 1]) && this.words[i + 1].v !== 'get')) return this.classLike(start, i, notes)
    if (i > this.i && this.words[i - 1].v === 'mixin' && this.isName(word) && ['{', '<', 'on', 'implements'].includes(this.words[i + 1].v)) return this.classLike(start, i - 1, notes)
    if (word.v === 'extension' && (this.isName(this.words[i + 1]) || this.words[i + 1].v === 'on' || this.words[i + 1].v === '<') && !['(', '=', ';'].includes(this.words[i + 1].v)) return { ...this.extension(start, i), notes }
    if (word.v === 'typedef' && next.t === NAME) return { ...this.typedef(start), notes }
    return this.member(null, notes, start)
  }
  typedef(start) {
    this.next()
    if (this.isName() && (this.peek().v === '=' || (this.peek().v === '<' && this.words[this.skipMakes(this.i + 1)]?.v === '='))) {
      const name = this.name().name
      this.makesMaybe()
      this.need('=')
      const of = this.type()
      this.need(';')
      return this.node('Alias', start, { name, of })
    }
    const after = this.skipType(this.i)
    const returns = after > 0 && this.isName(this.words[after]) ? this.type() : null
    const name = this.name().name
    const makes = this.makesMaybe()
    const params = this.shapeParams()
    this.eat('?')
    this.need(';')
    return this.node('Alias', start, { name, of: { type: 'Shape', name: 'Function', returns, makes, params, maybe: false, start, end: this.last } })
  }
  skipMakes(i) {
    return this.skipTypes(i)
  }
  typeList() {
    const list = []
    do list.push(this.type()); while (this.eat(','))
    return list
  }
  classLike(start, at, notes) {
    const words = new Set()
    while (this.i < at) words.add(this.next().v)
    const kind = this.next().v
    this.eat('const')
    const name = this.name()
    const makes = this.makesMaybe()
    if (this.eat('=')) {
      const parent = this.type()
      const mixed = this.eat('with') ? this.typeList() : []
      const keeps = this.eat('implements') ? this.typeList() : []
      this.need(';')
      return this.node('Class', start, { kind, words, name: name.name, at: name, makes, parent, mixed, keeps, params: null, constants: [], list: [], notes, body: null })
    }
    const params = this.primaryParams()
    let parent = null
    let mixed = []
    let keeps = []
    let on = []
    for (;;) {
      if (this.eat('extends')) {
        parent = this.type()
        // A class with its parameters in the head may give some of them to its parent.
        if (this.is('(')) this.args()
      } else if (this.eat('with')) mixed = this.typeList()
      else if (this.eat('implements')) keeps = this.typeList()
      else if (this.eat('on')) on = this.typeList()
      else break
    }
    const body = this.classBody(name.name, kind === 'enum')
    return this.node('Class', start, { kind, words, name: name.name, at: name, makes, parent, mixed, keeps, on, params, notes, ...body })
  }
  /** `class Point(final int x, final int y);` */
  primaryParams() {
    if (this.is('.') && this.peek().t === NAME && this.peek(2).v === '(') (this.next(), this.next())
    return this.is('(') ? this.params() : null
  }
  classBody(name, isEnum = false) {
    if (this.eat(';')) return { constants: [], list: [], body: null }
    const open = this.w
    const close = open.m
    this.need('{')
    const constants = []
    if (isEnum) {
      while (!this.is('}') && !this.is(';')) {
        const start = this.w.s
        const notes = this.notes()
        const at = this.name()
        const types = this.is('<') ? this.types() : null
        const way = this.eat('.') ? this.next().v : null
        const args = this.is('(') ? this.args() : null
        constants.push(this.node('Constant', start, { name: at.name, types, way, args, notes }))
        if (!this.eat(',')) break
      }
      if (!this.is('}')) this.need(';')
    }
    const list = []
    while (!this.is('}')) {
      const at = this.i
      try {
        if (this.eat(';')) continue
        const start = this.w.s
        const notes = this.notes()
        list.push(this.member(name, notes, start))
      } catch (error) {
        list.push(this.unknown(error, at, close))
      }
    }
    this.need('}')
    return { constants, list, body: { start: open.s, end: this.last } }
  }
  extension(start, at) {
    while (this.i < at) this.next()
    this.next()
    const isType = this.is('type') && this.peek().t === NAME && this.peek().v !== 'on'
    if (isType) this.next()
    this.eat('const')
    const name = this.isName() && !(this.is('on') && this.peek().v !== 'on' && !isType) ? this.name().name : null
    const makes = this.makesMaybe()
    const params = isType ? this.primaryParams() : null
    const on = this.eat('on') ? this.typeList() : []
    const mixed = this.eat('with') ? this.typeList() : []
    const keeps = this.eat('implements') ? this.typeList() : []
    const body = this.classBody(name ?? 'extension')
    return this.node('Class', start, { kind: 'extension', words: new Set(), name, makes, parent: null, mixed, keeps, on, params, notes: [], ...body })
  }

  /** Something that a class has, or the file itself when there is no `home`. */
  member(home, notes, start) {
    const words = new Set()
    const isWord = () => {
      const { v } = this.w
      const after = this.peek()
      if (!MODIFIERS.has(v)) return false
      if (RESERVED.has(v)) return true
      // `late` and the like are names too: `int get late => 1`.
      return after.t === NAME || after.v === '('
    }
    while (this.w.t === NAME && isWord()) words.add(this.next().v)
    const { v } = this.w
    const next = this.peek()
    if (home && v === 'this' && !['.', '('].includes(next.v)) {
      // What a class with its parameters in the head does with them.
      this.next()
      const starts = this.initializers()
      const body = this.body()
      return this.node('Constructor', start, { words, name: null, params: null, starts, body, notes, primary: true })
    }
    if (home && (v === 'factory' || v === 'new') && (next.t === NAME || next.v === '(' || (v === 'new' && next.v === '.'))) {
      const isShort = v === 'new' || next.v === '(' || this.peek(2).v === '('
      const isOwn = isShort && !(v === 'factory' && next.v === home)
      this.next()
      if (v === 'factory') words.add('factory')
      if (isOwn) {
        this.eat('.')
        return this.constructorRest(start, words, notes, null, this.isName() || this.is('new') ? this.next().v : null)
      }
      const at = this.next()
      return this.constructorRest(start, words, notes, at, this.eat('.') ? this.next().v : null)
    }
    if (home && v === home && (next.v === '(' || (next.v === '.' && this.peek(2).t === NAME && this.peek(3).v === '('))) {
      const at = this.next()
      return this.constructorRest(start, words, notes, at, this.eat('.') ? this.next().v : null)
    }
    const isAccess = (i) => (this.words[i].v === 'get' || this.words[i].v === 'set') && this.words[i].t === NAME && this.words[i + 1].t === NAME && !['=', ';', ','].includes(this.words[i + 2].v) || (this.words[i].v === 'get' && this.words[i + 1].t === NAME && ['=>', '{', ';', 'async', 'sync'].includes(this.words[i + 2].v))
    const isOperator = (i) => this.words[i].v === 'operator' && this.words[i].t === NAME && (OPERATORS.has(this.words[i + 1].v) && this.words[i + 1].t === SIGN)
    const typed = this.skipType(this.i)
    const isTyped = typed > 0 && typed > this.i && (this.words[typed].t === NAME && (this.isName(this.words[typed]) || isAccess(typed)))
    const at = isAccess(this.i) || isOperator(this.i) ? this.i : isTyped ? typed : this.i
    const returns = at > this.i ? this.type() : null
    if (isAccess(this.i)) {
      const word = this.next().v
      const name = this.next()
      const params = this.is('(') ? this.params() : null
      const body = this.body()
      return this.node(word === 'get' ? 'Getter' : 'Setter', start, { words, name: name.v, at: { start: name.s, end: name.e }, returns, params, body, notes })
    }
    if (isOperator(this.i)) {
      this.next()
      const from = this.w.s
      if (this.eat('[')) (this.need(']'), this.eat('='))
      else while (this.w.t === SIGN && !this.is('(')) this.next()
      const name = this.code.slice(from, this.last)
      const params = this.params()
      const body = this.body()
      return this.node('Method', start, { words, name, at: { start: from, end: from + name.length }, returns, makes: null, params, body, notes })
    }
    const name = this.w
    if (!this.isName() && !(name.t === NAME && this.peek().v === '(')) this.fail('имя')
    if (this.peek().v === '(' || (this.peek().v === '<' && this.words[this.skipTypes(this.i + 1)]?.v === '(')) {
      this.next()
      const makes = this.makesMaybe()
      const params = this.params()
      // An old file may have a constructor of a class that is called otherwise.
      const starts = this.is(':') ? this.initializers() : null
      const body = this.body()
      return this.node(home ? 'Method' : 'NamedFunction', start, { words, name: name.v, at: { start: name.s, end: name.e }, returns, makes, params, starts, body, notes })
    }
    const list = []
    do {
      const at = this.w
      const made = this.name().name
      const value = this.eat('=') ? this.expression() : null
      list.push({ type: 'Made', name: made, at: { start: at.s, end: at.e }, value, start: at.s, end: this.last })
    } while (this.eat(','))
    this.need(';')
    return this.node('Field', start, { words, of: returns, list, notes })
  }
  /** @param {object | null} at the word that says the name of the class there */
  constructorRest(start, words, notes, at, name) {
    const params = this.params()
    const starts = this.initializers()
    let to = null
    let toWay = null
    let body = null
    if (this.eat('=')) {
      to = this.type()
      if (this.eat('.')) toWay = this.next().v
      this.need(';')
    } else body = this.body()
    return this.node('Constructor', start, { words, name, at: at && { start: at.s, end: at.e }, params, starts, to, toWay, body, notes })
  }
  /** `: size = 1, super(key: key)` */
  initializers() {
    if (!this.eat(':')) return []
    const found = []
    this.plain = true
    try {
      do {
        const start = this.w.s
        if (this.is('assert')) {
          this.next()
          found.push(this.node('Assert', start, { list: this.args().list }))
        } else found.push({ type: 'Start', value: this.expression(), start, end: this.last })
      } while (this.eat(','))
    } finally {
      this.plain = false
    }
    return found
  }
}

/**
 * @param {string} code
 * @returns {{ file: object, words: import('./lex.js').Word[], comments: { s: number, e: number }[], errors: DartError[] }} `errors` are the places that could not be read
 */
export function read(code) {
  const comments = []
  const errors = []
  const { words } = lex(code, comments)
  const file = new Reader(code, words, errors).file()
  return { file, words, comments, errors }
}
