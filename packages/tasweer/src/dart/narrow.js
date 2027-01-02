// What a place in the code asks for. Most of them take any widget, but a menu takes only its items, `showSnackBar` a bar, and what `Tab build()` gives has to be a tab.
import { EditError } from '../errors.js'
import { functionOf, kindOf, methodOf } from './libraries.js'
import { madeBy, namedIn, typeAround, usedIn } from './names.js'
import { bare, madeIn, madeOnce, placesOf } from './values.js'

/**
 * @typedef {import('./libraries.js').Kind} Kind
 * @typedef {import('./libraries.js').Thing} Thing
 * @typedef {{ kind: Kind, unit: { path: string, imports: object[] }, list?: object, by?: object[] }} Asked a type, and the file that names it. It may be a list in the code that says so itself, `<Tab>[…]`,
 *   or a function, `Tab _first() => …`, at the end of its way
 * @typedef {import('./values.js').Place & { deep?: number }} At
 * @typedef {{ name: string, isFit: (call: object, thing: Thing | null) => boolean, word?: object }} Narrow what alone can stand in a place, and whether a call makes that, by the class that it is of.
 *   `word` is where the code says so, if it need not
 */

/** What is asked of something that nobody can tell here, `ScaffoldMessenger.of(context).showSnackBar(…)`, and the only widget that it is told. */
const ASKED = { showSnackBar: 'SnackBar', showMaterialBanner: 'MaterialBanner', showSnackbar: 'GetSnackBar' }
/** Of these a list comes out with other things in it. */
const OTHER = /^(map\w*|expand\w*|fold|reduce|cast|asMap|join)$/
const FUNCTION = /^(Function|NamedFunction|Method|Getter|Constructor)$/

const typed = (type, unit) => {
  const kind = kindOf(type)
  return kind && { kind, unit }
}
/** What is in a list, or comes some time later: of `List<Tab>` and `Future<Tab>` it is `Tab`. */
const inside = (asked) => (asked?.kind.args.length === 1 && !asked.kind.makes ? { kind: asked.kind.args[0], unit: asked.unit } : null)
const listOf = (asked) => asked && { kind: { name: 'List', prefix: null, args: [asked.kind], maybe: false }, unit: asked.unit }

/** What stands behind a name for a type: `typedef PopupMenuItemBuilder<T> = List<PopupMenuEntry<T>> Function(BuildContext context)`. */
function plain(asked, at) {
  for (let n = 0; asked && !asked.kind.makes && n < 5; n++) {
    const thing = at.libraries.find(asked.unit, asked.kind.name, asked.kind.prefix)
    if (thing?.sort !== 'type' || !thing.kind) break
    asked = { kind: thing.kind, unit: thing.unit }
  }
  return asked
}

/** The class that a call makes a thing of, `ThemeText(…)`, or that it asks for something, `ThemeText.title(…)`. @returns {Thing | null} */
function classIn({ name, prefix }, at) {
  const thing = at.libraries.find(at.scope, name, prefix)
  const own = thing?.sort === 'type' && thing.kind ? at.libraries.find(thing.unit, thing.kind.name, thing.kind.prefix) : thing
  return own?.sort === 'class' ? own : null
}
/** The function that a call asks, or the method, and the file that has it. @returns {{ asked: object, unit: Asked['unit'] } | null} */
function askedIn(call, at) {
  const found = (asked, unit) => (asked ? { asked, unit } : null)
  const made = madeIn(call)
  if (made?.name) {
    const thing = classIn(made, at)
    return thing && !thing.ways.has(made.way) ? found(methodOf(thing, made.way), thing.unit) : null
  }
  const { callee } = call
  if (callee.type === 'Name') {
    const isIt = (line) => /^(NamedFunction|Method)$/.test(line.type) && line.name === callee.name
    const home = at.way.findLast((node) => ['File', 'Class', 'Block'].includes(node.type) && node.list.some(isIt))
    if (home) return found(home.list.find(isIt), at.scope)
    const far = at.libraries.find(at.scope, callee.name)
    return far?.sort === 'function' ? found(functionOf(far), far.unit) : null
  }
  if (callee.type !== 'Member') return null
  for (let thing = classOf(callee.value, at), n = 0; thing && n < 5; thing = at.libraries.parentOf(thing), n++) {
    const method = methodOf(thing, callee.name, false)
    if (method) return found(method, thing.unit)
  }
  return null
}
/** What a call gives, as far as the function says it: of `static TextStyle? title(ThemeData theme) => …` a `TextStyle?`. @param {At} at @returns {Kind | null} */
export function givenIn(call, at) {
  return kindOf(at.libraries && askedIn(call, at)?.asked.returns)
}
/** The class of it, and of a list the class of what is in there. @param {At} at @returns {Thing | null} */
export function thingIn(call, at) {
  const { asked, unit } = askedIn(call, at) ?? {}
  const given = plain(typed(asked?.returns, unit), at)
  const { kind, unit: home } = (/^(List|Iterable)$/.test(given?.kind.name) && plain(inside(given), at)) || given || {}
  return kind?.name ? at.libraries.find(home, kind.name, kind.prefix) : null
}

