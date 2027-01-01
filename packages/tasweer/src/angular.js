// A site on Angular. Its builder runs in a process of its own, and this one stands in front of it: what is asked of the editor goes to the desk,
// and the rest to Angular. That one gets the files of the site with our marks in them, and with the drafts, which lie beside the site.
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pageScript, stagedScript, waitScript } from './angular/page.js'
import { Stage } from './angular/stage.js'
import { commonSheets, configOf, fileOf, sharesOf, siteIn } from './angular/workspace.js'
import { BARE, LINE, notePage } from './apart.js'
import { aside, built } from './aside.js'
import { latest, launch } from './child.js'
import { readConfig } from './config.js'
import { addedAt, changedAt, Copies, revOf } from './copies.js'
import { openDesk } from './desk.js'
import { preview } from './draft.js'
import { dress, frontOf, isForPage, launcher, scriptsOf } from './front.js'
import { IconBook } from './iconbook.js'
import { asked as needed } from './packages.js'
import { listen } from './ports.js'
import { proxyTo } from './proxy.js'
import { shim } from './remote.js'
import { resolver } from './resolve.js'
import { linesTo } from './socket.js'
import { decoded, isPicture } from './sources.js'
import { states } from './states.js'
import { watch } from './watch.js'

const [RUN, HOOK] = ['./angular/run.js', './angular/hook.cjs'].map((file) => fileURLToPath(new URL(file, import.meta.url)))
const { version } = createRequire(import.meta.url)('../package.json')
const FIRST = 4200
/** Settings are often saved several times in a row. */
const SETTLED = 300
/** Files too: with another branch hundreds of them come and go at once. What is gone in the middle of it is looked for again so many times. */
const [TOGETHER, AGAIN] = [20, 5]
/** What has failed to start gets another try only after a while. */
const REST = 10_000
/** So long it may take to learn that Angular has ended, once nobody answers there. */
const MOMENT = 2000
/** Angular reads these only when it starts, in the project itself or in the folder of the site. */
const SETTINGS = /^(\.?angular\.json|tsconfig[\w.-]*\.json|\.?postcss(rc)?(\.config)?\.json|\.browserslistrc|proxy\.conf\.\w+)$/
/** For these it looks only then too, but Tailwind itself takes note of what is in them. */
const FOUND = /^tailwind\.config\.\w+$/
const HIDDEN = /(^|\/)\.(angular\.json|postcssrc\.json|browserslistrc)$/

const isCode = (file) => /\.(?:[cm]?ts|html?)$/.test(file)
/** Whether what Angular says is about one of these files. It leaves the end of a name out where the code does. */
const namesAny = (why, files) => [...files].some((file) => new RegExp(`(^|["'\\s(])${file.replace(/\.[cm]?[jt]s$/, '').replace(/[^\w/]/g, '\\$&')}(\\.[cm]?[jt]s)?(?=["':\\s)]|$)`).test(why))
/** So long Angular may take to put the site together once more. */
const PATIENCE = 60_000

/** What Angular keeps from one start to the next has our marks in it, so every version of Tasweer has a place of its own for that. */
function keptAt(root) {
  const all = built(root, 'angular')
  for (const one of fs.readdirSync(all)) if (one !== version) fs.rmSync(path.join(all, one), { recursive: true, force: true })
  return built(root, `angular/${version}`)
}

/**
 * What Angular is to get in place of the files on the disk, by the names that those files have beside the site.
 * @param {Stage | null} stage components on their own, if somebody wants to see them
 * @param {string} main the file that starts the site
 */
function copiesOf(project, stage, main) {
  const wanted = new Map([...(stage?.codes ?? [])].map(([file, code]) => [addedAt(file), code]))
  if (stage) wanted.set(changedAt(main), JSON.stringify({ rev: revOf(project.disk(main)), code: project.text(main) + stage.added }))
  project.follow(project.scan().mods)
  project.keepUses()
  for (const file of new Set([...project.edits.map((e) => e.file), ...project.trial.keys()])) {
    const drawn = isPicture(file) && project.drawing(file)
    if (drawn) wanted.set(addedAt(file), project.assets.read(drawn))
    if (isPicture(file)) continue
    const isNew = !project.exists(file)
    const was = project.disk(file)
    let text
    if (!project.isModule(file)) text = project.shownText(file) ?? was
    else {
      const mod = isNew ? project.read(file) : project.readOrNull(file)
      // Angular says better what is wrong with the file.
      if (!mod) continue
      const shown = project.shown(mod)
      if (!isNew && shown === mod) continue
      text = preview(shown).code
    }
    if (stage && file === main) text += stage.added
    if (isNew) wanted.set(addedAt(file), text)
    else if (text !== was) wanted.set(changedAt(file), JSON.stringify({ rev: revOf(was), code: text }))
  }
  return wanted
}

