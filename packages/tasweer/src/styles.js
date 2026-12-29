// Reads the project's Tailwind setup. Version 4 lives in CSS, version 3 in a config file.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

/** A stylesheet with the local files it imports. */
export function readCss(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return ''
  seen.add(file)
  return fs.readFileSync(file, 'utf8').replace(/@import\s+(?:url\()?["'](\.[^"']+)["']\)?[^;]*;/g, (_, to) => readCss(path.resolve(path.dirname(file), to), seen))
}

const CONFIGS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((ext) => `tailwind.config.${ext}`)

/** The project's own Tailwind 3 with its config, or null. */
export function tailwind3(root) {
  const file = CONFIGS.map((name) => path.join(root, name)).find((f) => fs.existsSync(f))
  if (!file) return null
  const require = createRequire(path.join(root, 'package.json'))
  const { version } = require('tailwindcss/package.json')
  if (!version.startsWith('3.')) return null
  return { require, version, file, config: require('tailwindcss/loadConfig')(file) }
}

/** Colours the project adds or defines itself; Tailwind's stock palette is not a design system. */
export async function tailwindColors(root) {
  const tw = tailwind3(root)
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
/** Which version of Tailwind makes something of a style sheet. Null when none does. */
export const tailwindIn = (code) => (/@import\s+["']tailwindcss/.test(code) ? 4 : /@tailwind\s+utilities/.test(code) ? 3 : null)

const posix = (file) => file.split(path.sep).join('/')
/**
 * Lets Tailwind 4 generate classes that exist only in drafts so far. It reads a style sheet anew only when a file that the sheet is made of has
 * become newer on the disk, and drafts are not there: `touchFile` is a part of it that is empty, and is touched instead.
 */
export const withSource = (code, file, { classFile, touchFile }) => `${code}\n@source ${JSON.stringify(posix(classFile))};\n@import ${JSON.stringify(posix(path.relative(path.dirname(file), touchFile)))};\n`

/** How one file names another. Both kinds of modules, and Tailwind, take what starts with a dot for a file. */
const nameFrom = (dir, file) => posix(path.relative(dir, file)).replace(/^(?!\.\.?\/)/, './')

/** The config of the project that looks for classes in one more file. It is written once, next to that file. */
function configWith(classFile, config) {
  const dir = path.dirname(classFile)
  const file = path.join(dir, `tasweer-${path.basename(config).replace(/\W+/g, '-')}.cjs`)
  const code = `const found = require(${JSON.stringify(nameFrom(dir, config))})
const own = found.default ?? found
const content = Array.isArray(own.content) ? { files: own.content } : { ...own.content }
// Its files are named from its own folder then, and this is another one.
const isNear = content.relative ?? (own.future === 'all' || own.future?.relativeContentPathsByDefault)
const from = (file) => (isNear && typeof file === 'string' ? file.replace(/^!?/, (not) => not + ${JSON.stringify(`${posix(path.dirname(config))}/`)}) : file)
module.exports = { ...own, content: { ...content, relative: false, files: [...(content.files ?? []).map(from), ${JSON.stringify(nameFrom(process.cwd(), classFile))}] } }
`
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== code) fs.writeFileSync(file, code)
  return file
}

/**
 * Gives a stylesheet of Tailwind 3 the classes that so far exist only in drafts. Tailwind goes through the whole project again whenever the stylesheet
 * is another one, and that takes a second or more for every edit. So it stays the same, and only the file with the classes changes.
 * @param {string} code
 * @param {string} file the stylesheet
 * @param {{ root: string, classFile: string, classes(): string[] }} drafts
 */
export async function withDrafts(code, file, { root, classFile, classes }) {
  const tw = tailwind3(root)
  if (!tw) return code
  // "@config" came with 3.2, and what is left of Tailwind 2 in a config has the last word on where to look.
  if (Number(tw.version.split('.')[1]) < 2 || tw.config.purge) return `${code}\n${await rulesFor(tw, classes())}`
  const [line, , named] = code.match(/@config\s+(["'])(.+?)\1\s*;?/) ?? []
  const config = configWith(classFile, named ? path.resolve(path.dirname(file), named) : tw.file)
  return `${line ? code.replace(line, '') : code}\n@config ${JSON.stringify(nameFrom(path.dirname(file), config))};\n`
}
