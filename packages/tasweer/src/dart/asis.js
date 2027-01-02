// A block of an app the way the page shows it now. Such a copy of it can stand where nobody knows its data: what it says and how it looks is written right into its code.
import MagicString from 'magic-string'
import { unmarked } from '../ids.js'
import { indentAt } from '../layout.js'
import { children } from '../nodes.js'
import { givenBy } from './built.js'
import { withImports } from './change.js'
import { markOf } from './lex.js'
import { keptIn, OF_FLUTTER } from './libraries.js'
import { librariesNow, parseDart } from './module.js'
import { askedOf, freeNames, homeOf, madeByLine, renames, wayTo } from './names.js'
import { reacher } from './reach.js'
import { indented, isTall, remove, rowOf } from './rows.js'
import { attempt, isLike, isThing, refuse, speller, takes } from './spell.js'
import { standing } from './standing.js'
import { pieceOf } from './steps.js'
import { argOf, bare, madeIn, madeOnce, valueOf } from './values.js'

/**
 * @typedef {import('./spell.js').Told} Told
 * @typedef {import('./spell.js').Seen} Seen
 * @typedef {import('./spell.js').Asked} Asked
 */

/** Code that is longer by so much than what stands in the page is no block any more but a list of data. */
const LONG = 12000
/** Lists that make their rows one by one, and what is the same with all of its rows written out. */
const ROWS = {
  'ListView.builder': 'ListView', 'ListView.separated': 'ListView', 'GridView.builder': 'GridView', 'PageView.builder': 'PageView',
  'SliverList.builder': 'SliverList.list', 'SliverList.separated': 'SliverList.list', 'SliverGrid.builder': 'SliverGrid', SliverChildBuilderDelegate: 'SliverChildListDelegate',
}
/** What only one that makes its rows is told. */
const OF_ROWS = /^(itemBuilder|separatorBuilder|builder|itemCount|childCount|itemExtentBuilder|find(Child|Item)IndexCallback)$/
/** Widgets that show nothing but what their function gives, for something that they listen to. */
const MAKES = /(Builder|Consumer\d?|Selector\d?|Observer|DragTarget|Watch|Obx|ObxValue|GetX)$/
/** Of these only the room is asked that they have. */
const ASKS_ROOM = /^(Sliver)?LayoutBuilder$|^OrientationBuilder$/
/** Widgets that only bring in what is in them, and where they have how far that is. */
const COMES = { FadeTransition: 'opacity', ScaleTransition: 'listenable', SizeTransition: 'listenable', RotationTransition: 'listenable', SlideTransition: 'listenable' }
/** Whether it is all there, and looks as if it had nothing around it. */
function isThere({ of, has }) {
  const now = has[COMES[of]]?.has?.value
  return of === 'SlideTransition' ? now?.has?._dx === 0 && now.has._dy === 0 : now === 1 || (of === 'RotationTransition' && now === 0)
}
/** What a matrix has of the ways to write it. */
const TURNED = {
  'rotate.angle': (m) => Math.atan2(m[1], m[0]), 'scale.scale': (m) => m[0], 'scale.scaleX': (m) => m[0], 'scale.scaleY': (m) => m[5], 'flip.flipX': (m) => m[0] < 0, 'flip.flipY': (m) => m[5] < 0,
  'translate.offset': (m) => ({ is: 'thing', of: 'Offset', has: { _dx: m[12], _dy: m[13] } }),
}
function turnedBy({ thing, way, one }, { has }) {
  const now = thing.name === 'Transform' ? TURNED[`${way}.${one.name}`]?.(has.transform?.has?._m4storage ?? []) : undefined
  return typeof now === 'number' ? Number(now.toFixed(9)) : now
}
/** A controller may have a say in how a thing looks. */
const ledBy = ({ of, has }) => (of === 'PageController' && has?.viewportFraction > 0 && has.viewportFraction !== 1 ? `PageController(viewportFraction: ${has.viewportFraction})` : null)
/** This only hears of what goes on in it. */
const HEARS = 'NotificationListener'
/** They find somebody above them who turns them where they are told nobody. */
const LED = /^TabBar(View)?$|^TabPageSelector$/

