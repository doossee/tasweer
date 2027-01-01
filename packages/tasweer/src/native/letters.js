// Families of icons in an app on React Native: what the words of each stand for, and what these icons look like. Each of them is a letter of a font.
import fs from 'node:fs'
import path from 'node:path'
import { familyOf, isLetters, plainName } from '../iconnames.js'
import { own } from '../packages.js'
import { openFont } from './font.js'

/** Where the packages have their tables of words and their fonts. Expo puts its own one in the place of the one that it is made from. */
const PLACES = {
  '@expo/vector-icons': { owner: '@expo/vector-icons', tables: 'build/vendor/react-native-vector-icons/glyphmaps', fonts: 'build/vendor/react-native-vector-icons/Fonts' },
  'react-native-vector-icons': { owner: 'react-native-vector-icons', tables: 'glyphmaps', fonts: 'Fonts' },
}
/** `arrow-2` comes before `arrow-10`. */
const { compare } = new Intl.Collator('en', { numeric: true })
const namesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/**
 * @typedef {{ letters: Map<string, number>, all: string[][], drawn(name: string, look?: Record<string, unknown>): string | null }} Family `letters` are the numbers of the letters by their names, and `all` has the names of each icon, the plainest one first
 */
const known = new Map()
/**
 * A family of letters by its source, `@expo/vector-icons/Ionicons`. Null when it is not installed, or comes without its letters.
 * @returns {Family | null}
 */
export function familyIn(root, source) {
  const { home, name, tag } = familyOf(source)
  for (const { owner, tables, fonts } of [PLACES[home] ?? { owner: source, tables: 'glyphmaps', fonts: 'fonts' }, PLACES['@expo/vector-icons']]) {
    const { dir } = own(root, owner) ?? {}
    const files = dir ? namesIn(path.join(dir, tables)) : []
    // What costs nothing goes by "FontAwesome6Free", beside the one that has to be paid for.
    const table = [tag, `${tag}Free`].flatMap((one) => files.find((file) => plainName(file) === plainName(`${one}.json`)) ?? [])[0]
    if (!table) continue
    const key = path.join(dir, tables, table)
    if (!known.has(key)) known.set(key, read(key, path.join(dir, fonts), name))
    return known.get(key)
  }
  return null
}

/** @returns {Family | null} */
function read(table, home, name) {
  const fonts = new Map(namesIn(home).flatMap((file) => {
    const [, family, style = ''] = file.match(/^([A-Za-z\d]+?)(?:_(\w+))?\.ttf$/) ?? []
    return family && plainName(family) === plainName(name) ? [[style.toLowerCase(), path.join(home, file)]] : []
  }))
  /** Some have a font for each of their styles, and not every icon is in all of them. */
  const meta = table.replace(/\.json$/, '_meta.json')
  const styles = fs.existsSync(meta) ? Object.entries(readJson(meta)).map(([style, names]) => ({ style: style.replace(/^brand$/, 'brands'), names: new Set(names) })).filter(({ style }) => fonts.has(style)) : null
  const letters = new Map(Object.entries(readJson(table)).filter(([name, letter]) => Number.isInteger(letter) && (!styles || styles.some(({ names }) => names.has(name)))))
  if (!letters.size || !fonts.size) return null
  const opened = new Map()
  const fontFor = (style) => {
    if (!opened.has(style)) opened.set(style, openFont(fs.readFileSync(fonts.get(style))))
    return opened.get(style)
  }
  const styleOf = (name, look) => {
    const wanted = look.iconStyle ?? ['brand', 'solid', 'regular'].find((one) => look[one] === true) ?? 'regular'
    const has = ({ style, names }, one) => names.has(name) && (!one || style === one.replace(/^brand$/, 'brands'))
    return (styles.find((one) => has(one, wanted)) ?? styles.find((one) => has(one)))?.style
  }
  const byLetter = new Map()
  for (const [one, letter] of letters) byLetter.set(letter, [...(byLetter.get(letter) ?? []), one])
  const all = [...byLetter.values()].map((names) => names.sort((a, b) => a.length - b.length || compare(a, b))).sort(([a], [b]) => compare(a, b))
  return {
    letters,
    all,
    drawn(name, { size = SIDE, color = 'currentColor', ...look } = {}) {
      const style = styles ? styleOf(name, look) : ''
      const letter = letters.get(name)
      const shape = letter === undefined || !fonts.has(style) ? null : fontFor(style)?.drawn(letter)
      return shape ? drawing(shape, size, color) : null
    },
  }
}

