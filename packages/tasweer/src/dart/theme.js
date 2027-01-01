// The colours of a whole app: those of its theme, light and dark, and those that its code has names for, each with the place where it is written.
// A theme may be made in many ways: at the app itself, in a class, by a function that is told whether it is dark. The code is followed from the app to there.
import { children } from '../nodes.js'
import { colorName } from '../classes.js'
import { holdsAt } from './holds.js'
import { askedAs, comesTo, madeBy } from './names.js'
import { aroundOf, nodeAt, SEED, wayTo } from './paths.js'
import { argOf, bare, BESIDE_SCHEME, colorOf, isRole, madeIn, numberOf, placesOf, solid } from './values.js'

/**
 * A piece of code and where it is.
 * @typedef {{ node: object, way: object[], mod: object, told: Map<string, Spot>, own: Map<string, Spot> }} Spot `way` is all that stands around it, `told` what the function around it is told where it is called, and `own` what the thing is made with that it is a part of
 * @typedef {'light' | 'dark'} Mode
 * @typedef {{ color: string, spot: Spot, of?: string }} Paint a colour in CSS and the place where it is written. `of` is the name of the constant that has it there
 * @typedef {{ kind: 'theme' | 'cupertino' | 'scheme' | 'added', home?: string, spot: Spot, lines: [name: string, spot: Spot][] }} Table a thing that is told colours by their names. `spot` is the call that makes it
 */

const NOTHING = new Map()
/** So many names may lead from one to another. */
const DEEP = 24
/** What is told colours of the theme, by the class. */
const KINDS = { ThemeData: 'theme', CupertinoThemeData: 'cupertino', ColorScheme: 'scheme', FlexSchemeColor: 'scheme' }
/** The other way round, for a call that leaves it out: `.fromSeed(…)`. */
const NAMES = { theme: 'ThemeData', cupertino: 'CupertinoThemeData', scheme: 'ColorScheme' }
/** What a theme is told beside its colours. */
const BESIDE = /^(brightness|useMaterial3|colorScheme|primarySwatch|extensions|cupertinoOverrideTheme|visualDensity|platform|fontFamily|typography|splashFactory|applyElevationOverlayColor|contrastLevel|dynamicSchemeVariant)$/
const FUNCTIONS = new Set(['Function', 'Method', 'NamedFunction', 'Getter'])
/** A thing of these types has shades, and no other colour can take its place. */
const SHADED = /^Material(Accent)?Color$/

/** Whether a call makes a theme that others are made of. */
const isTheme = (node) => {
  const made = madeIn(node)
  return Boolean(made) && [null, 'ThemeData'].includes(made.name) && ['', 'light', 'dark', 'fallback'].includes(made.way)
}
const isPrivate = (name) => !name || name.startsWith('_')
/** Whether a name says that something is light or dark: `darkTheme`, `isDark`, `AppTheme.light`. */
const modeIn = (name) => (/dark|night/i.test(name) ? 'dark' : /light|day(?!s)/i.test(name) ? 'light' : null)

/** Everything that the code of an app says of its colours. */
class Eye {
  /** @param {{ mods: object[], libraries: import('./libraries.js').Libraries, root: string, main: string | null }} app the files of the project as they are now, and the one that it starts from */
  constructor({ mods, libraries, root, main }) {
    this.libraries = libraries
    this.byPath = new Map(mods.map((mod) => [`${root}/${mod.file}`, mod]))
    this.mods = this.inOrder(mods, main)
    /** The names that are being followed right now. */
    this.asking = new Set()
    /** The constants of the project that are colours, by the node of the value. */
    this.byNode = new Map()
    /** @type {Map<string, { name: string, spot: Spot }>} */
    this.constants = new Map()
    for (const mod of this.mods) this.meet(mod)
  }
  /** The files the way they are come to from the first one. A project may have several apps, and the one that starts is the nearest. */
  inOrder(mods, main) {
    const found = new Set(mods.filter(({ file }) => file === main))
    for (const { unit } of found) {
      for (const uri of [...unit.imports.map((line) => line.uri), ...unit.exports.map((line) => line.uri), ...unit.parts]) {
        const next = this.byPath.get(this.libraries.where(uri, unit.path))
        if (next) found.add(next)
      }
    }
    return [...found, ...mods.filter((mod) => !found.has(mod))]
  }
  /** Whether a class is a widget: what it has for itself is not for the whole app. */
  isWidget(mod, name) {
    return Boolean(this.libraries.sortOf(this.libraries.find(mod.unit, name)))
  }
  meet(mod) {
    const top = { mod, told: NOTHING, own: NOTHING }
    const head = this.libraries.host.headOf(mod.unit.path)
    const add = (name, kind, node, way) => {
      if (!node || (kind && kind.name !== 'Color') || this.constants.has(name)) return
      const found = { name, spot: { ...top, node, way } }
      this.constants.set(name, found)
      this.byNode.set(bare(node), found)
    }
    for (const line of mod.ast.list) {
      const way = [mod.ast, line]
      if (line.type === 'Field') for (const made of line.list) isPrivate(made.name) || add(`${head}.${made.name}`, line.of, made.value, [...way, made])
      if (line.type !== 'Class' || isPrivate(line.name) || this.isWidget(mod, line.name)) continue
      for (const m of line.list) {
        if (!m.words?.has('static')) continue
        if (m.type === 'Field') for (const made of m.list) isPrivate(made.name) || add(`${line.name}.${made.name}`, m.of, made.value, [...way, m, made])
        if (m.type === 'Getter' && !isPrivate(m.name)) add(`${line.name}.${m.name}`, m.returns, comesTo(m.body), [...way, m])
      }
    }
  }

