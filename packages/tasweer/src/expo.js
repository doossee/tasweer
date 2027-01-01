// An app on React Native and Expo, shown the way it is in a browser. Expo runs in a process of its own, and this one stands in front of it: what is
// asked of the editor goes to the desk, and the rest to Expo. That one asks here for the code of the app, and gets it with our marks and with the drafts.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LINE, notePage } from './apart.js'
import { aside } from './aside.js'
import { latest, launch } from './child.js'
import { addedAt, Copies } from './copies.js'
import { openDesk } from './desk.js'
import { preview } from './draft.js'
import { StartError } from './errors.js'
import { fillDocument } from './expo/document.js'
import { named } from './expo/news.js'
import { outsideScript } from './expo/outside.js'
import { pageScript, waitScript } from './expo/page.js'
import { pagesIn } from './expo/pages.js'
import { Cookies, goOut, OUT } from './flutter/outside.js'
import { frontOf, launcher, scriptsOf } from './front.js'
import { IconBook } from './iconbook.js'
import { ENDS } from './native/files.js'
import { NativeIcons } from './native/letters.js'
import { ASSETS, plainAddress, unscaled } from './native/pictures.js'
import { signLooks } from './native/places.js'
import { srcOf } from './platforms/expo.js'
import { listen } from './ports.js'
import { proxyTo } from './proxy.js'
import { shim } from './remote.js'
import { resolver } from './resolve.js'
import { linesTo } from './socket.js'
import { decoded, isPicture } from './sources.js'
import { states } from './states.js'
import { watch, watchPackages } from './watch.js'

const [RUN, HOOK] = ['./expo/run.js', './expo/hook.cjs'].map((file) => fileURLToPath(new URL(file, import.meta.url)))
const BASE = '/'
const FIRST = 8081
/** Settings are often saved several times in a row. */
const SETTLED = 300
/** What has failed to start gets another try only after a while. */
const REST = 10_000
/** So long it may take to learn that Expo has ended, once nobody answers there. */
const MOMENT = 2000
/** So often a question is asked again of the Expo that has taken the place of the one that it has gone to. */
const TRIES = 2
/** Expo and Metro read these only when they start. */
const HIDDEN = /^\.babelrc(\.\w+)?$/
const SETTINGS = /^(app\.json|app\.config\.\w+|(metro|babel|tailwind|postcss)\.config\.\w+|\.babelrc(\.\w+)?|package\.json)$/
/** What Expo says of itself: where it stands is no place for anybody else. How far it has come would fill the whole window, where each word of that gets a line. */
const OWN_WORDS = /^(Starting project at |Starting Metro Bundler|Skipping TypeScript setup|Waiting on |Logs for your project will appear below|› |.*[░▓]{9,} +[\d.]+% )/
/** What an app on a phone says of itself to servers when it says nothing. */
const BY = 'okhttp/4.12.0'
/** Folders that are made of the app, and none of its code. */
const MADE = ['ios', 'android', 'dist', 'web-build', '.expo']
/** What an app asks another server with goes through here in one header, see expo/outside.js. */
const MOST_ASKED = 256 * 1024

/**
 * Starts the app with the editor in front of it.
 * @param {string} root
 * @param {{ port?: number, isOnly?: boolean, env: NodeJS.ProcessEnv }} how
 * @returns {Promise<{ url: string, close(): void }>}
 */
