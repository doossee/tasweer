// Code for what a widget has to be told, where nobody tells it anything: the project says it somewhere, where such a widget stands or where a thing like that is made, and all else is made up by its type and its name.
import { children } from '../nodes.js'
import { givenBy } from './built.js'
import { contextAt } from './context.js'
import { written } from './lex.js'
import { kindOf, leastOf, lettersOf } from './libraries.js'
import { askedOf, homeOf, isStatic, references, wayTo } from './names.js'
import { handedAs } from './narrow.js'
import { attempt, refuse } from './spell.js'
import { bare, madeIn, madeOnce, valueOf } from './values.js'

/** @typedef {import('./libraries.js').Kind} Kind @typedef {import('./libraries.js').Thing} Thing */
/** @typedef {{ kind: Kind | null, scope: object, letters?: Map<string, object> | null }} Asked the type that a place asks for, and the file that says so. `letters` are what the letters in it stand for */
/** @typedef {{ code: string, scope: object, way: object[], home?: Thing, bound?: Set<string> }} Place where a piece of code stands. `home` is the class of a constant, and `bound` are names that go along with it */

/** One thing in a list looks like no list. */
const SOME = 3
const DEEP = 7
const FULL = 3
/** What nobody has to tell, since there is nothing in it. */
const EMPTY = /^(const\s+)?(<[\w<>?, ]*>)?(\[\]|\{\})$/
/** So many widgets in one are a sample still, and not a part of some page. With things that nobody has said it is less. */
const MANY = 12
const FEW = 4

const PEOPLE = ['Анна', 'Михаил', 'Ольга']
const nthOf = (nth, list) => list[(nth ?? 0) % list.length]
/** What a text says by the name that it is told by. The first line that fits is the one, and null is for what only the code can know. */
const WORDS = [
  [/^err(or)?(_?(message|text))?$/i, () => ''],
  [/currency$/i, () => '₽'], [/(locale|language|lang)(_?code)?$/i, () => 'ru'],
  [/e?mail$/i, () => 'mail@example.com'], [/phone(_?number)?$/i, () => '+7 900 000-00-00'],
  [/(url|uri|href|link)$/i, () => 'https://example.com'],
  [/(^|_)(id|uuid|guid|key|tag|slug)$|[a-z](Id|ID|Uuid|Key|Tag)$/, (nth) => String((nth ?? 0) + 1)],
  [/colou?r$/i, () => '#8B8B8B'],
  [/(code|sku|serial)$/i, (nth) => `A-10${(nth ?? 0) + 1}`],
  [/^(label|text|title|child)$/i, () => 'Кнопка', /Button$/], [/^(label|text|title)$/i, () => 'Метка', /(Badge|Chip|Tag|Pill)$/],
  [/sub(title|heading|header)|secondary/i, () => 'Подзаголовок'], [/(title|heading|header|headline)$/i, () => 'Заголовок'],
  [/(user|first|author|full|sender|contact|client|customer|owner|employee|nick)_?name$|^(user|author|sender|owner|client|customer)$/i, (nth) => nthOf(nth, PEOPLE)],
  [/(hint|placeholder|tooltip)$/i, () => 'Подсказка'], [/(label|caption)$/i, () => 'Подпись'],
  [/(city|town)$/i, (nth) => nthOf(nth, ['Москва', 'Казань', 'Сочи'])], [/country$/i, () => 'Россия'], [/(address|street|location|place)$/i, (nth) => `ул. Мира, ${(nth ?? 0) + 1}`],
  [/(date|day|birthday)$|[a-z](At|On)$/, (nth) => `${12 + (nth ?? 0)} мая`], [/(time|hour)s?$/i, (nth) => `1${nth ?? 0}:30`], [/year$/i, () => '2026'], [/month$/i, () => 'Май'],
  [/(price|amount|total|cost|sum|balance|fee|salary)$/i, (nth) => `${(nth ?? 0) + 1} 200 ₽`], [/(percent|percentage|discount)$/i, () => '20%'], [/rating$/i, () => '4,8'],
  [/(count|number|quantity|qty|index|value|size|temp(erature)?|distance)$/i, (nth) => String((nth ?? 0) + SOME)],
  [/(category|type|kind|group|genre)$/i, () => 'Категория'], [/(status|state)$/i, () => 'Новый'], [/brand$/i, () => 'Марка'],
  [/(description|desc|body|message|content|details|text|note|comment|review|about|bio|summary)$/i, () => 'Здесь будет текст'],
  [/name$/i, () => 'Название'],
]
const NUMBERS = [
  [/(progress|percent|ratio|fraction|opacity|factor|alpha|saturation|lightness|brightness|volume)$/i, (_, isWhole) => (isWhole ? 60 : 0.6)], [/font_?size$/i, () => 18], [/icon_?size$/i, () => 24], [/line_?height$/i, () => 1.4],
  [/^(stops?|interval)$/i, (nth) => [0, 0.5, 1][nth ?? 0]], [/^total$|pages$/i, (nth, isWhole) => (isWhole ? 5 : ((nth ?? 0) + 1) * 1200)], [/(price|amount|total|cost|sum|balance|fee|salary)$/i, (nth) => ((nth ?? 0) + 1) * 1200],
  [/year$/i, () => 2026], [/month$/i, () => 5], [/^(index|i|idx|position|selected\w*|current\w*|active\w*|initial\w*)$/i, (nth) => nth ?? 0],
  [/rating|stars|score/i, (_, isWhole) => (isWhole ? 4 : 4.5)],
  [/(max|limit|length|count|steps)$/i, () => 5],
  [/(width|height|size|radius|dimension|extent)$/i, () => 48], [/(padding|margin|gap|spacing)$/i, () => 8], [/(elevation|stroke\w*|thickness)$/i, () => 2],
]
/** Numbers that only say how something looks, and the types of Flutter and Dart that are something to look at. */
const SIZES = /(width|height|size|radius|dimension|extent|padding|margin|gap|spacing|elevation|stroke\w*|thickness|opacity|scale|factor|ratio|flex|inset|offset|blur\w*|sigma\w*|angle|turns|speed|velocity)$|^(max|min)[A-Z]/i
const SHOWS = /^(String|DateTime|TimeOfDay|Widget|PreferredSizeWidget|Icon|IconData|ImageProvider|TextSpan|InlineSpan|List|Iterable|Map|Set|InputDecoration|TextEditingController)$/
/** What only some of the data have: it says that something is wrong with them, or over. */
const RARE = /(err(or)?|fail\w*|delet\w*|remov\w*|cancel\w*|clos\w*|block\w*|bann?ed|archiv\w*|reject\w*|expired?|old|previous|discount\w*|parent\w*)(At|On|Date|Time|Message|Text|Reason|Price|Id)?$/i
/** What a widget may do is what there is to see of it. */
const IS_ALLOWED = /^(can|may|has|allow|enable|show|with)([A-Z_]|$)|^(is[A-Z]?)?(on|enabled|allowed|visible|editable|available|active)$/i
const IS_AHEAD = /expir|until|deadline|next|end|due|(^|_)to$|To$/i

