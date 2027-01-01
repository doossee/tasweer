// Sets of icons for the editor. A page of Flutter does not know its icons from the inside, so what each of them is and what the others look like is
// read in the code of the packages.
import { iconNamed, iconsOf, setBy, stylesOf } from '../dart/icons.js'
import { drawnAs, letterOf } from '../glyphs.js'

/** `arrow_2` comes before `arrow_10`. */
const { compare } = new Intl.Collator('en', { numeric: true })
const isPlainer = (a, b) => a.length - b.length || compare(a, b)

export class FlutterIcons {
  /**
   * @param {() => import('./project.js').FlutterProject} project
   * @param {() => string} address where the app runs: it has the fonts
   */
  constructor(project, address) {
    this.project = project
    this.address = address
    /** By the sets: names by their letters, for each style that a set is told. */
    this.known = new WeakMap()
  }

  /** The fonts of the running app. With any other one an icon would be an empty box. */
  async fonts() {
    this.families ??= await fetch(`${this.address()}/assets/FontManifest.json`).then((res) => (res.ok ? res.json() : null)).then((all) => all && new Set(all.map(({ family }) => family))).catch(() => null)
    return this.families ?? new Set()
  }

  /** The app may have got others. */
  forget() {
    this.families = null
  }

  /** Names of a set by the letters that they stand for, the plainest one first. */
  byLetter(source, style = null) {
    const { libraries } = this.project()
    const set = setBy(source, libraries)
    if (!set) return new Map()
    let known = this.known.get(set)
    if (known?.version !== libraries.version) this.known.set(set, (known = { version: libraries.version, styles: new Map() }))
    if (!known.styles.has(style)) {
      const names = new Map()
      for (const [name, icon] of iconsOf(set, libraries, style)) {
        const letter = letterOf(icon)
        if (!names.has(letter)) names.set(letter, { family: icon.family, list: [] })
        names.get(letter).list.push(name)
      }
      for (const { list } of names.values()) list.sort(isPlainer)
      known.styles.set(style, names)
    }
    return known.styles.get(style)
  }

  /**
   * The names of each icon of a set, the plainest one first. Null when the app has not got its letters.
   * @param {string} source
   * @returns {Promise<string[][] | null>}
   */
  async all(source) {
    const fonts = await this.fonts()
    const all = [...this.byLetter(source).values()].filter(({ family }) => fonts.has(family)).map(({ list }) => list)
    return all.length ? all.sort(([a], [b]) => compare(a, b)) : null
  }

  /** Those of a set that the app has already, each as many times as its code names it. */
  used(source) {
    return this.project().usedIcons(source)
  }

  /**
   * The markup of these icons. Null for a name that has none.
   * @param {string} source
   * @param {string[]} names
   * @param {{ size?: number, weight?: string }} look `weight` is the style, where the icons of a set are told one
   */
  async draw(source, names, { size, weight }) {
    const { libraries } = this.project()
    const set = setBy(source, libraries)
    return names.map((name) => {
      const icon = set && iconNamed(set, name, libraries, weight ?? null)
      return icon ? drawnAs(icon, size > 0 ? size : undefined) : null
    })
  }

  /**
   * What an icon of the page is, in each of the sets that have it. A letter may be there in several of them: `PhosphorIcons.house(PhosphorIconsStyle.bold)` is `PhosphorIconsBold.house`.
   * @param {{ sources: string[], svg: string }} asked `svg` is its element in the page, which says what letter it is
   * @returns {Promise<{ source: string, names: string[], look: { weight?: string } }[]>}
   */
  async find({ sources, svg }) {
    const [, letter] = svg.match(/ data-glyph="([^"]+)"/) ?? []
    const { libraries } = this.project()
    return !letter ? [] : sources.flatMap((source) => {
      const set = setBy(source, libraries)
      const { values, usual } = (set && stylesOf(set, libraries)) ?? { values: [null], usual: null }
      // The usual one needs not to be said.
      const style = [usual, ...values].find((one) => this.byLetter(source, one).has(letter))
      return style === undefined ? [] : [{ source, names: this.byLetter(source, style).get(letter).list, look: style === usual ? {} : { weight: style } }]
    })
  }
}