  /** What stands around a spot, for those who read values. */
  placeOf({ mod, way }) {
    return { code: mod.code, scope: mod.unit, libraries: this.libraries, way }
  }
  /** A part of what is at a spot. @returns {Spot} */
  part(spot, node) {
    return { ...spot, node, way: [...spot.way, spot.node] }
  }
  modOf(thing) {
    return (thing && this.byPath.get(thing.unit.path)) ?? null
  }

  /**
   * What a name stands for: values, or a function or a class that the project has.
   * @param {Mode | null} [mode]
   * @returns {Spot[]}
   */
  named(name, spot, mode) {
    for (let i = spot.way.length - 1; i >= 0; i--) {
      const home = spot.way[i]
      if (!madeBy(home).has(name)) continue
      const at = { ...spot, way: spot.way.slice(0, i + 1) }
      if (home.type === 'File') return this.atTop(at, name)
      if (home.type === 'Class') return this.inClass(at, name)
      if (home.type === 'Block' || home.type === 'CaseLines') return this.inBlock(at, home, name, spot, mode)
      const param = home.params?.list.find((p) => p.name === name)
      if (!param) return []
      return at.told.has(name) ? [at.told.get(name)] : param.value ? [{ ...at, node: param.value }] : []
    }
    const thing = this.libraries.find(spot.mod.unit, name)
    const mod = this.modOf(thing)
    return mod ? this.atTop({ mod, way: [mod.ast] }, name) : []
  }
  atTop({ mod, way }, name) {
    const at = { mod, way, told: NOTHING, own: NOTHING }
    for (const line of mod.ast.list) {
      if (line.type === 'Field') {
        const made = line.list.find((one) => one.name === name)
        if (made) return made.value ? [{ ...at, node: made.value, way: [...way, line, made] }] : []
      } else if (line.name === name) return [{ ...at, node: line }]
    }
    // Something of a file that this one is a part of, or that is a part of this one.
    const mod2 = this.modOf(mod.unit.things.has(name) ? null : this.libraries.find(mod.unit, name))
    return mod2 && mod2 !== mod ? this.atTop({ mod: mod2, way: [mod2.ast] }, name) : []
  }
  /** Something that a class has, or the one that it is made of. */
  inClass(at, name, deep = 0) {
    const home = at.way.at(-1)
    for (const m of home.list) {
      if (m.type === 'Field') {
        const made = m.list.find((one) => one.name === name)
        if (!made) continue
        const way = [...at.way, m, made]
        if (at.own.has(name)) return [at.own.get(name)]
        return made.value ? [{ ...at, told: NOTHING, node: made.value, way }] : []
      }
      if ((m.type === 'Getter' || m.type === 'Method') && m.name === name) return [{ ...at, told: NOTHING, node: m }]
    }
    if (home.params?.list.some((p) => p.field && p.name === name)) return at.own.has(name) ? [at.own.get(name)] : []
    const up = deep > DEEP ? null : this.parentOf({ ...at, node: home, way: at.way.slice(0, -1) })
    return up ? this.inClass({ ...up, own: at.own, way: [...up.way, up.node] }, name, deep + 1) : []
  }
  /** A name that a function has made on the way, also one that gets its value later: `if (isDark) scheme = darkScheme`. */
  inBlock(at, home, name, spot, mode) {
    const isSo = (node, way) => this.isSo({ ...at, node, way }, mode)
    const cases = (node, way) => ({ list: this.ways({ ...at, node, way }, mode).map((one) => one.node), isSure: this.brightOf({ ...at, node: node.value, way: [...way, node] }, mode) !== null })
    return holdsAt(home, at.way, name, [...spot.way, spot.node], { isSo, cases }).map((found) => ({ ...at, ...found }))
  }

