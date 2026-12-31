// Reads the project's Tailwind setup. Version 4 lives in CSS, version 3 in a config file.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { own } from './packages.js'

const ENDS = ['.scss', '.css', '.sass', '.less']
/** The file of the project that a stylesheet means by the name of a part. Sass leaves out the end of it, and the line that it begins with. Null for a package. */
export function partAt(dir, name) {
  if (/^([a-z]{2,}:|~|tailwindcss(\/|$))/i.test(name)) return null
  const full = path.resolve(dir, name)
  const [home, last] = [path.dirname(full), path.basename(full)]
  const names = ['', ...ENDS].flatMap((end) => [`${last}${end}`, `_${last}${end}`]).map((one) => path.join(home, one))
  return [...names, ...ENDS.flatMap((end) => [`_index${end}`, `index${end}`]).map((one) => path.join(full, one))].find((one) => fs.statSync(one, { throwIfNoEntry: false })?.isFile()) ?? null
}
/** The code of a stylesheet with the files of the project in it that it is made of. */
const withParts = (code, file, seen = new Set([file])) =>
  code.replace(/@(?:import|use|forward)\s+(?:url\()?["']([^"']+)["']\)?[^;]*;/g, (line, name) => {
    const part = partAt(path.dirname(file), name)
    if (!part) return line
    if (seen.has(part)) return ''
    return withParts(fs.readFileSync(part, 'utf8'), part, seen.add(part))
  })
/** A stylesheet with the local files it imports. */
export const readCss = (file) => (fs.existsSync(file) ? withParts(fs.readFileSync(file, 'utf8'), file) : '')

const CONFIGS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((ext) => `tailwind.config.${ext}`)

/**
 * The project's own Tailwind 3 with its config, or null.
 * @param {string | string[]} homes the folders that the config may be in, the one that matters most first: one project may hold several sites
 */
export function tailwind3(homes) {
  const file = [homes].flat().flatMap((home) => CONFIGS.map((name) => path.join(home, name))).find((f) => fs.existsSync(f))
  if (!file) return null
  const require = createRequire(file)
  const { version } = require('tailwindcss/package.json')
  if (!version.startsWith('3.')) return null
  return { require, version, file, config: require('tailwindcss/loadConfig')(file) }
}

/** Colours the project adds or defines itself; Tailwind's stock palette is not a design system. */
export async function tailwindColors(homes) {
  const tw = tailwind3(homes)
  if (!tw) return {}
  const presets = (tw.config.presets ?? []).filter((p) => typeof p === 'object')
  const colors = {}
  const add = (values, prefix = '') => {
    for (const [name, value] of Object.entries(values ?? {})) {
      const key = name === 'DEFAULT' ? prefix : prefix ? `${prefix}-${name}` : name
      if (typeof value === 'string') colors[key] = value.replace(/\s*\/\s*<alpha-value>/, '')
      else if (typeof value === 'object') add(value, key)
    }
  }
  for (const { theme } of [...presets, tw.config]) for (const set of [theme?.colors, theme?.extend?.colors]) if (typeof set === 'object') add(set)
  for (const plain of ['transparent', 'current', 'inherit']) delete colors[plain]
  return colors
}

/** The rules for some classes and nothing else, for a Tailwind 3 that cannot be given a config in a stylesheet. */
async function rulesFor({ require, config }, classes) {
  if (!classes.length) return ''
  const plugin = require('tailwindcss')
  const postcss = createRequire(require.resolve('tailwindcss/package.json'))('postcss')
  return (await postcss([plugin({ ...config, content: [{ raw: classes.join(' '), extension: 'html' }], safelist: [] })]).process('@tailwind utilities;', { from: undefined })).css
}

