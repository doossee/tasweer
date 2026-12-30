// Writes into what one widget is told, wherever a value stands in it: `decoration: BoxDecoration(color: …)`.
import { EditError } from '../errors.js'
import { indentAt, step } from '../layout.js'
import { cut, indented, insert, remove, rowOf } from './rows.js'
import { argOf, bare, constAt, fixedBy, isSettled, madeIn, placesOf, unfix } from './values.js'

export const elsewhere = () => new EditError('Это значение собирается в коде, здесь его не изменить. Попросите Claude.')
export const alien = () => new EditError('Во Flutter у этого виджета такого вида нет.')
export const needed = () => new EditError('Без этого виджет не работает. Можно задать другое значение, а убрать нельзя.')

/** Whether a call makes what is wanted there: `BoxDecoration`, or `FilledButton.styleFrom` of any button. */
const isMade = (made, wanted) => (wanted.startsWith('*.') ? made.way === wanted.slice(2) : (made.name ?? wanted) === wanted && made.way === '')

/** Follows what a widget is told inwards: its `decoration`, then the `color` of the BoxDecoration that is there. A number is the place of what is told without a name. */
export function follow(call, path) {
  let node = call
  for (let i = 0; ; i += 2) {
    const arg = typeof path[i] === 'number' ? (placesOf(node)[path[i]] ?? null) : argOf(node, path[i])
    if (!arg) return { call: node, missing: path.slice(i) }
    if (i === path.length - 1) return { call: node, arg }
    const made = madeIn(arg.value)
    if (!made || !isMade(made, path[i + 1])) return { call: node, arg, isStuck: true }
    node = made.call
  }
}

/** A value that is written out, and not picked by the code: another one may take its place. */
export const isPlain = (node) => !['Choice', 'Switch', 'Binary', 'Function', 'Assign', 'Cascade', 'Await', 'Throw'].includes(bare(node)?.type)

/** What a widget holds is told last. */
const HOLDS = /^(child|children|sliver|slivers|body|home)$/