  /**
   * What `a.b` stands for: a part of a class, of something from another library, or of a thing that a class of the project has made.
   * @param {Mode | null} [mode]
   * @returns {Spot[]}
   */
  member(spot, mode) {
    const { value, name } = spot.node
    const e = bare(value)
    const from = this.part(spot, e)
    if (e.type === 'This') {
      const i = spot.way.findLastIndex((node) => node.type === 'Class')
      return i < 0 ? [] : this.inClass({ ...spot, way: spot.way.slice(0, i + 1) }, name)
    }
    if (e.type === 'Name' && this.libraries.isPrefix(spot.mod.unit, e.name)) {
      const mod = this.modOf(this.libraries.find(spot.mod.unit, name, e.name))
      return mod ? this.atTop({ mod, way: [mod.ast] }, name) : []
    }
    return this.behind(from, mode).flatMap((one) => {
      if (one.node.type === 'Class') return this.inClass({ ...one, own: NOTHING, way: [...one.way, one.node] }, name)
      const made = this.madeOf(one, mode)
      return made ? this.inClass(made, name) : []
    })
  }
  /** What a name or a part of something leads to at once. Without a `mode` nobody knows which of two it is that only one theme has. */
  behind(spot, mode = null) {
    const e = bare(spot.node)
    if (e?.type !== 'Name' && e?.type !== 'Member') return e ? [{ ...spot, node: e }] : []
    // Code may lead back to where it has come from.
    if (this.asking.has(e)) return []
    this.asking.add(e)
    try {
      return e.type === 'Name' ? this.named(e.name, spot, mode) : this.member({ ...spot, node: e }, mode)
    } finally {
      this.asking.delete(e)
    }
  }
  /** The class of a thing that a class of the project makes there, `AppTheme(isDark: true)`, with what it is made with. */
  madeOf(spot, mode = null, deep = 0) {
    const e = bare(spot.node)
    if (deep > DEEP || !e) return null
    if (e.type === 'Name' || e.type === 'Member') return this.behind(spot, mode).filter(({ node }) => node.type !== 'Class' && !FUNCTIONS.has(node.type)).map((one) => this.madeOf(one, mode, deep + 1)).find(Boolean) ?? null
    const home = this.classOf({ ...spot, node: e })
    return home && this.thingOf(home, madeIn(e).way, { ...spot, node: e }, mode, deep)
  }
  /** A thing of a class, made in one of its ways with what it is told at a spot. A way may hand on to another: `factory Palette.dark() => Palette(…)`, `Palette.dark() : this(…)`. */
  thingOf(home, name, spot, mode, deep) {
    const maker = makersOf(home.node).find((one) => one.name === name)
    if (!maker || deep > DEEP) return null
    const way = [...home.way, home.node]
    if (maker.node.words.has('factory')) return this.given({ ...home, node: maker.node, way }, mode, spot).map((one) => this.madeOf(one, mode, deep + 1)).find(Boolean) ?? null
    const told = this.toldTo(maker, spot, way)
    const at = { mod: home.mod, way: [...way, maker.node], told, own: NOTHING }
    const own = new Map((maker.params?.list ?? []).filter((p) => told.has(p.name)).map((p) => [p.name, told.get(p.name)]))
    for (const { value } of maker.starts) {
      if (value?.type === 'Assign') own.set(value.left.name, { ...at, node: value.right })
      if (value?.type !== 'Call') continue
      const { callee } = value
      const [who, how] = callee.type === 'Member' ? [callee.value, callee.name] : [callee, '']
      const from = { ...at, node: value }
      if (who.type === 'This') return this.thingOf(home, how, from, mode, deep + 1)
      const up = who.type === 'Super' ? this.parentOf(home) : null
      for (const [key, one] of (up && this.thingOf(up, how, from, mode, deep + 1))?.own ?? []) own.has(key) || own.set(key, one)
    }
    return { mod: home.mod, node: home.node, way, told: NOTHING, own }
  }
  /** What a function is told by a call, by its own names for that. */
  toldTo({ params, node }, spot, way) {
    const told = new Map()
    const places = placesOf(spot.node)
    let nth = 0
    for (const p of params?.list ?? []) {
      const arg = p.named ? argOf(spot.node, askedAs(p)) : places[nth++]
      if (arg) told.set(p.name, this.part(spot, arg.value))
      else if (p.value) told.set(p.name, { mod: this.mods.find((mod) => mod.ast === way[0]), node: p.value, way: [...way, node], told: NOTHING, own: NOTHING })
    }
    return told
  }

  /** The function that a call asks, or the class that it makes a thing of. */
  asked(spot, mode = null) {
    const home = this.classOf(spot)
    return home ? [home] : this.behind(this.part(spot, spot.node.callee), mode).filter(({ node }) => FUNCTIONS.has(node.type))
  }
  /** The class of the project that a call makes a thing of, `Palette(…)` or `Palette.dark(…)`. @returns {Spot | null} */
  classOf(spot) {
    const made = madeIn(spot.node)
    if (!made?.name) return null
    const { callee } = made.call
    const [home] = this.behind(this.part(spot, made.way ? callee.value : callee))
    return home?.node.type === 'Class' && makersOf(home.node).some(({ name }) => name === made.way) ? home : null
  }
  /** The class of the project that a class is made of. @returns {Spot | null} */
  parentOf({ node, ...home }) {
    const [up] = node.parent ? this.named(node.parent.name, { ...home, node, way: home.way.slice(0, 1) }) : []
    return up?.node.type === 'Class' ? up : null
  }
  /**
   * What a function gives when it is called there, or a getter.
   * @param {Mode} mode
   * @returns {Spot[]}
   */
  given(fn, mode, spot = null) {
    const around = [...fn.way, fn.node]
    const told = spot && fn.node.params ? this.toldTo({ params: fn.node.params, node: fn.node }, spot, fn.way) : fn.node.type === 'Function' ? fn.told : NOTHING
    const at = { ...fn, told }
    const { body } = fn.node
    if (body?.type === 'Gives') return [{ ...at, node: body.value, way: [...around, body] }]
    const found = []
    /** @returns {boolean} whether nothing after it is come to */
    const go = (line, way) => {
      if (line.type === 'Return') {
        if (line.value) found.push({ ...at, node: line.value, way: [...way, line] })
        return true
      }
      if (line.type === 'Block') return line.list.some((one) => go(one, [...way, line]))
      if (line.type === 'If') {
        const is = this.isSo({ ...at, node: line.test, way: [...way, line] }, mode)
        const yes = is !== false && go(line.yes, [...way, line])
        const no = is !== true && line.no && go(line.no, [...way, line])
        return Boolean(is === true ? yes : is === false ? no : yes && no)
      }
      if (line.type === 'SwitchLine') return this.ways({ ...at, node: line, way }, mode).some((one) => one.node.list.some((l) => go(l, [...one.way, one.node])))
      return false
    }
    if (body) go(body, around)
    return found
  }
  /** Those ways of a choice between several that it may go: `switch (brightness) { Brightness.dark => …, _ => … }`. */
  ways(spot, mode) {
    const { value, cases } = spot.node
    const is = this.brightOf(this.part(spot, value), mode)
    const names = (shape) => [shape?.type === 'Member' || shape?.type === 'Short' ? shape.name : null, ...[...children(shape ?? {})].flatMap(names)].filter(Boolean)
    const told = cases.map((one) => ({ one, names: (one.shapes ?? [one.shape]).flatMap(names) }))
    const fits = is ? told.filter((c) => c.names.includes(is)) : []
    const rest = told.filter((c) => !c.names.some((name) => name === 'light' || name === 'dark'))
    return (fits.length ? fits : is ? rest : told).map(({ one }) => this.part(spot, one))
  }

