// Colours that an app has names for: `Colors.primary`, and `theme.text` where it has a light and a dark look. Where its code keeps them, what each of them is, and how a place in the code says one.
import { EditError } from '../errors.js'
import { homeOf, wayFrom } from '../homes.js'
import { sameColor } from '../hues.js'
import { quoteOf } from '../imports.js'
import { nameOf } from '../looks.js'
import { madeBy, references, topNames, valuesOf } from '../names.js'
import { bare, chainOf, children, isMember, keyOf, thawed, written } from '../nodes.js'
import { stringOf } from '../paints.js'
import { relativeImport } from '../renames.js'
import { DARK, isSameWay, isWord, LIGHT } from '../skin.js'
import { plainly } from './files.js'
import { hasLine, linesFor } from './lines.js'
import { Names, topsOf } from './names.js'
import { isKey } from './styles.js'

const CODE = /(?<!\.(d|test|spec|stories|config))\.[cm]?[jt]sx?$/
/** Code that says a colour, and files that are called by what they hold. */
const SAYS = /["'`](#[\da-f]{3,8}|(rgb|hsl)a?\([^"'`]*\))["'`]/i
const CALLED = /(colou?rs?|palettes?|themes?|tokens?)\b/i
const PAINT = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl|hwb)a?\([^()]*\))$/i
const isColor = (text) => text !== null && (PAINT.test(text) || isWord(text))
/** What is told a colour: `backgroundColor`, `tintColor`, `colors` of a gradient and `fill`. */
const TAKES = /colou?rs?$|^(fill|stroke|tint|background|bg)$/i
/** What only hands a colour on that stands in it. */
const PASSES = /^(Conditional|Logical|Array|JSXExpressionContainer|Parenthesized|TS(As|Satisfies|NonNull))(Expression)?$/
const SCOPES = /Function|Method|^(BlockStatement|CatchClause|SwitchStatement|For\w*Statement)$/

/**
 * A colour of an object, and where the code says it. Where its line only has the names of another one in it, `gray: palette.gray`, `chain` are these, and `of` is where that one stands.
 * @typedef {{ value: string, file: string, way: string[], chain?: string[], of?: { file: string, way: string[] } }} Said
 * How files ask for a table: by a name that `file` gives away, and the parts that lead on from there. `n` is how often, `local` what they call it, and `sources` from where they take it.
 * @typedef {{ file: string, imported: string | null, keys: string[], local: string, sources: Map<string, number>, n: number }} Form
 * @typedef {{ key: string, file: string, way: string[], names: Set<string>, isOpen?: true, colors: Map<string, Said>, forms: Map<string, Form>, group?: Group }} Table an object with colours. `names` are all that it has, and one that `isOpen` has more from a library
 * Tables that are the same one in several themes, or a single one that components get from a hook. `rest` leads to each from what its theme is called by, `words` are what components call it, and `hooks` how they get it.
 * @typedef {{ modes: Map<string, Table>, usual: Table, rest: string[], words: Map<string, number>, hooks: Map<string, Hook>, name?: string }} Group
 * @typedef {{ text: string, lines: import('./lines.js').Line[], needs: { local: string, imported: string, source: string, by: string }[], n: number }} Hook `text` is what the component calls the table after these lines
 * @typedef {{ name: string, key: string, table: Table, group: Group | null }} Token
 */
/** Which theme a name of the code is about, `darkColors` or `light`, and the name without that. */
const NIGHT = new RegExp(`${DARK.source}|night`, 'i')
const modeIn = (name) => (NIGHT.test(name) ? 'dark' : LIGHT.test(name) ? 'light' : null)
const modeless = (name) => name.replace(NIGHT, '').replace(LIGHT, '')
const keyFor = (file, way) => `${file}#${way.join('\n')}`
const sumOf = (counts) => [...counts].reduce((sum, [, n]) => sum + n, 0)
const mostOf = (counts) => [...counts].toSorted(([, a], [, b]) => b - a)[0]?.[0] ?? null
const more = (counts, what, n = 1) => counts.set(what, (counts.get(what) ?? 0) + n)

/** `Colors[scheme].button`: what one of several is taken from, and the names that lead on from that one. */
function pickedIn(node, rest = []) {
  const e = bare(node)
  if (!isMember(e)) return null
  const key = keyOf(e)
  const of = key === null ? chainOf(e.object) : null
  return key !== null ? pickedIn(e.object, [key, ...rest]) : of && { of, rest }
}

const known = new WeakMap()
/**
 * All that a file asks parts of: `theme` in `theme.text`. `chain` are the names that lead to it, or `picked` is what it is chosen from, `homes` tell which function or block makes each name that it needs, and null for one that the whole file knows.
 * `keys` are the parts, each with whether it is a colour somewhere.
 * @returns {{ all: Base[], asked: Map<object, { base: Base, key: string } | { name: string, home: object | null }> }} `asked` tells of each piece of the code what it asks there. A colour that is only a name there has that, and where it is made
 */
function basesIn({ ast, code }) {
  if (known.has(ast)) return known.get(ast)
  const all = new Map()
  const asked = new Map()
  const around = []
  const homeNow = (name) => around.findLast(({ names }) => names.has(name))?.node ?? null
  const add = (node, key, takes) => {
    const base = bare(node.object)
    const chain = chainOf(base)
    const picked = chain ? null : pickedIn(base)
    if (!chain && !picked) return
    const homes = new Map((chain ? [chain[0]] : references(base).map(({ name }) => name)).map((name) => [name, homeNow(name)]))
    const text = code.slice(base.start, base.end)
    const id = [text, ...[...homes.values()].map((home) => home?.start ?? '-')].join(' ')
    if (!all.has(id)) all.set(id, { text, chain, picked, homes, keys: new Map(), n: 0 })
    const one = all.get(id)
    one.keys.set(key, Boolean(one.keys.get(key)) || takes)
    if (takes) one.n++
    asked.set(node, { base: one, key })
  }
  const visit = (node, takes) => {
    const names = SCOPES.test(node.type) ? madeBy(node) : null
    if (names?.size) around.push({ node, names })
    const key = isMember(node) ? keyOf(node) : null
    if (key !== null) add(node, key, takes)
    if (takes && node.type === 'Identifier') asked.set(node, { name: node.name, home: homeNow(node.name) })
    const isTold = node.type === 'ObjectProperty' ? TAKES.test(nameOf(node)) : node.type === 'JSXAttribute' ? TAKES.test(node.name.name) : takes && PASSES.test(node.type)
    for (const child of children(node)) visit(child, isTold && child !== node.test && child !== node.key)
    if (names?.size) around.pop()
  }
  visit(ast.program, false)
  // `const tint = theme.primary` and then `color: tint`.
  for (const { name, home } of asked.values()) {
    const { base, key } = (home && asked.get(bare(valueIn(home, name)?.value))) ?? {}
    if (!base) continue
    base.keys.set(key, true)
    base.n++
  }
  const found = { all: [...all.values()], asked }
  known.set(ast, found)
  return found
}

/** What a function or a block gives a name to: a piece of the code, or undefined for what it is told. */
function valueIn(home, name) {
  const lines = home.type === 'BlockStatement' ? home.body.flatMap((line) => line.declarations ?? []) : []
  for (const line of lines) for (const [own, value] of valuesOf(line)) if (own === name) return { value, line }
  return undefined
}

/** `<ThemeProvider>`, `<NavigationContainer>` */
const PROVIDES = /(Provider|NavigationContainer)$/
const holdsProvider = (node) => (node.type === 'JSXOpeningElement' && PROVIDES.test(node.name.property?.name ?? node.name.name ?? '')) || [...children(node)].some(holdsProvider)

export class Colors {
  /** @param {import('../project.js').Project} project */
  constructor(project, names, files) {
    Object.assign(this, { project, names, files })
    /** @type {Map<string, Table>} */
    this.tables = new Map()
    /** Objects that a part of another one stands for, `{ dark: NightTheme }`. */
    this.aliases = []
    /** Constants of a file that are a colour each, `export const PRIMARY = '#312651'`, by the file. `uses` has what others call them, with the ways to the file. @type {Map<string, Table & { uses: Map<string, Map<string, number>> }>} */
    this.loose = new Map()
    /** @type {Group[]} */
    this.groups = []
    /** @type {Map<string, Token>} */
    this.tokens = new Map()
    /** Names that are there to be chosen. */
    this.offered = []
    this.read = new Map()
    this.met = new WeakMap()
  }

  async meet() {
    for (const file of this.files) {
      const colors = new Map()
      for (const [name, init] of topsOf(this.names.sourceOf(file).ast)) {
        await this.#visit(file, [name], thawed(init))
        const text = stringOf(thawed(init))
        if (name !== 'default' && isColor(text)) colors.set(name, { value: text, file, way: [name] })
      }
      if (colors.size) this.loose.set(file, { key: keyFor(file, []), file, way: [], names: new Set(colors.keys()), colors, forms: new Map(), uses: new Map() })
    }
    if (!this.tables.size && !this.loose.size) return this
    this.#pair()
    for (const [file, live] of this.names.lives) if (live.ast?.program && !live.sfc) await this.#use(file, live)
    // Without anybody who goes by them, a light and a dark one are two tables like any others.
    this.groups = this.groups.filter(({ words }) => words.size)
    this.#name()
    return this
  }

  /** Finds the objects with colours in a constant and in all that it has. */
  async #visit(file, way, node) {
    if (node?.type !== 'ObjectExpression') return
    const lines = node.properties.filter((p) => p.type === 'ObjectProperty' && nameOf(p) !== null)
    // One that has nothing but the names of a style is a style.
    if (lines.length && lines.every((p) => isKey(String(nameOf(p))))) return
    const table = await this.#tableAt({ file, way, node })
    if (table.colors.size) this.tables.set(table.key, table)
    for (const p of lines) {
      const [value, part] = [thawed(p.value), [...way, String(nameOf(p))]]
      const chain = value.type === 'ObjectExpression' ? null : chainOf(value)
      const far = chain && (await this.names.find(file, chain))
      if (far?.node.type === 'ObjectExpression') this.aliases.push({ file, way: part, of: far })
      await this.#visit(file, part, value)
    }
  }
  /** @param {import('./names.js').Spot} spot @returns {Promise<Table>} */
  async #tableAt({ file, way, node }) {
    const key = keyFor(file, way)
    if (this.read.has(key)) return this.read.get(key)
    const table = { key, file, way, names: new Set(), colors: new Map(), forms: new Map() }
    this.read.set(key, table)
    for (const line of node.properties) {
      if (line.type === 'SpreadElement') {
        const chain = chainOf(line.argument)
        const base = chain && (await this.names.find(file, chain))
        const its = base?.node.type === 'ObjectExpression' ? await this.#tableAt(base) : { isOpen: true, names: [], colors: [] }
        if (its.isOpen) table.isOpen = true
        for (const name of its.names) table.names.add(name)
        for (const [name, color] of its.colors) table.colors.set(name, color)
      } else if (line.type === 'ObjectProperty' && nameOf(line) !== null) {
        const name = String(nameOf(line))
        const color = await this.#colorAt(file, [...way, name], thawed(line.value))
        table.names.add(name)
        color ? table.colors.set(name, color) : table.colors.delete(name)
      }
    }
    return table
  }
  /** @returns {Promise<Said | null>} */
  async #colorAt(file, way, node) {
    const text = stringOf(node)
    if (text !== null) return isColor(text) ? { value: text, file, way } : null
    const chain = chainOf(node)
    const far = chain && (await this.names.find(file, chain))
    const value = far ? stringOf(far.node) : null
    return isColor(value) ? { value, file, way, chain, of: { file: far.file, way: far.way } } : null
  }

  /** Puts tables together that are one and the same in a light and in a dark theme: `Colors.light` and `Colors.dark`, or `lightTheme.colors` and `darkTheme.colors`. */
  #pair() {
    const homes = new Map()
    const add = (table, file, way) => {
      const steps = [...plainly(file).replace(/(\/index)?\.[^/.]+$/, '').split('/'), ...way]
      const at = steps.findLastIndex((step) => modeIn(step) !== null)
      const home = steps.map(modeless).join('/').toLowerCase()
      homes.set(home, [...(homes.get(home) ?? []), { table, mode: at < 0 ? '' : modeIn(steps[at]), rest: at < 0 ? null : steps.slice(at + 1) }])
    }
    for (const table of this.tables.values()) {
      add(table, table.file, table.way)
      for (const { file, way, of } of this.aliases) if (of.file === table.file && of.way.every((step, i) => table.way[i] === step)) add(table, file, [...way, ...table.way.slice(of.way.length)])
    }
    for (const every of homes.values()) {
      const all = every.filter(({ table }) => !table.group)
      const [dark, light] = [all.find(({ mode }) => mode === 'dark'), all.find(({ mode }) => mode === 'light') ?? all.find(({ mode }) => mode === '')]
      if (!dark || !light || dark.table === light.table) continue
      const shared = [...light.table.colors.keys()].filter((name) => dark.table.colors.has(name))
      if (shared.length * 2 < Math.min(light.table.colors.size, dark.table.colors.size)) continue
      const modes = new Map([['', light.table], ['dark', dark.table]])
      // Others may stand beside them: `{ light: {…}, dark: {…}, sea: {…} }`.
      const at = dark.table.way.findIndex((step) => modeIn(step) === 'dark' && !modeless(step))
      for (const table of at < 0 ? [] : this.tables.values())
        if (table.file === dark.table.file && table.way.length === dark.table.way.length && table.way.every((step, i) => i === at || step === dark.table.way[i]) && ![...modes.values()].includes(table) && shared.every((name) => table.colors.has(name))) modes.set(table.way[at], table)
      this.#group(modes, dark.rest)
    }
  }
  #group(modes, rest) {
    const group = { modes, usual: modes.get(''), rest, words: new Map(), hooks: new Map() }
    for (const table of modes.values()) table.group = group
    this.groups.push(group)
    return group
  }

  /** The constant that a name of a file stands for, when that is a colour by itself. */
  async #looseAt(file, name) {
    const at = this.loose.size ? await this.names.find(file, [name]) : null
    const table = at?.way.length === 1 ? this.loose.get(at.file) : null
    return table?.colors.has(at.way[0]) ? { table, key: at.way[0] } : null
  }
  /** Finds out which of them a file goes by, and how. */
  async #use(file, source) {
    for (const { name, home } of basesIn(source).asked.values()) {
      const one = name && home === null ? await this.#looseAt(file, name) : null
      if (!one || one.table.file === file) continue
      if (!one.table.uses.has(one.key)) one.table.uses.set(one.key, new Map())
      more(one.table.uses.get(one.key), name)
    }
    for (const [base, { table, group }] of await this.#meaning(file, source)) {
      if (group) {
        more(group.words, (base.chain ?? [...base.picked.of, ...base.picked.rest]).join('\n'), base.n || 1)
        const hook = this.#hookFor(file, source, base)
        const key = hook && JSON.stringify([hook.text, hook.lines])
        if (hook) group.hooks.set(key, { ...hook, n: (group.hooks.get(key)?.n ?? 0) + 1 })
        continue
      }
      const [local, ...keys] = base.chain
      const from = topsOf(source.ast).has(local) ? null : source.imports.find((i) => i.local === local && !i.typeOnly)
      const there = from ? await this.project.resolveFile(from.source, file) : file
      const key = `${there}#${from?.imported ?? ''}#${keys.join('\n')}${from ? '' : `#${local}`}`
      const form = table.forms.get(key) ?? { file: there, imported: from?.imported ?? null, keys, local, sources: new Map(), n: 0 }
      form.n += base.n || 1
      if (from) more(form.sources, from.source)
      table.forms.set(key, form)
    }
  }
  /** Which table, or which of those that go by the theme, each base of a file is. @returns {Promise<Map<object, { table?: Table, group?: Group }>>} */
  async #meaning(file, source) {
    const found = this.met.get(source.ast)
    if (found) return found
    const all = new Map()
    for (const base of basesIn(source).all) {
      const [root] = base.chain ?? base.picked.of
      const isTop = base.homes.get(root) === null
      if (isTop && base.chain) {
        const at = await this.names.find(file, base.chain)
        // `import * as Colors` has all the constants of a file.
        const whole = base.chain.length === 1 ? source.imports.find((i) => i.local === root && i.imported === '*') : null
        const table = whole ? this.loose.get(await this.project.resolveFile(whole.source, file)) : at && this.tables.get(keyFor(at.file, at.way))
        if (table && (!whole || [...base.keys.keys()].some((key) => table.colors.has(key)))) all.set(base, { table })
      } else if (isTop) {
        const group = await this.#pickedFrom(file, base.picked)
        if (group) all.set(base, { group })
      } else if (base.chain) {
        const group = await this.#themeOf(file, source, base)
        if (group) all.set(base, { group })
      }
    }
    this.met.set(source.ast, all)
    return all
  }
  async #pickedFrom(file, { of, rest }) {
    const at = await this.names.find(file, of)
    const isPart = (table) => table.file === at.file && table.way.length === at.way.length + 1 + rest.length && at.way.every((step, i) => table.way[i] === step) && rest.every((step, i) => table.way[at.way.length + 1 + i] === step)
    return (at && this.groups.find(({ modes }) => [...modes.values()].some(isPart))) ?? null
  }
  /** What a component goes by that it has from elsewhere: `theme` of `const theme = useTheme()`. All that it asks of that has to be there, and some of it is a colour. */
  async #themeOf(file, source, base) {
    const fits = (tables) => [...base.keys.keys()].every((key) => tables.some(({ names, isOpen }) => isOpen || names.has(key))) && [...base.keys].some(([key, takes]) => takes && tables[0].colors.has(key))
    const [root, ...keys] = base.chain
    const from = await this.#tracedTo(file, source, base.homes.get(root), root, keys)
    if (from.picked) return this.#pickedFrom(file, from.picked)
    const groups = this.groups.filter(({ modes }) => fits([...modes.values()]))
    const same = groups.find(({ rest }) => String(rest) === String(from.rest))
    if (same || (groups.length && !from.isForeign)) return same ?? groups[0]
    // A theme that has one look only. It goes by the same names there as the component has for it.
    const way = (from.rest.length || from.isForeign ? from.rest : [root]).join('\n').toLowerCase()
    const one = [...this.tables.values()].find((table) => !table.group && way && `\n${table.way.join('\n')}`.toLowerCase().endsWith(`\n${way}`) && fits([table]))
    return one ? this.#group(new Map([['', one]]), from.rest) : null
  }
  /** Where a name of a function comes from: what it is picked from, or the call that gives it with the names that lead on from there. What a library gives `isForeign`. */
  async #tracedTo(file, source, home, name, rest, deep = 0) {
    let node = valueIn(home, name)?.value
    for (let i = deep; node && i < 8; i++) {
      const e = bare(node)
      const picked = pickedIn(e)
      if (picked) return { picked: { of: picked.of, rest: [...picked.rest, ...rest] }, rest }
      const key = isMember(e) ? keyOf(e) : null
      if (key !== null) {
        rest = [key, ...rest]
        node = e.object
        continue
      }
      if (e.type === 'Identifier') {
        const next = homeOf(wayFrom(source.ast.program, e), e.name)
        return next ? this.#tracedTo(file, source, next, e.name, rest, i + 1) : { rest }
      }
      const called = e.type === 'CallExpression' ? bare(e.callee).name : undefined
      const from = called && source.imports.find((i) => i.local === called)
      return { rest, isForeign: Boolean(from) && !(await this.project.resolveFile(from.source, file)) && !/^use(Context|Memo|Selector|Store)$/.test(called) }
    }
    return { rest }
  }
  /** How a component gets what it goes by, where any other one may get it the same way: `theme` after `const theme = useTheme()`, and `Colors[scheme ?? 'light']` after `const scheme = useColorScheme()`. */
  #hookFor(file, source, { text, homes }) {
    const [lines, asks] = [new Map(), new Set()]
    for (const [name, home] of homes) {
      const its = home ? linesFor(source, home, name) : { lines: [], asks: [name] }
      if (!its) return null
      for (const one of its.lines) lines.set(one.name, one)
      for (const one of its.asks) asks.add(one)
    }
    const needs = [...asks].map((name) => source.imports.find((i) => i.local === name && !i.typeOnly))
    // A call in the middle of a tag is not for everywhere.
    if (!lines.size || /\(/.test(text) || needs.some((one) => !one)) return null
    return { text, lines: [...lines.values()], needs: needs.map(({ local, imported, source: from }) => ({ local, imported, source: from, by: file })) }
  }

  /** Gives each colour the name that the code has for it most of the time. Those that go by the theme have one for all of its looks. */
  #name() {
    const isUsed = ({ forms }) => forms.size > 0
    const all = [...this.tables.values()]
    // A table goes together with the others of its constant.
    const used = new Set(all.filter(isUsed).map(({ file, way }) => keyFor(file, way.slice(0, 1))))
    const isOpen = ({ file, way }) => way[0] === 'default' || [...this.names.sourceOf(file).exports.values()].includes(way[0])
    const isNear = (table) => isUsed(table) || used.has(keyFor(table.file, table.way.slice(0, 1)))
    const isNone = !used.size && !this.groups.length
    const families = [
      ...this.groups.map((group) => ({ group, table: group.usual, n: sumOf(group.words), words: mostOf(group.words).split('\n'), isOffered: true })),
      ...all.flatMap((table) => {
        const isOffered = (isNear(table) || (isNone && isOpen(table) && CALLED.test(`${table.file} ${table.way.join(' ')}`))) && !this.groups.includes(table.group)
        if (!isOffered && !isUsed(table)) return []
        const form = this.#formOf(table)
        return form ? [{ group: null, table, n: [...table.forms.values()].reduce((sum, { n }) => sum + n, 0), words: [form.local, ...form.keys], isOffered }] : []
      }),
    ]
    const weight = new Map()
    for (const { words: [root], n } of families) more(weight, root, n)
    for (const { group, table, words, isOffered } of families.toSorted((a, b) => Number(b.isOffered) - Number(a.isOffered) || weight.get(b.words[0]) - weight.get(a.words[0]))) {
      const base = words.join('.')
      if (group) group.name = base
      for (const key of table.colors.keys()) {
        const name = `${base}.${key}`
        if (this.tokens.has(name) || !/^[\w$.-]+$/.test(name)) continue
        this.tokens.set(name, { name, key, table, group })
        if (isOffered) this.offered.push(name)
      }
    }
    for (const table of this.loose.values()) this.#nameLoose(table, isNone)
  }
  #nameLoose(table, isNone) {
    const { file, uses, forms, colors } = table
    const open = new Map([...this.names.sourceOf(file).exports].map(([given, local]) => [local, given]))
    const [whole] = [...forms.values()].toSorted((a, b) => b.n - a.n)
    // They are for others when these take some of them, or when nothing else has colours and the file is called by them.
    const isShared = uses.size > 0 || whole || (isNone && !this.offered.length && CALLED.test(file))
    for (const key of colors.keys()) {
      const name = whole && whole.n > sumOf([...uses].map(([, names]) => [null, sumOf(names)])) ? `${whole.local}.${key}` : (mostOf(uses.get(key) ?? []) ?? open.get(key) ?? key)
      if (this.tokens.has(name)) continue
      this.tokens.set(name, { name, key, table, group: null, isLoose: true })
      if (isShared && open.has(key)) this.offered.push(name)
    }
  }
  /** How a table is asked for most often, or how it can be. */
  #formOf(table, isMeant = (/** @type {Form} */ _form) => true) {
    const [most] = [...table.forms.values()].filter(isMeant).toSorted((a, b) => b.n - a.n)
    if (most) return most
    const [name, ...keys] = table.way
    const beside = [...this.tables.values()].filter(({ file, way, forms }) => file === table.file && way[0] === name && forms.size).flatMap(({ forms, way }) => [...forms.values()].flatMap((form) => (String(form.keys) === String(way.slice(1)) && isMeant(form) ? [{ ...form, keys, n: 0 }] : [])))
    return beside[0] ?? this.#formAt(table)
  }
  /** The same where nobody has asked for it yet: right from the file that it stands in. */
  #formAt(table) {
    const { exports } = this.names.sourceOf(table.file)
    const [name, ...keys] = table.way
    const imported = name === 'default' ? name : [...exports].find(([, local]) => local === name)?.[0]
    const stem = plainly(table.file).replace(/(\/index)?\.[^/.]+$/, '').split('/').at(-1).replace(/[^\w$]+(\w)/g, (_, letter) => letter.toUpperCase())
    return { file: table.file, imported: imported ?? null, keys, local: imported === 'default' ? (name === 'default' ? stem : name) : (imported ?? name), sources: new Map(), n: 0 }
  }

  /** What each colour is, in a theme or in the usual one. */
  valueOf({ key, table, group }, mode = '') {
    return ((group ? group.modes.get(mode) : null) ?? table).colors.get(key)?.value ?? null
  }
  values() {
    return Object.fromEntries([...this.tokens.values()].map((token) => [token.name, this.valueOf(token)]))
  }

  /** The colour that a piece of the code stands for, by its name. */
  async nameAt(file, source, node, deep = 0) {
    const { base, key: asked, name, home } = basesIn(source).asked.get(bare(node)) ?? {}
    if (home) { const its = valueIn(home, name)?.value; return its && deep < 4 ? this.nameAt(file, source, its, deep + 1) : null }
    const loose = name ? await this.#looseAt(file, name) : null
    const key = loose?.key ?? asked
    const { table, group } = loose ?? (base && (await this.#meaning(file, source)).get(base)) ?? {}
    if (!table && !group) return null
    for (const token of this.tokens.values()) if (token.key === key && (group ? token.group === group : token.table === table && !token.group)) return token.name
    return null
  }

  /**
   * How a place in the code says one of the colours. Null where it cannot: a style outside of any component knows nothing of a theme.
   * @param {ReturnType<typeof import('../parse.js').parseModule>} live
   * @param {import('@babel/types').Node} node what it is to stand in
   * @returns {Promise<{ text?: string, needs?: object[], hooks?: { name: string, line: string, into: string }[] } | null>} `needs` are names of other files, and `hooks` lines for the component. Without a `text` the code has no name for it there, and
   *   it is said as it is
   */
  async say(live, node, name) {
    const token = this.tokens.get(name)
    if (!token) return null
    const way = wayFrom(live.ast.program, node)
    const textOf = (chain) => written([...chain, token.key], quoteOf(live))
    const { group, table } = token
    if (token.isLoose) return this.#sayLoose(live, way, token, textOf)
    const said = group && (await this.#sayThemed(live, way, group, textOf))
    // A theme that never changes may be asked for where no component is around.
    return said || (group?.modes.size > 1 ? null : this.#sayFixed(live, way, table, textOf))
  }
  async #sayFixed(live, way, table, textOf) {
    const isFree = (root) => homeOf(way, root) === null
    const forms = [...table.forms.values()].toSorted((a, b) => b.n - a.n)
    for (const { file, imported, keys, local } of forms) {
      if (imported === null) {
        if (file === live.file && isFree(local)) return { text: textOf([local, ...keys]) }
        continue
      }
      for (const i of live.imports) if (i.imported === imported && !i.typeOnly && isFree(i.local) && (await this.project.resolveFile(i.source, live.file)) === file) return { text: textOf([i.local, ...keys]), needs: [{ component: i.local, imported, importPath: i.source }] }
    }
    if (table.file === live.file) return table.way[0] !== 'default' && isFree(table.way[0]) ? { text: textOf(table.way) } : null
    // Its own file may be the only one that has asked for it by now.
    for (const form of [this.#formOf(table, ({ imported }) => imported !== null), this.#formAt(table)]) {
      if (form.imported === null || !isFree(form.local) || (await this.names.leadsTo(form.file, live.file))) continue
      const source = await this.#sourceFor(live.file, form.file, [...form.sources].toSorted(([, a], [, b]) => b - a).map(([source]) => source))
      return { text: textOf([form.local, ...form.keys]), needs: [{ component: form.local, imported: form.imported, importPath: source }] }
    }
    // What has no name there is said as it is.
    return {}
  }
  /** `PRIMARY`, or `Colors.PRIMARY` where a file has all of them by one name. */
  async #sayLoose(live, way, { key, table, name }, textOf) {
    const isFree = (root) => homeOf(way, root) === null
    if (table.file === live.file) return isFree(key) ? { text: key } : null
    const imported = [...this.names.sourceOf(table.file).exports].find(([, local]) => local === key)?.[0]
    if (!imported) return null
    for (const i of live.imports) {
      if (i.typeOnly || !['*', imported].includes(i.imported) || !isFree(i.local) || (await this.project.resolveFile(i.source, live.file)) !== table.file) continue
      return { text: i.imported === '*' ? textOf([i.local]) : i.local, needs: [{ component: i.local, imported: i.imported, importPath: i.source }] }
    }
    if (await this.names.leadsTo(table.file, live.file)) return {}
    const [whole] = name.includes('.') ? [...table.forms.values()] : []
    const local = whole?.local ?? imported
    return isFree(local) ? { text: whole ? textOf([local]) : local, needs: [{ component: local, imported: whole ? '*' : imported, importPath: await this.#sourceFor(live.file, table.file, [...(whole?.sources.keys() ?? [])]) }] } : {}
  }
  /** What a file calls another one by: as the others do, or by the way to it. */
  async #sourceFor(file, to, sources) {
    for (const source of sources) if (!source.startsWith('.') && (await this.project.resolveFile(source, file)) === to) return source
    return relativeImport(file, plainly(to).replace(/(?<=[^/])(\/index)?\.[cm]?[jt]sx?$/, ''))
  }
  async #sayThemed(live, way, group, textOf) {
    const at = way.at(-1)
    const component = [...live.components.values()].find(({ fn, root }) => root && way.includes(fn.body))
    const body = component?.fn.body.type === 'BlockStatement' ? component.fn.body : null
    const onDisk = this.project.read(live.file).elements
    /** The lines go with it: what is there now may have come with another draft. So may the block that the component starts with, and it goes by one that has been there all along. */
    const into = component && ([...live.elements.values()].find(({ id, owner }) => owner === component.name && onDisk.get(id)?.owner === owner)?.id ?? component.root)
    const lineIn = (lines) => lines.map(({ name, line }) => ({ name, line, into }))
    for (const [base, its] of await this.#meaning(live.file, live)) {
      if (its.group !== group || ![...base.homes].every(([name, home]) => homeOf(way, name) === home)) continue
      // It has to be there by then.
      const isMade = [...base.homes].every(([name, home]) => { const line = home && valueIn(home, name)?.line; return !line || line.end <= at.start || way.at(-1) === home || way.some((node) => node !== home && /Function/.test(node.type) && node.start > line.end) })
      if (!isMade) continue
      const hook = body && [...base.homes.values()].every((home) => home === null || home === body) ? this.#hookFor(live.file, live, base) : null
      return { text: textOf(base.chain ?? [base.text]), ...(hook && { needs: hook.needs.map(({ local, imported, source }) => ({ component: local, imported, importPath: source })), hooks: lineIn(hook.lines) }) }
    }
    // What a component gives to the ones in it, it does not have itself yet.
    const isAbove = body && holdsProvider(body)
    if (!body || (await this.#isCalled(live, component.name))) return null
    const tops = topNames(live.ast)
    /** Nobody has such a name there yet, or it is the same. */
    const fits = (one) => { const home = homeOf(way, one.name); return home === null ? !tops.has(one.name) : home === body && hasLine(live, body, one) === true }
    for (const { text, lines, needs } of [...group.hooks.values()].toSorted((a, b) => b.n - a.n)) {
      if (!lines.every(fits) || (isAbove && lines.some(({ line }) => !/= useColorScheme\(\)/.test(line) && /\buse[A-Z]\w*\(/.test(line)))) continue
      const asked = await Promise.all(needs.map(async (one) => ({ ...one, to: await this.project.resolveFile(one.source, one.by) })))
      // The file that makes a hook has it without asking.
      const [far, own] = [asked.filter(({ to }) => to !== live.file), asked.filter(({ to }) => to === live.file)]
      if (own.some(({ local, imported }) => live.exports.get(imported) !== local || !tops.has(local))) continue
      const taken = await Promise.all(far.map(async ({ local, imported, source, to }) => ({ component: local, imported, importPath: to ? await this.#sourceFor(live.file, to, [source]) : source })))
      return { text: textOf([text]), needs: taken, hooks: lineIn(lines) }
    }
    return null
  }
  /** Whether a component is called somewhere like any function. A hook in it ends the app with an error. */
  async #isCalled({ file }, name) {
    const meet = async () => {
      const all = new Set()
      for (const [, live] of this.names.lives) if (live.ast?.program) for (const one of calledIn(live)) all.add(await this.project.componentKey(one, live, this.names.lives))
      return all
    }
    return (await (this.called ??= meet())).has(`${file}#${name}`)
  }
  /** The themes whose colours a place in the code can say, by their names. */
  async themesAt(live, node) {
    const names = []
    for (const { name, usual } of this.groups) {
      const [key] = usual.colors.keys()
      if (await this.say(live, node, `${name}.${key}`)) names.push(name)
    }
    return names
  }

  /** What the code calls the colour at a place, and where nobody calls it anything, the way to it. */
  #called({ file, way }) {
    const key = keyFor(file, way.slice(0, -1))
    return [...this.tokens.values()].find((token) => token.table.key === key && !token.group && token.key === way.at(-1))?.name ?? way.join('.')
  }
  /** The palettes: colours that others go by, each with all that stand beside it. */
  #raw() {
    const all = new Map()
    for (const { table, group, key } of this.offered.map((name) => this.tokens.get(name))) for (const its of group ? group.modes.values() : [table]) {
      const of = its.colors.get(key)?.of
      if (!of) continue
      const beside = this.tables.get(keyFor(of.file, of.way.slice(0, -1)))
      const near = beside ? [...beside.colors.values()].filter((said) => !said.of) : [{ ...of, value: its.colors.get(key).value }]
      for (const { file, way, value } of near) if (!all.has(keyFor(file, way))) all.set(keyFor(file, way), { file, way, value, name: this.#called({ file, way }) })
    }
    return all
  }

  /** The colours of the whole app in each of its themes, the way that the editor knows them from a site. @returns {import('../skin.js').Skin} */
  skin() {
    const names = new Map([['', 'Светлая'], ['dark', 'Тёмная']])
    const ids = [...new Set(['', ...this.groups.flatMap(({ modes }) => [...modes.keys()])])]
    const raw = this.#raw()
    const colors = this.offered.flatMap((name) => {
      const { key, table, group } = this.tokens.get(name)
      const values = Object.fromEntries(ids.flatMap((id) => {
        const said = (group?.modes.size > 1 ? group.modes.get(id) : table)?.colors.get(key)
        return said ? [[id, { at: [{ file: said.file, way: said.way, value: said.chain?.join('.') ?? said.value }], color: said.value, ...(said.of && { of: raw.get(keyFor(said.of.file, said.of.way))?.name }) }]] : []
      }))
      // One of a palette is there as such.
      const isRaw = !group && raw.has(keyFor(table.file, [...table.way, key]))
      return isRaw ? [] : [{ name, prop: name, within: null, values, ...(!(group?.modes.size > 1) && { isConst: true }) }]
    })
    return { themes: ids.map((id) => ({ id, name: ids.length > 1 ? (names.get(id) ?? id) : '' })), colors, raw: [...raw.values()], corners: [] }
  }

  /**
   * What to write for another colour in a line of these tables: the name that the palette has for it where the line goes by one of its names, and the colour itself anywhere else.
   * @param {{ file: string, way: string[] }} at
   * @param {string} value a colour, or the name of one of the palette
   * @returns {{ value: string, isName?: true }}
   */
  wordFor({ file, way }, value) {
    const raws = [...this.#raw().values()]
    const named = raws.find(({ name }) => name === value)
    const { chain, of } = this.tables.get(keyFor(file, way.slice(0, -1)))?.colors.get(way.at(-1)) ?? {}
    // Its neighbours go by the same names but for the last one. That has to be there without another import.
    const isNear = of && chain.at(-1) === of.way.at(-1) && (chain.length > 1 || of.file === file)
    const same = isNear && raws.find((raw) => raw.file === of.file && isSameWay(raw.way.slice(0, -1), of.way.slice(0, -1)) && (named ? raw === named : sameColor(raw.value, value)) && raw.way.at(-1).indexOf('.') < 0)
    if (same) return { value: [...chain.slice(0, -1), same.way.at(-1)].join('.'), isName: true }
    if (!named && !isColor(value)) throw new EditError('Такого цвета в приложении нет.')
    return { value: named?.value ?? value }
  }
}

const MAY_CALL = /\brender\w*\s*[=:]\s*\{?\s*[A-Z]|\.(map|flatMap)\(\s*[A-Z]|(?<![\w$.<])[A-Z][\w$]*\(/
const calls = new WeakMap()
/** Components that a file does not put into a tag but calls, or gives to what does: `renderItem={Row}`, `list.map(Row)` and `Row()`. */
function calledIn({ ast, code }) {
  if (calls.has(ast)) return calls.get(ast)
  const all = new Set()
  const visit = (node) => {
    const isCall = /^(Optional)?CallExpression$/.test(node.type)
    const its =
      isCall && isMember(node.callee) && /^(map|flatMap)$/.test(keyOf(node.callee)) ? node.arguments[0]
      : isCall ? node.callee
      : node.type === 'JSXAttribute' && /^render/.test(node.name.name) ? node.value?.expression
      : node.type === 'ObjectProperty' && /^render/.test(nameOf(node)) ? node.value
      : null
    if (its?.type === 'Identifier' && /^[A-Z]/.test(its.name)) all.add(its.name)
    for (const child of children(node)) visit(child)
  }
  if (MAY_CALL.test(code)) visit(ast.program)
  calls.set(ast, all)
  return all
}

const last = new WeakMap()
/** The colours that an app has names for. They are looked for anew only when its code is another one. @returns {Promise<Colors>} */
export async function colorsOf(project, lives) {
  const names = new Names(project, lives)
  const aside = project.thatSay(project.filesLike(CODE).filter((file) => !lives.has(file)), (file, code) => SAYS.test(code) || CALLED.test(file), 'colors')
  const files = [...lives.keys(), ...aside].filter((file) => names.sourceOf(file)?.ast?.program)
  const trees = files.map((file) => names.sourceOf(file).ast)
  const before = last.get(project)
  if (before?.trees.length === trees.length && before.trees.every((ast, i) => ast === trees[i])) return before.colors
  const colors = await new Colors(project, names, files).meet()
  last.set(project, { trees, colors })
  return colors
}
