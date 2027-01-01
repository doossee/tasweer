// Packages of a project, found the way its own code would find them.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Where a folder is in truth. It may be a link to another one, and whoever makes the site calls its files by where they are. */
export function realOf(dir) {
  try {
    return fs.realpathSync.native(dir)
  } catch {
    return dir
  }
}

/** Not every package lets others read its package.json by name, so look in the folders Node would. */
function findPackage(root, name) {
  const { resolve } = createRequire(path.join(root, 'package.json'))
  return resolve.paths(name).map((dir) => path.join(dir, name, 'package.json')).find((file) => fs.existsSync(file))
}

/** The file that a package gives to those who import it, or a part of it: `entry(file, './config')`. */
function entry(file, part) {
  const { exports, module, main } = JSON.parse(fs.readFileSync(file, 'utf8'))
  const pick = (one) => (typeof one === 'string' ? one : one && pick(one.import ?? one.node ?? one.default))
  return path.join(path.dirname(file), part === '.' ? (pick(exports?.['.'] ?? exports) ?? module ?? main) : (pick(exports?.[part]) ?? part))
}

/**
 * The project's own copy of a package. Null when it is not installed.
 * @returns {{ version: string, major: number, dir: string, at(part?: string): string, load(part?: string): Promise<any> } | null} `at` is the file that a part of it is
 */
export function own(root, name) {
  try {
    const file = findPackage(root, name)
    const { version } = JSON.parse(fs.readFileSync(file, 'utf8'))
    return { version, major: Number(version.split('.')[0]), dir: path.dirname(file), at: (part = '.') => entry(file, part), load: (part = '.') => import(pathToFileURL(entry(file, part))) }
  } catch {
    return null
  }
}

const JSONS = new Map()
/**
 * The parts of a package that may be taken from it by a name of their own, such as `icons/house`, with their files. Most say it by a pattern: `"./icons/*": "./dist/icons/*.js"`.
 * @param {string} dir folder of the package
 * @param {string} folder where to look in a package that does not say what may be taken from it
 * @returns {Map<string, string>}
 */
export function partsOf(dir, folder) {
  if (!JSONS.has(dir)) JSONS.set(dir, JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).exports)
  const exports = JSONS.get(dir)
  const namesIn = (at) => (fs.existsSync(at) ? fs.readdirSync(at) : [])
  if (!exports) return new Map(namesIn(path.join(dir, folder)).map((name) => [path.posix.join(folder, name), path.join(dir, folder, name)]))
  const pick = (one) => (typeof one === 'string' ? one : one && (pick(one.svelte) ?? pick(one.import) ?? pick(one.default)))
  return new Map(Object.entries(exports).flatMap(([key, value]) => {
    const file = key.startsWith('./') ? pick(value) : null
    if (!file) return []
    if (!key.includes('*')) return [[key.slice(2), path.join(dir, file)]]
    const [before, after = ''] = file.split('*')
    const start = before.slice(before.lastIndexOf('/') + 1)
    const home = path.join(dir, before.slice(0, before.lastIndexOf('/')))
    return namesIn(home).filter((name) => name.startsWith(start) && name.endsWith(after)).map((name) => [key.slice(2).replace('*', () => name.slice(start.length, name.length - after.length)), path.join(home, name)])
  }))
}

/**
 * The files of one kind that a package has in a folder, by their names: `outline` of `@tabler/icons` with all its `.svg`.
 * @returns {Map<string, string>}
 */
export function filesIn(dir, folder, end) {
  const exports = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).exports
  // `"./*": "./icons/*"` stands for all that is in there, however deep it is.
  const [to, from] = Object.entries(exports && typeof exports === 'object' ? exports : {})
    .flatMap(([key, one]) => (key.includes('*') && typeof one === 'string' && `./${folder}/`.startsWith(key.split('*')[0]) ? [[one.split('*')[0], key.split('*')[0]]] : []))
    .sort((a, b) => b[1].length - a[1].length)[0] ?? ['./', './']
  const home = path.join(dir, to, `./${folder}/`.slice(from.length))
  return new Map((fs.existsSync(home) ? fs.readdirSync(home) : []).filter((name) => name.endsWith(end)).map((name) => [name.slice(0, -end.length), path.join(home, name)]))
}

/** What the project says that it needs. Nothing of it may be installed yet. */
export function asked(root) {
  try {
    const { dependencies, devDependencies, peerDependencies } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    return { ...peerDependencies, ...devDependencies, ...dependencies }
  } catch {
    return {}
  }
}

/** The file that the package of a project says it begins with. */
export function mainOf(root) {
  try {
    return String(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).main ?? '')
  } catch {
    return ''
  }
}

/** The commands of the project itself, those that show its site first. */
export function scriptsIn(root) {
  try {
    const { scripts } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    const all = new Map(Object.entries(scripts ?? {}).filter(([, line]) => typeof line === 'string'))
    const first = ['dev', 'start'].filter((name) => all.has(name))
    // Those that they run come next: `run-p api serve:admin`.
    const isNamed = (name) => first.some((one) => new RegExp(`(^|[\\s"':])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s"'])`).test(all.get(one)))
    const others = [...all.keys()].filter((name) => !first.includes(name))
    return [...first, ...others.filter(isNamed), ...others.filter((name) => !isNamed(name))].map((name) => spelled(all.get(name), all))
  } catch {
    return []
  }
}
const RUNS = /(^|[\s;&|("'])(?:npm|pnpm|yarn|bun)(?:\s+--?[\w-]+)*(?:\s+run(?:-script)?)?(?:\s+--?[\w-]+)*\s+([\w:.-]+)(?=$|[\s;&|)"'])(?:\s+--(?=\s|$))?/g
/** A script with another one that it runs written out in its place, and what it gives to that after it: `npm run serve -- admin` is `ng serve admin`. */
const spelled = (line, all, depth = 0) => line.replace(RUNS, (whole, before, name) => (depth > 4 || !all.has(name) || (/["']/.test(before) && all.get(name).includes(before)) ? whole : before + spelled(all.get(name), all, depth + 1)))

/**
 * The commands of a line, each by its words the way that a shell reads them. One that stands in quotes, for somebody who runs several at once, is a command
 * too: `concurrently "npm run api" "ng serve --open"`.
 * @returns {string[][]}
 */
export function commandsIn(line) {
  const [all, inner] = [[[]], []]
  for (const [, sign, word] of line.matchAll(/(\d?[<>]+&?\s*[^\s;|&()]*|[;|&()\n]+)|((?:\\.|"(?:\\.|[^"\\])*"|'[^']*'|[^\s;|&()<>"'\\])+)/g)) {
    if (sign) {
      if (!/[<>]/.test(sign)) all.push([])
      continue
    }
    const text = word.replace(/\\(.)|"((?:\\.|[^"\\])*)"|'([^']*)'/g, (_, one, double, single) => one ?? double?.replace(/\\(["\\$`])/g, '$1') ?? single)
    all.at(-1).push(text)
    if (/^(["'])[^]*\s[^]*\1$/.test(word)) inner.push(...commandsIn(text))
  }
  return [...all.filter((words) => words.length), ...inner]
}

/** Whether a command starts one of these programs: `next dev`, `PORT=4000 next`, `node_modules/.bin/next build`, but neither `next-sitemap` nor `--from next.js`. */
export const starts = (line, ...programs) => new RegExp(`(?:^|[\\s;&|("'/])(?:${programs.join('|')})(?=$|[\\s;&|)"'])`).test(line)
