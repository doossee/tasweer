// One place of a component gets a look of its own: what is changed for it is seen there and nowhere else.
import { randomBytes } from 'node:crypto'
import { propertyOf, splitClass } from './classes.js'
import { EditError } from './errors.js'
import { bornId, missing, unmarked } from './ids.js'
import { everyClass } from './looks.js'
import { freeNames, namesOf, renamed } from './names.js'
import { sheetsOf } from './pieces.js'
import { fileOf } from './renames.js'
import { HOLDS, canLend, facesOf, takes } from './worn.js'

const newId = () => randomBytes(4).toString('hex')
const upper = (name) => name[0].toUpperCase() + name.slice(1)
const lower = (name) => name[0].toLowerCase() + name.slice(1)
/** The words of a name apart from each other: `Stat-Card` for StatCard. */
const parted = (name, by) => name.replace(/([a-z\d])([A-Z])|([A-Z])([A-Z][a-z])/g, `$1$3${by}$2$4`)

/** A line of a file without its `export`. */
const madeIn = (line) => line.declaration ?? line
const namesIn = (line) => {
  const { id, declarations = [] } = madeIn(line)
  return id ? [id.name] : declarations.flatMap((one) => [...namesOf(one.id)])
}
/** `Card.displayName = "Card"`: a line that adds something to a component. */
const isAbout = ({ expression }, name) => expression?.type === 'AssignmentExpression' && expression.left.type === 'MemberExpression' && expression.left.object.name === name
const holds = (line, at) => at >= line.start && at < line.end

/** The lines that a component is made of, in their order: itself, its other types, and what is added to it later. */
function linesOf({ ast, components, code }, name) {
  const component = components.get(name)
  if (!component) throw new EditError('Этого компонента в коде уже нет.')
  const { body } = ast.program
  const home = body.find((line) => holds(line, component.start))
  const isWrapped = body.some(({ type, declaration: d }) => type === 'ExportDefaultDeclaration' && d.type === 'CallExpression' && freeNames(d).includes(name) && !/^(React\.)?(memo|forwardRef)\b/.test(code.slice(d.start, d.end)))
  if (String(namesIn(home)) !== name || isWrapped) throw new EditError(`${name} собирается в коде из частей, и отдельной копии у него не сделать. Поручите это Claude.`)
  return body.filter((line) => line === home || (madeIn(line).type === 'TSDeclareFunction' && namesIn(line)[0] === name) || isAbout(line, name))
}

/** The lines beside a component that its look comes from, `const TONES = { red: "bg-red-50" }`, and those that lead to them. */
function looksBeside(mod, name, own) {
  const others = mod.ast.program.body.filter((line) => !own.includes(line) && !/^TS(Interface|TypeAlias)Declaration$/.test(madeIn(line).type) && !namesIn(line).some((one) => mod.components.has(one)))
  const made = new Map(others.flatMap((line) => namesIn(line).map((one) => [one, line])))
  const words = [...mod.elements.values()].filter((el) => el.owner === name).flatMap((el) => el.className?.parts ?? []).flatMap((part) => part.ways ?? [part]).filter(Boolean)
  const dresses = new Set([...others.filter((line) => words.some(({ start }) => holds(line, start))), ...[...mod.cvas.keys()].flatMap((one) => made.get(one) ?? [])])
  const asked = (line) => freeNames(line).flatMap((one) => made.get(one) ?? [])
  const leads = (line, met = new Set()) => dresses.has(line) || (!met.has(line) && asked(line).some((one) => leads(one, met.add(line))))
  const found = new Set()
  const visit = (line) => {
    for (const one of asked(line)) {
      if (found.has(one) || !leads(one)) continue
      found.add(one)
      visit(one)
    }
  }
  own.forEach(visit)
  return [...found]
}

/** All that a copy is made of. */
function partsOf(mod, name) {
  const own = linesOf(mod, name)
  const looks = looksBeside(mod, name, own)
  return { own, looks, all: [...own, ...looks].sort((a, b) => a.start - b.start) }
}

/** What is made of a name for a copy: `TONES` is DASHBOARD_TONES there, and `cardLook` dashboardCardLook. */
const named = (one, prefix) => (/^[A-Z\d_]+$/.test(one) ? `${parted(prefix, '_').toUpperCase()}_${one}` : /^[A-Z]/.test(one) ? prefix + one : lower(prefix) + upper(one))
const freeOf = (name, isTaken) => {
  let n = 1
  while (isTaken(n > 1 ? name + n : name)) n++
  return n > 1 ? name + n : name
}

