// Components on their own, on a page of the site itself. What the site lays around all of its pages shows them in the place of a page, so its
// languages, its themes and its data are around them. Only the request for that page gets them: the others go on as they were.
import { builtinModules } from 'node:module'
import path from 'node:path'
import { bare, children, parseSource } from '../nodes.js'
import { tagName } from '../parse.js'
import { stagePart } from '../stage.js'
import { namesIn } from './moved.js'

/** The component with all the others on it, among the files that the drafts add. */
export const STAGE = 'tasweer-stage.js'
/** What it leaves on the page. */
export const STAGED = 'data-tasweer-stage'
/** The server knows from the request whether a page is to be the stage, and the browser from the page. */
const IS_ON = 'globalThis.tasweerStaged?.()'

const isMarkup = (node) => /^JSX(Element|Fragment)$/.test(node?.type)
/** `children` and `props.children`. */
const isGiven = (node) => {
  const one = bare(node)
  return (one?.type === 'Identifier' && one.name === 'children') || (/^(Optional)?MemberExpression$/.test(one?.type) && !one.computed && one.property.name === 'children')
}

/**
 * The files that lay something around the pages: the layout that begins the document, of which there may be several, and `_app`.
 * @param {string[]} files
 * @param {{ src: string, ends: string[], codeOf(file: string): string }} about
 */
export function framesIn(files, { src, ends, codeOf }) {
  const home = src === '.' ? '' : `${src}/`
  const named = (dir, name) => files.filter((file) => file.startsWith(`${home}${dir}/`) && ends.some((end) => path.posix.basename(file) === `${name}.${end}`))
  const layouts = named('app', 'layout')
  const whole = layouts.filter((file) => /<html\b/.test(codeOf(file)))
  const isOuter = (file) => !layouts.some((other) => other !== file && file.startsWith(`${path.posix.dirname(other)}/`))
  return [...(whole.length ? whole : layouts.filter(isOuter)), ...named('pages', '_app').filter((file) => path.posix.dirname(file) === `${home}pages`)]
}

/**
 * Lets the stage stand where a file shows the page that it is given.
 * @param {import('magic-string').default} s
 * @param {string} address what this file is to ask for the stage by
 * @returns {boolean} whether there is such a place
 */
export function openFrame(s, ast, address) {
  let isOpen = false
  const put = (node, [from, to]) => {
    s.appendLeft(node.start, `${from}${IS_ON} ? <TasweerStage /> : `)
    s.appendRight(node.end, to)
    isOpen = true
  }
  const visit = (node, around) => {
    if (node.type === 'JSXExpressionContainer' && isGiven(node.expression)) return put(node.expression, ['', ''])
    if (node.type === 'JSXElement' && /(^|\.)Component$/.test(tagName(node.openingElement.name))) return put(node, isMarkup(around) ? ['{', '}'] : ['(', ')'])
    for (const child of children(node)) visit(child, node)
  }
  visit(ast.program, null)
  // At the end, so that every line stays at its number.
  if (isOpen) s.append(`\nimport TasweerStage from ${JSON.stringify(address)}\n`)
  return isOpen
}

/** Next gives a browser something in the place of the others that come with Node. */
const GIVEN = /^(assert|buffer|console|constants|crypto|domain|events|https?|os|path|process|punycode|querystring|stream|string_decoder|sys|timers|tty|url|util|vm|zlib)(\/|$)/
const isOfServer = (name) => /^(node:|server-only$|next\/(headers|server|cache)$)/.test(name) || (builtinModules.includes(name) && !GIVEN.test(name))

/** Tells which files the browser can take. One that needs the server, or asks for something that does, would leave the whole page without an answer. */
export class Fitness {
  /** @param {{ codeOf(file: string): string | null, resolve(source: string, file: string): string | null }} of `resolve` gives a file of the project, or null */
  constructor(of) {
    this.of = of
    this.told = new Map()
  }

  /** What a file says of itself. */
  about(file) {
    const code = this.of.codeOf(file)
    const known = this.told.get(file)
    if (known?.code === code) return known
    const about = { code, isMarked: false, names: [] }
    try {
      const ast = parseSource(code, file)
      about.isMarked = ast.program.directives.some(({ value }) => /^use (client|server)$/.test(value.value))
      about.names = namesIn(ast).map(({ value }) => value)
    } catch {} // The page tells what is wrong with it.
    this.told.set(file, about)
    return about
  }

