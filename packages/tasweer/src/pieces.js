// Another look for what no tag of the code shows: the parts that a library of components makes, and all that a stylesheet dresses.
// It is written where the page has the look from: into a rule of a stylesheet, or into the theme of the library.
import { randomBytes } from 'node:crypto'
import { colorName } from './classes.js'
import { EditError } from './errors.js'
import { holdersOf } from './holders.js'
import { libraryEdit, libraryOf } from './library.js'
import { isSfc } from './nodes.js'
import { alikeIn, hasStyles, nthFor, placeFor, ruleAt, rulesIn, selectorOf, sheetsIn, takesFrom, tells, wordsIn } from './sheets.js'
import { STYLES } from './skin.js'

const newId = () => randomBytes(4).toString('hex')

/**
 * @typedef {{ file: string, sheet?: number, line: number, selector: string, at: string[], nth: number, says: [name: string, value: string, important?: true][], applies: string }} SheetRule
 * @typedef {{ to: 'rule', file: string, selector: string, at?: string[], nth?: number } | { to: 'new', selector: string, after?: string, file?: string, sheet?: number, isBeside?: boolean } | { to: 'library', component: string, token: string, px?: number, text?: string | number }} Way
 *   with `isBeside` a rule in the same words keeps what it says of the same thing, and has it again once the new one is gone
 * @typedef {{ css: Record<string, string | null>, util?: string | null, color?: string, ways: Way[] }} Wish `css` has the lines, and `color` is the name of a colour of the site that stands in them
 */

