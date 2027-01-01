// Another look for what no tag of the code shows: the parts that a library of components makes, and all that a stylesheet dresses.
// It is written where the page has the look from: into a rule of a stylesheet, or into the theme of the library.
import { randomBytes } from 'node:crypto'
import { colorName } from './classes.js'
import { classesAsked } from './cssmodules.js'
import { classFor, sourceOf } from './dubs.js'
import { EditError } from './errors.js'
import { holdersOf } from './holders.js'
import { libraryEdit, libraryOf } from './library.js'
import { everyClass } from './looks.js'
import { lookEdit, targetOf } from './native/looks.js'
import { isSfc } from './nodes.js'
import { apply } from './render.js'
import { alikeIn, hasStyles, isBound, placeFor, roomIn, ruleAt, ruleFor, rulesIn, sheetsIn, takesFrom, toldIn, tells, wordsIn } from './sheets.js'
import { STYLES } from './skin.js'

const newId = () => randomBytes(4).toString('hex')

/**
 * @typedef {{ file: string, sheet?: number, line: number, selector: string, at: string[], around?: string[], nth: number, says: [name: string, value: string, important?: true][], applies: string }} SheetRule
 * @typedef {{ to: 'rule', file: string, selector: string, at?: string[], nth?: number } | { to: 'new', selector: string, at?: string[], after?: string, behind?: { at: string[], nth: number }, isInside?: boolean, before?: string, file?: string, sheet?: number, isBeside?: boolean } | { to: 'library', component: string, token: string, px?: number, text?: string | number } | { to: 'own', selector: string, at?: string[], after?: string, behind?: { at: string[], nth: number }, isInside?: boolean, file: string, sheet?: number } | { to: 'style' }} Way
 *   Any rule may have `isImportant`, where the line has to win over one that is. With `isBeside` a rule in the same words keeps what it says of the same thing, and has it again once the new one is gone
 *   `around` is `at` with the layers, for a rule that is in any. With `isInside` a new one stands in the same layer as the rule that it goes behind
 *   `own` is a rule for the block alone, which gets a class for that: the sign `&` in its selector, `h1&`, stands for this class. `style` is the attribute of its tag
 * @typedef {{ css: Record<string, string | null>, util?: string | null, color?: string, isTurned?: boolean, ways: Way[] }} Wish `css` has the lines, and `color` is the name of a colour of the site that stands in those of them that are empty.
 *   With `isTurned` they are about the left or the right of a text that goes from the right to the left
 */

/** What the stylesheets of the project and the theme of its library say, with the drafts. */
export function sheetsOf(project) {
  const drafted = new Map(project.drafted().map(({ file, code }) => [file, code]))
  const homes = project.commonSheets()
  const codeOf = (file) => (project.showOriginal ? null : drafted.get(file)) ?? project.disk(file)
  const { selectors } = project
  const parts = selectors ? [...[...selectors.codes].filter(([file, code]) => hasStyles(file, code)).map(([file]) => file), ...[...selectors.templates.keys()].filter((file) => hasStyles(file, codeOf(file)))] : project.files().map((file) => project.rel(file)).filter(isSfc)
  const files = [...new Set([...homes, ...project.filesLike(STYLES), ...parts])].filter((file) => !project.isBrought(file))
  const rules = files.flatMap((file) => toldIn(file, codeOf(file)))
  /** Where in the files of components the rules about their own blocks go. One that is not in here gets its first styles with them. */
  const rooms = Object.fromEntries(files.flatMap((file) => { const room = isSfc(file) ? roomIn(file, codeOf(file)) : null; return room ? [[file, room]] : [] }))
  return { rules, library: libraryOf(project), homes, ...holdersOf(project, { sheets: files, homes, codeOf }), rooms, isSigned: project.lang === 'angular' }
}