/** So large is a letter that is not told how large it is to be. */
const SIDE = 12
/** What tells of one letter in which style of the font it is drawn. Who makes it may have told only its name further on. */
const STYLES = /^(iconStyle|solid|regular|brand|light|thin|duotone|sharp(Light|Solid)?)$/
const said = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
/** A letter as a drawing that is as large as the letter would be. What is wider stands out on both sides of it. */
const drawing = ({ side, width, middle, path }, size, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${said(size)}" height="${said(size)}" viewBox="${(width - side) / 2} ${-middle - side / 2} ${side} ${side}" fill="${said(color)}" overflow="visible"><path d="${path}"></path></svg>`

/** The icons of an app on React Native: families of letters, and sets of drawings, which the other book has. */
export class NativeIcons {
  /**
   * @param {import('../iconbook.js').IconBook} book
   * @param {(source: string) => string} from a folder whose files take icons of this family
   */
  constructor(book, from) {
    this.book = book
    this.from = from
  }

  family = (source) => familyIn(this.from(source), source)

  /** The names of each icon of a set, the plainest one first. Null when the set cannot be read. */
  async all(source) {
    return isLetters(source) ? (this.family(source)?.all ?? null) : this.book.all(source)
  }

  /** The markup of these icons, given such props. Null for a name that has none. */
  async draw(source, names, look) {
    return isLetters(source) ? names.map((name) => this.family(source)?.drawn(name, look) ?? null) : this.book.draw(source, names, look)
  }

  /**
   * What an icon of the page is. A letter says itself which one it is, and the tag that has made it by which name. Later families have most of the letters of earlier ones, and then the font tells.
   * @param {{ sources: string[], svg: string, makers: { called: string[], look: Record<string, unknown> }[] }} asked
   * @returns {Promise<{ source: string, names: string[], look: object }[] | null>}
   */
  async find({ sources, svg, makers }) {
    const isDrawing = /^<svg\b/.test(svg)
    if (isDrawing) return this.book.find({ sources: sources.filter((source) => !isLetters(source)), svg, makers })
    const letter = svg.match(/>([^<>])<\//u)?.[1].codePointAt(0)
    const font = plainName(svg.match(/font-family:\s*([^;"]+|&quot;[^&]+)/)?.[1].replace('&quot;', '') ?? '')
    const named = makers.filter(({ look }) => typeof look.name === 'string')
    const [first] = named
    if (!first || letter === undefined) return []
    const styles = named.filter(({ look }) => look.name === first.look.name).toReversed().flatMap(({ look }) => Object.entries(look).filter(([name]) => STYLES.test(name)))
    const look = { ...Object.fromEntries(styles), ...first.look }
    const found = sources.flatMap((source) => {
      if (!isLetters(source)) return []
      const { letters, all } = this.family(source) ?? {}
      return letters?.get(look.name) === letter ? [{ source, names: all.find((names) => names.includes(look.name)), look, nearness: nearness(font, plainName(familyOf(source).tag)) }] : []
    })
    const most = Math.max(...found.map((one) => one.nearness))
    return found.filter((one) => one.nearness === most).map(({ nearness: _, ...one }) => one)
  }

  close = () => this.book.close()
}
/** How much of the name of a font is that of a family. Of two that have the same of it the one with less besides is nearer: `FontAwesome` before `FontAwesome6`. */
const nearness = (font, family) => (font.startsWith(family) || family.startsWith(font) ? Math.min(font.length, family.length) - Math.abs(font.length - family.length) / 1000 : 0)
