// A site on Vite: the drafts go into its modules as they are asked for, and the page takes them in like any other change of the code.
import fs from 'node:fs'
import path from 'node:path'
import { isVue } from './config.js'
import { openDesk } from './desk.js'
import { preview } from './draft.js'
import { entryOf } from './gate.js'
import { HEAD, restOf } from './head.js'
import { iconsModule } from './iconset.js'
import { LOST, PAGE, pageModule } from './phrases.js'
import { needsReload } from './reload.js'
import { editorOf } from './registry.js'
import { shim } from './remote.js'
import { isPicture } from './sources.js'
import { stageModule } from './stage.js'
import { iconsOfVue, stageOfVue } from './vue.js'
import { withDrafts } from './styles.js'
import { states } from './states.js'

const STAGE = 'virtual:tasweer-stage'
/** Followed by the package that the icons come from. */
const ICONS = 'virtual:tasweer-icons/'
/** The stage that stands inside the app itself. */
const INSIDE = '-inside'

const posix = (full) => full.split(path.sep).join('/')
/**
 * Whether an import wants more of a picture than its address: `?raw`, or `?react` where a plugin makes components of drawings.
 * Whoever answers that reads the file from the disk, so for a picture of the drafts it has to be the one that is kept.
 */
const asksMore = (id) => /\?(?!import\b|t=|v=)/.test(id) && isPicture(id.split('?')[0])

/** Vite 6 and newer keep the browser's modules in an environment; before that they belonged to the server. */
const clientOf = (server) =>
  server.environments?.client ?? { pluginContainer: server.pluginContainer, moduleGraph: server.moduleGraph, reloadModule: (mod) => server.reloadModule(mod) }

/**
 * Vite plugin: visual editing of the running app, written back to its source. Dev server only.
 * @param {import('./config.js').Options} given settings that win over tasweer.json
 * @param {boolean} chosen this copy was asked for by the command or the app, so it works and not the one from the project's config
 */
