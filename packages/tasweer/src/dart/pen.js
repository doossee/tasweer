// Writes into what one widget is told, wherever a value stands in it: `decoration: BoxDecoration(color: …)`.
import { isOwn } from '../classes.js'
import { EditError } from '../errors.js'
import { indentAt, step } from '../layout.js'
import { MARKED } from './lex.js'
import { freeNames, homeOf } from './names.js'
import { narrowAt, widen } from './narrow.js'
import { cut, indented, insert, remove, rowOf } from './rows.js'
import { askersOf, isMixed, isPicked, isTold, markOf, openIn, real, reliedOn, typeOf } from './told.js'
import { argOf, bare, canBeConst, colorIn, constAt, constsIn, fixedBy, inWordsOf, isLiving, isSettled, isUsual, madeIn, placesOf, saysConst, shareBy, shareIn, solid, unfix, unseen, valueOf, withShares } from './values.js'

export const elsewhere = () => new EditError('Это значение собирается в коде, здесь его не изменить. Попросите Claude.')
export const apiece = () => new EditError('Это задаётся у каждой копии отдельно. Выберите копию и поменяйте у неё.')
export const alien = () => new EditError('Во Flutter у этого виджета такого вида нет.')
export const needed = () => new EditError('Без этого виджет не работает. Можно задать другое значение, а убрать нельзя.')
const settled = () => new EditError('В этом месте кода может стоять только постоянное значение: не из темы и не от размера экрана. Выберите другое или попросите Claude.')

/** A call that makes something, with the address of a new widget behind its name or without. */
const MADE = new RegExp(`^[A-Z.]\\w*(?:${MARKED.source})?[.(]`)
/** Whether a call makes what is wanted there: `BoxDecoration`, or `FilledButton.styleFrom` of any button. */
const isMade = (made, wanted) => (wanted.startsWith('*.') ? made.way === wanted.slice(2) : (made.name ?? wanted) === wanted && made.way === '')

/** The names on the way to a value, without the classes between them: `decoration.color`. */
export const wayOf = (path) => path.filter((_, i) => i % 2 === 0).join('.')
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

/**
 * A value that is written out, and not picked by the code: another one may take its place. Neither may a part of it be picked, or told from somewhere else.
 * @param {import('./values.js').Place} at
 */
export function isPlain(node, at) {
  const e = bare(node)
  if (isPicked(e)) return e.type === 'Binary' && Boolean(shareIn(e, at))
  switch (e?.type) {
    case 'Name': case 'Member': return !isLiving(e, at)
    case 'Call': return (e.callee.type !== 'Member' || isPlain(e.callee.value, at)) && e.args.list.every((arg) => isPlain(arg.value, at))
    case 'List': return e.list.every((one) => !/^(IfElement|ForElement|Spread)$/.test(one.type) && isPlain(one, at))
    case 'Index': return /^(Number|String)$/.test(bare(e.at)?.type) && isPlain(e.value, at)
  }
  return true
}

/** A value without the word `const` in it. */
function unsaid(text) {
  const { code, node } = /\bconst\b/.test(text) ? valueOf(text) : {}
  if (!node) return text
  const words = constsIn(node).toSorted((a, b) => b.start - a.start)
  return words.reduce((now, one) => now.slice(0, one.start) + now.slice(one.start + constAt(code, one).length), code).slice(code.indexOf(text), -1)
}

const NUMBER = /^-?\d+(\.\d+)?$/
/** Some write 16.0 where others write 16, and the next number is written the same way. */
const likeThat = (before, text) => (/^-?\d+\.0$/.test(before) && /^-?\d+$/.test(text) ? `${text}.0` : text)
/** The same for all the numbers in a value that is made anew. */
const allLikeThat = (before, text) => (/\d\.0\b/.test(before) && !/(?<![\w.])\d+(?![\w.])/.test(before) ? text.replace(/(?<=[(,:]\s*)\d+(?=\s*[,)])/g, '$&.0') : text)

