// Reads a Dart file as a tree of the things that people change one by one, the way outline.js does it with other code:
// widgets, what each of them is told, things of a list, members of a class, lines of code.
import { children } from '../nodes.js'
import { noted, seated, summed, unitAt } from '../tree.js'
import { END, lex, said, SIGN, STRING } from './lex.js'
import { CONTENT, parseDart, plainOf } from './module.js'
import { madeByLine } from './names.js'
import { madeIn, saysConst } from './values.js'
import { stringsIn } from './words.js'

/**
 * What only the reader of Dart tells of a unit.
 * @typedef {object} Told
 * @property {ReturnType<typeof parseDart>} [mod] the file itself, for the unit that is all of it
 * @property {object} [element] the widget as the editor knows it
 * @property {string} [kin] what it is still called when it has been made another one of its kind, a column out of a row
 * @property {(name: string) => boolean} [takes] whether the widget can be told something by this name
 * @property {string[]} [makes] names that a line of code makes for those around it
 * @property {string | number | boolean} [said] a value that is written out
 * @property {boolean} [isWords] it is what a text says
 * @property {boolean} [isContent] it holds other widgets, by a name such as `child`
 * @property {boolean} [isShell] it has no sense without the widget in it: `if (isNew) Badge()`
 * @property {boolean} [isRequired] it is not known that one could do without it
 * @property {boolean} [isNameless] its key only says which one it is: `min(a, b)`
 * @property {boolean} [isAside] it follows from the rest of the file, as a line of imports does
 */

const KINDS = { lines: 'line', members: 'member', properties: 'property', items: 'item', cases: 'case', choices: 'case', names: 'name' }
/** Names that tell one thing of a list from another: `Product(id: 'a1', name: 'Чай')`. */
const NAMES = ['id', 'key', 'slug', 'route', 'path', 'url', 'value', 'name', 'title', 'label']
const CLOSING = new Set([')', ']', '}'])
/** Widgets that hold several others, and are often made one another: a row that has no room on a phone becomes a `Wrap`. */
const HOLDERS = new Set(['Row', 'Column', 'Flex', 'Wrap', 'Stack', 'ListView'])

/** Whether what stands in this node may be nothing: `leading: null` can be told, and `return null` from a page cannot. */
const mayBeEmpty = (node, { isRequired }) => (node.type === 'Arg' ? !isRequired : ['Choice', 'ForElement', 'Maybe'].includes(node.type) || (node.type === 'IfElement' && !node.no))

class Reader {
  constructor(mod) {
    this.mod = mod
    this.code = mod.code
    this.words = lex(mod.code, []).words
    /** Widgets by the code that makes them. One that only says how another stands is none for the editor, but it is a block around that one. */
    this.widgets = new Map()
    for (const element of mod.elements.values()) {
      this.widgets.set(element.node, element)
      for (const call of element.around) this.widgets.set(call, null)
    }
    /** `const` and `new` before a value: whether they stand there follows from what is in it. */
    this.quiet = new Set()
    const visit = (node) => {
      if (saysConst(node) || node.word === 'new') this.quiet.add(node.start)
      for (const child of children(node)) visit(child)
    }
    visit(mod.ast)
  }

  /** The number of the first word that does not begin before this place. */
  wordAt(place) {
    let [a, b] = [0, this.words.length]
    while (a < b) {
      const mid = (a + b) >> 1
      if (this.words[mid].s < place) a = mid + 1
      else b = mid
    }
    return a
  }
  /** The first of these signs from a place on. */
  signFrom(place, sign) {
    return this.words.slice(this.wordAt(place)).find((w) => w.v === sign && w.t === SIGN)
  }
  textOf({ start, end }) {
    return this.code.slice(start, end)
  }