  /** Whether something is light or dark there, `Theme.of(context).brightness`, or null when that is not what is asked. @returns {Mode | null} */
  brightOf(spot, mode, deep = 0) {
    const e = bare(spot.node)
    if (!e || deep > DEEP) return null
    const isNamed = e.type === 'Short' || (e.type === 'Member' && /^(Brightness|ThemeMode)$/.test(bare(e.value).name))
    if (isNamed && (e.name === 'light' || e.name === 'dark')) return e.name
    if (e.type === 'Choice') {
      const is = this.isSo(this.part(spot, e.test), mode, deep + 1)
      return is === null ? null : this.brightOf(this.part(spot, is ? e.yes : e.no), mode, deep + 1)
    }
    if (e.type === 'Name' || e.type === 'Member') {
      for (const one of this.behind({ ...spot, node: e }, mode)) {
        const found = FUNCTIONS.has(one.node.type) ? this.given(one, mode).map((g) => this.brightOf(g, mode, deep + 1)).find(Boolean) : this.brightOf(one, mode, deep + 1)
        if (found) return found
      }
      return /brightness|mode$/i.test(e.name) ? mode : null
    }
    return e.type === 'Call' && /brightness/i.test(e.callee.name ?? '') ? mode : null
  }
  /** Whether something is so in a theme of this kind: `isDark`, `brightness == Brightness.light`. Null when nobody can say. @returns {boolean | null} */
  isSo(spot, mode, deep = 0) {
    const e = bare(spot.node)
    if (!e || deep > DEEP) return null
    const say = (node) => this.isSo(this.part(spot, node), mode, deep + 1)
    if (e.type === 'Bool') return e.value === true || e.value === 'true'
    if (e.type === 'Unary' && e.sign === '!') {
      const is = say(e.value)
      return is === null ? null : !is
    }
    if (e.type === 'Binary' && /^[!=]=$/.test(e.sign)) {
      const [a, b] = [e.left, e.right].map((node) => this.brightOf(this.part(spot, node), mode, deep + 1))
      if (a && b) return (a === b) === (e.sign === '==')
      const [c, d] = [e.left, e.right].map((node) => (bare(node).type === 'Bool' || a || b ? null : say(node)))
      const wanted = [e.left, e.right].map(bare).find((node) => node.type === 'Bool')
      const known = c ?? d
      return wanted && known !== null ? (known === (wanted.value === true || wanted.value === 'true')) === (e.sign === '==') : null
    }
    if (e.type === 'Binary' && (e.sign === '&&' || e.sign === '||')) {
      const [a, b] = [say(e.left), say(e.right)]
      const stop = e.sign === '||'
      return a === stop || b === stop ? stop : a === null || b === null ? null : !stop
    }
    if (e.type === 'Name' || e.type === 'Member') {
      for (const one of this.behind({ ...spot, node: e }, mode)) {
        const all = FUNCTIONS.has(one.node.type) ? this.given(one, mode) : [one]
        for (const next of all) {
          const is = this.isSo(next, mode, deep + 1)
          if (is !== null) return is
        }
      }
    }
    const word = e.type === 'Call' ? (e.callee.name ?? '') : ['Name', 'Member'].includes(e.type) ? e.name : ''
    const says = modeIn(word)
    return says && mode ? says === mode : null
  }