/** What a call wants to be told in one of its places. */
function toldTo(way, i, at) {
  const [call, , arg] = way.slice(i - 3, i)
  if (call?.type !== 'Call') return null
  const nth = placesOf(call).indexOf(arg)
  const mine = (list) => list?.find((one, j) => (arg.name ? one.name === arg.name : j === nth && !one.named))
  const made = madeIn(call)
  const thing = made?.name ? classIn(made, at) : null
  if (thing?.ways.has(made.way)) {
    const { kind } = mine(at.libraries.toldBy(thing, made.way)) ?? {}
    return kind ? { kind, unit: thing.unit } : null
  }
  const { callee } = call
  // `List` itself says no more of it than `add(E value)`.
  const isAdded = !made?.name && !arg.name && /^(add|insert)$/.test(callee.name) && callee.value?.type === 'Name'
  const listed = isAdded ? listedIn(callee.value.name, { ...at, way: way.slice(0, i) }) : null
  if (listed) return listed
  const found = askedIn(call, { ...at, way: way.slice(0, i) })
  if (found) return typed(mine(found.asked.params?.list)?.of, found.unit)
  if (callee.type !== 'Member' || arg.name) return null
  // `Get.showSnackbar(GetSnackBar(…))` asks no class: `Get` is a thing.
  return Object.hasOwn(ASKED, callee.name) ? { kind: { name: ASKED[callee.name], prefix: null, args: [], maybe: false }, unit: at.scope } : null
}
/** The class of a thing that the code around has a name for: `final _pages = PageController();` is a PageController. @returns {Thing | null} */
function classOf(node, at, deep = 0) {
  const e = bare(node)
  const made = madeIn(e)
  const name = e?.type === 'Name' ? e.name : e?.type === 'Member' && e.value.type === 'This' ? e.name : null
  const type = made?.name ? made : name && kindOf(typeAround(name, at))
  if (type) {
    const thing = at.libraries.find(at.scope, type.name, type.prefix)
    return thing?.sort === 'class' && (!made || thing.ways.has(made.way)) ? thing : null
  }
  const own = name && deep < 5 ? madeOnce(name, at) : null
  return own ? classOf(own.node, { ...at, way: own.way }, deep + 1) : null
}
/** What a thing has by a name, `provider.tabs`, where its class says of what type that is. @returns {Asked | null} */
function hadBy({ value, name }, at) {
  for (let thing = classOf(value, at), n = 0; thing && n < 5; thing = at.libraries.parentOf(thing), n++) {
    const kind = at.libraries.fieldOf(thing, name)
    if (kind) return { kind, unit: thing.unit }
  }
  return null
}
/** What a list of the code around holds: `tabs.add(Tab(…))` and `tabs[1] = Tab(…)`, where it was made as `<Tab>[]`. */
function listedIn(name, at) {
  const list = bare(madeOnce(name, at)?.node)
  return list?.type === 'List' && list.types ? typed(list.types.list[0], at.scope) : inside(plain(typed(typeAround(name, at), at.scope), at))
}

