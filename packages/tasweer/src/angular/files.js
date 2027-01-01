// What Angular gets in place of the files of a site: all of them with our marks in them, and with the drafts, which lie beside the site. It
// has nobody to be told that by, but it takes what it reads from Node, and that is where they are given to it. It works in several threads,
// and each of them reads for itself, so this is in all of them.
import fs from 'node:fs'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { addedAt, changedAt, changedNow } from '../copies.js'

const { root, homes, index, assets, classFile, touchFile } = JSON.parse(process.env.TASWEER_SITE)
const need = createRequire(import.meta.url)
const { readFileSync, readFile, statSync, stat, existsSync, promises } = fs
const own = { readFile: promises.readFile, stat: promises.stat, access: promises.access }

const TEXT = /\.(?:[cm]?[jt]s|html?|css|s[ac]ss|less|pcss|postcss|json|mdx?|txt)$/i
export const isSheet = (file) => /\.(css|scss|sass|less|pcss|postcss)$/i.test(file)

/** The place of a file in the site. Null for one that is none of it: packages, what is made of the site, and our own copies. */
export function placeOf(given) {
  const full = typeof given === 'string' ? path.resolve(given) : given instanceof URL && given.protocol === 'file:' ? fileURLToPath(given) : null
  if (!full?.startsWith(root + path.sep)) return null
  const file = full.slice(root.length + 1).split(path.sep).join('/')
  return /(^|\/)(node_modules|\.[^/]+)(\/|$)/.test(file) ? null : file
}
const beside = (at) => path.join(root, at)
const statOf = (at) => statSync(at, { throwIfNoEntry: false })

/** What the site gives out as it is. */
export const isGiven = (file) => assets.some((dir) => file.startsWith(`${dir}/`))
/** A template, and not a page that goes out as it is. */
const isTemplate = (file) => /\.html?$/i.test(file) && file !== index && !isGiven(file)
/** The code of a file with our marks. Only a class that has its template or its styles in it has some. */
function marked(file, code) {
  if (!isTemplate(file) && !(/(?<!\.d)\.[cm]?ts$/i.test(file) && /\b(template|styles)\s*:/.test(code))) return code
  return need('./marks.js').marked(root, file, code)
}
/** A sheet that says which file it was, see sheets.js. */
const signed = (file, text) => (isSheet(file) ? need('../sheets.js').signed(file, String(text)) : text)

/** Sheets that Tailwind makes something of. */
export const sheets = new Set()

/** Whoever makes something of a sheet asks for its text. One that is asked for its bytes goes to the page as it is, and there it may have to fit a checksum. */
const isText = (how) => Boolean(typeof how === 'string' ? how : how?.encoding)
/** What a file of the site is to hold. Null for what is on the disk. */
function textOf(file, full, isRead = true) {
  const sign = (text) => (isRead ? signed(file, text) : text)
  const added = beside(addedAt(file))
  if (statOf(added)?.isFile()) return sign(readFileSync(added))
  if (!TEXT.test(file) || !statOf(full)?.isFile()) return null
  const code = readFileSync(full, 'utf8')
  const text = sign(changedNow(root, file, code)?.code ?? marked(file, code))
  return text === code ? null : text
}
/** The same for a sheet of Tailwind, which knows nothing of classes that are only in the drafts. */
async function sheetOf(file, full) {
  const text = String(textOf(file, full) ?? readFileSync(full, 'utf8'))
  const { withDrafts, withSource, tailwindOf } = await import('../styles.js')
  const version = tailwindOf(text, full, root)
  if (!version) return text
  sheets.add(file)
  if (version === 4) return withSource(text, full, { classFile, touchFile })
  return withDrafts(text, full, { homes, classFile, classes: () => readFileSync(classFile, 'utf8').split('\n').filter(Boolean) })
}

const as = (text, how) => {
  const encoding = typeof how === 'string' ? how : how?.encoding
  return encoding ? Buffer.from(text).toString(encoding) : Buffer.from(text)
}
fs.readFileSync = function (given, how) {
  const file = placeOf(given)
  const text = file && textOf(file, beside(file), isText(how))
  return text === null ? readFileSync.apply(this, arguments) : as(text, how)
}
fs.readFile = function (given, ...rest) {
  const file = placeOf(given)
  const text = file && textOf(file, beside(file))
  if (text === null) return readFile.apply(this, arguments)
  const [how, done] = rest.length > 1 ? rest : [null, rest[0]]
  process.nextTick(() => done(null, as(text, how)))
}
promises.readFile = async function (given, how) {
  const file = placeOf(given)
  const full = file && beside(file)
  const text = file && (isSheet(file) && isText(how) && existsSync(full) ? await sheetOf(file, full) : textOf(file, full, isText(how)))
  return text === null ? own.readFile.apply(this, arguments) : as(text, how)
}

/** What stands beside the site for a file, or for a folder that is only there with the drafts. A file is as old as its last draft, unless it has been saved since. */
function copyOf(given) {
  const file = placeOf(given)
  if (!file) return null
  const there = statOf(beside(file))
  const added = beside(addedAt(file))
  if (!there || !there.isDirectory()) {
    const found = statOf(added)
    if (found && (!there || found.isFile())) return added
  }
  const changed = there?.isFile() ? statOf(beside(changedAt(file))) : undefined
  return changed && changed.mtimeMs >= there.mtimeMs ? beside(changedAt(file)) : null
}
const bornAt = (given) => {
  const file = placeOf(given)
  return file && !existsSync(beside(file)) ? statOf(beside(addedAt(file))) : undefined
}
/** Whether only the drafts have it: a file, or a folder with such files. */
export const isBorn = (given) => Boolean(bornAt(given))
export const isBornFile = (given) => bornAt(given)?.isFile() ?? false
fs.statSync = function (given, ...rest) {
  return statSync.call(this, copyOf(given) ?? given, ...rest)
}
fs.stat = function (given, ...rest) {
  return stat.call(this, copyOf(given) ?? given, ...rest)
}
promises.stat = async function (given, ...rest) {
  return own.stat.call(this, copyOf(given) ?? given, ...rest)
}
fs.existsSync = function (given) {
  return existsSync.call(this, copyOf(given) ?? given)
}
promises.access = async function (given, ...rest) {
  return own.access.call(this, copyOf(given) ?? given, ...rest)
}
/** What stands in a folder. Sass looks for `_buttons.scss` among all of its names when it is asked for `buttons`. */
const { readdirSync } = fs
fs.readdirSync = function (given, how) {
  const all = readdirSync.bind(this)
  const file = typeof given === 'string' && path.resolve(given) === root ? '' : placeOf(given)
  const added = file === null ? null : beside(addedAt(file))
  if (how?.recursive || !statOf(added ?? '')?.isDirectory()) return all(...arguments)
  const nameOf = (one) => String(one.name ?? one)
  const there = statOf(beside(file)) ? all(...arguments) : []
  const known = new Set(there.map(nameOf))
  // While a file is being written it has another name, which begins with a dot.
  const more = all(added, how).filter((one) => !known.has(nameOf(one)) && !nameOf(one).startsWith('.'))
  for (const one of more) if (one.parentPath) one.parentPath = given
  return [...there, ...more]
}
const { realpathSync } = fs
const real = (find) =>
  function (given, ...rest) {
    // A file that only the drafts have is no link to another one.
    return isBorn(given) ? path.resolve(given) : find.call(this, given, ...rest)
  }
fs.realpathSync = Object.assign(real(realpathSync), { native: real(realpathSync.native) })
syncBuiltinESMExports()
