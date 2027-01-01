// The sheets that another one takes in: `@import './base.css'`, `@use 'card'`. Whoever makes the styles reads them from the disk, where no draft is.
// So when one of them has drafts, copies of them all lie beside the site, and the sheet asks for those.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { namedIn, putAll } from './sheets.js'
import { partAt } from './styles.js'

const posix = (full) => full.split(path.sep).join('/')
/** How one place is called from another. */
const nameFrom = (dir, full) => posix(path.relative(dir, full)).replace(/^(?!\.\.?\/)/, './')
/** A picture by its place beside the sheet. What begins with a sign of Sass or of an alias is found elsewhere. */
const NEAR = /\burl\(\s*(["']?)(?![a-z][\w+.-]*:|[/#$@~{])([^"'()]+?)\1\s*\)/gi

/** What Tailwind is told in a sheet by a place beside it. */
const TOLD = /@(?:source|plugin|config|reference)\s+(?:not\s+)?(["'])(\.{1,2}\/[^"'\n]*|(?<=@source\s+(?:not\s+)?["'])[^"'/\n][^"'\n]*)\1/dg
/** Where a short name leads that a project has given one of its folders in its `package.json`: `"imports": { "#lib/*": "./src/lib/*" }`. */
export function importedAs(root, name) {
  const file = path.join(root, 'package.json')
  if (!name.startsWith('#') || !fs.existsSync(file)) return null
  for (const [as, to] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).imports ?? {})) {
    const [head, tail] = as.split('*')
    if (typeof to === 'string' && tail !== undefined && name.startsWith(head) && name.endsWith(tail)) return path.join(root, to.replace('*', name.slice(head.length, name.length - tail.length)))
  }
  return null
}

/**
 * @param {string} css
 * @param {string} from the file that it stands in, as a full path
 * @param {{ root: string, dir: string, isPlain: boolean, isChanged(full: string): boolean, textOf(full: string): string, aliased?(name: string): string, paths?: string[], drawing?(full: string): string | null }} how
 *   `dir` is the place for the copies, `aliased` gives a name without the short words of the project, `paths` are the folders that Sass looks in too, and `drawing` is the address of a picture that only the drafts have
 * @returns {{ code: string, puts: import('./sheets.js').Put[], parts: string[], rev?: string }} the same code where nothing that it takes in has any drafts, and otherwise `rev` tells one state of the copies from another
 */
export function withParts(css, from, { root, dir, isPlain, isChanged, textOf, aliased = (name) => name, paths = [], drawing = () => null }) {
  const copyAt = (full) => path.join(dir, path.relative(root, full))
  const isOurs = (full) => full.startsWith(root + path.sep) && !/[\\/]node_modules[\\/]/.test(full.slice(root.length))
  /** Each with its name as it is said, and the same without its ending as a place on the disk. */
  const named = (text, file, isPlain) =>
    namedIn(text, isPlain).map((one) => {
      const name = aliased(one.name)
      const base = [path.dirname(file), ...paths].find((base) => partAt(base, name))
      const full = base === undefined ? null : partAt(base, name)
      return { ...one, isNear: base === path.dirname(file) && name === one.name, ...(full && isOurs(full) && { full, stem: path.resolve(base, name) }) }
    })
  const parts = new Map()
  const take = (names) => {
    for (const { full } of names) {
      if (!full || full === from || parts.has(full)) continue
      const one = { text: textOf(full) }
      parts.set(full, one)
      one.names = named(one.text, full, /\.css$/.test(full))
      take(one.names)
    }
  }
  const names = named(css, from, isPlain)
  take(names)
  if (![...parts.keys()].some(isChanged)) return { code: css, puts: [], parts: [...parts.keys()] }

  const all = createHash('sha1')
  for (const [full, { text, names }] of parts) {
    const [home, copy] = [path.dirname(full), copyAt(full)]
    const away = (name) => nameFrom(path.dirname(copy), path.resolve(home, name))
    const puts = [
      // The copies stand to one another as the files do. Those that are no copies are where they were.
      ...names.flatMap(({ name, start, end, full, stem, isNear }) => (parts.has(full) ? (isNear ? [] : [{ start, end, text: nameFrom(path.dirname(copy), copyAt(stem)) }]) : full || /^\.\.?\//.test(name) ? [{ start, end, text: away(full ?? name) }] : [])),
      ...[...text.matchAll(TOLD)].map(({ indices: { 2: [start, end] } }) => ({ start, end, text: away(text.slice(start, end)) })),
      ...[...text.matchAll(NEAR)].flatMap(({ 0: all, 2: address, index }) => (names.some(({ start, end }) => start < index + all.length && end > index) ? [] : [{ start: index, end: index + all.length, text: `url("${drawing(path.resolve(home, address)) ?? away(address)}")` }])),
    ]
    const made = putAll(text, puts)
    all.update(`${full}\n${made}\n`)
    if (fs.existsSync(copy) && fs.readFileSync(copy, 'utf8') === made) continue
    // Somebody may be reading it at this very moment.
    fs.mkdirSync(path.dirname(copy), { recursive: true })
    fs.writeFileSync(`${copy}.${process.pid}`, made)
    fs.renameSync(`${copy}.${process.pid}`, copy)
  }
  const puts = names.flatMap(({ start, end, full, stem }) => (parts.has(full) ? [{ start, end, text: nameFrom(path.dirname(from), copyAt(stem)) }] : []))
  return { code: putAll(css, puts), puts, parts: [...parts.keys()], rev: all.digest('hex').slice(0, 12) }
}