  /** What a unit says itself, whatever blanks and quotes it is written with. */
  say({ start, end, rows }) {
    const { words, quiet } = this
    const out = []
    let i = this.wordAt(start)
    const upTo = (place) => {
      for (; words[i].t !== END && words[i].s < place; i++) {
        const w = words[i]
        if (quiet.has(w.s) && (w.v === 'const' || w.v === 'new')) continue
        // A comma before a closing bracket says nothing.
        if (w.t === SIGN && CLOSING.has(w.v) && out.at(-1) === ',') out.pop()
        out.push(w.t === STRING && w.parts.every((part) => part.text) ? JSON.stringify(w.parts.map((part) => said(this.code, part, w)).join('')) : w.v)
      }
    }
    for (const row of rows) {
      upTo(row.start)
      out.push(`▢${row.kind}`)
      i = this.wordAt(row.end)
    }
    upTo(end)
    return out.join(' ')
  }

  /** @returns {import('../tree.js').Unit} */
  unit(node, kind, key = null, more = {}) {
    const unit = Object.assign(unitAt(node, kind, key), more)
    this.open(unit, node)
    unit.rows.sort((a, b) => a.start - b.start)
    unit.own = this.say(unit)
    return unit
  }
  widget(node) {
    const element = this.widgets.get(node)
    const names = element && new Set(element.told.map(({ name }) => name))
    const tag = element?.tag ?? madeIn(node).name
    return this.unit(node, 'element', null, { tag, ...(HOLDERS.has(tag) && { kin: 'Flex' }), ...(element && { element, takes: (name) => names.has(name) }) })
  }

  /** Finds the rows in a node, and in all that is in it up to the next unit. */
  open(unit, node, of) {
    const rows = this.rowsIn(node, of)
    const seats = new Set(rows.flatMap(({ list }) => list))
    for (const { kind, list, start, end, ...more } of rows) this.row(unit, kind, list, start, end, more)
    for (const child of children(node)) {
      if (seats.has(child)) continue
      if (this.widgets.has(child)) this.row(unit, 'slot', [child], child.start, child.end, { isNeeded: !mayBeEmpty(node, unit) })
      else this.open(unit, child, child === node.args && !this.widgets.has(node) ? this.calledBy(node) : undefined)
    }
  }
  /** Who is told something: `EdgeInsets.all(8)` and `EdgeInsets.only(left: 8)` are told different things. Of what a method belongs to, nothing is said. */
  calledBy(node) {
    if (node.type !== 'Call') return node.name
    return madeIn(node)?.name ? this.textOf(node.callee) : node.callee.name
  }

  /** What a node keeps one after another, and between which places. */
  rowsIn(node, of) {
    const { start, end } = node
    switch (node.type) {
      case 'File':
        return [{ kind: 'lines', list: node.list, start, end, isEnded: true }]
      case 'Block':
        return [{ kind: 'lines', list: node.list, start: this.signFrom(start, '{').e, end: end - 1, isEnded: true }]
      case 'CaseLines':
        return [{ kind: 'lines', list: node.list, start: node.list.length ? this.words[this.wordAt(node.list[0].start) - 1].e : end, end, isEnded: true }]
      case 'Class': {
        if (!node.body) return []
        const from = node.body.start + 1
        const members = { kind: 'members', list: node.list, start: from, end: end - 1, isEnded: true }
        if (node.kind !== 'enum') return [members]
        // `enum Size { small, large; bool get isLarge => this == large; }`
        const stop = this.signFrom(node.constants.at(-1)?.end ?? from, ';')
        const isShort = !stop || stop.s > (node.list[0]?.start ?? end - 1)
        return [{ kind: 'names', list: node.constants, start: from, end: isShort ? end - 1 : stop.s }, ...(isShort ? [] : [{ ...members, start: stop.e }])]
      }
      case 'SwitchLine':
        return [{ kind: 'cases', list: node.cases, start: this.signFrom(node.value.end, '{').e, end: end - 1 }]
      case 'Switch':
        return [{ kind: 'choices', list: node.cases, start: this.signFrom(node.value.end, '{').e, end: end - 1 }]
      case 'List':
        return [{ kind: 'items', list: node.list, start: node.open + 1, end: end - 1 }]
      case 'Table':
        return [{ kind: node.list.some((one) => one.type !== 'Entry') ? 'items' : 'properties', list: node.list, start: node.open + 1, end: end - 1 }]
      case 'Args': case 'Record':
        return [{ kind: 'properties', list: node.list, start: start + 1, end: end - 1, of, isLoose: true }]
      case 'Params': {
        const named = node.list.filter((param) => param.named)
        if (!named.length) return []
        const close = this.words[this.wordAt(end - 1) - 1]
        return [{ kind: 'names', list: named, start: this.words[close.m].e, end: close.s, isLoose: true }]
      }
    }
    return []
  }

