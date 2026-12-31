// A template of Angular knows only what its class takes for it: `imports: [Button]`. Here the two are kept together, so that nobody has to think of it.
import { tags } from './angularfile.js'
import { EditError } from './errors.js'
import { addImports, used } from './imports.js'
import { indentAt, lineStart } from './layout.js'
import { classesIn, keyOf, plainName, said } from './selectors.js'

const { compare } = new Intl.Collator('en', { caseFirst: 'upper', numeric: true })

/** Why a template does not get something: the module of that keeps it to itself, or nobody can tell which module the class of the template belongs to. */
function lackOf({ file, name }, wanted, known) {
  if (wanted) return `По коду не видно, к какому модулю относится ${plainName(name)}, поэтому ${plainName(wanted.name)} сюда не подключить. Попросите Claude.`
  const module = known.takerOf(known.classes.get(`${file}#${name}`))
  return module ? `${plainName(name)} есть только внутри модуля ${module.name}: другим страницам модуль его не отдаёт. Попросите Claude.` : `По коду не видно, какой модуль отдаёт ${plainName(name)}. Попросите Claude.`
}

/** A tag that two components would fill, of all that the class of the template takes. Angular makes no page of that. */
function doubleIn({ code }, { helps }, reached) {
  const filled = new Set()
  for (const { at, one } of helps) {
    if (one.kind !== 'Component' || !reached.has(keyOf(one))) continue
    if (filled.has(at)) return code.slice(at).match(/^<([\w-]+)/)?.[1] ?? one.name
    filled.add(at)
  }
  return null
}

/**
 * What the templates of a file have come to use, and what they do no longer. A directive or a pipe is asked for only when the block that it stands in has brought it along (`mod.brought`):
 * a `<form>` is one for Angular in some templates, and in others it is a plain one.
 * @typedef {object} Ask
 * @property {string} file where the class is that has to take something, and `owner` its name. It is the class of the template, or the module that this one belongs to
 * @property {string} owner
 * @property {{ component: string, imported: string, importPath: string | null }[]} add
 * @property {string[]} drop names in that file
 * @property {string[]} [lacks] why the template will not get something that it uses
 * @param {object} mod the file with its drafts
 * @param {object | null} before the same file on the disk
 * @returns {Ask[]}
 */
export function asksOf(mod, before) {
  const known = tags()
  const brought = new Map((mod.brought ?? []).map(({ key, by }) => [key, by]))
  return [...mod.components.values()].flatMap(({ name, fn }) => {
    if (!fn.helps) return []
    const [now, was] = [fn, before?.components.get(name)?.fn].map((one) => new Map((one?.helps ?? []).map((help) => [keyOf(help.one), help.one])))
    const meant = new Set(fn.helps.filter(({ isTag }) => isTag).map(({ one }) => keyOf(one)))
    // They keep the order that they had where they come from.
    const fresh = [...new Set([...brought.keys(), ...now.keys()])].filter((key) => now.has(key) && (brought.has(key) || (meant.has(key) && !was.has(key))))
    const gone = [...was.keys()].filter((key) => !now.has(key))
    if (!fresh.length && !gone.length) return []
    return known.allOf(mod.file, name).flatMap((by) => {
      const taker = known.takerOf(by)
      const reached = fresh.length ? known.reaches(by) : null
      const [add, lacks] = [[], []]
      for (const key of fresh) {
        if (reached.has(key) || key === keyOf(by)) continue
        const one = now.get(key)
        const giver = known.giverOf(one)
        const way = brought.get(key) ?? (giver && keyOf(giver))
        if (!taker || !way) {
          lacks.push(lackOf(taker ? one : by, taker ? null : one, known))
          continue
        }
        const [home, local] = way.split('#')
        const from = home === taker.file ? { imported: local, importPath: null } : known.pathTo(way, taker.file)
        if (!from) {
          lacks.push(`${plainName(local)} есть только в своём файле: другим он его не отдаёт. Попросите Claude.`)
          continue
        }
        add.push({ component: local, ...from })
        known.comesWith(way, reached)
      }
      const twice = add.length ? doubleIn(mod, fn, reached) : null
      if (twice) lacks.push(`Тег <${twice}> здесь уже занят другим компонентом, и вдвоём Angular их на одной странице не соберёт.`)
      // A module may take them for its other components.
      const drop = taker === by ? taker.uses.filter((local) => gone.includes(known.keyOf(taker.file, local))) : []
      return add.length || drop.length || lacks.length ? [{ file: (taker ?? by).file, owner: (taker ?? by).name, add, drop, ...(lacks.length && { lacks }) }] : []
    })
  })
}

