// What a widget does by itself as soon as it is on a page, beside being drawn: it asks a server for its data, writes something down, or leads to another page. One that does is never shown by itself, since all of that would happen
// with data that somebody has made up.
import { children } from '../nodes.js'
import { OF_FLUTTER } from './libraries.js'
import { membersOf } from './names.js'
import { bare, madeIn } from './values.js'

/** What is asked of a widget and of its state while it comes, stays and goes. */
const RUNS = new Set(['createState', 'createElement', 'initState', 'didChangeDependencies', 'didUpdateWidget', 'activate', 'build', 'deactivate', 'dispose', 'initialState', 'beforeBuild'])
/** What is told to something to be done later: when it is pressed, or when something has changed. */
const HANDLES = /^on[A-Z]|^(listener|listenWhen|callback|handler|action|validator|confirmDismiss|shouldRebuild|updateShouldNotify)$|Callback$/
/** But these come at once. */
const AT_ONCE = /^(on)?(init\w*|\w*ready|\w*created?|start(ed)?|load(ed)?|\w*mount(ed)?|\w*appear(ed)?|\w*visib\w*|\w*gained)$/i
/** Widgets that are a whole app, or ways through one. */
const LEADS = /^(Material|Cupertino|Widgets|GetMaterial|GetCupertino|Fluent|Shad\w*)App(\.router)?$|^(Navigator|Router|RouterOutlet|Auto(Tabs)?Router(\.\w+)?|AutoTabs\w*|IndexedRouter\w*|WebView\w*|InAppWebView)$/
/** What has to go on for a while until there is something to see, and what it is told for that. */
const WAITS = { FutureBuilder: 'future', StreamBuilder: 'stream' }
const LATER = /^(Future|Stream|FutureOr|StreamSubscription)$/
/** Names of what is done to something that goes on for a while. */
const THEN = /^(then|whenComplete|catchError|onError|listen|asStream|snapshots|unawaited)$/
/** Ways from page to page. */
const GOES = /^(push|pop|go|replace|off|to|navigate|open|launch|show)([A-Z]\w*)?$/
const ROADS = /^(Navigator|GoRouter|Get|AutoRouter|Modular|context)$/
/** These only read what the app has already. */
const ASKS = /^(read|watch|select|of|maybeOf|find|dependOnInheritedWidgetOfExactType|getInheritedWidgetOfExactType|findAncestor\w+)$/
/** Who keeps the data of an app, and puts them there. */
const PUTS = /^(put|putAsync|lazyPut|create|replace|lazyReplace|register\w+)$/
/** Functions that change nothing that anybody would notice. */
const IDLE = /^(log\w*|compute|decodeImage\w*|instantiateImageCodec\w*|print|debugPrint|debugPrintStack|assert|precacheImage|debugCheck\w+|identical|setState|super|markNeedsBuild|updateKeepAlive|mounted)$/
/** Names of the same that somebody else has: the next picture, the keys, the edges of a phone. */
const IDLE_OF = { Future: /./, Timer: /./, SystemChrome: /./, Scrollable: /./, WidgetsBinding: /./, SchedulerBinding: /./, RendererBinding: /./, ServicesBinding: /./, FocusScope: /./, FocusManager: /./, Focus: /./, HapticFeedback: /./, Feedback: /./, rootBundle: /./, DefaultAssetBundle: /./, VisibilityDetectorController: /./, Logger: /./, SynchronousFuture: /./, Stopwatch: /./ }
/** What ends something, and what is heard of it. */
const ENDS = /^(dispose|close|cancel|stop|pause|reset|clear|forward|reverse|repeat|animateTo|animateToPage|animateBack|animateWith|fling|jumpTo|jumpToPage|requestFocus|unfocus|call)$/
/** Who only wants to hear of something changes nothing in it. */
const HEARS = /^(add|remove)(Status)?(Listener|Observer)$/
/** What writes down what has happened, for whoever makes the app. */
const NOTES = /^_?(log(ger)?|talker)$/i
/** Where Dart and Flutter are, beside the package that has most of Flutter. */
const OF_DART = /\/(dart-sdk|sky_engine|flutter_web_sdk|listen(-[\w.+-]+)?)\//
/** Providers of Riverpod that have their value at once. */
const PROVIDES = /^(AutoDispose)?(State|StateNotifier|Notifier|ChangeNotifier)?Provider(\.autoDispose)?$/
/** What gives a list of its own to whoever asks. */
const FRESH = /^(toList|toSet|toMap|map|where|whereType|expand|sublist|split|from|of|generate|filled|unmodifiable|copyWith)$/
/** A value that is there already, whatever it is called. */
const HERE = /^(value|delayed|microtask|empty|periodic|fromIterable|error)$/