  /**
   * The colour that a piece of code comes to, and where it is written.
   * @param {Mode} mode
   * @returns {Paint | null}
   */
  paint(spot, mode, deep = 0) {
    const e = bare(spot.node)
    if (!e || deep > DEEP) return null
    const known = deep && this.byNode.get(e)
    if (known) {
      const found = this.paint(known.spot, mode)
      return found && { ...found, of: found.of ?? known.name }
    }
    const next = (node) => this.paint(this.part(spot, node), mode, deep + 1)
    if (e.type === 'Choice') {
      const is = this.isSo(this.part(spot, e.test), mode)
      return is === null ? (next(e.yes) ?? next(e.no)) : next(is ? e.yes : e.no)
    }
    if (e.type === 'Binary') return e.sign === '??' ? (next(e.left) ?? next(e.right)) : null
    if (e.type === 'Switch') return this.ways({ ...spot, node: e }, mode).map((one) => this.paint(this.part(one, one.node.body), mode, deep + 1)).find(Boolean) ?? null
    if (e.type === 'Index') {
      const [list] = this.behind(this.part(spot, e.value), mode)
      const items = bare(list?.node)
      const nth = items?.type === 'List' ? this.numberAt(this.part(spot, e.at), mode) : null
      if (nth !== null && items.list[nth]) return this.paint(this.part({ ...list, node: items }, items.list[nth]), mode, deep + 1)
    }
    if (e.type === 'Name' || e.type === 'Member') {
      for (const one of this.behind({ ...spot, node: e }, mode)) {
        const all = FUNCTIONS.has(one.node.type) ? this.given(one, mode) : [one]
        for (const value of all) {
          const found = this.paint(value, mode, deep + 1)
          if (found) return found
        }
      }
    }
    const color = cssOf(e, this.placeOf(spot))
    if (color) return { color, spot: { ...spot, node: e } }
    if (e.type !== 'Call') return null
    for (const fn of this.asked({ ...spot, node: e }, mode)) {
      if (fn.node.type === 'Class') continue
      for (const value of this.given(fn, mode, { ...spot, node: e })) {
        const found = this.paint(value, mode, deep + 1)
        if (found) return found
      }
    }
    return null
  }
  /** A number of the code, whatever names it goes by. */
  numberAt(spot, mode, deep = 0) {
    const n = numberOf(spot.node, this.placeOf(spot))
    if (n !== null || deep > DEEP) return n
    for (const one of this.behind(spot, mode)) if (one.node !== bare(spot.node)) return this.numberAt(one, mode, deep + 1)
    return null
  }

  /**
   * All that is told colours in a piece of code that makes a theme. What counts more goes first.
   * @param {Mode} mode
   * @param {Table['kind']} kind
   * @returns {Table[]}
   */
  tables(spot, mode, kind, deep = 0) {
    const e = bare(spot.node)
    if (!e || deep > DEEP) return []
    const go = (one) => this.tables(one, mode, kind, deep + 1)
    const next = (node) => go(this.part(spot, node))
    switch (e.type) {
      case 'Choice': {
        const is = this.isSo(this.part(spot, e.test), mode)
        return [...(is !== false ? next(e.yes) : []), ...(is !== true ? next(e.no) : [])]
      }
      case 'Binary': return e.sign === '??' ? [...next(e.left), ...next(e.right)] : []
      case 'Switch': return this.ways({ ...spot, node: e }, mode).flatMap((one) => go(this.part(one, one.node.body)))
      case 'List': return e.list.flatMap(next)
      case 'Spread': return next(e.value)
      case 'IfElement': {
        const is = this.isSo(this.part(spot, e.test), mode)
        return [...(is !== false ? next(e.yes) : []), ...(is !== true && e.no ? next(e.no) : [])]
      }
      case 'Name': case 'Member':
        return this.behind({ ...spot, node: e }, mode).flatMap((one) => (FUNCTIONS.has(one.node.type) ? this.given(one, mode).flatMap(go) : one.node.type === 'Class' ? [] : go(one)))
      case 'Call': return this.tablesOf({ ...spot, node: e }, mode, kind, go)
    }
    return []
  }
  tablesOf(spot, mode, kind, go) {
    const e = spot.node
    const made = madeIn(e)
    const own = made && (made.name ? KINDS[made.name] : kind !== 'added' && kind)
    const lines = e.args.list.flatMap((arg) => (arg.name ? [[arg.name, this.part(spot, arg.value)]] : []))
    /** What a theme has in it goes after what it says itself. */
    const inner = () => lines.flatMap(([name, one]) => (name === 'colorScheme' || name === 'colors' ? this.tables(one, mode, 'scheme') : name === 'extensions' ? this.tables(one, mode, 'added') : []))
    if (own) return [{ kind: own, spot, lines }, ...(own === 'scheme' ? [] : inner())]
    if (e.callee.type === 'Member' && e.callee.name === 'copyWith') return [{ kind, spot, lines, ...(kind === 'added' && { home: this.homeOf(e.callee.value, spot, mode) }) }, ...(kind === 'scheme' || kind === 'added' ? [] : inner()), ...go(this.part(spot, e.callee.value))]
    const asked = this.asked(spot, mode)
    if (kind === 'added') {
      const home = asked.find(({ node }) => node.type === 'Class')
      if (home) return [this.added(spot, home, mode)]
    }
    const given = asked.filter(({ node }) => node.type !== 'Class').flatMap((fn) => this.given(fn, mode, spot).flatMap(go))
    // A package may make the theme in its own way, `FlexThemeData.light(colors: …)`.
    return given.length || asked.length || kind !== 'theme' ? given : [{ kind, spot, lines }, ...inner()]
  }
  /** What `Palette(honey: …)` is told, by the names that a thing of that class has for it, and what the class says of itself. */
  added(spot, home, mode) {
    const made = this.madeOf(spot, mode)
    const lines = []
    for (const [name, one] of made?.own ?? []) lines.push([name, one])
    for (const m of home.node.list) if (m.type === 'Field' && !m.words.has('static')) for (const one of m.list) if (one.value && !made?.own.has(one.name)) lines.push([one.name, { mod: home.mod, node: one.value, way: [...home.way, home.node, m, one], told: NOTHING, own: NOTHING }])
    return { kind: 'added', home: this.rootOf(home), spot, lines }
  }
  /** The class that the pages ask, `AppTheme.of(context)`, may have one that is made of it for each theme. */
  rootOf(home, deep = 0) {
    const up = deep > DEEP ? null : this.parentOf(home)
    return up ? this.rootOf(up, deep + 1) : home.node.name
  }
  homeOf(node, spot, mode) {
    const made = this.madeOf(this.part(spot, node), mode)
    return made ? this.rootOf({ ...made, way: made.way.slice(0, -1) }) : undefined
  }

