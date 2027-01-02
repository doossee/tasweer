// Spells out in Dart what the page tells of a value, so that the code has it there and need not ask anybody.
import { EditError, LACKS } from '../errors.js'
import { step } from '../layout.js'
import { iconsOf } from './icons.js'
import { stringOf } from './imports.js'
import { keptIn, OF_FLUTTER, setBy } from './libraries.js'
import { librariesNow, plainOf } from './module.js'
import { indented } from './rows.js'
import { bare, chosenIn, colorIn, colorOf, madeIn, placesOf, solid, valueOf } from './values.js'

/**
 * What the page tells of a value. Plain ones are themselves, and nothing can be said of `other`.
 * @typedef {string | number | boolean | null | Told[] | { is: 'thing', of: string, has: Record<string, Told> } | { is: 'one', of: string, name: string } | { is: 'color' | 'time', of: number } | { is: 'date' | 'uri', of: string } |
 *   { is: 'state', of: Told } | { is: 'map', of: [Told, Told][] } | { is: 'set', of: Told[] } | { is: 'act' | 'live' | 'other' } | Seen} Told a `thing` is of the class `of` and `has` this in its fields, where what is nothing is left out. `one` is a choice of an
 *   enum, a `color` the number that `Color(…)` takes, a `time` so many microseconds, a `state` what a button has when nothing is done to it, `act` a function, and `live` what goes on doing something: a controller, a stream
 */
/**
 * A widget, or a piece of a text. `id` is null where no code of the project makes it, or only for the sake of the one in it, and `built` are those that it shows without having been told them.
 * @typedef {{ is: 'widget', id: string | null, of: string, has: Record<string, Told>, built?: Seen[] }} Seen
 */
/** @typedef {{ kind: import('./libraries.js').Kind | null, scope: object, thing: import('./libraries.js').Thing | null }} Asked the type that is asked for, the file that says so, and what has that name there */

export const refuse = () => {
  throw new EditError(LACKS)
}
/** What something comes to, or null where that cannot be said. */
export function attempt(say) {
  try {
    return say()
  } catch (error) {
    if (error instanceof EditError) return null
    throw error
  }
}

/** A value that is wider goes on in the next lines. */
const WIDE = 80
/** So many values may be in one another. */
const DEEP = 12
export const isThing = (told) => told?.is === 'thing' || told?.is === 'widget'
const isSame = (a, b) => Boolean(a && b) && a.name === b.name && a.unit.path === b.unit.path

export const isLike = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** The types that take a plain value as it is written. Any other makes something of its own out of it, `Float64List` or `extension type Money(int value)`. */
const TAKES = { string: /^(String|Pattern|Comparable)$/, number: /^(num|int|double|Comparable)$/, boolean: /^bool$/, list: /^(List|Iterable)$/, set: /^(Set|Iterable)$/, map: /^Map$/ }
/** @param {Asked} asked */
export const takes = ({ kind, thing }, told) => !kind || !thing || /^(Object|dynamic)$/.test(kind.name) || (TAKES[Array.isArray(told) ? 'list' : (told?.is ?? typeof told)]?.test(kind.name) ?? true)

