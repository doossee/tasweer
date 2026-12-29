// Which code of a site on Next works where: on the server only, or in the browser too.
import { builtinModules } from 'node:module'
import { parseSource } from '../nodes.js'
import { namesIn } from './moved.js'

/** Next gives a browser something in the place of the others that come with Node. */
const GIVEN = /^(assert|buffer|console|constants|crypto|domain|events|https?|os|path|process|punycode|querystring|stream|string_decoder|sys|timers|tty|url|util|vm|zlib)(\/|$)/
const isOfServer = (name) => /^(node:|server-only$|next\/(headers|server|cache)$)/.test(name) || (builtinModules.includes(name) && !GIVEN.test(name))
const isCode = (file) => /\.[cm]?[jt]sx?$/.test(file)

export class Sides {
  /** @param {{ codeOf(file: string): string | null, resolve(source: string, file: string): string | null }} of `resolve` gives a file of the project, or null */
  constructor(of) {
    this.of = of
    this.told = new Map()
  }

  /** What a file says of itself: `mark` is "client" or "server", if it says that. */
  about(file) {
    const code = this.of.codeOf(file)
    const known = this.told.get(file)
    if (known?.code === code) return known
    const about = { code, mark: null, names: [] }
    try {
      const ast = parseSource(code, file)
      about.mark = ast.program.directives.map(({ value }) => value.value.match(/^use (client|server)$/)?.[1]).find(Boolean) ?? null
      about.names = namesIn(ast).map(({ value }) => value)
    } catch {} // The page tells what is wrong with it.
    this.told.set(file, about)
    return about
  }

  /** Whether the browser can take a file. One that needs the server, or asks for something that does, would leave the whole page without an answer. */
  isFit(file, seen = new Set()) {
    if (seen.has(file)) return true
    seen.add(file)
    const { code, mark, names } = this.about(file)
    // What is made for the browser, or is asked for from there, has shown that it can.
    if (code === null || mark) return true
    return names.every((name) => {
      if (isOfServer(name)) return false
      const next = this.of.resolve(name, file)
      return !next || !isCode(next) || this.isFit(next, seen)
    })
  }

  /** The files that the server makes markup of without the browser: these ones, and what they ask for, up to where a file says that it is for the browser. */
  still(files) {
    const found = new Set()
    const visit = (file) => {
      if (found.has(file)) return
      const { mark, names } = this.about(file)
      if (mark === 'client') return
      found.add(file)
      for (const name of names) {
        const next = this.of.resolve(name, file)
        if (next && isCode(next)) visit(next)
      }
    }
    files.forEach(visit)
    return found
  }
}