  /**
   * Where a call says a colour that Flutter makes itself when nothing is said of it. Null where it has to be told, or where only the app knows which of two it takes.
   * @param {Spot} call
   * @param {Table['kind']} kind
   * @param {Spot} one what it is told by this name
   * @param {Mode} mode
   */
  freeAt(call, kind, name, one, mode) {
    const made = madeIn(call.node)
    const thing = made && this.libraries.find(call.mod.unit, made.name ?? NAMES[kind], made.prefix)
    const told = thing ? this.libraries.toldBy(thing, made.way).find((p) => p.name === name) : null
    if (SEED.test(name) || !(told ? !told.required : !made && call.node.callee.name === 'copyWith')) return null
    const said = bare(one.node)
    if (said.type !== 'Choice') return { file: one.mod.file, way: wayTo(one.mod.ast, said) }
    const is = this.isSo(this.part(one, said.test), mode)
    const side = is === null || (told && !told.kind?.maybe) ? null : bare(is ? said.yes : said.no)
    return side && side.type !== 'Choice' ? { file: one.mod.file, way: wayTo(one.mod.ast, side) } : null
  }

  /** The apps of the project, `MaterialApp(theme: …)`. */
  *apps() {
    for (const mod of this.mods) for (const { thing, how, node, way, told } of mod.elements.values()) {
      const about = /App$/.test(thing.name) && told.find(({ name, kind }) => name === 'theme' && KINDS[kind?.name])
      if (about) yield { kind: KINDS[about.kind.name], how, spot: { node, way: way.slice(0, -1), mod, told: NOTHING, own: NOTHING } }
    }
  }
  /** Every theme that the project makes, for an app that gets its own from somewhere where the code does not lead. */
  *themes() {
    for (const mod of this.mods) {
      if (!/\b(Cupertino)?ThemeData\b/.test(mod.code)) continue
      const look = function* (node, way) {
        if (node.type === 'Call' && ['theme', 'cupertino'].includes(KINDS[madeIn(node)?.name])) return void (yield { kind: KINDS[madeIn(node).name], spot: { node, way, mod, told: NOTHING, own: NOTHING } })
        // One that is only for a part of a page is none for the whole app.
        if (node.type === 'Call' && /^(Cupertino)?Theme$/.test(madeIn(node)?.name)) return
        for (const child of children(node)) yield* look(child, [...way, node])
      }
      yield* look(mod.ast, [])
    }
  }
}

/** A colour that is written out there: `Color(0xFF2E7D5B)`, `Colors.teal`, or some of one that has a name. */
function cssOf(node, at) {
  const token = colorOf(node, at)
  if (!token || isRole(token)) return null
  if (token === 'transparent') return '#00000000'
  if (token.startsWith('[#')) return token.slice(1, -1).toLowerCase()
  const name = colorName(token)
  const whole = solid(name, at)?.toLowerCase()
  if (!whole || name === token) return whole ?? null
  const alpha = Math.round((Number(token.slice(name.length + 1)) / 100) * 255)
  return whole.slice(0, 7) + alpha.toString(16).padStart(2, '0')
}
/** The colour that stands at the end of a way, or null. @param {string[]} way */
export function colorAt(mod, way, libraries) {
  const node = nodeAt(mod.ast, way)
  return node && cssOf(node, { code: mod.code, scope: mod.unit, libraries, way: aroundOf(mod.ast, node).slice(0, -1) })
}

/** The ways that a class has to make a thing of it. One of them may stand in its head, `class Palette({required final Color honey})`, and one that says nothing of any has the usual one. */
function makersOf(home) {
  const written = home.list.filter((m) => m.type === 'Constructor')
  const inHead = written.find((m) => m.primary)
  const own = written.filter((m) => m !== inHead).map((node) => ({ name: node.name ?? '', params: node.params, starts: node.starts ?? [], node }))
  return home.params || !own.length ? [{ name: '', params: home.params, starts: inHead?.starts ?? [], node: home }, ...own] : own
}

/** Of the edge of a field Flutter takes only the form here. Its colour comes of `enabledBorder` and the like, and of the scheme where there is none. */
const UNPAINTED = /(^|\.)inputDecorationTheme\.border$/

/**
 * Parts of a theme are told colours of their own: `appBarTheme: AppBarTheme(backgroundColor: Colors.white)`.
 * @returns {Generator<[name: string, paint: Paint, free: { file: string, way: string[] } | null]>} `free` is where one that Flutter could make itself is told
 */
function* partsIn(eye, spot, mode, path, deep = 0) {
  const e = bare(spot.node)
  if (deep > 5) return
  if (e?.type === 'Name') for (const one of eye.behind(spot, mode)) if (one.node.type === 'Call') yield* partsIn(eye, one, mode, path, deep + 1)
  if (e?.type !== 'Call') return
  for (const arg of e.args.list) {
    const inner = eye.part({ ...spot, node: e }, arg.value)
    const way = arg.name ? [...path, arg.name] : path
    if (UNPAINTED.test(way.join('.'))) continue
    const paint = eye.paint(inner, mode)
    // Inside of that, a line without a colour would be a black one.
    if (paint) yield [way.join('.'), paint, arg.name && /Theme(Data)?$/.test(madeIn(e)?.name ?? '') ? eye.freeAt({ ...spot, node: e }, 'part', arg.name, inner, mode) : null]
    else yield* partsIn(eye, inner, mode, way, deep + 1)
  }
}