/** Writes into the code of one widget. One pen makes one change. */
export class Pen {
  /** @param {import('magic-string').default} s @param {object[]} way from the file down to the widget @param {import('./look.js').Dressed} d `needs` of it is what the widget has to be told */
  constructor(s, mod, way, { needs, at }) {
    Object.assign(this, { s, mod, way, needs, at })
  }
  /** What the app has to work out itself cannot be made once for all of it, whatever stands around that. */
  settled(written) {
    return { ...written, isConst: written.isConst && isSettled(written.text, this.at) }
  }
  /** What stands around a place inside of the widget. */
  wayTo(node) {
    const way = [...this.way]
    while (way.at(-1) !== node) {
      const next = inside(way.at(-1), node)
      if (!next) break
      way.push(next)
    }
    return way
  }
  /** `const` goes before a value where nothing around it says so already. */
  worded({ text, isConst }, way) {
    return isConst && /^[A-Z.]\w*[.(]/.test(text) && text.endsWith(')') && !fixedBy(way) ? `const ${text}` : text
  }
  /** Puts a value in the place of another one. */
  swap(node, value) {
    const written = this.settled(value)
    const way = this.wayTo(node)
    if (!written.isConst) unfix(this.s, this.mod, way)
    this.s.overwrite(node.start, node.end, this.worded(written, way.slice(0, -1)))
  }
  /** Tells a widget something new. What it holds stays the last. */
  add(call, name, value) {
    const written = this.settled(value)
    const way = this.wayTo(call)
    if (!written.isConst) unfix(this.s, this.mod, [...way, written])
    const row = rowOf(call.args)
    insert(this.s, this.mod, row, HOLDS.test(name) ? row.items.length : this.#placeIn(row), `${name ? `${name}: ` : ''}${this.worded(written, way)}`)
  }
  #placeIn({ items }) {
    const at = items.findIndex((arg) => HOLDS.test(arg.name))
    return at < 0 ? items.length : at
  }
  drop(call, ...gone) {
    remove(this.s, this.mod, rowOf(call.args), ...gone)
  }
  /** Writes a value at the end of a path, with all that has to be around it. */
  put(call, path, written) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (found.arg) return this.swap(found.arg.value, written)
    const [name, ...rest] = found.missing
    let { text } = written
    for (let i = rest.length - 1; i > 0; i -= 2) text = `${rest[i - 1].replace(/^\*/, () => this.nameOf(call))}(${rest[i]}: ${text})`
    this.add(found.call, name, { text, isConst: written.isConst && !path.some((part) => part.startsWith('*')) })
  }
  /** Says several plain things to one widget at once. Those without a value go. */
  many(call, told) {
    const row = rowOf(call.args)
    const [gone, fresh] = [[], []]
    if (Object.values(told).some((text) => text !== undefined && !isSettled(text, this.at))) unfix(this.s, this.mod, [...this.wayTo(call), { type: 'New' }])
    for (const [name, text] of Object.entries(told)) {
      const arg = argOf(call, name)
      if (arg && text !== undefined) this.s.overwrite(arg.value.start, arg.value.end, text)
      else if (arg) gone.push(arg)
      else if (text !== undefined) fresh.push(`${name}: ${text}`)
    }
    // What is new takes the place of what goes.
    while (gone.length && fresh.length) {
      const { start, end } = gone.shift()
      this.s.overwrite(start, end, fresh.shift())
    }
    if (gone.length) remove(this.s, this.mod, row, ...gone)
    if (fresh.length) insert(this.s, this.mod, row, this.#placeIn(row), fresh.join(', '))
  }
  /** Where the class is named that a call makes. */
  classIn(call) {
    let node = call.callee
    while (node.type === 'Member' && !/^_?[A-Z]/.test(node.name)) node = node.value
    if (node.type === 'Typed') node = node.value
    return node.type === 'Member' ? node.at : node
  }
  /** The name of it, with that of the library when the code says it. */
  nameOf(call) {
    return this.mod.code.slice(call.callee.start, this.classIn(call).end)
  }
  /** Puts a widget around another one. */
  wrap(call, name, told = '') {
    const { s, mod } = this
    const from = call.start + constAt(mod.code, call).length
    if (!mod.code.slice(call.start, call.end).includes('\n')) {
      s.appendRight(from, `${name}(${told}child: `)
      return void s.appendLeft(call.end, ')')
    }
    const indent = indentAt(mod.code, call.start)
    const inner = indent + step(mod.code)
    const lines = [told.replace(/, $/, ','), `child: ${indented(cut(mod, { start: from, end: call.end }), inner)},`].filter(Boolean)
    s.overwrite(from, call.end, `${name}(\n${lines.map((line) => `${inner}${line}\n`).join('')}${indent})`)
  }
  /** Takes away a widget that is around another one. What somebody has noted there stays. */
  unwrap(outer, call) {
    const { s, mod } = this
    const indent = indentAt(mod.code, outer.start)
    const notes = mod.notes.filter(({ s: start, e }) => start > outer.start && e < outer.end && (e <= call.start || start >= call.end)).map(({ s: start, e }) => `${mod.code.slice(start, e)}\n${indent}`)
    const text = `${notes.join('')}${outer.word === 'const' && !call.word ? 'const ' : ''}${indented(cut(mod, call), indent)}`
    s.overwrite(outer.start, outer.end, text)
  }
  /** Takes a value away, with what was there only for it. */
  clear(call, path) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (!found.arg) return
    const outer = path.length > 2 && found.call.args.list.length === 1 ? path.slice(0, -2) : null
    if (outer && !(outer.length === 1 && this.needs.has(outer[0]))) return this.clear(call, outer)
    if (path.length === 1 && this.needs.has(path[0])) throw needed()
    this.drop(found.call, found.arg)
  }
}
function inside(home, node) {
  for (const key of Object.keys(home)) {
    const value = home[key]
    for (const one of Array.isArray(value) ? value : [value]) if (one && typeof one.type === 'string' && one.start <= node.start && one.end >= node.end) return one
  }
  return null
}