/**
 * Writes the copy behind the component that it is made of. What the component looks like may stand in names beside it, and the copy gets its own of those.
 * @param {{ name: string, as: string, out?: boolean }} edit `out` when other files need it
 */
export function addTwin(s, mod, { name, as, out }) {
  const { own, looks, all } = partsOf(mod, name)
  const prefix = as.endsWith(name) ? as.slice(0, -name.length) : as
  const names = new Map([[name, as]])
  for (const one of looks.flatMap(namesIn)) names.set(one, freeOf(named(one, prefix), (next) => mod.names.has(next)))
  const texts = all.map((line) => {
    const { start, end } = madeIn(line)
    // A function that a name is given to may have the same name itself, and a component may say what it is called.
    const text = unmarked(mod.code.slice(start, end)).replace(new RegExp(`((?<!^)\\bfunction\\s+|\\.displayName\\s*=\\s*["'\`])${name}\\b`, 'g'), `$1${as}`)
    return `${out && own.includes(line) && !line.expression ? 'export ' : ''}${renamed(text, names)}`
  })
  const gaps = all.slice(1).map((line, i) => (/^\s*\n\s*$/.test(mod.code.slice(all[i].end, line.start)) && !/\n\s*\n/.test(mod.code.slice(all[i].end, line.start)) ? '\n' : '\n\n'))
  s.appendLeft(own.at(-1).end, `\n\n${texts.map((text, i) => text + (gaps[i] ?? '')).join('')}`)
}

/** What a place is called in the name of a copy: "Dashboard" of DashboardPage. */
export const placeIn = (owner, name) => {
  const called = (owner ?? '').replace(/(Page|Screen|View|Route)$/, '')
  return (called.endsWith(name) ? called.slice(0, -name.length) : called) || 'Own'
}

/** Whether a tag comes from a library. */
const isForeign = async (project, mod, tag) => {
  const source = mod.imports.find((i) => i.local === tag.split('.')[0])?.source
  return Boolean(source) && !(await project.resolveFile(source, mod.file))
}

/** What a library calls the whole of something that opens over the page: `Popover.Root`, `DropdownMenu.Sub`. There is no element for it. */
const OVERLAY = /(popover|tooltip|dialog|select|menu|hover-?card|drawer|sheet)$/i
/** Whether a tag only holds others, be it that of a library or a name that the project has for one: `const Popover = Primitive.Root`. */
async function isHolder(project, mod, tag, mods) {
  const [file, name] = (await project.componentKey(tag, mod, mods, true))?.split('#') ?? []
  const home = mods.get(file)
  if (home?.components.has(name)) return false
  const made = home?.ast?.program.body.flatMap((line) => madeIn(line).declarations ?? []).find((one) => one.id.name === name)?.init
  if (home) return made?.type === 'MemberExpression' && isHolder(project, home, home.code.slice(made.start, made.end), mods)
  const { imported, source } = mod.imports.find((i) => i.local === tag.split('.')[0]) ?? {}
  return /\.(Root|Sub)$/.test(tag) && OVERLAY.test(imported === '*' ? source : imported)
}

/** Whether something in a component has its look from a library or from a stylesheet, where a change is for all that are like it. What a class of Tailwind says is changed in the tag. */
async function isDressedApart(project, ruled, mod, name) {
  const all = [...mod.elements.values()].filter(({ owner }) => owner === name)
  if (all.some((el) => everyClass(el.className).some((cls) => ruled.has(cls) && !propertyOf(splitClass(cls).util)))) return true
  for (const { tag, icon } of all) if (!icon && !HOLDS.test(tag) && (await isForeign(project, mod, tag))) return true
  return false
}

/** The class of a place by its name: `dashboard-tabs` for DashboardTabs, and `dashboard-tabs-2` for DashboardTabs2. */
const classFor = (name) => parted(name.replace(/(\D)(\d+)$/, '$1-$2'), '-').toLowerCase()
/** Whether a class is the one that a place gets by its name, or the next one like it. */
const isFor = (one, name) => one.replace(/-\d+$/, '') === classFor(name)
/** All the classes that the stylesheets of the project have rules for. */
const ruledIn = (project) => new Set(sheetsOf(project).rules.flatMap(({ selector }) => selector.match(/(?<=\.)[a-z_][\w-]*/gi) ?? []))

