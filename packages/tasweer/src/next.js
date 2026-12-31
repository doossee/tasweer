// A site on Next. Next runs in a process of its own, and this one stands in front of it: what is asked of the editor goes to the desk, and
// the rest to Next. Files that have drafts in them lie beside the site, where Next finds them by a loader of ours.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import MagicString from 'magic-string'
import { aside, built } from './aside.js'
import { TOLD, toldOf } from './answers.js'
import { readConfig } from './config.js'
import { openDesk } from './desk.js'
import { preview } from './draft.js'
import { StartError } from './errors.js'
import { dress, frontOf, isForPage, launcher, scriptsOf, stateOf } from './front.js'
import { IconBook } from './iconbook.js'
import { launch } from './next/child.js'
import { addedAt, changedAt, Copies, revOf } from './next/copies.js'
import { Media, withoutService } from './next/media.js'
import { askElsewhere } from './next/moved.js'
import { LINE, notePage, pageScript } from './next/page.js'
import { pagesIn } from './next/pages.js'
import { Sides } from './next/sides.js'
import { openFrame, Stage, STAGE } from './next/stage.js'
import { parseSource } from './nodes.js'
import { srcOf } from './platforms/next.js'
import { proxyTo } from './proxy.js'
import { shim } from './remote.js'
import { resolver } from './resolve.js'
import { linesTo } from './socket.js'
import { isPicture, names } from './sources.js'
import { STATE_TOLD, states } from './states.js'
import { watch } from './watch.js'

const LOADER = fileURLToPath(new URL('./next/loader.cjs', import.meta.url))
const { version } = createRequire(import.meta.url)('../package.json')
/** Next goes on to the next number when somebody else is at this one, and so does this. */
const [FIRST, TRIED] = [3000, 50]
/** Settings are often saved several times in a row. */
const SETTLED = 300
/** Files too: with another branch hundreds of them come and go at once. What is gone in the middle of it is looked for again so many times. */
const [TOGETHER, AGAIN] = [20, 5]
/** A page that has not begun so long after its data were asked for is not going to. */
const STILL = 2500
/** What has failed to start gets another try only after a while. */
const REST = 10_000
/** So long it may take to learn that Next has ended, once nobody answers there. */
const MOMENT = 2000
/** So long somebody waits for a page of the site before saying that there is none. */
const PATIENCE = 60_000
/** Tells the page that it is the one with components on their own. What Next says of the rest of the site is of no use there. */
const ON_STAGE = `globalThis.tasweerStaged = () => true
document.head.append(Object.assign(document.createElement('style'), { textContent: 'nextjs-portal { display: none !important }' }))`
/** What an import of a picture is to Next, and what takes it. */
const PICTURES = { address: 'src', tag: 'Image', from: 'next/image', takes: /^next\/(legacy\/)?image$/ }
const isStyle = (file) => /\.(css|scss|sass|less)$/.test(file)
/** The way from a folder to a file, as an import has it. */
const beside = (dir, file) => path.posix.relative(dir, file).replace(/^(?!\.\.?\/)/, './')
const isCode = (file) => /\.[cm]?[jt]sx?$/.test(file)

/** Somebody may be at a port at all addresses of the computer. A Mac would still give us the one of "localhost", and take it from them. */
async function isTaken(port) {
  for (const host of ['0.0.0.0', '::']) {
    const probe = net.createServer()
    const code = await new Promise((done) => probe.once('error', ({ code }) => done(code)).listen({ port, host, exclusive: true }, () => probe.close(() => done(null))))
    if (code === 'EADDRINUSE') return true
  }
  return false
}

/** Takes the first port that is free. */
async function listen(server, wanted, isOnly) {
  for (let port = wanted; ; port++) {
    try {
      if (await isTaken(port)) throw Object.assign(new Error('taken'), { code: 'EADDRINUSE' })
      await new Promise((done, fail) => server.once('error', fail).listen(port, 'localhost', () => (server.off('error', fail), done())))
      return port
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || isOnly || port >= wanted + TRIED) throw error.code === 'EADDRINUSE' ? new StartError(`порт ${port} занят другой программой.`) : error
    }
  }
}