/**
 * What a block needs the class of its template to know, by the places in it that show this: components, directives such as `routerLink`, and pipes.
 * Each with what its class has taken for that, or null when nobody else can take it.
 * @param {object} mod
 * @param {object} element
 * @returns {{ at: number, key: string, by: string | null }[]}
 */
export function helpsIn(mod, { owner, node, whole }) {
  const known = tags()
  const by = known.classOf(mod.file, owner)
  const reached = known.reaches(by)
  const ways = new Map()
  const wayOf = (key) => (ways.has(key) ? ways : ways.set(key, known.sourceOf(by, key))).get(key)
  const { start, end } = whole ?? node
  const own = (mod.components.get(owner)?.fn.helps ?? []).filter(({ at }) => at >= start && at < end)
  return [...reached].flatMap((key) => own.filter(({ one }) => keyOf(one) === key).map(({ at }) => ({ at, key, by: wayOf(key) })))
}
/** The same for an edit that puts such a block, or the part of it at `node`, into the template of another class. How packages write it has to be known before any class takes it. */
export function bringing(helps, { start, end }, mod, owner) {
  const known = tags()
  const everywhere = known.allOf(mod.file, owner).map((by) => known.reaches(by))
  const all = new Map(helps.filter(({ at }) => at >= start && at < end).map(({ key, by }) => [key, { key, by }]))
  if ([...all.values()].some(({ key, by }) => !by && !everywhere.every((reached) => reached.has(key)))) throw new EditError('Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.')
  const brings = [...all.values()].filter(({ by }) => by)
  const takes = [...new Set(brings.flatMap(({ key, by }) => [by, key]))].filter((key) => known.taken.has(key)).map((key) => ({ source: key.split('#')[0], imported: key.split('#')[1] }))
  return { ...(brings.length && { brings }), ...(takes.length && { takes }) }
}

