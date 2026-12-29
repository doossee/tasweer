// A site on SvelteKit. Vite makes it, and Kit answers for its pages from inside of Vite: so the plugin of the editor stands beside that of Kit,
// and the desk before both of them. Kit makes a page on the server first, and the drafts are in its modules there as they are in the browser.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import MagicString from 'magic-string'
import { asked, standBefore as standBeforeFetch } from './asked.js'
import { frontOf, isForPage, scriptsOf, standBefore, stateOf } from './front.js'
import { isMeant, layAround, layAsk, layHere, loads } from './kit/loads.js'
import { pagesOf } from './kit/routes.js'
import { parseSource } from './nodes.js'
import { own } from './packages.js'
import tasweer from './plugin.js'

const posix = (file) => file.split(path.sep).join('/')
/** Pieces of Kit: what runs in the browser, and what gives a page its `fetch` on the server. */
const [CLIENT, ASKS] = [/\/@sveltejs\/kit\/src\/runtime\/client\/client\.js$/, /\/@sveltejs\/kit\/src\/runtime\/server\/fetch\.js$/]
/** Kit gets the data of the next page like this when somebody goes from one to another. */
const DATA = /\/__data\.json$/

/** What Kit has made of its settings. Before they could stand in vite.config they were read by Kit alone, and it does not show them. */
async function settingsOf(config, root) {
  const told = config.plugins.find(({ name }) => name === 'vite-plugin-sveltekit-setup')?.api?.options
  if (told) return { ...(told.kit ?? told), ends: told.extensions }
  const { load_config: load } = await import(pathToFileURL(path.join(own(root, '@sveltejs/kit').dir, 'src/core/config/index.js')))
  const { kit, extensions } = await load({ cwd: root })
  return { ...kit, ends: extensions }
}

/** What the code calls the folder of its library: `$lib`, or since Kit 3 whatever package.json says, `"#lib/*": "./src/lib/*"`. */
function foldersIn(root, { files }) {
  const { imports = {} } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const named = Object.entries(imports).flatMap(([name, at]) => (/^#.*\/\*$/.test(name) && /^\.\/.*\/\*$/.test(at) ? [[name.slice(0, -1), at.slice(2, -1)]] : []))
  return Object.fromEntries([...named, ...(files.lib ? [['$lib/', `${posix(path.relative(root, files.lib))}/`]] : [])])
}

/** The plugins that a site is started with, beside its own. */
export function pluginsFor(root) {
  let base = '/'
  let isSafe = false
  let settings = null
  let folders = {}
  const rel = (file) => posix(path.relative(root, file))
  const front = frontOf({ base: () => base })
  /** @type {Awaited<ReturnType<typeof import('./desk.js').openDesk>> | null} */
  let desk = null
  /** @type {import('vite').ViteDevServer | null} */
  let server = null
  // Kit puts its own way around `fetch`, so this has to be there before it.
  standBeforeFetch(({ caught, blocked }) => {
    if (caught !== undefined) asked.getStore().caught++
    if (blocked) desk?.blocked(blocked)
  })
  layHere()

  /**
   * The server reads each file only once for all who ask for it at the same time. Whoever comes right after a change would share what
   * somebody has begun to read before it, so what is under way has to end first. Vite does not tell of that, and then nobody waits.
   */
  const read = () => Promise.allSettled((server.environments?.ssr?.runner ?? server._ssrCompatModuleRunner)?.concurrentModuleNodePromises?.values() ?? [])

  /** Answers for a page with what is wanted of its data now: a state, or another server that they are to come from. */
  const within = async (req, res, answer) => {
    const isPage = isForPage(req) || DATA.test(new URL(req.url, 'http://localhost').pathname)
    if (isPage) await read()
    const wanted = isPage ? stateOf(req) : null
    const source = desk.dataSource()
    if (!wanted && !source) return answer()
    const at = `${isSafe ? 'https' : 'http'}://${req.headers[':authority'] ?? req.headers.host}${req.url}`
    const gone = new AbortController()
    res.on('close', () => gone.abort(new DOMException('Страницу больше никто не ждёт.', 'AbortError')))
    const others = desk.options.data?.filter((one) => one !== source).map(({ url }) => new URL(url).origin)
    asked.run({ wanted, state: null, caught: 0, at, cookie: req.headers.cookie, gone: gone.signal, ...(source && { source, others, own: [new URL(at).origin], base: base.replace(/\/$/, ''), writes: desk.sessions.data.writes }) }, answer)
  }
  /** What the server has met on its way counts for the page. */
  const met = () => {
    const { caught, waited } = asked.getStore() ?? {}
    return caught || waited ? scriptsOf([{ children: `if (window.tasweerState) tasweerState.caught += ${caught}, tasweerState.waited = ${Boolean(waited)}` }]) : ''
  }

  const site = {
    platform: 'sveltekit',
    title: 'SvelteKit',
    root,
    // Kit puts this there for those who hear the page instead of seeing it, as soon as the app has started.
    taken: "document.getElementById('svelte-announcer')",
    get src() {
      return rel(settings.files.src ?? path.dirname(settings.files.routes)) || '.'
    },
    get publicDir() {
      return settings.files.assets
    },
    opened(told) {
      ;({ desk, server } = told)
      standBefore(server.httpServer, (req, res, next) => front.handle(req, res, () => within(req, res, next)))
      const here = { ...told, head: (turn) => told.head(turn) + scriptsOf([{ children: loads }]) + met() }
      server.httpServer.once('close', () => front.closed(here))
      front.opened(here)
    },
    known: {
      get folders() {
        return folders
      },
      pages() {
        const { routes } = settings.files
        return pagesOf(fs.existsSync(routes) ? fs.readdirSync(routes, { recursive: true }).map(posix) : [], { home: rel(routes), ends: settings.ends })
      },
    },
  }

  /** Lets the states of a page reach what brings its data. */
  const laid = {
    name: 'tasweer:kit',
    enforce: 'pre',
    apply: 'serve',
    async configResolved(config) {
      base = config.base
      isSafe = Boolean(config.server.https)
      settings = await settingsOf(config, root)
      folders = foldersIn(root, settings)
    },
    transform(code, id) {
      const [file, query] = id.split('?')
      if (query && !/^(t|v)=/.test(query)) return
      // Components are shown over a page that there is not. To Kit that is an error, and it would load the page anew with each change.
      if (CLIENT.test(file)) return { code: code.replace(/(['"]vite:beforeUpdate['"], \(\) => \{)/g, '$1 if (window.tasweerStage) return;'), map: null }
      if (ASKS.test(file)) return { code: layAsk(code), map: null }
      const at = posix(path.relative(settings.files.routes, path.normalize(file)))
      const isIts = at.startsWith('..') ? null : isMeant(at)
      if (isIts === null || !/\bload\b/.test(code)) return
      const s = new MagicString(code)
      try {
        layAround(s, { ast: parseSource(code, file), code }, isIts)
      } catch {
        return // Vite says better what is wrong with the file.
      }
      return s.hasChanged() ? { code: s.toString(), map: s.generateMap({ hires: true, source: file }) } : undefined
    },
  }
  return [laid, tasweer({}, true, site)]
}