/** What is in a map that does not say so. */
const WORD = { name: 'String', prefix: null, args: [], maybe: false }
const ANY = { name: 'dynamic', prefix: null, args: [], maybe: false }
/** Names of data that do not say what they are: everybody calls something so. */
const NO_NAMES = /^(data|items?|json|maps?|values?|elements?|entry|entries|e|i|it|x|args|arguments|params|results?|response|body|docs?|document|snapshot|rows?|list)$/i
/** `song['title']`, also of one in a list, `songs[0]['title']`, and what the code takes that for. */
const ASKS = /\b(\w+?)(?:s?\[\w+\])?[?!]?\[\s*(['"])([\w -]+)\2\s*\]/g
/** `song['artist']['name']`. */
const ASKS_IN = /\[\s*(['"])([\w -]+)\1\s*\][?!]?\[\s*(['"])([\w -]+)\3\s*\]/g
const TAKEN_AS = /\[\s*(['"])([\w -]+)\1\s*\][?!]?\)?\s*(?:(?:as|is)\s+(String|int|double|num|bool|List|Map)\b|(?:==|!=|\?\?)\s*(?:const\s+)?(?:(true|false)|(-?\d+(?:\.\d+)?)|(['"])|(\[)|(\{)))/g
/** Words that a program goes by, and not only people: `order.status == 'paid'`, and the first one of a `switch`. */
const IS_KIND = /(type|kind|status|state|mode|role|gender|level|category|variant|style|priority|severity)$/i
const COMPARED = /\b(\w+)[?!]?\s*==\s*(['"])([\w -]+)\2|\bswitch\s*\((?:[^(){}]*\.)?(\w+)[?!]?\)\s*\{\s*(?:case\s+)?(['"])([\w -]+)\5/g
const IS_NOTHING = /^(null|none|unknown|err(or)?|fail(ed)?|deleted|cancell?ed|undefined)$/i

/** Ways to write a value that need no brackets before a dot. */
const TIGHT = new Set(['Name', 'Member', 'Call', 'Index', 'Sure', 'String', 'Bool', 'Null', 'Brackets', 'List', 'Table'])
/** What does something, or waits for it, and does not only say a value. */
const LIVELY = /^(Await|Assign|Throw|This|Super|Cascade)$/
/** Asks for something that the app keeps while it runs: `context.read<Cart>()`, `Get.find<Shop>()`, `ref.watch(cart)`. */
const KEPT = /^(read|watch|select|find|listen|put|instance|getIt|sl|locator)$/
const isLively = (node) => LIVELY.test(node.type) || (node.type === 'Call' && KEPT.test(node.callee.name ?? node.callee.value?.name)) || (node.type === 'Postfix' && node.sign !== '!') || (node.type === 'Unary' && /^(\+\+|--)$/.test(node.sign)) || [...children(node)].some(isLively)
/** `tea!` says that there is some. */
const isSure = (node) => node?.type === 'Sure' || (node?.type === 'Brackets' && isSure(node.value))
const isShort = (node) => node.type === 'Short' || [...children(node)].some(isShort)

/** Classes that do more than keep what they are told, or only if they are made of another one. */
const BUSY = /(Controller|Service|Repository|Repo|Bloc|Cubit|Provider|Notifier|Store|Manager|Client|Api|Database|Dao|Interactor|UseCase|Listener|Delegate|Navigator|Router)$/
const MAYBE = /(Model|State)$/
/** Of these a class may be, and is no more than what it is told. */
const PLAIN = /^(Object|Equatable|EquatableMixin|DiagnosticableTree|Diagnosticable|HiveObject|RealmObject|Comparable|JsonSerializable|Exception)$/
const WAITS = /\b(Future|Stream|async|await|notifyListeners|setState)\b/

const marks = new WeakMap()
/**
 * What the code of a file tells of things that have no type: what it asks of them, by their names, what it takes the answers for, and with what words it compares something.
 * @returns {{ asks: Map<string, Set<string>>, inside: Map<string, Set<string>>, kinds: Map<string, Set<string>>, compared: Map<string, Set<string>> }}
 */
function marksOf(unit) {
  if (!marks.has(unit)) {
    const all = { asks: new Map(), inside: new Map(), kinds: new Map(), compared: new Map() }
    const add = (sort, name, value) => all[sort].set(name, (all[sort].get(name) ?? new Set()).add(value))
    for (const [, name, , key] of unit.code.matchAll(ASKS)) add('asks', name, key)
    for (const [, , name, , key] of unit.code.matchAll(ASKS_IN)) add('inside', name, key)
    for (const [, , key, type, flag, number, text, list, table] of unit.code.matchAll(TAKEN_AS)) add('kinds', key, type ?? (flag ? 'bool' : number ? (number.includes('.') ? 'double' : 'int') : text ? 'String' : list ? 'List' : table && 'Map'))
    for (const [, name, , word, switched, , first] of unit.code.matchAll(COMPARED)) if (IS_KIND.test(name ?? switched)) add('compared', name ?? switched, word ?? first)
    marks.set(unit, all)
  }
  return marks.get(unit)
}

/** What a file keeps for all to see: its own values, and those of its classes, `of` such a one. */
const valuesIn = (unit) => [...unit.things.values()]
  .flatMap((one) => (one.sort === 'value' ? [{ name: one.name, kind: one.kind, value: one.value, thing: one }] : one.fixed ? [...one.fixed].map(([name, { kind, value }]) => ({ name, kind, value, thing: one, isInside: true })) : []))
  .filter(({ name, value }) => value && !name.startsWith('_'))

const tables = new WeakMap()
/** Data of an app that has no classes for them: `const songs = [{'title': …}, …]`. */
function tablesOf(unit) {
  if (!tables.has(unit)) tables.set(unit, valuesIn(unit).flatMap((one) => {
    if (!/^\s*(const\s+)?(<[^{]*>)?\s*\[?\s*(const\s+)?(<[^{]*>)?\s*\{\s*['"]/.test(one.value)) return []
    const { code, node } = valueOf(one.value)
    const e = bare(node)
    const all = e?.type === 'List' ? e.list.map(bare) : [e]
    if (!all.length || !all.every((table) => table?.type === 'Table' && isSaid(table))) return []
    return [{ ...one, count: e.type === 'List' ? all.length : null, keys: new Set(all[0].list.map(({ key }) => code.slice(bare(key).start + 1, bare(key).end - 1))) }]
  }))
  return tables.get(unit)
}

/** Whether a value is written out where it stands, as the data for a first try are. */
function isSaid(node) {
  const e = bare(node)
  switch (e?.type) {
    case 'Number': case 'Bool': case 'Null': return true
    case 'String': return e.pieces.every(({ parts }) => parts.every(({ type }) => type === 'Text'))
    case 'List': return e.list.every(isSaid)
    case 'Table': return e.list.every(({ type, key, value }) => type === 'Entry' && isSaid(key) && isSaid(value))
    case 'Unary': case 'Member': return isSaid(e.value)
    case 'Name': return /^[A-Z]/.test(e.name)
    case 'Call': return isSaid(e.callee.type === 'Typed' ? e.callee.value : e.callee) && e.args.list.every(({ value }) => isSaid(value))
  }
  return false
}

/** What is asked for last in a piece of code: `tea.name`, `tea['name']` and `nameOf(tea)` are about a name. */
export function hintIn(node, code = '') {
  const e = bare(node)
  if (e?.type === 'Member') return e.name
  if (e?.type === 'Name') return e.name
  if (e?.type === 'Call') return hintIn(e.callee.type === 'Typed' ? e.callee.value : e.callee, code).replace(/^(get|format|to|as)(?=[A-Z])/, '') || ''
  if (e?.type === 'Index') return code.slice(e.at.start, e.at.end).match(/^(['"])([\w -]+)\1$/)?.[2] ?? hintIn(e.value, code)
  return e?.type === 'Binary' && e.sign === '??' ? hintIn(e.left, code) : ''
}

/**
 * @param {import('./libraries.js').Libraries} libraries
 * @param {object} say
 * @param {(thing: Thing) => string | null} say.nameOf how the new code says the name of something. Null for what it cannot name
 * @param {(name: string) => Thing | null} say.drawn a class of the library that the pages are made with
 * @param {() => { code: string, unit: object, ast: object }[]} say.files the code of the project
 * @param {boolean} [say.isSpare] what is made up goes into the code of the project: nobody wants more of it there than there has to be
 * @param {(about: { hint: string, nth: number | null, owner?: Thing, from?: 'web' | 'app', isDrawn?: boolean }) => string | null} [say.picture] the address of a picture, where a text has to be one: `from` the web or from the files of the app, and one that `isDrawn` is made of lines
 */
export function maker(libraries, { nameOf, drawn, files, isSpare = false, picture = () => null }) {
  const quoted = (words) => `'${written(words, { raw: false, quote: "'" })}'`
  const say = (thing) => (thing && nameOf(thing)) ?? refuse()
  /** Something of Flutter by its name. */
  const ofFlutter = (name) => say(drawn(name))
  const isCore = ({ unit }) => unit.path === corePath() || libraries.libraryOf(unit)[0].path === corePath()
  let core
  const corePath = () => (core ??= libraries.host.resolve('dart:core'))
  const listenable = drawn('Listenable')
  const sortOf = (thing) => (thing ? libraries.sortOf(thing) : null)
  /** How much has been made up by now. */
  let guesses = 0
  /** So deep data are told all that there is to be seen of them. */
  let most = FULL

  // --- What the code says already ---------------------------------------------------------------------------------------------------------

  /** A value that is written in some other place, as it is for whoever takes it from here. */
  const inlined = (text, { scope, home }, deep) => {
    const { code, node } = valueOf(text)
    return node ? tight(node, copy(node, { code, scope, way: [], home }, null, '', deep + 1)) : refuse()
  }
  const tight = (node, text) => (TIGHT.has(bare(node).type) && !/^[-!~]/.test(text) ? text : `(${text})`)

  /** What a name stands for that the whole file knows. */
  const global = (name, at, deep) => {
    const own = at.home?.fixed?.get(name)
    if (own) return /^_/.test(name) || /^_/.test(at.home.name) ? inlined(own.value ?? refuse(), { scope: at.home.unit, home: at.home }, deep) : `${say(at.home)}.${name}`
    const thing = libraries.find(at.scope, name)
    // What keeps the data of the app, `Shop.instance.cart`, may begin to work because somebody asks it.
    if (!thing || thing.sort === 'file' || (thing.sort === 'class' && BUSY.test(name) && !libraries.host.isFixed(thing.unit.path))) return refuse()
    if (isCore(thing)) return name
    if (!name.startsWith('_')) return say(thing)
    return thing.sort === 'value' && thing.value ? inlined(thing.value, { scope: thing.unit }, deep) : refuse()
  }
  /** The first thing of the list that a loop goes through, or that a function is called for. */
  const firstOf = (name, home, at, deep) => {
    const i = at.way.indexOf(home)
    if (/^For(Element)?$/.test(home.type)) return home.of && home.made?.list?.some((one) => one.name === name) ? `${tight(home.of, copy(home.of, { ...at, way: at.way.slice(0, i) }, null, '', deep + 1))}.first` : refuse()
    if (home.type !== 'Function') return refuse()
    const kind = handedAs(name, { ...at, libraries })
    if (kind?.name === 'BuildContext') return 'context'
    if (kind?.name === 'int') return '0'
    const call = at.way[i - 3]
    const isOfList = call?.type === 'Call' && call.callee.type === 'Member' && /^(map|expand|where|mapIndexed|forEach)$/.test(call.callee.name)
    const params = home.params.list.filter((p) => !p.named)
    return isOfList && params.at(-1).name === name ? `${tight(call.callee.value, copy(call.callee.value, { ...at, way: at.way.slice(0, i - 2) }, null, '', deep + 1))}.first` : refuse()
  }
  /** What a name stands for that only the code around knows. */
  const local = (name, home, at, deep) => {
    if (at.bound?.has(name)) return name
    if (name === contextAt({ ...at, libraries }, false)) return 'context'
    if (home.type === 'Class' && isStatic(home, name) && !/^_/.test(name) && !/^_/.test(home.name)) return `${say(libraries.find(at.scope, home.name))}.${name}`
    const made = madeOnce(name, { ...at, libraries })
    // What begins with nothing has got something by the time when it is used.
    if (made && bare(made.node)?.type === 'Null') return refuse()
    return made ? tight(made.node, copy(made.node, { ...at, way: made.way }, null, name, deep + 1)) : firstOf(name, home, at, deep)
  }
  /** A piece of code as it is, with what goes by another name in the new place. */
  function whole(node, at, deep) {
    if (isLively(node) || deep > DEEP * 2) return refuse()
    for (const [name] of askedOf(node)) {
      if (name.startsWith('_')) return refuse()
      // Nobody names an extension, and its library has to be there.
      for (const thing of extensionsBy(at.scope).get(name) ?? []) nameOf(thing)
    }
    const changes = references(node).map(({ name, start, end, short }) => {
      const home = homeOf(at.way, name)
      const isLocal = Boolean(home) && home.type !== 'File'
      if (!isLocal && libraries.isPrefix(at.scope, name)) {
        // `colors.AppColors.red`: both names go together.
        const [all, inner] = at.code.slice(end).match(/^\s*\.\s*(\w+)/) ?? refuse()
        return { start, end: end + all.length, text: say(libraries.find(at.scope, inner, name)) }
      }
      const text = isLocal || at.bound?.has(name) ? local(name, home, at, deep) : global(name, at, deep)
      return { start, end, text: short && !/^\w+$/.test(text) ? `{${text}}` : text }
    })
    return changes.toSorted((a, b) => b.start - a.start).reduce((text, { start, end, text: next }) => text.slice(0, start - node.start) + next + text.slice(end - node.start), at.code.slice(node.start, node.end))
  }
  const extensions = new WeakMap()
  /** The extensions that a file knows, by what they add. */
  const extensionsBy = (scope) => {
    if (!extensions.has(scope)) {
      const found = new Map()
      for (const thing of libraries.extensionsFor(scope)) for (const name of thing.members ?? []) found.set(name, [...(found.get(name) ?? []), thing])
      extensions.set(scope, found)
    }
    return extensions.get(scope)
  }

  /** The type behind a name or a letter that only stands for another one. @returns {Asked & { thing: Thing | null }} */
  const plain = ({ kind, scope, letters }, deep = 0) => {
    const isNamed = kind && !kind.makes
    const bound = isNamed && !kind.prefix ? letters?.get(kind.name) : null
    if (bound?.kind && deep < DEEP) return plain({ ...bound, kind: { ...bound.kind, maybe: kind.maybe || bound.kind.maybe } }, deep + 1)
    const thing = isNamed ? libraries.find(scope, kind.name, kind.prefix) : null
    return thing?.sort === 'type' && thing.kind && deep < DEEP ? plain({ kind: { ...thing.kind, maybe: kind.maybe || thing.kind.maybe }, scope: thing.unit }, deep + 1) : { kind, scope, letters, thing }
  }

  /**
   * What a piece of the code says, for another place. It may name only what everybody knows, and what it says of the things that the running app alone has is made up.
   * @param {Place} at @param {Asked | null} asked
   * @returns {string}
   */
  function copy(node, at, asked, hint = '', deep = 0) {
    const e = bare(node)
    if (!e || deep > DEEP * 2) return refuse()
    const wanted = asked && plain(asked)
    const inner = (one, asked = wanted, hint = hintIn(one, at.code)) => copy(one, at, asked, hint, deep + 1)
    /** As the code has it, also that it is sure to be there. */
    const asIs = () => (isSure(node) ? `${tight(e, whole(e, at, deep))}!` : whole(e, at, deep))
    if (wanted?.kind?.makes || e.type === 'Function') return functionFor(e, at, wanted, hint, deep)
    if (/^(Future|Stream)$/.test(wanted?.kind?.name)) return refuse()
    switch (e.type) {
      case 'Choice': {
        const [one = refuse(), other = refuse()] = [e.yes, e.no].filter((side) => bare(side).type !== 'Null')
        return attempt(asIs) ?? attempt(() => inner(one)) ?? inner(other)
      }
      case 'Binary': if (e.sign === '??') return attempt(() => inner(e.left)) ?? inner(e.right); break
      case 'List': return e.list.every(({ type }) => !/^(Spread|IfElement|ForElement|Maybe)$/.test(type)) ? itemsOf(e, at, wanted, deep) : (attempt(asIs) ?? itemsOf(e, at, wanted, deep))
      case 'String': return attempt(asIs) ?? saidIn(e, at, deep)
      case 'Call': {
        const made = madeIn(e)
        const thing = made?.name ? libraries.find(at.scope, made.name, made.prefix) : null
        if (thing?.sort === 'class' && thing.ways.has(made.way)) return madeLike(thing, made, at, deep, wanted)
      }
    }
    return asIs()
  }
  /** The things of a list that can be said, or refuses when none can. */
  const itemsOf = (e, at, wanted, deep) => {
    const asked = wanted?.kind?.args[0] ? { ...wanted, kind: wanted.kind.args[0] } : null
    const itemOf = (item) => {
      switch (item.type) {
        case 'IfElement': return itemOf(item.yes)
        case 'Maybe': return itemOf(item.value)
        case 'ForElement': case 'Spread': return []
      }
      const hint = hintIn(item, at.code)
      return attempt(() => copy(item, at, asked, hint, deep + 1)) ?? (asked ? attempt(() => make(asked.kind, asked.scope, { hint, letters: asked.letters, deep: deep + 1 })) : null) ?? []
    }
    const items = e.list.flatMap(itemOf)
    return items.length || !e.list.length ? `[${items.join(', ')}]` : refuse()
  }
  /** A text that the code puts something into. */
  const saidIn = (e, at, deep) => `'${e.pieces.flatMap(({ parts }) => parts).map((part) => {
    if (part.type === 'Text') return written(at.code.slice(part.start, part.end).replace(/\\(?=.)/g, ''), { raw: false, quote: "'" })
    const hint = hintIn(part.value, at.code)
    const text = attempt(() => copy(part.value, at, null, hint, deep + 1))
    return text ? `\${${text}}` : written(wordsFor({ hint, nth: null }), { raw: false, quote: "'" })
  }).join('')}'`

  /** A call that makes a thing, as the code has it, with something made up wherever the code goes by what it has been told itself. */
  function madeLike(thing, { way, call }, at, deep, wanted = null) {
    if (!isPlain(thing)) return refuse()
    const { types, letters = wanted?.kind?.name === thing.name ? boundTo(thing, wanted.kind.args, wanted) : null } = typesOf(call, thing, at, deep)
    const places = call.args.list.filter(({ name }) => !name)
    const all = libraries.toldBy(thing, way)
    const given = new Map()
    let n = 0
    for (const one of all) {
      const arg = one.named ? call.args.list.find(({ name }) => name === one.name) : places[n++]
      if (!arg || one.name === 'key') continue
      const text = toldLike(one, arg.value, at, thing, deep, letters)
      if (text !== null) given.set(one.name, text)
    }
    return callOf(thing, way, given, { types, letters: new Map(letters), deep: deep + 1 })
  }
  /** The types that a call names: `Tween<Offset>(…)`. */
  const typesOf = ({ types, callee }, thing, at, deep) => {
    const own = types ?? (callee.type === 'Typed' ? callee.types : callee.value?.type === 'Typed' ? callee.value.types : null)
    return own ? { types: whole(own, at, deep), letters: boundTo(thing, own.list.map(kindOf), { scope: at.scope }) } : {}
  }
  /** What the letters of a class stand for, by the types that they get. @param {Thing} thing @param {(Kind | null)[]} kinds @param {{ scope: object, letters?: Map<string, object> | null }} from where the types are said */
  const boundTo = (thing, kinds, { scope, letters }) => new Map(lettersOf(thing).flatMap((name, i) => (kinds[i] ? [[name, { kind: kinds[i], scope, letters }]] : [])))
  /** What something is told at one place of the code. Null where it can do without that. */
  const toldLike = (one, value, at, owner, deep, letters = null) => {
    const asked = { kind: one.kind, scope: owner.unit, letters }
    const { kind } = plain(asked)
    const before = guesses
    // How the code comes by its data is nothing to go into another place of it.
    const said = isSpare && !isSaid(value) ? null : attempt(() => copy(value, at, asked, hintIn(value, at.code) || one.name, deep + 1))
    const isBlock = kind && !kind.makes && /^(Widget|PreferredSizeWidget)$/.test(kind.name)
    if (said !== null && !(isBlock && widgetsIn(value, at) > (guesses > before ? FEW : MANY))) return said
    // A letter goes by the others that have it.
    if (isLetter(one.kind, owner) && !letters?.has(one.kind.name)) return null
    const hint = hintIn(value, at.code)
    return attempt(() => make({ ...one.kind, maybe: false }, owner.unit, { hint: /^\w?$/.test(hint) ? one.name : hint, owner, by: one.name, letters, deep: deep + 1 })) ?? (one.required ? refuse() : null)
  }
  const isLetter = (kind, owner) => Boolean(kind) && !kind.makes && /^[A-Z]\w?$/.test(kind.name) && lettersOf(owner).includes(kind.name)
  /** How many widgets a piece of code makes. */
  const widgetsIn = (node, at) => {
    const made = node.type === 'Call' ? madeIn(node) : null
    const own = made?.name && sortOf(libraries.find(at.scope, made.name, made.prefix)) === 'widget' ? 1 : 0
    return [...children(node)].reduce((sum, child) => sum + widgetsIn(child, at), own)
  }

  /** A function of the code that gives something to be seen stays, and one that does something does nothing. */
  function functionFor(e, at, wanted, hint, deep) {
    const kind = wanted?.kind
    const gives = kind?.makes && !/^(void|Future|FutureOr|Null)$/.test(kind.name)
    const madeUp = () => (kind ? make({ ...kind, maybe: false }, wanted.scope, { hint, letters: wanted.letters, deep }) : refuse())
    if (!gives && kind) return madeUp()
    if (e.type !== 'Function') return attempt(() => whole(e, at, deep)) ?? madeUp()
    const names = e.params.list.map(({ name }) => name)
    const params = `(${e.params.list.filter((p) => !p.named).map(({ name }) => name).join(', ')}${e.params.list.some((p) => p.named) ? `${e.params.list.some((p) => !p.named) ? ', ' : ''}{${e.params.list.filter((p) => p.named).map((p) => `${p.optional ? '' : 'required '}${p.name}`).join(', ')}}` : ''})`
    const near = { ...at, way: [...at.way, e], bound: new Set([...(at.bound ?? []), ...names]) }
    const [end, ...others] = e.body ? givenBy(e) : []
    const asked = kind ? { ...wanted, kind: { ...kind, makes: false, maybe: kind.gives } } : null
    const inside = at.way[0] ? wayTo(at.way[0], end ?? e).slice(0, -1) : near.way
    const said = end && !others.length && !e.body.later ? attempt(() => `${params} => ${copy(end, { ...near, way: inside }, asked, hintIn(end, at.code), deep + 1)}`) : null
    return said ?? attempt(() => whole(e, at, deep)) ?? madeUp()
  }

  // --- What nobody says -----------------------------------------------------------------------------------------------------------------

  const wordsFor = ({ hint, by, nth, owner, isInside }) => {
    guesses++
    const wordsBy = (name) => WORDS.find(([names, , owners]) => names.test(name) && (!owners || (!isInside && owners.test(owner?.name))))
    // The code may say something by a name that tells nothing.
    const [, words] = wordsBy(hint) ?? (by && wordsBy(by)) ?? [null, () => 'Текст']
    return words(nth)
  }
  const numberFor = ({ hint, by, nth }, isWhole) => {
    guesses++
    return String([hint, by].flatMap((name) => (name ? NUMBERS.filter(([names]) => names.test(name)) : []))[0]?.[1](nth, isWhole) ?? (nth ?? 0) + SOME)
  }
  const PICTURES = /(image|photo|picture|avatar|logo|cover|poster|thumb(nail)?|banner|icon|asset|svg|img|src)(_?(url|path|uri|link|asset|src|name|file))?s?$/i
  const isPicture = ({ hint, by, owner }) => PICTURES.test(hint) || PICTURES.test(by ?? '') || (/(image|photo|picture|avatar|thumb|media)/i.test(owner?.name) && /^(url|path|uri|link|large|medium|small|original)$/i.test(by ?? hint))
  /** What takes the address of a picture, by the name that it is told it by. */
  const TAKES = { Image: /^(src|name)$/, NetworkImage: /^url$/, AssetImage: /^assetName$/, ExactAssetImage: /^assetName$/, SvgPicture: /^(assetName|url)$/, CachedNetworkImage: /^imageUrl$/, CachedNetworkImageProvider: /^url$/ }
  const textFor = (about) => {
    const { owner, by = about.hint } = about
    const isShown = Boolean(owner) && Object.hasOwn(TAKES, owner.name) && TAKES[owner.name].test(by) && libraries.host.isFixed(owner.unit.path)
    if (isShown) return quoted(picture({ ...about, from: /^(src|url|imageUrl)$/.test(by) ? 'web' : 'app', isDrawn: owner.name === 'SvgPicture' }) ?? refuse())
    return quoted((isPicture(about) ? picture(about) : null) ?? comparedWith(about) ?? wordsFor(about))
  }

  /** What the code of the project tells of a name, and how many of its files do. */
  const marked = (sort, name) => {
    const counts = new Map()
    for (const { unit } of files()) for (const one of marksOf(unit)[sort].get(name) ?? []) counts.set(one, (counts.get(one) ?? 0) + 1)
    return counts
  }
  /** What is asked of a thing that is called so: first of all by the code that gets it, and what not only one other file asks for. What is `inside` of a thing without a type is asked like `song['artist']['name']`. */
  const keysOf = (name, { unit }, isInside = false) => {
    if (!name) return []
    if (isInside) return [...marked('inside', name).keys()]
    return [...new Set([...(marksOf(unit).asks.get(name) ?? []), ...(NO_NAMES.test(name) ? [] : [...marked('asks', name)].flatMap(([key, count]) => (count > 1 ? key : [])))])]
  }
  const comparedWith = ({ hint, by, nth }) => {
    const words = [hint, by].filter((name) => name && IS_KIND.test(name)).flatMap((name) => [...marked('compared', name).keys()]).filter((word) => !IS_NOTHING.test(word))
    return words.length ? nthOf(nth, words) : null
  }
  /** What can be of any type goes by its name, and by what the code does with it. */
  const anyFor = (about, scope) => {
    const { hint, owner, deep, isInside } = about
    if (owner && keysOf(hint, owner, isInside).length) return mapFor({ args: [] }, scope, about)
    const [[kind] = []] = [...marked('kinds', hint)].toSorted(([, a], [, b]) => b - a)
    if (kind && kind !== 'String') return make({ ...ANY, name: kind }, scope, { ...about, deep: deep + 1 })
    return /^(is|has|can|should)[A-Z]/.test(hint) ? String(IS_ALLOWED.test(hint)) : textFor(about)
  }

  const has = (name) => Boolean(drawn(name))
  /** Values of Flutter's own types. */
  const VALUES = {
    Color: ({ hint }) => (has('Theme') ? `${ofFlutter('Theme')}.of(context).colorScheme.${/bg|back|fill|surface|card|track|base/i.test(hint) ? 'secondaryContainer' : /text|icon|fore|ink|^on[A-Z]/i.test(hint) ? 'onSurface' : 'primary'}` : has('CupertinoColors') ? `${ofFlutter('CupertinoColors')}.${/bg|back|fill|surface|card|track|base/i.test(hint) ? 'systemGrey5' : /text|icon|fore|ink|^on[A-Z]/i.test(hint) ? 'label' : 'activeBlue'}` : `${ofFlutter('Color')}(0xFF8B8B8B)`),
    MaterialColor: () => `${ofFlutter('Colors')}.blue`, MaterialAccentColor: () => `${ofFlutter('Colors')}.blueAccent`,
    IconData: () => (has('Icons') ? `${ofFlutter('Icons')}.star` : `${ofFlutter('CupertinoIcons')}.star`), Icon: () => `${ofFlutter('Icon')}(${VALUES.IconData()})`,
    TextStyle: () => `${ofFlutter('TextStyle')}()`, EdgeInsetsGeometry: () => `${ofFlutter('EdgeInsets')}.all(16)`, EdgeInsets: () => `${ofFlutter('EdgeInsets')}.all(16)`, EdgeInsetsDirectional: () => `${ofFlutter('EdgeInsetsDirectional')}.all(16)`,
    BorderRadiusGeometry: () => `${ofFlutter('BorderRadius')}.circular(12)`, BorderRadius: () => `${ofFlutter('BorderRadius')}.circular(12)`, Radius: () => `${ofFlutter('Radius')}.circular(12)`,
    AlignmentGeometry: () => `${ofFlutter('Alignment')}.center`, Alignment: () => `${ofFlutter('Alignment')}.center`, Size: () => `${ofFlutter('Size')}(48, 48)`, Offset: () => `${ofFlutter('Offset')}.zero`, Rect: () => `${ofFlutter('Rect')}.fromLTWH(0, 0, 48, 48)`,
    BoxConstraints: () => `${ofFlutter('BoxConstraints')}()`, Decoration: () => `${ofFlutter('BoxDecoration')}()`, BoxDecoration: () => `${ofFlutter('BoxDecoration')}()`, BoxBorder: () => `${ofFlutter('Border')}.all()`, Border: () => `${ofFlutter('Border')}.all()`,
    BorderSide: () => `${ofFlutter('BorderSide')}()`, ShapeBorder: () => `${ofFlutter('RoundedRectangleBorder')}()`, OutlinedBorder: () => `${ofFlutter('RoundedRectangleBorder')}()`, InputBorder: () => `${ofFlutter('OutlineInputBorder')}()`,
    Gradient: () => `${ofFlutter('LinearGradient')}(colors: [${ofFlutter('Color')}(0xFF8B8B8B), ${ofFlutter('Color')}(0xFFC4C4C4)])`, Curve: () => `${ofFlutter('Curves')}.easeInOut`, ScrollPhysics: () => `${ofFlutter('ScrollPhysics')}()`,
    Key: () => `${ofFlutter('UniqueKey')}()`, LocalKey: () => `${ofFlutter('UniqueKey')}()`, GlobalKey: () => `${ofFlutter('GlobalKey')}()`, BuildContext: () => 'context', Locale: () => `${ofFlutter('Locale')}('ru')`,
    ThemeData: () => `${ofFlutter('Theme')}.of(context)`, ColorScheme: () => `${ofFlutter('Theme')}.of(context).colorScheme`, TextTheme: () => `${ofFlutter('Theme')}.of(context).textTheme`, MediaQueryData: () => `${ofFlutter('MediaQuery')}.of(context)`,
    TimeOfDay: () => `${ofFlutter('TimeOfDay')}(hour: 10, minute: 30)`, DateTimeRange: () => `${ofFlutter('DateTimeRange')}(start: DateTime(2026, 5, 1), end: DateTime(2026, 5, 12))`, RangeValues: () => `${ofFlutter('RangeValues')}(0.2, 0.8)`,
    TextEditingController: ({ hint }) => `${ofFlutter('TextEditingController')}(text: ${quoted(/search|query|filter/i.test(hint) ? '' : 'Текст')})`, Listenable: () => `${ofFlutter('ValueNotifier')}(0)`,
    TickerProvider: () => `${say(own('Still'))}()`, TabController: () => `${ofFlutter('TabController')}(length: ${SOME}, vsync: ${say(own('Still'))}())`, AnimationController: () => `${ofFlutter('AnimationController')}(vsync: ${say(own('Still'))}(), value: 1)`,
    ImageProvider: (about) => `${ofFlutter('NetworkImage')}(${quoted(picture({ ...about, from: 'web' }) ?? refuse())})`, TextSpan: () => `${ofFlutter('TextSpan')}(text: 'Текст')`, InlineSpan: () => `${ofFlutter('TextSpan')}(text: 'Текст')`,
    PreferredSizeWidget: () => `${ofFlutter('PreferredSize')}(preferredSize: ${ofFlutter('Size')}.fromHeight(48), child: ${ofFlutter('SizedBox')}())`,
    HSVColor: () => `${ofFlutter('HSVColor')}.fromAHSV(1, 210, 0.6, 0.8)`, HSLColor: () => `${ofFlutter('HSLColor')}.fromAHSL(1, 210, 0.6, 0.5)`, FontWeight: () => `${ofFlutter('FontWeight')}.w500`, Shadow: () => `${ofFlutter('Shadow')}()`, BoxShadow: () => `${ofFlutter('BoxShadow')}(blurRadius: 8)`, InputDecoration: () => `${ofFlutter('InputDecoration')}(hintText: 'Подсказка')`, WidgetState: () => refuse(),
  }
  const own = (name) => drawn(name)

  /** Words or a sign for what only has to be something to look at. */
  const blockFor = (about) => {
    const { hint, nth } = about
    if (/(icon|leading|avatar|prefix|suffix|trailing|image|picture|photo|logo)s?$/i.test(hint)) return VALUES.Icon()
    const words = wordsFor({ hint: hint.replace(/(children|child|builder|widgets?|items?|actions?|body|content|tabs?|pages?|sections?)$/i, '') || 'text', nth })
    return `${ofFlutter('Text')}(${quoted(nth === null ? words.replace(/^Здесь будет текст$/, 'Текст') : `${words.replace(/^Здесь будет текст$/, 'Текст')} ${nth + 1}`)})`
  }

  /** A function that gives what is made up, and does nothing else. */
  const idle = (kind, scope, about) => {
    const places = kind.takes.filter(({ name }) => name === null)
    const named = kind.takes.filter(({ name }) => name !== null)
    const isNear = plain({ kind: places[0]?.kind ?? null, scope, letters: about.letters }).kind?.name === 'BuildContext'
    const names = places.map((_, i) => (i || !isNear ? '_'.repeat(i + 1) : 'context'))
    const params = `(${[...names, ...(named.length ? [`{${named.map(({ name }) => `dynamic ${name}`).join(', ')}}`] : [])].join(', ')})`
    // What is not said to give anything is asked only to do something.
    if (/^(void|Null)$/.test(kind.name) || (kind.name === 'dynamic' && !/build/i.test(about.hint))) return `${params} {}`
    if (kind.name === 'dynamic') return `${params} => ${blockFor(about)}`
    if (/^Future(Or)?$/.test(kind.name)) {
      const [inner] = kind.args
      if (!inner || /^(void|dynamic|Null)$/.test(inner.name)) return `${params} async {}`
      return `${params} async => ${inner.maybe ? 'null' : inner.name === 'bool' ? 'false' : make(inner, scope, { ...about, deep: about.deep + 1 })}`
    }
    if (kind.gives) return `${params} => null`
    const hint = about.hint.replace(/(Of|For|By|Builder|Mapper|Getter)$/, '') || about.hint
    return `${params} => ${kind.name === 'bool' ? 'false' : make({ ...kind, makes: false, maybe: false }, scope, { ...about, hint, deep: about.deep + 1 })}`
  }

  /**
   * Something of a type, made up. What stands in a list goes by its number there.
   * @param {Kind | null} kind @param {object} scope
   * @param {{ hint?: string, nth?: number | null, owner?: Thing, deep?: number }} about
   * @returns {string}
   */
  function make(kind, scope, { hint = '', nth = null, owner = null, deep = 0, letters = null, by, isInside } = {}) {
    if (!kind?.name || deep > DEEP) return refuse()
    const about = { hint, nth, owner, deep, letters, by, isInside }
    const isNamed = !kind.prefix && !kind.makes
    if (isNamed && letters?.get(kind.name)?.text) return letters.get(kind.name).text
    if (kind.makes) return idle(kind, scope, about)
    const asked = plain({ kind, scope, letters })
    if (asked.kind !== kind) return make(asked.kind, asked.scope, { ...about, letters: asked.letters })
    const { thing } = asked
    const inner = (one, more = {}) => make(one ?? refuse(), asked.scope, { ...about, by: undefined, deep: deep + 1, ...more })
    const single = hint.replace(/ies$/, 'y').replace(/s$/, '')
    const several = (one) => {
      // Whoever puts a fresh one on a page fills it with blocks of their own.
      if (isSpare && one.name === 'Widget' && nth === null) return inner(one, { hint: single })
      return Array.from({ length: nth === null ? SOME : 1 }, (_, i) => inner(one, { hint: single, nth: i })).join(', ')
    }
    /** Things of which nobody knows more than that the code asks something of them. */
    const isUnknown = ([one]) => {
      if (one && !/^(dynamic|Object)$/.test(one.name)) return false
      if (owner && keysOf(single, owner, isInside).length) return false
      return !one || (Boolean(owner && single) && new RegExp(`\\b${single}(?:s?\\[\\w+\\])?[?!]?\\.(?!toString\\b|hashCode\\b|runtimeType\\b|length\\b|isEmpty\\b|isNotEmpty\\b)[a-z]`).test(owner.unit.code))
    }
    const isFixed = !thing || libraries.host.isFixed(thing.unit.path)
    if (isFixed) switch (kind.name) {
      case 'String': return textFor(about)
      case 'int': return numberFor(about, true)
      case 'double': case 'num': return numberFor(about, false)
      case 'bool': return String(IS_ALLOWED.test(hint))
      case 'Object': case 'dynamic': return anyFor(about, scope)
      case 'void': case 'Null': return 'null'
      case 'Function': return '() {}'
      case 'DateTime': return `DateTime.now().${IS_AHEAD.test(hint) ? 'add' : 'subtract'}(const Duration(days: ${(nth ?? 0) + 1}))`
      case 'Duration': return `const Duration(minutes: ${(nth ?? 0) + 5})`
      case 'Uri': return "Uri.parse('https://example.com')"
      case 'List': case 'Iterable': return isUnknown(kind.args) ? '[]' : `[${several(kind.args[0] ?? ANY)}]`
      case 'Set': return kind.args[0] ? `{${several(kind.args[0])}}` : refuse()
      case 'Map': return mapFor(kind, scope, about)
      case 'Future': return `Future.value(${/^(void|dynamic)?$/.test(kind.args[0]?.name ?? '') ? '' : inner(kind.args[0])})`
      case 'FutureOr': return inner(kind.args[0])
      case 'Enum': return choiceOf(nth)
      case 'Stream': return `Stream.value(${inner(kind.args[0])})`
      case 'Animation': return `${ofFlutter('AlwaysStoppedAnimation')}(${kind.args[0]?.name === 'double' ? '1.0' : inner(kind.args[0])})`
      case 'ValueNotifier': case 'ValueListenable': return `${ofFlutter('ValueNotifier')}(${kind.args[0]?.maybe ? 'null' : inner(kind.args[0])})`
      case 'Widget': case 'StatelessWidget': case 'StatefulWidget': return blockFor(about)
    }
    if (isFixed && Object.hasOwn(VALUES, kind.name)) return VALUES[kind.name](about)
    if (!thing) {
      // A letter stands for any type, and words are as good as anything, if it does not have to be something of a kind.
      const least = isNamed && owner ? leastOf(owner, kind.name) : null
      if (least && !/^(Object|dynamic)$/.test(least.name)) return make({ ...least, maybe: false }, owner.unit, { ...about, letters: null })
      return /^[A-Z]\w?$/.test(kind.name) ? quoted(`Вариант ${(nth ?? 0) + 1}`) : refuse()
    }
    if (thing.sort === 'enum') return thing.values.length ? `${say(thing)}.${nthOf(nth, thing.values)}` : refuse()
    if (thing.sort !== 'class') return refuse()
    // `Palette.of(context)`, and the words of the app.
    if (thing.of && thing.of.name === thing.name) return `${say(thing)}.of(context)${thing.of.maybe ? '!' : ''}`
    const own = { ...about, letters: boundTo(thing, kind.args, { scope, letters }) }
    // Data are full of all that there is to be seen of them, as far as nobody has to dig for it.
    if (!isFixed && !isWidget(thing)) return attempt(() => keptOf(thing, nth)) ?? attempt(() => madeElsewhere(thing, nth, deep)) ?? madeOf(thing, { ...own, isFull: deep <= most })
    return madeOf(thing, own)
  }

  /** One of any choices that the project has. */
  const choiceOf = (nth) => {
    const one = files().flatMap(({ unit }) => [...unit.things.values()]).find(({ sort, name, values }) => sort === 'enum' && !name.startsWith('_') && values.length > 1) ?? drawn('Axis') ?? refuse()
    return `${say(one)}.${nthOf(nth, one.values)}`
  }

  /** What a map has to have is what is asked of it. */
  const mapFor = ({ args: [key = WORD, value = ANY] }, scope, about) => {
    const { hint, nth, deep, owner, isInside } = about
    const mine = /^(String|dynamic|Object)$/.test(key.name) && owner ? keysOf(hint, owner, isInside) : []
    // The code may go by it with a shorter name.
    const keys = mine.length || !owner || isInside || key.name !== 'String' ? mine : [...new Set([...marksOf(owner.unit).asks.values()].flatMap((asked) => [...asked]))]
    if (!keys.length && key === WORD) return '{}'
    const kept = keys.length && /^(dynamic|Object)$/.test(value.name) ? attempt(() => tableWith(keys, hint, nth)) : null
    if (kept) return kept
    const all = keys.length ? keys.map((name) => [quoted(name), name]) : key.name === 'String' ? Array.from({ length: SOME }, (_, i) => [quoted(`Вариант ${i + 1}`), hint]) : Array.from({ length: SOME }, (_, i) => [make(key, scope, { ...about, nth: i, deep: deep + 1 }), hint])
    return `{${all.map(([name, hint], i) => `${name}: ${make(value, scope, { hint, owner, nth: keys.length ? null : i, deep: deep + 1, isInside: true })}`).join(', ')}}`
  }

  const isWidget = (thing) => sortOf(thing) === 'widget'
  /** Whether a thing only is what it is told. What does something by itself nobody makes for a sample. */
  const isPlain = (thing) => {
    if (libraries.host.isFixed(thing.unit.path)) return !/^(Timer|HttpClient|Socket|File|Directory|Process)$/.test(thing.name)
    if (isWidget(thing)) return true
    if (BUSY.test(thing.name) || (listenable && libraries.isKindOf(thing, listenable)) || WAITS.test(sourceOf(thing))) return false
    const parent = libraries.parentOf(thing)
    if (parent && !libraries.host.isFixed(parent.unit.path)) return isPlain(parent)
    return !MAYBE.test(thing.name) || ![thing.parent, ...(thing.also ?? [])].some((kind) => kind && !PLAIN.test(kind.name))
  }
  const sources = new WeakMap()
  /** The code of a class. */
  const sourceOf = (thing) => {
    if (!sources.has(thing)) {
      const { code } = thing.unit
      const start = code.search(new RegExp(`\\b(class|enum)\\s+${thing.name}\\b`))
      const end = code.indexOf('\n}', start)
      sources.set(thing, start < 0 ? '' : code.slice(start, end < 0 ? undefined : end))
    }
    return sources.get(thing)
  }

  /** Whether there is more to see of a widget when it is told this. What it looks like is well as it is, and so is a flag that nobody has set. */
  const isShown = ({ name, kind: own }, owner) => {
    const { kind, thing } = plain({ kind: own, scope: owner.unit })
    if (!kind || /^(key|debugLabel|restorationId|semantic\w*|heroTag)$/i.test(name) || (!isWidget(owner) && RARE.test(name))) return false
    if (kind.makes) return isWidget(owner)
    if (/^(double|num|int)$/.test(kind.name)) return !SIZES.test(name)
    const isFixed = !thing || libraries.host.isFixed(thing.unit.path)
    return isFixed ? SHOWS.test(kind.name) : thing.sort !== 'enum'
  }

  /** A call of one of its constructors, with all that it cannot do without, and with what is given to it. */
  function callOf(thing, way, given = new Map(), { isFull = false, nth = null, deep = 0, types = '', letters = new Map() } = {}) {
    const args = []
    let isCut = false
    const all = libraries.toldBy(thing, way)
    // What is told by now says what a letter stands for.
    for (const { name, kind } of all.toSorted((a, b) => (b.kind?.args.length === 0) - (a.kind?.args.length === 0))) {
      const [inner] = kind?.args ?? []
      const text = given.get(name)
      if (!text || !kind || kind.makes) continue
      if (isLetter(kind, thing) && !letters.has(kind.name)) letters.set(kind.name, { text })
      else if (/^(List|Iterable)$/.test(kind.name) && isLetter(inner, thing) && !letters.has(inner.name)) letters.set(inner.name, { text: `${/^\[/.test(text) || /^[\w.$]+$/.test(text) ? text : `(${text})`}.first` })
    }
    for (const one of all) {
      const isAsked = one.required || (isFull && (one.value === null || (!isSpare && EMPTY.test(one.value))) && isShown(one, thing))
      const text = given.get(one.name) ?? (isAsked ? attempt(() => make({ ...one.kind, maybe: false }, thing.unit, { hint: one.name, nth, owner: thing, letters, deep: deep + 1 })) : null) ?? (one.required ? (one.kind?.maybe ? 'null' : refuse()) : null)
      if (one.named) text !== null && args.push(`${one.name}: ${text}`)
      // What comes after one that is left out cannot be told any more.
      else if (text === null) isCut = true
      else if (!isCut) args.push(text)
    }
    return `${say(thing)}${types}${way && `.${way}`}(${args.join(', ')})`
  }
  /** The constructors that somebody else may ask, the usual one first. Those that read what a server sends are none. */
  const waysOf = (thing) => [...thing.ways.keys()].filter((way) => !/^_|^(from|parse|decode)|Json$|Map$/.test(way)).toSorted((a, b) => (b === '') - (a === ''))
  const making = []
  function madeOf(thing, about) {
    if (making.includes(thing) || !isPlain(thing)) return refuse()
    making.push(thing)
    try {
      const own = thing.isAbstract && ![...thing.ways.values()].some(({ to, isFree }) => to || isFree) ? [] : waysOf(thing)
      for (const way of own) {
        const text = attempt(() => callOf(thing, way, new Map(), about))
        if (text) return text
      }
      if (libraries.host.isFixed(thing.unit.path)) return refuse()
      // One of the kinds that it can be.
      for (const other of heirsOf(thing)) {
        const text = attempt(() => madeOf(other, about))
        if (text) return text
      }
      return refuse()
    } finally {
      making.pop()
    }
  }
  const heirsOf = (goal) => [...new Map(files().map(({ unit }) => [unit.path, libraries.unit(unit.path)])).values()].flatMap((unit) => [...(unit?.things.values() ?? [])].filter((one) => one.sort === 'class' && one !== goal && [one.parent, ...(one.also ?? [])].some((kind) => kind?.name === goal.name) && libraries.isKindOf(one, goal)))

  const sayValue = ({ thing, name, isInside }) => (isInside ? `${say(thing)}.${name}` : say(thing))
  /** Data of the project that have most of the keys. */
  const tableWith = (keys, hint, nth) => {
    const worth = (one) => keys.filter((key) => one.keys.has(key)).length / keys.length + (one.name.toLowerCase().includes(hint.toLowerCase()) ? 0.5 : 0)
    const [best = refuse()] = files().flatMap(({ unit }) => tablesOf(unit)).filter((one) => keys.filter((key) => one.keys.has(key)).length >= keys.length * 0.6).toSorted((a, b) => worth(b) - worth(a))
    return best.count === null ? sayValue(best) : `${sayValue(best)}[${(nth ?? 0) % best.count}]`
  }
  /** What the project keeps of such things for all to see: `final teas = [Tea(…), …]`. */
  const keptOf = (thing, nth) => {
    const word = new RegExp(`\\b${thing.name}\\b`)
    const isIt = (kind, scope) => kind && !kind.makes && libraries.find(scope, kind.name, kind.prefix)?.unit.path === thing.unit.path && kind.name === thing.name
    for (const { unit } of files()) {
      if (!word.test(unit.code)) continue
      for (const one of valuesIn(unit)) {
        const e = bare(valueOf(one.value).node)
        const isMade = (node) => madeIn(node)?.name === thing.name
        if (e?.type === 'List' && e.list.length && (isIt(one.kind?.args?.[0], unit) || isMade(e.list[0]))) return `${sayValue(one)}[${(nth ?? 0) % e.list.length}]`
        if (e?.type === 'Call' && isMade(e)) return sayValue(one)
      }
    }
    return refuse()
  }
  const calls = new Map()
  /** A place where the code makes such a thing and says all of it, as the data for a first try do. */
  const madeElsewhere = (thing, nth, deep) => {
    if (!isPlain(thing) || deep > DEEP - 2) return refuse()
    const key = `${thing.unit.path}#${thing.name}`
    if (!calls.has(key)) {
      const found = []
      for (const file of files()) {
        for (const { index } of file.code.matchAll(new RegExp(`(?<![\\w$.])${thing.name}(?=(\\.\\w+)?\\()`, 'g'))) {
          const way = wayTo(file.ast, { start: index, end: index + thing.name.length })
          const at = way.findLastIndex((node) => node.type === 'Call')
          const made = at > 0 ? madeIn(way[at]) : null
          if (made?.name !== thing.name || !waysOf(thing).includes(made.way) || way.some(({ type }) => type === 'Constructor')) continue
          if (libraries.find(file.unit, thing.name, made.prefix)?.unit.path !== thing.unit.path) continue
          const place = { code: file.code, scope: file.unit, way: way.slice(0, at) }
          const all = made.call.args.list
          const sure = all.filter(({ value }) => isSaid(value) && attempt(() => whole(bare(value), place, DEEP)) !== null).length
          if (all.length && sure >= all.length / 2) found.push({ made, place, sure: sure / all.length })
          if (found.length > 12) break
        }
      }
      calls.set(key, found.toSorted((a, b) => b.sure - a.sure).slice(0, SOME))
    }
    const all = calls.get(key)
    if (!all.length) return refuse()
    const { made, place } = nthOf(nth, all)
    return madeLike(thing, made, place, deep + 1)
  }

  return {
    make, copy,
    /** The code that makes a thing. With `isLeast` nothing in it is told more than it has to be. @param {Thing} thing @param {string} way @param {Map<string, string>} [given] */
    callOf(thing, way, given, { isLeast = false, ...more } = {}) {
      most = isLeast ? 0 : FULL
      try {
        return callOf(thing, way, given, more)
      } finally {
        most = FULL
      }
    },
    /** How much nobody has said of what has been made by now. */
    guessed: () => guesses,
    /**
     * What a widget is told where it stands in the code.
     * @param {object} element @param {{ code: string, unit: object }} mod
     * @returns {{ way: string, given: Map<string, string>, sure: number, types?: string, letters?: Map<string, object> }} `sure` is how much of it the code says itself
     */
    toldAt(element, mod) {
      const made = madeIn(element.node)
      const { thing } = element
      const at = { code: mod.code, scope: mod.unit, way: element.way }
      const given = new Map()
      const { types, letters } = attempt(() => typesOf(made.call, thing, at, 0)) ?? {}
      let [n, sure] = [0, 0]
      const places = made.call.args.list.filter(({ name }) => !name)
      for (const one of libraries.toldBy(thing, made.way)) {
        const arg = one.named ? made.call.args.list.find(({ name }) => name === one.name) : places[n++]
        if (!arg || one.name === 'key') continue
        const before = guesses
        const text = attempt(() => toldLike(one, arg.value, at, thing, 0, letters))
        if (text === null) continue
        given.set(one.name, text)
        if (guesses === before) sure++
      }
      return { way: made.way, given, sure, types, letters }
    },
  }
}
