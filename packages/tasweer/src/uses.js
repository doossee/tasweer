// A template of Angular knows only what its class takes for it: `imports: [Button]`. Here the two are kept together, so that nobody has to think of it.
import { tags } from './angularfile.js'
import { EditError } from './errors.js'
import { addImports, used } from './imports.js'
import { indentAt, lineStart } from './layout.js'
import { classesIn, said } from './selectors.js'

const { compare } = new Intl.Collator('en', { caseFirst: 'upper', numeric: true })
const keyOf = ({ file, source, name }) => `${file ?? source}#${name}`

/**
 * What the templates of a file have come to use, and what they do no longer.
 * @typedef {object} Ask
 * @property {string} file where the class is that has to take something, and `owner` its name. It is the class of the template, or the module that this one belongs to
 * @property {string} owner
 * @property {{ component: string, imported: string, importPath: string | null }[]} add
 * @property {string[]} drop names in that file
 * @param {object} mod the file with its drafts
 * @param {object | null} before the same file on the disk
 * @returns {Ask[]}
 */
export function asksOf(mod, before) {
  const known = tags()
  return [...mod.components.values()].flatMap(({ name, fn }) => {
    const by = known.classOf(mod.file, name)
    const taker = known.takerOf(by)
    if (!fn.uses || !taker) return []
    const was = before?.components.get(name)?.fn.uses ?? new Map()
    const [fresh, gone] = [[...fn.uses.values()].filter((one) => !was.has(one.name)), [...was.values()].filter((one) => !fn.uses.has(one.name))]
    const reached = fresh.length ? known.reaches(by) : null
    const add = fresh.filter((one) => !reached.has(keyOf(one)) && keyOf(one) !== keyOf(by)).map((one) => {
      const giver = known.giverOf(one)
      return { component: giver.name, imported: giver.name, importPath: giver.file === taker.file ? null : known.pathTo(keyOf(giver), taker.file) }
    })
    // A module may take them for its other components.
    const drop = taker === by ? taker.uses.filter((local) => gone.some((one) => known.keyOf(taker.file, local) === keyOf(one))) : []
    return add.length || drop.length ? [{ file: taker.file, owner: taker.name, add, drop }] : []
  })
}

/** The settings of a class of the file: what stands in `@Component({ … })`. */
function settingsOf(mod, name) {
  for (const line of mod.ast.program.body) {
    const node = line.declaration ?? line
    if (node.id?.name === name && node.settings) return node.settings
  }
  return classesIn(mod.ast).find((one) => one.name === name)?.meta ?? null
}
const nameOf = (p) => p.key?.name ?? p.key?.value
const lineOf = (code, { start }) => !code.slice(lineStart(code, start), start).trim()

/** Takes a setting out of an object of the code, with its line when it has one of its own. */
function cutSetting(s, code, object, setting) {
  const rest = code.slice(setting.end).match(/^[ \t]*,?[ \t]*(\r?\n)?/)[0]
  if (lineOf(code, setting) && rest.includes('\n')) return s.remove(lineStart(code, setting.start), setting.end + rest.length)
  const i = object.properties.indexOf(setting)
  const next = object.properties[i + 1]
  s.remove(i && !next ? object.properties[i - 1].end : setting.start, next ? next.start : setting.end)
}

/** Writes a list of the code anew, the way that it was written. */
function putList(s, code, { start, end, elements }, texts) {
  const isRows = elements.length > 0 && elements.every((one) => lineOf(code, one))
  const last = elements.at(-1)
  const isOpen = last && /^\s*,/.test(code.slice(last.end, end))
  const indent = isRows ? indentAt(code, elements[0].start) : ''
  s.overwrite(start, end, isRows ? `[\n${texts.map((one) => indent + one).join(',\n')}${isOpen ? ',' : ''}\n${indentAt(code, end - 1)}]` : `[${texts.join(', ')}]`)
}

/**
 * Tells a class what its template uses by now. The import of what has gone stays: something new may have come into the same line (imports.js, `tidied`).
 * @param {import('./pen.js').Pen} s
 * @param {Pick<Ask, 'owner' | 'add' | 'drop'>} ask
 */
export function giveUses(s, mod, { owner, add, drop }) {
  const { code } = mod
  const settings = settingsOf(mod, owner)
  if (!settings) throw new EditError(`Настройки ${owner} собираются в коде, поэтому подключить к нему компонент не получится. Попросите Claude.`)
  const list = said(settings, 'imports')
  // A tag stands in the tree under the name of its class, which is what is to come.
  const taken = new Set([...mod.names, ...[...used(mod.ast)].filter((name) => !mod.imports.some((i) => i.meant && i.local === name))])
  const locals = addImports(s, mod, add, null, taken)
  const elements = list?.type === 'ArrayExpression' ? list.elements.filter(Boolean) : []
  const has = (name) => elements.some((e) => e.name === name)
  const fresh = new Map(add.map(({ component, importPath }) => [locals.get(component), importPath]).filter(([name]) => !has(name)))
  const names = [...fresh.keys()].join(', ')
  if (list && list.type !== 'ArrayExpression') {
    // `imports: CARD` is a list that is made elsewhere.
    if (fresh.size) s.appendLeft(list.start, '[').appendRight(list.end, `, ${names}]`)
    return
  }
  if (!list) {
    if (!fresh.size) return
    const all = settings.properties
    const beside = all.findLast((p) => /^(selector|standalone)$/.test(nameOf(p)))
    const text = `imports: [${names}]`
    if (beside) {
      const isRow = lineOf(code, beside)
      s.appendLeft(beside.end, `,${isRow ? `\n${indentAt(code, beside.start)}` : ' '}${text}`)
    } else if (all.length) s.appendLeft(all[0].start, `${text},${lineOf(code, all[0]) ? `\n${indentAt(code, all[0].start)}` : ' '}`)
    else s.appendLeft(settings.start + 1, ` ${text} `)
    return
  }
  const gone = elements.filter((e) => drop.includes(e.name))
  if (!fresh.size && !gone.length) return
  const left = elements.filter((e) => !gone.includes(e))
  if (!left.length && !fresh.size) return cutSetting(s, code, settings, settings.properties.find((p) => p.value === list))
  // Where they stand in the order of the alphabet, new ones take their places in it.
  const isSorted = left.length > 1 && left.every((e, i) => e.type === 'Identifier' && (!i || compare(left[i - 1].name, e.name) <= 0))
  const texts = elements.flatMap((e) => {
    if (left.includes(e)) return [code.slice(e.start, e.end)]
    // One that comes instead of another of its package stands where that one stood.
    const from = mod.imports.find((i) => i.local === e.name)?.source
    const [name] = isSorted ? [] : ([...fresh].find(([, source]) => source !== null && source === from) ?? [])
    fresh.delete(name)
    return name ? [name] : []
  })
  for (const name of fresh.keys()) {
    const at = isSorted ? texts.findIndex((one) => compare(one, name) > 0) : -1
    texts.splice(at < 0 ? texts.length : at, 0, name)
  }
  putList(s, code, list, texts)
}

/** What a file of Angular needs so that its own templates work, and what it had only for something that has gone from them. */
export const ownAsks = (mod, before) => (mod.sfc?.lang === 'angular' ? asksOf(mod, before).filter(({ file }) => file === mod.file) : [])