/** What both ends of a size come to where they are the same: `BoxConstraints.tightFor(width: 40)`. */
const fixedIn = (name) => ({ constraints }) => (constraints && isLike(constraints.has?.[`min${name}`], constraints.has?.[`max${name}`]) ? constraints.has?.[`max${name}`] : null)
/** Somewhere a picture may be behind a wish for its size. */
const pictureIn = (picture) => (picture?.has?.imageProvider ? pictureIn(picture.has.imageProvider) : picture)
const evenIn = ({ topLeft, topRight, bottomLeft, bottomRight }) => (new Set([topLeft, topRight, bottomLeft, bottomRight].flatMap((one) => [one?.has?.x, one?.has?.y])).size === 1 ? topLeft?.has?.x : undefined)
/** What a library of fonts calls the letters that it brings when it is asked for them. Nobody else can ask for them by that name. */
const isBrought = (family) => /_(regular|italic|\d00(italic)?)$/.test(family)
/** A button with an icon keeps both in one. */
const isIconed = (child) => /WithIconChild$/.test(child?.of)
/** Where some things of Flutter and of well-known packages have what they are told, since they make something else of it. */
const KEPT = {
  ...Object.fromEntries(['Container', 'AnimatedContainer'].flatMap((name) => [[`${name}.width`, fixedIn('Width')], [`${name}.height`, fixedIn('Height')]])),
  ...Object.fromEntries(['AnimatedContainer', 'Ink'].map((name) => [`${name}.color`, ({ decoration }) => decoration?.has?.color])),
  ...Object.fromEntries(['color', 'width', 'style', 'strokeAlign'].map((name) => [`Border.all.${name}`, ({ top }) => top?.has?.[name]])),
  ...Object.fromEntries(['TextButton.icon', 'ElevatedButton.icon', 'OutlinedButton.icon', 'FilledButton.icon', 'FilledButton.tonalIcon'].flatMap((name) => [
    [`${name}.label`, ({ child }) => (isIconed(child) ? child.has.label : child)], [`${name}.icon`, ({ child }) => (isIconed(child) ? child.has.icon : null)],
  ])),
  'Image.network.src': ({ image }) => pictureIn(image)?.has?.url, 'Image.asset.name': ({ image }) => pictureIn(image)?.has?.assetName,
  'SvgPicture.network.url': ({ bytesLoader }) => bytesLoader?.has?.url, 'SvgPicture.asset.assetName': ({ bytesLoader }) => bytesLoader?.has?.assetName,
  'Badge.count.count': ({ label }) => (/^\d+$/.test(label?.has?.data) ? Number(label.has.data) : undefined),
  ...Object.fromEntries(['blur.sigmaX', 'blur.sigmaY', 'dilate.radiusX', 'dilate.radiusY', 'erode.radiusX', 'erode.radiusY', 'matrix.filterQuality', 'compose.outer', 'compose.inner'].map((name) => [`ImageFilter.${name}`, (has) => has[name.split('.')[1]]])),
  'ImageFilter.blur.tileMode': ({ tileMode }) => tileMode ?? null, 'ImageFilter.matrix.matrix4': ({ matrix }) => matrix,
  'BorderRadius.circular.radius': evenIn, 'TextStyle.fontFamily': ({ fontFamily }) => (isBrought(fontFamily) ? undefined : fontFamily ?? null), 'TextStyle.package': () => null,
}

/** What lives on and shows one value, and what only has that value: nobody changes it in the copy. */
const STILL = { Animation: 'AlwaysStoppedAnimation', ValueNotifier: 'ValueNotifier', ValueListenable: 'ValueNotifier' }

/**
 * @param {object} mod the file that the values are written into
 * @param {object} [known]
 * @param {Record<string, string>} [known.colors] the constants of the project that are colours, by their names
 * @param {() => import('./libraries.js').Thing[]} [known.sets] the sets of icons that the project uses
 * @param {(seen: Seen, asked: Asked) => string} [known.widget] the code of a widget that is among the values
 */