/** What the stylesheets of the project and the theme of its library say, with the drafts. */
export function sheetsOf(project) {
  const drafted = new Map(project.drafted().map(({ file, code }) => [file, code]))
  const homes = project.commonSheets()
  const parts = project.selectors ? [...project.selectors.codes].flatMap(([file, code]) => (hasStyles(file, code) ? file : [])) : project.files().map((file) => project.rel(file)).filter(isSfc)
  const files = [...new Set([...homes, ...project.filesLike(STYLES), ...parts])].filter((file) => !project.isBrought(file))
  const codeOf = (file) => (project.showOriginal ? null : drafted.get(file)) ?? project.disk(file)
  const rules = files.flatMap((file) => {
    const met = new Map()
    return rulesIn(file, codeOf(file)).map((rule) => {
      const selector = selectorOf(rule)
      const key = [selector, ...rule.at].join('\n')
      met.set(key, (met.get(key) ?? -1) + 1)
      return { file, ...(rule.sheet && { sheet: rule.sheet }), line: rule.line, selector, at: rule.at, nth: met.get(key), says: rule.says.map(({ name, value, important }) => [name, value, ...(important ? [true] : [])]), applies: rule.applies.map(({ classes }) => classes.replace(/\s*!important$/, '')).join(' ') }
    })
  })
  return { rules, library: libraryOf(project), homes, held: holdersOf(project, { sheets: files, homes, codeOf }), isSigned: project.lang === 'angular' }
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

const isSameRule = (e, { file, sheet, selector, at = [], nth = 0 }) => e.type === 'rule' && !e.isGone && e.file === file && e.sheet === sheet && e.selector === selector && String(e.at ?? []) === String(at) && (e.nth ?? 0) === nth
const isSameToken = (e, { file, component, token }) => e.type === 'library' && e.file === file && e.component === component && e.token === token

/** One more change behind all others. What they have said of the same lines since the last one of its kind counts. */
function withChange(before = {}, key, { css, util }) {
  const { [key]: last, ...others } = before
  const keys = Object.keys(before)
  const since = last ? keys.slice(keys.indexOf(key) + 1).flatMap((one) => Object.keys(before[one].css)) : []
  return { ...others, [key]: { css: { ...Object.fromEntries(Object.entries(last?.css ?? {}).filter(([name]) => !since.includes(name))), ...css }, util } }
}
/** Whether some stylesheet of the project takes its lines from the rules about these classes. */
function isTaken(project, selector) {
  const names = [...new Set(selector.match(/[.#%][a-z_-][\w-]*/gi))]
  const files = names.length ? [...new Set([...project.filesLike(STYLES), ...project.files().map((file) => project.rel(file)).filter(isSfc)])] : []
  return files.some((file) => sheetsIn(file, project.current(file)).some((one) => takesFrom(one, names)))
}

/**
 * Another look for a piece. Each part of it goes to the first of its places that has words for it.
 * @param {import('./project.js').Project} project
 * @param {{ name: string, piece: string, id?: string, changes: Record<string, Wish> }} input `name` is the component, and `piece` the part of it, as the person sees them
 */
export function stagePiece(project, { name, piece, id, changes }) {
  const before = project.edits
  const colors = project.colors()
  const told = { name, piece, ...(id && { id }) }
  /** The edit goes on with the one before it about the same thing, unless something has been written over that since. */
  const continued = (isSame) => before.findLast((e, i) => isSame(e) && !before.slice(i).some((one) => one.file === e.file && one.type === 'patch')) ?? null
  const wanted = []
  const add = (isSame, make) => {
    const there = wanted.find(({ edit }) => isSame(edit))
    if (there) there.edit = make(there.edit)
    else {
      const last = continued(isSame)
      wanted.push({ last, edit: make(last) })
    }
  }
  for (const [key, { css, util = null, color, ways }] of Object.entries(changes)) {
    const paint = color === undefined ? null : cssColor(colors, color)
    if (color !== undefined && paint === null) throw new EditError('Такого цвета на сайте нет.')
    const lines = Object.fromEntries(Object.entries(css).map(([line, value]) => [line, value === null ? null : (paint ?? value)]))
    const isGone = Object.values(lines).every((value) => value === null)
    const done = ways.some((way) => {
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
      if (!isNew && !found) return false
      const place = { file, selector: way.selector, at: way.at ?? [], nth: 0 }
      // Two components of one file, or two `<style>` of one component: the same words may stand in each.
      if (sheetsIn(file, code).length > 1) place.sheet = isNew ? (way.sheet ?? 0) : found.sheet
      const names = Object.keys(lines)
      const kept = way.isBeside ? alikeIn(rules, place).findLast((one) => tells(one, key, names)) : undefined
      const behind = kept && placeFor(file, code, { ...place, after: way.after }) < kept.top.end ? way.selector : way.after
      place.nth = isNew ? nthFor(file, code, { ...place, after: behind, beside: kept && key }, names) : alikeIn(rules, place).indexOf(found)
      const rule = found ?? alikeIn(rules, place)[place.nth]
      /** One that is there stays there. Of two places for a new one the later one is good for both. */
      const afterFor = (last) => (!last ? behind : rule || placeFor(file, code, { ...place, after: last.after }) >= placeFor(file, code, { ...place, after: behind }) ? last.after : behind)
      add((e) => isSameRule(e, place), (last) => {
        const after = afterFor(last)
        const isKept = last?.isTaken || (Object.values(lines).includes(null) && isTaken(project, way.selector))
        return { type: 'rule', ...told, ...place, had: last ? last.had : rule ? wordsIn(rule) : null, ...((isNew || last?.made) && { made: true, ...(after && { after }) }), ...(isKept && { isTaken: true }), changes: withChange(last?.changes, key, { css: lines, util }) }
      })
      return true
    })
    if (!done) throw new EditError('В коде нет места, где это задать. Поручите это Claude.')
  }
  if (!wanted.length) return { files: [], select: null }
  const pair = wanted.length > 1 ? newId() : null
  try {
    for (const { last, edit } of wanted) {
      project.writable(edit.file)
      const mod = project.isModule(edit.file) ? project.read(edit.file) : null
      if (mod) project.sources[mod.rev] = mod.code
      const next = { ...edit, uid: last?.uid ?? newId(), rev: mod?.rev ?? '', ...(last ? { v: (last.v ?? 0) + 1 } : pair && { pair }) }
      const at = last ? project.edits.indexOf(last) : project.edits.length
      const rest = project.edits.filter((e) => e !== last)
      project.edits = rest
      const plain = project.current(edit.file)
      project.edits = rest.toSpliced(at, 0, next)
      if (project.stale().has(next)) throw new EditError('Этого места в коде больше нет. Обновите страницу редактора.')
      const now = project.current(edit.file)
      const count = (code) => alikeIn(rulesIn(edit.file, code), edit).length
      // One that says what the code says without it is none. And what comes after one that has taken its rule away is about another rule.
      if (now === plain) project.edits = rest
      else if (edit.type === 'rule' && count(now) < count(plain)) project.edits = rest.toSpliced(at, 0, { ...next, isGone: true })
    }
    return { files: [...new Set(wanted.map(({ edit }) => edit.file))], select: null }
  } catch (error) {
    project.edits = before
    throw error
  }
}