/** What a function has to give, which is on the way. */
function givenBy(way, i, at) {
  const { type, returns, body } = way[i]
  // One that gives anything at all makes a thing of its own class: `factory Notice.sale() => Notice(…)`.
  if (type === 'Constructor') return { kind: { name: way[i - 1].name, prefix: null, args: [], maybe: false }, unit: at.scope }
  const open = (asked) => (body?.later ? inside(plain(asked, at)) : asked)
  if (type !== 'Function') {
    const asked = typed(returns, at.scope)
    return open(asked && { ...asked, by: way.slice(0, i + 1) })
  }
  const call = way[i - 3]
  const { callee, types } = call?.type === 'Call' && way[i - 1].type === 'Arg' ? call : {}
  // `names.map<Tab>((name) => Tab(text: name))`, and `List<Tab>.generate(3, (i) => Tab(…))`.
  if (callee?.name === 'map') return open(types ? typed(types.list[0], at.scope) : inside(plain(kindAt(way, i - 3, at), at)))
  if (callee?.name === 'generate') return callee.value?.type === 'Typed' ? typed(callee.value.types.list[0], at.scope) : inside(plain(kindAt(way, i - 3, at), at))
  const asked = plain(kindAt(way, i, at), at)
  return asked?.kind.makes ? open({ kind: { ...asked.kind, makes: false, maybe: Boolean(asked.kind.gives) }, unit: asked.unit }) : null
}

/** `final bar = AppBar(…);` tells no type, and neither does `final items = [PopupMenuItem(…)];`: then it is what the places ask for that the name is used in. */
function askedOf(way, i, at) {
  const { deep = 0 } = at
  const made = madeIn(way[i])
  const isList = bare(way[i]).type === 'List'
  if (deep > 2 || !(made?.name || isList)) return null
  const inner = { ...at, deep: deep + 1 }
  for (const use of usedIn(way[i - 1].name, way.slice(0, i - 2))) {
    // What is asked of the thing itself, `bar.preferredSize`, only its own class has for sure.
    if (isList && use.at(-2).type === 'Member') continue
    const asked = use.at(-2).type === 'Member' ? { kind: { name: made.name, prefix: made.prefix, args: [], maybe: false }, unit: at.scope } : plain(kindAt(use, use.length - 1, inner), inner)
    if (narrow(isList ? plain(inside(asked), at) : asked, at)) return asked
  }
  return null
}

/**
 * The type that the code asks for at a place of a way, where that is written somewhere.
 * @param {(object | null)[]} way all that stands around the place, and what is there
 * @param {number} i the number of the place in it
 * @param {At} at
 * @returns {Asked | null}
 */
function kindAt(way, i, at) {
  const node = way[i]
  const up = way[i - 1]
  switch (up?.type) {
    case 'Brackets': case 'Sure': case 'Maybe': case 'Const': return kindAt(way, i - 1, at)
    case 'Choice': case 'IfElement': return node === up.test ? null : kindAt(way, i - 1, at)
    case 'ForElement': return node === up.body ? kindAt(way, i - 1, at) : null
    case 'Case': return node === up.body ? kindAt(way, i - 2, at) : null
    case 'Binary': return up.sign === '??' ? kindAt(way, i - 1, at) : null
    case 'Spread': return listOf(kindAt(way, i - 1, at))
    case 'List': {
      const asked = up.types ? typed(up.types.list[0], at.scope) : inside(plain(kindAt(way, i - 1, at), at))
      return asked && up.types ? { ...asked, list: up } : asked
    }
    case 'Entry': return node === up.value ? kindAt(way, i - 1, at) : null
    // A set holds things of its one type, and a map has two: that of its keys comes first.
    case 'Table': {
      if (up.types) return typed(up.types.list.at(-1), at.scope)
      const asked = plain(kindAt(way, i - 1, at), at)
      return asked?.kind.args.length && !asked.kind.makes ? { kind: asked.kind.args.at(-1), unit: asked.unit } : null
    }
    // What is called on a list gives most often another one with the same things: `[…].toList()`.
    case 'Member': return way[i - 2]?.type === 'Call' && way[i - 2].callee === up && !OTHER.test(up.name) ? kindAt(way, i - 2, at) : null
    case 'Arg': return toldTo(way, i, at)
    case 'Gives': return givenBy(way, i - 2, at)
    case 'Return': {
      const from = way.findLastIndex((one, j) => j < i && FUNCTION.test(one.type))
      return from < 0 ? null : givenBy(way, from, at)
    }
    case 'Made': return way[i - 2]?.of ? typed(way[i - 2].of, at.scope) : askedOf(way, i, at)
    case 'Assign': {
      const { left } = up
      const to = left.type === 'Index' ? left.value : left
      if (up.right !== node || !/^(Name|Member)$/.test(to.type)) return null
      const near = { ...at, way: way.slice(0, i) }
      if (to.type === 'Member' && to.value.type !== 'This') return to === left ? hadBy(to, near) : inside(plain(hadBy(to, near), at))
      return to === left ? typed(typeAround(to.name, near), at.scope) : listedIn(to.name, near)
    }
  }
  return null
}