/** Whether a file can be the one that Tailwind makes something of. */
export const isSheet = (file) => /\.(css|scss|pcss|postcss)$/.test(file)
/** Which version of Tailwind makes something of a style sheet, 3 or 4. Null when none does. Both can be asked for with `@import "tailwindcss/utilities"`, or with `@use` in Sass. */
export function tailwindIn(code, root) {
  const guess = /@(?:import|use)\s+["']tailwindcss/.test(code) ? 4 : /@tailwind\s+utilities/.test(code) ? 3 : null
  const mine = guess && own(root, 'tailwindcss')
  return mine ? (mine.major < 4 ? 3 : 4) : guess
}
/** The same for a sheet with all the parts that it is made of. Whoever makes it takes those from the disk, and nobody else gets to see them. */
export const tailwindOf = (code, file, root) => tailwindIn(code, root) ?? tailwindIn(withParts(code, file), root)

/** What makes styles out of the classes in the code: Tailwind, and those that know its classes too. */
const MAKERS = /tailwind|unocss|windicss|twind/i
/**
 * Whether nothing says that a class of Tailwind does anything on a site. Its sheet may be out of our sight, in another package, so it is enough that one of them is installed, or that the packages,
 * the settings or the code have a word of it.
 * @param {string} root
 * @param {() => Iterable<string>} files all files of the code, asked for only when nothing else speaks of it
 */
export function isMute(root, files) {
  const speaks = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() && MAKERS.test(fs.readFileSync(file, 'utf8'))
  const namesIn = (dir) => (fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? fs.readdirSync(dir) : [])
  for (let dir = root, above = null; dir !== above; above = dir, dir = path.dirname(dir)) {
    // What a package of a package has asked for lies apart in pnpm and Bun, and without any folder in Yarn.
    if (['', '.pnpm/node_modules', '.bun/node_modules'].some((at) => namesIn(path.join(dir, 'node_modules', at)).some((name) => MAKERS.test(name)))) return false
    if (speaks(path.join(dir, 'package.json')) || speaks(path.join(dir, '.pnp.cjs'))) return false
    if (fs.existsSync(path.join(dir, '.git'))) break
  }
  // Among all that could be installed a lock names Tailwind too: the tools of Angular would take it if it were there.
  const beside = namesIn(root).filter((name) => /\.(html|json|[cm]?[jt]s)$/.test(name) && !/^(package-lock|npm-shrinkwrap)\.json$/.test(name)).map((name) => path.join(root, name))
  return ![...beside, ...[...files()].filter((file) => /\.(html|css|s[ac]ss|less|styl|p(ost)?css|[cm]?[jt]sx?|vue|svelte|astro)$/.test(file))].some(speaks)
}

const posix = (file) => file.split(path.sep).join('/')
/**
 * Lets Tailwind 4 generate classes that exist only in drafts so far. It reads a style sheet anew only when a file that the sheet is made of has
 * become newer on the disk, and drafts are not there: `touchFile` is a part of it that is empty, and is touched instead.
 */
export const withSource = (code, file, { classFile, touchFile }) => `${code}\n@source ${JSON.stringify(posix(classFile))};\n@import ${JSON.stringify(posix(path.relative(path.dirname(file), touchFile)))};\n`

/** So many different lines are kept: a project of a thousand files has about sixty thousand. */
const LINES = 200000

/** How one file names another. Both kinds of modules, and Tailwind, take what starts with a dot for a file. */
const nameFrom = (dir, file) => posix(path.relative(dir, file)).replace(/^(?!\.\.?\/)/, './')

/**
 * The config of the project that looks for classes in one more file. It is written once, next to that file. When a rule of the stylesheet is
 * another one, Tailwind looks through every line of the project anew, and that is most of what it does: so what it finds in a line is kept.
 */
function configWith(classFile, config, { require }) {
  const dir = path.dirname(classFile)
  // One project may have several, each in a folder of its own.
  const file = path.join(dir, `tasweer-${nameFrom(dir, config).replace(/^\W+/, '').replace(/\W+/g, '-')}.cjs`)
  const code = `const found = require(${JSON.stringify(nameFrom(dir, config))})
const own = found.default ?? found
const content = Array.isArray(own.content) ? { files: own.content } : { ...own.content }
// Its files are named from its own folder then, and this is another one.
const isNear = content.relative ?? (own.future === 'all' || own.future?.relativeContentPathsByDefault)
const from = (file) => (isNear && typeof file === 'string' ? file.replace(/^!?/, (not) => not + ${JSON.stringify(`${posix(path.dirname(config))}/`)}) : file)
const known = new Map()
const lines = () => {
  try {
    const tailwind = ${JSON.stringify(nameFrom(dir, path.dirname(require.resolve('tailwindcss/package.json'))))}
    const { prefix, separator } = require(tailwind + '/resolveConfig')(own)
    const look = require(tailwind + '/lib/lib/defaultExtractor').defaultExtractor({ tailwindConfig: { prefix, separator } })
    return { DEFAULT: (line) => known.get(line) ?? (known.size < ${LINES} ? known.set(line, look(line)).get(line) : look(line)) }
  } catch {
    return {}
  }
}
const extract = { ...lines(), ...(typeof content.extract === 'function' ? { DEFAULT: content.extract } : content.extract) }
module.exports = { ...own, content: { ...content, extract, relative: false, files: [...(content.files ?? []).map(from), ${JSON.stringify(nameFrom(process.cwd(), classFile))}] } }
`
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== code) fs.writeFileSync(file, code)
  return file
}

/**
 * Gives a stylesheet of Tailwind 3 the classes that so far exist only in drafts. Tailwind goes through the whole project again whenever the stylesheet
 * is another one, and that takes a second or more for every edit. So it stays the same, and only the file with the classes changes.
 * @param {string} code
 * @param {string} file the stylesheet
 * @param {{ homes: string | string[], classFile: string, classes(): string[] }} drafts
 */
export async function withDrafts(code, file, { homes, classFile, classes }) {
  const tw = tailwind3(homes)
  if (!tw) return code
  // "@config" came with 3.2, and what is left of Tailwind 2 in a config has the last word on where to look.
  if (Number(tw.version.split('.')[1]) < 2 || tw.config.purge) return `${code}\n${await rulesFor(tw, classes())}`
  const [line, , named] = code.match(/@config\s+(["'])(.+?)\1\s*;?/) ?? []
  const config = configWith(classFile, named ? path.resolve(path.dirname(file), named) : tw.file, tw)
  return `${line ? code.replace(line, '') : code}\n@config ${JSON.stringify(nameFrom(path.dirname(file), config))};\n`
}