/** Corners in the longer way, which can be made once for the whole app. */
const longer = (text) => text.replace(/\bBorderRadius\.circular\(([^()]*)\)/g, 'BorderRadius.all(Radius.circular($1))').replace(/^Border\.all\((.*)\)$/, 'Border.fromBorderSide(BorderSide($1))')
/** Other words for the same. What copies are told a part of has to stay a thing with that part. */
function sameAs(text, isMixed = false) {
  const shorter = text.replace(/\bBorderRadius\.all\(Radius\.circular\(([^()]*)\)\)/g, 'BorderRadius.circular($1)').replace(/^Border\.fromBorderSide\(BorderSide\((.*)\)\)$/, 'Border.all($1)')
  const none = isMixed && text === 'BorderRadius.zero' ? ['BorderRadius.circular(0)', 'BorderRadius.all(Radius.circular(0))'] : []
  return [longer(text), shorter, ...none].filter((one) => one !== text)
}

/**
 * What differs in a value that is made the way the one before was, out of the same things: `EdgeInsets.only(left: 8, top: 4)`. The rest stays as somebody has written it.
 * Null when it is another thing altogether.
 * @param {string} code
 * @param {object} node the value in it
 * @param {string} text the code of what takes its place
 * @param {object} next what takes its place
 * @param {boolean} isConst
 * @param {import('./values.js').Place} at
 * @returns {{ node: object, text: string }[] | null}
 */
function changedIn(code, node, text, next, isConst, at) {
  const [before, after] = [code.slice(node.start, node.end), text.slice(next.start, next.end)]
  if (before === after) return []
  if (node.type === 'Told') return null
  // Two shares of the screen are the same when they come to that, in whatever words.
  const [part, own] = [shareBy(after), isMixed(node) ? null : shareIn(node, at)]
  if (part || own) return part?.unit === own?.unit && part?.n === own?.n ? [] : [{ node, text: after }]
  if (!isMixed(node)) {
    if (NUMBER.test(before) && NUMBER.test(after)) return Number(before) === Number(after) ? [] : [{ node, text: likeThat(before, after) }]
    if (/^[\w.]+$/.test(after) && /^[\w.]+$/.test(before)) return [{ node, text: after }]
  } else if (node.type === 'Member' && next.type === 'Member' && node.name === next.name) return changedIn(code, node.value, text, next.value, isConst, at)
  const [was, is] = [madeIn(node), madeIn(next)]
  if (!was || !is || was.way !== is.way || (was.name ?? is.name) !== is.name || (!isConst && saysConst(was.call))) return null
  const [told, wanted] = [was.call.args.list, is.call.args.list]
  if (told.length !== wanted.length) return null
  const parts = wanted.map((arg, i) => {
    const own = arg.name ? argOf(was.call, arg.name) : told[i]
    return own && own.name === arg.name ? changedIn(code, own.value, text, arg.value, isConst, at) : null
  })
  return parts.includes(null) ? null : parts.flat()
}
/** What it is when a line or a side is not told: a value that says nothing of it means that. */
const UNSAID = { width: '1', left: '0', top: '0', right: '0', bottom: '0', start: '0', end: '0', horizontal: '0', vertical: '0' }

/** What a widget holds is told last. */
const HOLDS = /^(child|children|sliver|slivers|body|home)$/

