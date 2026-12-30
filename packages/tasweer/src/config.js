// Finds out how a project is laid out, so that nothing has to be set up by hand.
import fs from 'node:fs'
import path from 'node:path'
import { asked } from './packages.js'

/**
 * What tasweer.json may hold. Everything is optional.
 * @typedef {object} Options
 * @property {string} [src] folder with the code, "src" by default
 * @property {string} [ui] folder of the system components, e.g. "src/shared/ui"
 * @property {string} [css] the stylesheet that loads Tailwind
 * @property {string[]} [colors] names of the colour tokens; read from the styles when absent
 * @property {string[]} [wrap] providers the components need around them, as "file#Export", outermost first
 * @property {string} [alias] import path of the ui folder, from components.json
 * @property {string} [platform] what opens a folder that has the settings of several platforms, when its scripts do not tell
 * @property {string} [project] which of the sites in angular.json is meant, when its scripts do not tell
 * @property {{ url: string, mode: string }[]} [urls] addresses besides localhost the project may be edited on
 * @property {{ name?: string, url: string, paths?: string[] }[]} [data] servers the page can take real data from; paths are sent there, "/api" by default
 */

export const CONFIG = 'tasweer.json'
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw new Error(`${path.basename(file)}: ${error.message}`)
  }
}
/** Names that the settings of a site on Astro may have. */
export const ASTRO = ['mjs', 'js', 'ts', 'mts', 'cjs', 'cts'].map((end) => `astro.config.${end}`)
/** Whether a folder holds a site on Astro. It may do without any settings. */
export const isOnAstro = (root) => 'astro' in asked(root) && [...ASTRO, 'src/pages'].some((name) => fs.existsSync(path.join(root, name)))
/** Whether a folder holds a site on Angular. One for several of them may have others beside it, and its settings tell. */
export const isOnAngular = (root, all = asked(root)) => '@angular/core' in all && (fs.existsSync(path.join(root, 'angular.json')) || !['react', 'vue', 'svelte'].some((name) => name in all))
/**
 * How the components of a project are written. One that has React too is one of React. Nuxt brings its own Vue, and a site on Astro may have components of all kinds in its own.
 * @returns {import('./dialect.js').Lang}
 */
export function writtenIn(root) {
  const all = asked(root)
  if ('nuxt' in all) return 'vue'
  if (isOnAstro(root)) return 'astro'
  if (isOnAngular(root, all)) return 'angular'
  return 'react' in all ? 'jsx' : 'vue' in all ? 'vue' : 'svelte' in all ? 'svelte' : 'jsx'
}
const isDir = (dir) => fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ?? false

/** Parts almost every design system has. */
const PRIMITIVES = /^(button|input|badge|card|select|checkbox|switch|dialog|modal|tooltip|tabs|table|avatar|label|textarea|radio|radio-group|dropdown|dropdown-menu|popover|separator|spinner|alert|toast)$/

/** Folders right in a project that hold what has been made of it. */
export const RESULTS = ['out', 'dist', 'build', 'coverage', 'storybook-static']
const namesIn = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return [] // It may not be read.
  }
}

/** Folder with the most primitives. "ui/button.tsx" and "ui/button/button.tsx" both count for "ui". */
function findUi(root, src) {
  const found = new Map()
  const ends = writtenIn(root) === 'angular' ? /(\.(component|directive))?(?<!\.(spec|d))\.ts$/ : /\.([jt]sx|vue|svelte|astro)$/
  const visit = (dir, depth) => {
    for (const entry of namesIn(dir)) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || (dir === root && [...RESULTS, 'public'].includes(entry.name))) continue
      const kebab = entry.name.replace(ends, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
      const primitive = PRIMITIVES.test(kebab) && (entry.isDirectory() || ends.test(entry.name))
      if (primitive) found.set(dir, (found.get(dir) ?? 0) + 1)
      else if (entry.isDirectory() && depth < 6) visit(path.join(dir, entry.name), depth + 1)
    }
  }
  visit(path.join(root, src), 0)
  const [best] = [...found].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1])
  return best ? path.relative(root, best[0]).split(path.sep).join('/') : null
}

/**
 * @param {string} [src] folder with the code, "." for the whole project, when it is known already
 * @returns {Options}
 */
export function detect(root, src = ['src', 'app', 'client/src', 'client'].find((dir) => isDir(path.join(root, dir)))) {
  if (!src) return {}
  const shadcn = readJson(path.join(root, 'components.json'))
  const alias = shadcn?.aliases?.ui ?? (shadcn?.aliases?.components && `${shadcn.aliases.components}/ui`)
  const named = alias && path.posix.join(src, alias.replace(/^[^/]*\//, (first) => (/^[$#]lib\//.test(first) ? 'lib/' : '')).replace(new RegExp(`^${src}/`), ''))
  const ui = named && isDir(path.join(root, named)) ? named : findUi(root, src)
  const css = shadcn?.tailwind?.css
  return {
    ...(src !== 'src' && { src }),
    ...(ui && { ui }),
    ...(alias && ui === named && { alias }),
    ...(css && fs.existsSync(path.join(root, css)) && { css }),
  }
}

/** People write `localhost:8000` and `api.example.com` too, and only code cannot read those. */
const addressOf = (url) => (/^https?:\/\//i.test(url) ? url : `${/^(localhost|\d+(\.\d+){3}|\[)/i.test(url) ? 'http' : 'https'}://${url}`)
const plainly = (list) => list.filter((one) => typeof one?.url === 'string').map((one) => ({ ...one, url: addressOf(one.url) })).filter(({ url }) => URL.canParse(url))

/** Settings of a project: what was found, unless tasweer.json or the plugin call says otherwise. */
export function readConfig(root, given = {}, src = undefined) {
  const { urls, data, ...options } = { ...detect(root, src), ...readJson(path.join(root, CONFIG)), ...given }
  return { ...options, ...(urls && { urls: plainly(urls) }), ...(data && { data: plainly(data) }) }
}

export function writeConfig(root, { alias, ...rest }) {
  fs.writeFileSync(path.join(root, CONFIG), `${JSON.stringify(rest, null, 2)}\n`)
}

/** Change one setting and leave the others as the developer wrote them. */
export const changeConfig = (root, change) => writeConfig(root, { ...readJson(path.join(root, CONFIG)), ...change })
