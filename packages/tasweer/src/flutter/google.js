// Google Fonts: which families there are, and the files of one. They become files of the app, which then needs nobody to draw its words.
import fs from 'node:fs'
import { EditError } from '../errors.js'

const PATIENCE = 30_000
/** A family of hieroglyphs may be as large as that. */
const LIMIT = 64 << 20
/** Where to ask. Tests have a server of their own. */
const [STYLES, PAGES] = [() => process.env.TASWEER_FONTS ?? 'https://fonts.googleapis.com', () => process.env.TASWEER_FONTS ?? 'https://fonts.google.com']

/**
 * @typedef {object} Family
 * @property {string} name
 * @property {'s' | 'e' | 'd' | 'h' | 'm'} kind without serifs, with them, for titles, by hand, or for code
 * @property {number[]} weights
 * @property {number[]} italics
 * @property {string[]} scripts which letters it has (alphabets.js)
 */
let known = null
/** All of them, those that are used most first. `scripts/google-fonts.js` writes the list down anew. @returns {Map<string, Family>} */
export function families() {
  known ??= new Map(fs.readFileSync(new URL('./google.txt', import.meta.url), 'utf8').trim().split('\n').map((line) => {
    const [name, kind, weights, italics, scripts] = line.split('|')
    return [name, { name, kind, weights: [...weights].map((digit) => digit * 100), italics: [...italics].map((digit) => digit * 100), scripts: scripts.split(' ') }]
  }))
  return known
}

/** What the files of a font are called by everybody: `Inter-SemiBoldItalic.ttf`. */
const NAMES = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' }
/** @typedef {{ weight: number, isItalic: boolean }} Face */
export const fileOf = (family, { weight, isItalic }) => `${family.replace(/ /g, '')}-${`${NAMES[weight]}${isItalic ? 'Italic' : ''}`.replace('RegularItalic', 'Italic')}.ttf`

const nearest = (all, weight) => all.toSorted((a, b) => Math.abs(a - weight) - Math.abs(b - weight) || b - a)[0]
/**
 * The faces of a family that are as near as can be to those that are wanted.
 * @param {string} name
 * @param {{ weights: number[], hasItalic: boolean }} wanted
 * @returns {Face[]}
 */
export function facesFor(name, { weights, hasItalic }) {
  const { weights: plain, italics } = families().get(name)
  const of = (all, isItalic) => [...new Set(weights.map((weight) => nearest(all, weight)))].sort((a, b) => a - b).map((weight) => ({ weight, isItalic }))
  // One of them has nothing but slanted letters.
  return [...(plain.length ? of(plain, false) : []), ...(italics.length && (hasItalic || !plain.length) ? of(italics, true) : [])]
}

async function fetched(address) {
  const answer = await fetch(address, { signal: AbortSignal.timeout(PATIENCE) })
  if (!answer.ok) throw new Error(`${answer.status} ${address}`)
  const parts = []
  let size = 0
  for await (const part of answer.body ?? []) {
    size += part.length
    if (size > LIMIT) throw new Error(`More than ${LIMIT} bytes: ${address}`)
    parts.push(part)
  }
  return Buffer.concat(parts)
}
const isFont = (bytes) => bytes.length > 4 && [0x00010000, 0x4f54544f, 0x74727565].includes(bytes.readUInt32BE(0))

const TERMS = /^(OFL|LICENSE|UFL)\.txt$/i
/** Whether a file is such a text, which came along with a font: `Lora-OFL.txt`. No app reads it. */
export function isTerms(file) {
  const [, name, terms] = /([^/]+)-([^/-]+)$/.exec(file) ?? []
  return TERMS.test(terms) && [...families().keys()].some((family) => family.replaceAll(' ', '') === name)
}
/** Under which terms the font may be given to others: the text goes along with it. It is not worth doing without the font when there is none to be had. */
async function termsOf(name) {
  try {
    const said = (await fetched(`${PAGES()}/download/list?family=${encodeURIComponent(name)}`)).toString()
    const { manifest } = JSON.parse(said.slice(said.indexOf('{')))
    const found = manifest.files.find(({ filename }) => TERMS.test(filename))
    return found?.contents ? { name: `${name.replace(/ /g, '')}-${found.filename}`, text: found.contents } : null
  } catch {
    return null
  }
}

/**
 * Fetches a family. Google hears nothing but its name and the faces that are asked for.
 * @param {string} name
 * @param {Face[]} faces
 * @returns {Promise<{ files: { face: Face, bytes: Buffer }[], terms: { name: string, text: string } | null }>}
 */
export async function fetchFamily(name, faces) {
  try {
    const tuples = faces.map(({ weight, isItalic }) => `${Number(isItalic)},${weight}`).sort()
    const asked = async () => {
      const styles = (await fetched(`${STYLES()}/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:ital,wght@${tuples.join(';')}`)).toString()
      const said = [...styles.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, rules]) => ({
        face: { weight: Number(/font-weight:\s*(\d+)/.exec(rules)?.[1]), isItalic: /font-style:\s*italic/.test(rules) }, url: /url\(["']?([^"')]+)/.exec(rules)?.[1],
      }))
      return Promise.all(said.map(async ({ face, url }) => ({ face, bytes: await fetched(url) })))
    }
    const [files, terms] = await Promise.all([asked(), termsOf(name)])
    if (!files.length || !files.every(({ bytes }) => isFont(bytes))) throw new Error(`No files for ${name}`)
    return { files, terms }
  } catch (error) {
    throw new EditError(`Не получилось скачать шрифт ${name}: Google Fonts не отвечает. Проверьте интернет и попробуйте ещё раз.`, { cause: error })
  }
}
