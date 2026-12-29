import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTwoFilesPatch } from 'diff'
import { digest, isSame, typeOf } from './assets.js'
import { changeConfig, readConfig } from './config.js'
import { Delivery, sweepCopies } from './delivery.js'
import { Delta } from './delta.js'
import { plainDisputes } from './disputes.js'
import { preview } from './draft.js'
import { pictureFrom } from './elsewhere.js'
import { entryOf } from './gate.js'
import { git } from './git.js'
import { HEAD, restOf } from './head.js'
import { iconsModule } from './iconset.js'
import { Images } from './images.js'
import { readKeys, saveKeys } from './keys.js'
import { mayHold } from './locales.js'
import { adoptProject } from './legacy.js'
import { hash, Project } from './project.js'
import { LOST, PAGE, pageModule, Phrases } from './phrases.js'
import { recent } from './recent.js'
import { isProse } from './prose.js'
import { needsReload } from './reload.js'
import { editorOf, forget, launch, others, register } from './registry.js'
import { forward, shim } from './remote.js'
import { backwards, codeAt, editsAt, isCalledSo, placeAt, talkGoesTo } from './renames.js'
import { EditError, unmarked } from './render.js'
import { fingerprint, Sessions, writtenIn } from './sessions.js'
import { isHarmless } from './settle.js'
import { getSpeech, recognise, speech } from './speech.js'
import { isPicture } from './sources.js'
import { stageModule } from './stage.js'
import { iconsOfVue, stageOfVue } from './vue.js'
import { withDrafts } from './styles.js'
import { FAILED, states } from './states.js'
import { parseModule } from './parse.js'
import { whyNot } from './refusal.js'
import { PICTURE, PICTURE_TYPES, Pictures } from './pictures.js'
import { translate } from './translate.js'
import { answered, DIRECTIONS, didChange, MODELS, pairOf, plainPatch, plainTask, Tasks } from './tasks.js'

