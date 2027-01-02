// The desk behind the editor: drafts, sets of edits, tasks for Claude, git and the way to a review. How the site is made it does
// not know. That is told by a host: the server that shows the site, with the few things that the desk asks of it.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTwoFilesPatch } from 'diff'
import { AT_ONCE } from './atonce.js'
import { digest, isSame, typeOf } from './assets.js'
import { called } from './called.js'
import { changeConfig, readConfig } from './config.js'
import { Delivery, sweepCopies } from './delivery.js'
import { Delta } from './delta.js'
import { plainDisputes } from './disputes.js'
import { pictureFrom } from './elsewhere.js'
import { BuildError } from './errors.js'
import { hostIn } from './front.js'
import { git } from './git.js'
import { readKeys, saveKeys } from './keys.js'
import { mayHold } from './locales.js'
import { adoptProject } from './legacy.js'
import { hash, Project } from './project.js'
import { Phrases } from './phrases.js'
import { recent } from './recent.js'
import { isProse } from './prose.js'
import { forget, launch, others, register } from './registry.js'
import { forward } from './remote.js'
import { backwards, codeAt, editsAt, isCalledSo, placeAt, talkGoesTo } from './renames.js'
import { EditError, unmarked } from './render.js'
import { inPlainNames } from './selectors.js'
import { fingerprint, Sessions, writtenIn } from './sessions.js'
import { isHarmless } from './settle.js'
import { getSpeech, recognise, speech } from './speech.js'
import { decoded, isBytes, isPicture } from './sources.js'
import { FAILED } from './states.js'
import { parseModule } from './parse.js'
import { whyNot } from './refusal.js'
import { PICTURE, PICTURE_TYPES, Pictures } from './pictures.js'
import { sheetsOf } from './pieces.js'
import { translate } from './translate.js'
import { answered, DIRECTIONS, didChange, failureOf, MODELS, pairOf, plainPatch, plainTask, Tasks } from './tasks.js'