export async function openExpo(root, { port: given = FIRST, isOnly = false, env }) {
  const copies = new Copies(root, { isExact: true })
  const classFile = path.join(aside(root, 'styles'), 'tasweer-classes.txt')
  fs.writeFileSync(classFile, '')
  /** The Expo that runs, or is about to, with what it says of its settings. */
  let running = null
  let config = null
  /** The way to it, once it answers. */
  let proxy = null
  /** Somebody waits for it, and why it has not come the last time. */
  let coming = null
  let failure = null
  /** @type {Awaited<ReturnType<typeof openDesk>> | null} */
  let desk = null
  let watcher = null
  let packages = null

  const front = frontOf({ base: () => BASE, hasSamples: false })
  /** How many times something has been edited. Each page is told, see expo/page.js. */
  let changes = 0
  const lines = linesTo((event, _, answer) => event === 'changes' && answer(event, changes))
  const reload = () => lines.send('reload')

  /** Hands a question on to Expo. When that one ends, by itself or for the sake of other settings, the question goes to the one that takes its place. */
  const hand = (req, res, tries = TRIES) =>
    proxy.request(req, res, async (error, isIdle) => {
      if (!tries) return noApp(res, `Expo не отвечает. ${error.message}`)
      // That it has ended by itself is known here a moment later.
      if (!isIdle) await Promise.race([running?.gone, new Promise((done) => setTimeout(done, MOMENT))])
      await there()
      if (!res.destroyed) proxy ? hand(req, res, tries - 1) : noApp(res)
    })
  const noApp = (res, why = failure?.why ?? '') => {
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(notePage('Приложение не запустилось', why, waitScript(BASE)))
  }
  const cookies = new Cookies()
  const answer = (req, res) => {
    // The app asks another server.
    if (req.url.startsWith(OUT)) return void (desk?.allowed(req.headers.host) ? goOut(req, res, { by: BY, cookies }) : res.writeHead(403).end())
    front.handle(req, res, async () => {
      await there()
      if (!res.destroyed) proxy ? hand(req, res) : noApp(res)
    })
  }
  const upgrade = async (req, socket, head) => {
    // Whoever is gone before anybody listens to the line would end all of this.
    socket.on('error', () => {})
    if (req.url === LINE) return lines.accept(req, socket, head, (host) => desk?.allowed(host) ?? false)
    await there()
    proxy ? proxy.upgrade(req, socket, head) : socket.destroy()
  }
  const server = Object.assign(http.createServer({ maxHeaderSize: MOST_ASKED }, answer).on('upgrade', upgrade), { requestTimeout: 0 })
  const port = await listen(server, given, isOnly)

  /** What is in the project, with what the drafts add to it. */
  const filesNow = () => {
    const { page: project } = desk
    return [...new Set([...(watcher?.files().map((file) => project.rel(file)) ?? []), ...project.edits.map((e) => e.file)])]
  }
  const resolve = resolver(root, { isThere: (file) => desk?.page.created().includes(desk.page.rel(file)) ?? false, ends: ENDS })

  /** What the page gets in the place of a file: our marks are in it, and the drafts. Null for the file as it is. */
  const codeOf = (file) => {
    const { page: project } = desk
    if (!project.isModule(file)) return looks && file === sheetNow() ? `${project.shownText(file) ?? fs.readFileSync(path.join(root, file), 'utf8')}\n/* ${looks} */` : project.shownText(file)
    const mod = project.exists(file) ? project.readOrNull(file) : project.read(file)
    // Metro says better what is wrong with it.
    if (!mod) return null
    project.follow(new Map([[file, mod]]))
    const shown = project.shown(mod)
    return preview(shown, null, (s) => {
      signLooks(s, shown)
      fillDocument(s, shown, root)
    }).code
  }
  const said = ({ id, file }) => {
    let text = null
    try {
      text = codeOf(file)
    } catch (error) {
      console.error(`[tasweer] ${error.stack}`)
    }
    running?.say({ code: { id, text } })
  }
  /** Files that only the drafts have, and where the pictures of the drafts lie. */
  const addedNow = () => {
    const { page: project } = desk
    const edited = [...new Set([...project.edits.map((e) => e.file), ...project.trial.keys()])]
    const drawn = edited.filter((file) => isPicture(file) && project.drawing(file))
    copies.keep(new Map(drawn.map((file) => [addedAt(file), project.assets.read(project.drawing(file))])))
    return { born: edited.filter((file) => !isPicture(file) && !project.exists(file)), drawn: drawn.map((file) => [file, addedAt(file)]) }
  }

  /** The sheet that asks for Tailwind. */
  const sheetNow = () => { const full = desk.page.cssFile(); return full ? desk.page.rel(full) : null }
  /** How many times there were other classes. With the same text a sheet is the same one for Metro, and it would go on with the old styles. */
  let looks = 0
  /** Puts down the classes that only the drafts have. When there are others now, the sheet is returned whose styles have to be made anew. */
  const layClasses = () => {
    const sheet = sheetNow()
    const classes = sheet ? desk.page.draftClasses().join('\n') : ''
    if (fs.readFileSync(classFile, 'utf8') === classes) return []
    fs.writeFileSync(classFile, classes)
    looks++
    return [sheet].filter(Boolean)
  }

  /** The file that an address of the app stands for. */
  const behind = (address) => {
    const at = decoded(new URL(plainAddress(address), 'http://localhost').pathname)
    if (!at.startsWith(ASSETS)) return at.slice(1)
    const place = at.slice(ASSETS.length)
    const file = place.startsWith(addedAt('')) ? place.slice(addedAt('').length) : place
    return desk.page.holds(unscaled(file)) ? unscaled(file) : file
  }
  const beside = (source) => path.join(root, desk.page.iconsIn(source) ?? 'package.json')
  const icons = new NativeIcons(new IconBook(beside, 'native'), (source) => path.dirname(beside(source)))

  const openHere = async (listening) => {
    desk = await openDesk({
      platform: 'expo',
      title: 'React Native (Expo)',
      root,
      base: BASE,
      publicDir: path.join(root, 'public'),
      src: srcOf(root),
      known: { loose: true, native: true, made: () => MADE, plain: plainAddress, behind, ...(config.routes && { pages: () => pagesIn(filesNow(), config.routes) }) },
      logger: { info: console.log, error: console.error },
      listening,
      resolve: async (source, importer) => resolve(source, importer),
      async refresh(files) {
        running?.say({ added: addedNow(), changed: [...files, ...layClasses()] })
        lines.send('changes', ++changes)
        // What the app gives out as it is goes by no news, and a picture under the name of another one has the same address.
        if (files.some((file) => file.startsWith('public/') || (isPicture(file) && desk.page.exists(file)))) reload()
      },
      wrote: () => running?.say({ added: addedNow(), changed: layClasses() }),
      reload,
      send: lines.send,
      modules: () => [],
      icons,
      loaded: () => [],
    })
    watcher ??= watch(root, (event, file) => {
      const rel = path.relative(root, file).split(path.sep).join('/')
      if (SETTINGS.test(rel)) return again()
      if (/^[tj]sconfig\b.*\.json$/.test(rel)) resolve.renew()
      desk?.seen(event, file)
      if (isPicture(rel)) desk?.renew([rel])
      // Expo and what works with it write these themselves, some of them at each start.
      if (!rel.endsWith('.d.ts')) moved()
    }, { besides: HIDDEN, made: MADE })
    packages ??= watchPackages(root, moved)
  }

  /** What every page of the app runs before its own code. */
  const head = (at, status) => {
    const source = desk.dataSource()
    return scriptsOf([{ children: pageScript(BASE, at, status < 500) }, { children: outsideScript }, ...(source ? [{ children: shim(BASE, source, desk.sessions.data.writes) }] : []), { children: states(BASE) }, { children: launcher(BASE) }])
  }

  /** Tells the desk that the app answers. It may take more than one start until then. */
  let arrived = () => {}
  let isOpened = false
  /** Ends the Expo that runs. */
  const leave = () => {
    const last = running
    running = proxy = null
    last?.stop()
  }
  /** Starts Expo, in the place of the one that runs. */
  const begin = latest(async () => {
    leave()
    const url = `http://localhost:${port}${BASE}`
    const mine = (running = launch(RUN, {
      title: 'Expo',
      before: ['--require', HOOK],
      settings: { root, port, classFile },
      env,
      line: (text) => (OWN_WORDS.test(text) ? null : text),
      heard(what, about) {
        if (running === mine && what === 'wants') said(about)
      },
    }))
    let since = Infinity
    mine.gone.then((isLost) => {
      if (running !== mine || !isLost) return
      leave()
      // The pages that are open hear of nothing any more. One that ends again and again is left alone.
      if (Date.now() - since > REST) reload()
    })
    config = await mine.config
    if (config.bundler === 'webpack') {
      leave()
      throw new StartError('это приложение собирает для браузера webpack, а Tasweer работает с Metro. Поставьте в app.json "web": { "bundler": "metro" } и запустите снова.')
    }
    if (!desk) await openHere(new Promise((done) => (arrived = done)))
    layClasses()
    mine.say({ added: addedNow() })
    const at = await mine.ready
    since = Date.now()
    arrived(url)
    proxy = proxyTo(at, (error) => `Expo не отвечает. ${error.message}`, named)
    front.opened({ desk, head, turn: () => changes })
    isOpened = true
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
  /** Expo may have ended by itself. Whoever wants to see a page then gets another one, unless it has just failed to start. */
  const there = async () => {
    if (!proxy && !coming && !(failure && Date.now() - failure.at < REST)) start().catch(() => {})
    while (coming) await coming
  }
  let timer = null
  /** Its settings are read only when it starts. */
  const again = (after = SETTLED) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      resolve.renew()
      start().catch((error) => console.error(`\n  Tasweer: ${error.message}\n`)).then(reload)
    }, after)
  }
  /** A file or a package is another one now. That may be what Expo has stumbled over, or what a page lacks that could not be made. */
  const moved = () => {
    lines.send('moved')
    if (failure && !coming && !timer) again(Math.max(SETTLED, failure.at + REST - Date.now()))
  }
  const stop = () => running?.stop()
  process.on('exit', stop)
  const close = () => {
    clearTimeout(timer)
    process.off('exit', stop)
    // Where Expo has never answered nobody else has heard of the desk.
    isOpened ? front.closed() : desk?.close()
    watcher?.close()
    packages?.close()
    leave()
    lines.close()
    icons.close()
    server.close()
  }
  try {
    return { url: await start(), close }
  } catch (error) {
    close()
    throw error
  }
}
