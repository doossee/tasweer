// A site on Astro. It starts a Vite of its own and answers for the pages from inside of it: so the plugin of the editor stands among those of the
// project, and the desk before all of it. Astro makes every page on the server, and what comes to the browser is plain text: the components
// leave marks around what they have drawn, and after a change the page takes over what is different in the new text.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { built } from './aside.js'
import { asked, standBefore as standBeforeFetch } from './asked.js'
import { BORDERED, borderedModule, DRAWN, leaveBorders, leaveMarks } from './astro/marks.js'
import { frontOf, isForPage, scriptsOf, standBefore, stateOf } from './front.js'
import { withoutService } from './next/media.js'
import { inOrder } from './next/pages.js'
import { asked as needed } from './packages.js'
import tasweer from './plugin.js'
import { readThrough } from './reads.js'
import { isPicture } from './sources.js'
import { STATE_TOLD } from './states.js'
import { isSheet } from './styles.js'

const posix = (file) => file.split(path.sep).join('/')
const PATCH = 'virtual:tasweer-patch'
/** Tells a page that the server would make it otherwise now. */
const NEWS = 'tasweer:page'
/** Before its own address the editor puts this to ask for the text of a page, as the site makes it. */
const TEXTS = '__tasweer/text/'
/** Stands for a picture that an article does not show any more. */
const GONE = 'tasweer:gone'
/** The styles of a page are put together from all that it is made of, and the pictures of articles from what all of them show. */
const [SHEETS, SHOWN] = [/^\0virtual:astro:dev-css/, /\/(dev-)?content-assets\.mjs$/]
const isCode = (file) => /\.(astro|vue|svelte|[cm]?[jt]sx?)$/.test(file)
/** Texts of pages that are kept, for as long as somebody may have them open. */
const KEPT = 60
/** What an import of a picture is to Astro, and what takes it. The components of others know nothing of that tag. */
const PICTURES = { address: 'src', tag: 'Image', imported: 'Image', from: 'astro:assets', takes: /^astro:assets$/, only: 'astro' }
/** Astro notes in the address of a picture how large it is. A browser keeps it for a year, so the address has to tell one version from another as well. */
const withVersion = (code, version) => code.replaceAll('?origWidth=', `?v=${version}&origWidth=`)

/** Runs at the end of a page, before any script that waits for that. Remembers what the page has been made of. It may use nothing from this file. */
function pageMade(number) {
  const all = new Map()
  const isOurs = (node) => node.nodeType === 1 && node.hasAttribute('data-tasweer')
  const visit = (node) => {
    const own = [...node.childNodes].filter((one) => !isOurs(one))
    all.set(node, own)
    own.forEach(visit)
  }
  visit(document)
  window.tasweerMade = { number, all, url: location.href }
  document.currentScript.remove()
}
const versionOf = (file) => Math.round(fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0).toString(36)

/** The scripts of the editor are no part of the page. */
const ours = (scripts) => scripts.replace(/(^|<\/script>)<script/g, '$1<script data-tasweer=""')

/** What Astro makes modules of their own of. The rest of a component stays on the server. */
const scriptsIn = (code) => code.match(/<script\b[^]*?<\/script>/gi)?.join('\n') ?? ''