export function speller(mod, { colors = {}, sets = () => [], widget = refuse } = {}) {
  const { libraries, homes } = librariesNow()
  const unit = step(mod.code)
  const own = (way = []) => ({ code: mod.code, libraries, scope: mod.unit, way, abroad: (name) => abroad(name) })
  /** Where a constant of a class is written. */
  const within = (thing, code) => ({ code, libraries, scope: thing.unit, home: thing.fixed ? thing : null, way: [], abroad: () => null })

  const abroad = (name) => {
    const uri = homes?.(name)
    return uri ? libraries.named(libraries.host.resolve(uri), name) : null
  }
  /** What goes by a name in this file, or would if the file asked for it. */
  const reachable = (name) => libraries.find(mod.unit, name) ?? abroad(name)
  /** How this file says a name. One that it does not know yet gets its import with the edit. */
  const nameOf = (thing) => {
    const { name } = thing
    const known = libraries.find(mod.unit, name)
    if (known) return isSame(known, thing) ? name : refuse()
    const head = libraries.headOf(mod.unit)
    const line = head.imports.find(({ as }) => as && isSame(libraries.gives(head, name, as)?.thing, thing))
    return line ? `${line.as}.${name}` : isSame(abroad(name), thing) ? name : refuse()
  }

  /** The type that is asked for, behind the names that only stand for others: `VoidCallback` is a function. @returns {Asked} */
  const askedFor = (kind, scope = mod.unit, deep = 0) => {
    const thing = kind && !kind.makes ? libraries.find(scope, kind.name, kind.prefix) : null
    if (thing?.sort !== 'type' || !thing.kind || deep > DEEP) return { kind, scope, thing }
    return askedFor({ ...thing.kind, maybe: kind.maybe || thing.kind.maybe }, thing.unit, deep + 1)
  }
  /** The class of a thing by its name, as the place for it knows it. */
  const classBy = (name, { thing, scope }) =>
    [thing, thing && libraries.find(thing.unit, name), libraries.find(scope, name), reachable(name)].find((one) => one?.name === name && /^(class|enum)$/.test(one.sort)) ?? null

  /**
   * What a thing has of what one of its constructors is told.
   * @param {Record<string, Told>} has
   * @returns {{ value: Told, names: string[] } | null} the fields that have it, or null where nobody can tell
   */
  const keptFor = (thing, way, told, has) => {
    const names = libraries.fieldsFor(thing, told)
    if (names.length) return names.every((name) => isLike(has[name] ?? null, has[names[0]] ?? null)) ? { value: has[names[0]] ?? null, names } : null
    if (!libraries.host.isFixed(thing.unit.path)) return null
    const find = KEPT[[thing.name, way, told.name].filter(Boolean).join('.')]
    if (!find && !OF_FLUTTER.test(thing.unit.path)) return null
    // Flutter calls a thing the same wherever it is: what `GridView.count` is told of its columns, its `gridDelegate` has.
    const holders = [has, ...Object.values(has).flatMap((one) => (isThing(one) ? one.has : []))].filter((one) => Object.hasOwn(one, told.name))
    const value = find ? find(has) : holders[0] === has || holders.length === 1 ? holders[0][told.name] : undefined
    return value === undefined ? null : { value, names: [] }
  }

  /**
   * Whether a piece of code comes to just what is told.
   * @param {object} at where the piece stands
   * @returns {boolean | undefined} undefined when only the app knows
   */
  const says = (node, at, told, deep = 0) => {
    const e = bare(node)
    if (!e || deep > DEEP || /^(live|other)$/.test(told?.is)) return undefined
    const plain = plainOf(at.code, e)
    if (plain !== undefined) return plain === told
    const inner = (one, value, place = at) => says(one, place, value, deep + 1)
    const all = (answers) => (answers.includes(false) ? false : answers.includes(undefined) ? undefined : true)
    const isPlain = (list) => !list.some((one) => /^(Spread|IfElement|ForElement|Maybe)$/.test(one.type))
    switch (e.type) {
      case 'Null': return told === null
      case 'Function': return told?.is === 'act'
      case 'List': return !Array.isArray(told) ? false : !isPlain(e.list) ? undefined : e.list.length === told.length && all(e.list.map((one, i) => inner(one, told[i])))
      case 'Table':
        if (!/^(map|set)$/.test(told?.is)) return false
        if (!isPlain(e.list)) return undefined
        return e.list.length === told.of.length && all(e.list.map((one, i) => (told.is === 'set' ? inner(one, told.of[i]) : one.type === 'Entry' && all([inner(one.key, told.of[i][0]), inner(one.value, told.of[i][1])]))))
    }
    if (told?.is === 'color') {
      const color = colorOf(e, at, null)
      const css = color === 'transparent' ? '#00000000' : color?.startsWith('[#') ? color.slice(1, -1) : color && /\.\w+$/.test(color) && !color.includes('/') ? solid(color, at) : null
      return css ? numberIn(css) === told.of : undefined
    }
    const name = chosenIn(e)
    if (told?.is === 'one') {
      if (!name) return undefined
      const home = e.type === 'Member' ? bare(e.value) : null
      return home && home.type === 'Name' && home.name !== told.of ? undefined : told.name === name
    }
    if (e.type === 'Name' || e.type === 'Member') {
      const found = constantOf(e, at)
      return found ? inner(valueOf(found.value).node, told, within(found.thing, valueOf(found.value).code)) : undefined
    }
    const made = madeIn(e)
    const thing = made?.name ? libraries.find(at.scope, made.name, made.prefix) : null
    if (!thing?.ways?.has(made.way)) return e.type === 'Call' && isStyled(e, at.scope) && !fitsStyled(e, told, inner) ? false : undefined
    if (told?.is === 'time' && made.name === 'Duration') return timeOf(made.call, at) === told.of
    if (!isThing(told)) return told === null || typeof told !== 'object' || /^(one|act)$/.test(told.is) ? false : undefined
    const end = libraries.madeBy(thing, made.way)
    if (!end || end.name !== told.of) return end ? false : undefined
    let nth = 0
    const args = new Map(made.call.args.list.map((arg) => [arg.name ?? nth++, arg.value]))
    const places = thing.ways.get(made.way).told.filter((one) => !one.named)
    const answers = libraries.toldBy(thing, made.way).map((one) => {
      const kept = keptFor(thing, made.way, one, told.has)
      const arg = args.get(one.named ? one.name : places.findIndex((place) => place.name === one.name))
      if (!kept) return undefined
      if (arg) return inner(arg, kept.value)
      return one.value ? inner(valueOf(one.value).node, kept.value, within(thing, valueOf(one.value).code)) : kept.value === null
    })
    return all(answers)
  }
  /** Whether a call gives a thing with what it is told, each by the name that the thing has for it: `style.copyWith(color: …)`, `TextButton.styleFrom(…)`, `GoogleFonts.inter(…)`. */
  const isStyled = ({ callee }, scope = mod.unit) => {
    const home = callee.type === 'Member' && bare(callee.value).type === 'Name' ? libraries.find(scope, bare(callee.value).name) : null
    return callee.type === 'Member' && (/^(copyWith|styleFrom)$/.test(callee.name) || Boolean(home && libraries.styleBy(home, callee.name)))
  }
  const atRest = (told) => (told?.is === 'state' ? told.of : told)
  /** Whether a thing has all that such a call says. The rest of it may be anything. */
  const fitsStyled = ({ args }, told, inner) => {
    const thing = isThing(told) ? reachable(told.of) : null
    if (!thing || !libraries.host.isFixed(thing.unit.path)) return true
    return args.list.every(({ name, value }) => !name || bare(value).type === 'Null' || !(name in told.has || libraries.fieldOf(thing, name)) || inner(value, atRest(told.has[name]) ?? null) !== false)
  }
  /** A constant that a class has for everybody, or a file. */
  const constantOf = (e, at) => {
    if (e.type === 'Name') {
      const own = at.home?.fixed?.get(e.name)
      const thing = own ? null : libraries.find(at.scope, e.name)
      return own?.value ? { value: own.value, thing: at.home } : thing?.sort === 'value' && thing.value ? { value: thing.value, thing } : null
    }
    const home = bare(e.value)
    const thing = home.type === 'Name' ? libraries.find(at.scope, home.name) : home.type === 'Member' && bare(home.value).type === 'Name' ? libraries.find(at.scope, home.name, bare(home.value).name) : null
    const value = thing?.fixed?.get(e.name)?.value
    return value ? { value, thing } : null
  }

  /** Several things between brackets, each on a line of its own where they are too many for one. */
  const row = (parts, [open, close]) => {
    const line = `${open}${parts.join(', ')}${close}`
    return line.length <= WIDE && !line.includes('\n') ? line : `${open}\n${parts.map((part) => `${unit}${indented(part, unit)},\n`).join('')}${close}`
  }

  let palette
  /** The colours that Flutter has names for. */
  const ofFlutter = () => (palette ??= [...(reachable('Colors')?.fixed ?? [])].map(([name, { kind }]) => ({ text: `${nameOf(reachable('Colors'))}.${name}`, kind: kind?.name, argb: numberIn(solid(`Colors.${name}`, own())) })))
  const colorText = (argb, asked) => {
    // A colour with shades is another thing than its first one.
    if (asked.thing && !/^(Color|Object)$/.test(asked.thing.name)) return ofFlutter().find((one) => one.kind === asked.kind.name && one.argb === argb)?.text ?? refuse()
    for (const [name] of Object.entries(colors).filter(([name, css]) => /^[A-Z]\w*\.[a-z]\w*$/.test(name) && numberIn(css) === argb)) {
      const [home, key] = name.split('.')
      const thing = reachable(home)
      const text = thing?.fixed?.has(key) && attempt(() => `${nameOf(thing)}.${key}`)
      if (text) return text
    }
    const text = libraries.find(mod.unit, 'Colors') && attempt(ofFlutter)?.find((one) => one.argb === argb)?.text
    if (text) return text
    const hex = (argb >>> 0).toString(16).padStart(8, '0')
    return reachable('Color') ? colorIn(`[#${hex.slice(2)}${hex.startsWith('ff') ? '' : hex.slice(0, 2)}]`, own()).text : refuse()
  }

  /** An icon by the name that its set has for it. */
  const iconText = ({ codePoint, fontFamily, fontPackage }) => {
    const family = fontPackage ? `packages/${fontPackage}/${fontFamily}` : fontFamily
    for (const thing of new Set([reachable('Icons'), ...sets()])) {
      const [name] = thing ? [...iconsOf(thing, libraries)].find(([, icon]) => icon.code === codePoint && icon.family === family) ?? [] : []
      const text = name && thing.fixed?.has(name) && attempt(() => `${nameOf(thing)}.${name}`)
      if (text) return text
    }
    return null
  }

  /** One of the constants that the class of a thing has for everybody: `EdgeInsets.zero`, `FontWeight.w600`. */
  const constantText = (told, asked) => {
    const thing = classBy(told.of, asked)
    const homes = [thing, ...(asked.thing?.name === 'Curve' ? [reachable('Curves')] : [])].filter((one) => one?.fixed)
    for (const home of homes) {
      const [name] = [...home.fixed].find(([name, { value }]) => value && !name.startsWith('_') && says(valueOf(value).node, within(home, valueOf(value).code), told)) ?? []
      const text = name && attempt(() => `${nameOf(home)}.${name}`)
      if (text) return text
    }
    return null
  }

  /** The fields of a thing by their names, those of the classes before as well. */
  const fieldsIn = (thing, found = new Map(), deep = 0) => {
    if (!thing || thing.sort !== 'class' || deep > DEEP) return found
    for (const field of keptIn(thing)) if (!found.has(field.name)) found.set(field.name, { ...field, thing })
    for (const kind of [thing.parent, ...(thing.also ?? [])]) if (kind) fieldsIn(libraries.find(thing.unit, kind.name, kind.prefix), found, deep + 1)
    return found
  }
  /**
   * A call of a constructor that makes just this thing.
   * @returns {{ text: string, size: number } | null} null where it cannot say all of it. `size` is how much it is told
   */
  const callOf = ({ thing, way, end }, has, deep) => {
    const left = new Set(Object.keys(has))
    const args = []
    for (const one of libraries.toldBy(thing, way)) {
      if (/^(key|debugLabel)$/.test(one.name)) {
        left.delete(one.name)
        continue
      }
      const kept = keptFor(thing, way, one, has)
      if (!kept && one.required) return null
      if (!kept) continue
      for (const name of kept.names) left.delete(name)
      if (!kept.names.length) left.delete(one.name)
      const isUsual = !one.required && (one.value ? says(valueOf(one.value).node, within(thing, valueOf(one.value).code), kept.value) === true : kept.value === null)
      args.push({ one, isUsual, say: () => spell(kept.value, one.kind, thing.unit, deep + 1) })
    }
    // What stands by its place cannot be left out before others.
    const last = args.findLastIndex(({ one, isUsual }) => !one.named && !isUsual)
    const said = args.filter(({ one, isUsual }, i) => !isUsual || (!one.named && i < last)).map(({ one, say }) => (one.named ? `${one.name}: ${say()}` : say()))
    const fields = fieldsIn(end)
    const set = setBy(thing, way)
    /** Whether a new one has the same there by itself. */
    const isSet = (text, home, name) => Boolean(text) && says(valueOf(text).node, within(home, valueOf(text).code), has[name] ?? null) === true
    const more = []
    for (const [name, field] of fields) if (field.value && !field.isLate && !(name in has) && !OF_FLUTTER.test(field.thing.unit.path) && !args.some(({ one }) => libraries.fieldsFor(thing, one).includes(name)) && says(valueOf(field.value).node, within(field.thing, valueOf(field.value).code), null) !== true) left.add(name)
    for (const name of left) {
      const field = fields.get(name)
      if ((field?.isLate && field.value) || isSet(field?.value, field?.thing, name) || isSet(set.get(name), thing, name)) continue
      // What is no part of any constructor is given to the thing afterwards: `Note()..title = 'Чай'`.
      if (!field || field.isFinal || name.startsWith('_')) return null
      more.push(`..${name} = ${spell(has[name] ?? null, libraries.fieldOf(field.thing, name), field.thing.unit, deep + 1)}`)
    }
    return { text: `${nameOf(thing)}${way && `.${way}`}${row(said, '()')}${more.join('')}`, size: said.length + more.length * 2 }
  }
  const thingText = (told, asked, deep) => {
    const { of, has } = told
    const icon = of === 'IconData' || /Icon/.test(asked.kind?.name ?? '') ? typeof has.codePoint === 'number' && iconText(has) : null
    if (icon) return icon
    const constant = constantText(told, asked)
    if (constant) return constant
    const own = classBy(of, asked)
    const isHidden = (name) => name.startsWith('_')
    const isNear = (thing) => libraries.libraryOf(mod.unit).some(({ path }) => path === thing.unit.path)
    // For a class that only its file knows another one may stand, `factory Note(…) = _Note;`, and that is the one to ask.
    const homes = new Set([own, asked.thing, ...(own && isHidden(of) ? own.unit.things.values() : [])].filter((one) => one?.sort === 'class'))
    const callsOf = (thing) => [...thing.ways.keys()].flatMap((way) => {
      const end = libraries.madeBy(thing, way)
      return end?.name !== of || (end === thing && thing.isAbstract) || (isHidden(way) && !isNear(thing)) ? [] : attempt(() => callOf({ thing, way, end }, has, deep)) ?? []
    })
    const [seen, hidden] = [false, true].map((is) => [...homes].filter(({ name }) => isHidden(name) === is).flatMap(callsOf))
    const calls = seen.length ? seen : hidden
    if (!calls.length) return refuse()
    return calls.reduce((best, one) => (one.size < best.size || (one.size === best.size && one.text.length < best.text.length) ? one : best)).text
  }

  const oneText = ({ of, name }, asked) => {
    if (of === 'double') return `double.${name}`
    const thing = classBy(of, asked)
    return thing?.sort === 'enum' && thing.values.includes(name) ? `${nameOf(thing)}.${name}` : refuse()
  }
  const stillText = ({ has }, { kind, thing, scope }, deep) => {
    const name = thing && libraries.host.isFixed(thing.unit.path) && Object.hasOwn(has ?? {}, 'value') ? STILL[thing.name] : null
    const made = name ? reachable(name) : null
    const { value } = has ?? {}
    return made ? `${nameOf(made)}(${spell(typeof value === 'number' ? Number(value.toFixed(3)) : value, kind.args?.[0], scope, deep + 1)})` : refuse()
  }
  /** A new one of what somebody has to be told, and what has no say in how that looks: `FocusNode()`. */
  const fresh = ({ thing }) => {
    const isPlain = thing?.sort === 'class' && !thing.isAbstract && thing.ways.has('') && libraries.host.isFixed(thing.unit.path)
    return isPlain && !libraries.toldBy(thing, '').some(({ required }) => required) ? `${nameOf(thing)}()` : refuse()
  }
  /** A call of a constructor that this file may not have asked for yet. */
  const made = (name, parts) => `${nameOf(reachable(name) ?? refuse())}${row(parts, '()')}`
  /** What a function is told, where its code does not name it. */
  const headOf = ({ takes }) => (takes.some(({ name }) => name !== null) ? refuse() : `(${takes.map((_, i) => '_'.repeat(i + 1)).join(', ')})`)
  /** A function that does nothing, of the type that is asked for. `params` is how the code names what it is told. */
  const idle = ({ kind }, params = null) => {
    // `final Function onTap;` tells nothing more of it.
    if (kind?.name === 'Function' && !kind.makes) return `${params ?? '()'} {}`
    const head = params ?? headOf(kind?.makes ? kind : refuse())
    const isLater = /^Future(Or)?$/.test(kind.name)
    const { name, maybe } = (isLater ? kind.args[0] : { ...kind, maybe: kind.gives }) ?? { name: 'void' }
    if (/^(void|dynamic)$/.test(name)) return `${head} ${isLater ? 'async ' : ''}{}`
    if (maybe) return `${head} ${isLater ? 'async ' : ''}=> null`
    // Who waits for an answer hears that nothing has come of it.
    return isLater && name === 'bool' ? `${head} async => false` : refuse()
  }

  /** @param {Told} told @returns {string} the code of a value for a place that asks for such a type */
  const spell = (told, kind = null, scope = mod.unit, deep = 0) => {
    if (told === undefined || deep > DEEP) return refuse()
    const asked = askedFor(kind, scope)
    if (told === null) return asked.kind && !asked.kind.maybe && asked.thing ? refuse() : 'null'
    if (!takes(asked, told)) return refuse()
    if (typeof told === 'string') return stringOf(told, mod.code)
    if (typeof told !== 'object') return String(told)
    const [first, second] = asked.kind?.args ?? []
    const inner = (one, kind) => spell(one, kind, asked.scope, deep + 1)
    if (Array.isArray(told)) return row(told.map((one) => inner(one, first)), '[]')
    switch (told.is) {
      case 'widget': return widget(told, asked)
      case 'thing': return thingText(told, asked, deep)
      case 'one': return oneText(told, asked)
      case 'color': return colorText(told.of, asked)
      case 'time': return durationIn(told.of)
      case 'date': return dateIn(told.of)
      case 'uri': return `Uri.parse(${stringOf(told.of, mod.code)})`
      case 'state': return `${reachable('WidgetStatePropertyAll') ? nameOf(reachable('WidgetStatePropertyAll')) : refuse()}(${inner(told.of, first)})`
      case 'map': return row(told.of.map(([key, value]) => `${inner(key, first)}: ${inner(value, second)}`), '{}')
      case 'set': return told.of.length || asked.kind?.name === 'Set' ? row(told.of.map((one) => inner(one, first)), '{}') : refuse()
      case 'act': return idle(asked)
      case 'live': return stillText(told, asked, deep)
    }
    return refuse()
  }

  return { spell, anew: (told) => thingText(told, askedFor(null), 0), says: (node, way, told) => says(node, own(way), told), askedFor, keptFor, isStyled, atRest, headOf, idle, row, fresh, made }
}