/**
 * Which places have a look of their own by now, each with the class that it goes by. Of several classes it is the one that the fewest places have.
 * @param {import('./project.js').Project} project
 * @param {{ el: object, name: string }[]} blocks with what each of them shows: a component, or a tag of a library
 * @returns {Map<string, string>} by the ids of the blocks
 */
export function marksOf(project, blocks) {
  const all = blocks.map(({ el, name }) => ({ id: el.id, names: everyClass(el.className).filter((one) => isFor(one, placeIn(el.owner, name) + name)) })).filter(({ names }) => names.length)
  const ruled = all.length ? ruledIn(project) : new Set()
  const worn = (one) => all.filter(({ names }) => names.includes(one)).length
  return new Map(all.flatMap(({ id, names }) => names.filter((one) => ruled.has(one)).sort((a, b) => worn(a) - worn(b)).slice(0, 1).map((one) => [id, one])))
}

const ALONE = 'Отдельного вида для этого места в коде не задать. Поручите это Claude.'

/**
 * Gives the places `ids`, all of which show the same component, a look of their own. That may come from another component that it is made of, and `inside`
 * leads on to that: each is a block in the code of the one before. What a library or a stylesheet dresses is told apart by a class that the place gives, and there is
 * still one component for all. Of another one there is a copy for these places from now on.
 * @param {import('./project.js').Project} project
 * @param {{ ids: string[], inside?: string[] }} input
 * @returns {Promise<{ files: string[], key: string | null, mark?: string, born?: Record<string, string>, by?: string }>} `key` is the component that the look of these places comes from
 *   now, null where that is a library, `mark` the class that tells them from the others, and `born` says for each block of the components that were copied which one it is in the copy. `by` is a component
 *   around them that goes on to be the same everywhere
 */
export async function detach(project, { ids, inside = [] }) {
  const livesNow = () => new Map([...project.scan().mods].map(([file, mod]) => [file, project.live(mod)]))
  const lives = livesNow()
  const [one] = ids
  const live = lives.get(fileOf(one))
  const el = live?.elements.get(one)
  if (el && !live.sfc && !live.dart && /^[A-Z]/.test(el.tag) && (await isForeign(project, live, el.tag))) {
    const name = el.tag.replaceAll('.', '')
    return lend(project, { ids, levels: [{ shown: [{ el }], name, prefix: placeIn(el.owner, name), key: null }], lives, ruled: ruledIn(project) })
  }
  const levels = []
  for (const places of [ids, ...inside.map((id) => [id])]) levels.push(await shownAt(project, lives, places))
  const ruled = ruledIn(project)
  const { home, name } = levels.at(-1)
  if (await isDressedApart(project, ruled, home, name)) return lend(project, { ids, levels, lives, ruled })
  // What does more than show something stays one, and then the copy is for all the places where that stands.
  const at = levels.slice(0, -1).findLastIndex((level) => isBusy(level.home, level.name))
  const [first, ...rest] = [ids, ...inside.map((id) => [id])].slice(at + 1)
  return { ...(await copy(project, { ids: first, inside: rest.flat(), livesNow })), ...(at >= 0 && { by: levels[at].key }) }
}

/** So many lines are still easy to have twice. */
const SHORT = 60
/** Whether a component has work to do beside showing something: it asks for data, or remembers what has been pressed. */
function isBusy({ code, components }, name) {
  const { hooks, start, end } = components.get(name)
  return [...hooks].some((one) => !/^use(Translations?|Intl|I18n|T|Locale)$/.test(one)) || code.slice(start, end).split('\n').length > SHORT
}

/** The component that some places show, which has to be the same for all of them. */
async function shownAt(project, lives, ids) {
  const shown = await Promise.all(ids.map(async (id) => {
    const live = lives.get(fileOf(id))
    const el = live?.elements.get(id)
    if (!el) throw missing(id)
    return { id, live, el, key: el.tag.includes('.') ? null : await project.componentKey(el.tag, live, lives) }
  }))
  const [{ key, el }] = shown
  const [file, name] = key?.split('#') ?? []
  const home = lives.get(file)
  if (!home || home.sfc || home.dart || shown.some((one) => one.key !== key)) throw new EditError(ALONE)
  return { shown, key, file, name, home, prefix: placeIn(el.owner, name) }
}