/** Writes into the code of one widget. One pen makes one change. */
export class Pen {
  /** The places that it has written to, each with the text there. */
  #done = new Map()
  /** @param {import('magic-string').default} s @param {object[]} way from the file down to the widget @param {import('./parts.js').Dressed} d `needs` of it is what the widget has to be told */
  constructor(s, mod, way, { needs, at }) {
    Object.assign(this, { s, mod, way, needs, at })
  }
  /** What the app has to work out itself cannot be made once for all of it, whatever stands around that. */
  settled(written) {
    return { ...written, isConst: written.isConst && isSettled(written.text, this.at) }
  }
  /** What stands around a place inside of the widget, or where the widget has a value from. */
  wayTo(node) {
    const goal = real(node)
    const way = this.way.slice(0, this.way.findLastIndex(({ start, end }) => start <= goal.start && end >= goal.end) + 1)
    while (way.at(-1) !== goal) {
      const next = inside(way.at(-1), goal)
      if (!next) break
      way.push(next)
    }
    return way
  }
  /** `const` goes before a value where nothing around it says so already, and is said only once then. */
  worded({ text, isConst }, way) {
    if (isConst && fixedBy(way)) return unsaid(text)
    return isConst && ((MADE.test(text) && text.endsWith(')')) || (isUsual(way) && /^[[{]/.test(text))) ? `const ${unsaid(text)}` : text
  }
  /**
   * New code as it can be said where it stands: a share of the screen in the words that are there for it.
   * @param {string} text
   * @param {object[]} [way] all that is around the place
   * @param {object | null} [node] what it takes the place of
   */
  said(text, way = this.way, node = null) {
    const said = withShares(text, { ...this.at, way }, node)
    if (said === null) throw unseen()
    return said
  }
  #over(node, written) {
    const { start, end } = node
    const text = written.includes('.$v') ? this.said(written, this.wayTo(node), node) : written
    const before = this.#done.get(start)
    // Two things that go by one setting cannot be told apart here.
    if (before !== undefined && before !== text) throw elsewhere()
    if (before === undefined) this.s.overwrite(start, end, text)
    this.#done.set(start, text)
  }
  /** Whether a piece of code is known before the app runs. */
  isOnce(text) {
    const { code, node } = valueOf(text)
    return Boolean(node) && isSettled(text, this.at) && canBeConst(node, { ...this.at, code, way: this.at.way.filter(({ type }) => type === 'File' || type === 'Class') })
  }
  #write(node, written, way) {
    const above = way.slice(0, -1)
    if (isUsual(way)) {
      // A shade of a colour is no constant by its name, but one by its number.
      const shade = isOwn(written.text) && /^\w+\.\w+\.shade\d+$/.test(written.text) ? solid(written.text, this.at) : null
      const once = written.isConst ? written.text : [written.text, ...sameAs(written.text), ...(shade ? [colorIn(`[${shade}]`, this.at).text] : [])].find((text) => this.isOnce(text))
      return once === undefined ? this.#loosen(node, written.text) : this.#over(real(node), this.worded({ text: once, isConst: true }, above))
    }
    if (!written.isConst) unfix(this.s, this.mod, way)
    this.#over(node, this.worded(written, above))
  }
  /**
   * What is only known when the app runs, a colour of the theme, cannot be the usual value of a setting. So that may be missing from now on, and the code says there what it is then: `color ?? Theme.of(context).primaryColor`.
   * @param {string | null} text null when there is nothing in its place
   */
  #loosen(node, text) {
    const { told, asker } = markOf(node)
    const type = told && typeOf(told)
    const asks = type ? askersOf(told, this.mod.ast) : []
    if (text === null) {
      if (!type?.maybe && asks.reduce((n, ask) => n + reliedOn(ask), 0) !== 1) throw needed()
    } else if (asks.length !== 1 || !this.#isKnownAt(asker, text)) throw settled()
    if (!type.maybe) this.s.appendLeft(type.end, '?')
    this.s.remove(told.param.at.end, told.param.value.end)
    if (text === null) return
    const isAlone = /^(Arg|Brackets|List|Made)$/.test(this.wayTo(asker).at(-2).type)
    if (!isAlone) this.s.appendRight(asker.start, '(')
    this.s.appendLeft(asker.end, ` ?? ${this.said(text)}${isAlone ? '' : ')'}`)
  }
  /** Whether a piece of code that is meant for this widget means the same in another place: names that the code has made on the way may not be there yet. */
  #isKnownAt(node, text) {
    const widget = this.way.at(-1)
    if (widget.start <= node.start && widget.end >= node.end) return true
    const way = this.wayTo(node)
    const names = freeNames(valueOf(text).node)
    return names.every((name) => homeOf(this.way, name) === homeOf(way, name) && homeOf(way, name)?.type !== 'Block')
  }
  /**
   * Puts a value in the place of another one.
   * @param {{ text: string, isConst: boolean, isWhole?: boolean }} value one that `isWhole` says itself all that the one before was told
   */
  swap(node, value) {
    if (node.type === 'Told') throw elsewhere()
    const written = this.settled(inWordsOf(node, value, this.at))
    const way = this.wayTo(node)
    const { code } = this.mod
    const isPart = isMixed(node)
    // What can be made once for the whole app from now on says so.
    const isAlike = isPart || (written.isConst ? isSettled(code.slice(node.start, node.end), this.at) : !fixedBy(way))
    for (const text of isAlike ? [written.text, ...sameAs(written.text, isPart)] : []) {
      const next = valueOf(text)
      // It may be only the beginning of something: `style?` in `style?.copyWith(…)`.
      const parts = next.node?.end === next.code.length - 1 ? changedIn(code, node, next.code, next.node, written.isConst, this.at) : null
      if (parts) return parts.forEach((part) => this.#write(part.node, { text: part.text, isConst: written.isConst || this.isOnce(part.text) }, this.wayTo(part.node)))
    }
    if (isPart && !value.isWhole) return this.#mend(node, written.text)
    this.#write(node, { ...written, text: allLikeThat(code.slice(node.start, node.end), written.text) }, way)
  }
  /** Goes on with a value where it ends: `titleLarge` and `?.copyWith(fontSize: 20)`. */
  extend(node, text) {
    // What a setting usually is has to be known before the app runs, and a change of it is not.
    if (isUsual(this.wayTo(node))) throw settled()
    this.s.appendLeft(node.end, this.said(text))
  }
  /** Brings something that copies are told a part of to another value piece by piece, so what they are told goes on working. */
  #mend(node, text) {
    const next = valueOf(text)
    const [was, is] = [madeIn(node), madeIn(next.node)]
    if (!was || !is || was.way !== is.way || (was.name ?? is.name) !== is.name) throw elsewhere()
    const places = placesOf(was.call)
    const steps = is.call.args.list.flatMap((arg, i) => {
      const own = arg.name ? argOf(was.call, arg.name) : places[i]
      const said = next.code.slice(arg.value.start, arg.value.end)
      const written = { text: said, isConst: this.isOnce(said) }
      if (!own) return [() => this.add(was.call, arg.name ?? '', written)]
      return changedIn(this.mod.code, own.value, next.code, arg.value, written.isConst, this.at)?.length === 0 ? [] : [() => this.swap(own.value, written)]
    })
    for (const own of was.call.args.list) {
      if (!own.name || argOf(is.call, own.name)) continue
      steps.push(() => (UNSAID[own.name] ? this.swap(own.value, { text: UNSAID[own.name], isConst: true }) : this.drop(was.call, own)))
    }
    steps.shift()?.()
    if (steps.length) this.more()
  }
  /** Tells a widget something new. What it holds stays the last. */
  add(call, name, value) {
    const written = this.settled(value)
    const open = openIn(call, name)
    if (open) return this.#behind(open, written)
    const way = this.wayTo(call)
    if (!written.isConst) unfix(this.s, this.mod, [...way, written])
    const row = rowOf(real(call).args)
    insert(this.s, this.mod, row, HOLDS.test(name) ? row.items.length : this.#placeIn(row), `${name ? `${name}: ` : ''}${this.said(this.worded(written, way))}`)
  }
  /** Says what there is without something that a copy may be told or not. */
  #behind({ value }, written) {
    const own = this.mod.code.slice(value.start, value.end)
    const text = this.worded(written, this.wayTo(value))
    // A style that is told may say only a part of what there is to say.
    this.#over(value, written.isStyle ? `${text}${written.isMaybe ? '?' : ''}.merge(${own})` : `${own} ?? ${text}`)
  }
  #placeIn({ items }) {
    const at = items.findIndex((arg) => HOLDS.test(arg.name))
    return at < 0 ? items.length : at
  }
  /** What a widget is told goes. What its copies may be told stays, and only the usual value of that goes. */
  drop(call, ...gone) {
    const plain = gone.filter((arg) => !isTold(arg.value))
    for (const arg of gone) if (!plain.includes(arg)) this.#unsay(call, arg, null)
    if (plain.length) remove(this.s, this.mod, rowOf(real(call).args), ...plain.map(real))
  }
  /**
   * Whether what a call is told there may be missing.
   * @param {string | number} name what it goes by, or its place
   */
  mayMiss(call, name) {
    const { libraries, scope } = this.at
    const made = madeIn(call)
    if (!made?.name || made.way === 'styleFrom') return call.callee.name === 'copyWith' || made?.way === 'styleFrom'
    const thing = libraries.find(scope, made.name, made.prefix)
    const told = thing ? libraries.toldBy(thing, made.way) : []
    return Boolean((typeof name === 'number' ? told.filter((one) => !one.named)[name] : told.find((one) => one.name === name))?.kind?.maybe)
  }
  /** @param {string | null} none what stands there when there has to be something */
  #unsay(call, arg, none) {
    const { value } = arg
    if (value.type === 'Told') throw elsewhere()
    const { beside, told, place } = markOf(value)
    const own = bare(real(arg).value)
    if (!isMixed(value) && this.mayMiss(call, arg.name)) {
      if (beside && beside === own) return this.#over(beside, this.mod.code.slice(beside.left.start, beside.left.end))
      if (told && place === own && (none === null || typeOf(told)?.maybe)) return this.#loosen(value, null)
    }
    if (none === null) throw isMixed(value) ? elsewhere() : needed()
    this.swap(value, { text: none, isConst: true })
  }
  /** Writes a value at the end of a path, with all that has to be around it. */
  put(call, path, written) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (found.arg) return this.swap(found.arg.value, written)
    const [name, ...rest] = found.missing
    let { text, isConst } = this.settled(written)
    for (let i = rest.length - 1; i > 0; i -= 2) {
      // `FilledButton.styleFrom(…)` is worked out by the app, and only what it is told can be made once.
      const isCall = rest[i - 1].startsWith('*')
      text = `${rest[i - 1].replace(/^\*/, () => this.nameOf(call))}(${rest[i]}: ${isCall ? this.worded({ text, isConst }, []) : text})`
      isConst &&= !isCall
    }
    this.add(found.call, name, rest.length ? { text, isConst } : written)
  }
  /** Says several plain things to one widget at once. Those without a value go. */
  many(call, told) {
    const row = rowOf(real(call).args)
    const [gone, fresh] = [[], []]
    if (Object.values(told).some((text) => text !== undefined && !isSettled(text, this.at))) unfix(this.s, this.mod, [...this.wayTo(call), { type: 'New' }])
    for (const [name, text] of Object.entries(told)) {
      const [arg, open] = [argOf(call, name), openIn(call, name)]
      if (open) text === undefined || this.#behind(open, { text, isConst: true })
      else if (arg && isTold(arg.value)) text === undefined ? this.#unsay(call, arg, null) : this.swap(arg.value, { text, isConst: true })
      else if (arg && text !== undefined) this.#over(arg.value, likeThat(this.mod.code.slice(arg.value.start, arg.value.end), text))
      else if (arg) gone.push(real(arg))
      else if (text !== undefined) fresh.push(`${name}: ${this.said(text)}`)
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
  /** Lets a widget of another name stand in the place of this one, where the code says what has to be there. */
  letIn(call, name) {
    const { s, at } = this
    const up = this.way.slice(0, this.way.indexOf(real(call)))
    const narrow = at?.libraries && up.length ? narrowAt([...up, call], { ...at, way: up }) : null
    if (narrow && narrow.name !== name) widen(s, narrow)
  }
  /** Puts a widget around another one. What is made once for the whole app stays so, but for one that `isConst` says cannot be. Then `word` may say it of what is inside. */
  wrap(call, name, told = '', isConst = true, word = '') {
    const { s, mod } = this
    this.letIn(call, name)
    // Of `const Loader().withSize(25)` only the beginning is a constant.
    const from = call.start + (isConst && saysConst(call) ? constAt(mod.code, call).length : 0)
    if (!mod.code.slice(call.start, call.end).includes('\n')) {
      s.appendRight(from, `${name}(${told}child: ${word}`)
      return void s.appendLeft(call.end, ')')
    }
    const indent = indentAt(mod.code, call.start)
    const inner = indent + step(mod.code)
    const lines = [told.replace(/, $/, ','), `child: ${word}${indented(cut(mod, { start: from, end: call.end }), inner)},`].filter(Boolean)
    s.overwrite(from, call.end, `${name}(\n${lines.map((line) => `${inner}${line}\n`).join('')}${indent})`)
  }
  /** Takes away a widget that is around another one. What somebody has noted there stays. */
  unwrap(outer, call) {
    const { s, mod } = this
    this.letIn(outer, '')
    const indent = indentAt(mod.code, outer.start)
    const notes = mod.notes.filter(({ s: start, e }) => start > outer.start && e < outer.end && (e <= call.start || start >= call.end)).map(({ s: start, e }) => `${mod.code.slice(start, e)}\n${indent}`)
    const isConst = outer.word === 'const' && !call.word && (call.type === 'Call' || call.type === 'List')
    const text = `${notes.join('')}${isConst ? 'const ' : ''}${indented(cut(mod, call), indent)}`
    s.overwrite(outer.start, outer.end, text)
  }
  /** Takes a value away, with what was there only for it. `none` is what says the same where there has to be one. */
  clear(call, path, none = null) {
    const found = follow(call, path)
    if (found.isStuck) throw elsewhere()
    if (!found.arg) return
    if (isTold(found.arg.value)) return this.#unsay(found.call, found.arg, none)
    const outer = path.length > 2 && real(found.call).args.list.length === 1 ? path.slice(0, -2) : null
    if (outer && !this.needs.has(wayOf(path)) && !(outer.length === 1 && this.needs.has(outer[0]))) return this.clear(call, outer)
    if (this.needs.has(path.length === 1 ? path[0] : wayOf(path)) || this.#isNeeded(found, path)) throw needed()
    this.drop(found.call, found.arg)
  }
  /** What stands around a value may not do without it either: that a grid has columns of one number, and not how many. */
  #isNeeded({ call, arg }, path) {
    if (path.length === 1 || !this.at?.libraries) return false
    const made = madeIn(call)
    const thing = this.at.libraries.find(this.at.scope, made?.name ?? path.at(-2), made?.prefix)
    if (!made || !thing?.ways?.has(made.way)) return false
    const told = this.at.libraries.toldBy(thing, made.way)
    const nth = placesOf(call).indexOf(arg)
    return Boolean((arg.name ? told.find(({ name }) => name === arg.name) : told.filter(({ named }) => !named)[nth])?.required)
  }
}
function inside(home, node) {
  for (const key of Object.keys(home)) {
    const value = home[key]
    for (const one of Array.isArray(value) ? value : [value]) if (one && typeof one.type === 'string' && one.start <= node.start && one.end >= node.end) return one
  }
  return null
}