/** `#RRGGBB` or `#RRGGBBAA` as the number that Flutter has for it. */
const numberIn = (css) => (css ? parseInt((css.slice(7) || 'FF') + css.slice(1, 7), 16) : null)

const PARTS = { days: 86400e6, hours: 3600e6, minutes: 60e6, seconds: 1e6, milliseconds: 1e3, microseconds: 1 }
const timeOf = (call, { code }) => (placesOf(call).length ? undefined : call.args.list.reduce((n, { name, value }) => n + PARTS[name] * plainOf(code, value), 0))
function durationIn(time) {
  if (!time) return 'Duration.zero'
  const [name, size] = Object.entries(PARTS).find(([, size]) => time % size === 0)
  return `Duration(${name}: ${time / size})`
}
/** `2026-12-31T10:30:00.000`, and with a Z at the end one that is the same all over the world. */
function dateIn(text) {
  const [, ...parts] = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d{3})(\d{3})?)?(Z?)$/.exec(text) ?? []
  if (!parts.length) return refuse()
  const isSame = parts.pop() === 'Z'
  const all = parts.map((part) => Number(part ?? 0))
  while (all.length > 3 && !all.at(-1)) all.pop()
  return `DateTime${isSame ? '.utc' : ''}(${all.join(', ')})`
}