/** `/shop/[id]` is `/shop/:id`, and `[...rest]` stands for any number of parts. */
const pathOf = (pattern) => pattern.replace(/[^/]*\[[^/]*/g, (part) => `:${[...part.matchAll(/\[(?:\.{3})?([^\]]+)\]/g)].map(([, name]) => name).join('-')}${part.includes('[...') ? '*' : ''}`)

/** What a site is started with, beside its own settings, and its address once it is there. */
export function settingsFor(root) {
  /** @type {import('astro').AstroConfig} */
  let config = null
  /** @type {import('astro').IntegrationResolvedRoute[]} */
  let routes = []
  let isSafe = false
  /** @type {Awaited<ReturnType<typeof import('./desk.js').openDesk>> | null} */
  let desk = null
  /** @type {import('vite').ViteDevServer | null} */
  let server = null
  const hasReact = 'react' in needed(root)
  const texts = new Map()
  let count = 0
  /** @type {NodeJS.Timeout | null} */
  let telling = null
  /** An error of a page, on its way to those who look at it, and when the last page has failed. */
  let [failing, failedAt] = [null, 0]
  /** Which packages the page has got that was opened last. */
  let had = null
  /** The scripts of each file, as the pages have got them. */
  const ran = new Map()
  /** What the browser has asked for. */
  const given = new Set()
  /** Articles and data that the site has read from the disk by itself, or Astro for it. */
  const read = new Set()
  /** Pictures that have come or gone here. */
  const turned = new Set()
  const baseOf = () => `/${(config?.base ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/')
  const folderOf = (url) => fileURLToPath(url).replace(/[\\/]$/, '')
  const front = frontOf({
    base: baseOf,
    last(html) {
      texts.set(++count, html)
      texts.delete(count - KEPT)
      return ours(scriptsOf([{ children: `(${pageMade})(${count})` }]))
    },
  })
  // Astro may put its own way around `fetch`, so this has to be there before it.
  standBeforeFetch(({ caught, blocked }) => {
    if (caught !== undefined) asked.getStore().caught++
    if (blocked) desk?.blocked(blocked)
  })

  readThrough(root, (file) => {
    if (!desk) return null
    read.add(file)
    const { page } = desk
    return page.trial.has(file) || page.edits.some((e) => e.file === file) ? page.shownText(file) : null
  })

  /** Those places where Astro has the code run in this process. */
  const makers = () => Object.values(server.environments).filter((env) => env.name !== 'client' && env.runner?.evaluatedModules)
  /**
   * The server reads each file only once for all who ask for it at the same time. Whoever comes right after a change would share what
   * somebody has begun to read before it, so what is under way has to end first.
   */
  const settled = () => Promise.allSettled(makers().flatMap(({ runner }) => [...(runner.concurrentModuleNodePromises?.values() ?? [])]))

  const packages = () => server.environments.client.depsOptimizer?.metadata.browserHash
  /** Answers for a page with what is wanted of its data now: a state, or another server that they are to come from. */
  const within = async (req, res, answer) => {
    await settled()
    res.on('finish', () => (res.statusCode < 500 ? clearTimeout(failing) : (failedAt = Date.now())))
    const wanted = stateOf(req)
    const source = desk.dataSource()
    if (!wanted && !source) return answer()
    const at = `${isSafe ? 'https' : 'http'}://${req.headers[':authority'] ?? req.headers.host}${req.url}`
    const gone = new AbortController()
    res.on('close', () => gone.abort(new DOMException('Страницу больше никто не ждёт.', 'AbortError')))
    const others = desk.options.data?.filter((one) => one !== source).map(({ url }) => new URL(url).origin)
    // Whoever visits the site sees nothing while the server waits for the data of a page: there is nothing to show of that.
    const state = wanted === 'loading' ? null : wanted
    asked.run({ state, caught: 0, cookie: req.headers.cookie, gone: gone.signal, ...(source && { source, others, own: [new URL(at).origin], base: baseOf().replace(/\/$/, ''), writes: desk.sessions.data.writes }) }, answer)
  }
  /** What the server has met on its way counts for the page. */
  const met = () => {
    const { caught } = asked.getStore() ?? {}
    return caught ? scriptsOf([{ children: `if (window.tasweerState) tasweerState.caught += ${caught}` }]) : ''
  }
  const handle = (req, res, next) => {
    const at = req.url.startsWith(baseOf() + TEXTS) ? req.url.slice((baseOf() + TEXTS).length) : null
    if (at === null || !desk) {
      if (desk && isForPage(req)) had = packages()
      return front.handle(req, res, () => (desk && isForPage(req) ? within(req, res, next) : next()))
    }
    const [, number] = at.match(/^\?(\d+)$/) ?? []
    if (number) {
      const text = texts.get(Number(number))
      res.writeHead(text === undefined ? 404 : 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      return void res.end(text)
    }
    req.url = `/${at}`
    within(req, res, next)
  }

  /** Whether a change of a file is nothing to a module that the browser has of it: its styles take theirs over by themselves, but any other would start the page anew. */
  const isSame = ({ id }) => {
    const [file, query] = id?.split('?') ?? []
    if (!file) return false
    // A style sheet looks for classes in all the code, and what it has seen stands among what the browser has.
    if (!file.endsWith('.astro')) return !given.has(file) && !isSheet(file) && !isPicture(file)
    // The component itself never gets to the browser. It only stands there for its scripts and styles.
    if (!query) return true
    if (!/(^|&)type=script(&|$)/.test(query) || !ran.has(file)) return false
    const mod = desk.page.readOrNull(desk.project.rel(file))
    return Boolean(mod) && ran.get(file) === scriptsIn(desk.page.shown(mod).code)
  }

  const site = {
    platform: 'astro',
    title: 'Astro',
    root,
    get base() {
      return baseOf()
    },
    get src() {
      return posix(path.relative(root, folderOf(config.srcDir))) || '.'
    },
    get publicDir() {
      return folderOf(config.publicDir)
    },
    /** What has been made of a file is kept in two places, and Vite forgets it only in the one. Collections of articles are made of what is on the disk, and look at it again only when they hear of a change there. */
    stale(_, file) {
      const isShown = Boolean(file) && isPicture(file)
      if (isShown) turned.add(posix(file))
      if (file && read.has(desk.project.rel(file))) server.watcher.emit('change', file)
      for (const { moduleGraph, runner } of makers()) {
        for (const [id, mod] of moduleGraph.idToModuleMap) if (SHEETS.test(id) || (isShown && SHOWN.test(id))) moduleGraph.invalidateModule(mod)
        for (const [id, made] of runner.evaluatedModules.idToModuleMap) {
          const mod = moduleGraph.getModuleById(id)
          if (mod && !mod.transformResult) runner.evaluatedModules.invalidateModule(made)
        }
      }
    },
    isSame,
    /** Astro makes more of a picture than an address, and of a drawing a component. It does so from what lies on the disk. */
    async imported({ environment }, kept, id) {
      const [file, asked] = id.split('?')
      // One that an article shows is asked for like this.
      if (asked && !asked.startsWith('astroContentImageFlag')) return
      const from = posix(desk.project.assets.file(kept))
      const made = await environment.pluginContainer.load(asked ? `${from}?${asked}` : from)
      const code = typeof made === 'string' ? made : made?.code
      return code && withVersion(code, kept.slice(0, 8)).replaceAll(from, file)
    },
    alter: (s, mod, isServer) => void (isServer && !mod.sfc && hasReact && leaveBorders(s, mod)),
    /** Several may say so for one change. */
    redraw(client) {
      if (client) client.send(NEWS, {})
      else
        telling ??= setTimeout(() => {
          telling = null
          server.ws.send(NEWS, {})
        }, 20)
    },
    opened(told) {
      ;({ desk, server } = told)
      const { send } = server.ws
      server.ws.send = (...said) => {
        const { type, triggeredBy } = Object(said[0])
        // After each change Astro has the page loaded anew. Whoever has another reason for that names the file, but for Vite when it has put the packages together once more.
        if (type === 'full-reload' && !triggeredBy && had === packages()) return site.redraw()
        const tell = () => send.apply(server.ws, said)
        if (type !== 'error' || Date.now() - failedAt > 1000) return tell()
        // The articles of a collection are there half a second after the rest, and until then a page may miss something.
        clearTimeout(failing)
        failing = setTimeout(tell, 800)
      }
      standBefore(server.httpServer, handle)
      const patch = scriptsOf([{ attrs: { type: 'module', src: `${server.config.base}@id/__x00__${PATCH}` } }])
      const here = { ...told, head: (turn) => ours(told.head(turn) + patch + met()) }
      server.httpServer.once('close', () => {
        clearTimeout(telling)
        clearTimeout(failing)
        front.closed(here)
      })
      front.opened(here)
    },
    reads: /\.(md|markdown)$/,
    /** The settings of the project at its top are no texts of the site. */
    loaded: () => [...read].filter((file) => file.includes('/')).map((file) => path.join(root, file)),
    known: {
      based: true,
      pictures: PICTURES,
      plain: (address) => withoutService(address, baseOf().replace(/\/$/, '') + config.image.endpoint.route, 'href'),
      pages: () => routes.flatMap(({ type, origin, pattern, entrypoint }) => (type === 'page' && origin !== 'internal' && fs.existsSync(path.join(root, entrypoint)) ? [{ path: pathOf(pattern), own: [posix(entrypoint)], around: [] }] : [])).sort(inOrder),
    },
  }

  /** What runs elsewhere, as it is written. */
  const codeOf = (name) => fs.readFileSync(new URL(`./astro/${name}.js`, import.meta.url), 'utf8')
  /** Has the components leave their marks, and gives the pages what they take over the changes with. */
  const laid = {
    name: 'tasweer:astro',
    apply: 'serve',
    configResolved(its) {
      isSafe = Boolean(its.server.https)
    },
    resolveId(source, importer) {
      if ([DRAWN, BORDERED, PATCH].includes(source)) return `\0${source}`
      // Astro 5 goes on asking for each picture that an article has ever shown, and without one of them no article opens. Later ones do so for half a second.
      if (importer && isPicture(source) && !isCode(importer) && turned.has(posix(path.resolve(path.dirname(importer), source)))) return `\0${GONE}`
    },
    load(id) {
      if (id.startsWith(`\0${GONE}`)) return 'export default undefined'
      if (id === `\0${BORDERED}`) return borderedModule
      if (id === `\0${DRAWN}`) return codeOf('drawn')
      if (id === `\0${PATCH}`) return `${codeOf('patch')}\nstart(import.meta.hot, ${JSON.stringify({ news: NEWS, texts: baseOf() + TEXTS, told: STATE_TOLD })})\n`
    },
    /** Vite tells the browser of a file on the disk by itself. Of what the server makes with it Astro is silent when the browser has the same file too, and it may be on the page in both ways. */
    hotUpdate({ modules }) {
      if (!desk) return
      if (this.environment.name === 'client') return modules.filter((mod) => !isSame(mod))
      if (!modules.length) return
      site.stale()
      site.redraw()
    },
    transform(code, id) {
      const [file] = id.split('?')
      if (isPicture(file)) return code.includes('?origWidth=') ? { code: withVersion(code, versionOf(file)), map: null } : undefined
      const s = id.endsWith('.astro') ? leaveMarks(code) : null
      return s && { code: s.toString(), map: s.generateMap({ hires: true, source: id }) }
    },
  }

  /** Stands behind the drafts, and before Astro. */
  const heard = {
    name: 'tasweer:astro:scripts',
    enforce: 'pre',
    apply: 'serve',
    transform: {
      order: 'pre',
      handler(code, id) {
        if (id.endsWith('.astro')) ran.set(id, scriptsIn(code))
        if (this.environment.name === 'client') given.add(id.split('?')[0])
      },
    },
  }

  const integration = {
    name: 'tasweer',
    hooks: {
      'astro:config:done': (told) => void ({ config } = told),
      'astro:routes:resolved': (told) => void ({ routes } = told),
    },
  }
  return {
    settings: { devToolbar: { enabled: false }, integrations: [integration], vite: { cacheDir: built(root), plugins: [laid, tasweer({}, true, site), heard] } },
    /** Vite itself stands at the root, wherever the pages are. */
    address: () => server.resolvedUrls.local[0].replace(/\/$/, '') + baseOf(),
  }
}