/** The name that a piece of code begins with: `cart` of `cart.items!.first.price()`. */
function rootOf(node) {
  const e = bare(node)
  switch (e?.type) {
    case 'Name': case 'This': case 'Super': return e
    case 'Member': case 'Index': case 'Typed': case 'As': return e.value.type === 'This' ? { type: 'Name', name: e.name } : rootOf(e.value)
    case 'Call': return rootOf(e.callee)
    case 'Cascade': return rootOf(e.value)
  }
  return e ?? null
}
/** What is called: `push` of `Navigator.of(context).push(…)`. */
const calledIn = ({ callee }) => (callee.type === 'Typed' ? calledIn({ callee: callee.value }) : callee.type === 'Member' ? callee.name : callee.name ?? '')
const isClassName = (name) => /^_*[A-Z]/.test(name ?? '')
const first = (list, run) => {
  for (const one of list) {
    const found = run(one)
    if (found) return found
  }
  return null
}

/**
 * @param {import('./libraries.js').Libraries} libraries
 * @param {(unit: object) => { code: string, unit: object, ast: object } | null} modOf a file of the project by what is known of it. Null for those of others
 * @returns {(thing: import('./libraries.js').Thing) => string | null} what a widget of the project does by itself, in the words of the code, or null for one that only shows what it is told
 */