/** The same for components that come new, by their keys: others may have the same name or the same tag. */
export function bringingNew(keys) {
  const known = tags()
  const all = keys.map((key) => known.classBy(key)).filter(Boolean)
  const wayOf = (giver) => giver && keyOf(giver)
  return all.length ? { brings: all.map((one) => ({ key: keyOf(one), by: wayOf(known.giverOf(one)) })) } : {}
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

/** What is left of the line that a thing of the code stands in, with the break after it. */
const restOf = (code, { end }) => code.slice(end).match(/^([^\r\n]*)(\r?\n)?/)

/**
 * Changes a list of the code the way that it is written. Notes that stand in it stay where they are.
 * @param {import('./pen.js').Pen} s
 * @param {{ start: number, end: number, elements: object[] }} list
 * @param {{ gone: object[], instead: Map<object, string>, added: Map<object | null, string[]> }} what `instead` are names for some of those that go. New ones stand before another thing, or at the end
 */
function changeList(s, code, { start, end, elements }, { gone, instead, added }) {
  const left = elements.filter((e) => !gone.includes(e) || instead.has(e))
  const isRows = elements.length > 0 && elements.every((one) => lineOf(code, one))
  const indent = isRows ? indentAt(code, elements[0].start) : ''
  const said = (names) => names.map((name) => indent + name).join(isRows ? ',\n' : ', ')
  const hasComma = (e) => /^\s*,/.test(code.slice(e.end, end))
  const closing = isRows && hasComma(elements.at(-1)) ? ',' : ''
  if (!left.length) {
    const names = said([...added.values()].flat())
    return void s.overwrite(start, end, isRows ? `[\n${names}${closing}\n${indentAt(code, end - 1)}]` : `[${names}]`)
  }
  for (const [e, name] of instead) s.overwrite(e.start, e.end, name)
  for (const e of elements.filter((one) => !left.includes(one))) {
    const [before, after] = [left.findLast((one) => one.end <= e.start), left.find((one) => one.start >= e.end)]
    if (isRows) s.remove(lineStart(code, e.start), Math.min(e.end + restOf(code, e)[0].length, end - 1))
    else s.remove(after ? e.start : before.end, after ? after.start : e.end)
  }
  const last = left.at(-1)
  // Whether there is a comma after the last one stays as it was.
  if (isRows && last !== elements.at(-1) && !closing && !added.has(null)) s.remove(last.end, code.indexOf(',', last.end) + 1)
  for (const [before, names] of added) {
    const after = before ? left[left.indexOf(before) - 1] : last
    if (!isRows) before ? s.appendLeft(before.start, `${said(names)}, `) : s.appendLeft(last.end, `, ${said(names)}`)
    else if (!after) s.appendLeft(start + 1, `\n${said(names)},`)
    else {
      if (!hasComma(after)) s.appendLeft(after.end, ',')
      s.appendLeft(after.end + restOf(code, after)[1].length, `\n${said(names)}${before ? ',' : closing}`)
    }
  }
}

/**
 * Tells classes of a file what their templates use by now. The import of what has gone stays: something new may have come into the same line (imports.js, `tidied`).
 * Several templates may ask for the same thing, those of a module for one, so all of them are heard before anything is written.
 * @param {import('./pen.js').Pen} s
 * @param {Pick<Ask, 'owner' | 'add' | 'drop'>[]} asks
 */
export function giveUses(s, mod, asks) {
  // A tag stands in the tree under the name of its class, which is what is to come.
  const taken = new Set([...mod.names, ...[...used(mod.ast)].filter((name) => !mod.imports.some((i) => i.meant && i.local === name))])
  const wanted = new Map(asks.flatMap(({ add }) => add).map((one) => [`${one.importPath}#${one.imported}`, one]))
  const locals = addImports(s, mod, [...wanted].map(([key, one]) => ({ ...one, key })), null, taken)
  for (const owner of new Set(asks.map((ask) => ask.owner))) {
    const own = asks.filter((ask) => ask.owner === owner)
    const add = new Map(own.flatMap((ask) => ask.add).map((one) => [locals.get(`${one.importPath}#${one.imported}`), one.importPath]))
    putUses(s, mod, owner, add, own.flatMap(({ drop }) => drop))
  }
}

/** @param {Map<string, string | null>} add names in this file, and where they come from */
function putUses(s, mod, owner, add, drop) {
  const { code } = mod
  const settings = settingsOf(mod, owner)
  if (!settings) throw new EditError(`Настройки ${owner} собираются в коде, поэтому подключить к нему компонент не получится. Попросите Claude.`)
  const list = said(settings, 'imports')
  const elements = list?.type === 'ArrayExpression' ? list.elements.filter(Boolean) : []
  const has = (name) => elements.some((e) => e.name === name)
  const fresh = new Map([...add].filter(([name]) => !has(name)))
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
  const instead = new Map()
  // One that comes instead of another of its package stands where that one stood.
  for (const e of isSorted ? [] : gone) {
    const from = mod.imports.find((i) => i.local === e.name)?.source
    const [name] = [...fresh].find(([, source]) => source !== null && source === from) ?? []
    if (!name) continue
    instead.set(e, name)
    fresh.delete(name)
  }
  const added = new Map()
  for (const name of isSorted ? [...fresh.keys()].sort(compare) : fresh.keys()) {
    const before = (isSorted && left.find((e) => compare(e.name, name) > 0)) || null
    added.set(before, [...(added.get(before) ?? []), name])
  }
  changeList(s, code, list, { gone, instead, added })
}

/** What a file of Angular needs so that its own templates work, and what it had only for something that has gone from them. */
export const ownAsks = (mod, before) => (mod.sfc?.lang === 'angular' ? asksOf(mod, before).filter(({ file }) => file === mod.file) : [])