/** What a function that tells no types is told by whatever calls it: the `child` of `(context, child) => …` is a `Widget?` where a `TransitionBuilder` is asked for. @param {At} at @returns {Kind | null} */
export function handedAs(name, at) {
  const { way } = at
  const i = way.findLastIndex((node) => node.type !== 'File' && madeBy(node).has(name))
  const params = way[i]?.type === 'Function' ? (way[i].params?.list ?? []) : []
  const param = params.find((p) => p.name === name)
  const asked = param && !param.of ? plain(kindAt(way, i, at), at)?.kind : null
  if (!asked?.makes) return null
  const nth = params.filter((p) => !p.named).indexOf(param)
  return (nth < 0 ? asked.takes.find((one) => one.name === name) : asked.takes.filter((one) => one.name === null)[nth])?.kind ?? null
}

/** Whether what stands in a place has to be there for sure: `required this.user` takes no `null`. */
export function isSureAt(way, at) {
  const { name, maybe } = kindAt(way, way.length - 1, at)?.kind ?? {}
  // A letter stands for any type, also for one that may be missing.
  return name?.length > 1 && !maybe && !/^(dynamic|void)$/.test(name)
}

/**
 * Whether the code around a place says of what type a thing is there. A list goes by what is in it where nothing does: `final rows = […]`, `[…].toList()`, and what a function gives that tells no type.
 * @param {object[]} way all that stands around the place, and what is there
 */
export function isTyped(way) {
  const [up, node] = way.slice(-2)
  const around = way.slice(0, -1)
  switch (up?.type) {
    case 'Brackets': case 'Const': case 'Choice': case 'IfElement': case 'ForElement': case 'Spread': return isTyped(around)
    case 'Case': return isTyped(way.slice(0, -2))
    case 'List': return Boolean(up.types) || isTyped(around)
    case 'Cascade': return up.value !== node || isTyped(around)
    case 'Member': case 'Index': return up.value !== node
    case 'Binary': return up.sign !== '+' || up.left !== node
    case 'Made': return Boolean(way.at(-3).of)
    case 'Gives': case 'Return': {
      const i = way.findLastIndex((one) => FUNCTION.test(one.type))
      const { type, returns } = way[i]
      if (type !== 'Function') return Boolean(returns) || type === 'Constructor'
      // `names.expand((name) => […])` gives what the function does.
      const call = way[i - 1].type === 'Arg' ? way[i - 3] : null
      return isTyped(way.slice(0, /^(map|expand|generate)$/.test(call?.callee.name) && !call.types ? i - 2 : i + 1))
    }
  }
  return true
}

/** Whether a class is another one, or made of it. */
function isA(thing, wanted, libraries, deep = 0) {
  if (!thing || deep > 20) return false
  if (thing.name === wanted.name && thing.unit.path === wanted.unit.path) return true
  return [thing.parent, ...(thing.also ?? [])].some((kind) => kind && isA(libraries.find(thing.unit, kind.name, kind.prefix), wanted, libraries, deep + 1))
}

/** Nobody who builds pages knows them by these names. */
const WORDS = { PreferredSizeWidget: 'виджет с заданной высотой (PreferredSizeWidget)', InlineSpan: 'фрагмент текста (TextSpan)', TextSpan: 'фрагмент текста (TextSpan)' }
/** @returns {Narrow | null} */
function narrow(asked, { libraries }) {
  if (!asked || asked.kind.makes || /^(Widget|Object|dynamic|void)$/.test(asked.kind.name)) return null
  const thing = libraries.find(asked.unit, asked.kind.name, asked.kind.prefix)
  // A letter that stands for any type is no class.
  if (thing?.sort !== 'class') return null
  const [of] = asked.kind.args
  return {
    name: WORDS[thing.name] ?? thing.name,
    isFit(call, own) {
      if (!own) return true
      const type = call.types?.list[0] ?? (call.callee.type === 'Typed' ? call.callee.types?.list[0] : null)
      return isA(own, thing, libraries) && !(of && type?.name && type.name !== of.name && [of, type].every(({ name }) => name.length > 1))
    },
  }
}

