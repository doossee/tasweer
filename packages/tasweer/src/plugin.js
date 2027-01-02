// A site on Vite: the drafts go into its modules as they are asked for, and the page takes them in like any other change of the code.
// A framework may stand around Vite. Then its own server answers for the pages, and Vite only for what they are made of.
import fs from 'node:fs'
import path from 'node:path'
import { usesIn } from './checks.js'
import { writtenIn } from './config.js'
import { openDesk } from './desk.js'
import { preview } from './draft.js'
import { launcher, scriptsOf } from './front.js'
import { entryOf } from './gate.js'
import { HEAD, restOf } from './head.js'
import { IconBook } from './iconbook.js'
import { fileApart, fromSet } from './icons.js'
import { iconsModule } from './iconset.js'
import { KEEP, keepModule, keepState } from './keep.js'
import { HERE, LOST, PAGE, pageModule } from './phrases.js'
import { importedAs, withParts } from './parts.js'
import { needsReload } from './reload.js'
import { editorOf } from './registry.js'
import { shim } from './remote.js'
import { stylesOf } from './sfc.js'
import { sheetsIn } from './sheets.js'
import { STYLES } from './skin.js'
import { decoded, isPicture } from './sources.js'
import { samplesModule, stageModule } from './stage.js'
import { states } from './states.js'
import { isSheet, tailwindOf, withDrafts, withSource } from './styles.js'
import { stageOfSvelte } from './svelte.js'
import { forBrowser, isSince } from './sveltefile.js'
import { iconsOfVue, stageOfVue } from './vue.js'