/** What the page tells a colour by. */
const propOf = (name) => `--color-${name.replaceAll('.', '-')}`

/**
 * The colours of an app in each of its themes, the way a site has them.
 * @param {{ mods: object[], libraries: import('./libraries.js').Libraries, root: string, main?: string | null, roles: string[], given: string[], rare?: string[], isByRoles?: boolean }} app `main` is the file that it starts from, `roles` are the names that its Flutter has for the colours of a theme, `rare` those of the older ones that its pages ask for, and `given` the classes that they ask for colours of the app itself. One that is not `isByRoles` has nothing but these on its pages
 * @returns {import('../skin.js').Skin}
 */
export function skinIn({ mods, libraries, root, main = null, roles, given, rare = [], isByRoles = true }) {
  const eye = new Eye({ mods, libraries, root, main })
  const placeOf = ({ mod, node }, value) => ({ file: mod.file, way: wayTo(mod.ast, node), value })
  const whole = ({ color, spot, of }, free) => ({ color, ...(of && { of }), at: [placeOf(spot, color)], ...(free && { free }) })

  const apps = [...eye.apps()]
  const tables = { light: [], dark: [] }
  /** The app where a theme would be that there is none of. */
  const bareApps = {}
  let hasDark = false
  for (const { kind, spot } of apps) {
    const [theme, dark] = ['theme', 'darkTheme'].map((name) => argOf(spot.node, name))
    const at = (arg) => eye.part(spot, arg.value)
    if (!theme) bareApps.light ??= { kind, spot }
    if (!theme && !dark) bareApps.dark ??= { kind, spot }
    if (theme && !tables.light.length) tables.light = eye.tables(at(theme), 'light', kind)
    if ((dark ?? theme) && !tables.dark.length) tables.dark = eye.tables(at(dark ?? theme), 'dark', kind)
    hasDark ||= Boolean(dark)
  }
  if (!tables.light.length && !tables.dark.length && !(bareApps.dark && apps.length === 1)) {
    for (const { kind, spot } of eye.themes()) {
      const names = wayTo(spot.mod.ast, spot.node)
      const own = argOf(spot.node, 'brightness')
      const mode = modeIn(madeIn(spot.node).way) ?? (own && eye.brightOf(eye.part(spot, own.value), null)) ?? names.map(modeIn).find(Boolean)
      for (const one of mode ? [mode] : ['light', 'dark']) if (!tables[one].length) tables[one] = eye.tables(spot, one, kind)
    }
  }
  // What the app keeps for its pages beside the theme of Flutter, `AppTheme.of(context)`.
  for (const home of given) {
    const thing = eye.mods.flatMap((mod) => mod.ast.list.map((node) => ({ mod, node }))).find(({ node }) => node.type === 'Class' && node.name === home)
    const of = thing?.node.list.find((m) => m.type === 'Method' && m.name === 'of')
    if (!of) continue
    const fn = { mod: thing.mod, node: of, way: [thing.mod.ast, thing.node], told: NOTHING, own: NOTHING }
    for (const mode of ['light', 'dark']) for (const one of eye.given(fn, mode)) tables[mode].push(...eye.tables(one, mode, 'added').map((table) => ({ ...table, home })))
  }

  /** @type {Map<string, { name: string, values: Record<string, object> }>} */
  const tokens = new Map()
  const add = (name, mode, value) => {
    if (!tokens.has(name)) tokens.set(name, { name, values: {} })
    tokens.get(name).values[mode] ??= value
  }
  const parts = []
  for (const mode of ['light', 'dark']) {
    const isKnown = new Set()
    for (const { kind, home, spot, lines } of tables[mode]) {
      for (const [key, one] of lines) {
        const name = kind === 'added' ? `${home}.${key}` : SEED.test(key) ? 'seed' : key
        if (isKnown.has(name) || (kind !== 'added' && BESIDE.test(key))) continue
        const paint = eye.paint(one, mode)
        if (paint) {
          isKnown.add(name)
          add(name, mode, whole(paint, kind === 'added' ? null : eye.freeAt(spot, kind, key, one, mode)))
        } else if (kind !== 'scheme') for (const [way, part, free] of partsIn(eye, one, mode, [name])) if (kind === 'added' || !part.of) parts.push([way, mode, whole(part, free)])
      }
    }
  }
  for (const [name, mode, value] of parts) add(name, mode, value)
  // The theme may be made of what the pages ask for beside it, and that is the name which the project has for the colour.
  const keyOf = ({ at: [{ file, way }] }) => `${file} ${way}`
  const homes = new Map([...tokens.values()].filter(({ name }) => given.includes(name.split('.')[0])).flatMap(({ name, values }) => Object.values(values).map((value) => [keyOf(value), name])))
  for (const { name, values } of tokens.values()) {
    for (const value of Object.values(values)) {
      const home = homes.get(keyOf(value))
      if (home && home !== name) value.of ??= home
    }
  }

  if (isByRoles) derive(eye, { tables, bareApps, roles, rare, add, tokens })

  const list = [...tokens.values()]
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const isOne = !hasDark && list.every(({ values }) => !values.dark || !values.light || same(values.light, values.dark))
  const ids = isOne ? [''] : ['light', 'dark']
  const WORDS = { '': '', light: 'Светлая', dark: 'Тёмная' }
  const colors = list.map(({ name, values }) => ({ name, prop: propOf(name), within: null, values: isOne ? { '': values.light ?? values.dark } : values }))

  for (const { name, spot } of eye.constants.values()) {
    const paint = eye.paint(spot, 'light')
    if (!paint) continue
    const only = /^[A-Z]/.test(name) ? modeIn(name.split('.')[0]) : null
    const value = whole(paint)
    colors.push({ name, prop: propOf(name), within: null, isConst: true, values: Object.fromEntries(ids.filter((id) => !id || !only || id === only).map((id) => [id, value])) })
  }
  const order = (name) => (name === 'seed' ? -2 : roles.includes(name) ? -1 : 0)
  return {
    themes: ids.map((id) => ({ id, name: WORDS[id] })),
    colors: colors.filter(({ values }) => Object.keys(values).length).sort((a, b) => order(a.name) - order(b.name) || (order(a.name) === -1 ? roles.indexOf(a.name) - roles.indexOf(b.name) : 0)),
    raw: [],
    corners: [],
  }
}

