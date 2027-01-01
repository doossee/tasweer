// What an app takes along, as it is now: its data, its letters and the list of those. Before 3.47 the tool of Flutter gives the page only what was there when the app began, and as it was then.
import fs from 'node:fs'
import path from 'node:path'
import { assetsIn, familiesIn, isTaken, lettersIn, PUBSPEC } from './assets.js'
import { readFiles, writeFiles } from './manifest.js'

const PLACE = '/assets/'
const LETTERS = /\.(ttf|otf|ttc|woff2?)$/i
const TEXTS = { json: 'application/json', arb: 'application/json', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', xml: 'text/xml', csv: 'text/csv', txt: 'text/plain', md: 'text/plain', yaml: 'text/plain', yml: 'text/plain' }
/** Settings of the app are texts as well: `.env.prod`. */
const SETTINGS = /^\.env/
const kindOf = (file) => TEXTS[path.extname(file).slice(1).toLowerCase()] ?? (SETTINGS.test(path.basename(file)) ? 'text/plain' : null)
/** Some files become others on their way into the app, and only the tool knows how. */
const ARE_MADE = /^\s*(-\s+)?transformers:/m

const decoded = (text) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const settingsOf = (dir) => {
  const file = path.join(dir, PUBSPEC)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
}

export class Taken {
  /** @param {{ dir: string, name: string, packages(): Map<string, { root: string, lib: string }>, letters?(): { families: ReturnType<typeof familiesIn>, files?: string[], at(asset: string): string | null } }} about `dir` is the copy that the app runs from, `name` its own package, `packages` are all that it has now, and `letters` those of the drafts */
  constructor(about) {
    Object.assign(this, about)
    /** The letters that come with packages, once others than at the beginning may be there. */
    this.ofPackages = []
    /** Files that edits have brought for a library of fonts. */
    this.come = new Set()
  }

  /**
   * The file that the app means by an address, when it takes that along.
   * @param {string} route
   * @returns {{ file: string, type: string, isPlain: boolean } | null} `isPlain`: it goes to the page as it is, and the tool may know an older one
   */
  at(route) {
    if (!route.startsWith(PLACE)) return null
    const asked = route.slice(PLACE.length)
    // Names with other letters may come here in a double wrap.
    for (const name of new Set([decoded(asked), decoded(decoded(asked))])) {
      const [file, settings] = this.#find(name) ?? []
      if (file) return { file, type: kindOf(file) ? `${kindOf(file)}; charset=utf-8` : 'application/octet-stream', isPlain: (kindOf(file) !== null || LETTERS.test(file)) && !ARE_MADE.test(settings) }
    }
    return null
  }
  /** The file by its name in the app, with the settings that it is listed in. */
  #find(asked) {
    const { dir, name, packages } = this
    const isIn = (settings, one) => isTaken([...assetsIn(settings), ...lettersIn(settings)], one)
    const there = (file, settings) => (fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? [file, settings] : null)
    const own = settingsOf(dir)
    const [, from, rest] = /^packages\/([^/]+)\/(.+)$/.exec(asked) ?? []
    const home = from === name ? { root: dir, lib: path.join(dir, 'lib') } : packages().get(from)
    if (!home) return (isIn(own, asked) && there(path.join(dir, asked), own)) || there(this.letters?.().at(asked) ?? '', '')
    // A package names its files from where it begins, and others name them from its `lib`.
    const theirs = settingsOf(home.root)
    return (isIn(theirs, rest) && there(path.join(home.root, rest), theirs)) || ([own, theirs].some((settings) => isIn(settings, asked)) ? there(path.join(home.lib, rest), own) : null)
  }

  /** Other packages may be there now. */
  renew() {
    const others = [...this.packages()].filter(([name]) => name !== this.name)
    this.ofPackages = others.flatMap(([name, { root }]) => {
      const within = (asset) => (asset.startsWith('packages/') ? asset : `packages/${name}/${asset}`)
      return familiesIn(settingsOf(root)).map(({ family, fonts }) => ({ family: `packages/${name}/${family}`, fonts: fonts.map((font) => ({ ...font, asset: within(font.asset) })) }))
    })
  }
  /** The list of all files of the app, with those that a library of fonts has got since the tool has made it: it looks for its letters there. */
  withThose(text) {
    for (const file of this.letters?.().files ?? []) this.come.add(file)
    const files = readFiles(text)
    const fresh = [...this.come].filter((file) => !files.has(file) && this.#find(file))
    return fresh.length ? writeFiles(new Map([...files, ...fresh.map((file) => [file, [new Map([['asset', file]])]])])) : text
  }
  /** The list of the app's letters with those that have come since the tool has made it. */
  among(list) {
    const own = familiesIn(settingsOf(this.dir))
    const all = new Map(list.map((one) => [one.family, one]))
    for (const { family, fonts } of [...own, ...(this.letters?.().families ?? []), ...this.ofPackages]) {
      const had = all.get(family)?.fonts ?? []
      all.set(family, { ...all.get(family), family, fonts: [...had, ...fonts.filter(({ asset }) => !had.some((one) => decoded(one.asset) === asset))] })
    }
    return [...all.values()]
  }
}