/** The checks of the project look through every folder that they are not told to leave out. */
const UNCHECKED = '/* eslint-disable */ '

/**
 * What the page is to be made of in place of the files on the disk, by the names that those files have beside the site.
 * @param {{ code: string, frames: string[] } | null} stage components on their own, and the files that show them in the place of a page
 */
function copiesOf(project, resolve, stage) {
  const { root } = project
  const wanted = new Map(stage ? [[addedAt(STAGE), UNCHECKED + stage.code]] : [])
  const frames = stage?.frames ?? []
  const edited = [...new Set([...project.edits.map((e) => e.file), ...project.trial.keys()])]
  const pictures = edited.filter((file) => isPicture(file) && project.drawing(file))
  for (const file of pictures) wanted.set(addedAt(file), project.assets.read(project.drawing(file)))
  const files = edited.filter((file) => !isPicture(file))
  const added = files.filter((file) => !project.exists(file))
  const moved = new Set([...pictures, ...added])

  const make = (file) => {
    const isNew = added.includes(file)
    const home = path.posix.dirname(isNew ? addedAt(file) : file)
    let isOther = isNew
    /** Where the file behind an import lies for the page. One that lies elsewhere itself has to name all of the project from there. */
    const nameOf = (source) => {
      const full = /^(https?:)?\/\//.test(source) ? null : resolve(source, path.join(root, file))
      const to = full && !full.includes('/node_modules/') ? project.rel(full) : null
      if (!to || !(moved.has(to) || isNew)) return null
      isOther = true
      return moved.has(to) ? addedAt(to) : to
    }
    if (project.isModule(file)) {
      const mod = isNew ? project.read(file) : project.readOrNull(file)
      // Next says better what is wrong with the file.
      if (!mod) return
      project.follow(new Map([[file, mod]]))
      const shown = project.shown(mod)
      const { code, map } = preview(shown, null, (s) => {
        if (moved.size) askElsewhere(s, shown.ast, nameOf, home)
        if (frames.includes(file) && openFrame(s, shown.ast, beside(home, addedAt(STAGE)))) isOther = true
      })
      if (isNew) return void wanted.set(addedAt(file), UNCHECKED + code)
      const full = path.join(root, file)
      if (isOther || shown !== mod) wanted.set(changedAt(file), JSON.stringify({ rev: revOf(project.disk(file)), code, map: { ...map, file: full, sources: [full] } }))
      return
    }
    const was = project.disk(file)
    let text = project.shownText(file) ?? was
    if (moved.size && isCode(file)) {
      const s = new MagicString(text)
      try {
        askElsewhere(s, parseSource(text, file), nameOf, home)
        text = s.toString()
      } catch {} // It cannot be read, and Next says so.
    }
    if (moved.size && isStyle(file)) {
      text = text.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all, quote, address) => {
        const to = /^(data:|https?:|\/)/.test(address) ? null : nameOf(/^\.{1,2}\//.test(address) ? address : `./${address}`)
        return to ? `url(${quote}${beside(home, to)}${quote})` : all
      })
    }
    if (isNew) wanted.set(addedAt(file), text)
    else if (text !== was) wanted.set(changedAt(file), JSON.stringify({ rev: revOf(was), code: text }))
  }
  for (const file of new Set([...files, ...frames])) make(file)
  // Whoever shows a picture that another one takes the place of has to ask for that one.
  const replaced = pictures.filter((file) => project.exists(file))
  if (replaced.length) for (const file of project.filesLike(/\.([cm]?[jt]sx?|css|scss|sass|less)$/)) if (!edited.includes(file) && replaced.some((picture) => names(project.disk(file), picture))) make(file)
  return wanted
}