/** Colours that Flutter makes itself of the first one, and the page tells what they are. Each can be told on its own in the scheme that they are from. */
function derive(eye, { tables, bareApps, roles, rare, add, tokens }) {
  const made = (name, mode, { mod, node }, way) => add(name, mode, { color: `var(--color-${name === 'seed' ? 'primary' : name})`, isMade: true, at: [{ file: mod.file, way: [...wayTo(mod.ast, node), ...way], value: '' }] })
  const both = (wanted) => {
    const [light, dark] = ['light', 'dark'].map((mode) => tables[mode].filter(wanted).map(({ spot }) => spot))
    return { light, dark }
  }
  const schemes = both(({ kind }) => kind === 'scheme')
  /** Where a scheme is told more of a colour than that it takes from another one. One of this theme alone goes first. */
  const schemeOf = (mode, other) => {
    const own = schemes[mode].filter(({ node }) => !schemes[other].some((one) => one.node === node))
    return [...own, ...schemes[mode]].find(({ node }) => madeIn(node)?.name !== undefined && node.callee.name !== 'copyWith') ?? own[0] ?? schemes[mode][0]
  }
  const scheme = { light: schemeOf('light', 'dark'), dark: schemeOf('dark', 'light') }
  const all = both(({ kind }) => kind === 'theme')
  const outer = { light: all.light[0], dark: all.dark[0] }
  /** The theme itself, and not what is told of another one: `ThemeData.dark().copyWith(…)`. */
  const theme = { light: all.light.findLast(({ node }) => isTheme(node)), dark: all.dark.findLast(({ node }) => isTheme(node)) }
  /** What serves both themes says of a colour of its own which of them it is for. */
  const sideOf = (mode, pair) => {
    const told = pair.light && pair.light.node === pair.dark?.node && argOf(pair.light.node, 'brightness')
    const isBoth = told && ['light', 'dark'].every((one) => eye.brightOf(eye.part(pair[one], told.value), one) === one)
    return isBoth ? [mode === 'dark' ? 'yes' : 'no'] : []
  }
  /** The way from a call to where a colour would be said for a theme, or null when something is said there that only the app knows. */
  const wayIn = (mode, pair, name) => {
    const said = bare(argOf(pair[mode].node, name)?.value)
    if (!said) return [name, ...sideOf(mode, pair)]
    const is = said.type === 'Choice' ? eye.isSo(eye.part(pair[mode], said.test), mode) : null
    const side = is === null ? null : is ? 'yes' : 'no'
    return side && bare(said[side]).type === 'Null' ? [name, side] : null
  }
  const inScheme = [...roles, ...rare.filter((name) => !BESIDE_SCHEME.has(name))]
  const beside = new Set(['scaffoldBackgroundColor', ...rare.filter((name) => BESIDE_SCHEME.has(name))])
  for (const mode of ['light', 'dark']) {
    const tell = (name, pair, before = []) => {
      const way = tokens.get(name)?.values[mode] ? null : wayIn(mode, pair, name)
      if (way) made(name, mode, pair[mode], [...before, ...way])
    }
    const cupertino = tables[mode].find(({ kind }) => kind === 'cupertino')?.spot
    const bareApp = tables[mode].length ? null : bareApps[mode]
    if (scheme[mode]) for (const name of inScheme) tell(name, scheme)
    else if (theme[mode] && argOf(theme[mode].node, 'colorSchemeSeed')) for (const name of inScheme) tell(name, theme, ['colorScheme'])
    else if (theme[mode] && !tokens.get('seed')?.values[mode]) made('seed', mode, theme[mode], ['seed'])
    else if (cupertino) tell('primaryColor', { [mode]: cupertino })
    else if (bareApp) made(bareApp.kind === 'cupertino' ? 'primaryColor' : 'seed', mode, bareApp.spot, ['theme', bareApp.kind === 'cupertino' ? 'primaryColor' : 'seed'])
    // The ground of all pages is not only that: windows and bars have it from the scheme as well.
    for (const name of beside) {
      if (outer[mode]) tell(name, outer)
      else if (bareApp?.kind === 'theme') made(name, mode, bareApp.spot, ['theme', name])
    }
  }
}
