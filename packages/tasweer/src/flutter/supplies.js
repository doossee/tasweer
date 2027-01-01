// What an app has beside its own code: packages, and letters and files that it takes along. Somebody may bring more of them while it runs here, in a terminal as a rule.
import fs from 'node:fs'
import path from 'node:path'
import { isPicture } from '../sources.js'
import { assetsIn, lettersIn, PUBSPEC, settingsIn } from './assets.js'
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
 * @property {string} settings all that the app is told of itself apart from its files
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
        flutter: [flutterRoot, flutterVersion], packages, settings: settingsIn(text), files, lacking: wanted.filter((one) => !isThere(one)),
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
   * @param {(what: { isOfAnother: boolean, hasPackages: boolean, isFull: boolean }) => void} brought `isOfAnother`: the packages are for another Flutter. `isFull`: an app that runs does not get to see it by itself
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
      brought({ isOfAnother: isOther('flutter'), hasPackages: isOther('packages'), isFull: isOther('packages', 'settings', 'alone') || next.files.filter((one) => !had?.files.includes(one)).some(isMore(this.root)) })
    }
    this.timer = setInterval(look, OFTEN)
    this.timer.unref()
  }
  close() {
    clearInterval(this.timer)
  }
}