const STAGE = 'virtual:tasweer-stage'
/** For the samples that a page of the site makes by itself. */
const SAMPLES = 'virtual:tasweer-samples'
/** Followed by the package that the icons come from. */
const ICONS = 'virtual:tasweer-icons/'
/** What the page is told by, so that the editor can read it: one of Svelte or Astro has nothing but marks for that. With Astro all of the page has them, and has them from the beginning. */
const MARKED = { svelte: 'window.tasweerMarks = true', astro: "window.tasweerMarks = 'page'" }
/** What a module of Vue tells the page when only its template is another one. */
const REDRAWN = /\bexport const _rerender_only = [^;\n]+/
/** How close to one another changes have to be, in milliseconds, for a page to ask for all of them at once. */
const TURN = 1000
/** So long the watcher has for telling of a file that the editor has written. */
const HEARD = 500
/** The names that the script of a component hands to its template: only those that are used there. */
const HANDED = /\b__returned__ = (\{[^]*?\});?\s*Object\.defineProperty\(__returned__/
/** The stage that stands inside the app itself. */
const INSIDE = '-inside'

const TITLES = { jsx: 'React', vue: 'Vue', svelte: 'Svelte', astro: 'Astro' }

const posix = (full) => full.split(path.sep).join('/')
/**
 * Whether an import wants more of a picture than its address: `?raw`, or `?react` where a plugin makes components of drawings.
 * Whoever answers that reads the file from the disk, so for a picture of the drafts it has to be the one that is kept.
 */
const asksMore = (id) => /\?(?!import\b|t=|v=)/.test(id) && isPicture(id.split('?')[0])

/** Vite 6 and newer keep the browser's modules in an environment; before that they belonged to the server. */
const clientOf = (server) =>
  server.environments?.client ?? { pluginContainer: server.pluginContainer, moduleGraph: server.moduleGraph, reloadModule: (mod) => server.reloadModule(mod) }
/** The address that a server is at. Vite leaves out the last stroke of it when the settings of the project do. */
export const addressOf = (server) => server.resolvedUrls?.local[0]?.replace(/\/?$/, '/') ?? null
/** Before Vite 6 what the server itself has asked for stood among the modules of the browser. A module that has changed does not tell any more who it was for. */
const served = new WeakSet()
function isServed(mod) {
  if (mod.transformResult) served.delete(mod)
  else if (mod.ssrTransformResult ?? mod.ssrModule) served.add(mod)
  return served.has(mod)
}
/** What a server keeps for other places than the browser. Before Vite 6 it was one with what it keeps for the browser: whoever forgets a module there, forgets it everywhere. */
const graphsOf = (server) => Object.entries(server.environments ?? {}).flatMap(([name, env]) => (name === 'client' ? [] : [env.moduleGraph]))

/**
 * What a framework that has Vite inside knows of its site, and what it does with the desk.
 * @typedef {object} Site
 * @property {string} platform
 * @property {string} title
 * @property {string} root folder of the project. That of Vite may be one in it
 * @property {string} base the address that the pages stand at. That of Vite is for the modules
 * @property {string} [publicDir]
 * @property {string} [cache] folder for what the editor writes beside the site. By default it is that of Vite
 * @property {() => boolean} [tailwind] whether the framework itself has told Tailwind 3 of the file "tasweer-classes.txt" in there
 * @property {Promise<string | null>} listening
 * @property {(config: import('vite').ResolvedConfig) => boolean} [isMain] of several servers of Vite, whether this is the one for the browser
 * @property {(server: import('vite').ViteDevServer, file: string) => void} [stale] what the framework keeps of a file for its pages is old now. `server` is the one for the browser
 * @property {(s: import('magic-string').default, mod: object, isServer: boolean) => void} [alter] what else is to be another in a module than the ids that it gets
 * @property {(mod: import('vite').EnvironmentModuleNode) => boolean} [isSame] whether what a page has of a file that is another one now is still as it would get it
 * @property {(client?: { send(event: string, data: object): void }) => void} [redraw] the pages can take over by themselves what the server makes otherwise now, and this tells them to. Without it they are loaded anew
 * @property {() => string} [later] what the addresses begin with that a page asks for parts of itself at which come after the rest
 * @property {(context: import('vite').Rollup.PluginContext, kept: string, id: string) => Promise<string | undefined>} [imported] the code of a module for a picture that so far exists only in drafts, where an import gives more than its address. `kept` is what it is kept under
 * @property {RegExp} [reads] texts that the framework makes code of as it reads them, and so gets the drafts of them by itself
 * @property {(model: object) => string} [staged] the code that a page with components on their own starts with, where the server draws them
 * @property {() => string[]} [loaded] articles and data that the pages are made of beside those that the browser has got
 * @property {string} [taken] code that tells in a page whether its scripts have taken over what the server has made of it. Until then a change makes it start anew
 * @property {(told: { desk: Awaited<ReturnType<typeof openDesk>>, server: import('vite').ViteDevServer, turn: () => number, head: (turn: number) => string, stage: (turn: number) => string }) => void} opened the desk is there: every request goes to `desk.handle`,
 *   `head` is what each page needs in its head, and `stage` what makes any page of the site one with components on their own. Both want to know what `turn` it was when the page was asked for
 * @property {Partial<import('./project.js').Known>} [known] what the framework tells of the code
 */

/**
 * Vite plugin: visual editing of the running app, written back to its source. Dev server only.
 * @param {import('./config.js').Options} given settings that win over tasweer.json
 * @param {boolean} chosen this copy was asked for by the command or the app, so it works and not the one from the project's config
 * @param {Site | null} site the framework around Vite, if there is one
 */
export default function tasweer(given = {}, chosen = false, site = null) {
  /** @type {Awaited<ReturnType<typeof openDesk>> | null} */
  let desk = null
  let config
  let classFile
  let touchFile
  /** The style sheets that Tailwind makes something of. Some come with a package. */
  const sheets = new Set()
  /** Set when the project loads the plugin itself and was also opened with the command, or is open elsewhere. */
  let spare = false
  /** The word about a file comes from here, and not from the disk. */
  let isTelling = false
  /** Files that the editor has just written, as long as the watcher has told of none of it. */
  const untold = new Set()
  /** Servers of Vite that a framework makes its pages with, besides the one for the browser. */
  const makers = new Set()
  const isMain = (resolved) => !site?.isMain || site.isMain(resolved)
  /** The folder of the project, and the address that its pages stand at. */
  let [root, base] = [site?.root, site?.base]
  /** Counts the changes of what the pages are made of, each twice: as it begins and when it is through. */
  let turn = 0
  /** The last of them is through. */
  let shown = Promise.resolve()

  const plugin = {
    name: 'tasweer',
    enforce: 'pre',
    apply: 'serve',

    configResolved: {
      order: chosen ? 'pre' : null,
      handler(resolved) {
        const { plugins } = resolved
        // Every copy looks for the first one, those of other versions too.
        const first = plugins.findIndex((p) => p.name === 'tasweer')
        if (chosen && plugins[first] !== plugin) {
          plugins.splice(plugins.indexOf(plugin), 1)
          plugins.splice(first, 0, plugin)
        }
        spare = plugins.find((p) => p.name === 'tasweer') !== plugin
        // Places are counted in the code as it is in the file, and others put marks of their own into it: the tools of TanStack do so before all the rest.
        const early = plugins.findIndex((p) => p.transform?.order === 'pre')
        if (!spare && plugins[early] !== plugin) plugins.splice(early, 0, ...plugins.splice(plugins.indexOf(plugin), 1))
        if (!isMain(resolved)) return
        config = resolved
        root = site?.root ?? resolved.root
        base = site?.base ?? resolved.base
        const cache = site?.cache ?? resolved.cacheDir
        classFile = path.join(cache, 'tasweer-classes.txt')
        touchFile = path.join(cache, 'tasweer-touch.css')
      },
    },

    async configureServer(server) {
      if (spare) return
      if (!isMain(server.config)) return void makers.add(server)
      // The command has looked before it started the server.
      const other = chosen ? null : await editorOf(root)
      if (other) {
        spare = true
        return config.logger.warn(`  Tasweer: проект уже открыт в редакторе, ${other}\n  Здесь сайт работает без редактора: два сервера спорили бы за одни и те же правки.`)
      }
      maker = server
      desk = await openDesk(hostOf(server), given)
      writeClasses()
      server.ws.on(LOST, desk.lost)
      // Whatever has changed since the page was asked for, it may have come before the page could hear of it.
      server.ws.on(HERE, async (its, client) => {
        await shown
        if (its.turn !== turn) site?.redraw ? site.redraw(client) : client.send({ type: 'full-reload' })
      })
      server.watcher.on('all', (event, file) => {
        if (isTelling) return
        untold.delete(path.normalize(file))
        desk.seen(event, file)
      })
      if (site) {
        const turned = (its) => ({ children: `window.tasweerTurn = ${its}` })
        return site.opened({ desk, server, turn: () => turn, head: (its) => scriptsOf([turned(its), ...runs()]), stage: (its) => scriptsOf([turned(its), ...runs(true), { attrs: moduleAt(STAGE + INSIDE) }]) })
      }
      server.middlewares.use(desk.handle)
      server.httpServer?.once('close', desk.close)
    },

    async resolveId(source, importer) {
      if (spare || !desk) return
      const { project } = desk
      if ([STAGE, STAGE + INSIDE, SAMPLES, PAGE, KEEP].includes(source) || source.startsWith(ICONS)) return `\0${source}`
      // A set may belong to a package of a shared repository that the app itself knows nothing of.
      if (importer === `\0${ICONS}${source}`) return this.resolve(source, path.join(root, project.iconsIn(source) ?? 'index.html'), { skipSelf: true })
      const [plain, question] = source.split(/\?(.*)/)
      const alone = importer && project.lang === 'svelte' ? aloneAt(source, project.rel(path.normalize(importer.split('?')[0]))) : null
      if (alone) return alone
      const created = createdAt(plain, importer)
      if (!importer || !asksMore(source)) return created && fileAt(created)
      const file = created ?? project.rel((await this.resolve(source, importer, { skipSelf: true }))?.id.split('?')[0] ?? root)
      askers.set(file, (askers.get(file) ?? new Set()).add(importer.split('?')[0]))
      const kept = project.drawing(file)
      return kept && posix(`${project.assets.file(kept)}?${question}`)
    },

    /** Before anybody reads the file from the disk. */
    load: {
      order: 'pre',
      async handler(id) {
        if (spare || !desk) return
        const { project, options } = desk
        if (id === `\0${PAGE}`) return pageModule(config.base, { taken: site?.taken, isTold: Boolean(site?.redraw) })
        if (id === `\0${KEEP}`) return keepModule
        if (id === `\0${SAMPLES}`) return project.lang === 'jsx' && !site ? samplesModule(await project.model(), { fileAt, uses: usesIn(project.root) }) : ''
        if (id.startsWith(`\0${STAGE}`)) {
          if (site?.staged) return site.staged(await project.model())
          const inside = id.endsWith(INSIDE)
          const about = { inside, css: posix(project.cssFile() ?? ''), wrap: options.wrap, gate: inside ? await project.gate() : null, fileAt }
          if (project.lang === 'svelte') Object.assign(about, { compile: (code) => forBrowser(code, 'TasweerStage'), isGuarded: isSince(3) })
          return { jsx: stageModule, vue: stageOfVue, svelte: stageOfSvelte }[project.lang](await project.model(), about)
        }
        if (id.startsWith(`\0${ICONS}`)) return (project.lang === 'vue' ? iconsOfVue : iconsModule)(id.slice(ICONS.length + 1))
        if (id.startsWith('\0')) return
        const rel = project.rel(path.normalize(id.split('?')[0]))
        if (isPicture(rel)) {
          const kept = project.drawing(rel)
          if (!kept) return
          if (site?.imported) return site.imported(this, kept, id)
          return asksMore(id) ? undefined : `export default ${JSON.stringify(draftedAt(rel))}`
        }
        if (site?.reads?.test(rel)) return
        const [, asked] = id.match(/[?&](raw|url|worker)\b/) ?? []
        if (asked && (asked !== 'raw' || project.isModule(rel))) return
        const from = desk.page
        if (!from.trial.has(rel) && !from.edits.some((e) => e.file === rel)) return
        if (project.isModule(rel)) {
          if (!project.exists(rel)) return ''
          // Vue cuts them out of what it has read of the file last. After a change on the disk that is without the drafts.
          const [, n] = (/\.vue$/.test(rel) && id.match(/[?&]vue&type=style&index=(\d+)/)) || []
          const mod = n && !/[?&]src=/.test(id) ? project.readOrNull(rel) : null
          if (!mod) return
          from.follow(new Map([[rel, mod]]))
          return stylesOf(from.shown(mod).code)[n] ?? undefined
        }
        const text = from.shownText(rel)
        if (asked) return `export default ${JSON.stringify(text)}`
        // Vite looks for the pictures of a stylesheet on the disk.
        return STYLES.test(rel) ? text.replace(/url\(\s*(["']?)(\.[^"')]+)\1\s*\)/g, (all, quote, address) => {
          const file = path.posix.join(path.posix.dirname(rel), decoded(address))
          return project.drawing(file) ? `url(${quote}${draftedAt(file)}${quote})` : all
        }) : text
      },
    },

    transform: {
      order: 'pre',
      async handler(code, id, options) {
        if (spare || !desk) return
        const { project, phrases } = desk
        const [file, query] = id.split('?')
        const whole = (STYLES.test(file) ? !/(^|&)(raw|url|worker)\b/.test(query) : /\bvue&type=style\b/.test(query)) ? partsOf(code, path.normalize(file), /(\.css$|\blang\.css\b)/.test(query?.includes('type=style') ? query : file)) : null
        // The page has to hear of a change in one of them, though it is made of a copy.
        for (const part of whole?.puts.length ? whole.parts : []) this.addWatchFile(part)
        const its = whole?.puts.length ? { code: whole.code, map: null } : undefined
        // With `?inline` a sheet is asked for as text, such as for the head of a page that a server makes, and with `?direct` by a link in a page. And some take
        // a file in parts, by a word of their own, out of the whole of it: TanStack Router has what a page shows come after the rest, as `?tsr-split=component`.
        const isWhole = () => (isSheet(file) ? /(^|&)(inline|direct)\b/.test(query) : project.isSource(path.normalize(file)) && code === project.disk(project.rel(file)))
        if (query && !/^(t|v)=/.test(query) && !isWhole()) return its
        const version = isSheet(file) ? tailwindOf(code, path.normalize(file), root) : null
        if (version) sheets.add(path.normalize(file))
        if (version === 4) return { code: withSource(its?.code ?? code, file, { classFile, touchFile }), map: null }
        if (version === 3) return site?.tailwind?.() ? its : { code: await withDrafts(its?.code ?? code, path.normalize(file), { homes: root, classFile, classes: () => project.draftClasses() }), map: null }
        if (!project.isSource(path.normalize(file))) return phrases.take(project.rel(path.normalize(file)), code), its
        const from = desk.page
        let mod
        try {
          mod = project.parse(project.rel(file), code)
          from.follow(new Map([[mod.file, mod]]))
        } catch {
          return // A syntax error: Vite reports it better than we would.
        }
        const gate = await project.gate()
        const shown = from.shown(mod)
        const made = preview(shown, gate?.file === mod.file ? gate : null, (s) => {
          if (shown.sfc?.lang === 'svelte' && !options?.ssr) keepState(s, shown)
          site?.alter?.(s, shown, Boolean(options?.ssr))
          // Vue asks for each of its sheets apart, and the others make them together with the component.
          for (const { css, start, isPlain } of /\.(svelte|astro)$/.test(file) ? sheetsIn(mod.file, shown.code) : []) {
            const { parts, puts } = partsOf(css, path.normalize(file), isPlain)
            for (const part of parts) this.addWatchFile(part)
            for (const put of puts) s.overwrite(start + put.start, start + put.end, put.text)
          }
        })
        if (shown.sfc?.lang === 'vue' && !options?.ssr) {
          const { template } = shown.sfc
          scripts.set(file, template ? shown.code.slice(0, template.start) + shown.code.slice(template.end) : shown.code)
        }
        // Vite takes a source for a neighbour of the file, and an error would be said to be in `src/pages/src/pages/`.
        made.map.sources = [file]
        return made
      },
    },

    /** Phrases that were changed in a code editor, by a colleague, or written to their files by us. Tailwind has to see the files first. */
    handleHotUpdate: {
      order: 'post',
      handler({ file, modules }) {
        if (spare || !desk) return
        const rel = desk.project.rel(path.normalize(file))
        remember([file])
        if (isPicture(rel)) desk.renew([rel])
        // Without an id it is only a file that Tailwind reads classes from.
        if (desk.phrases.tell([rel]).has(rel)) return modules.filter((m) => !m.id)
      },
    },

    // A framework makes its pages without this, and some say so to whoever has it.
    ...(!site && {
      transformIndexHtml(html, { path: url }) {
        if (spare || (url.startsWith('/__tasweer') && url !== '/__tasweer/stage')) return
        return runs(url === '/__tasweer/stage').map(({ attrs, children }) => ({ tag: 'script', attrs, children, injectTo: attrs ? 'head' : 'head-prepend' }))
      },
    }),
  }

  const moduleAt = (id) => ({ type: 'module', src: `${config.base}@id/__x00__${id}` })
  /** Where a module of the project stands, for the code of a page. */
  const fileAt = (file) => posix(path.join(root, file))
  /**
   * What a page has to run, in this order: a module by its address, or a script that is asked before the site is. A page with components on their own has no states.
   * @returns {{ attrs?: Record<string, string>, children?: string }[]}
   */
  const runs = (isStage = false) => {
    const source = desk?.dataSource()
    return [
      ...[MARKED[desk?.project.lang]].filter(Boolean).map((children) => ({ children })),
      ...(source ? [{ children: shim(base, source, desk.sessions.data.writes) }] : []),
      // After the one above, so that it is asked first.
      ...(isStage ? [] : [{ children: states(base, site?.later?.()) }, { children: launcher(base) }]),
      { attrs: moduleAt(PAGE) },
      // What has been typed stays where it is when a component is drawn anew, also when none of them holds anything itself.
      ...(desk?.project.lang === 'svelte' ? [{ attrs: moduleAt(KEEP) }] : []),
    ]
  }

  /** The page itself with its drafts, before anybody makes something else of it. A plugin has only one place among the others, so this is another one. */
  const page = {
    name: 'tasweer:page',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        if (spare || !desk || !filename || desk.project.rel(path.normalize(filename)) !== HEAD) return
        const { project, page: from } = desk
        const text = from.shownText(HEAD)
        shownPage = restOf(text)
        // A plugin of the project may have been here before: then the drafts go over what it has made of the page.
        return html === project.disk(HEAD) ? text : from.text(HEAD, html)
      },
    },
  }
  /** Vue draws a component anew and keeps what is in it when only its template is another one. Its plugin tells so by what it has read from the disk, and drafts are not there. Told so by mistake, the page would go on without what the script has got. */
  const redraw = {
    name: 'tasweer:vue',
    enforce: 'post',
    apply: 'serve',
    transform(code, id, options) {
      const [file, query] = id.split('?')
      if (spare || options?.ssr || !scripts.has(file) || (query && !/^(t|v)=/.test(query))) return
      last.set(file, `${scripts.get(file)}\0${code.match(HANDED)?.[1] ?? ''}`)
      const before = had.get(file)
      if (!before) return
      const mod = (this.environment ?? clientOf(maker)).moduleGraph.getModuleById(id)
      const isOnly = before.said === last.get(file) && mod?.lastHMRTimestamp - before.at < TURN && !isBehind(mod)
      // The page asks for the same code once more, with a later time in the address, when something that the script imports is another one. Then all of the component has to be made anew.
      const isFirst = `!(new URL(import.meta.url).searchParams.get("t") > ${Date.now()})`
      return { code: `${code.replace(REDRAWN, '')}\nexport const _rerender_only = ${isOnly && isFirst}`, map: null }
    },
  }
  /**
   * Whether something that a component imports is another one since that moment too: an article, or a file of data. For those Vite has the
   * component made once more, and nothing in its own file tells why. What takes its changes in by itself does not count.
   */
  const isBehind = (mod) => [...mod.importedModules].some((one) => !one.isSelfAccepting && one.file !== mod.file && one.lastHMRTimestamp && one.lastHMRTimestamp > mod.lastHMRTimestamp - TURN)
  /** Files of Vue without their templates. */
  const scripts = new Map()
  /** The same with what they hand to their templates, as the page asked for them last, and as it had them before the last change: it may ask several times for one. A server that makes pages asks too, and that does not count. */
  const [last, had] = [new Map(), new Map()]
  const remember = (files) => files.forEach((file) => last.has(posix(file)) && had.set(posix(file), { said: last.get(posix(file)), at: Date.now() }))

  /** What the site was loaded with, but for the words and pictures that it shows only outside of itself. */
  let shownPage = null

  /**
   * An icon that comes with a draft, from a file of its own. For any new name Vite would put all packages together once more, and the page
   * would wait for that for seconds and then start anew. So it gets the file as it is, for as long as the server runs.
   */
  const aloneAt = (source, importer) => {
    if (!alone.has(source)) {
      const { project } = desk
      const isNew = /svelte/.test(source) && fromSet({ source, imported: 'default' }) && !project.disk(importer)?.includes(source)
      if (!isNew || clientOf(maker).depsOptimizer?.metadata.optimized[source]) return null
      alone.set(source, fileApart(path.join(root, path.dirname(importer)), source))
    }
    return alone.get(source) && posix(alone.get(source))
  }
  const alone = new Map()
  /** The server of Vite that the page is made by. */
  let maker = null

  /** A sheet with the drafts of all that it takes in. */
  const partsOf = (code, file, isPlain) => {
    const { project, page: from } = desk
    const has = (rel) => from.trial.has(rel) || from.edits.some((e) => e.file === rel)
    const its = Object.values(config.css?.preprocessorOptions ?? {})
    const made = withParts(code, file, {
      root,
      dir: path.join(path.dirname(classFile), 'tasweer-parts'),
      isPlain,
      isChanged: (full) => has(project.rel(full)),
      textOf: (full) => from.shownText(project.rel(full)),
      aliased: (name) => {
        const one = config.resolve.alias.find(({ find }) => (typeof find === 'string' ? name === find || name.startsWith(`${find}/`) : find.test(name)))
        return one ? name.replace(one.find, one.replacement) : (importedAs(root, name) ?? name)
      },
      paths: its.flatMap((how) => [how.loadPaths, how.includePaths, how.paths].flat()).filter((dir) => typeof dir === 'string').map((dir) => path.resolve(config.root, dir)),
      drawing: (full) => (project.drawing(project.rel(full)) ? draftedAt(project.rel(full)) : null),
    })
    for (const part of made.parts.map((full) => project.rel(full))) takers.set(part, (takers.get(part) ?? new Set()).add(file))
    return made
  }

  /** The file that an import means, when it so far exists only in drafts. */
  const createdAt = (plain, importer) => {
    const { project } = desk
    const created = project.created()
    if (!created.length) return null
    // Vite's own aliases have already turned "@/x" into a full path.
    const full = importer && plain.startsWith('.') ? path.resolve(path.dirname(importer.split('?')[0]), plain) : path.normalize(plain)
    const at = full.startsWith(root) ? project.rel(full) : null
    const wanted = at ?? plain.replace(/^([@~#]?\/|[@~#])/, '')
    return created.find((f) => {
      const stem = f.replace(/\.\w+$/, '')
      const same = (p) => p === wanted || (!at && p.endsWith(`/${wanted}`))
      return same(f) || same(stem) || (stem.endsWith('/index') && same(stem.slice(0, -6)))
    }) ?? null
  }
  /** Modules that ask more of a picture than its address, by the picture. */
  const askers = new Map()
  /** Files whose styles take in others, by those. */
  const takers = new Map()

  /** The address that Vite gives a file of the project. */
  const placeOf = (file) => {
    const near = posix(path.relative(config.root, path.join(root, file)))
    return config.base + encodeURI(near.startsWith('../') ? `@fs/${fileAt(file).replace(/^\//, '')}` : near)
  }
  /** And back. Null for what is no file of the project. */
  const behind = (address) => {
    const [route] = address.split(/[?#]/)
    if (!route.startsWith(config.base)) return null
    const [, whole, near] = decoded(route.slice(config.base.length)).match(/^(?:@fs\/(.+)|(.+))$/) ?? []
    const file = whole ? desk.project.rel(path.resolve('/', whole)) : near ? desk.project.rel(path.join(config.root, near)) : null
    return file?.startsWith('../') ? null : file
  }
  /** The address of a picture that so far exists only in drafts. It tells which one it is: another may come under the same name. */
  const draftedAt = (file) => `${placeOf(file)}?v=${desk.project.drawing(file).slice(0, 8)}`

  const writeClasses = () => {
    fs.mkdirSync(path.dirname(classFile), { recursive: true })
    if (!fs.existsSync(touchFile)) fs.writeFileSync(touchFile, '')
    const next = desk.project.draftClasses().join('\n')
    if (fs.existsSync(classFile) && fs.readFileSync(classFile, 'utf8') === next) return false
    fs.writeFileSync(classFile, next)
    return true
  }

  /** @returns {import('./desk.js').Host} */
  function hostOf(server) {
    const env = clientOf(server)
    const publicDir = site ? site.publicDir : config.publicDir
    const reload = () => server.ws.send({ type: 'full-reload', triggeredBy: 'tasweer' })
    const resolve = async (source, importer) => {
      const find = async () => (await env.pluginContainer.resolveId(source, importer))?.id ?? null
      const id = await find()
      const file = id?.split('?')[0]
      if (!file?.startsWith(root + path.sep) || fs.existsSync(file) || desk?.project.created().includes(desk.project.rel(file))) return id
      // It has moved before the watcher was ready. That one never tells about it, and Vite goes on with the old place.
      await env.pluginContainer.watchChange?.(file, { event: 'delete' })
      server.watcher.emit('unlink', file)
      return find()
    }
    const change = async (files, said) => {
      const { project } = desk
      const targets = [...new Set([...files.map((f) => path.join(root, f)), ...files.flatMap((f) => [...(askers.get(f) ?? []), ...(takers.get(f) ?? [])])])]
      remember(targets)
      if (writeClasses()) targets.unshift(...new Set([project.cssFile(), ...sheets].filter(Boolean)))
      if (files.some((file) => STYLES.test(file))) fs.writeFileSync(touchFile, '')
      const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')
      let isOther = false
      let whole = shownPage !== null && files.includes(HEAD) && restOf(project.shownText(HEAD) ?? '') !== shownPage
      const others = [...graphsOf(server), ...[...makers].flatMap((maker) => (maker.environments ? graphsOf(maker) : [maker.moduleGraph]))]
      for (const file of targets) {
        const rel = project.rel(file)
        let isThere = false
        for (const graph of others) {
          for (const mod of graph.getModulesByFile(posix(file)) ?? []) {
            isThere ||= Boolean(mod.id)
            // By the first word Vite drops what it is making of the file right now, by the second one it gives what it makes next another address.
            graph.invalidateModule(mod)
            graph.invalidateModule(mod, new Set(), Date.now(), true)
          }
        }
        isTelling = true
        site?.stale?.(server, file)
        isTelling = false
        const all = [...(env.moduleGraph.getModulesByFile(posix(file)) ?? [])]
        // Without an id it is only a file that Tailwind reads classes from, and new classes are dealt with above.
        const mods = all.filter((mod) => mod.id && !isServed(mod) && !site?.isSame?.(mod))
        for (const mod of all.filter(isServed)) {
          isThere = true
          env.moduleGraph.invalidateModule(mod)
        }
        // A style sheet comes with the one that takes it in, though a server may have asked for it alone.
        const isInside = STYLES.test(file) && all.some((mod) => mod.importers.size)
        // The page has only what the server has made with this file: the data that it brings, or a component that never gets to the browser.
        if (isThere && !said.has(rel)) site?.redraw ? (isOther = true) : (whole ||= !mods.length && !isInside)
        // Vite remembers a picture that nobody imports any more, such as one that was taken back. The page has no use for it.
        const isIdle = (mod) => isPicture(rel) && !mod.importers.size
        // The styles of a component that it has no more go together with its new version, and whoever asks Vue for them gets an error.
        const component = /\.vue$/.test(rel) ? project.readOrNull(rel) : null
        const styles = component ? stylesOf(desk.page.shown(component).code).length : Infinity
        const isLeft = (mod) => Number(mod.id.match(/[?&]vue&type=style&index=(\d+)/)?.[1] ?? -1) >= styles
        for (const mod of mods) {
          // Those who ask more of a picture are told themselves.
          if (asksMore(mod.id)) continue
          // The page has the new phrases already, and gets the file with them the next time it is loaded.
          if (said.has(rel)) {
            env.moduleGraph.invalidateModule(mod)
            continue
          }
          if (/\.[jt]sx?$/.test(file) && needsReload(mod, read)) {
            whole = true
            env.moduleGraph.invalidateModule(mod)
            continue
          }
          // The page may be waiting for this file since before the edit. Without a word Vite would give it out once more the way it was then.
          env.moduleGraph.invalidateModule(mod)
          // A file that was only in the drafts and has left them: whoever imported it is reloaded without it.
          const gone = !project.exists(rel) && !project.created().includes(rel)
          if (!gone && !isIdle(mod) && !isLeft(mod)) await env.reloadModule(mod)
        }
        // An imported one has got its new address above.
        if (isPicture(rel)) whole ||= desk.isOld(rel) && mods.every(isIdle)
        else if (publicDir && file.startsWith(publicDir + path.sep) && !said.has(rel)) whole = true
      }
      if (whole) reload()
      else if (isOther) site.redraw()
    }
    const refresh = (files, said) => {
      turn++
      const done = change(files, said).finally(() => turn++)
      shown = done.catch(() => {})
      return done
    }
    /**
     * The watcher tells the site of these. But it may know nothing of their folder: a plugin that asks for one that is not there, while the watcher still looks
     * around, makes it pass by all that stands beside it. The page would go on with places in the code that are others by now.
     */
    const wrote = (files) => {
      const all = files.map((file) => path.join(root, file))
      all.forEach((file) => untold.add(file))
      setTimeout(() => {
        for (const file of all) if (untold.delete(file) && fs.existsSync(file)) server.watcher.emit('change', file)
      }, HEARD).unref()
    }
    const stage = async (url) => {
      const { project } = desk
      const own = project.shownText(HEAD) ?? ''
      const entry = url.searchParams.has('plain') || (project.lang === 'jsx' && !(await project.gate())) ? null : entryOf(own)
      const script = (inside) => `<script type="module" src="/@id/__x00__${STAGE}${inside}"></script>`
      // The page of the project as it is, with the component there before the app starts.
      const html = entry
        ? own.replace(entry.tag, () => `${script(INSIDE)}${entry.tag.replace(/(\bsrc\s*=\s*["'])[^"']+/i, (_, src) => `${src}/${entry.file}`)}`)
        : `<!doctype html><html><head><meta charset="utf-8">${site ? scriptsOf(runs(true)) : ''}</head><body><div id="stage"></div>${script('')}</body></html>`
      return server.transformIndexHtml('/__tasweer/stage', html)
    }
    // A page of Svelte or Astro does not tell which component is which icon, so they are drawn here.
    const lang = writtenIn(root)
    const icons = /^(svelte|astro)$/.test(lang) ? new IconBook((source) => path.join(root, desk.page.iconsIn(source) ?? 'package.json'), lang) : undefined
    server.httpServer?.once('close', () => icons?.close())
    // The addresses are known a moment after the server has begun to listen.
    const listening = new Promise((done) => (server.httpServer ? server.httpServer.once('listening', () => setTimeout(() => done(addressOf(server)), 50)) : done(null)))
    return {
      platform: site?.platform ?? 'vite',
      title: site?.title ?? TITLES[writtenIn(root)],
      root,
      base,
      publicDir,
      src: site?.src,
      known: { ...site?.known, behind },
      logger: config.logger,
      listening: site?.listening ?? listening,
      resolve,
      refresh,
      wrote,
      reload,
      send: (event, data) => server.ws.send(event, data),
      modules: () => env.moduleGraph.idToModuleMap.values(),
      loaded: () => [...[...env.moduleGraph.fileToModulesMap].flatMap(([file, mods]) => ([...mods].some((mod) => mod.id) ? file : [])), ...(site?.loaded?.() ?? [])],
      stage,
      icons,
    }
  }

  return site ? [plugin, redraw] : [plugin, page, redraw]
}