/** Gives places a class, and has all the components on the way take it from there to what is seen. */
async function lend(project, { ids, levels, lives, ruled }) {
  const [{ shown: [{ el }], name, prefix }] = levels
  const { key } = levels.at(-1)
  const worn = [...lives.values()].flatMap(({ elements }) => [...elements.values()]).flatMap(({ id, className }) => everyClass(className).map((one) => ({ one, id })))
  // A class that only these places have does as well, be it from here or one that the project has rules for.
  const isMark = (one) => ruled.has(one) || isFor(one, prefix + name)
  const had = everyClass(el.className).find((one) => isMark(one) && !propertyOf(splitClass(one).util) && worn.every((other) => other.one !== one || ids.includes(other.id)))
  if (had) return { files: [], key, mark: had }
  const mark = classFor(freeOf(prefix + name, (one) => ruled.has(classFor(one)) || worn.some((other) => other.one === classFor(one))))
  const pair = newId()
  const files = new Set()
  const stage = async (edit) => (await project.stage({ ...edit, pair })).files.forEach((file) => files.add(file))
  const { mods } = project.scan()
  /** Whether something in a component comes by a class that its place gives it. */
  const isTaken = async (mod, name, met = []) => {
    const by = takes(mod, name)
    if (!Array.isArray(by)) return by
    for (const { tag } of by) {
      const inner = await project.componentKey(tag, mod, mods)
      if (inner ? !met.includes(inner) && (await isTaken(mods.get(fileOf(inner)), inner.split('#')[1], [...met, inner])) : !(await isHolder(project, mod, tag, mods))) return true
    }
    return false
  }
  const met = new Map()
  /** Has a component take a class, together with those that are all that it shows. Tells whether it does now, or null where it shows nothing beside what it is given to hold. */
  const pass = async (key) => {
    const [file, name] = key.split('#')
    const home = lives.get(file)
    // One that takes it only since another place has been told apart needs it for this one too.
    if (await isTaken(mods.get(file), name)) return true
    if (met.has(key)) return met.get(key)
    met.set(key, false)
    const [but, holds, asked] = [[], [], new Set()]
    for (let next; (next = facesOf(home, name, holds).find(({ tag }) => !asked.has(tag))); asked.add(next.tag)) {
      const inner = await project.componentKey(next.tag, home, lives)
      const isOn = inner ? await pass(inner) : (await isHolder(project, home, next.tag, lives)) ? null : true
      if (isOn === null) holds.push(next.tag)
      else if (!isOn) but.push(next.tag)
    }
    if (!facesOf(home, name, holds).length) met.set(key, null)
    else if (canLend(home, name, { but, holds })) {
      await stage({ type: 'lend', file, name, ...(but.length && { but }), ...(holds.length && { holds }), quiet: true })
      met.set(key, true)
    }
    return met.get(key)
  }
  for (const level of levels.toReversed()) if (level.key && !(await pass(level.key))) throw new EditError(ALONE)
  for (const id of ids) await stage({ type: 'wear', id, name: mark, component: name, quiet: id !== ids[0] })
  return { files: [...files], key, mark }
}

/** Gives places a copy of the component that they show, and of all that leads on from there to what is seen. */
async function copy(project, { ids, inside, livesNow }) {
  const pair = newId()
  const files = new Set()
  const born = {}
  let [places, prefix, key] = [ids, null, null]
  for (const next of [...inside, null]) {
    const lives = livesNow()
    const { shown, file, name, home, prefix: first } = await shownAt(project, lives, places)
    prefix ??= first
    const as = freeOf(prefix + name, (one) => home.names.has(one) || shown.some(({ live }) => live.names.has(one)) || [...lives.values()].some(({ components }) => components.has(one)))
    const { all } = partsOf(home, name)
    /** The blocks of the copy have the order of those that they are made of. */
    const order = [...home.elements.values()].filter(({ node }) => all.some((line) => holds(line, node.start))).map(({ id }) => id)
    const out = shown.some(({ live }) => live.file !== file)
    for (const one of (await project.stage({ type: 'twin', file, name, as, ...(out && { out }), pair })).files) files.add(one)
    const { uid } = project.edits.findLast((e) => e.type === 'twin' && e.file === file && e.as === as)
    key = `${file}#${as}`
    for (const { id, el } of shown) {
      const now = livesNow()
      const live = now.get(fileOf(id))
      const from = live.imports.find((i) => i.local === el.tag)?.source
      const need = from && (await project.exported(await project.resolveFile(from, live.file), as, now)) === key ? { component: as, imported: as, importPath: from } : await project.wanted(key, live, now)
      for (const one of (await project.stage({ type: 'swap', id, name, ...need, pair, quiet: true })).files) files.add(one)
    }
    order.forEach((id, n) => (born[id] = bornId(file, uid, n)))
    places = [born[next]]
  }
  return { files: [...files], key, born }
}