const isSeen = (told) => told?.is === 'widget'
/** The outermost widgets of a kind among some, and in them. @returns {Generator<Seen>} */
function* within(told, isIt) {
  if (Array.isArray(told)) for (const one of told) yield* within(one, isIt)
  else if (isSeen(told) && isIt(told)) yield told
  else if (isThing(told)) yield* within([...Object.values(told.has), ...(told.built ?? [])], isIt)
}
/** All that a value may turn out to be: the ways of `a ? b : c`, of a `switch`, and of `a ?? b`. */
function endsOf(node) {
  const e = bare(node)
  const ways = e?.type === 'Choice' ? [e.yes, e.no] : e?.type === 'Switch' ? e.cases.map(({ body }) => body) : e?.type === 'Binary' && e.sign === '??' ? [e.left, e.right] : null
  return ways ? ways.flatMap(endsOf) : [node]
}
/** How many things an item of a list may give. */
function countOf(item) {
  switch (item.type) {
    case 'IfElement': {
      const [yes, no] = [countOf(item.yes), item.no ? countOf(item.no) : [0, 0]]
      return [Math.min(yes[0], no[0]), Math.max(yes[1], no[1])]
    }
    case 'Spread': {
      const list = bare(item.value)
      return list.type === 'List' ? list.list.map(countOf).reduce(([a, b], [least, most]) => [a + least, b + most], [0, 0]) : [0, Infinity]
    }
    case 'ForElement': return [0, Infinity]
    case 'Maybe': return [0, 1]
  }
  return [1, 1]
}
/**
 * How many of the things that a list shows each of its items has given, or null where that cannot be.
 * @param {{ count: [number, number], gives: (nth: number) => boolean }[]} items
 * @param {boolean} isLong whether an item takes as many as it can
 * @returns {number[] | null}
 */
function shareOut(items, size, isLong) {
  const dead = new Set()
  const go = (i, at) => {
    if (i === items.length) return at === size ? [] : null
    const key = `${i} ${at}`
    if (dead.has(key)) return null
    const { count: [least, most], gives } = items[i]
    const ends = []
    for (let n = 0; ; n++) {
      if (n >= least) ends.push(n)
      if (n === most || at + n === size || !gives(at + n)) break
    }
    for (const n of isLong ? ends.reverse() : ends) {
      const rest = go(i + 1, at + n)
      if (rest) return [n, ...rest]
    }
    dead.add(key)
    return null
  }
  return go(0, 0)
}

/** The same code with the id of a block for what it makes. */
function named(text, id) {
  const { code, node } = valueOf(text)
  let call = bare(node)
  while (call?.type === 'Call' && !madeIn(call)?.name && call.callee.type === 'Member') call = bare(call.callee.value)
  if (call?.type !== 'Call') return refuse()
  const at = (call.types ?? call.args).start
  return code.slice(node.start, at) + markOf(id) + code.slice(at, node.end)
}

/**
 * @param {object} mod the file with the block
 * @param {object} block the element, where it stands on the page
 * @param {Seen} seen what the page shows of it
 * @param {{ there: object, place: { into?: string, before?: string, after?: string } }} goal the other place, and its file
 * @param {Parameters<typeof speller>[1]} known what the project has names for
 * @returns {{ live: object, id: string }} the file with the block as it is seen, and the block in it
 */