export function stirring(libraries, modOf) {
  const known = new Map()
  const classIn = (thing) => (thing?.sort === 'class' ? modOf(thing.unit)?.ast.list.find((line) => line.type === 'Class' && line.name === thing.name) ?? null : null)
  const stateClasses = ({ unit, name }) => modOf(unit)?.ast.list.filter((line) => line.type === 'Class' && line.parent?.args?.list[0]?.name === name && libraries.sortOf(unit.things.get(line.name) ?? {}) === 'state') ?? []
  const thingOf = (name, at, prefix) => (name ? libraries.find(at.unit, name, prefix) : null)
  const isOfProject = (thing) => Boolean(thing?.unit && modOf(thing.unit))

  /** Everything that a class of the project has, also from those of the project that it is made of. @returns {Map<string, { node: object, at: object }>} */
  const membersFor = (node, at, deep = 0) => {
    const members = new Map()
    for (const type of deep > 5 ? [] : [node.parent, ...node.mixed].filter(Boolean)) {
      const thing = thingOf(type.name, at, type.prefix)
      const home = classIn(thing)
      if (home) for (const [name, one] of membersFor(home, atOf(thing), deep + 1)) members.set(name, one)
    }
    for (const line of node.list) {
      if (line.type === 'Field') for (const made of line.list) members.set(made.name, { node: made, field: line, at })
      else if (/^(Method|Getter)$/.test(line.type)) members.set(line.name, { node: line, at })
    }
    const own = new Map(members)
    for (const one of own.values()) if (one.at === at) one.at = { ...at, members: own, home: node }
    return own
  }
  const atOf = (thing) => {
    const { code, unit } = modOf(thing.unit)
    return { code, unit, members: new Map(), home: null, locals: new Map(), told: new Set() }
  }

  /** What one class does as soon as there is a thing of it. */
  const ofClass = (node, at, runs = RUNS) => {
    const members = membersFor(node, at)
    const inside = { ...at, members, home: node }
    const makers = node.list.filter(({ type }) => type === 'Constructor')
    const told = new Set([...makers, node].flatMap(({ params }) => params?.list.filter((p) => p.from === 'this' || p.field || p.type).map(({ name }) => name) ?? []))
    const here = { ...inside, told: new Set([...at.told, ...told]) }
    return first([...members.values()], ({ node: made, field, at }) => (field && made.value && !field.words.has('static') ? within(made.value, { ...here, ...at, told: here.told, members }, isLasting(field)) : null))
      ?? first(makers, ({ starts = [], body }) => first(starts, ({ value }) => (value ? scan(value, here) : null)) ?? (body ? scan(body, here) : null))
      ?? first([...members].filter(([name, { field }]) => runs.has(name) && !field), ([, one]) => bodyOf(one, here))
  }
  const isLasting = (field) => LATER.test(field.of?.name)
  /** A value of a field. One that goes on for a while has to be there from the beginning. */
  const within = (value, at, isLater) => scan(value, at) ?? (isLater && !isSettled(value, at) ? said(value, at) : null)

  /** The code of a function that is asked by its name. @param {boolean} [isDone] it is asked for what it does, and not for what it gives: `void refresh() => shop.load()` */
  const bodyOf = ({ node, at }, here = at, isDone = node.returns?.name === 'void') => {
    if (!node.body || here.seen?.has(node)) return null
    const told = new Set([...(here.told ?? []), ...(node.params?.list.map(({ name }) => name) ?? [])])
    const inside = { ...here, ...at, members: here.members?.size ? here.members : at.members, home: here.home ?? at.home, told, locals: new Map(), seen: new Set([...(here.seen ?? []), node]) }
    return isDone && node.body.type === 'Gives' ? effect(node.body.value, inside) : scan(node.body, inside)
  }
  const said = (node, at) => at.code.slice(node.start, node.end).replace(/\s+/g, ' ').slice(0, 160)

  /** Whether what goes on for a while only comes from whoever shows the widget, or is over at once. */
  const isSettled = (node, at, deep = 0) => {
    const e = bare(node)
    if (!e || deep > 6 || e.type === 'Null') return true
    if (e.type === 'Choice') return isSettled(e.yes, at, deep + 1) && isSettled(e.no, at, deep + 1)
    const root = rootOf(e)
    if (root?.type !== 'Name') return false
    if (/^(Future|Stream|SynchronousFuture)$/.test(root.name)) return e.type === 'Call' && (e.callee.type === 'Name' || HERE.test(calledIn(e)) || /^(SynchronousFuture)$/.test(root.name))
    if (e.type === 'Name') {
      const made = at.locals.get(root.name) ?? at.members.get(root.name)?.node
      if (made?.value) return isSettled(made.value, at, deep + 1)
      return at.told.has(root.name) || Boolean(made)
    }
    return e.type === 'Member' && (root.name === 'widget' || at.told.has(root.name) || isOwn(root, at))
  }

  /** Whether something belongs to the widget alone, and is not of the app: a list that it makes, or what moves it. */
  const isOwn = (root, at, deep = 0) => {
    if (!root || deep > 6) return false
    if (/^(This|Super|List|Table|String|Number|Function)$/.test(root.type)) return true
    if (root.type !== 'Name') return false
    const { name } = root
    if (name === 'widget' || at.told.has(name)) return true
    const field = at.members.get(name)
    const made = at.locals.get(name) ?? field?.node
    if (!made) return false
    const type = field?.field?.of ?? made.of
    if (type && !LATER.test(type.name)) {
      const thing = thingOf(type.name, at, type.prefix)
      if (thing && !isOfProject(thing)) return OF_FLUTTER.test(thing.unit.path) || OF_DART.test(thing.unit.path)
    }
    return made.value ? isNew(made.value, at, deep) : !type
  }
  const isNew = (node, at, deep) => {
    const e = bare(node)
    if (/^(List|Table|String|Number|Bool|Null)$/.test(e.type)) return true
    if (e.type === 'Cascade') return isNew(e.value, at, deep)
    const made = madeIn(e)
    if (made?.name && isClassName(made.name)) return !isOfProject(thingOf(made.name, at, made.prefix)) && !ASKS.test(made.way ?? '')
    if (e.type === 'Call' && e.callee.type === 'Member' && FRESH.test(e.callee.name)) return true
    return e.type === 'Name' || e.type === 'Member' ? isOwn(rootOf(e), at, deep + 1) : false
  }
  /** The function of the project that a call asks by its name alone. */
  const functionOf = ({ callee }, at) => {
    const thing = callee.type === 'Name' ? thingOf(callee.name, at) : null
    const node = thing?.sort === 'function' && isOfProject(thing) ? modOf(thing.unit).ast.list.find((line) => line.type === 'NamedFunction' && line.name === thing.name) : null
    return node ? { node, at: atOf(thing) } : null
  }
  /**
   * The class that somebody makes a new thing of: `Loader()`, and a function that makes one where whoever asks it says how, `createModel(context, () => TeaModel())`.
   * @returns {{ name: string, prefix?: string, at: object } | null}
   */
  const makerOf = (node, at, deep = 0) => {
    const e = bare(node)
    if (!e || deep > 8) return null
    const further = (next, near = at) => (next ? makerOf(next, near, deep + 1) : null)
    if (e.type === 'Binary' && e.sign === '??') return further(e.right) ?? further(e.left)
    if (e.type === 'Name') return further(at.locals.get(e.name)?.value)
    if (e.type === 'Cascade') return further(e.value)
    const call = madeIn(e)
    if (call?.name && isClassName(call.name)) return !ASKS.test(call.way ?? '') && call.way !== 'instance' ? { name: call.name, prefix: call.prefix, at } : null
    if (e.type !== 'Call') return null
    const told = e.callee.type === 'Name' ? at.handed?.get(e.callee.name) : null
    if (told) return told.node.body?.type === 'Gives' ? further(told.node.body.value, told.at) : null
    const own = functionOf(e, at)
    if (!own?.node.body) return null
    const { body } = own.node
    const lines = body.list ?? []
    const locals = new Map(lines.flatMap((line) => (line.type === 'Making' ? line.list.map((made) => [made.name, made]) : [])))
    return further(body.type === 'Gives' ? body.value : lines.findLast(({ type }) => type === 'Return')?.value, { ...own.at, handed: handedIn(e, own.node, at), locals })
  }
  const madeOf = (node, at) => {
    const made = makerOf(node, at)
    return made ? thingOf(made.name, made.at, made.prefix) : null
  }
  /** The class of the project that something of the widget is made of: `_loader` with `final _loader = Loader()`. */
  const classOf = (root, at) => {
    if (root?.type !== 'Name') return null
    const field = at.members.get(root.name)
    const made = at.locals.get(root.name) ?? field?.node
    const type = field?.field?.of ?? made?.of
    return [made?.value ? madeOf(made.value, at) : null, type ? thingOf(type.name, at, type.prefix) : null].find((thing) => isOfProject(thing) && classIn(thing)) ?? null
  }
  const puts = new WeakMap()
  /** What a class puts into its own fields while it runs, by their names. */
  const putIn = (home) => {
    if (!puts.has(home)) {
      const all = new Map()
      const look = (node) => {
        const left = node.type === 'Assign' ? bare(node.left) : null
        const name = left?.type === 'Name' || (left?.type === 'Member' && left.value.type === 'This') ? left.name : null
        if (name) all.set(name, [...(all.get(name) ?? []), node.right])
        for (const child of children(node)) look(child)
      }
      look(home)
      puts.set(home, all)
    }
    return puts.get(home)
  }
  /** Whether the widget has made it itself, so that nobody else knows it: what is changed in it nobody notices. */
  const isMadeHere = (root, at) => {
    if (root?.type !== 'Name') return false
    const local = at.locals.get(root.name)
    const { field, node, at: near } = (!local && at.members.get(root.name)) || {}
    if (field?.words.has('static')) return false
    const values = [local?.value ?? node?.value, ...(field ? putIn(near.home).get(root.name) ?? [] : [])].filter(Boolean)
    return values.length > 0 && values.every((value) => makerOf(value, at))
  }

  /** A line that is there for what it does. */
  const effect = (node, at) => {
    const e = bare(node)
    switch (e?.type) {
      case 'Assign': {
        // What is kept for later happens later: `tap.onTap = () { … }`.
        if (bare(e.right).type === 'Function') return null
        const root = rootOf(e.left)
        const isName = e.left.type === 'Name' || (e.left.type === 'Member' && e.left.value.type === 'This')
        const field = isName ? at.members.get(e.left.name)?.field : null
        const isHere = isName && (at.locals.has(root.name) || at.members.has(root.name) || at.told.has(root.name))
        return isHere || isMadeHere(root, at) || isOwn(root, at) ? within(e.right, at, Boolean(field && isLasting(field))) : said(e, at)
      }
      case 'Cascade': return scan(e, at)
      case 'Choice': return scan(e.test, at) ?? effect(e.yes, at) ?? effect(e.no, at)
      case 'Binary': return scan(e.left, at) ?? effect(e.right, at)
      case 'Postfix': case 'Unary': return at.locals.has(rootOf(e.value)?.name) || at.members.has(rootOf(e.value)?.name) || isOwn(rootOf(e.value), at) ? null : said(e, at)
      case 'Call': {
        if (HEARS.test(calledIn(e))) return heard(e, at)
        if (isIdle(e, at)) return inside(e, at, true)
        const does = followed(e, at, true)
        if (does !== undefined) return does
        const made = madeIn(e)
        const isMade = made?.name && isClassName(made.name) && thingOf(made.name, at, made.prefix ?? undefined)?.ways?.has(made.way ?? '')
        return isMade || rootOf(e.callee)?.name === 'ref' ? called(e, at) : said(e, at)
      }
      case 'Await': return awaited(e, at)
    }
    return e ? scan(e, at) : null
  }
  /** What is done with news of something: what moves by itself has some at once, a page only when somebody scrolls it. */
  const heard = (e, at) => {
    const root = rootOf(e.callee)
    const type = at.members.get(root?.name)?.field?.of?.name ?? ''
    return /^Animat/.test(type) || /anim|motion|ticker/i.test(root?.name ?? '') || root?.type === 'Call' ? inside(e, at, true) : null
  }
  /** Waiting is well for what only takes its time. */
  const awaited = (e, at) => {
    const value = bare(e.value)
    if (value?.type !== 'Call') return isSettled(value, at) ? null : said(e, at)
    return isIdle(value, at) ? inside(value, at, true) : followed(value, at) === null ? null : said(e, at)
  }
  /** Whether nobody but the widget itself notices a call. */
  const isIdle = ({ callee }, at) => {
    const c = bare(callee.type === 'Typed' ? callee.value : callee)
    if (c.type === 'Name') return IDLE.test(c.name) || Object.hasOwn(IDLE_OF, c.name) || c.name === 'scheduleMicrotask' || (at.told.has(c.name) && !at.handed?.has(c.name) && !at.members.get(c.name)?.node.body)
    if (c.type !== 'Member') return c.type === 'Function'
    const root = rootOf(c.value)
    if (root?.type === 'Super') return true
    if (root?.type === 'Name' && (Object.hasOwn(IDLE_OF, root.name) || NOTES.test(root.name))) return true
    return ENDS.test(c.name) ? root?.type !== 'Name' || at.locals.has(root.name) || at.members.has(root.name) || root.name === 'widget' || at.told.has(root.name) : isOwn(root, at)
  }

  /**
   * What a call of something of the project does. Undefined where nobody knows what is called.
   * @returns {string | null | undefined} null for nothing
   */
  const followed = (call, at, isDone = false) => {
    const c = bare(call.callee.type === 'Typed' ? call.callee.value : call.callee)
    const go = (one, here) => bodyOf(one, { ...here, handed: handedIn(call, one.node, at) }, isDone || undefined) ?? inside(call, at)
    if (c.type === 'Name') {
      const told = at.handed?.get(c.name)
      if (told) return closure(told.node, { ...told.at, seen: at.seen }, isDone) ?? inside(call, at)
      const local = at.locals.get(c.name)
      const own = local?.body ? local : local?.value?.type === 'Function' ? local.value : null
      if (local) return own ? closure(own, at, isDone) ?? inside(call, at) : undefined
      const member = at.members.get(c.name)
      if (member && !member.field) return go(member, at)
      const other = functionOf(call, at) ?? addedBy(c.name, at)
      return other ? go(other, { seen: at.seen }) : undefined
    }
    if (c.type !== 'Member') return undefined
    if (c.value.type === 'This' && at.members.has(c.name)) return go(at.members.get(c.name), at)
    // `Words.of(tea)`: something that a class of the project has for all.
    const root = bare(c.value)
    const thing = root.type === 'Name' && isClassName(root.name) ? thingOf(root.name, at) : null
    const home = isOfProject(thing) ? classIn(thing) : null
    const method = home?.list.find((line) => line.type === 'Method' && line.name === c.name && line.words.has('static'))
    if (method) return go({ node: method, at: { ...atOf(thing), members: membersFor(home, atOf(thing)), home } }, { seen: at.seen })
    const own = methodIn(root.type === 'Name' || (root.type === 'Member' && root.value.type === 'This') ? classOf({ type: 'Name', name: root.name }, at) : null, c.name)
    return own ? go(own, { seen: at.seen }) : undefined
  }
  /** A method that the things of a class of the project have. */
  const methodIn = (thing, name) => {
    const members = thing ? membersFor(classIn(thing), atOf(thing)) : null
    const own = members?.get(name)
    return own?.node.type === 'Method' ? { node: own.node, at: { ...own.at, members } } : null
  }
  /** What an extension of the project adds to the widget or to its state: `safeSetState(…)`. */
  const addedBy = (name, at) => {
    for (const thing of libraries.extensionsFor(at.unit)) {
      if (!thing.members?.includes(name) || !isOfProject(thing)) continue
      const home = modOf(thing.unit).ast.list.find((line) => line.type === 'Class' && line.kind === 'extension' && line.name === thing.name)
      const node = home?.list.find((line) => line.type === 'Method' && line.name === name)
      if (node) return { node, at: { ...atOf(thing), members: membersFor(home, atOf(thing)), home } }
    }
    return null
  }
  /** The functions that a call tells to what it calls, by the names that these have there. */
  const handedIn = (call, { params }, at) => {
    const places = params?.list.filter(({ named }) => !named) ?? []
    let n = 0
    return new Map(call.args.list.flatMap(({ name, value }) => {
      const param = name ?? places[n++]?.name
      const e = bare(value)
      return param && e.type === 'Function' ? [[param, { node: e, at }]] : []
    }))
  }

  /** What is told to a call. @param {boolean} [isDone] what it is told to do is done at once */
  const inside = (call, at, isDone = false) => first(call.args.list, ({ name, value }) => {
    const e = bare(value)
    if (name && !AT_ONCE.test(name) && (HANDLES.test(name) || (!isDone && /^(Function|Name|Member)$/.test(e.type) && isForLater(call, name, at)))) return null
    const isAtOnce = isDone || (name && AT_ONCE.test(name))
    if (e.type === 'Function') return closure(e, at, isAtOnce)
    // A function that is only named: `builder: _rowFor`.
    if (e.type === 'Name' && !at.told.has(e.name)) {
      const own = at.members.get(e.name)
      if (own && own.node.type === 'Method') return bodyOf(own, at)
      const local = at.locals.get(e.name)
      if (local && (local.body || local.value?.type === 'Function')) return closure(local.body ? local : local.value, at, isAtOnce)
    }
    return scan(value, at)
  })
  /** Whether a function that a widget is told gives nothing to be seen: `VoidCallback press`. */
  const isForLater = (call, name, at) => {
    const made = madeIn(call)
    const thing = made?.name && isClassName(made.name) ? thingOf(made.name, at, made.prefix ?? undefined) : null
    if (thing?.sort !== 'class') return false
    const kind = libraries.toldBy(thing, made.way ?? '').find((one) => one.name === name)?.kind
    const meant = kind && !kind.makes ? libraries.find(thing.unit, kind.name, kind.prefix)?.kind ?? kind : kind
    return Boolean(meant?.makes) && /^(void|Future|FutureOr)$/.test(meant.name)
  }
  const closure = (node, at, isDone = false) => {
    if (!node.body || at.seen?.has(node)) return null
    const here = { ...at, told: new Set([...at.told, ...(node.params?.list.map(({ name }) => name) ?? [])]), seen: new Set([...(at.seen ?? []), node]) }
    return node.body.type === 'Gives' && isDone ? effect(node.body.value, here) : scan(node.body, here)
  }

  /** What happens while a piece of code runs that gives something. */
  const scan = (node, at) => {
    if (!node) return null
    const e = bare(node)
    switch (e.type) {
      case 'Function': return closure(e, at)
      case 'Await': return awaited(e, at)
      case 'Do': return effect(e.value, at)
      case 'Assign': return effect(e, at)
      case 'NamedFunction': return null
      case 'Block': {
        const locals = new Map(at.locals)
        const here = { ...at, locals }
        for (const line of e.list) {
          if (line.type === 'NamedFunction') locals.set(line.name, line)
          if (line.type === 'Making') for (const made of line.list) locals.set(made.name, { ...made, of: line.of })
        }
        return first(e.list, (line) => scan(line, here))
      }
      case 'Making': return first(e.list, ({ value }) => (value && bare(value).type !== 'Function' ? scan(value, at) : null))
      case 'For': {
        if (at.code.startsWith('await', e.start)) return said(e, at)
        const locals = new Map(at.locals)
        for (const made of e.made?.list ?? []) locals.set(made.name, { ...made, value: made.value ?? e.of, of: e.made.of })
        return first(children(e), (child) => scan(child, { ...at, locals }))
      }
      case 'Cascade': return scan(e.value, at) ?? partsOf(e, at)
      case 'Name': case 'Member': return getter(e, at)
      case 'Call': return called(e, at)
    }
    return first(children(e), (child) => scan(child, at))
  }
  /** `Shop()..load()`: what is asked of a thing that has only just been made. */
  const partsOf = ({ value, parts }, at) => {
    const isSafe = isNew(value, at, 0)
    const made = madeOf(value, at)
    const thing = made && isOfProject(made) && classIn(made) ? made : null
    return first(parts, (part) => {
      if (part.type === 'Assign') return bare(part.right).type === 'Function' ? null : scan(part.right, at) ?? (isSafe || isOwn(rootOf(value), at) ? null : said(part, at))
      const call = part.type === 'Call' ? part : null
      if (!call) return null
      if (HEARS.test(calledIn(call))) return inside(call, at, true)
      const own = /^(Member|Name)$/.test(call.callee.type) ? methodIn(thing, calledIn(call)) : null
      if (own) return bodyOf(own, { seen: at.seen, handed: handedIn(call, own.node, at) }, true) ?? inside(call, at)
      return isSafe || isOwn(rootOf(value), at) || ENDS.test(calledIn(call)) ? inside(call, at, true) : said(part, at)
    })
  }
  /** What a getter of the widget does when it is asked. */
  const getter = (e, at) => {
    const name = e.type === 'Name' ? e.name : e.value.type === 'This' ? e.name : null
    const own = name && !at.locals.has(name) ? at.members.get(name) : null
    if (own?.node.type === 'Getter') return bodyOf(own, at)
    return e.type === 'Member' ? scan(e.value, at) : null
  }

  /** What a call does that gives something. */
  const called = (call, at) => {
    const name = calledIn(call)
    const root = rootOf(call.callee)
    const made = madeIn(call)
    const prefix = made?.prefix ?? undefined
    if (made?.name && isClassName(made.name)) {
      const whole = [made.name, made.way].filter(Boolean).join('.')
      const thing = thingOf(made.name, at, prefix)
      if (LEADS.test(whole) && !isOfProject(thing)) return whole
      const wait = Object.hasOwn(WAITS, made.name) ? call.args.list.find((arg) => arg.name === WAITS[made.name]) : null
      if (wait && !isSettled(wait.value, at)) return said(wait, at)
      if (isOfProject(thing) && (thing.ways?.has(made.way ?? '') || !made.way)) return stirs(thing, at) ?? inside(call, at)
      // `Future.delayed(soon, () { … })` does it by itself.
      if (Object.hasOwn(IDLE_OF, made.name)) return inside(call, at, true)
    }
    if (/^use(Future|Stream|Effect|Query|Mutation|Async\w*)$/.test(name) && call.callee.type === 'Name') return name === 'useEffect' ? inside(call, at, true) : said(call, at)
    if (root?.type === 'Name' && root.name === 'ref' && /^(watch|read|listen|refresh|invalidate)$/.test(name)) return provided(call, at)
    if (call.callee.type === 'Member') {
      if (THEN.test(name) && call.args.list.some((arg) => !arg.name)) return isWaiting(call.callee.value, at) ? inside(call, at, true) : said(call, at)
      const from = bare(call.callee.value)
      const road = from.type === 'Name' ? from.name : from.type === 'Call' && /^(maybeO|o)f$/.test(calledIn(from)) ? rootOf(from)?.name : null
      if (ROADS.test(road) && !at.locals.has(road) && (GOES.test(name) || (road === 'Get' && PUTS.test(name)))) return said(call, at)
    } else if (/^(show[A-Z]\w*|launch\w*)$/.test(name) && !at.members.has(name) && !at.locals.has(name)) return said(call, at)
    const gone = followed(call, at)
    if (gone !== undefined) return gone
    return (call.callee.type === 'Member' ? scan(call.callee.value, at) : null) ?? inside(call, at)
  }
  /** Whether something goes on only because the widget itself has begun it, `_motion.forward()`, or is told from outside. */
  const isWaiting = (node, at) => isSettled(node, at) || Object.hasOwn(IDLE_OF, rootOf(node)?.name ?? '') || (ENDS.test(bare(node).type === 'Call' ? calledIn(bare(node)) : '') && isOwn(rootOf(node), at))
  /** Whether what Riverpod gives is there at once. */
  const provided = (call, at) => {
    const root = rootOf(call.args.list[0]?.value)
    const thing = root?.type === 'Name' ? thingOf(root.name, at) : null
    const head = thing?.sort === 'value' ? thing.value?.match(/^(?:const\s+|new\s+)?([\w.]+)/)?.[1] : null
    return head && PROVIDES.test(head) && !/\.(family|notifier)\b/.test(said(call, at)) ? null : said(call, at)
  }

  /** What a class of the project does as soon as there is a thing of it. */
  const stirs = (thing) => {
    if (known.has(thing)) return known.get(thing)
    // One may stand in itself.
    known.set(thing, null)
    const node = classIn(thing)
    if (!node) return null
    const at = atOf(thing)
    const own = [node, ...(libraries.sortOf(thing) === 'widget' ? stateClasses(thing) : [])]
    known.set(thing, first(own, (one) => ofClass(one, at)))
    return known.get(thing)
  }
  return stirs
}
