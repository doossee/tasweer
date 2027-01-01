// What an app has beside its own code: packages, and letters and files that it takes along. Somebody may bring more of them while it runs here, in a terminal as a rule.
import fs from 'node:fs'
import path from 'node:path'
import { isPicture } from '../sources.js'
import { assetsIn, familiesIn, lettersIn, lookIn, PUBSPEC } from './assets.js'
import { configOf } from './packages.js'

/** How often to look, and how long all has to stay as it is then: packages come in several steps. */
const [OFTEN, QUIET] = [250, 500]

const stampOf = (file) => {
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  return stat ? `${stat.mtimeMs} ${stat.size}` : ''
}
/** Pictures the page gets out of the project itself. Anything else the app reads only when it starts, or has asked for in vain already. */
const isMore = (root) => (one) => (one.endsWith('/') ? fs.readdirSync(path.join(root, one), { withFileTypes: true }).filter((each) => each.isFile() && !each.name.startsWith('.')).some(({ name }) => !isPicture(name)) : !isPicture(one))

/**
 * @typedef {object} Had
 * @property {(string | undefined)[]} flutter which one the packages were brought by
 * @property {object[]} packages
 * @property {string} settings all that the app is told of itself apart from its files and letters
 * @property {ReturnType<typeof familiesIn>} families its letters
 * @property {string[]} files those that it takes along
 * @property {string[]} lacking those of its list that are not there
 * @property {Record<string, string>} alone how those are that the app reads only once and nobody else looks at: letters, and files with no folder of their own, like `.env`
 */
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other)

export class Supplies {
  /** @param {string} root */
  constructor(root) {
    this.root = root
    this.list = configOf(root)
    /** What the app has got. */
    this.had = this.#now()
  }

  /** @returns {Had | null} null when the list of packages is not there, or is being written */
  #now() {
    const { root, list } = this
    try {
      const { packages, flutterRoot, flutterVersion } = JSON.parse(fs.readFileSync(list, 'utf8'))
      const text = fs.readFileSync(path.join(root, PUBSPEC), 'utf8')
      const letters = lettersIn(text)
      const wanted = [...new Set([...assetsIn(text), ...letters])].filter((one) => !one.startsWith('packages/'))
      const isThere = (one) => fs.existsSync(path.join(root, one))
      const files = wanted.filter(isThere)
      const alone = files.filter((one) => letters.includes(one) || !(one.includes('/') || isPicture(one)))
      return {
        flutter: [flutterRoot, flutterVersion], packages, settings: lookIn(text), families: familiesIn(text), files, lacking: wanted.filter((one) => !isThere(one)),
        alone: Object.fromEntries(alone.map((one) => [one, stampOf(path.join(root, one))])),
      }
    } catch {
      return null
    }
  }
  #stamps() {
    const { root, list, had } = this
    return [list, ...[PUBSPEC, ...(had?.lacking ?? []), ...Object.keys(had?.alone ?? {})].map((file) => path.join(root, file))].map(stampOf).join()
  }

  /**
   * Tells from now on what has come, or has come since the beginning.
   * @param {(what: { isOfAnother: boolean, hasPackages: boolean, hasLetters: boolean, isFull: boolean, gone: string[] }) => void} brought `isOfAnother`: the packages are for another Flutter. `hasLetters`: there are letters that were not there before. `isFull`: an app that runs does not get to see it by itself,
   *   and the same is true of letters that are `gone`, by the names of their families, as long as the code still names them
   */
  watch(brought) {
    let [stamps, since] = ['', 0]
    const look = () => {
      const now = this.#stamps()
      if (now !== stamps) return void ([stamps, since] = [now, Date.now()])
      if (!since || Date.now() - since < QUIET) return
      since = 0
      const next = this.#now()
      const { had } = this
      if (!next || same(next, had)) return
      this.had = next
      const isOther = (...names) => names.some((name) => !same(next[name], had?.[name]))
      const fontsOf = (now) => new Map((now?.families ?? []).flatMap(({ family, fonts }) => fonts.map((font) => [`${family} ${JSON.stringify(font)}`, { family, font }])))
      const [was, is] = [had, next].map(fontsOf)
      const letters = new Set([...was.values(), ...is.values()].map(({ font }) => font.asset))
      // The page takes new letters in while the app runs, and only those that are others under the same name it has already.
      const isSwapped = (file) => had?.alone[file] !== undefined && next.alone[file] !== undefined && had.alone[file] !== next.alone[file]
      const names = new Set([...Object.keys(had?.alone ?? {}), ...Object.keys(next.alone)])
      const isNew = (file) => !letters.has(file) && !had?.files.includes(file)
      brought({
        isOfAnother: isOther('flutter'), hasPackages: isOther('packages'), hasLetters: [...is.keys()].some((one) => !was.has(one)) || next.files.some((file) => letters.has(file) && !had?.files.includes(file)),
        gone: [...new Set([...was].filter(([one]) => !is.has(one)).map(([, { family }]) => family))],
        isFull: isOther('packages', 'settings') || [...names].some((file) => (letters.has(file) ? isSwapped(file) : had?.alone[file] !== next.alone[file])) || next.files.filter(isNew).some(isMore(this.root)),
      })
    }
    this.timer = setInterval(look, OFTEN)
    this.timer.unref()
  }
  close() {
    clearInterval(this.timer)
  }
}