export function asSeen(mod, block, seen, { there, place }, known) {
  const { code } = mod
  const { libraries } = librariesNow()
  const { spell, anew, says, askedFor, keptFor, isStyled, atRest, headOf, idle, row, fresh, made } = speller(mod, { ...known, widget: (told) => shown(told) })
  const [near, far] = [reacher(mod, mod, { before: block.id }), reacher(mod, there, place)]
  /** Functions that stay in the code: what they are told is known in them. */
  const kept = new Set()

  const looked = new Map()
  const look = (node) => {
    if (!looked.has(node)) {
      const way = wayTo(mod.ast, node)
      looked.set(node, { way, near: near(node, way), far: far(node, way) })
    }
    return looked.get(node)
  }
  const isKept = (way, name) => kept.size > 0 && kept.has(homeOf(way, name))
  /** Whether all that a piece of the code asks for is known in the other place, and where the block itself begins. */
  const isFree = (node) => {
    const { way, near, far } = look(node)
    return !near.along.length && ![...near.lacks, ...far.lacks].some(({ name }) => !isKept(way, name))
  }
  /** Leaves such a piece as it is, but for the names of what it stands in no more. */
  const keep = (s, node) => {
    if (!isFree(node)) return refuse()
    const { way, near: { names, open } } = look(node)
    for (const { name, start, end, text } of renames(node, names)) if (!isKept(way, name)) s.overwrite(start, end, open.has(name) && /^\s*[.[]/.test(code.slice(end)) ? `${text}!` : text)
  }
  const put = (s, node, text) => s.overwrite(node.start, node.end, indented(text, indentAt(code, node.start)))
  /** A piece of the code after such changes, its first line at the margin. */
  const changed = (node, change) => {
    const s = new MagicString(code)
    change(s)
    return pieceOf(s, mod, node.start, node.end)
  }
  const ownText = (node) => changed(node, (s) => keep(s, node))
  /** A piece of the code with another text for something in it. */
  const around = (outer, inner, text) => changed(outer, (s) => {
    const visit = (at) => {
      if (at === inner) return put(s, inner, text)
      if (at.start > inner.start || at.end < inner.end) return keep(s, at)
      for (const child of children(at)) if (child !== at.at || at.type === 'Index') visit(child)
    }
    visit(outer)
  })

  /** The constructor that a call asks. @param {Asked} [asked] what stands for a name that the code leaves out, `.all(8)` */
  const classOf = (call, asked) => {
    const made = call?.type === 'Call' ? madeIn(call) : null
    const thing = !made ? null : made.name ? askedFor({ name: made.name, prefix: made.prefix, args: [], maybe: false }).thing : asked?.thing
    return thing?.ways?.has(made.way) ? { thing, way: made.way } : null
  }
  /** Whether a call can have made a thing. Where only the code of a factory knows what it gives, that is the class itself, or one that nobody else sees. */
  const makes = (call, told, asked) => {
    const made = isThing(told) ? classOf(call, asked) : null
    const end = made && libraries.madeBy(made.thing, made.way)
    return Boolean(made) && (told.of === (end ?? made.thing).name || (!end && told.of.startsWith('_')))
  }
  /** The only call in a piece of the code that makes a thing of such a class. */
  const callIn = (node, told) => {
    const found = []
    const visit = (at) => (at.type === 'Call' && makes(at, told) ? found.push(at) : [...children(at)].forEach(visit))
    visit(node)
    return found.length === 1 ? found[0] : null
  }
  /** What is in a widget that has no place in this file, and the first one in there that has: `Expanded`, and what a call on another one puts around it. */
  const heldBy = (told) => {
    let inner = told
    while (isSeen(inner) && !inner.id) inner = inner.has.child
    return { inner, held: mod.elements.get(inner?.id) ?? null }
  }
  /** The call that has made a widget, or a piece of a text. */
  const callOf = (told, node = null) => {
    const own = mod.elements.get(told.id)
    if (own) return makes(own.node, told) ? own.node : refuse()
    return heldBy(told).held?.around.find((call) => makes(call, told)) ?? (node && !told.id ? callIn(node, told) : null)
  }

  const shownAs = new Map()
  /** @param {object} [node] the code that has given it @returns {string} the code of a widget, as it is shown */
  const shown = (told, node = null) => {
    if (!isSeen(told)) return refuse()
    // In a function that stays there are other names than elsewhere.
    if (kept.size) return show(told, node)
    if (!shownAs.has(told)) shownAs.set(told, attempt(() => show(told, node)))
    return shownAs.get(told) ?? refuse()
  }
  const show = (told, node) => {
    const call = callOf(told, node)
    if (call && isFree(call)) return ownText(call)
    const { inner, held } = heldBy(told)
    if (!call && held && held.cover !== held.node) {
      const text = attempt(() => around(held.cover, held.node, shown(inner)))
      if (text) return text
    }
    if (isThere(told) || told.of === HEARS) return shown(told.has.child)
    const wrapped = !call && node && told.built ? attempt(() => putAround(node, told.built)) : null
    if (wrapped) return wrapped
    const thing = call && classOf(call).thing
    const isOnlyMade = MAKES.test(told.of) && !(thing && !libraries.host.isFixed(thing.unit.path))
    const text = call && !(isOnlyMade && !ASKS_ROOM.test(told.of)) ? attempt(() => remade(call, told)) : null
    if (text && (!isOnlyMade || asksItself(text))) return text
    return isOnlyMade ? givenTo(told, call ?? refuse()) : anew(told)
  }
  /** What a function of somebody else puts around a widget, `DefaultTextStyle.merge(style: …, child: …)`. The page tells nothing of it but for the widget. */
  const putAround = (node, [one, ...more]) => {
    const found = []
    const visit = (at) => {
      const child = at.type === 'Call' && at.callee.type === 'Member' && !classOf(at) ? argOf(at, 'child')?.value : null
      if (child && isGiven(one, rootsOf(child))) found.push([at, child])
      else [...children(at)].forEach(visit)
    }
    if (one && !more.length) visit(node)
    return found.length === 1 ? around(...found[0], given(one)) : refuse()
  }
  /** What the functions in a piece of the code may give: what comes out of them, or out of those of this file that they ask. */
  const givenIn = (node) => {
    const e = bare(node)
    if (e?.type === 'Call') return e.args.list.flatMap(({ value }) => givenIn(value))
    const name = e?.type === 'Name' ? e.name : e?.type === 'Member' && e.value.type === 'This' ? e.name : null
    const fn = e?.type === 'Function' ? e : name ? lineOf(look(e).way, name) : null
    return /^(Function|NamedFunction|Method)$/.test(fn?.type) ? givenBy(fn).flatMap((value) => rootsOf(value)) : []
  }
  /** Whether a function gives a widget just as it is, and has nobody else put something around it. */
  const isGiven = (told, roots) => {
    const call = attempt(() => callOf(told))
    const { held } = heldBy(told)
    return Boolean(call) && roots.some((root) => root === call || root === held?.cover || (held && root === standing(held).cover) || (root.type !== 'Call' && comesFrom(call, root)))
  }
  const comesFrom = (call, node) => [...sourcesOf(node)].some(({ start, end }) => start <= call.start && end >= call.end)
  /** Such a widget, with the calls that are made on it there. */
  const given = (told) => {
    const own = mod.elements.get(told.id)
    const text = shown(told)
    if (!own) return text
    const stand = standing(own)
    const self = own.cover === own.node ? text : around(own.cover, own.node, text)
    return stand === own || stand.cover === stand.way.at(-1) ? self : around(stand.cover, stand.way.at(-1), self)
  }
  /** What a function has given a widget to show, or what that was told beside it. */
  const givenTo = ({ built, has }, call) => {
    const roots = givenIn(call)
    const [one, ...more] = built ?? refuse()
    if (one) return !more.length && isGiven(one, roots) ? given(one) : refuse()
    return roots.some(({ type }) => type === 'Name') ? shown(has.child) : refuse()
  }
  /** Whether a function in a piece of code asks for more of what it is told than the context. */
  const asksItself = (text) => {
    const visit = (at) => (at.type === 'Function' ? at.params.list.slice(1).some(({ name }) => freeNames(at.body).includes(name)) : [...children(at)].some(visit))
    return visit(valueOf(text).node)
  }

  /**
   * The code of a value: the same as it was where all that it asks for is known, and else with what is shown.
   * @param {object} node what stands there in the code
   * @param {Told} told
   * @param {Asked} asked
   * @param {Seen | { built?: Seen[] }} owner what it is a part of: a widget also tells what it has built
   */
  const write = (node, told, asked, owner) => {
    if (isFree(node)) return ownText(node)
    if (isSeen(told)) return shown(told, node)
    const [only, ...more] = takenIn(node, told)
    if (only && !more.length && only !== node) return write(only, told, asked, owner)
    const roots = rootsOf(node)
    if (Array.isArray(told) && takes(asked, told)) {
      const one = askedFor(asked.kind?.args[0], asked.scope)
      return roots.length === 1 && roots[0].type === 'List' ? listed(roots[0], told, one, owner) : row(told.map((each) => oneOf(node, each, one, owner)), '[]')
    }
    const [call, ...others] = roots.filter((root) => makes(root, told, asked))
    const text = call && !others.length ? attempt(() => remade(call, told, asked, owner)) : roots.length === 1 && roots[0].type === 'Call' ? attempt(() => restyled(roots[0], told)) : null
    return text ?? spell(told, asked.kind, asked.scope)
  }
  /** The ways of a choice that may have been taken, by what has come out. */
  const takenIn = (node, told) => {
    const ends = endsOf(node)
    const answers = ends.map((end) => says(end, look(end).way, told))
    const sure = ends.find((_, i) => answers[i])
    return sure ? [sure] : ends.filter((_, i) => answers[i] !== false)
  }
  /** One of the things that a piece of the code has made, out of the only call in there that makes such ones. */
  const oneOf = (node, told, asked, owner) => {
    if (isSeen(told)) return shown(told, node)
    const call = isThing(told) ? callIn(node, told) : null
    return (call && attempt(() => remade(call, told, asked, owner))) ?? spell(told, asked.kind, asked.scope)
  }
  /** What a value comes from: what a name stands for, and what a function of this file gives. */
  const rootsOf = (node, deep = 0) => endsOf(node).flatMap((end) => {
    const e = bare(end)
    const { way } = look(end)
    const of = e.type === 'Call' && !madeIn(e)?.name ? e.callee : e
    const name = of.type === 'Name' ? of.name : of.type === 'Member' && of.value.type === 'This' ? of.name : null
    if (!name || deep > 5) return [e]
    const made = of === e ? madeOnce(name, { way }) : null
    if (made) return rootsOf(made.node, deep + 1)
    const fn = of === e ? null : lineOf(way, name)
    return /^(NamedFunction|Method)$/.test(fn?.type) ? givenBy(fn).flatMap((value) => rootsOf(value, deep + 1)) : [e]
  })

  /** A list that is written out, with what each of its items gives now. */
  const listed = (list, told, asked, owner) => {
    const sources = list.list.map((item) => sourcesOf(item))
    const items = list.list.map((item, i) => ({ count: countOf(item), gives: (nth) => mayGive(item, sources[i], told[nth]) }))
    const [most, least] = [true, false].map((isLong) => shareOut(items, told.length, isLong))
    if (!most) return refuse()
    const startOf = (shares, i) => shares.slice(0, i).reduce((n, size) => n + size, 0)
    const gone = []
    const texts = list.list.map((item, i) => {
      const at = startOf(most, i)
      if (isFree(item)) return at === startOf(least, i) && most[i] === least[i] ? null : refuse()
      if (!most[i]) gone.push(item)
      return told.slice(at, at + most[i]).map((one) => (most[i] === 1 && least[i] === 1 ? write(item, one, asked, owner) : oneOf(item, one, asked, owner)))
    })
    const long = rowOf(list)
    if (!isTall(mod, long) && texts.some((all) => all?.length > 1)) {
      const head = list.types ? ownText(list.types) : ''
      return head + row(list.list.flatMap((item, i) => texts[i] ?? ownText(item)), '[]')
    }
    return changed(list, (s) => {
      if (list.types) keep(s, list.types)
      list.list.forEach((item, i) => (texts[i] === null ? keep(s, item) : texts[i].length && put(s, item, texts[i].join(',\n'))))
      if (gone.length) remove(s, mod, long, ...gone)
    })
  }
  const mayGive = (item, sources, told) => {
    const call = isSeen(told) ? attempt(() => callOf(told)) : null
    if (call) return [...sources].some(({ start, end }) => start <= call.start && end >= call.end)
    const e = bare(item)
    return !classOf(e) || (isThing(told) && makes(e, told))
  }
  /** The line of this file that makes a name: a function, or a value. */
  const lineOf = (way, name) => (homeOf(way, name) ?? way.findLast(({ type }) => type === 'Class'))?.list?.find((one) => one.type !== 'Class' && madeByLine(one).includes(name))
  /** A piece of the code, with all the lines of this file that it asks for, and those that they ask for. */
  const sourcesOf = (node, found = new Set()) => {
    found.add(node)
    const way = wayTo(mod.ast, node)
    const ofThis = [...askedOf(node)].filter(([, values]) => values.some(({ type }) => type === 'This')).map(([name]) => name)
    for (const name of [...freeNames(node), ...ofThis]) {
      const line = lineOf(way, name)
      if (line && !found.has(line)) sourcesOf(line, found)
    }
    return found
  }

  /** A function. What it does is left to those who write the app, and one that gives widgets gives those that it has given. @returns {string | null} null where nobody has asked it */
  const acting = (node, asked, { required }, { built }) => {
    const [only] = takenIn(node, { is: 'act' })
    const f = bare(only)
    const head = f?.type === 'Function' ? (isFree(f.params) ? code.slice(f.params.start, f.params.end) : refuse()) : null
    const isWidget = (kind) => Boolean(kind) && libraries.sortOf(libraries.find(asked.scope, kind.name, kind.prefix)) === 'widget'
    const isList = /^(List|Iterable)$/.test(asked.kind.name) && isWidget(asked.kind.args[0])
    if (!isList && !isWidget(asked.kind)) return idle(asked, head)
    const roots = givenIn(only)
    // A widget of the app may have it in the middle of something else, and there more than once.
    const found = [...within(built ?? [], (one) => isGiven(one, roots))].filter((one, i, all) => all.findIndex((other) => isLike(one, other)) === i)
    if (!found.length && !(isList && built && required)) return required ? refuse() : null
    if (found.length > 1 && !isList) return refuse()
    if (f.type === 'Function') kept.add(f)
    try {
      const texts = found.map((one) => given(one))
      return `${head ?? headOf(asked.kind)} => ${isList ? row(texts, '[]') : texts[0]}`
    } finally {
      kept.delete(f)
    }
  }

  let turner = null
  /** All tabs of a block are turned by one, and that one stands around them then. */
  const turned = ({ has }) => {
    if (!has?.length || (turner && turner.length !== has.length)) return refuse()
    turner ??= has
    return null
  }
  /** What a constructor is told there in the place of this. @returns {string | null} null where it can do without */
  const setting = (value, { thing, way, one }, told, owner) => {
    const asked = askedFor(one.kind, thing.unit)
    const fixed = one.required || one.value !== null
    if (one.name === 'key') return one.required ? 'UniqueKey()' : null
    const now = turnedBy({ thing, way, one }, told) ?? keptFor(thing, way, one, told.has)?.value
    if (now === null) return fixed ? spell(null, one.kind, thing.unit) : null
    if (now?.is === 'live') return ledBy(now) ?? attempt(() => spell(now, asked.kind, asked.scope)) ?? (LED.test(thing.name) ? turned(now) : fixed ? fresh(asked) : null)
    if (asked.kind?.makes && (now === undefined || now.is === 'act')) return acting(value, asked, one, owner)
    return now === undefined ? refuse() : write(value, now, asked, owner)
  }
  /**
   * A call of a constructor that is told what the page shows wherever it asks for something that is not known there.
   * @param {Seen | { is: 'thing', of: string, has: Record<string, Told> }} told
   * @param {Seen} [owner] the widget that it is a part of
   */
  const remade = (call, told, asked, owner = told) => {
    if (!makes(call, told, asked) || call.word === 'const') return refuse()
    const { thing, way } = classOf(call, asked)
    // What the code has made something as is not what it is now where anybody may change it.
    if (!isSeen(told) && !libraries.host.isFixed(thing.unit.path) && keptIn(thing).some(({ isFinal }) => !isFinal)) return refuse()
    const all = libraries.toldBy(thing, way)
    const places = all.filter(({ named }) => !named)
    const rows = OF_FLUTTER.test(thing.unit.path) ? ROWS[[thing.name, way].filter(Boolean).join('.')] : null
    return changed(call, (s) => {
      keep(s, call.callee)
      if (call.types) keep(s, call.types)
      if (rows) instead(s, call.callee, rows)
      const gone = []
      let nth = 0
      for (const [i, arg] of call.args.list.entries()) {
        const one = arg.name ? all.find(({ name, named }) => named && name === arg.name) : places[nth++]
        if (rows && (OF_ROWS.test(one?.name) || (rows === 'SliverGrid' && /^add[A-Z]/.test(one?.name)))) {
          if (/^(itemBuilder|builder)$/.test(one.name)) put(s, arg, writtenOut(rows, owner, givenIn(call)))
          else gone.push(arg)
          continue
        }
        if (isFree(arg.value)) {
          keep(s, arg.value)
          continue
        }
        const text = one ? setting(arg.value, { thing, way, one }, told, owner) : refuse()
        // What is told by its place cannot be left out before others.
        if (text === null && (arg.name || !call.args.list.slice(i + 1).some(({ name }) => !name))) gone.push(arg)
        else put(s, arg.value, text ?? 'null')
      }
      if (gone.length) remove(s, mod, rowOf(call.args), ...gone)
    })
  }
  /** Another constructor in the place of the one that a call asks. */
  const instead = (s, callee, next) => {
    const [name, way] = next.split('.')
    if (/Delegate$/.test(name)) s.overwrite((callee.at ?? callee).start, callee.end, name)
    else s.overwrite(callee.value.end, callee.end, way ? `.${way}` : '')
  }
  /** All the rows of a list that are there now. */
  const writtenOut = (rows, { built }, roots) => {
    const text = row((built ?? refuse()).map((one) => (isGiven(one, roots) ? given(one) : refuse())), '[]')
    return /Delegate$/.test(rows) ? text : rows === 'SliverGrid' ? `delegate: SliverChildListDelegate(${text})` : `children: ${text}`
  }
  /** A call that gives a thing with what it is told, of which the thing has all by the same names. */
  const restyled = (call, told) => {
    const { callee, args } = call
    if (told?.is === 'state' && /^(all|(Widget|Material)StatePropertyAll)$/.test(callee.name) && args.list.length === 1) return changed(call, (s) => (keep(s, callee), put(s, args.list[0].value, write(args.list[0].value, told.of, askedFor(null), told))))
    if (!isThing(told) || !isStyled(call)) return refuse()
    return changed(call, (s) => {
      keep(s, callee)
      const gone = []
      for (const arg of args.list) {
        if (isFree(arg.value)) {
          keep(s, arg.value)
          continue
        }
        const now = atRest(arg.name ? told.has[arg.name] : refuse()) ?? null
        if (now === null) gone.push(arg)
        else put(s, arg.value, write(arg.value, now, askedFor(null), told))
      }
      if (gone.length) remove(s, mod, rowOf(args), ...gone)
    })
  }

  /** A place for only one block keeps what says where that stands there, the `Center` of a page. The page tells all of it. */
  const withinPlace = (told) => (!isSeen(told) ? refuse() : told.id === block.id ? told : withinPlace(told.has.child))
  const self = withinPlace(seen)
  const own = mod.elements.get(block.id)
  // What a function gives stands in its code as before, and may be at the very place that it has its name from.
  const id = `${block.id} seen`
  /** What stands right around it goes along: the calls on it always, and what says how it stands among others where that is known there. */
  const inside = ({ top, cover }, node, text) => attempt(() => around(top, node, text)) ?? around(cover, node, text)
  const still = unmarked(shown(self))
  const isTurned = turner && /\bTab(Bar|PageSelector)/.test(still)
  const parts = isTurned && [`length: ${turner.length}`, ...(turner._index ? [`initialIndex: ${turner._index}`] : []), `child: ${still}`]
  const text = inside(own, own.node, named(isTurned ? made('DefaultTabController', parts) : still, id))
  // One that a function gives stands where that is called.
  const whole = own === block ? text : inside(block, block.way.at(-1), text)
  const { start, end } = block.top
  if (whole.length > LONG + end - start) return refuse()
  const next = code.slice(0, start) + indented(whole, indentAt(code, start)) + code.slice(end)
  const live = withImports(mod, parseDart(mod.file, next, Boolean(mod.disk)))
  // A widget that only says where another stands is a part of that one as soon as the code shows it: `Positioned(child: badge)`.
  const isIt = ({ types, args }) => (types?.mark ?? args.mark)?.id === id
  const found = live.elements.get(id) ?? [...live.elements.values()].find(({ around }) => around.some(isIt))
  return { live, id: (found ?? refuse()).id }
}