/**
 * Starts the site with the editor in front of it.
 * @param {string} root
 * @param {{ bundler: 'turbopack' | 'webpack', port?: number, isOnly?: boolean, env: NodeJS.ProcessEnv }} how
 * @returns {Promise<{ url: string, close(): void }>}
 */
export async function openNext(root, { bundler, port: wanted = FIRST, isOnly = false, env }) {
  const [loader, dist] = [path.join(built(root), 'next-loader.cjs'), built(root, 'next')]
  fs.writeFileSync(loader, `module.exports = require(${JSON.stringify(LOADER)})\n`)
  // In a folder of their own: Tailwind looks after all that lies beside them, and Next writes down beside our other files whatever it makes.
  const [classFile, touchFile] = ['tasweer-classes.txt', 'tasweer-touch.css'].map((name) => path.join(aside(root, 'styles'), name))
  if (!fs.existsSync(touchFile)) fs.writeFileSync(touchFile, '')
  // What Next has kept of the data the last time may be from another server. Next 16 has a folder of its own for work on a site.
  for (const at of ['', 'dev']) fs.rmSync(path.join(dist, at, 'cache/fetch-cache'), { recursive: true, force: true })
  const copies = new Copies(root)

  /** The Next that runs, or is about to, with what it says of its settings. */
  let running = null
  let config = null
  /** The way to it, once it answers. */
  let proxy = null
  let nextPort = null
  /** Somebody waits for it, and why it has not come the last time. */
  let coming = null
  let failure = null
  /** @type {Awaited<ReturnType<typeof openDesk>> | null} */
  let desk = null
  /** @type {Stage | null} */
  let stage = null
  let watcher = null

  const front = frontOf({ base: () => `${config?.basePath ?? ''}/` })
  /** The last time that a request on the server was answered as a state of the page asks. */
  let caughtAt = 0
  /** The last time that something of the site has become another. */
  let movedAt = 0
  const lines = linesTo((event, { since } = {}, answer) => {
    // What the server has made of the page was there before the page could listen.
    if (event === 'here' && caughtAt >= since) answer('caught')
    if (event === 'listening') answer('moved', { at: movedAt })
  })
  const reload = () => lines.send('reload')
  /** Whether Next may have kept something that is not the truth: what another server has said, or a state. It has several places for that. */
  let isOther = false
  /** Texts that the code of the site has read from the disk by itself. */
  const read = new Set()
  /** Requests that are being answered, by their numbers: what to do when the server waits for data that never come. */
  const waiting = new Map()
  let count = 0
  const heard = (what, about) => {
    if (what === 'read') read.add(about)
    if (what === 'blocked') desk?.blocked(about)
    if (what !== 'caught') return
    caughtAt = Date.now()
    lines.send('caught')
    waiting.get(about)?.()
  }

  /** Hands a question on to Next. When Next ends by itself, that is known here a moment later, and the question goes to the one that takes its place. */
  const hand = (req, res) =>
    proxy.request(req, res, async (error) => {
      await Promise.race([running?.gone, new Promise((done) => setTimeout(done, error.code === 'ECONNREFUSED' ? MOMENT : 0))])
      await there()
      if (!res.destroyed) proxy ? proxy.request(req, res) : noSite(res)
    })
  const noSite = (res) => {
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(notePage('Сайт не запустился', failure?.why ?? ''))
  }
  const noStage = (res, why) => {
    if (!res.headersSent) res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(notePage('Компоненты здесь отдельно не показать', why))
  }
  /** Components on their own: any page of the site will do, with them in the place of what it shows. */
  const showStage = async (req, res) => {
    await there()
    if (res.destroyed) return
    const isWhole = isForPage(req)
    const why = !proxy ? (failure?.why ?? '') : isWhole ? await stage.open(req.headers.cookie) : null
    if (why !== null) return noStage(res, why)
    const { search } = new URL(req.url, 'http://localhost')
    req.url = isWhole || !search ? stage.place : `${stage.place}${stage.place.includes('?') ? '&' : '?'}${search.slice(1)}`
    Object.assign(req.headers, told({ id: ++count, stage: true }))
    if (isWhole) dress(req, res, () => scriptsOf([{ children: ON_STAGE }, ...runs()]))
    hand(req, res)
  }
  const answer = (req, res) => {
    if (desk) void media.meet(plain(req.url))
    if (new URL(req.url.replace(/^\/+/, '/'), 'http://localhost').pathname === `${config?.basePath ?? ''}/__tasweer/stage`) return void showStage(req, res).catch((error) => noStage(res, error.message))
    front.handle(req, res, async () => {
      await there()
      if (res.destroyed) return
      if (!proxy) return noSite(res)
      tell(req, res)
      const { url } = req
      if (isForPage(req)) res.on('finish', () => res.statusCode === 200 && (stage.place = url))
      hand(req, res)
    })
  }
  const upgrade = async (req, socket, head) => {
    // Whoever is gone before anybody listens to the line would end all of this.
    socket.on('error', () => {})
    if (req.url === (config?.basePath ?? '') + LINE) return lines.accept(req, socket, head, (host) => desk?.allowed(host) ?? false)
    await there()
    proxy ? proxy.upgrade(req, socket, head) : socket.destroy()
  }
  const serve = () => Object.assign(http.createServer(answer).on('upgrade', upgrade), { requestTimeout: 0 })
  const server = serve()
  const port = await listen(server, wanted, isOnly)
  /** Names besides localhost that the site may be edited at. Where one is an address of this computer, that has to be listened at too. */
  const hosts = (readConfig(root, {}, srcOf(root)).urls ?? []).filter(({ mode }) => mode === 'code').map(({ url }) => new URL(url).hostname)
  const ours = Object.values(os.networkInterfaces()).flat().filter(({ internal }) => !internal).map(({ address }) => address)
  const servers = [server, ...hosts.filter((host) => ours.includes(host)).map((host) => serve().on('error', (error) => console.error(`  Tasweer: сайт не открыть по адресу ${host}: ${error.message}`)).listen(port, host))]

  /** The server that the data are to come from, if it is another one, as Next has to know it. */
  const sourceNow = () => {
    const source = desk.dataSource()
    if (!source) return null
    const others = desk.options.data.filter((one) => one !== source).map(({ url }) => new URL(url).origin)
    return { source, writes: desk.sessions.data.writes, others, own: ['localhost', '127.0.0.1'].map((host) => `http://${host}:${port}`), base: config.basePath }
  }
  /** What Next has to know of the page that is asked for, as a part of the request. What it has kept of an earlier one may not be what is asked for now. */
  const told = (about) => {
    const source = sourceNow()
    if (about.state || source) isOther = true
    return { [TOLD]: toldOf({ ...about, ...source }), ...((isOther || read.size > 0) && { 'cache-control': 'no-cache' }) }
  }
  /** Tells Next what the page is to be like: with the data of another server, or without any. */
  const tell = (req, res) => {
    if (/\/_next\/(?!data\/)/.test(req.url)) return
    const state = stateOf(req)
    const id = ++count
    delete req.headers[STATE_TOLD]
    Object.assign(req.headers, told({ id, ...(state && { state }) }))
    if (state !== 'loading' || !isForPage(req)) return
    let timer
    waiting.set(id, () => {
      timer ??= setTimeout(() => {
        // Where a part of the page waits by itself, the rest of it is there by now.
        if (res.headersSent || res.writableEnded) return
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
        res.end(notePage('Пока данные не придут, сервер не показывает ничего', 'У этой страницы нет своего вида загрузки. Попросите Claude добавить его.'))
      }, STILL)
    })
    res.on('close', () => (clearTimeout(timer), waiting.delete(id)))
  }

  /** What is in the project, with what the drafts add to it. */
  const filesNow = () => {
    const { page: project } = desk
    return [...new Set([...(watcher?.files().map((file) => project.rel(file)) ?? []), ...project.edits.map((e) => e.file)])]
  }
  const plain = (address) => withoutService(address, config.images.path)
  const media = new Media({ files: filesNow, bytes: (file) => desk.page.bytes(file), ask: async (address) => Buffer.from(await (await fetch(`http://127.0.0.1:${nextPort}${address}`)).arrayBuffer()) })
  const resolve = resolver(root, {
    isThere: (file) => desk?.page.created().includes(desk.page.rel(file)) ?? false,
    names: () => Object.fromEntries(Object.entries(config.names).map(([name, at]) => [name, path.resolve(root, at)])),
  })
  /** The file of the project that an import in another one leads to. Null for a package. */
  const inside = (source, file) => {
    const full = resolve(source, path.join(root, file))
    return full && !full.includes('/node_modules/') ? path.relative(root, full).split(path.sep).join('/') : null
  }
  const lay = () => {
    const { page: project } = desk
    const classes = project.draftClasses().join('\n')
    if (!fs.existsSync(classFile) || fs.readFileSync(classFile, 'utf8') !== classes) fs.writeFileSync(classFile, classes)
    copies.keep(copiesOf(project, resolve, stage?.isOn ? stage : null))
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
  const icons = new IconBook((source) => path.join(root, desk.page.iconsIn(source) ?? 'package.json'))
  /** Data and articles that the page may be made of: those that the code has read, and those that it asks for by name. */
  const loaded = () => {
    const { project } = desk
    const named = new Set(project.codes(project.phrases()).flatMap(([, code]) => code.match(/[^\s/"'`()]+\.(md|json)\b/g) ?? []))
    return [...new Set([...read, ...filesNow().filter((file) => /\.mdx$/.test(file) || named.has(path.basename(file)))])].map((file) => path.join(root, file))
  }

  /** Asks Next for a page, as a browser would, and reads it as far as these words. */
  const ask = (address, cookie, until) =>
    new Promise((done, fail) => {
      const headers = { host: `localhost:${port}`, accept: 'text/html', 'sec-fetch-dest': 'iframe', ...(cookie && { cookie }), ...told({ id: 0, stage: true }) }
      const asked = http.get({ host: '127.0.0.1', port: nextPort, path: address, headers }, (answer) => {
        const to = answer.headers.location && new URL(answer.headers.location, `http://localhost:${port}${address}`)
        let text = ''
        const end = () => done({ status: answer.statusCode, location: to ? to.pathname + to.search : undefined, text })
        answer.setEncoding('utf8').on('data', (piece) => ((text += piece), text.includes(until) && (end(), asked.destroy()))).on('end', end).on('error', end)
      })
      asked.setTimeout(PATIENCE, () => asked.destroy(new Error('Next.js не отвечает.'))).on('error', fail)
    })

  const openHere = async (src, listening) => {
    const base = `${config.basePath}/`
    // The settings may say that more than this folder is code of the site. Next takes its pages from here in any case.
    const home = srcOf(root)
    const pages = () => pagesIn(filesNow(), { src: home, ends: config.pageExtensions })
    const sides = new Sides({ codeOf: (file) => (desk.page.exists(file) ? desk.page.disk(file) : null), resolve: inside })
    const app = home === '.' ? 'app/' : `${home}/app/`
    /** In "pages" all goes to the browser too. */
    const still = (file) => sides.still(pages().flatMap(({ own, around }) => [...own, ...around]).filter((one) => one.startsWith(app))).has(file)
    desk = await openDesk({
      platform: 'next',
      title: 'Next.js',
      root,
      base,
      publicDir: path.join(root, 'public'),
      src,
      known: { loose: true, based: true, pictures: PICTURES, plain, behind: (address) => media.fileAt(address), pages, still, made: () => config.made },
      logger: { info: console.log, error: console.error },
      listening,
      resolve: async (source, importer) => resolve(source, importer),
      async refresh(files, said) {
        movedAt = Date.now()
        if (files.some(isStyle)) fs.writeFileSync(touchFile, '')
        if (stage.isOn) await stage.draw()
        lay()
        const isShared = (file) => file.startsWith('public/') && !said.has(file)
        if (files.some((file) => (isPicture(file) ? desk.isOld(file) : isShared(file)))) reload()
        else if (files.some((file) => read.has(file))) lines.send('again')
      },
      reload,
      send: lines.send,
      modules: () => [],
      loaded,
      icons,
    })
    stage = new Stage({
      project: () => desk.page,
      about: () => ({ src: home, ends: config.pageExtensions, home: base, wrap: desk.options.wrap }),
      files: filesNow,
      resolve: inside,
      nameOf: (file) => beside(path.posix.dirname(addedAt(STAGE)), desk.page.created().includes(file) ? addedAt(file) : file),
      lay,
      ask,
    })
    lay()
    watcher ??= watch(root, (event, file) => {
      const rel = desk.project.rel(file)
      movedAt = Date.now()
      if (/^next\.config\.\w+$/.test(rel)) return again()
      if (/^[tj]sconfig\b.*\.json$/.test(rel)) resolve.renew()
      desk.seen(event, file)
      if (isPicture(rel)) desk.renew([rel])
      layLater()
      if (isCode(rel)) stage.renew(rel)
      if (read.has(rel)) lines.send('again')
    })
  }

  /** What every page of the site runs before its own code. */
  const runs = () => [{ children: pageScript(`${config.basePath}/`) }, ...(desk.dataSource() ? [{ children: shim(`${config.basePath}/`, desk.dataSource(), desk.sessions.data.writes) }] : [])]

  /** Tells the desk that the site answers. It may take more than one start until then. */
  let arrived = () => {}
  /** Starts Next, in the place of the one that runs. */
  const begin = async () => {
    const { src = 'src' } = readConfig(root, {}, srcOf(root))
    running?.stop()
    proxy = null
    const mine = (running = launch({ root, src, port, bundler, dist: path.relative(root, dist), loader, options: { version, classFile, touchFile }, hosts }, { ...env, NODE_ENV: 'development', PORT: String(port), ...(bundler === 'turbopack' && { TURBOPACK: '1' }) }, heard))
    mine.gone.then((isLost) => {
      if (running === mine && isLost) [running, proxy] = [null, null]
    })
    const was = config?.basePath
    config = await mine.config
    const url = `http://localhost:${port}${config.basePath}/`
    if (desk && was !== config.basePath) front.closed(), (desk = null)
    if (!desk) await openHere(src, new Promise((done) => (arrived = done)))
    nextPort = await mine.ready
    arrived(url)
    proxy = proxyTo(nextPort, (error) => `Next.js не отвечает. ${error.message}`)
    front.opened({ desk, head: () => scriptsOf([...runs(), { children: states(`${config.basePath}/`) }, { children: launcher(`${config.basePath}/`) }]) })
    return url
  }
  /** The same while somebody may be waiting for a page. */
  const start = () => {
    failure = null
    const mine = begin()
    const done = (coming = mine.then(() => {}, (error) => (failure = { why: error.message, at: Date.now() })).then(() => {
      if (coming === done) coming = null
    }))
    return mine
  }
  /** Next may have ended by itself. Whoever wants to see a page then gets another one, unless it has just failed to start. */
  const there = async () => {
    if (!proxy && !coming && !(failure && Date.now() - failure.at < REST)) start().catch(() => {})
    while (coming) await coming
  }
  let timer
  /** Its settings are read only when it starts. */
  const again = () => {
    clearTimeout(timer)
    timer = setTimeout(() => start().catch((error) => console.error(`\n  Tasweer: ${error.message}\n`)).then(reload), SETTLED)
  }
  const stop = () => running?.stop()
  process.on('exit', stop)
  const url = await start()
  return {
    url,
    close() {
      clearTimeout(timer)
      process.off('exit', stop)
      front.closed()
      watcher?.close()
      const last = running
      running = proxy = null
      last?.stop()
      icons.close()
      lines.close()
      for (const one of servers) one.close()
    },
  }
}