/** A colour of the site in the words of CSS, `primary/50` with some of it see-through. */
export function cssColor(colors, said) {
  const name = colorName(said)
  const value = colors[name]
  if (value === undefined) return ['transparent', 'inherit'].includes(name) ? name : name === 'current' ? 'currentColor' : said.match(/^\[(.+)\]$/)?.[1].replaceAll('_', ' ') ?? null
  const share = said.slice(name.length + 1).replace(/^\[|\]$/g, '')
  const [, kind, within] = value.match(/^(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(\s*(.+?)\s*(?:\/\s*(?:<alpha-value>|1|100%)\s*)?\)$/) ?? []
  const alpha = share && (/%$/.test(share) ? Number.parseFloat(share) / 100 : /^\d+$/.test(share) && Number(share) > 1 ? Number(share) / 100 : Number(share))
  if (kind && !/,/.test(within)) return `${kind}(${within}${share ? ` / ${alpha}` : ''})`
  return share ? `color-mix(in srgb, ${value} ${alpha * 100}%, transparent)` : value
}

/** The stylesheet that a new rule goes to: the one that has the most of them for the same library, or else the main one. */
function homeFor(project, selector) {
  const families = [...new Set(selector.match(/\.[a-z]+-/gi))]
  const count = (file) => families.reduce((sum, family) => sum + project.disk(file).split(family).length - 1, 0)
  return project.commonSheets().toSorted((a, b) => count(b) - count(a))[0] ?? null
}

/** Whether the code has a place for an edit. */
function fits(live, edit) {
  try {
    apply(live, { ...edit, uid: 'trial' })
    return true
  } catch (error) {
    if (!(error instanceof EditError)) throw error
    return false
  }
}
/** Which rule a new one stands behind, or right above. */
const spotOf = ({ after, behind, isInside, before }) => ({ ...(after && { after }), ...(after && behind && { behind }), ...(after && isInside && { isInside }), ...(before && { before }) })
/** The classes of what a rule is about, and not of what that stands in. */
const classesOf = (selector) => [...selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').split(/[\s>+~]+/).at(-1).matchAll(/\.((?:\\.|[\w-]|[^\x00-\x7f])+)/gu)].map(([, name]) => name.replace(/\\(.)/g, '$1'))
/** Classes of each block of the code. Some of them, `ids`, are about to get one more. */
const classesWorn = (project, ids, more) =>
  [...project.scan().mods.values()].flatMap((mod) => {
    const live = project.live(mod)
    const asked = classesAsked(live).blocks
    return [...live.elements.values()].map((el) => [...everyClass(el.className), ...(asked.get(el.id) ?? []).flatMap(({ name }) => name ?? []), ...(ids.includes(el.id) ? more : [])])
  })
/** Whether one block may be what two rules are about at once. Where no tag has the classes of the other one in words, the code may give them to any. */
function mayMeet(worn, one, other) {
  const [mine, its] = [one, other].map(classesOf)
  const others = worn.filter((names) => its.every((name) => names.includes(name)))
  return !mine.length || !its.length || !others.length || others.some((names) => mine.every((name) => names.includes(name)))
}
const isAbout = (selector, name) => new RegExp(`\\.${name}(?![\\w-])`).test(selector)
const isSameRule = (e, { file, sheet, selector, at = [], nth = 0 }) => e.type === 'rule' && !e.isGone && e.file === file && e.sheet === sheet && e.selector === selector && String(e.at ?? []) === String(at) && (e.nth ?? 0) === nth
const isSameToken = (e, { file, component, token }) => e.type === 'library' && e.file === file && e.component === component && e.token === token

/** One more change behind all others. What they have said of the same lines since the last one of its kind counts. */
function withChange(before = {}, key, { css, util, ...more }) {
  const { [key]: last, ...others } = before
  const keys = Object.keys(before)
  const since = last ? keys.slice(keys.indexOf(key) + 1).flatMap((one) => Object.keys(before[one].css)) : []
  return { ...others, [key]: { css: { ...Object.fromEntries(Object.entries(last?.css ?? {}).filter(([name]) => !since.includes(name))), ...css }, util, ...Object.fromEntries(Object.entries(more).filter(([, value]) => value)) } }
}
/** Whether some stylesheet of the project takes its lines from the rules about these classes. */
function isTaken(project, selector) {
  const names = [...new Set(selector.match(/[.#%][a-z_-][\w-]*/gi))]
  const files = names.length ? [...new Set([...project.filesLike(STYLES), ...project.files().map((file) => project.rel(file)).filter(isSfc)])] : []
  return files.some((file) => sheetsIn(file, project.current(file)).some((one) => takesFrom(one, names)))
}

/** Whether an edit changes what a tag says itself, and not what it goes by. */
const isInTag = ({ type, prop, born }) => type === 'inline' || (type === 'look' && prop !== undefined && !born?.entry)
/** Edits that leave a block the one that it was. */
const CALM = ['text', 'prop', 'phrase', 'class', 'variant', 'picture', 'icon', 'inline', 'look', 'rule', 'dub', 'library', 'wrap', 'move']

/**
 * Another look for a piece. Each part of it goes to the first of its places that has words for it.
 * @param {import('./project.js').Project} project
 * @param {{ name: string, piece: string, id?: string, changes: Record<string, Wish> }} input `name` is the component, and `piece` the part of it, as the person sees them. One without a `piece` is a block of the code
 * @param {{ ids: string[], born: object[] }} [together] blocks that are changed at once
 */
export async function stagePiece(project, { name, piece, id, changes }, together) {
  const roomOf = (way) => (isSfc(way.file) ? roomIn(way.file, project.current(way.file)) : null)
  const homes = Object.values(changes).flatMap(({ ways }) => ways.filter((way) => way.to === 'own')).map((way) => ({ file: way.file, sheet: way.sheet ?? roomOf(way)?.sheet }))
  const live = homes.length ? project.find(id).live : null
  /** What the code of the block calls these sheets. */
  const sources = new Map()
  const homeIn = ({ file, sheet = 0 }) => `${file} ${sheet}`
  for (const home of homes) if (!sources.has(homeIn(home))) sources.set(homeIn(home), await sourceOf(project, live, home.file, home.sheet))
  await project.meetPaints()
  const before = project.edits
  const colors = project.colors()
  const told = { name, piece, ...(id && { id }) }
  /** The edit goes on with the one before it about the same thing, unless something has been written over that since. What stands in a tag has gone into every copy of it. */
  const isPast = (e) => (one) => one.file === e.file && (one.type === 'patch' || (isInTag(e) && (['insert', 'duplicate'].includes(one.type) || (one.id === e.id && !CALM.includes(one.type)))))
  const continued = (isSame) => before.findLast((e, i) => isSame(e) && !before.slice(i).some(isPast(e))) ?? null
  const wanted = []
  const add = (isSame, make) => {
    const there = wanted.find(({ edit }) => isSame(edit))
    if (there) there.edit = make(there.edit)
    else {
      const last = continued(isSame)
      wanted.push({ last, edit: make(last) })
    }
  }
  /** The class that the block goes by from now on, where a rule is to be about it alone. */
  let dubbed = null
  let worn = null
  /** A rule about a class that only other blocks have got among the drafts. */
  const isFar = ({ selectors }) => {
    const [mine, others] = [true, false].map((isMine) => before.flatMap((e) => (e.type === 'dub' && (e.id === id) === isMine ? [e.name] : [])))
    return selectors.every((one) => others.some((name) => !mine.includes(name) && isAbout(one.split(' ').at(-1), name)))
  }
  const ownPlace = (way) => {
    const room = roomOf(way)
    if (room?.isNone) return null
    const home = { file: way.file, sheet: way.sheet ?? room?.sheet }
    if (!dubbed) [dubbed, worn] = [live && classFor(project, id, { ...home, source: sources.get(homeIn(home)), busy: way.busy, together }), null]
    if (!dubbed) return null
    const { file, sheet } = dubbed
    return { to: 'new', selector: way.selector.replaceAll('&', `.${dubbed.name}`), ...(way.at && { at: way.at }), file, ...(sheet !== undefined && { sheet }), ...(file === way.file && spotOf({ after: way.after, behind: way.behind, isInside: way.isInside })) }
  }
  for (const [key, { css, util = null, color, isTurned, ways }] of Object.entries(changes)) {
    const paint = color === undefined ? null : cssColor(colors, color)
    if (color !== undefined && paint === null) throw new EditError('Такого цвета на сайте нет.')
    const lines = Object.fromEntries(Object.entries(css).map(([line, value]) => [line, value === '' && paint !== null ? paint : value]))
    const isGone = Object.values(lines).every((value) => value === null)
    const looks = new Map()
    for (const way of ways) if (way.to === 'look') looks.set(way, await lookEdit(project, way, lines, wanted.map(({ edit }) => edit), color))
    const done = ways.some((given) => {
      const way = given.to === 'own' ? ownPlace(given) : given
      if (!way) return false
      if (way.to === 'look') {
        const { names, exact, hidden, taken, needs, hooks, ...put } = looks.get(way) ?? {}
        const wish = { css: lines, util, isTurned, names, exact, hidden, taken, needs, hooks }
        const isSame = (e) => e.type === 'look' && targetOf(e) === targetOf(put)
        const mod = put.file && project.isModule(put.file) ? project.live(project.read(put.file)) : null
        if (!mod || !fits(mod, { type: 'look', ...put, changes: withChange({}, key, wish) })) return false
        // One that was new stays new, and one whose last line has gone is still the same. The tag that it stands in may be another one than the block.
        add(isSame, (last) => ({ type: 'look', ...told, ...(last ? { ...last, ...told, ...(last.prop && { id: last.id }), ...(last.born && put.born && { born: { ...last.born, ...put.born } }) } : put), changes: withChange(last?.changes, key, wish) }))
        return true
      }
      if (way.to === 'style') {
        const { live, element } = project.find(id)
        const change = { type: 'inline', id, changes: { [key]: { css: lines, util, isTurned } } }
        if (!element || !fits(live, change)) return false
        add((e) => e.type === 'inline' && e.id === id && e.file === live.file, (last) => ({ ...change, ...told, file: live.file, changes: withChange(last?.changes, key, { css: lines, util, isTurned }) }))
        return true
      }
      if (way.to === 'library') {
        const token = color !== undefined && color === colorName(color) && !color.startsWith('[') ? { token: color } : null
        const value = isGone ? null : color !== undefined ? (token ?? (color.startsWith('[') ? { color: paint } : null)) : way.px !== undefined ? { px: way.px } : { text: way.text }
        if (!isGone && (!value || (value.text === undefined && 'text' in value))) return false
        const put = libraryEdit(project, { component: way.component, token: way.token, value })
        if (!put) return false
        add((e) => isSameToken(e, put), (last) => ({ type: 'library', ...told, key, ...put, was: last ? last.was : put.was, css: lines, util }))
        return true
      }
      const file = way.file ?? homeFor(project, way.selector)
      if (!file) return false
      const isNew = way.to === 'new'
      const code = project.current(file)
      const rules = rulesIn(file, code)
      const found = isNew ? null : ruleAt(rules, { selector: way.selector, at: way.at, nth: way.nth })
      if (!isNew && (!found || isBound(found, Object.keys(lines)))) return false
      const place = { file, selector: way.selector, at: way.at ?? [], nth: 0 }
      // Two components of one file, or two `<style>` of one component: the same words may stand in each.
      const sheets = sheetsIn(file, code)
      if (sheets.length > 1) place.sheet = isNew ? (way.sheet ?? 0) : found.sheet
      // One that goes by its lines has no braces for a new rule.
      if (isNew && (way.after || !isSfc(file) || roomIn(file, code)) && sheets[place.sheet ?? 0]?.isLined) return false
      const isOther = (rule) => isFar(rule) || !rule.selectors.some((one) => mayMeet((worn ??= classesWorn(project, together?.ids ?? [id], dubbed ? [dubbed.name] : [])), way.selector, one))
      const names = Object.keys(lines)
      const kept = way.isBeside ? alikeIn(rules, place).findLast((one) => tells(one, key, names)) : undefined
      const spot = kept && placeFor(file, code, { ...place, ...spotOf(way) }) < kept.top.end ? { after: way.selector } : spotOf(way)
      const { nth, rule, isNear } = isNew ? ruleFor(file, code, { ...place, ...spot, beside: kept && key }, names, { isFar, isOther }) : { nth: alikeIn(rules, place).indexOf(found), rule: found }
      place.nth = nth
      // One that is made above others moves them down by one.
      const isUpper = !rule && Boolean(way.before)
      const other = wanted.find(({ edit }) => isSameRule(edit, place) && isUpper !== (edit.had === null && Boolean(edit.before)))
      if (other) (isUpper ? other.edit : place).nth++
      /** One that is there stays there. Of two places for a new one the later one is good for both. */
      const spotWith = (last) => {
        const [its, mine] = [last ? spotOf(last) : spot, spot]
        return rule || placeFor(file, code, { ...place, ...its }) >= placeFor(file, code, { ...place, ...mine }) ? its : mine
      }
      add((e) => isSameRule(e, place) && Boolean(rule || !before.includes(e)), (last) => {
        const isKept = last?.isTaken || (Object.values(lines).includes(null) && isTaken(project, way.selector))
        return { type: 'rule', ...told, ...place, had: last ? last.had : rule ? wordsIn(rule) : null, ...((isNew || last?.made) && { made: true, ...spotWith(last) }), ...((isNear || last?.isNear) && { isNear: true }), ...(isKept && { isTaken: true }), changes: withChange(last?.changes, key, { css: lines, util, isTurned, isImportant: given.isImportant }) }
      })
      return true
    })
    if (!done) throw new EditError('В коде нет места, где это задать. Поручите это Claude.')
  }
  if (!wanted.length) return { files: [], select: null }
  const pair = wanted.length > 1 || dubbed?.edit ? newId() : null
  const isIdle = (e) => e.type === 'dub' && !project.edits.some((one) => one.type !== 'dub' && one.pair === e.pair)
  /** The class among the drafts that a rule cannot do without. */
  const classOf = ({ type, file, selector }) => project.edits.find((e) => type === 'rule' && e.type === 'dub' && e.sheet === file && isAbout(selector, e.name))
  const files = new Set(wanted.map(({ edit }) => edit.file))
  try {
    for (const { last, edit } of [...(dubbed?.edit ? [{ edit: dubbed.edit }] : []), ...wanted]) {
      project.writable(edit.file)
      const mod = project.isModule(edit.file) ? project.read(edit.file) : null
      if (mod) project.sources[mod.rev] = mod.code
      const its = (edit === dubbed?.edit && dubbed.pair) || (classOf(edit)?.pair ?? (last ? last.pair : pair))
      const next = { ...edit, uid: last?.uid ?? newId(), rev: mod?.rev ?? '', ...(last && { v: (last.v ?? 0) + 1 }), ...(its && { pair: its }) }
      const at = last ? project.edits.indexOf(last) : project.edits.length
      const rest = project.edits.filter((e) => e !== last)
      project.edits = rest
      const plain = project.current(edit.file)
      project.edits = rest.toSpliced(at, 0, next)
      if (project.stale().has(next)) throw new EditError('Этого места в коде больше нет. Обновите страницу редактора.')
      if (edit === dubbed?.edit) together?.born.push({ ...next, word: dubbed.word })
      const now = project.current(edit.file)
      const count = (code) => alikeIn(rulesIn(edit.file, code), edit).length
      // One that says what the code says without it is none. And what comes after one that has taken its rule away is about another rule.
      if (now === plain) project.edits = rest
      else if (edit.type === 'rule' && count(now) < count(plain)) project.edits = rest.toSpliced(at, 0, { ...next, isGone: true })
    }
    // A class goes with the last of the rules about it.
    for (const e of [...before, ...project.edits]) if (e.type === 'dub' && (isIdle(e) || !before.includes(e))) files.add(e.file)
    project.edits = project.edits.filter((e) => !isIdle(e))
    return { files: [...files], select: null }
  } catch (error) {
    project.edits = before
    throw error
  }
}

/**
 * Another look for several blocks at once. Those of a kind that need a class for it get one and the same, as anyone would write that.
 * @param {import('./project.js').Project} project
 * @param {{ of: { name: string, piece: '', id: string, changes: Record<string, Wish> }[] }} input
 */
export async function stagePieces(project, { of }) {
  const before = project.edits
  const together = { ids: of.map(({ id }) => id), born: [] }
  const files = new Set()
  try {
    for (const one of of) for (const file of (await stagePiece(project, one, together)).files) files.add(file)
  } catch (error) {
    project.edits = before
    throw error
  }
  return { files: [...files], select: null }
}