  keyOf(kind, node) {
    switch (kind) {
      case 'properties': return node.type === 'Entry' ? String(plainOf(this.code, node.key) ?? this.textOf(node.key)) : node.name
      case 'names': return node.name
      case 'cases': return node.shapes.map((shape) => this.textOf(shape)).join() || 'default'
      case 'choices': return node.shape ? this.textOf(node.shape) : null
      case 'items': {
        const told = { Call: node.args?.list, Record: node.list }[node.type] ?? []
        const named = NAMES.map((name) => told.find((arg) => arg.name === name && plainOf(this.code, arg.value) !== undefined)).find(Boolean)
        return named ? `${named.name}=${plainOf(this.code, named.value)}` : null
      }
      case 'lines': case 'members': {
        const { type, address } = node
        if (address) return `${type.toLowerCase()} ${address.value}${node.as ? ` as ${node.as}` : ''}`
        if (type === 'Return') return 'return'
        if (type === 'Constructor') return `new ${node.name ?? ''}`
        return `${type === 'Setter' ? 'set ' : ''}${madeByLine(node).join()}` || null
      }
    }
    return null
  }

  row(holder, kind, nodes, start, end, more) {
    let nth = 0
    const units = nodes.map((node) => {
      if (this.widgets.has(node)) return this.widget(node)
      const word = node.type === 'Import' ? 'import' : KINDS[kind]
      if (word === 'import') return this.unit(node, word, this.keyOf(kind, node), { isAside: true, makes: madeByLine(node) })
      if (kind === 'lines' || kind === 'members') return this.unit(node, word, this.keyOf(kind, node), { makes: madeByLine(node) })
      if (node.type !== 'Arg') {
        const value = { items: node, properties: node.value }[kind]
        return this.unit(node, word, this.keyOf(kind, node), { ...(value && { said: plainOf(this.code, value) }), isShell: ['IfElement', 'ForElement', 'Maybe'].includes(node.type) })
      }
      // What is told by its place has a name where the widget is made, `data` of a text for one.
      const { element } = holder
      const about = node.name ? element?.told.find(({ name }) => name === node.name) : element?.told.filter((one) => !one.named)[nth]
      const name = node.name ?? about?.name
      const key = name ?? String(nth)
      if (!node.name) nth++
      return this.unit(node, word, key, {
        said: plainOf(this.code, node.value), isWords: Boolean(element?.words) && element.words === node.value, isContent: holder.kind === 'element' && CONTENT.test(key),
        isShell: this.widgets.has(node.value), isRequired: about?.required !== false, isNameless: !name,
      })
    })
    seated(this.code, holder, kind, units, start, end, more)
  }
}

/** The outline of a file. Throws a SyntaxError when it cannot be read. */
export function outlineDart(file, code) {
  const mod = parseDart(file, code)
  const root = new Reader(mod).unit(mod.ast, 'file', null, { mod })
  noted(root, mod.notes.map(({ s, e }) => ({ start: s, end: e, value: code.slice(s, e) })))
  summed(root)
  return root
}

/** Everything in a unit, itself first. */
function* within(unit) {
  yield unit
  for (const row of unit.rows) for (const u of row.units) yield* within(u)
}
/** What a piece of code says to a person, first to last: words, and the keys of phrases, which are `asked` by the widgets in it. */
export function wordsOf(unit, code) {
  const keys = [...within(unit)].flatMap(({ element }) => element?.asked.filter(({ start }) => start !== undefined) ?? [])
  return [...stringsIn(code, [unit.node]).filter(({ aside }) => !aside), ...keys].sort((a, b) => a.start - b.start).map(({ value }) => value)
}
