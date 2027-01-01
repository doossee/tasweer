// A site on Astro. It starts a Vite of its own and answers for the pages from inside of it: so the plugin of the editor stands among those of the
// project, and the desk before all of it. Astro makes every page on the server, and what comes to the browser is plain text: the components
// leave marks around what they have drawn, and after a change the page takes over what is different in the new text.
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TOLD, toldOf } from './answers.js'
import { notePage } from './apart.js'
import { built } from './aside.js'
import { asked, standBefore as standBeforeFetch } from './asked.js'
import { pageLater, pageMade } from './astro/made.js'
import { BORDERED, borderedModule, DRAWN, leaveBorders, leaveMarks } from './astro/marks.js'
import { stageIn, stageOfAstro } from './astrostage.js'
import { frontOf, hostIn, isForPage, metOf, scriptsOf, standBefore, stateOf } from './front.js'
import { handOut } from './handed.js'
import { withoutService } from './next/media.js'
import { inOrder } from './next/pages.js'
import { asked as needed } from './packages.js'
import { HERE } from './phrases.js'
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
/** Components on their own: the page that the editor opens, the one that Astro makes for it, and where the editor tells what is to stand there. */
const [STAGE, PARTS, SPECS] = ['__tasweer/stage', '__tasweer/parts', '__tasweer/specs']
/** Files of ours for a place where the pages are made outside of this process, the way into the site there, and where it tells what it has met. */
const [OURS, ENTRY, HEARD] = ['virtual:tasweer/', '\0virtual:cloudflare/worker-entry', '__tasweer/heard']
/** A page of the site that never comes gives way to components without it. The first one may take its time. */
const [PATIENCE, LONG] = [5000, 60_000]
/** So often a page may find that it needs more packages. */
const FINDS = 6
/** Stands for a picture that an article does not show any more. */
const GONE = 'tasweer:gone'
/** The styles of a page are put together from all that it is made of, and the pictures of articles from what all of them show. */
const [SHEETS, SHOWN] = [/^\0virtual:astro:dev-css/, /\/(dev-)?content-assets\.mjs$/]
const isCode = (file) => /\.(astro|vue|svelte|[cm]?[jt]sx?)$/.test(file)
/** Texts of pages that are kept, for as long as somebody may have them open. */
const KEPT = 60
/** Keeps the last things that it was given, by their numbers. */
function shelf() {
  const kept = new Map()
  let count = 0
  const put = (one) => {
    kept.set(++count, one)
    kept.delete(count - KEPT)
    return count
  }
  return { put, get: (number) => kept.get(Number(number)) }
}
/** What an import of a picture is to Astro, and what takes it. The components of others know nothing of that tag. */
const PICTURES = { address: 'src', tag: 'Image', imported: 'Image', from: 'astro:assets', takes: /^astro:assets$/, only: 'astro' }
/** Astro notes in the address of a picture how large it is. A browser keeps it for a year, so the address has to tell one version from another as well. */
const withVersion = (code, version) => code.replaceAll('?origWidth=', `?v=${version}&origWidth=`)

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
  /** Tells how often the site has changed. */
  let turnOf = () => 0
  const hasReact = 'react' in needed(root)
  const [texts, specs, abouts] = [shelf(), shelf(), shelf()]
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
    last: (html) => ours(scriptsOf([{ children: `(${pageMade})(${texts.put(html)})` }])),
  })
  // Astro may put its own way around `fetch`, so this has to be there before it.
  const note = (about, { caught, waited, blocked }) => {
    if (caught !== undefined) about.caught++
    if (waited) about.waited = true
    if (blocked) desk?.blocked(blocked)
  }
  standBeforeFetch((news) => note(asked.getStore(), news))

  const isDrafted = (file) => desk.page.trial.has(file) || desk.page.edits.some((e) => e.file === file)
  readThrough(root, (file) => {
    if (!desk) return null
    read.add(file)
    return isDrafted(file) ? desk.page.shownText(file) : null
  })

  /** Those places where Astro has the code of the pages run: in this process, or in one like that where the site is going to live. */
  const makers = () => Object.values(server.environments).filter((env) => env.name !== 'client')
  /** Modules that are on their way there. */
  const coming = new Set()
  /**
   * The server reads each file only once for all who ask for it at the same time. Whoever comes right after a change would share what
   * somebody has begun to read before it, so what is under way has to end first.
   */
  const settled = () => Promise.allSettled([...coming, ...makers().flatMap(({ runner }) => [...(runner?.concurrentModuleNodePromises?.values() ?? [])])])

  /** Astro cuts the styles and scripts of a component out of what it has made of the whole file last. After a change the browser may ask for them before that has been made anew. */
  const made = async (file) => {
    const all = makers().flatMap((env) => (env.moduleGraph.getModuleById(file) ? [{ env, mod: env.moduleGraph.getModuleById(file) }] : []))
    if (!all.length || all.some(({ mod }) => mod.transformResult)) return
    await settled()
    const [{ env, mod }] = all
    const making = env.transformRequest(mod.url).catch(() => {}) // Whoever shows the page tells what is wrong with it.
    coming.add(making)
    await making
    coming.delete(making)
  }

  const packages = () => server.environments.client.depsOptimizer?.metadata.browserHash

  /** What the site answers to whoever has sent this request, without anything of the editor. */
  const ask = (address, req, patience = PATIENCE) =>
    new Promise((done, fail) => {
      const { address: host, port } = server.httpServer.address()
      const { cookie = '', 'accept-language': language = '' } = req.headers
      const from = { host: /^(::|0\.0\.0\.0)$/.test(host) ? 'localhost' : host, port, path: baseOf() + TEXTS + address.slice(1), rejectUnauthorized: false }
      const asked = (isSafe ? https : http).get({ ...from, headers: { host: hostIn(req), cookie, 'accept-language': language, accept: 'text/html', 'sec-fetch-dest': 'empty' } }, (answer) => {
        let text = ''
        answer.setEncoding('utf8').on('data', (piece) => (text += piece)).on('end', () => done({ status: answer.statusCode, text })).on('error', fail)
      })
      asked.setTimeout(patience, () => asked.destroy(new Error('The page does not come.'))).on('error', fail)
    })
  /** The address of a page as the site itself writes it. */
  const placeOf = (route) => baseOf() + route + (config.trailingSlash === 'always' ? '/' : '')
  const stage = stageIn(root, {
    address: () => placeOf(PARTS),
    ask,
    home: () => baseOf(),
    renew(file) {
      for (const { moduleGraph } of makers()) for (const mod of moduleGraph.getModulesByFile(posix(file)) ?? []) moduleGraph.invalidateModule(mod)
      site.stale()
    },
  })
  /** Components that come later than their page are asked for at addresses that begin like this. */
  const laterAt = () => baseOf().replace(/\/$/, '') + (config.serverIslands?.routePrefix ?? '/_server-islands/')
  const isStage = (address) => address.split('?')[0] === baseOf() + STAGE
  const stand = async (req, res) => {
    const spec = specs.get(new URL(req.url, 'http://localhost').searchParams.get('spec'))
    const { status, text } = await stage.draw(spec, req, { project: desk.project, turn: turnOf(), packages: needed(root) }).catch((error) => ({ status: 500, text: notePage('Компоненты здесь отдельно не показать', error.message) }))
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(text)
  }
  const readIn = async (req) => {
    let text = ''
    for await (const piece of req.setEncoding('utf8')) text += piece
    return text
  }
  /** The editor tells what is to stand on the stage, and gets the number to ask for it with. */
  const take = async (req, res) => res.writeHead(200, { 'content-type': 'text/plain' }).end(String(specs.put(await readIn(req))))
  /** A page that is made elsewhere tells what it has met. */
  const hear = async (req, res) => {
    const { id, ...news } = JSON.parse(await readIn(req))
    const about = abouts.get(id)
    if (about) note(about, news)
    res.writeHead(204).end()
  }
  const isElsewhere = () => makers().some(({ runner }) => !runner)
  const known = new Set()
  /**
   * Outside of this process a page has its packages put together for it, and Vite may see in the middle of it that there are more of them. Then
   * it does so anew, and the page has some of them twice and breaks down. So each is made once for nobody before it is shown for the first time.
   */
  const ready = async (req) => {
    const [address] = req.url.split('?')
    if (known.has(address) || !isElsewhere()) return
    const packed = () => makers().map((env) => env.depsOptimizer?.metadata.browserHash).join()
    for (let was = null, n = 0; was !== packed() && n < FINDS; n++) {
      was = packed()
      await ask(req.url, req, LONG).catch(() => {})
    }
    known.add(address)
  }
  const isLater = (req) => req.url.startsWith(laterAt())
  /** Answers for a page with what is wanted of its data now: a state, or another server that they are to come from. */
  const within = async (req, res, answer) => {
    await settled()
    res.on('finish', () => {
      if (res.statusCode >= 500) failedAt = Date.now()
      else if (!isLater(req)) clearTimeout(failing)
    })
    const wanted = stateOf(req)
    const source = desk.dataSource()
    if (!wanted && !source) return answer()
    const at = `${isSafe ? 'https' : 'http'}://${hostIn(req)}${req.url}`
    const gone = new AbortController()
    res.on('close', () => gone.abort(new DOMException('Страницу больше никто не ждёт.', 'AbortError')))
    const others = desk.options.data?.filter((one) => one !== source).map(({ url }) => new URL(url).origin)
    // Whoever visits the site sees nothing while the server waits for the data of a page: there is nothing to show of that.
    const waits = wanted === 'loading'
    const about = { state: waits ? null : wanted, waits, caught: 0, cookie: req.headers.cookie, gone: gone.signal, ...(source && { source, others, own: [new URL(at).origin], base: baseOf().replace(/\/$/, ''), writes: desk.sessions.data.writes }) }
    if (isElsewhere()) req.headers[TOLD] = toldOf({ ...about, gone: undefined, id: abouts.put(about), heard: new URL(baseOf() + HEARD, at) })
    asked.run(about, answer)
  }
  /** Astro may want each address with a slash at its end, or without one, and has only an error for the others. The editor knows nothing of that, so it is sent on from here. */
  const rightFor = ({ method, url, headers }) => {
    const [address, query = ''] = url.split(/(?=\?)/)
    if (method !== 'GET' || !headers.referer?.includes('/__tasweer/')) return null
    if (config.trailingSlash === 'never' && /[^/]\/$/.test(address)) return address.slice(0, -1) + query
    return config.trailingSlash === 'always' && /\/[^/.]+$/.test(address) ? `${address}/${query}` : null
  }
  const handle = (req, res, next) => {
    const at = req.url.startsWith(baseOf() + TEXTS) ? req.url.slice((baseOf() + TEXTS).length) : null
    if (at === null || !desk) {
      if (desk && req.method === 'POST' && req.url === baseOf() + SPECS) return void take(req, res)
      if (desk && req.method === 'POST' && req.url === baseOf() + HEARD) return void hear(req, res)
      const isPage = Boolean(desk) && isForPage(req)
      const right = isPage && !isStage(req.url) ? rightFor(req) : null
      if (right) return void res.writeHead(302, { location: right }).end()
      if (isPage) had = packages()
      return front.handle(req, res, () => {
        if (isPage && isStage(req.url)) return void stand(req, res)
        if (desk && isLater(req)) return void within(req, res, next)
        if (!isPage) return next()
        const { url } = req
        res.on('finish', () => res.statusCode === 200 && stage.seen(url))
        ready(req).then(() => within(req, res, next))
      })
    }
    const [, number] = at.match(/^\?(\d+)$/) ?? []
    if (number) {
      const text = texts.get(number)
      res.writeHead(text === undefined ? 404 : 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      return void res.end(text)
    }
    req.url = `/${at}`
    if (isStage(req.url)) stand(req, res)
    else within(req, res, next)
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
      for (const { moduleGraph } of makers()) for (const [id, mod] of moduleGraph.idToModuleMap) if (SHEETS.test(id) || (isShown && SHOWN.test(id))) moduleGraph.invalidateModule(mod)
    },
    isSame,
    later: laterAt,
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
      ;({ desk, server, turn: turnOf } = told)
      for (const env of makers()) handOut(env, { coming, again: () => site.redraw() })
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
      const later = scriptsOf([{ children: `(${pageLater})()` }])
      const patch = scriptsOf([{ attrs: { type: 'module', src: `${server.config.base}@id/__x00__${PATCH}` } }])
      const here = { ...told, head: (turn) => ours(told.head(turn) + later + patch + metOf(asked.getStore())), stage: (turn) => ours(told.stage(turn) + later) }
      server.httpServer.once('close', () => {
        clearTimeout(telling)
        clearTimeout(failing)
        // Astro may start anew with other settings, and goes on with what is here.
        telling = null
        for (const old of [coming, known]) old.clear()
        front.closed(here)
      })
      front.opened(here)
    },
    reads: /\.(md|markdown)$/,
    staged: (model) => stageOfAstro(model, { patch: PATCH, specs: baseOf() + SPECS }),
    /** The settings of the project at its top are no texts of the site. */
    loaded: () => [...read].filter((file) => file.includes('/')).map((file) => path.join(root, file)),
    known: {
      based: true,
      pictures: PICTURES,
      plain: (address) => withoutService(address, baseOf().replace(/\/$/, '') + config.image.endpoint.route, 'href'),
      pages: () => routes.flatMap(({ type, origin, pattern, entrypoint }) => (type === 'page' && origin !== 'internal' && pattern !== `/${PARTS}` && fs.existsSync(path.join(root, entrypoint)) ? [{ path: pathOf(pattern), own: [posix(entrypoint)], around: [] }] : [])).sort(inOrder),
    },
  }

  /** What runs elsewhere, as it is written. */
  const codeOf = (name) => fs.readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')
  /** Has the components leave their marks, and gives the pages what they take over the changes with. */
  const laid = {
    name: 'tasweer:astro',
    apply: 'serve',
    configResolved(its) {
      isSafe = Boolean(its.server.https)
    },
    resolveId(source, importer) {
      if ([DRAWN, BORDERED, PATCH].includes(source) || source.startsWith(OURS)) return `\0${source}`
      if (importer?.startsWith(`\0${OURS}`) && source.startsWith('.')) return `\0${OURS}${path.posix.join(path.posix.dirname(importer.slice(OURS.length + 1)), source)}`
      // Astro 5 goes on asking for each picture that an article has ever shown, and without one of them no article opens. Later ones do so for half a second.
      if (importer && isPicture(source) && !isCode(importer) && turned.has(posix(path.resolve(path.dirname(importer), source)))) return `\0${GONE}`
    },
    load(id) {
      if (id.startsWith(`\0${GONE}`)) return 'export default undefined'
      if (id === `\0${BORDERED}`) return borderedModule
      if (id.startsWith(`\0${OURS}`)) return codeOf(id.slice(OURS.length + 1))
      if (id === `\0${DRAWN}`) return codeOf('astro/drawn.js')
      if (id === `\0${PATCH}`) return `${codeOf('astro/patch.js')}\nexport const update = start(import.meta.hot, ${JSON.stringify({ news: NEWS, here: HERE, texts: baseOf() + TEXTS, told: STATE_TOLD, ping: `${baseOf()}__tasweer/ping` })})\n`
    },
    /** Vite tells the browser of a file on the disk by itself. Of what the server makes with it Astro is silent when the browser has the same file too, and it may be on the page in both ways. */
    hotUpdate({ file, modules }) {
      if (!desk) return
      const { name, moduleGraph } = this.environment
      if (name === 'client') return modules.filter((mod) => !isSame(mod))
      // Where only the styles are other ones Astro has made them of what is on the disk, and the drafts are not there.
      if (file.endsWith('.astro') && isDrafted(desk.project.rel(file))) for (const mod of moduleGraph.getModulesByFile(file) ?? []) moduleGraph.invalidateModule(mod)
      if (!modules.length) return
      site.stale()
      site.redraw()
    },
    transform(code, id) {
      if (id === ENTRY) return { code: `import { ours as tasweerOurs } from '${OURS}astro/away.js'\n${code.replace(/^export default (.+?);?$/m, 'export default tasweerOurs($1)')}`, map: null }
      const [file] = id.split('?')
      if (isPicture(file)) return code.includes('?origWidth=') ? { code: withVersion(code, versionOf(file)), map: null } : undefined
      const s = id.endsWith('.astro') && !id.startsWith(posix(path.dirname(stage.page))) ? leaveMarks(code) : null
      return s && { code: s.toString(), map: s.generateMap({ hires: true, source: id }) }
    },
  }

  /** Stands behind the drafts, and before Astro. */
  const heard = {
    name: 'tasweer:astro:scripts',
    enforce: 'pre',
    apply: 'serve',
    load: {
      order: 'pre',
      async handler(id) {
        const [file, query] = id.split('?')
        if (desk && this.environment.name === 'client' && file.endsWith('.astro') && /(^|&)astro(&|$)/.test(query ?? '')) await made(file)
      },
    },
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
      'astro:config:setup'({ injectRoute, config: { adapter } }) {
        stage.lay()
        // Where the site can make a page for somebody, the components may ask who that is, and so may what lets people in.
        injectRoute({ pattern: `/${PARTS}`, entrypoint: stage.page, ...(adapter && { prerender: false }) })
      },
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
