// Sets of icons that are drawn here, with the packages of the project itself. A page that a server has rendered has only the drawings of its
// icons and, at best, their names, so what each of them is and what the others look like cannot be asked of it.
import { Worker } from 'node:worker_threads'

/** Nobody chooses icons all day, and a large set takes much memory. */
const IDLE = 5 * 60_000

export class IconBook {
  /**
   * @param {(source: string) => string} from a file that takes icons of this set: an import leads from there to the package
   * @param {'jsx' | 'svelte' | 'astro' | 'angular' | 'native'} [lang] what the sets are written for. On a site of Astro each of them tells by its name
   */
  constructor(from, lang = 'jsx') {
    this.from = from
    this.lang = lang
    this.thread = null
    this.asked = new Map()
    this.count = 0
    this.timer = null
  }

  /** The names of each icon of a set, the plainest one first. Null when the set cannot be read here. */
  all = (source) => this.ask({ all: this.placed(source) })
  /** The markup of these icons, given such props. Null for what draws nothing. */
  draw = (source, names, look) => this.ask({ draw: this.placed(source), names, look })
  /**
   * What a drawing of the page is. In several sets, where they have the same.
   * @param {{ sources: string[], svg: string, makers: { called: string[], look: object }[] }} asked `makers` are the components that it has come through, the nearest first, with what they were told
   * @returns {Promise<{ source: string, names: string[], look: object }[] | null>}
   */
  find = ({ sources, svg, makers }) => this.ask({ find: sources.map((source) => this.placed(source)), svg, makers })

  placed = (source) => ({ source, from: this.from(source), lang: this.lang })

  /** In a thread of its own: some sets take seconds to read, and what they say meanwhile is of no use to anybody. */
  open() {
    const thread = (this.thread = new Worker(new URL('./icondrawer.js', import.meta.url), { execArgv: ['--experimental-import-meta-resolve', ...(/^(svelte|astro)$/.test(this.lang) ? ['--conditions=svelte'] : [])], stdout: true, stderr: true }))
    thread.unref()
    thread.on('message', ({ id, answer }) => {
      this.asked.get(id)?.(answer)
      this.asked.delete(id)
    })
    thread.on('error', () => {})
    thread.on('exit', () => this.thread === thread && this.close())
    return thread
  }

  ask(what) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.close(), IDLE).unref()
    return new Promise((done) => {
      const id = ++this.count
      this.asked.set(id, done)
      ;(this.thread ?? this.open()).postMessage({ id, ...what })
    })
  }

  close() {
    clearTimeout(this.timer)
    void this.thread?.terminate()
    this.thread = null
    for (const done of this.asked.values()) done(null)
    this.asked.clear()
  }
}