/** The editor UI, built from packages/editor. */
const EDITOR = fileURLToPath(new URL('../dist/', import.meta.url))
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
/** An SVG opened as a page of its own could run a script at the address of the site. In a picture it never does. */
const ALONE = { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
/**
 * What the server of each project is at. A site may be started anew in the same process, when a file that its settings are made of has been
 * written, and the new server takes over only once the files are written, and goes on after what the old one has been asked for.
 * @type {Map<string, { writing?: Promise<unknown>, queue(): Promise<unknown> }>}
 */
const servers = new Map()
/** Answers by the numbers of their requests, for as long as somebody who has lost the connection may ask once more. Nothing is done twice. */
const answers = new Map()
const REMEMBERED = 10_000
/** What a set of edits is called that only has to let an app start. */
const STARTING = 'Запуск приложения'
/** So many times in a row Claude goes on with an app that cannot be made without a word of the person. */
const ROUNDS = 5

/**
 * What the desk asks of the server that shows a site.
 * @typedef {object} Host
 * @property {string} platform the name of its kind, from platforms/. The editor hides what a kind does not have
 * @property {string} title what the site is made with, in the words of those who make it: Claude is told so
 * @property {string} root folder of the project
 * @property {string} base the address that the site stands at, "/" as a rule
 * @property {string} [publicDir] folder with files that the site gives out as they are
 * @property {string} [src] folder with the code, "." for the whole project, where the host knows it. tasweer.json may name another one
 * @property {import('./project.js').Known} [known] what a framework tells of the project that its code does not say
 * @property {{ info(text: string): void, error(text: string): void }} logger
 * @property {Promise<string | null>} listening the address of the site, once it answers there. Null when it has none of its own
 * @property {(source: string, importer: string) => Promise<string | null>} resolve the file that an import leads to
 * @property {(files: string[], said: Set<string>) => Promise<void>} refresh shows these files on the page as they are now, the drafts in them. Of those in `said` the page has the new words already
 * @property {(files: string[]) => void} [wrote] hears of files that the editor has written, for when nobody else tells the site of them
 * @property {() => void} reload loads the page anew
 * @property {(event: string, data: object) => void} send tells something to the scripts of the page
 * @property {() => Iterable<{ id: string | null, url: string }>} modules what the page is made of, as far as the host knows
 * @property {() => string[]} loaded the files that the page is made of
 * @property {(url: URL) => Promise<string | null>} [stage] the page with components on their own. A host may have none
 * @property {{
 *   all(source: string): Promise<string[][] | null>, used?(source: string): string[], draw(source: string, names: string[], look: object): Promise<(string | null)[] | null>,
 *   find(asked: { sources: string[], svg: string, makers: object[] }): Promise<{ source: string, names: string[], look: object }[] | null>,
 * }} [icons] draws the icons of the project's sets where the page itself cannot
 * @property {(about: ConstructorParameters<typeof Project>[0]) => Project} [makeProject] a project that is read and written in another way
 * @property {string[]} [tools] folders with the programs that the project is checked with, where they need not be known to the whole computer
 * @property {string[]} [rules] what Claude has to know about such code
 * @property {(start: import('./flutter/troubles.js').Start) => { text: string, again: string, details: string }} [stuck] what to ask of Claude when the app does not come to its first page. A site always has one
 * @property {() => Promise<{ text: string, again: string, details: string } | null>} [left] the same for an app that cannot be made at all, once it has been tried with the code of now. Null when there is one
 * @property {(task: object) => Map<string, string>} [beside] files that Claude may look into for a task, by their places in its copy of the project
 */

/**
 * Opens a project for the editor. The host gives every request to `handle`, tells `seen` what the watcher sees, and says `close` in the end.
 * @param {Host} host
 * @param {import('./config.js').Options} settings those that win over tasweer.json
 */
export async function openDesk(host, settings = {}) {
  const { root, logger, publicDir = '' } = host
  adoptProject(root)
  const options = readConfig(root, settings, host.src)
  const project = (host.makeProject ?? ((about) => new Project(about)))({ root, options, base: host.base, publicDir, resolve: host.resolve, known: host.known })
  await project.loadPalette()
  await servers.get(root)?.writing
  let sessions = new Sessions(root)
  project.load(sessions.current)
  /** The project with the edits that it is going to have in a moment: the page asks for the files of an update as soon as they are on the disk, and hooks of the project may take their time after that. */
  let arriving = null
  const phrases = new Phrases({ project: () => arriving ?? project, modules: host.modules, send: host.send })
  /** The server the page takes its data from, if one is chosen. */
  const dataSource = () => options.data?.find((d) => d.url === sessions.data.url)

  const repo = git(root)
  /** Something that nobody waits for has failed. */
  const report = (error) => logger.error(`[tasweer] ${error.stack}`)
  const written = new Set()
  const listeners = new Set()
  const tell = (event, data = {}) => {
    for (const res of listeners) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  const pictures = new Pictures(root)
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
    const element = mod && from.blockAt(mod, id)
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
    const images = from.images()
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
    root,
    picture: (name) => pictures.file(name),
    assets: project.assets,
    uiDir: () => (project.exists(project.uiDir) ? project.uiDir : null),
    title: host.title,
    platform: host.platform,
    rules: host.rules,
    drafted: (task) => baseOf(task).drafted(),
    beside: (task) => host.beside?.(task) ?? new Map(),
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
    if (assets.some(({ file, kept }) => where.exists(file) && !isSame(fs.readFileSync(path.join(root, file)), kept))) throw new EditError('Под этим именем в проекте уже лежит другая картинка. Поручите это ещё раз.')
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
  const wear = async (task) => {
    const files = takeOff(task.group)
    return project.made({ files: [...new Set([...files, ...putOn(task, answered(task)).files])] })
  }
  /** New edits remember the page that they were made on. */
  const signed = async (where, page, run) => {
    const known = new Set(where.edits.map((e) => e.uid))
    const result = await run()
    for (const e of where.edits) if (page && !known.has(e.uid)) e.page = page
    return result
  }
  /** Claude cannot start an app, and does not see that there is none with its code. It is told so once, and does the same anew. The second time it is the person who is told. */
  const sendBack = (task, i, error) => {
    const { failure, patches } = task.turns[i]
    Object.assign(task.turns[i], { answer: '', patches: [], assets: [], failure: failure ? undefined : failureOf(error, patches) })
    if (failure) Object.assign(task, { status: 'failed', claude: null, problem: `Claude попробовал дважды. ${error.message}` })
    else tasks.start(task)
  }
  /**
   * What else is wrong with an app shows only when what Flutter stumbled over first is gone. So it is made with what Claude has changed, and as long as it still cannot be, the talk goes on by itself. Not when Claude has
   * moved nothing, and not for ever.
   */
  async function goOn(task) {
    const last = task.turns.at(-1)
    const left = await host.left?.()
    if (!left || task.status !== 'done' || task.turns.at(-1) !== last || sessionOf(task) !== sessions.current) return
    const rounds = task.turns.length - 1 - task.turns.findLastIndex((one) => !one.isOwn)
    if (rounds < ROUNDS && task.turns.findLast((one) => one.details)?.details !== left.details) tasks.say(task, left.again, { details: left.details, isOwn: true })
  }
  /** What Claude has done goes to the page at once: it is a draft, and one press takes it back. */
  async function settle(task) {
    const session = sessionOf(task)
    if (!session || task.status !== 'review') return
    const i = answered(task)
    if (task.group) {
      // Of several variants the first one that is ready shows itself.
      const on = variantsOf(task.group).find(tried)
      if (session !== sessions.current || (on ? on !== task : compared.has(task.group))) return
      try {
        await change(() => wear(task), undefined, task.where?.page)
        delete task.turns[i].failure
      } catch (error) {
        if (!(error instanceof BuildError)) throw error
        sendBack(task, i, error)
      }
      return
    }
    try {
      if (session === sessions.current) {
        if (unchanged(task.turns[i])) sessions.entitle(task.about === 'start' ? STARTING : task.turns[i].text)
        await change(() => project.made(putOn(task, i)), undefined, task.where?.page)
      } else {
        const other = projectOf(task)
        await other.track(() => signed(other, task.where?.page, () => putOn(task, i, other)))
        Object.assign(session, other.state(), { updated: new Date().toISOString() })
      }
      task.status = 'done'
      delete task.turns[i].failure
      if (task.about === 'start') goOn(task).catch(report)
      const waiting = deliveries.get(session.id)
      if (waiting?.fixing === task.id && session === sessions.current && waiting.print !== printOf()) await deliver(waiting.auto)
    } catch (error) {
      if (!(error instanceof EditError)) throw error
      if (error instanceof BuildError) return sendBack(task, i, error)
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
      const said = await translate(asked, closing.signal, host.platform)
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
  /** What is going to be in the files, without those that git leaves out. */
  const toGo = async () => (await project.output()).filter((one) => !one.isLocal)
  /** The edits as files: what is written and not in a commit yet, and the drafts over it. */
  const outgoing = async () => {
    const files = new Map()
    const at = (file) => repo.at('HEAD', file)
    for (const file of written) {
      if (isBytes(file)) {
        // One that a lighter picture stands for may be gone.
        const [mine, head] = [project.exists(file) ? project.raw(file) : null, await repo.bytes('HEAD', file)]
        if (mine || head) files.set(file, { file, mine, base: head, head, disk: mine, mixed: false })
        continue
      }
      if (!project.exists(file)) continue
      const head = await at(file)
      files.set(file, { file, mine: project.disk(file), base: head, head, disk: project.disk(file), mixed: await isMixed(file, head) })
    }
    for (const { file, before, after, kept } of await toGo()) {
      const head = await (kept || after === null ? repo.bytes('HEAD', file) : at(file))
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
      platform: host.platform,
      tools: host.tools,
      src: options.src,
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
  const wordsFor = (file, bytes) => (isBytes(file) ? bytes : (bytes?.toString() ?? null))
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
    const files = [...new Set(disputes.flatMap((d) => (d.texts.theirs === null && d.texts.mine === null && !isBytes(d.file) ? [] : (found.inside(d.file) ?? []))))]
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
      if (next && isCalledSo(root, next)) names.set(file, next)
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
  const before = servers.get(root)
  const now = { writing: null, queue: () => queue }
  let queue = reopen()
  if (before) {
    queue = host.listening.then(before.queue).then(() => {
      sessions = new Sessions(root)
      project.load(sessions.current)
      return reopen()
    })
  }
  servers.set(root, now)

  /** Pictures that the page has got by an address that does not tell one version from another, by what was in them. */
  const given = new Map()
  /** Under a name that it knows the page would go on with the old one. */
  const isOld = (file) => {
    const bytes = given.has(file) ? project.bytes(file) : null
    return bytes !== null && digest(bytes) !== given.get(file)
  }
  /** Shows these files on the page as they are now. `alive` tells that the page may be asked to change its words by itself. */
  const refresh = (files, alive = true) => host.refresh(files, alive ? phrases.tell(files) : new Set())
  /** Shows the page anew when files that the site gives out as they are have become others: nothing else tells about them. */
  const renew = (files) => {
    const isOther = (file) => {
      const bytes = project.bytes(file)
      return bytes === null || digest(bytes) !== given.get(file)
    }
    // Phrases find their own way to the page.
    const isGiven = (file) => project.given.some(({ folder }) => file.startsWith(`${folder}/`)) && !mayHold(file)
    if (files.some((file) => isGiven(file) && isOther(file))) host.reload()
  }
  project.loaded = () => host.loaded().flatMap((file) => (isProse(file) ? project.rel(path.normalize(file)) : []))
  const state = async () => {
    await seek()
    const model = await project.model()
    const { current } = sessions
    if (current) Object.assign(current, project.state(), { written: [...written] })
    return {
      ...(project.lang === 'angular' ? inPlainNames(model) : model),
      platform: host.platform,
      drawsIcons: Boolean(host.icons),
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
      project: { name: path.basename(root), root, url: address },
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
  const change = async (run, title, page, goesOn) => {
    if (!sessions.current) sessions.create()
    const first = unchanged()
    let told = { select: null, left: null, shared: null, isStill: false, alone: null }
    const files = await project.track(async () => {
      const result = await signed(project, page, run)
      if (result.files) told = { select: result.select ?? null, left: result.left ?? null, shared: result.shared ?? null, isStill: Boolean(result.isStill), alone: result.alone ?? null }
      return result.files ?? result
    }, goesOn)
    await refresh([...new Set([...files, ...reveal()])])
    await edited()
    if (first) sessions.entitle(title)
    const next = await state()
    sessions.current.updated = new Date().toISOString()
    sessions.save()
    return { ...next, ...told }
  }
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

  const hasSet = (source) => Boolean(host.icons) && project.hasSet(source)

  const routes = {
    model: () => state(),
    /** Several edits sent together count as one step for undo, and those that go on with the last step are a part of that. */
    edit: ({ edit, title, page, goesOn }) => change(() => project.stageAll([edit].flat()), title, page, goesOn),
    unstage: ({ uid, changes }) => change(() => [uid].flat().flatMap((one) => project.unstage(one, changes))),
    copy({ ids, clip, seen }) {
      project.copy(ids, clip, seen)
      return {}
    },
    paste: ({ place, clip, name, title, page, seen }) => change(() => project.paste(place, clip, name, seen), title, page),
    /** Some places of a component get a look of their own. */
    detach: ({ ids, inside, title, page }) => change(() => project.detach({ ids, inside }), title, page),
    /** A picture for the site. It waits until an edit puts it somewhere. */
    'picture-keep': ({ data }) => project.images().keep(data),
    /** One that is dragged out of a browser: it comes with its address only. */
    'picture-from': pictureFrom,
    fonts: (asked) => project.findFonts(asked),
    'font-keep': (asked) => project.keepFont(asked),
    /** Those that the project has, to choose one of them. */
    'picture-list': ({ src, drawn }) => ({ pictures: project.images().choice(src, drawn) }),
    /** Whether another picture can take the place of this one, and where the code names it. */
    image: (asked) => project.findImage(asked),
    icon: (asked) => project.findIcon(asked),
    /** Sets of icons that the page does not know from the inside. */
    'icon-set': async ({ source }) => (hasSet(source) ? { all: await host.icons.all(source), used: host.icons.used?.(source) } : { all: null }),
    'icon-draw': async ({ source, names, look }) => ({ drawn: hasSet(source) ? await host.icons.draw(source, names, look) : null }),
    'icon-made': async ({ sources, svg, makers }) => ({ made: (await host.icons?.find({ sources: sources.filter(hasSet), svg, makers: makers.map(({ id, called, look }) => ({ called: [...new Set([(id && project.iconAt(id)?.name) ?? [], called].flat())], look })) })) ?? [] }),
    'picture-weigh': ({ all }) => project.images().weigh(all),
    /** Lighter files for pictures of the site, each wherever the code names it. */
    'picture-lighten': ({ pictures, title, page }) =>
      change(async () => {
        const files = []
        for (const one of pictures) files.push(...(await project.images().lighten(one)).files)
        return files
      }, title, page),
    'picture-named': ({ all }) => project.images().named(all),
    /** Pictures of other sites become files of the project. */
    'picture-take': ({ pictures, title, page }) => change(() => project.images().take(pictures), title, page),
    /** Whether something that is being carried can go to a place. */
    fits: async ({ edit, place, clip, seen }) => ({ why: await project.refusal(() => (clip ? project.paste(place, clip, undefined, seen) : project.stageAll(edit))) }),
    /** An app makes samples of its components by itself. */
    samples: async (asked) => (await host.samples?.(asked)) ?? { number: null },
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
    projects: async () => ({ projects: await others(root) }),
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
      return { projects: await others(root) }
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
    paints: (asked) => project.findPaints(asked),
    outcomes: (asked) => project.findOutcomes(asked),
    openers: (asked) => project.findOpeners(asked),
    shapes: (asked) => project.findShapes(asked),
    sheets: () => sheetsOf(project),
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
      if (add || drop) changeConfig(root, { data: options.data })
      sessions.data = { url: options.data?.some((d) => d.url === url) ? url : null, writes: Boolean(writes) }
      sessions.save()
      host.reload()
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
        if (placeOf(task, turn) !== 'off') throw new EditError(`Эта правка уже ${called(host.platform).at}.`)
        return project.made(putOn(task, turn))
      }, undefined, taskOf(id).where?.page),
    /** The code behind an answer is asked for only when somebody wants to read it. */
    'task-code'({ id, turn }) {
      const { patches = [], assets = [] } = taskOf(id).turns[turn] ?? {}
      return { files: [...patches.map(({ file, patch }) => ({ file, patch: plainPatch(patch) })), ...assets.filter(({ kept }) => project.assets.has(kept)).map(({ file, kept }) => ({ file, picture: { kept, bytes: project.assets.read(kept).length } }))] }
    },
    /** Puts one variant on the page in place of another, or takes them all off. */
    'variant-try': ({ group, id = null }) =>
      change(async () => {
        compared.add(group)
        const task = id && taskOf(id)
        if (task && task.status !== 'review') throw new EditError('Этот вариант ещё не готов.')
        if (!task) return takeOff(group)
        return wear(task).catch((error) => {
          if (!(error instanceof BuildError)) throw error
          sendBack(task, answered(task), error)
          throw new EditError('С этим вариантом приложение не собирается. Claude его исправляет.')
        })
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
      const output = await toGo()
      return {
        files: output.map(({ file, before, after, kept }) => ({
          file,
          ...(after === null
            ? { gone: true }
            : kept && isPicture(file)
            ? { picture: { kept, bytes: after.length } }
            : isBytes(file)
            ? { weight: after.length }
            : { patch: createTwoFilesPatch(file, file, String(before ?? ''), String(after), '', '', { context: 2 }).split('\n').slice(4).join('\n') }),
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
    /** An app that has nothing to show cannot be pointed at, so Claude hears what is known of its start. When it was not enough, the same talk goes on. */
    'start-fix'({ start, where, model }) {
      const { text, again, details } = host.stuck(start)
      if (!sessions.current) sessions.create()
      const { current } = sessions
      const known = current.tasks.find((task) => task.about === 'start')
      if (known) tasks.say(known, again, { details })
      else {
        if (unchanged() && !current.tasks.length) sessions.entitle(STARTING)
        const task = tasks.create({ element: null, about: 'start', label: 'Запуск', text, details, where, model: MODELS.includes(model) ? model : null })
        current.tasks.unshift(task)
        tasks.start(task)
      }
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
        const files = new Map([...written].map((file) => [file, project.exists(file) ? fs.readFileSync(path.join(root, file)) : null]))
        for (const { file, after } of await toGo()) files.set(file, after)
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
  /** What there is to do when the server is closed. Whoever listens comes back by themselves, and finds the next one. */
  const ends = [() => closing.abort(), () => deliveries.forEach((d) => d.stop()), () => listeners.forEach((res) => res.end())]
  if (!process.env.TASWEER_OFFLINE) {
    const timer = setInterval(() => listeners.size && look(), 10 * 60_000)
    host.listening.then(look)
    ends.push(() => clearInterval(timer))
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
    host.wrote?.(files)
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

  /** A file of the project has come, gone or changed. */
  const seen = (event, file) => {
    if (!file.startsWith(project.src) && project.rel(file) !== project.head && !project.edits.some((e) => e.file === project.rel(file))) return
    // With a file that has come or gone an import may lead elsewhere.
    if (event !== 'change') project.resolved.clear()
    tell('message')
  }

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
    ends.push(() => watcher.close())
  }

  /** Answers what is asked of the editor, and of the site where the drafts have another answer. The rest is `next`. */
  const handle = async (req, res, next) => {
    const url = addressOf(req.url)
    // The site has its own answer to an address that nobody can read.
    if (!url) return next()
    const base = host.base === '/' ? '' : host.base.replace(/\/$/, '')
    const route = url.pathname.replace(base, '')
    if (!route.startsWith('/__tasweer') || route.startsWith('/__tasweer/data/')) {
      const source = dataSource()
      if (source && allowed(hostIn(req)) && req.headers['sec-fetch-site'] !== 'cross-site') {
        try {
          if (await forward(req, res, route + url.search, source, { writes: sessions.data.writes, onBlocked: (request) => tell('blocked', request) })) return
        } catch (error) {
          return next(error)
        }
      }
      const { behind, plain = (same) => same } = project.known
      const [way, said] = plain(url.pathname + url.search).split(/[?#]/)
      const at = decoded(way.replace(base, ''))
      const shared = project.givenAt(at)
      /** By its place in the code. */
      const own = behind ? behind(way) : at.slice(1)
      // A picture of the drafts. One that has just been written the site may not know yet.
      const shown = isPicture(at) && !url.searchParams.has('import') && [...shared, own].find((file) => file && project.holds(file))
      if (shown) {
        const bytes = project.bytes(shown)
        if (!new URLSearchParams(said).has('v')) given.set(shown, digest(bytes))
        if (project.drawing(shown) || project.asset(shown) || written.has(shown)) {
          res.writeHead(200, { 'content-type': typeOf(shown), 'cache-control': 'no-store', ...ALONE })
          return res.end(bytes)
        }
      }
      for (const file of shared) if (mayHold(file)) phrases.take(file, project.shownText(file))
      // The page may also have asked for the address of a text in the code, and then for the text.
      const text = [...shared, own && isProse(own) && !url.search ? own : null].find((file) => file && !isPicture(file) && !project.isModule(file) && (project.trial.has(file) || project.edits.some((e) => e.file === file)))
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
      if (!allowed(hostIn(req))) return send(403, 'text/plain; charset=utf-8', `Tasweer: адреса ${hostIn(req)} нет в списке urls файла tasweer.json`)
      if (route === '/__tasweer') {
        res.writeHead(302, { location: `${base}/__tasweer/${url.search}` })
        return res.end()
      }
      if (name === 'failing') return send(500, 'application/json', JSON.stringify(FAILED))
      const asset = name || 'index.html'
      if (/^(index\.html|assets\/[\w.-]+)$/.test(asset)) {
        const file = path.join(EDITOR, asset)
        if (!fs.existsSync(file)) return send(503, 'text/plain; charset=utf-8', 'Интерфейс Tasweer не собран. Выполните: npm run build:editor')
        if (asset !== 'index.html') return send(200, TYPES[path.extname(asset)] ?? 'application/octet-stream', fs.readFileSync(file))
        // The texts of the editor speak of a site or of an app from the start.
        return send(200, 'text/html; charset=utf-8', fs.readFileSync(file, 'utf8').replace('<html ', `<html data-platform="${host.platform}" `))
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
        if (!project.assets.has(kept) || !typeOf(kept)) return send(404, 'text/plain', 'Not found')
        res.writeHead(200, { 'content-type': typeOf(kept), 'cache-control': 'max-age=31536000, immutable', ...ALONE })
        return res.end(project.assets.read(kept))
      }
      // One that the project has, by its place there: on the site it may have no address, or one that Vite cannot read.
      const own = name.match(/^own\/(.+)$/)?.[1]
      if (own) {
        const file = project.images().isHere(path.posix.join('/', decodeURIComponent(own)).slice(1))
        if (!file) return send(404, 'text/plain', 'Not found')
        res.writeHead(200, { 'content-type': typeOf(file), 'cache-control': 'max-age=31536000, immutable', ...ALONE })
        return res.end(project.bytes(file))
      }
      if (name === 'stage') {
        const html = await host.stage?.(url)
        return html ? send(200, 'text/html; charset=utf-8', html) : send(404, 'text/plain', 'Not found')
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
        if (origin !== hostIn(req) || !req.headers['content-type']?.startsWith('application/json')) return send(403, 'text/plain', 'Forbidden')
        let raw = ''
        // A letter may be cut in two between pieces of the request.
        req.setEncoding('utf8')
        for await (const chunk of req) raw += chunk
        body = JSON.parse(raw || '{}')
      } else if (!['model', 'diff', 'projects', 'ping'].includes(name)) return send(405, 'text/plain', 'Method not allowed')
      const apart = AT_ONCE.has(name)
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
  }

  host.listening.then((url) => {
    address = url
    if (!url) return
    register({ name: path.basename(root), root, url })
    logger.info(`  \x1b[35m➜\x1b[0m  \x1b[1mTasweer\x1b[0m: ${url}__tasweer/`)
  })

  return {
    project,
    options,
    phrases,
    /** The project as the page has it. */
    get page() {
      return arriving ?? project
    },
    get sessions() {
      return sessions
    },
    dataSource,
    handle,
    allowed,
    seen,
    renew,
    isOld,
    /** Says that a request of the site was not let through: it would have changed something where the data come from. */
    blocked: (request) => tell('blocked', request),
    /** The page cannot change these words by itself, so it gets them in the usual way. */
    lost: ({ id }) => refresh(phrases.lost(id), false),
    close: () => ends.forEach((end) => end()),
  }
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