/** What takes the list as it is, and goes no further into it. */
const TAKES = /^(Arg|Gives|Return|Made|Assign|Spread)$/
const isAny = (kind) => kind?.name === 'Widget' && !kind.makes
/** Where a list says that it holds things of one kind, `children: <Tile>[…]`, though it stands where any widget can: it may say `Widget` as well. */
function inList({ list }, way, at) {
  const around = way.slice(0, way.indexOf(list) + 1)
  // What the code does with the list may need to know what is in it.
  if (around.slice(around.findLastIndex(({ type }) => TAKES.test(type))).some(({ type }) => type === 'Member')) return null
  return isAny(plain(inside(plain(kindAt(around, around.length - 1, at), at)), at)?.kind) ? list.types.list[0] : null
}
/** The same for a function that says it gives a thing of one kind, `Column _top() => …`. Only one that its own file alone knows is seen in all the places that ask for it. */
function byFunction({ by }, at) {
  const [home, own] = by.slice(-2)
  const { parts, of } = at.scope
  const isOurs = home.type === 'Block' || (own.name.startsWith('_') && !parts.length && !of)
  if (!isOurs || own.notes?.some(({ name }) => name === 'override')) return null
  const uses = [...namedIn(own.name, home.type === 'Block' ? by.slice(0, -1) : [by[0]])]
  const isFit = (use) => {
    const isCall = use.at(-2).type === 'Call' && use.at(-2).callee === use.at(-1)
    const i = use.length - (isCall ? 2 : 1)
    if (use[i - 1].type === 'Member') return false
    const kind = plain(kindAt(use, i, { ...at, way: use.slice(0, i) }), at)?.kind
    // `builder: _top` hands on the function itself.
    return isCall || own.type === 'Getter' ? isAny(kind) : Boolean(kind?.makes) && isAny({ ...kind, makes: false })
  }
  return uses.length && uses.every(isFit) ? own.returns : null
}
/** The type in the code that may as well be `Widget`. */
function wordOf(asked, way, at) {
  const word = asked.list ? inList(asked, way, at) : asked.by ? byFunction(asked, at) : null
  return word && at.libraries.find(at.scope, 'Widget') ? word : null
}

/**
 * What alone can stand in a place of the code, `PopupMenuItem` or `TableRow`. Null where any widget can, or where nobody says it.
 * @param {(object | null)[]} way all that stands around the place, and what is there
 * @param {import('./values.js').Place} at
 */
export function narrowAt(way, at) {
  const asked = plain(kindAt(way, way.length - 1, at), at)
  const found = narrow(asked, at)
  const word = found && wordOf(asked, way, at)
  return word ? { ...found, word } : found
}
/**
 * What of a widget goes into a new one around it: the widget itself, or that with what is called on it. `Text('a').center()` asks an extension for all widgets, and the new one can be asked as well.
 * Not so with `Animate().toggle()`, which is only for that one, and with `Text('a').padding(all: 8)` in a box, which has a padding of its own.
 * @param {string} kind the class of the new widget
 * @param {import('./values.js').Place} at
 */
export function calledOn({ node, way }, kind, { libraries, scope }) {
  const isAsked = (i, piece) => way[i - 1]?.type === 'Member' && way[i - 1].value === piece && way[i - 2]?.callee === way[i - 1]
  let i = way.indexOf(node)
  if (!isAsked(i, node)) return node
  const thing = libraries.find(scope, kind)
  const own = new Set(thing ? libraries.toldBy(thing).map(({ name }) => name) : [])
  const added = libraries.extensionsFor(scope).filter(({ on }) => on?.name === 'Widget')
  const isForAll = (name) => !own.has(name) && added.some(({ members }) => members.includes(name))
  let piece = node
  for (; isAsked(i, piece) && !isForAll(way[i - 1].name); i -= 2) piece = way[i - 2]
  return piece
}
/** Lets something else stand there, or says why it cannot. */
export function widen(s, { name, word }) {
  if (!word) throw new EditError(`Здесь в коде может стоять только ${name}.`)
  s.overwrite(word.start, word.end, word.maybe ? 'Widget?' : 'Widget')
}
/**
 * The same for what a widget is told by one name, whether or not it is told that yet.
 * @param {{ thing: Thing, told: import('./libraries.js').Told[] }} holder
 * @param {boolean} isList whether it is about one thing of the list that it is told
 */
export function narrowIn({ thing, told }, name, isList, at) {
  const kind = told.find((one) => one.name === name)?.kind
  const asked = kind ? plain({ kind, unit: thing.unit }, at) : null
  return narrow(isList ? plain(inside(asked), at) : asked, at)
}