/** The editor UI, built from packages/editor. */
const EDITOR = fileURLToPath(new URL('../dist/', import.meta.url))
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
/** An SVG opened as a page of its own could run a script at the address of the site. In a picture it never does. */
const ALONE = { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
const STAGE = 'virtual:tasweer-stage'
/** Followed by the package that the icons come from. */
const ICONS = 'virtual:tasweer-icons/'
/** The stage that stands inside the app itself. */
const INSIDE = '-inside'
/**
 * What the server of each project is at. Vite starts one anew when a file that its settings are made of has been written,
 * and the new one takes over only once the files are written, and goes on after what the old one has been asked for.
 * @type {Map<string, { writing?: Promise<unknown>, queue(): Promise<unknown> }>}
 */
const servers = new Map()
/** Answers by the numbers of their requests, for as long as somebody who has lost the connection may ask once more. Nothing is done twice. */
const answers = new Map()
const REMEMBERED = 10_000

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
  /** @type {Project} */
  let project
  /** @type {Sessions} */
  let sessions
  /** @type {Phrases} */
  let phrases
  let config
  let classFile
  /** Tailwind reads a style sheet anew only when a file that it is made of has become newer on the disk, and drafts are not there. This one is a part of it, and is touched instead. */
  let touchFile
  let options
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
      const env = clientOf(server)
      adoptProject(config.root)
      options = readConfig(config.root, given)
      const next = new Project({
        root: config.root,
        options,
        base: config.base,
        publicDir: config.publicDir,
        resolve: async (source, importer) => {
          const find = async () => (await env.pluginContainer.resolveId(source, importer))?.id ?? null
          const id = await find()
          const file = id?.split('?')[0]
          if (!file?.startsWith(config.root + path.sep) || fs.existsSync(file) || next.created().includes(next.rel(file))) return id
          // It has moved before the watcher was ready. That one never tells about it, and Vite goes on with the old place.
          await env.pluginContainer.watchChange?.(file, { event: 'delete' })
          server.watcher.emit('unlink', file)
          return find()
        },
      })
      await next.loadPalette()
      await servers.get(config.root)?.writing
      project = next
      sessions = new Sessions(config.root)
      project.load(sessions.current)
      phrases = new Phrases({ project: () => arriving ?? project, modules: () => env.moduleGraph.idToModuleMap.values(), send: (event, data) => server.ws.send(event, data) })
      writeClasses()
      serve(server)
    },

    async resolveId(source, importer) {
      if (spare || !project) return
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
      if (id === `\0${PAGE}` && !spare) return pageModule(config.base)
      if (id.startsWith(`\0${STAGE}`) && !spare) return (project.vue ? stageOfVue : stageModule)(await project.model(), { inside: id.endsWith(INSIDE), css: `/${project.rel(project.cssFile() ?? '')}`, wrap: options.wrap, gate: id.endsWith(INSIDE) ? await project.gate() : null })
      if (id.startsWith(`\0${ICONS}`) && !spare) return (project?.vue ? iconsOfVue : iconsModule)(id.slice(ICONS.length + 1))
      if (spare || !project || id.startsWith('\0')) return
      const rel = project.rel(path.normalize(id.split('?')[0]))
      if (isPicture(rel)) return !asksMore(id) && project.drawing(rel) ? `export default ${JSON.stringify(draftedAt(rel))}` : undefined
      const [, asked] = id.match(/[?&](raw|url|worker)\b/) ?? []
      if (asked && (asked !== 'raw' || project.isModule(rel))) return
      const from = arriving ?? project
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
        if (spare || !project) return
        const [file, query] = id.split('?')
        if (query && !/^(t|v)=/.test(query)) return
        if (file.endsWith('.css') && /@import\s+["']tailwindcss/.test(code)) {
          // Lets Tailwind generate classes that exist only in drafts so far.
          const touched = path.relative(path.dirname(file), touchFile).split(path.sep).join('/')
          return { code: `${code}\n@source ${JSON.stringify(classFile.split(path.sep).join('/'))};\n@import ${JSON.stringify(touched)};\n`, map: null }
        }
        if (file.endsWith('.css') && /@tailwind\s+utilities/.test(code)) return { code: await withDrafts(code, path.normalize(file), { root: config.root, classFile, classes: () => project.draftClasses() }), map: null }
        if (!project.isSource(path.normalize(file))) return void phrases.take(project.rel(path.normalize(file)), code)
        const from = arriving ?? project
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
        if (spare || !project) return
        const rel = project.rel(path.normalize(file))
        if (isPicture(rel)) renew([rel])
        // Without an id it is only a file that Tailwind reads classes from.
        if (phrases.tell([rel]).has(rel)) return modules.filter((m) => !m.id)
      },
    },

    transformIndexHtml(html, { path: url }) {
      if (spare || (url.startsWith('/__tasweer') && url !== '/__tasweer/stage')) return
      const source = sessions?.data.url && dataSource()
      const own = { tag: 'script', attrs: { type: 'module', src: `${config.base}@id/__x00__${PAGE}` }, injectTo: 'head' }
      if (url === '/__tasweer/stage') return source ? [own, { tag: 'script', injectTo: 'head-prepend', children: shim(config.base, source, sessions.data.writes) }] : [own]
      return [
        own,
        { tag: 'script', injectTo: 'body', children: launcher(config.base) },
        ...(source ? [{ tag: 'script', injectTo: 'head-prepend', children: shim(config.base, source, sessions.data.writes) }] : []),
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
        if (spare || !project || !filename || project.rel(path.normalize(filename)) !== HEAD) return
        const from = arriving ?? project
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

  /** The project with the edits that it is going to have in a moment: the page asks for the files of an update as soon as they are on the disk, and hooks of the project may take their time after that. */
  let arriving = null
  /** Shows the page anew when files that the site gives out as they are have become others: Vite says nothing about them. */
  let renew = () => {}
  /** The file that an import means, when it so far exists only in drafts. */
  const createdAt = (plain, importer) => {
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
  const draftedAt = (file) => `${config.base}${encodeURI(file)}?v=${project.drawing(file).slice(0, 8)}`

  /** The server the page takes its data from, if one is chosen. */
  const dataSource = () => options.data?.find((d) => d.url === sessions.data.url)

  const writeClasses = () => {
    fs.mkdirSync(path.dirname(classFile), { recursive: true })
    if (!fs.existsSync(touchFile)) fs.writeFileSync(touchFile, '')
    const next = project.draftClasses().join('\n')
    if (fs.existsSync(classFile) && fs.readFileSync(classFile, 'utf8') === next) return false
    fs.writeFileSync(classFile, next)
    return true
  }

  function serve(server) {
    const repo = git(config.root)
    /** Something that nobody waits for has failed. */
    const report = (error) => config.logger.error(`[tasweer] ${error.stack}`)
    const written = new Set()
    const listeners = new Set()
    const tell = (event, data = {}) => {
      for (const res of listeners) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }
    const pictures = new Pictures(config.root)
    /** Pictures of the site that some set of edits still needs, or would after a step back. */
    const needed = () => {
      const steps = [...sessions.list, ...(undoable?.sets ?? [])].flatMap((s) => [s, ...s.past, ...s.future])
      const talks = sessions.list.flatMap((s) => s.tasks).flatMap((t) => t.turns)
      const all = [
        ...steps.flatMap(({ edits, files = {} }) => [...edits, ...edits.map((e) => e.picture?.whole), ...Object.values(files).flatMap(({ before, after }) => [before, after])]),
        ...talks.flatMap(({ originals = {}, assets = [] }) => [...Object.values(originals), ...assets]),
        ...project.trial.values(),
      ]
      return new Set(all.map((one) => one?.kept).filter(Boolean))
    }
    const sweep = () => {
      pictures.sweep(sessions.list.flatMap((s) => s.tasks))
      project.assets.sweep(needed())
    }
    const working = (task) => ['running', 'waiting'].includes(task.status)
    const sessionOf = (task) => sessions.list.find((s) => s.tasks.includes(task))
    /** The project with the edits that a task belongs to: by now another set may be open. */
    const projectOf = (task) => {
      const session = sessionOf(task)
      if (!session || session === sessions.current) return project
      const other = project.as(session)
      other.follow(other.scan().mods)
      return other
    }
    /** Where the changes that came from a message are now. */
    const placeOf = (task, i) => {
      // An answer that an older version has put on the page is known only by its edits.
      if (projectOf(task).edits.some((e) => e.pair === pairOf(task, i))) return 'page'
      if (!task.turns[i] || !didChange(task.turns[i])) return null
      return task.turns[i].applied ? 'files' : 'off'
    }
    const taskOf = (id) => {
      const task = sessions.current?.tasks.find((t) => t.id === id)
      if (!task) throw new EditError('Задача не найдена.')
      return task
    }
    const variantsOf = (group) => sessions.list.flatMap((s) => s.tasks).filter((t) => group && t.group === group)
    const pairsOf = (task) => task.turns.map((_, i) => pairOf(task, i))
    const tried = (task) => project.edits.some((e) => pairsOf(task).includes(e.pair))
    /** What the element is in the code that Claude will see. */
    const locate = (id, from = project) => {
      const file = id.replace(/:[^:]+:\d+$/, '')
      const mod = from.isModule(file) && from.live(from.read(file))
      const element = mod && mod.elements.get(id)
      if (!element) return null
      const plain = from.drafted().find((d) => d.file === file)?.code ?? mod.code
      const code = unmarked(mod.code.slice(element.node.start, element.node.end))
      // Imports dropped on the way out shift the lines Claude will see.
      const place = plain.indexOf(code)
      return { file, line: place < 0 ? element.line : plain.slice(0, place).split('\n').length, code: code.slice(0, 4000) }
    }
    /** What Claude starts from. For a variant it is the page as it was, not another variant that is being tried on. */
    const baseOf = (task) => {
      const from = projectOf(task)
      const pairs = variantsOf(task.group).flatMap(pairsOf)
      return pairs.length ? from.as({ ...from.state(), edits: from.edits.filter((e) => !pairs.includes(e.pair)) }) : from
    }
    /** Files behind the pictures of a talk, and where they are going to be if Claude puts them on the site. */
    const places = new WeakMap()
    const filesFor = async (task) => {
      const from = baseOf(task)
      const images = new Images(from)
      const about = { from: task.file ?? '', owner: task.element && from.find(task.element).element?.owner }
      const given = []
      places.set(task, given)
      for (const [shown, { kept, name, width, height }] of task.turns.flatMap((t) => Object.entries(t.originals ?? {}))) {
        if (!project.assets.has(kept)) continue
        const { file, fresh } = await images.place({ kept, name }, about)
        given.push({ shown, name, kept, file, fresh, address: images.isShared(file) ? images.addressOf(file) : null, width, height })
      }
      return given
    }
    project.promised = () => sessions.list.flatMap((s) => s.tasks).flatMap((t) => [...((working(t) && places.get(t)) || []).filter((g) => g.fresh), ...t.turns.flatMap((turn) => turn.assets ?? [])])
    // One after another: two talks must not be told the same name.
    let placing = Promise.resolve()
    const tasks = new Tasks({
      root: config.root,
      picture: (name) => pictures.file(name),
      assets: project.assets,
      uiDir: () => project.uiDir,
      platform: project.vue ? 'Vue' : 'React',
      drafted: (task) => baseOf(task).drafted(),
      waiting: (task) => baseOf(task).edits.filter((e) => e.type === 'asset'),
      given: (task) => (placing = placing.catch(() => {}).then(() => filesFor(task))),
      locate: (task) => task.element && locate(task.element, baseOf(task)),
      place: placeOf,
      others: (task) =>
        (sessionOf(task)?.tasks ?? [])
          .filter((t) => t !== task && (!t.group || t.group !== task.group) && answered(t) >= 0)
          .slice(0, 5)
          .reverse()
          .map((t) => ({ label: t.label, text: t.turns[answered(t)].text, answer: t.turns[answered(t)].answer })),
      heard,
      finished: (task) => (queue = queue.then(() => settle(task)).catch(report)),
      changed() {
        sessions.save()
        tell('message')
      },
    })
    /** Words come many times a second, and nobody reads that fast. */
    const quiet = new Map()
    const often = (event, id, news, still) => {
      if (quiet.has(id)) return void Object.assign(quiet.get(id), news)
      quiet.set(id, {})
      tell(event, { id, ...news })
      setTimeout(() => {
        const next = quiet.get(id)
        quiet.delete(id)
        if (Object.keys(next).length && still()) tell(event, { id, ...next })
      }, 100)
    }
    function heard(task, words) {
      often('talk', task.id, { step: task.step, ...(words !== null && { words }) }, () => working(task))
    }
    const heardStep = (session, step, line) => often('talk', `${session}/${step}`, { step: line }, () => deliveries.has(session))
    /** Edits of a message go to the drafts, where they show on the page and wait for "apply" as always. Pictures come with the code that names them. */
    const putOn = (task, i, where = project) => {
      const { text, patches, assets = [] } = task.turns[i]
      const [pair, name] = [pairOf(task, i), task.group ? `${task.turns[0].text} Вариант ${task.variant}` : text]
      if (assets.some(({ file, kept }) => where.exists(file) && !isSame(fs.readFileSync(path.join(config.root, file)), kept))) throw new EditError('Под этим именем в проекте уже лежит другая картинка. Поручите это ещё раз.')
      const done = where.stagePatches(patches, pair, name)
      for (const { file, kept } of assets) where.bring({ file, kept, pair, name: patches.length ? null : name })
      return { ...done, files: [...done.files, ...assets.map((a) => a.file)] }
    }
    /** Pictures of a message: what Claude looks at, and the files behind them, for the case that they are meant for the site itself. */
    const attach = (list = []) => {
      const names = pictures.keep(list.map(({ data }) => data))
      const known = names.flatMap((shown, i) => (project.assets.has(list[i].kept ?? '') ? [[shown, list[i]]] : []))
      return { pictures: names, originals: Object.fromEntries(known.map(([shown, { kept, name, width, height }]) => [shown, { kept, name, width, height }])) }
    }
    /** Groups in which the person has already looked for themselves. */
    const compared = new Set()
    const wear = (task) => {
      const before = project.edits
      try {
        const files = takeOff(task.group)
        return [...new Set([...files, ...putOn(task, answered(task)).files])]
      } catch (error) {
        project.edits = before
        throw error
      }
    }
    /** New edits remember the page that they were made on. */
    const signed = async (where, page, run) => {
      const known = new Set(where.edits.map((e) => e.uid))
      const result = await run()
      for (const e of where.edits) if (page && !known.has(e.uid)) e.page = page
      return result
    }
    /** What Claude has done goes to the page at once: it is a draft, and one press takes it back. */
    async function settle(task) {
      const session = sessionOf(task)
      if (!session || task.status !== 'review') return
      if (task.group) {
        // Of several variants the first one that is ready shows itself.
        const on = variantsOf(task.group).find(tried)
        if (session === sessions.current && (on === task || (!on && !compared.has(task.group)))) await change(() => wear(task), undefined, task.where?.page)
        return
      }
      const i = answered(task)
      try {
        if (session === sessions.current) {
          if (unchanged(task.turns[i])) sessions.entitle(task.turns[i].text)
          await change(() => putOn(task, i), undefined, task.where?.page)
        } else {
          const other = projectOf(task)
          await other.track(() => signed(other, task.where?.page, () => putOn(task, i, other)))
          Object.assign(session, other.state(), { updated: new Date().toISOString() })
        }
        task.status = 'done'
        const waiting = deliveries.get(session.id)
        if (waiting?.fixing === task.id && session === sessions.current && waiting.print !== printOf()) await deliver(waiting.auto)
      } catch (error) {
        if (!(error instanceof EditError)) throw error
        // The message stays without an answer, so it can be asked again.
        Object.assign(task.turns[i], { answer: '', patches: [], assets: [] })
        Object.assign(task, { status: 'failed', claude: null, problem: 'Пока Claude работал, это место в коде изменилось, и правка к нему уже не подходит. Повторите, и он сделает то же на новом коде.' })
      }
    }
    /** Takes a tried variant off the page. Returns the files that change. */
    const takeOff = (group) =>
      variantsOf(group).flatMap((task) => {
        const edits = project.edits.filter((e) => pairsOf(task).includes(e.pair))
        return edits.length ? project.unstage(edits[0].uid) : []
      })
    /** The variant on the page is the chosen one, and the others are not needed any more. */
    const keep = (group) => {
      const chosen = variantsOf(group).find(tried)
      if (!chosen) return null
      for (const task of variantsOf(group)) if (task !== chosen) tasks.stop(task)
      sessions.current.tasks = sessions.current.tasks.filter((t) => t === chosen || t.group !== group)
      Object.assign(chosen, { status: 'done', group: null })
      sweep()
      return chosen
    }
    /** Edits leave the drafts when they are written to the files, and come back when that is undone. */
    const follow = (before) => {
      const has = (edits, pair) => edits.some((e) => e.pair === pair)
      for (const task of sessions.current?.tasks ?? []) {
        task.turns.forEach((turn, i) => {
          const was = has(before, pairOf(task, i))
          if (was !== has(project.edits, pairOf(task, i))) turn.applied = was
        })
      }
    }
    /** Claude is asked for the words of other languages. `problem` tells why it did not work out the last time. */
    let translation = { busy: false, problem: '' }
    const closing = new AbortController()
    async function translateRest() {
      const session = sessions.current
      const asked = project.behind()
      if (translation.busy || !asked.length) return
      translation = { busy: true, problem: '' }
      let problem = ''
      try {
        const said = await translate(asked, closing.signal)
        const put = queue.then(() => session === sessions.current && change(() => project.stageTranslations(asked, said)))
        queue = put.catch(() => {})
        await put
        if (said.some((words, i) => asked[i].left.some(({ as }) => !words[as]))) problem = 'Claude перевёл не все фразы. Попробуйте ещё раз или впишите остальные сами.'
      } catch (error) {
        problem = error.message
      }
      translation = { busy: false, problem }
      tell('message')
    }
    /** Edits on their way to a review, by the set they come from. */
    const deliveries = new Map()
    /** Whether a written file holds more than Tasweer has put there: with all of that taken back it is not the one of the last commit. */
    const isMixed = async (file, head) => {
      let text = project.disk(file)
      for (const { files } of project.past.toReversed()) {
        if (text === null || text === head) break
        const step = files?.[file]
        if (step) text = text === step.after ? step.before : ((step.before === null ? null : await repo.merge(text, step.after, step.before)) ?? text)
      }
      return text !== head
    }
    /** The edits as files: what is written and not in a commit yet, and the drafts over it. */
    const outgoing = async () => {
      const files = new Map()
      const at = (file) => repo.at('HEAD', file)
      for (const file of written) {
        if (!project.exists(file)) continue
        if (isPicture(file)) {
          const [mine, head] = [project.raw(file), await repo.bytes('HEAD', file)]
          files.set(file, { file, mine, base: head, head, disk: mine, mixed: false })
          continue
        }
        const head = await at(file)
        files.set(file, { file, mine: project.disk(file), base: head, head, disk: project.disk(file), mixed: await isMixed(file, head) })
      }
      for (const { file, before, after, kept } of await project.output()) {
        const head = await (kept ? repo.bytes('HEAD', file) : at(file))
        const base = written.has(file) ? head : before
        if (after !== base) files.set(file, { ...files.get(file), file, mine: after, base, head, disk: before })
      }
      return [...files.values()]
    }
    const printOf = () => fingerprint(project.edits) + [...written]
    async function deliver(auto) {
      const session = sessions.current
      if (!session) throw new EditError('Отправлять пока нечего.')
      const files = await outgoing()
      const { edits } = await project.model()
      const last = deliveries.get(session.id)
      // What is on its way to the server is not called back.
      if (last?.status === 'sending') return
      last?.stop()
      const delivery = new Delivery({
        repo,
        session,
        checks: options.checks,
        off: sessions.off,
        requests: session.tasks.flatMap((t) => t.turns.filter((_, i) => ['page', 'files'].includes(placeOf(t, i))).map((turn) => `${t.label}: ${turn.text}`)),
        files,
        waiting: edits.filter((e) => e.stale).map((e) => e.file),
        typed: last?.typed,
        changed: () => tell('message'),
        heard: (step, line) => heardStep(session.id, step, line),
        // What is not an edit goes only when the person has seen that it does.
        ready: () => delivery.auto && delivery.passed && !delivery.mixed.length && !delivery.extra && dispatch(session, delivery).catch(report),
        same() {
          if (deliveries.get(session.id) === delivery) deliveries.delete(session.id)
          Object.assign(session.sent, { marks: delivery.marks, edits: delivery.edits })
          sessions.save()
          tell('message')
        },
      })
      Object.assign(delivery, { auto, print: printOf(), edits: fingerprint(project.edits), marks: Object.fromEntries([...writtenIn(project.past), ...edits.filter((e) => !e.stale)].map((e) => [e.uid, e.v ?? 0])) })
      deliveries.set(session.id, delivery)
      delivery.start().catch(report)
    }
    const delivering = () => {
      const delivery = deliveries.get(sessions.current?.id)
      if (!delivery) throw new EditError('Эта отправка уже закончена.')
      return delivery
    }
    /** What the panel needs to know about the way of the open set to a review. */
    const plainDelivery = () => {
      const { current } = sessions
      const delivery = current && deliveries.get(current.id)
      if (!delivery || delivery.status === 'stopped') return null
      // Claude may also answer that there is nothing to change.
      const fixing = current.tasks.some((task) => task.id === delivery.fixing && (working(task) || task.status === 'review'))
      return { ...delivery.plain(), id: current.id, auto: delivery.auto, outdated: delivery.print !== printOf(), fixing }
    }
    /** The edits leave this computer. The person has said so. */
    async function dispatch(session, delivery, anyway) {
      const sent = await delivery.send(anyway)
      if (!sent) return
      if (deliveries.get(session.id) === delivery) deliveries.delete(session.id)
      const { sent: last } = session
      // What is in the branch of a task already is not among the edits any more, but its request still has it.
      const more = sent.task && last?.branch === sent.branch && !last.merged ? last.marks : {}
      session.sent = { ...sent, marks: { ...more, ...delivery.marks }, edits: delivery.edits }
      sessions.save()
      queue = queue.then(async () => {
        // In the branch of a task the folder gets the commit too: the person goes on from there.
        if (delivery.task && delivery.task === (await repo.status()).branch) await update({}, sent.branch).then(({ dependencies }) => (news.dependencies ||= dependencies))
        await accept()
        await stand(true)
      }).catch(report)
      await queue
      tell('message')
    }
    /** A picture is what is in it, and any other file is its text. */
    const wordsFor = (file, bytes) => (isPicture(file) ? bytes : (bytes?.toString() ?? null))
    /** What the person keeps when they say nothing: their own, and of two new things both. */
    const usual = (d) => (isHarmless(d) ? 'both' : 'mine')
    const isOpen = (d) => !d.side && !isHarmless(d)
    /** A file by its path from the project, or null when it belongs to another part of the repository. */
    const insideOf = (prefix) => (file) => (file.startsWith(prefix) ? file.slice(prefix.length) : null)
    /** Names of files by their paths from the project. Those that have come into it, or have left it, are not among them. */
    const namesIn = (inside, names) => new Map([...names].map(([old, file]) => [inside(old), inside(file)]).filter((pair) => !pair.includes(null)))
    /** Reads versions of files. While the person chooses it is always the same ones, and what has been made of them is kept with them. */
    const reader = () => choice?.look.read ?? recent(parseModule, { room: 1_500_000, pause: null })
    /** Where the new code comes from: another branch of the server, or the one that the folder's follows. */
    const thereOf = async (from) => {
      const { upstream } = await repo.status()
      return from ? `${await repo.serverOf(upstream)}/${from}` : upstream
    }
    /**
     * What an update would make of the folder and of the edits. Nothing changes yet. `from` is another branch of the server than the one that the folder's follows.
     * @returns null when there is nothing new, or a look at the outcome with these answers of the person. Any number of looks costs git nothing, and only the last one has to tell what becomes of the edits
     */
    const foresee = async (from) => {
      const other = from ? await thereOf(from) : undefined
      if (other && !(await repo.ref(`refs/remotes/${other}`))) throw new EditError(`Ветки ${from} на сервере нет.`)
      const { prefix } = await repo.place()
      const inside = insideOf(prefix)
      const aliasesOf = (names, takes) => project.aliases(namesIn(inside, names), takes.filter(([file]) => inside(file) !== null).map(([file, sources]) => [inside(file), sources]))
      // The sent sets are known to the update: their files on the disk are not a second version of the same thing.
      const ground = await repo.ground(sessions.list.flatMap((s) => (s.sent && !s.sent.taken ? s.sent : [])), other, aliasesOf)
      if (!ground) return null
      const { sent } = sessions.current ?? {}
      const isBack = Boolean(sent && !sent.taken) && (sent.merged || sent.task || (await repo.holds(`refs/remotes/${sent.server}/${sent.target}`, sent))) && (await repo.holds(ground.tree, sent))
      const isTheSame = (e) => isBack && sent.marks[e.uid] === (e.v ?? 0)
      const nameOf = (file) => prefix + file
      /** Files that others have called otherwise. Until the update they have their old names here, on the disk and on the page. */
      const moved = await project.moved(namesIn(inside, ground.moved.names))
      const now = (file) => moved?.was.get(file) ?? file
      const then = (file) => moved?.names.get(file) ?? file
      /** Files as they were sent. */
      const sentAs = new Map()
      const asSent = async (file) => {
        if (!sentAs.has(file)) sentAs.set(file, wordsFor(file, await repo.bytes(sent.commit, now(file))))
        const text = sentAs.get(file)
        return moved && typeof text === 'string' ? codeAt(text, now(file), file, moved) : text
      }
      const read = reader()
      const told = new Map()
      /** Who has made what the disputes are about. That does not change while the person chooses, so git is asked once about each of them. */
      const authors = async (disputes) => {
        const fresh = disputes.filter((d) => !told.has(d.key))
        const found = fresh.length ? await repo.authorsOf(fresh, ground.head, ground.tip, ground.moved).catch(() => new Map()) : null
        for (const { key } of fresh) told.set(key, found.get(key) ?? null)
        return told
      }
      const look = async (pick, isLast = false) => {
        const plan = await repo.plan(ground, { pick, shape: (file, before, after) => (inside(file) === null ? after : project.formatted(inside(file), before, after)) })
        const after = async (file) => wordsFor(file, await plan.after(prefix + file))
        const edited = [...new Set(project.edits.map((e) => then(e.file)))].filter((file) => plan.files.includes(prefix + file))
        const files = new Map(await Promise.all(edited.map(async (file) => [file, await after(file)])))
        // What the person has sent is no version of somebody else: whatever they have made of it since then stays.
        const before = new Map((await Promise.all((isBack ? edited : []).map(async (file) => [file, await asSent(file)]))).filter(([, text]) => text !== null))
        const how = { isBack: isTheSame, nameOf, moved, read }
        const own = new Set(project.forecast(before, { ...how, pick: () => undefined, isLook: true }).disputes.map((d) => d.key))
        const drafts = project.forecast(files, { ...how, pick: (key) => (own.has(key) ? 'mine' : pick(key)), isLook: !isLast })
        // One place is one question, however many versions of their own the person has there. They see the last one.
        const disputes = [...plan.disputes]
        for (const d of drafts.disputes.filter((d) => !own.has(d.key)).map((d) => ({ ...d, file: prefix + d.file }))) {
          const same = disputes.findIndex((o) => o.file === d.file && o.key === d.key)
          same < 0 ? disputes.push(d) : disputes.splice(same, 1, d)
        }
        return {
          plan,
          drafts,
          disputes,
          moved,
          inside: (file) => (inside(file) === null ? null : now(inside(file))),
          async textOf(file) {
            const next = then(file)
            const text = drafts.texts.has(next) ? drafts.texts.get(next) : await after(next)
            return next !== file && typeof text === 'string' ? codeAt(text, next, file, backwards(moved)) : text
          },
          authors,
        }
      }
      return Object.assign(look, { read })
    }
    /** The same for edits that wait because the code has other things in their places by now. */
    const reconsider = async () => {
      const { prefix } = await repo.place().catch(() => ({ prefix: '' }))
      const read = reader()
      const look = async (pick, isLast = false) => {
        const drafts = project.decide({ pick, nameOf: (file) => prefix + file, isLook: !isLast, read })
        return { drafts, disputes: drafts.disputes.map((d) => ({ ...d, file: prefix + d.file })), inside: insideOf(prefix), textOf: async (file) => drafts.texts.get(file), authors: async () => new Map() }
      }
      return Object.assign(look, { read })
    }
    /** What there is to decide about: whose version the page has there now, and how to see the outcome. */
    const MATTERS = { update: { now: 'mine', begin: foresee }, edits: { now: 'theirs', begin: reconsider } }
    /**
     * What the person is choosing between right now, and what they have said so far.
     * @type {{ about: 'update' | 'edits', from: string | null, look: Function, answers: Record<string, 'mine' | 'theirs' | 'both'>, bytes: Map<string, { mine: Buffer | null, theirs: Buffer | null } | undefined>, disputes: object[] } | null}
     */
    let choice = null
    /**
     * Every question gets an answer: the one the person has given, or the usual one. The page shows what comes of them, and nothing else changes.
     * `known` is a look at the outcome that is there already, and `from` the branch that an update is from when the folder's does not follow it.
     */
    const weigh = async (about, choices = {}, known = null, from = null) => {
      const { now, begin } = MATTERS[about]
      const answers = {}
      const asked = new Map()
      const look = known ?? (await begin(from))
      let found = null
      // One answer may bring up another question. A question is told as it stands without an answer: with one, the edits over that place have nothing left to argue with.
      for (let i = 0; look && i < 5; i++) {
        found = await look((key) => answers[key])
        const open = found.disputes.filter((d) => !d.side)
        if (!open.length) break
        for (const d of open) {
          asked.set(d.key, d)
          answers[d.key] = choices[d.key] ?? usual(d)
        }
      }
      const disputes = (found?.disputes ?? []).map((d) => ({ ...asked.get(d.key), side: d.side }))
      const files = [...new Set(disputes.flatMap((d) => (d.texts.theirs === null && d.texts.mine === null && !isPicture(d.file) ? [] : (found.inside(d.file) ?? []))))]
      const before = files.length ? await look(() => now) : null
      const versions = new Map()
      for (const file of files) versions.set(file, { from: await before.textOf(file), to: await found.textOf(file) })
      const { files: changed, unseen } = await project.tryOn(versions)
      await refresh(changed)
      renew(changed)
      /** Other parts of the repository are read from the disk only. */
      const isUnseen = ({ file, side }) => (found.inside(file) === null ? side !== now : unseen.includes(found.inside(file)))
      choice = disputes.length ? { about, from, look, answers: { ...choices, ...answers }, bytes: new Map(disputes.map((d) => [d.key, d.bytes])), disputes: plainDisputes(disputes, (file) => shownIn(found.inside(file)), await found.authors(disputes), isUnseen, project.speaker()) } : null
    }
    /** The choice is made or put off: nothing is tried on any more. Returns the files that the page showed so. */
    const lookAway = () => {
      const files = [...project.trial.keys()]
      project.trial = new Map()
      choice = null
      return files
    }
    const reweigh = (choices) => choice && weigh(choice.about, { ...choice.answers, ...choices }, choice.look, choice.from)
    /** What the person edits meanwhile is their version from now on, and the one that they want to see. */
    const edited = async () => {
      const mine = () => new Map(choice?.disputes.map((d) => [d.key, JSON.stringify([d.changes?.mine ?? d.mine, choice.bytes.get(d.key)?.mine && digest(choice.bytes.get(d.key).mine)])]))
      const before = mine()
      await reweigh()
      const other = [...mine()].filter(([key, now]) => before.has(key) && before.get(key) !== now && choice.answers[key] === 'theirs')
      if (other.length) await reweigh(Object.fromEntries(other.map(([key]) => [key, 'mine'])))
    }
    /** All that is remembered of files goes along with them when they are called otherwise. */
    const goAlong = (moved) => {
      const names = (files) => files.map((file) => placeAt(file, moved))
      Object.assign(project, editsAt(project.state(), moved, hash))
      const known = names([...written])
      written.clear()
      for (const file of known) written.add(file)
      for (const session of sessions.list) {
        Object.assign(session, session === sessions.current ? { ...project.state(), written: known } : { ...editsAt(session, moved, hash), ...(session.written && { written: names(session.written) }) })
        for (const task of session.tasks) talkGoesTo(task, moved)
      }
    }
    const sought = new Map()
    /** Another version may come past Tasweer, from a terminal or a code editor. Where a file of the edits is gone from its place, git may know what it is called now. */
    const seek = async () => {
      const lost = project.lost()
      const head = lost.length ? await repo.ref('HEAD') : null
      if (!head) return
      const { prefix } = await repo.place()
      const names = new Map()
      for (const file of lost) {
        const key = `${head} ${file}`
        if (!sought.has(key)) sought.set(key, await repo.nameNow(prefix + file))
        const next = sought.get(key) && insideOf(prefix)(sought.get(key))
        if (next && isCalledSo(config.root, next)) names.set(file, next)
      }
      const moved = names.size ? await project.moved(names) : null
      if (!moved) return
      goAlong(moved)
      await refresh([...moved.names.values()])
    }
    /** Other files come into the folder, and the page sees them with these edits from the start. */
    const bring = async (next, run) => {
      arriving = Object.assign(project.as(next), { showOriginal: project.showOriginal })
      try {
        return await run()
      } finally {
        arriving = null
      }
    }
    /** What it takes to undo the last update, for as long as nothing else has been done. */
    let undoable = null
    const printNow = () => JSON.stringify([sessions.current?.id, project.edits])
    const KEPT = ['edits', 'sources', 'past', 'future', 'written', 'sent', 'applied']
    /** Brings the branch up to date. As long as there is something to ask about, nothing changes at all: `ask` is the look that has shown it. */
    const update = async (choices = {}, from) => {
      const look = await foresee(from)
      if (!look) return { clash: [], dependencies: false }
      const pick = (key) => choices[key]
      const { plan: { clash }, disputes } = await look(pick)
      if (clash.length || disputes.some(isOpen)) return { clash, dependencies: false, ask: clash.length ? null : look }
      const { plan, drafts, moved } = await look(pick, true)
      const { edits, sources } = project
      if (sessions.current) Object.assign(sessions.current, project.state(), { written: [...written] })
      const before = { sets: structuredClone(sessions.list.map((s) => ({ id: s.id, ...Object.fromEntries(KEPT.map((name) => [name, s[name]])) }))), dependencies: news.dependencies }
      const tried = lookAway()
      const point = await bring({ ...project.state(), edits: drafts.edits, sources: { ...sources, ...drafts.sources } }, () => repo.carryOut(plan))
      // The page may have read the new files already and moved the edits as far as they go without answers.
      Object.assign(project, { edits, sources })
      if (moved) goAlong(moved)
      const put = () => void Object.assign(project, { edits: drafts.edits, sources: { ...project.sources, ...drafts.sources } })
      // Edits that only stand on other lines now are nothing to undo.
      if (drafts.disputes.length || drafts.edits.length !== edits.length) await project.track(put)
      else put()
      follow(edits.filter((e) => !drafts.refused.has(e)))
      await refresh([...new Set([...tried, ...drafts.texts.keys()])])
      undoable = { point, moved, ...before }
      return { clash: [], dependencies: plan.dependencies }
    }
    /** What the page has made of a file: its blocks, or its phrases. */
    const shownIn = (file) => {
      if (file === null) return { live: null, words: null }
      const mod = project.isModule(file) && project.exists(file) ? project.readOrNull(file) : null
      const all = mod ? null : project.phrases()
      const words = (way) => {
        for (const { key, layers } of all.phrases) for (const [locale, places] of Object.entries(layers)) if (places.some((at) => at.file === file && at.path.join('\n') === way.slice(-at.path.length).join('\n'))) return { key, locale }
        return null
      }
      return { live: mod && project.tried(mod), words: all?.files.has(file) ? words : null }
    }
    /**
     * What an open request needs when no server can merge it any more: an update of the folder, or only to be sent once more.
     * Others go on in both branches, so with every look at the server it may be something else.
     */
    const needsOf = async ({ server, branch, target, task, seen, needs }) => {
      const [last, fresh] = await Promise.all([branch, target].map((name) => repo.ref(`refs/remotes/${server}/${name}`)))
      if (!last || !fresh) return { needs: null }
      const now = `${last} ${fresh}`
      const isFine = seen === now ? !needs : await repo.goTogether(last, fresh).catch(() => true)
      return { seen: now, needs: isFine ? null : (await repo.isIn(fresh, task ? `refs/heads/${branch}` : 'HEAD')) ? 'sending' : 'update' }
    }
    /** Edits that came back with the code of the branch are not edits any more. */
    async function accept() {
      for (const session of sessions.list) {
        const { sent } = session
        if (!sent || (sent.taken && (sent.merged || !sent.task))) continue
        sent.merged ||= await repo.holds(`refs/remotes/${sent.server}/${sent.target}`, sent)
        Object.assign(sent, sent.merged ? { needs: null } : await needsOf(sent))
        // On the branch that was sent the folder has them too, but only for as long as the person looks at it.
        if (sent.taken || !(sent.merged || sent.task) || !(await repo.holds('HEAD', sent))) continue
        sent.taken = true
        const own = session === sessions.current ? project : session
        const left = own.edits.filter((e) => sent.marks[e.uid] !== (e.v ?? 0))
        const gone = own.edits.filter((e) => !left.includes(e))
        const before = own.edits
        own.edits = left
        session.applied += gone.length
        if (own !== project) continue
        follow(before)
        await reopen()
        await refresh([...new Set(gone.map((e) => e.file))])
      }
      sessions.save()
    }
    const reopen = async () => {
      const files = sessions.current?.written ?? []
      written.clear()
      for (const file of files) written.add(file)
      // Files committed meanwhile by hand are no longer ours to commit. Whoever asks before git has answered hears of them all.
      const dirty = await repo.dirty(files).catch(() => files)
      for (const file of files) if (!dirty.includes(file)) written.delete(file)
    }
    sweepCopies(repo)
    project.assets.sweep(needed())
    server.httpServer?.once('close', () => (closing.abort(), deliveries.forEach((d) => d.stop())))
    /**
     * How much there is new on the server: in the branch itself, and when that is somebody's task, in the one that it is for. While it follows that one, both are the same.
     * What only joins others is still something to bring. An update that is `stuck` was begun past Tasweer: `here` tells whether it can be finished here, and `from` what it brings when that is another branch.
     */
    const newsFor = async ({ branch, upstream, behind }) => {
      const server = branch && (await repo.serverOf(upstream))
      const { base, fresh, ahead, over } = server ? await repo.standing(branch, server, upstream) : {}
      const other = base && upstream !== `${server}/${base}` ? `${server}/${base}` : null
      const stuck = await repo.stuck([upstream, other])
      return { fresh: behind && Math.max(1, fresh), base: other && { name: base, fresh: ahead, over }, stuck: stuck && { here: Boolean(stuck.by), from: stuck.by && stuck.by === other ? base : null } }
    }
    /**
     * Where the branch stands. git takes longer to answer than all the rest of an edit, so what it said last
     * will do, and when it says something new the editor asks again.
     */
    let stands = null
    let asking = null
    const stand = async (fresh = false) => {
      if (fresh) {
        await asking
        stands = null
      }
      asking ??= repo.status().then(async (now) => {
        const next = { ...now, ...(await newsFor(now).catch(() => ({ fresh: now.behind, base: null, stuck: null }))) }
        const other = stands && JSON.stringify(stands) !== JSON.stringify(next)
        stands = next
        asking = null
        if (other) tell('message')
      })
      return stands ?? asking.then(() => stands)
    }
    /** What the last look at the server of the repository gave, `why` it did not work out and what git has `said` to that, and whether an update brought other dependencies. */
    const news = { checking: false, failed: null, dependencies: false, server: false }
    /** Without a server there is nobody to send edits to. */
    const knowServer = () => repo.serverOf().then((name) => (news.server = Boolean(name)), () => {})
    knowServer()
    let looked = 0
    const look = async () => {
      if (news.checking || Date.now() - looked < 15_000) return
      looked = Date.now()
      news.checking = true
      // A request may be taken, or lose its way, while the branch of the folder stands where it stood.
      const told = async () => JSON.stringify([await stand(true), news.failed, sessions.list.map(({ sent }) => sent && [sent.merged, sent.needs])])
      const before = await told()
      await knowServer()
      try {
        await repo.fetch()
        news.failed = null
      } catch (error) {
        const said = (error.stderr || error.message).trim()
        news.failed = { why: whyNot(error.killed ? 'timeout' : said) ?? said.split('\n').at(-1), said }
      }
      news.checking = false
      await (queue = queue.then(accept).catch(() => {}))
      if ((await told()) !== before) tell('message')
    }
    /** Moves the folder to other commits. Edits follow their lines when the page reads the files again. */
    const move = async (what, run) => {
      try {
        const { clash, dependencies, ask } = await run()
        news.dependencies ||= dependencies
        if (!clash.length && !ask) {
          await seek()
          await reopen()
          await accept()
          if (undoable) undoable.print ??= printNow()
          // Why something could not be sent is another matter by now, and what was typed for it stays.
          const last = deliveries.get(sessions.current?.id)
          if (last?.status === 'failed') last.stop()
        }
        await stand(true)
        const next = await state()
        sessions.save()
        return { ...next, clash }
      } catch (error) {
        throw new EditError(`${what} ${(error.stderr || error.message).trim()}`)
      }
    }
    /** Without answers nothing is decided yet, and those given before are kept. `from` is another branch of the server, one that the folder's does not follow. */
    const bringUp = (answers, from = null) => {
      const known = answers ?? (choice?.about === 'update' && choice.from === from ? choice.answers : {})
      return move('Обновить не получилось.', async () => {
        // The same may have been begun in a terminal, and has stopped where Tasweer asks.
        if (!answers) await repo.setAside(await thereOf(from))
        try {
          const done = await update(answers, from)
          if (done.ask) await weigh('update', known, done.ask, from)
          return done
        } catch (error) {
          // Nobody should have to choose twice.
          if (answers) await weigh('update', answers, null, from).catch(() => {})
          throw error
        }
      })
    }
    const delta = new Delta()
    let address = null
    // Local addresses always work. Any other one has to be listed in tasweer.json.
    const urls = (options.urls ?? []).filter((u) => u.mode === 'code').map((u) => new URL(u.url).host)
    const allowed = (host) => /^(localhost|[\w-]+\.localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || urls.includes(host)
    // Requests change shared drafts, so they run one after another.
    const before = servers.get(config.root)
    const now = { writing: null, queue: () => queue }
    let queue = reopen()
    if (before) {
      const listening = new Promise((done) => (server.httpServer ? server.httpServer.once('listening', done) : done()))
      queue = listening.then(before.queue).then(() => {
        sessions = new Sessions(config.root)
        project.load(sessions.current)
        return reopen()
      })
    }
    servers.set(config.root, now)

    /** Pictures that the page has got by an address that does not tell one version from another, by what was in them. */
    const given = new Map()
    /** Under a name that it knows the page would go on with the old one. */
    const isOld = (file) => {
      const bytes = given.has(file) ? project.bytes(file) : null
      return bytes !== null && digest(bytes) !== given.get(file)
    }
    const refresh = async (files, alive = true) => {
      const env = clientOf(server)
      const said = alive ? phrases.tell(files) : new Set()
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
        if (isPicture(rel)) whole ||= isOld(rel) && ![...(mods ?? [])].some((mod) => mod.id && !isIdle(mod))
        else if (config.publicDir && file.startsWith(config.publicDir + path.sep) && !said.has(rel)) whole = true
      }
      if (whole) server.ws.send({ type: 'full-reload' })
    }
    renew = (files) => {
      const isOther = (file) => {
        const bytes = project.bytes(file)
        return bytes === null || digest(bytes) !== given.get(file)
      }
      // Phrases find their own way to the page.
      const isGiven = (file) => config.publicDir && path.join(config.root, file).startsWith(config.publicDir + path.sep) && !mayHold(file)
      if (files.some((file) => isGiven(file) && isOther(file))) server.ws.send({ type: 'full-reload' })
    }
    project.loaded = () => [...clientOf(server).moduleGraph.fileToModulesMap].flatMap(([file, mods]) => (isProse(file) && [...mods].some((mod) => mod.id) ? project.rel(path.normalize(file)) : []))
    // What the page cannot change by itself it gets in the usual way.
    server.ws.on(LOST, ({ id }) => refresh(phrases.lost(id), false))
    const state = async () => {
      await seek()
      const model = await project.model()
      const { current } = sessions
      if (current) Object.assign(current, project.state(), { written: [...written] })
      return {
        ...model,
        git: { ...(await stand()), ...news, back: Boolean(undoable?.print) && undoable.print === printNow() },
        written: [...written],
        told: project.told(written),
        session: current?.id ?? null,
        sessions: sessions.summary(),
        tasks: (current?.tasks ?? []).map((task) => plainTask(task, (i) => placeOf(task, i))),
        delivery: plainDelivery(),
        choice: choice && { about: choice.about, from: choice.from, disputes: choice.disputes },
        translation,
        data: { ...sessions.data, sources: options.data ?? [] },
        keys: readKeys(),
        speech: speech(),
        project: { name: path.basename(config.root), root: config.root, url: address },
      }
    }
    /** Nothing has been changed in the open set, or all of it has been taken back. A question that Claude has answered changes nothing. */
    const unchanged = (but = null) => {
      const { tasks, applied, saved, sent } = sessions.current
      const isQuestion = (turn) => turn.answer && !didChange(turn)
      return !project.edits.length && !applied && !saved && !sent && tasks.every((t) => t.turns.every((turn) => turn === but || isQuestion(turn)))
    }
    /** Any new step shows the page with its edits again. Returns the files that were shown without them. */
    const reveal = () => {
      const files = project.showOriginal ? project.edits.map((e) => e.file) : []
      project.showOriginal = false
      return files
    }
    /** Drafts live in the session: note the time and save after every change. */
    const change = async (run, title, page) => {
      if (!sessions.current) sessions.create()
      const first = unchanged()
      let told = { select: null, left: null, shared: null }
      const files = await project.track(async () => {
        const result = await signed(project, page, run)
        if (result.files) told = { select: result.select ?? null, left: result.left ?? null, shared: result.shared ?? null }
        return result.files ?? result
      })
      await refresh([...new Set([...files, ...reveal()])])
      await edited()
      if (first) sessions.entitle(title)
      const next = await state()
      sessions.current.updated = new Date().toISOString()
      sessions.save()
      return { ...next, ...told }
    }
    /** All of it or nothing. */
    const together = (run, title, page) =>
      change(async () => {
        const { edits, sources } = project
        try {
          return await run()
        } catch (error) {
          Object.assign(project, { edits, sources })
          throw error
        }
      }, title, page)
    const travel = async (from, to, back) => {
      const hidden = reveal()
      const before = project.edits
      const step = project[from].at(-1)
      const { drafts, files } = project.travel(from, to, back)
      if (files.length) follow(before)
      const dirty = await repo.dirty(files).catch(() => files)
      for (const file of files) dirty.includes(file) && !(back && step.files[file].first) ? written.add(file) : written.delete(file)
      await refresh([...new Set([...drafts, ...hidden])])
      await edited()
      const next = await state()
      sessions.save()
      return next
    }
    const switchTo = async (session) => {
      choice = null
      await refresh(project.load(session))
      await seek()
      await reopen()
      sessions.save()
      return state()
    }

    const routes = {
      model: () => state(),
      /** Several edits sent together count as one step for undo. */
      edit: ({ edit, title, page }) => together(() => project.stageAll([edit].flat()), title, page),
      unstage: ({ uid, changes }) => change(() => [uid].flat().flatMap((one) => project.unstage(one, changes))),
      copy({ ids, clip }) {
        project.copy(ids, clip)
        return {}
      },
      paste: ({ place, clip, name, title, page }) => together(() => project.paste(place, clip, name), title, page),
      /** A picture for the site. It waits until an edit puts it somewhere. */
      'picture-keep': ({ data }) => new Images(project).keep(data),
      /** One that is dragged out of a browser: it comes with its address only. */
      'picture-from': pictureFrom,
      /** Those that the project has, to choose one of them. */
      'picture-list': ({ src, drawn }) => ({ pictures: new Images(project).choice(src, drawn) }),
      /** Whether another picture can take the place of this one, and where the code names it. */
      image: (asked) => project.findImage(asked),
      icon: (asked) => project.findIcon(asked),
      'picture-weigh': ({ all }) => new Images(project).weigh(all),
      /** Lighter files for pictures of the site, each wherever the code names it. */
      'picture-lighten': ({ pictures, title, page }) =>
        together(async () => {
          const files = []
          for (const one of pictures) files.push(...(await new Images(project).lighten(one)).files)
          return files
        }, title, page),
      'picture-named': ({ all }) => new Images(project).named(all),
      /** Pictures of other sites become files of the project. */
      'picture-take': ({ pictures, title, page }) => together(() => new Images(project).take(pictures), title, page),
      /** Whether something that is being carried can go to a place. */
      fits: async ({ edit, place, clip }) => ({ why: await project.refusal(() => (clip ? project.paste(place, clip) : project.stageAll(edit))) }),
      clear: () =>
        change(() => {
          const files = [...new Set(project.edits.map((e) => e.file))]
          project.edits = []
          return files
        }),
      undo: () => travel('past', 'future', true),
      redo: () => travel('future', 'past', false),
      'session-new': ({ name }) => switchTo(sessions.create(name)),
      'session-open': ({ id }) => switchTo(sessions.open(id)),
      'session-rename'({ id, name }) {
        sessions.rename(id, name)
        sessions.save()
        return state()
      },
      'session-remove'({ id }) {
        deliveries.get(id)?.stop()
        deliveries.delete(id)
        for (const name of ['commit', 'tip', 'disk']) repo.call(['update-ref', '-d', `refs/tasweer/sent/${id}/${name}`]).catch(() => {})
        sessions.remove(id)
        sweep()
        return switchTo(sessions.current)
      },
      keys({ keys }) {
        saveKeys(keys)
        return state()
      },
      projects: async () => ({ projects: await others(config.root) }),
      /** Another project may take a while to start, so nothing else waits for it. */
      'project-open': async ({ folder }) => {
        if (!folder?.trim()) throw new EditError('Укажите папку проекта.')
        try {
          return { url: await launch(folder) }
        } catch (error) {
          throw new EditError(error.message)
        }
      },
      'project-forget': async ({ root }) => {
        forget(root)
        return { projects: await others(config.root) }
      },
      /** The answer comes at once, and the download is followed through events. */
      'speech-get'() {
        getSpeech(() => tell('speech', speech())).catch((error) => tell('speech', { ...speech(), error: error.message }))
        return { speech: speech() }
      },
      'speech-text': async ({ audio, words }) => {
        try {
          return { text: await recognise(audio, words) }
        } catch (error) {
          throw new EditError(error.message)
        }
      },
      phrases: (asked) => project.findPhrases(asked),
      /** The answer comes at once, and the translations when they are ready. */
      translate() {
        translateRest()
        return state()
      },
      words: (asked) => project.findWords({ ...asked, loaded: project.loaded() }),
      lists: (asked) => project.findLists(asked),
      pages: (asked) => project.pages(asked),
      search: (asked) => project.search(asked),
      /** Where the page takes data from: a server from the project's list, or null for the project's own setup. */
      async data({ url = null, writes = false, add, drop }) {
        if (add) {
          let parsed
          try {
            parsed = new URL(/^https?:/.test(add.url) ? add.url : `https://${add.url}`)
          } catch {
            throw new EditError('Это не похоже на адрес сервера.')
          }
          const paths = (add.paths ?? '').split(/[\s,]+/).filter(Boolean).map((p) => (p.startsWith('/') ? p : `/${p}`))
          url = parsed.origin
          options.data = [...(options.data ?? []).filter((d) => d.url !== url), { url, paths: paths.length ? paths : ['/api'] }]
        }
        if (drop) options.data = (options.data ?? []).filter((d) => d.url !== drop)
        if (add || drop) changeConfig(config.root, { data: options.data })
        sessions.data = { url: options.data?.some((d) => d.url === url) ? url : null, writes: Boolean(writes) }
        sessions.save()
        server.ws.send({ type: 'full-reload' })
        return state()
      },
      async 'task-new'({ id, text, label, variants, pictures: shown, where, model }) {
        const title = text?.trim() || `${label}: ${variants ? 'варианты' : 'как на картинке'}`
        if (shown?.length && !text?.trim()) text = 'Сделай как на картинке.'
        if (variants && !text?.trim()) text = 'Сделай этот элемент лучше.'
        if (!text?.trim()) throw new EditError('Напишите, что нужно изменить.')
        const place = locate(id)
        if (!place) throw new EditError('Элемент не найден.')
        if (!sessions.current) sessions.create()
        // Whether it is a question is seen from the answer. Until then only the first of them gives the set its name.
        if (unchanged() && (variants || !sessions.current.tasks.length)) sessions.entitle(title)
        // Other elements that were selected with it: by now they may stand on other lines.
        const also = (where?.also ?? []).flatMap((o) => {
          const at = locate(o.id)
          return at ? [{ label: String(o.label), file: at.file, line: at.line }] : []
        })
        const asked = { element: id, ...place, label: String(label ?? 'Элемент'), text: text.trim(), ...attach(shown), where: { ...where, also }, model: MODELS.includes(model) ? model : null }
        const group = variants ? randomUUID() : null
        const made = variants ? DIRECTIONS.map((_, i) => tasks.create({ ...asked, group, variant: i + 1 })) : [tasks.create(asked)]
        sessions.current.tasks.unshift(...made)
        made.forEach((task) => tasks.start(task))
        sessions.save()
        return state()
      },
      /** The next message of the same talk. Without words the last one is asked again. */
      'task-more'({ id, text, pictures: shown, model }) {
        const task = taskOf(id)
        const attached = attach(shown)
        if (shown?.length && !text?.trim()) text = 'Посмотри на картинку.'
        if (model !== undefined) task.model = MODELS.includes(model) ? model : null
        if (text?.trim()) tasks.say(task, text.trim(), attached)
        else if (task.status === 'failed') tasks.start(task)
        sessions.save()
        return state()
      },
      'task-stop'({ id }) {
        tasks.stop(taskOf(id))
        sessions.save()
        return state()
      },
      /** Takes what came of a message off the page, or puts it back. */
      'task-hide': ({ id, turn }) => change(() => project.unstage(project.edits.find((e) => e.pair === pairOf(taskOf(id), turn))?.uid)),
      'task-show': ({ id, turn }) =>
        change(() => {
          const task = taskOf(id)
          if (placeOf(task, turn) !== 'off') throw new EditError('Эта правка уже на сайте.')
          return putOn(task, turn)
        }, undefined, taskOf(id).where?.page),
      /** The code behind an answer is asked for only when somebody wants to read it. */
      'task-code'({ id, turn }) {
        const { patches = [], assets = [] } = taskOf(id).turns[turn] ?? {}
        return { files: [...patches.map(({ file, patch }) => ({ file, patch: plainPatch(patch) })), ...assets.filter(({ kept }) => project.assets.has(kept)).map(({ file, kept }) => ({ file, picture: { kept, bytes: project.assets.read(kept).length } }))] }
      },
      /** Puts one variant on the page in place of another, or takes them all off. */
      'variant-try': ({ group, id = null }) =>
        change(() => {
          compared.add(group)
          const task = id && taskOf(id)
          if (task && task.status !== 'review') throw new EditError('Этот вариант ещё не готов.')
          return task ? wear(task) : takeOff(group)
        }, undefined, id && taskOf(id).where?.page),
      async 'variant-keep'({ group }) {
        const chosen = keep(group)
        sessions.save()
        return { ...(await state()), kept: chosen?.id ?? null }
      },
      'variant-drop': ({ group }) =>
        change(() => {
          const files = takeOff(group)
          variantsOf(group).forEach((task) => tasks.stop(task))
          sessions.current.tasks = sessions.current.tasks.filter((t) => t.group !== group)
          sweep()
          return files
        }),
      'task-remove'({ id }) {
        const task = taskOf(id)
        tasks.stop(task)
        sessions.current.tasks = sessions.current.tasks.filter((t) => t !== task)
        sweep()
        sessions.save()
        return state()
      },
      ping: () => ({ root: project.root, pid: process.pid }),
      async original({ on }) {
        project.showOriginal = Boolean(on)
        await refresh([...new Set(project.edits.map((e) => e.file))])
        return state()
      },
      async diff() {
        const output = await project.output()
        return {
          files: output.map(({ file, before, after, kept }) => ({
            file,
            ...(kept
              ? { picture: { kept, bytes: after.length } }
              : { patch: createTwoFilesPatch(file, file, before ?? '', after, '', '', { context: 2 }).split('\n').slice(4).join('\n') }),
          })),
          dirty: await repo.dirty(output.map((o) => o.file).filter((f) => !written.has(f))).catch(() => []),
        }
      },
      async 'git-look'() {
        await look()
        return { branches: await repo.branches() }
      },
      /** What an update would bring, change by change. */
      async 'git-news'({ from }) {
        const there = await thereOf(from)
        return { changes: there ? await repo.changes(there) : [] }
      },
      /** With something to decide first, the answer has the choice in it, and nothing else has changed. `from` brings what is new in another branch into this one. */
      'git-update': ({ from }) => bringUp(undefined, from),
      'git-switch': ({ branch }) =>
        move('Сменить ветку не получилось.', async () => {
          const done = await repo.switch(branch)
          if (done.clash.length) return done
          undoable = null
          await refresh(lookAway())
          return done
        }),
      /** The branch, the files and the edits become what they were before the last update. */
      'git-back': () =>
        move('Вернуть не получилось.', async () => {
          if (undoable?.print !== printNow()) throw new EditError('После обновления вы уже что-то поменяли. Отмените это, и можно будет вернуть.')
          const { point, moved, sets, dependencies } = undoable
          await bring(sets.find((s) => s.id === sessions.current?.id) ?? project.state(), () => repo.back(point))
          undoable = null
          news.dependencies = dependencies
          const { edits } = project
          for (const { id, ...kept } of sets) Object.assign(sessions.list.find((s) => s.id === id) ?? {}, kept)
          if (moved) for (const task of sessions.list.flatMap((s) => s.tasks)) talkGoesTo(task, backwards(moved))
          await refresh([...lookAway(), ...project.load(sessions.current)])
          follow(edits)
          return { clash: [], dependencies: false }
        }),
      /**
       * Whose version stays. `about` begins it for edits that wait, `choices` are answers to some of the questions, and with none of them it is put off.
       * @param {{ about?: 'edits', choices?: Record<string, 'mine' | 'theirs' | 'both'> }} body
       */
      async choose({ about, choices }) {
        if (about) await weigh(about)
        else if (choices) await reweigh(choices)
        else await refresh(lookAway())
        return state()
      },
      /** All is chosen. The branch is brought up to date then, or edits that have waited find their places. */
      async decide() {
        if (!choice) return state()
        const { about, answers, from } = choice
        if (about === 'update') return bringUp(answers, from)
        const { drafts, disputes } = await (await reconsider())((key) => answers[key], true)
        if (disputes.some(isOpen)) {
          await weigh(about, answers)
          return state()
        }
        const before = project.edits
        return change(() => {
          Object.assign(project, { edits: drafts.edits, sources: drafts.sources })
          follow(before.filter((e) => !drafts.refused.has(e)))
          return [...lookAway(), ...drafts.texts.keys()]
        })
      },
      /** Everything that has to be done before the edits may go to a review. Nothing leaves this computer yet. */
      async 'send-start'({ auto = false }) {
        await deliver(Boolean(auto))
        return state()
      },
      /** One of the checks is switched on or off, or started anew. The choice is kept for the next time. */
      'send-step'({ id, on, keep: kept }) {
        const delivery = delivering()
        delivery.turn(id, Boolean(on))
        if (kept) {
          sessions.off = sessions.off.filter((s) => s !== id).concat(on ? [] : id)
          sessions.save()
        }
        return state()
      },
      /** What the person has typed. */
      'send-words'({ words = {}, auto }) {
        const delivery = delivering()
        delivery.type(words)
        if (auto !== undefined) delivery.auto = Boolean(auto)
        return state()
      },
      /** The step that is seen by others. */
      async 'send-go'({ words = {}, anyway }) {
        const delivery = delivering()
        delivery.type(words)
        if (delivery.status !== 'ready') throw new EditError('Проверки ещё идут.')
        dispatch(sessions.current, delivery, anyway).catch(report)
        return state()
      },
      'send-stop'() {
        const { id } = sessions.current ?? {}
        deliveries.get(id)?.stop()
        deliveries.delete(id)
        return state()
      },
      'send-log': ({ id }) => ({ log: delivering().logs.get(id) ?? '' }),
      /** Claude is shown what the checks have found, and works on the edits themselves. When it is done the checks start over. */
      'send-fix'({ where, model }) {
        const delivery = delivering()
        const { text, details } = delivery.complaint()
        const task = tasks.create({ element: null, label: 'Проверки', text, details, where, model: MODELS.includes(model) ? model : null })
        sessions.current.tasks.unshift(task)
        delivery.fixing = task.id
        tasks.start(task)
        sessions.save()
        return state()
      },
      /** `said`: what each edit does and to what, in words. */
      async apply({ said }) {
        const files = await write(said)
        const next = await state()
        sessions.save()
        return { ...next, applied: files }
      },
      /** target "session": a commit on the session branch, local files stay as they are. */
      async commit({ message, target, said }) {
        const text = message?.trim()
        if (!text) throw new EditError('Нужно сообщение коммита.')
        if (target === 'session') {
          const { current } = sessions
          const files = new Map([...written].map((file) => [file, fs.readFileSync(path.join(config.root, file))]))
          for (const { file, after } of await project.output()) files.set(file, after)
          try {
            const commit = await repo.commitTo(current.branch, [...files].map(([file, content]) => ({ file, content })), text)
            current.saved = { commit, edits: fingerprint(project.edits) }
            sessions.save()
            await stand(true)
            return { ...(await state()), commit, branch: current.branch }
          } catch (error) {
            throw new EditError(`Коммит не создан. ${(error.stderr || error.message).trim()}`)
          }
        }
        const applied = await write(said)
        try {
          const commit = await repo.commit([...written], text)
          written.clear()
          await stand(true)
          return { ...(await state()), applied, commit }
        } catch (error) {
          return { ...(await state()), applied, commitError: (error.stderr || error.stdout || error.message).trim() }
        } finally {
          sessions.save()
        }
      },
    }
    if (!process.env.TASWEER_OFFLINE) {
      const timer = setInterval(() => listeners.size && look(), 10 * 60_000)
      server.httpServer?.once('listening', look)
      server.httpServer?.once('close', () => clearInterval(timer))
    }
    const write = (said) => {
      const done = writeAll(said)
      now.writing = done.catch(() => {})
      return done
    }
    const writeAll = async (said) => {
      project.showOriginal = false
      const before = project.edits
      const count = before.length
      // What goes into the files is chosen.
      for (const group of new Set((sessions.current?.tasks ?? []).map((t) => t.group).filter(Boolean))) keep(group)
      const files = await project.write()
      if (files.length) project.past.at(-1).said = said ?? {}
      follow(before)
      for (const file of files) {
        // Once this is undone, whatever else is in the file is the person's own.
        project.past.at(-1).files[file].first = !written.has(file)
        written.add(file)
      }
      if (sessions.current) {
        Object.assign(sessions.current, project.state(), { written: [...written], applied: sessions.current.applied + count - project.edits.length })
        // A server that is started anew because of these files has to know that they are written.
        sessions.save()
      }
      return files
    }

    server.watcher.on('all', (event, file) => {
      if (!file.startsWith(project.src) && project.rel(file) !== HEAD) return
      // With a file that has come or gone an import may lead elsewhere.
      if (event !== 'change') project.resolved.clear()
      tell('message')
    })

    // The editor may be rebuilt while it is open, for one when it edits itself.
    if (fs.existsSync(path.join(EDITOR, 'index.html'))) {
      // Asset names in the page change with their contents.
      const page = () => fs.readFileSync(path.join(EDITOR, 'index.html'), 'utf8')
      let shown = page()
      let timer
      const watcher = fs.watch(EDITOR, () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          if (!fs.existsSync(path.join(EDITOR, 'index.html')) || page() === shown) return
          shown = page()
          tell('interface')
        }, 300)
      })
      server.httpServer?.once('close', () => watcher.close())
    }

    server.middlewares.use(async (req, res, next) => {
      const url = addressOf(req.url)
      // Vite has its own answer to an address that nobody can read.
      if (!url) return next()
      const base = config.base === '/' ? '' : config.base.replace(/\/$/, '')
      const route = url.pathname.replace(base, '')
      if (!route.startsWith('/__tasweer') || route.startsWith('/__tasweer/data/')) {
        const source = dataSource()
        if (source && allowed(req.headers.host) && req.headers['sec-fetch-site'] !== 'cross-site') {
          try {
            if (await forward(req, res, route + url.search, source, { writes: sessions.data.writes, onBlocked: (request) => tell('blocked', request) })) return
          } catch (error) {
            return next(error)
          }
        }
        const shared = config.publicDir && project.rel(path.join(config.publicDir, decodeURIComponent(route)))
        // A picture of the drafts, by its address on the site or by its place in the code. One that has just been written Vite may not know yet.
        const shown = isPicture(route) && !url.searchParams.has('import') && [shared, decodeURIComponent(route).slice(1)].find((file) => file && project.holds(file))
        if (shown) {
          const bytes = project.bytes(shown)
          if (!url.searchParams.has('v')) given.set(shown, digest(bytes))
          if (project.drawing(shown) || project.asset(shown) || written.has(shown)) {
            res.writeHead(200, { 'content-type': typeOf(shown), 'cache-control': 'no-store', ...ALONE })
            return res.end(bytes)
          }
        }
        if (shared && mayHold(shared)) phrases.take(shared, project.shownText(shared))
        // The page may also have asked for the address of a text in the code, and then for the text.
        const own = decodeURIComponent(route).slice(1)
        const text = [shared, isProse(own) && !url.search ? own : null].find((file) => file && !isPicture(file) && !project.isModule(file) && (project.trial.has(file) || project.edits.some((e) => e.file === file)))
        if (text) {
          res.writeHead(200, { 'content-type': text.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
          return res.end(project.shownText(text))
        }
        return next()
      }
      const name = route.slice('/__tasweer'.length).replace(/^\//, '')
      const send = (status, type, body) => {
        res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
        res.end(body)
      }
      try {
        if (!allowed(req.headers.host)) return send(403, 'text/plain; charset=utf-8', `Tasweer: адреса ${req.headers.host} нет в списке urls файла tasweer.json`)
        if (route === '/__tasweer') {
          res.writeHead(302, { location: `${base}/__tasweer/${url.search}` })
          return res.end()
        }
        if (name === 'failing') return send(500, 'application/json', JSON.stringify(FAILED))
        const asset = name || 'index.html'
        if (/^(index\.html|assets\/[\w.-]+)$/.test(asset)) {
          const file = path.join(EDITOR, asset)
          if (!fs.existsSync(file)) return send(503, 'text/plain; charset=utf-8', 'Интерфейс Tasweer не собран. Выполните: npm run build:editor')
          return send(200, TYPES[path.extname(asset)] ?? 'text/html; charset=utf-8', fs.readFileSync(file))
        }
        const picture = name.match(/^picture\/(.+)$/)?.[1]
        if (picture) {
          const file = PICTURE.test(picture) && pictures.file(picture)
          if (!file || !fs.existsSync(file)) return send(404, 'text/plain', 'Not found')
          return send(200, PICTURE_TYPES[path.extname(file)], fs.readFileSync(file))
        }
        // Both versions of a picture that the person is choosing between.
        const [, key, side] = name.match(/^version\/([\w-]+)\/(mine|theirs)$/) ?? []
        if (key) {
          const bytes = choice?.bytes.get(key)?.[side]
          const type = typeOf(choice?.disputes.find((d) => d.key === key)?.file ?? '')
          if (!bytes || !type) return send(404, 'text/plain', 'Not found')
          res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...ALONE })
          return res.end(bytes)
        }
        const kept = name.match(/^kept\/(.+)$/)?.[1]
        if (kept) {
          if (!project.assets.has(kept)) return send(404, 'text/plain', 'Not found')
          res.writeHead(200, { 'content-type': typeOf(kept), 'cache-control': 'max-age=31536000, immutable', ...ALONE })
          return res.end(project.assets.read(kept))
        }
        // One that the project has, by its place there: on the site it may have no address, or one that Vite cannot read.
        const own = name.match(/^own\/(.+)$/)?.[1]
        if (own) {
          const file = new Images(project).isHere(path.posix.join('/', decodeURIComponent(own)).slice(1))
          if (!file) return send(404, 'text/plain', 'Not found')
          res.writeHead(200, { 'content-type': typeOf(file), 'cache-control': 'max-age=31536000, immutable', ...ALONE })
          return res.end(project.bytes(file))
        }
        if (name === 'stage') {
          const own = project.shownText(HEAD) ?? ''
          const entry = url.searchParams.has('plain') || !(project.vue || (await project.gate())) ? null : entryOf(own)
          const script = (inside) => `<script type="module" src="/@id/__x00__${STAGE}${inside}"></script>`
          // The page of the project as it is, with the component there before the app starts.
          const html = entry
            ? own.replace(entry.tag, () => `${script(INSIDE)}${entry.tag.replace(/(\bsrc\s*=\s*["'])[^"']+/i, (_, src) => `${src}/${entry.file}`)}`)
            : `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="stage"></div>${script('')}</body></html>`
          return send(200, 'text/html; charset=utf-8', await server.transformIndexHtml('/__tasweer/stage', html))
        }
        if (name === 'events') {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
          res.write(':\n\n')
          listeners.add(res)
          return req.on('close', () => listeners.delete(res))
        }
        const handler = Object.hasOwn(routes, name) ? routes[name] : null
        if (!handler) return next()
        let body = {}
        if (req.method === 'POST') {
          // These calls write files: only the editor page itself may make them.
          const origin = req.headers.origin && new URL(req.headers.origin).host
          if (origin !== req.headers.host || !req.headers['content-type']?.startsWith('application/json')) return send(403, 'text/plain', 'Forbidden')
          let raw = ''
          // A letter may be cut in two between pieces of the request.
          req.setEncoding('utf8')
          for await (const chunk of req) raw += chunk
          body = JSON.parse(raw || '{}')
        } else if (!['model', 'diff', 'projects', 'ping'].includes(name)) return send(405, 'text/plain', 'Method not allowed')
        // These take long and leave the drafts alone, or are not to wait for those that take long.
        const apart = ['project-open', 'speech-text', 'git-look', 'git-news', 'send-log', 'ping', 'picture-keep', 'picture-from'].includes(name)
        const run = () => {
          // The person may have opened another set of edits after the press.
          if (body.session && body.session !== sessions.current?.id) throw new EditError('Ничего не сделано: открыт уже другой набор правок. Вернитесь к прежнему и нажмите ещё раз.')
          return handler(body)
        }
        const id = req.headers['x-tasweer-id']
        const result = answers.get(id) ?? (apart ? run() : queue.then(run))
        if (id && !answers.has(id)) {
          answers.set(id, result)
          const forget = () => setTimeout(() => answers.delete(id), REMEMBERED).unref()
          Promise.resolve(result).then(forget, forget)
        }
        if (!apart) queue = result.catch(() => {})
        const answer = await result
        const have = req.headers['x-tasweer-have']
        send(200, 'application/json', have !== undefined && answer.elements ? delta.pack(answer, Number(have)) : JSON.stringify(answer))
      } catch (error) {
        if (!(error instanceof EditError)) report(error)
        send(error instanceof EditError ? 422 : 500, 'application/json', JSON.stringify({ error: error.message }))
      }
    })

    server.httpServer?.once('listening', () => {
      setTimeout(() => {
        const local = server.resolvedUrls?.local[0]
        address = local ?? null
        if (local) register({ name: path.basename(config.root), root: config.root, url: local })
        if (local) config.logger.info(`  \x1b[35m➜\x1b[0m  \x1b[1mTasweer\x1b[0m: ${local}__tasweer/`)
      }, 50)
    })
  }

  return [plugin, page, redraw]
}

/** Where a request goes. Null for `//` and `/50%.png`. */
function addressOf(target) {
  try {
    const url = new URL(target, 'http://localhost')
    return decodeURIComponent(url.pathname) && url
  } catch {
    return null
  }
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