/**
 * Starts the site with the editor in front of it.
 * @param {string} root
 * @param {{ port?: number, isOnly?: boolean, env: NodeJS.ProcessEnv }} how
 * @returns {Promise<{ url: string, close(): void }>}
 */
export async function openAngular(root, { port: given, isOnly = false, env }) {
  // In a folder of their own: Tailwind looks after all that lies beside them.
  const [classFile, touchFile] = ['tasweer-classes.txt', 'tasweer-touch.css'].map((name) => path.join(aside(root, 'styles'), name))
  for (const file of [classFile, touchFile]) if (!fs.existsSync(file)) fs.writeFileSync(file, '')
  const copies = new Copies(root, { isExact: true })
  const settings = () => readConfig(root)
  let site = siteIn(root, settings().project)

  /** The Angular that runs, or is about to. */
  let running = null
  /** The way to it, once it answers. */
  let proxy = null
  /** Somebody waits for it, and why it has not come the last time. */
  let coming = null
  let failure = null
  /** @type {Awaited<ReturnType<typeof openDesk>> | null} */
  let desk = null
  let watcher = null
  /** @type {Stage | null} */
  let stage = null
  /** How often Angular has been told of something, what of that it has made something of, and who waits for that. */
  let turn = 0
  let made = 0
  let askers = []
  /** Whether it puts the site together just now. */
  const isBusy = () => running !== null && made < turn

  const bare = (req) => (req.headers[BARE] = '1')
  const front = frontOf({ base: () => site.base, bare, hasSamples: false })
  const lines = linesTo(() => {})
  const reload = () => lines.send('reload')

  /** Hands a question on to Angular. When that one ends by itself, it is known here a moment later, and the question goes to the one that takes its place. */
  const hand = (req, res) =>
    proxy.request(req, res, async (error) => {
      await Promise.race([running?.gone, new Promise((done) => setTimeout(done, error.code === 'ECONNREFUSED' ? MOMENT : 0))])
      await there()
      if (!res.destroyed) proxy ? proxy.request(req, res) : noSite(res)
    })
  const noSite = (res) => {
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(notePage(failure?.waits ? 'Сайт не собрался' : 'Сайт не запустился', failure?.why ?? '', waitScript(site.base)))
  }
  const noStage = (res, why) => {
    if (!res.headersSent) res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(notePage('Компоненты здесь отдельно не показать', why))
  }
  /** Components on their own, on a page that nobody has made anything of yet. */
  const showStage = async (req, res, how) => {
    await there()
    if (res.destroyed) return
    const why = proxy ? await stage.open() : ''
    // Another Angular may have come meanwhile.
    await there()
    if (why !== null || !proxy) return noStage(res, why || (failure?.why ?? ''))
    req.url = `${site.base}index.html`
    bare(req)
    dress(req, res, () => head(how))
    hand(req, res)
  }
  const answer = (req, res) => {
    const { pathname, searchParams } = new URL(req.url.replace(/^\/+/, '/'), 'http://localhost')
    if (pathname === `${site.base}__tasweer/stage`) return void showStage(req, res, searchParams.has('plain') ? 'plain' : 'inside').catch((error) => noStage(res, error.message))
    front.handle(req, res, async () => {
      await there()
      if (!res.destroyed) proxy ? hand(req, res) : noSite(res)
    })
  }
  const upgrade = async (req, socket, head) => {
    // Whoever is gone before anybody listens to the line would end all of this.
    socket.on('error', () => {})
    if (req.url === site.base.replace(/\/$/, '') + LINE) return lines.accept(req, socket, head, (host) => desk?.allowed(host) ?? false)
    await there()
    proxy ? proxy.upgrade(req, socket, head) : socket.destroy()
  }
  const serve = () => Object.assign(http.createServer(answer).on('upgrade', upgrade), { requestTimeout: 0 })
  const server = serve()
  const port = await listen(server, given ?? site.port ?? FIRST, isOnly)
  /** Names besides localhost that the site may be edited at. Where one is an address of this computer, that has to be listened at too. */
  const hosts = (settings().urls ?? []).filter(({ mode }) => mode === 'code').map(({ url }) => new URL(url).hostname)
  const ours = Object.values(os.networkInterfaces()).flat().filter(({ internal }) => !internal).map(({ address }) => address)
  const servers = [server, ...hosts.filter((host) => ours.includes(host)).map((host) => serve().on('error', (error) => console.error(`  Tasweer: сайт не открыть по адресу ${host}: ${error.message}`)).listen(port, host))]

  /** Where Angular looks for the settings of the styles: in the folder of the site first. */
  const homesOf = ({ home }) => [...(home ? [path.join(root, home)] : []), root]
  /** What is in the project, with what the drafts add to it. */
  const filesNow = () => {
    const { page: project } = desk
    return [...new Set([...(watcher?.files().map((file) => project.rel(file)) ?? []), ...project.edits.map((e) => e.file)])]
  }
  const resolve = resolver(root, { isThere: (file) => desk?.page.created().includes(desk.page.rel(file)) ?? false, configs: () => site.configs })
  /**
   * Puts down what is to be on the page, and tells Angular of all that is another one now.
   * @returns {Promise<string | null>} what is wrong with the site, once it has been built like that
   */
  const lay = () => {
    const { page: project } = desk
    const classes = project.draftClasses().join('\n')
    const isNew = fs.readFileSync(classFile, 'utf8') !== classes
    if (isNew) fs.writeFileSync(classFile, classes)
    const changed = copies.keep(copiesOf(project, stage.isOn ? stage : null, site.main), { isBusy: isBusy() })
    if (!running || !(changed.length || isNew)) return Promise.resolve(null)
    running.say({ changed, classes: isNew, turn: ++turn })
    return new Promise((done) => {
      const timer = setTimeout(done, PATIENCE, 'Angular долго не отвечает.')
      askers.push({ turn, done: (why) => (clearTimeout(timer), done(why)) })
    })
  }
  const answered = ({ turn, why }) => {
    made = turn
    for (const one of askers) if (one.turn <= turn) one.done(why)
    askers = askers.filter((one) => one.turn > turn)
  }
  /** What Angular has made of the site, and of all that it has been told until then. */
  const rebuilt = (about) => {
    answered(about)
    // It never forgets that something could not be found, not even when nobody asks for it any more.
    if (about.why && namesAny(about.why, copies.dropped)) return again()
    if (copies.leaving.size && !isBusy()) layLater()
  }
  /** Ends the Angular that runs. Whoever waits for an answer of it gets none. */
  const leave = () => {
    const last = running
    running = proxy = null
    last?.stop()
    answered({ turn, why: null })
  }
  let laying = null
  /** The same once somebody else has changed something. */
  const layLater = (tries = AGAIN, wait = TOGETHER) => {
    laying ??= setTimeout(() => {
      laying = null
      try {
        // With the last draft written down nothing has to lie beside the site any more.
        if (desk && (desk.project.edits.length || copies.there.size)) lay()
      } catch (error) {
        tries ? layLater(tries - 1, wait * 2) : console.error(error)
      }
    }, wait)
  }

  /** The file that an address of the site stands for. A picture of a style sheet has nothing but its name there. */
  const behind = (address) => {
    const at = `/${decoded(address.split(/[?#]/)[0]).slice(site.base.length)}`
    if (!at.startsWith(`/${site.media}/`)) return fileOf(site, at)
    const name = path.posix.basename(at)
    // What the site gives out as it is has an address of its own as a rule.
    const isOut = (file) => desk.page.addressAt(file) !== null
    const all = filesNow().filter(isPicture).sort((a, b) => isOut(a) - isOut(b))
    return [name, name.replace(/-[A-Z\d]{8}(?=\.\w+$)/, '')].map((one) => all.find((file) => path.posix.basename(file) === one)).find(Boolean) ?? null
  }
  const icons = new IconBook((source) => path.join(root, desk.page.iconsIn(source) ?? 'package.json'), 'angular')

  const openHere = async (listening) => {
    desk = await openDesk({
      platform: 'angular',
      title: 'Angular',
      root,
      base: site.base,
      src: site.src,
      known: { made: () => site.made, homes: homesOf(site), configs: () => site.configs, shares: sharesOf(site), head: site.index ?? undefined, relative: site.relative, addressed: /^/, behind, sheets: () => commonSheets(root, site) },
      logger: { info: console.log, error: console.error },
      listening,
      resolve: async (source, importer) => resolve(source, importer),
      async refresh(files, said) {
        if (stage.isOn) await stage.draw()
        lay()
        // What the site gives out as it is goes by no news.
        if (files.some((file) => (isPicture(file) ? desk.isOld(file) : !said.has(file) && desk.page.addressAt(file) !== null))) reload()
      },
      reload,
      send: lines.send,
      modules: () => [],
      icons,
      loaded: () => filesNow().filter((file) => /\.(json|md)$/.test(file) && desk.page.addressAt(file) !== null).map((file) => path.join(root, file)),
    })
    stage = new Stage({ project: () => desk.page, about: () => ({ main: site.main, packages: needed(root) }), lay })
    lay()
    watcher ??= watch(root, (event, file) => {
      const rel = path.relative(root, file).split(path.sep).join('/')
      const name = rel.startsWith(`${site.home}/`) ? rel.slice(site.home.length + 1) : rel
      if (SETTINGS.test(name) || site.read.includes(rel) || (event !== 'change' && FOUND.test(name))) return again()
      if (!desk) return // Another one is about to take a look at everything.
      desk.seen(event, file)
      if (isPicture(rel)) desk.renew([rel])
      if (isCode(rel)) stage.renew(rel, layLater)
      layLater()
    }, { besides: HIDDEN })
  }

  /** What every page of the site runs before its own code. `staged` tells one with components on their own what is to be around them. */
  const head = (staged) => {
    const source = desk.dataSource()
    return scriptsOf([...(staged ? [{ children: stagedScript(staged) }] : []), { children: pageScript(site.base) }, ...(source ? [{ children: shim(site.base, source, desk.sessions.data.writes) }] : []), { children: states(site.base) }, { children: launcher(site.base) }])
  }

  /** Tells the desk that the site answers. It may take more than one start until then. */
  let arrived = () => {}
  const opened = (at) => {
    failure = null
    proxy = proxyTo(at, (error) => `Angular не отвечает. ${error.message}`)
  }
  /** What the desk has to know of the site from the beginning. */
  const about = () => JSON.stringify([site.base, site.home, site.src, site.index, site.relative, site.assets])
  /** Starts Angular, in the place of the one that runs. */
  const begin = latest(async () => {
    const was = about()
    // Settings that cannot be read would stop "ng serve" too. The page says what is wrong with them.
    leave()
    site = siteIn(root, settings().project)
    const url = `http://localhost:${port}${site.base}`
    if (desk && was !== about()) front.closed(), (desk = null)
    // The drafts have to lie there before Angular looks at the first file.
    if (!desk) await openHere(new Promise((done) => (arrived = done)))
    front.opened({ desk, head: () => head() })
    const { name, configuration, builder, index } = site
    // This one counts from the beginning, and has the site to put together first.
    ;[turn, made] = [0, -1]
    copies.dropped.clear()
    const mine = (running = launch(RUN, {
      title: 'Angular',
      before: [...(site.heap ? [`--max-old-space-size=${site.heap}`] : []), '--require', HOOK],
      settings: { root, homes: homesOf(site), configs: site.configs, config: configOf(root), name, configuration, builder, base: site.base, given: site.given, hosts, allowed: site.allowed, index, assets: sharesOf(site).filter(({ fits }) => !fits).map(({ folder }) => folder), classFile, touchFile, cache: keptAt(root) },
      env: { ...env, NG_CLI_ANALYTICS: 'false', PORT: '' },
      heard(what, about) {
        if (running !== mine) return
        if (what === 'built') return rebuilt(about)
        if (what !== 'ready') return
        // What was wrong in the code is mended now.
        opened(about)
        reload()
      },
    }))
    mine.gone.then((isLost) => {
      if (running !== mine || !isLost) return
      leave()
      // Nobody waits any more for the code to be mended.
      if (failure?.waits) failure = null
    })
    try {
      opened(await mine.ready)
    } catch (error) {
      if (!error.waits) throw error
      // The editor is there all the same, and Angular goes on when the code is mended.
      failure = { why: error.message, waits: true, at: Date.now() }
    }
    arrived(url)
    return url
  })
  /** The same while somebody may be waiting for a page. */
  const start = () => {
    failure = null
    const mine = begin()
    const done = (coming = mine.then(() => {}, (error) => (failure = { why: error.message, at: Date.now() })).then(() => {
      if (coming === done) coming = null
    }))
    return mine
  }
  /** Angular may have ended by itself. Whoever wants to see a page then gets another one, unless it has just failed to start or waits for the code to be mended. */
  const there = async () => {
    if (!proxy && !coming && !failure?.waits && !(failure && Date.now() - failure.at < REST)) start().catch(() => {})
    while (coming) await coming
  }
  let timer
  const again = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      resolve.renew()
      start().catch((error) => console.error(`\n  Tasweer: ${error.message}\n`)).then(reload)
    }, SETTLED)
  }
  const stop = () => running?.stop()
  process.on('exit', stop)
  const close = () => {
    clearTimeout(timer)
    clearTimeout(laying)
    process.off('exit', stop)
    front.closed()
    watcher?.close()
    leave()
    lines.close()
    icons.close()
    for (const one of servers) one.close()
  }
  try {
    return { url: await start(), close }
  } catch (error) {
    close()
    throw error
  }
}