export default function tasweer(given = {}, chosen = false) {
  /** @type {Awaited<ReturnType<typeof openDesk>> | null} */
  let desk = null
  let config
  let classFile
  /** Tailwind reads a style sheet anew only when a file that it is made of has become newer on the disk, and drafts are not there. This one is a part of it, and is touched instead. */
  let touchFile
  /** Set when the project loads the plugin itself and was also opened with the command, or is open elsewhere. */
  let spare = false

  const plugin = {
    name: 'tasweer',
    enforce: 'pre',
    apply: 'serve',

    configResolved: {
      order: chosen ? 'pre' : null,
      handler(resolved) {
        config = resolved
        const { plugins } = resolved
        // Every copy looks for the first one, those of other versions too.
        const first = plugins.findIndex((p) => p.name === 'tasweer')
        if (chosen && plugins[first] !== plugin) {
          plugins.splice(plugins.indexOf(plugin), 1)
          plugins.splice(first, 0, plugin)
        }
        spare = plugins.find((p) => p.name === 'tasweer') !== plugin
        classFile = path.join(resolved.cacheDir, 'tasweer-classes.txt')
        touchFile = path.join(resolved.cacheDir, 'tasweer-touch.css')
      },
    },

    async configureServer(server) {
      if (spare) return
      // The command has looked before it started the server.
      const other = chosen ? null : await editorOf(config.root)
      if (other) {
        spare = true
        return config.logger.warn(`  Tasweer: проект уже открыт в редакторе, ${other}\n  Здесь сайт работает без редактора: два сервера спорили бы за одни и те же правки.`)
      }
      desk = await openDesk(hostOf(server), given)
      writeClasses()
      server.ws.on(LOST, desk.lost)
      server.watcher.on('all', desk.seen)
      server.middlewares.use(desk.handle)
      server.httpServer?.once('close', desk.close)
    },

    async resolveId(source, importer) {
      if (spare || !desk) return
      const { project } = desk
      if (source === STAGE || source === STAGE + INSIDE || source === PAGE || source.startsWith(ICONS)) return `\0${source}`
      // A set may belong to a package of a shared repository that the app itself knows nothing of.
      if (importer === `\0${ICONS}${source}`) return this.resolve(source, path.join(config.root, project.iconsIn(source) ?? 'index.html'), { skipSelf: true })
      const [plain, question] = source.split(/\?(.*)/)
      const created = createdAt(plain, importer)
      if (!importer || !asksMore(source)) return created && posix(path.join(config.root, created))
      const file = created ?? project.rel((await this.resolve(source, importer, { skipSelf: true }))?.id.split('?')[0] ?? config.root)
      askers.set(file, (askers.get(file) ?? new Set()).add(importer.split('?')[0]))
      const kept = project.drawing(file)
      return kept && posix(`${project.assets.file(kept)}?${question}`)
    },

    async load(id) {
      if (spare || !desk) return
      const { project, options } = desk
      if (id === `\0${PAGE}`) return pageModule(config.base)
      if (id.startsWith(`\0${STAGE}`)) return (project.vue ? stageOfVue : stageModule)(await project.model(), { inside: id.endsWith(INSIDE), css: `/${project.rel(project.cssFile() ?? '')}`, wrap: options.wrap, gate: id.endsWith(INSIDE) ? await project.gate() : null })
      if (id.startsWith(`\0${ICONS}`)) return (project.vue ? iconsOfVue : iconsModule)(id.slice(ICONS.length + 1))
      if (id.startsWith('\0')) return
      const rel = project.rel(path.normalize(id.split('?')[0]))
      if (isPicture(rel)) return !asksMore(id) && project.drawing(rel) ? `export default ${JSON.stringify(draftedAt(rel))}` : undefined
      const [, asked] = id.match(/[?&](raw|url|worker)\b/) ?? []
      if (asked && (asked !== 'raw' || project.isModule(rel))) return
      const from = desk.page
      if (!from.trial.has(rel) && !from.edits.some((e) => e.file === rel)) return
      if (project.isModule(rel)) return project.exists(rel) ? undefined : ''
      const text = from.shownText(rel)
      if (asked) return `export default ${JSON.stringify(text)}`
      // Vite looks for the pictures of a stylesheet on the disk.
      return /\.(css|scss|sass|less)$/.test(rel) ? text.replace(/url\(\s*(["']?)(\.[^"')]+)\1\s*\)/g, (all, quote, address) => {
        const file = path.posix.join(path.posix.dirname(rel), decodeURIComponent(address))
        return project.drawing(file) ? `url(${quote}${draftedAt(file)}${quote})` : all
      }) : text
    },

    transform: {
      order: 'pre',
      async handler(code, id) {
        if (spare || !desk) return
        const { project, phrases } = desk
        const [file, query] = id.split('?')
        if (query && !/^(t|v)=/.test(query)) return
        if (file.endsWith('.css') && /@import\s+["']tailwindcss/.test(code)) {
          // Lets Tailwind generate classes that exist only in drafts so far.
          const touched = path.relative(path.dirname(file), touchFile).split(path.sep).join('/')
          return { code: `${code}\n@source ${JSON.stringify(classFile.split(path.sep).join('/'))};\n@import ${JSON.stringify(touched)};\n`, map: null }
        }
        if (file.endsWith('.css') && /@tailwind\s+utilities/.test(code)) return { code: await withDrafts(code, path.normalize(file), { root: config.root, classFile, classes: () => project.draftClasses() }), map: null }
        if (!project.isSource(path.normalize(file))) return void phrases.take(project.rel(path.normalize(file)), code)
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
        const made = preview(shown, gate?.file === mod.file ? gate : null)
        if (shown.sfc) {
          const { template } = shown.sfc
          const script = template ? shown.code.slice(0, template.start) + shown.code.slice(template.end) : shown.code
          if (scripts.get(file) === script) redrawn.add(file)
          else redrawn.delete(file)
          scripts.set(file, script)
        }
        return made
      },
    },

    /** Phrases that were changed in a code editor, by a colleague, or written to their files by us. Tailwind has to see the files first. */
    handleHotUpdate: {
      order: 'post',
      handler({ file, modules }) {
        if (spare || !desk) return
        const rel = desk.project.rel(path.normalize(file))
        if (isPicture(rel)) desk.renew([rel])
        // Without an id it is only a file that Tailwind reads classes from.
        if (desk.phrases.tell([rel]).has(rel)) return modules.filter((m) => !m.id)
      },
    },

    transformIndexHtml(html, { path: url }) {
      if (spare || (url.startsWith('/__tasweer') && url !== '/__tasweer/stage')) return
      const source = desk?.dataSource()
      const own = { tag: 'script', attrs: { type: 'module', src: `${config.base}@id/__x00__${PAGE}` }, injectTo: 'head' }
      if (url === '/__tasweer/stage') return source ? [own, { tag: 'script', injectTo: 'head-prepend', children: shim(config.base, source, desk.sessions.data.writes) }] : [own]
      return [
        own,
        { tag: 'script', injectTo: 'body', children: launcher(config.base) },
        ...(source ? [{ tag: 'script', injectTo: 'head-prepend', children: shim(config.base, source, desk.sessions.data.writes) }] : []),
        // After the one above, so that it is asked first.
        { tag: 'script', injectTo: 'head-prepend', children: states(config.base) },
      ]
    },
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
  /** Vue draws a component anew and keeps what is in it when only its template is another one. Its plugin tells so by what it has read from the disk, and drafts are not there. */
  const redraw = {
    name: 'tasweer:vue',
    enforce: 'post',
    apply: 'serve',
    transform(code, id) {
      const [file, query] = id.split('?')
      if (spare || !redrawn.has(file) || (query && !/^(t|v)=/.test(query)) || code.includes('export const _rerender_only')) return
      return { code: `${code}\nexport const _rerender_only = true`, map: null }
    },
  }
  /** Files of Vue as the page has them, without their templates, and those that have only got another template since. */
  const scripts = new Map()
  const redrawn = new Set()

  /** What the site was loaded with, but for the words and pictures that it shows only outside of itself. */
  let shownPage = null

  /** The file that an import means, when it so far exists only in drafts. */
  const createdAt = (plain, importer) => {
    const { project } = desk
    const created = project.created()
    if (!created.length) return null
    // Vite's own aliases have already turned "@/x" into a full path.
    const full = importer && plain.startsWith('.') ? path.resolve(path.dirname(importer.split('?')[0]), plain) : path.normalize(plain)
    const at = full.startsWith(config.root) ? project.rel(full) : null
    const wanted = at ?? plain.replace(/^([@~#]?\/|[@~#])/, '')
    return created.find((f) => {
      const stem = f.replace(/\.\w+$/, '')
      const same = (p) => p === wanted || (!at && p.endsWith(`/${wanted}`))
      return same(f) || same(stem) || (stem.endsWith('/index') && same(stem.slice(0, -6)))
    }) ?? null
  }
  /** Modules that ask more of a picture than its address, by the picture. */
  const askers = new Map()

  /** The address of a picture that so far exists only in drafts. It tells which one it is: another may come under the same name. */
  const draftedAt = (file) => `${config.base}${encodeURI(file)}?v=${desk.project.drawing(file).slice(0, 8)}`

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
    const reload = () => server.ws.send({ type: 'full-reload' })
    const resolve = async (source, importer) => {
      const find = async () => (await env.pluginContainer.resolveId(source, importer))?.id ?? null
      const id = await find()
      const file = id?.split('?')[0]
      if (!file?.startsWith(config.root + path.sep) || fs.existsSync(file) || desk?.project.created().includes(desk.project.rel(file))) return id
      // It has moved before the watcher was ready. That one never tells about it, and Vite goes on with the old place.
      await env.pluginContainer.watchChange?.(file, { event: 'delete' })
      server.watcher.emit('unlink', file)
      return find()
    }
    const refresh = async (files, said) => {
      const { project } = desk
      const targets = [...files.map((f) => path.join(config.root, f)), ...files.flatMap((f) => [...(askers.get(f) ?? [])])]
      if (writeClasses() && project.cssFile()) targets.unshift(project.cssFile())
      if (files.some((file) => /\.(css|scss|sass|less)$/.test(file))) fs.writeFileSync(touchFile, '')
      const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')
      let whole = shownPage !== null && files.includes(HEAD) && restOf(project.shownText(HEAD) ?? '') !== shownPage
      for (const file of targets) {
        const rel = project.rel(file)
        const mods = env.moduleGraph.getModulesByFile(file.split(path.sep).join('/'))
        // Vite remembers a picture that nobody imports any more, such as one that was taken back. The page has no use for it.
        const isIdle = (mod) => isPicture(rel) && !mod.importers.size
        for (const mod of mods ?? []) {
          // Without an id it is only a file that Tailwind reads classes from, and new classes are dealt with above. Those who ask more of a picture are told themselves.
          if (!mod.id || asksMore(mod.id)) continue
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
          if (!gone && !isIdle(mod)) await env.reloadModule(mod)
        }
        // An imported one has got its new address above.
        if (isPicture(rel)) whole ||= desk.isOld(rel) && ![...(mods ?? [])].some((mod) => mod.id && !isIdle(mod))
        else if (config.publicDir && file.startsWith(config.publicDir + path.sep) && !said.has(rel)) whole = true
      }
      if (whole) reload()
    }
    const stage = async (url) => {
      const { project } = desk
      const own = project.shownText(HEAD) ?? ''
      const entry = url.searchParams.has('plain') || !(project.vue || (await project.gate())) ? null : entryOf(own)
      const script = (inside) => `<script type="module" src="/@id/__x00__${STAGE}${inside}"></script>`
      // The page of the project as it is, with the component there before the app starts.
      const html = entry
        ? own.replace(entry.tag, () => `${script(INSIDE)}${entry.tag.replace(/(\bsrc\s*=\s*["'])[^"']+/i, (_, src) => `${src}/${entry.file}`)}`)
        : `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="stage"></div>${script('')}</body></html>`
      return server.transformIndexHtml('/__tasweer/stage', html)
    }
    // The addresses are known a moment after the server has begun to listen.
    const listening = new Promise((done) => (server.httpServer ? server.httpServer.once('listening', () => setTimeout(() => done(server.resolvedUrls?.local[0] ?? null), 50)) : done(null)))
    return {
      platform: 'vite',
      title: isVue(config.root) ? 'Vue' : 'React',
      root: config.root,
      base: config.base,
      publicDir: config.publicDir,
      logger: config.logger,
      listening,
      resolve,
      refresh,
      reload,
      send: (event, data) => server.ws.send(event, data),
      modules: () => env.moduleGraph.idToModuleMap.values(),
      loaded: () => [...env.moduleGraph.fileToModulesMap].flatMap(([file, mods]) => ([...mods].some((mod) => mod.id) ? file : [])),
      stage,
    }
  }

  return [plugin, page, redraw]
}

const launcher = (base) => `
if (window.top === window) {
  const a = document.createElement('a')
  a.textContent = 'Редактировать'
  a.href = ${JSON.stringify(base)} + '__tasweer/?path=' + encodeURIComponent(location.pathname + location.search)
  a.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 16px;border-radius:8px;background:#1e1e1e;color:#fff;font:500 14px/20px system-ui;text-decoration:none'
  a.onclick = () => { a.href = ${JSON.stringify(base)} + '__tasweer/?path=' + encodeURIComponent(location.pathname + location.search) }
  document.body.append(a)
}`
