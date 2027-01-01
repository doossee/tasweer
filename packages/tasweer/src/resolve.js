// Finds the file behind an import, for a site whose bundler cannot be asked: in the folders of the project by the rules of its tsconfig.json,
// and packages the way Node does.
import fs from 'node:fs'
import { createRequire, isBuiltin } from 'node:module'
import path from 'node:path'

const ENDS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts', '.json', '.vue', '.svelte', '.astro', '.mdx']
/** Code of TypeScript names a file by what is going to be made of it. */
const MADE = { '.js': ['.ts', '.tsx'], '.jsx': ['.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] }

/** JSON with comments, and with commas before a bracket. */
export function looseJson(text) {
  const strings = /("(?:\\.|[^"\\])*")/
  const without = (what, from) => from.replace(new RegExp(`${strings.source}|${what}`, 'g'), (all, string) => string ?? '')
  return JSON.parse(without(',(?=\\s*[}\\]])', without('\\/\\/[^\\n]*|\\/\\*[^]*?\\*\\/', text.replace(/^\uFEFF/, ''))))
}

/** What the settings of TypeScript tell about names of folders: `paths`, each with the folder that it is told from, and the folder that names without a dot may begin in. `home` is the folder of those that take these over: by "${configDir}" that one is meant. */
export function pathsIn(file, home = path.dirname(file), seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return {}
  seen.add(file)
  let own
  try {
    own = looseJson(fs.readFileSync(file, 'utf8'))
  } catch {
    return {} // The framework says what is wrong with it.
  }
  const dir = path.dirname(file)
  const found = {}
  for (const from of [own.extends ?? []].flat()) Object.assign(found, pathsIn(extended(from, file), home, seen))
  const { baseUrl, paths } = own.compilerOptions ?? {}
  const full = (at, from = dir) => path.resolve(from, at.replace('${configDir}', home))
  if (baseUrl) found.base = full(baseUrl)
  if (paths) found.paths = Object.entries(paths).map(([name, places]) => ({ name, places: places.map((at) => full(at, baseUrl ? found.base : dir)) }))
  return found
}
function extended(from, file) {
  if (/^\.{0,2}\//.test(from)) {
    const at = path.resolve(path.dirname(file), from)
    return at.endsWith('.json') ? at : `${at}.json`
  }
  try {
    return createRequire(file).resolve(from.endsWith('.json') ? from : `${from}/tsconfig.json`)
  } catch {
    return ''
  }
}

/** The places that a name may stand for: `@/ui/card` for `@/*`. The longest beginning wins. */
function placesFor(source, paths) {
  const fits = paths.flatMap(({ name, places }) => {
    const [before, after] = name.split('*')
    if (after === undefined) return name === source ? [{ size: Infinity, places }] : []
    if (!source.startsWith(before) || !source.endsWith(after) || source.length < before.length + after.length) return []
    const rest = source.slice(before.length, source.length - after.length)
    return [{ size: before.length, places: places.map((at) => at.replace('*', () => rest)) }]
  })
  return fits.sort((a, b) => b.size - a.size)[0]?.places ?? []
}

/** The folder of a package that does not let everybody have it: one for browsers only, for example. */
function folderOf(source, importer) {
  const name = source.match(/^(@[^/]+\/)?[^/]+/)?.[0]
  for (let dir = path.dirname(importer); name; dir = path.dirname(dir)) {
    const at = path.join(dir, 'node_modules', name)
    if (fs.existsSync(at)) return at
    if (dir === path.dirname(dir)) return null
  }
  return null
}

/**
 * @param {string} root
 * @param {{ isThere?(file: string): boolean, names?(): Record<string, string>, configs?: () => string[], ends?: string[] }} [told] `isThere` knows of files that are not on the disk, `ends` are those that an import may leave out, `configs` are the settings of TypeScript that may count, and `names` are those that the settings of the framework give to folders and files of the project
 * @returns {((source: string, importer: string) => string | null) & { renew(): void }} `renew` reads the settings of TypeScript again
 */
export function resolver(root, { isThere = () => false, names = () => ({}), configs = () => ['tsconfig.json', 'jsconfig.json'], ends = ENDS } = {}) {
  let known = null
  const settings = () => (known ??= pathsIn(configs().map((name) => path.join(root, name)).find((file) => fs.existsSync(file)) ?? ''))
  const isFile = (file) => isThere(file) || (fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false)
  const fileAt = (at) => {
    const end = path.extname(at)
    return [at, ...(MADE[end] ?? []).map((other) => at.slice(0, -end.length) + other), ...ends.map((one) => at + one), ...ends.map((one) => path.join(at, `index${one}`))].find(isFile) ?? null
  }
  const resolve = (source, importer) => {
    const [plain] = source.split('?')
    if (/^\.{1,2}(\/|$)/.test(plain)) return fileAt(path.resolve(path.dirname(importer), plain))
    if (path.isAbsolute(plain)) return fileAt(plain)
    const { paths = [], base } = settings()
    const own = Object.entries(names()).map(([name, at]) => ({ name, places: [at] }))
    const deep = own.filter(({ name }) => !name.includes('*')).map(({ name, places }) => ({ name: `${name}/*`, places: places.map((at) => `${at}/*`) }))
    for (const place of [...placesFor(plain, [...own, ...deep]), ...placesFor(plain, paths), ...(base ? [path.join(base, plain)] : [])]) {
      const file = fileAt(place)
      if (file) return file
    }
    // Whoever asks wants to know that it is a package, and nothing more.
    if (isBuiltin(plain)) return path.join(root, 'node_modules', plain)
    try {
      return createRequire(importer).resolve(plain)
    } catch {
      return folderOf(plain, importer)
    }
  }
  return Object.assign(resolve, { renew: () => void (known = null) })
}
