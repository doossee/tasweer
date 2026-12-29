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
 * @returns {{ version: string, major: number, dir: string, load(part?: string): Promise<any> } | null}
 */
export function own(root, name) {
  try {
    const file = findPackage(root, name)
    const { version } = JSON.parse(fs.readFileSync(file, 'utf8'))
    return { version, major: Number(version.split('.')[0]), dir: path.dirname(file), load: (part = '.') => import(pathToFileURL(entry(file, part))) }
  } catch {
    return null
  }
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

/** The commands of the project itself, those that show its site first. */
export function scriptsIn(root) {
  try {
    const { scripts } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    const { dev, start, ...others } = scripts ?? {}
    return [dev, start, ...Object.values(others)].filter((line) => typeof line === 'string')
  } catch {
    return []
  }
}

/** Whether a command starts one of these programs: `next dev`, `PORT=4000 next`, `node_modules/.bin/next build`, but neither `next-sitemap` nor `--from next.js`. */
export const starts = (line, ...programs) => new RegExp(`(?:^|[\\s;&|("'/])(?:${programs.join('|')})(?=$|[\\s;&|)"'])`).test(line)