  isFit(file, seen = new Set()) {
    if (seen.has(file)) return true
    seen.add(file)
    const { code, isMarked, names } = this.about(file)
    // What is made for the browser, or is asked for from there, has shown that it can.
    if (code === null || isMarked) return true
    return names.every((name) => {
      if (isOfServer(name)) return false
      const next = this.of.resolve(name, file)
      return !next || !/\.[cm]?[jt]sx?$/.test(next) || this.isFit(next, seen)
    })
  }
}

const PAUSE = 150
/** So long an answer may be what Next has made before the last change. */
const LATE = 3000
/** A site may lead from one page to another, and to a third one. */
const TURNS = 5
const rest = () => new Promise((done) => setTimeout(done, PAUSE))

/** Keeps the components ready to be seen on a page of the site. */
export class Stage {
  /** Set from the time that somebody has asked for it: until then no page has anything of it. */
  isOn = false
  code = ''
  /** The files of the components that are in it. */
  files = []
  /** The files that show it in the place of a page. */
  frames = []
  /** A page that is known to answer: the one that somebody has seen last. */
  place = null
  /** Files of components that no page can be built with. */
  left = new Set()
  opening = null
  timer = null

  /**
   * @param {object} site
   * @param {() => import('../project.js').Project} site.project
   * @param {() => { src: string, ends: string[], home: string, wrap?: string[] }} site.about `home` is the address of the site
   * @param {() => string[]} site.files
   * @param {(source: string, importer: string) => string | null} site.resolve
   * @param {(file: string) => string} site.nameOf where the page finds a file of the project, by its way from the stage
   * @param {() => void} site.lay puts the files of the page beside the site
   * @param {(address: string, cookie: string | undefined, until: string) => Promise<{ status: number, location?: string, text: string }>} site.ask gives the page as Next makes it, up to the words `until`
   */
  constructor(site) {
    this.site = site
    this.codeOf = () => null
    const { root } = site.project()
    this.fitness = new Fitness({
      codeOf: (file) => this.codeOf(file),
      resolve: (source, file) => {
        const full = site.resolve(source, path.join(root, file))
        return full && !full.includes('/node_modules/') ? site.project().rel(full) : null
      },
    })
  }

  /** Makes it of the components that there are now. */
  async draw() {
    const project = this.site.project()
    const drafts = new Map(project.drafted().map((d) => [d.file, d.code]))
    this.codeOf = (file) => drafts.get(file) ?? (project.exists(file) ? project.disk(file) : null)
    const { src, ends, wrap } = this.site.about()
    this.frames = framesIn(this.site.files(), { src, ends, codeOf: this.codeOf })
    const isLate = ({ file, name }) => project.readable(file)?.components.get(name)?.fn?.async
    const { code, files } = stagePart(await project.model(), { wrap, fileAt: this.site.nameOf, isFit: (c) => !this.left.has(c.file) && !isLate(c) && this.fitness.isFit(c.file) })
    Object.assign(this, { code, files })
  }

  /** Has it there for whoever asks next. Null when it is, and else why it cannot be. */
  open(cookie) {
    return (this.opening ??= this.prepare(cookie).finally(() => (this.opening = null)))
  }

  /** A file of the project has come, gone or changed. Several of them at once are one change. */
  renew(file) {
    if (!this.isOn) return
    // It may be right by now.
    this.left.delete(file)
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.draw().then(this.site.lay, () => {}), PAUSE)
  }

  async prepare(cookie) {
    const { ask, about, lay } = this.site
    this.isOn = true
    await this.draw()
    lay()
    const { home } = about()
    let [turns, wrongSince, status] = [0, null, 0]
    for (; this.frames.length; await rest()) {
      this.place ??= home
      const answer = await ask(this.place, cookie, STAGED)
      if (answer.text.includes(STAGED)) return null
      // The site wants somebody to sign in first, or to choose a language. There it has the same around its pages.
      if (answer.location && turns++ < TURNS) {
        this.place = answer.location
        continue
      }
      status = answer.status
      // Next tells through which files it has come to what it cannot build.
      const culprits = status < 500 ? [] : this.files.filter((file) => answer.text.includes(`./${file}`))
      if (culprits.length) {
        for (const file of culprits) this.left.add(file)
        wrongSince = null
        await this.draw()
        lay()
        continue
      }
      wrongSince ??= Date.now()
      if (Date.now() - wrongSince < LATE) continue
      if (this.place === home) break
      ;[this.place, wrongSince] = [home, null]
    }
    const frames = this.frames.length
    this.isOn = false
    lay()
    return !frames ? 'В коде сайта не нашлось файла, который окружает все его страницы.' : status < 500 ? 'Ни одна страница сайта не показала их на своём месте.' : `Страница сайта, на которой они стояли бы, не открылась: ответ ${status}.`
  }
}
