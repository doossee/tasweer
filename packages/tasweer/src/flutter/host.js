// A Flutter app in the editor: it runs from a copy of the project that has the drafts, and everything that the browser asks goes through here.
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { aside } from '../aside.js'
import { digest, typeOf } from '../assets.js'
import { isAddress } from '../dart/pictures.js'
import { isDart } from '../dart/module.js'
import { openDesk } from '../desk.js'
import { BuildError, StartError } from '../errors.js'
import { unmarked } from '../ids.js'
import { portsFor } from '../registry.js'
import { isPicture } from '../sources.js'
import { watch } from '../watch.js'
import { assetsIn, isTaken, PUBSPEC } from './assets.js'
import { isTerms } from './google.js'
import { FlutterIcons } from './icons.js'
import { keep } from './keeper.js'
import { Letters, LIST } from './letters.js'
import { holdLine, LINE } from './lines.js'
import { FILES } from './manifest.js'
import { goOut, OUT } from './outside.js'
import { codeIn, Gone, isMadeOf, isOnceOther, onceInData } from './once.js'
import { shelfOf } from './packages.js'
import { FlutterProject, SCREEN, SVG } from './project.js'
import { problemsIn, Runner } from './runner.js'
import { refusedIn, SAMPLED, sampledOf } from './sampled.js'
import { entryOf, filesIn, marksIn, OWN, placesOf, Shadow, usedOn, wearsOf } from './shadow.js'
import { PageSocket } from './socket.js'
import { Supplies } from './supplies.js'
import { Taken } from './taken.js'
import { lacks, stuck, unbuilt, unmade, wrongIn } from './troubles.js'
import { isWords } from './words.js'

const NEWS = '/__tasweer/flutter/news'
const scripts = (...names) => new Map(names.map((name) => [`/__tasweer/flutter/${name}.js`, fileURLToPath(new URL(`./app/${name}.js`, import.meta.url))]))
/** What the page of the app begins with, and what it asks for later. */
const SCRIPTS = scripts('flate', 'phone', 'boxes', 'shell', 'told', 'mirror', 'starts')
const LATER = scripts('shelf', 'bytes', 'book', 'longs', 'sqlite', 'sqflite', 'native', 'isar', 'isarbase', 'isarobject', 'isarquery', 'sorted', 'xxh3', 'objectbox', 'boxbase', 'boxmodel', 'boxobject', 'boxquery')
/** The files of the database engine. */
const ENGINE = /^\/__tasweer\/flutter\/sqlite\/([\w-]+\.(?:mjs|wasm))$/
const engineAt = (name) => path.join(path.dirname(createRequire(import.meta.url).resolve('@sqlite.org/sqlite-wasm/sqlite3.wasm')), name)
const [AGAIN, THERE] = ['/__tasweer/flutter/again', '/__tasweer/flutter/there']
/** So long an app that is on its way to its page is waited for. */
const WAY = 3000
/** How long everything has to be quiet before the page is told of files that say the same as before. */
const SOON = 200
/** The app asks for its files here, by their places in the project. */
const ASSETS = '/assets/'
/** Before Flutter 3.44 these have the address of the tool in them, and a page may not read from another server than its own. */
const NAMES = /^\/(main_module\.bootstrap\.js|reloaded_sources\.json)(\?|$)/

/** What a page has in the place of an app that could not be made. The editor hears from it why there is none. */
const nothing = (name) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<base href="/">
<title>${name}</title>
${[...SCRIPTS.keys()].map((script) => `<script src="${script}" data-app="${name}"></script>`).join('\n')}
</head>
<body data-tasweer="unbuilt" style="font: 16px/1.5 system-ui; padding: 24px"></body>
</html>
`
/** Any port that nobody has. */
const freePort = () =>
  new Promise((done, failed) => {
    const server = net.createServer()
    server.once('error', failed).listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })
/** Whether somebody answers there. */
const isBusy = (port) =>
  new Promise((done) => {
    const line = net.connect(port, 'localhost')
    line.once('error', () => done(false)).once('connect', () => {
      line.destroy()
      done(true)
    })
  })
/** The first of them that nobody has. */
async function freeOf(ports) {
  for (const port of ports) if (!(await isBusy(port))) return port
  return freePort()
}
/** From here on an app looks for a port of its own. */
const FIRST = 5273

/** The code of the samples, as the page knows it. */
const SAMPLES = `${OWN}/${SAMPLED}`

const isText = (file) => /\.(arb|json|ya?ml|txt|md|html?|csv|css|js|xml|svg)$/.test(file)
/** `3.12`, as an app says it of itself. */
const dartIn = (sdk) => /^\d+\.\d+/.exec(fs.readFileSync(path.join(sdk, 'bin', 'cache', 'dart-sdk', 'version'), 'utf8'))?.[0] ?? '3.0'
/** So much of what Flutter says about wrong code is enough to put it right. */
const LONGEST = 4000

/** What Claude has to know to write code for an app that it cannot start. */
const RULES = [
  '- Вид должен работать на экране любой ширины: порядок, выравнивание и промежутки задавай через Row, Column, Wrap и Expanded, без Positioned и сдвигов там, где хватает их.',
  '- Размеры, цвета и стили текста пиши так, как в соседнем коде: через тему, константы и расширения проекта.',
  '- Классы, которые Flutter делает из файлов перевода (.arb), обновятся сами. А *.g.dart и *.freezed.dart никто не обновит, поэтому не меняй ни их, ни то, из чего их делают.',
  '- Картинки, которые называет код, попадут в список assets файла pubspec.yaml сами, править его ради них не нужно.',
  '- Запустить приложение ты не можешь, а правку, с которой оно не собирается, человек не увидит. Поэтому проверь сам, что все имена импортированы и что const стоит только там, где всё внутри неизменно.',
]

/** The first thing that is wrong, in a line. */
const firstOf = (problem) => {
  const [first] = problemsIn(problem)
  if (first?.phrase) return `Flutter не может прочитать фразу ${first.phrase} (${first.file}): ${first.message}`
  if (first) return `${first.message} (${first.file}, строка ${first.line})`
  const wrong = wrongIn(problem)
  return wrong ? `pubspec.yaml: ${wrong}` : problem.split('\n')[0]
}

/**
 * @param {string} root
 * @param {{ version: string, sdk: string }} found
 * @param {import('../platforms/index.js').How} how
 * @returns {Promise<string>} the address of the app
 */
export async function startFlutter(root, { version, sdk }, { base = '/', port, doing }) {
  const logger = { info: (text) => console.log(text), error: (text) => console.error(text) }
  /** Pages of the app that hear the news, each with its number. */
  const listeners = new Map()
  /** What the page has to know when it is loaded, and what it hears later: where the widgets are, and which of them wear the look of another one. */
  let places = { version: 0, files: {}, wears: {} }
  /** What the app may still say, though the code does not any more. */
  let gone = new Gone()
  /** The code that the app has begun with, the last time that it did. */
  let startedWith = 0
  const tell = (event, data = {}, to = listeners.keys()) => {
    for (const line of to) line.say(JSON.stringify([event, data]))
  }
  /**
   * Pages whose app is on its way, by their numbers. New code would come to an app that is only half there, and its engine fails at that. The tool does not see to it:
   * before Flutter 3.47 it says that the app has started again when the page has not even got the code yet.
   */
  const coming = new Map()
  /** Those of them that only the last start has sent on their way. */
  let sent = []
  const comes = (page) => {
    if (coming.has(page)) return
    let arrived
    const there = new Promise((done) => (arrived = done))
    coming.set(page, { there, arrived })
  }
  const isHere = (page) => {
    coming.get(page)?.arrived()
    coming.delete(page)
  }
  const allHere = async () => {
    if (!coming.size) return
    // One that never comes does not hold back every edit.
    const late = setTimeout(() => [...coming.keys()].forEach(isHere), WAY)
    await Promise.all([...coming.values()].map(({ there }) => there))
    clearTimeout(late)
  }
  let answers
  const listening = new Promise((done) => (answers = done))
  let shadow, runner, desk, taken
  /** What the tool has said when it could not make an app of the code that is there. Until the code is another one there is nothing to show but that. */
  let lost = null
  /** The app is being made once more, and `isStale` tells whether the code has changed since that has begun. */
  let trying = null
  let isStale = false
  let isClosed = false
  /** The tool has stopped by itself, and since then it has not brought anything to the app. */
  let isFrail = false
  /** The address of the app here, where it has all its letters. */
  let here = ''

  const NONE = { text: null, marks: [], places: [], wears: {} }
  /** The code of a file as the page is to show it, and where its widgets are then. */
  const shownIn = (project, file) => {
    const mod = project.isModule(file) ? project.readOrNull(file) : null
    if (!mod) return { ...NONE, text: project.isCode(file) || isText(file) || project.edits.some((e) => e.file === file) ? project.shownText(file) : null }
    // The file may have changed on the disk, and the drafts go on in it.
    project.follow(new Map([[file, mod]]))
    const live = project.shown(mod)
    const places = placesOf(live)
    return { text: unmarked(live.code), marks: marksIn(live), places, wears: wearsOf(live, places) }
  }
  const isThere = (project, file) => project.exists(file) || project.created().includes(file)
  /** What the app is made of, and the data that it takes along. Pictures it asks for one by one. */
  const isPart = (file) => file.startsWith('lib/') || isWords(file) || (isText(file) && !isPicture(file) && !isTerms(file) && isTaken(assetsIn(desk.page.pubspec()), file))
  /** A file as the app has it. Null for one that is new. */
  const hadOf = (project, file) => (shadow.texts.has(file) ? shadow.texts.get(file) : isDart(file) && shadow.has(file) ? project.disk(file) : null)
  /** Words of the code that stand for a picture: `honey`, when the app shows `assets/$name.png`. They are remembered, because an edit of one may be taken back. */
  const pictured = new Set()
  /** Whether something that the app has read once is another one now. Words are not, as long as the page can put the new ones in their places. */
  const isOther = (project, file, before, after) => {
    // Data that are new the app may have asked for in vain, and it does not do that twice.
    if (before === null || after === null) return !isDart(file) && after !== null
    if (!isDart(file) && !/\.json$/.test(file)) return before !== after
    const left = gone.left([before, after, !isDart(file)])
    const isShown = (word) => isAddress(word) || pictured.has(word) || left.has(word)
    if (!isDart(file)) {
      const [was, is] = [before, after].map((text) => onceInData(text, isShown))
      return was !== null && is !== null && was !== is
    }
    const { libraries } = project
    const mod = project.isModule(file) ? project.readOrNull(file) : null
    // A class may be there only since an edit has brought it.
    const { things } = (mod ? project.shown(mod).unit : libraries.unit(path.join(root, file))) ?? {}
    const [was, is] = [before, after].map((text) => codeIn(text, (name) => libraries.sortOf(things?.get(name)), isShown))
    if (!was || !is) return false
    if (isOnceOther(was, is)) return true
    const changed = [...is.shared].filter(([name, said]) => was.shared.has(name) && was.shared.get(name) !== said).map(([name]) => ({ file, name }))
    // Who takes what from a package beside the project nobody knows.
    return changed.length > 0 && (!project.isModule(file) || isMadeOf([...project.cache.values()].filter((mod) => mod.dart).map((mod) => project.shown(mod)), libraries, changed))
  }
  /** Makes all that the app needs beside its own code. @returns {boolean} whether it begins in another way now */
  const make = (version = places.version) => {
    const { page: project } = desk
    const main = project.libraries.unit(path.join(root, entry))?.things.get('main')
    return shadow.make({ version, takesArgs: Boolean(main?.params?.list?.length), units: project.units(), counted: SCREEN, added: project.added(), drawings: project.drawings(), drawn: SVG, fields: project.fielded() })
  }
  /** What the code asks of a package for the first time may have to be other here too. @returns {boolean} whether the app begins in another way now */
  const keepUp = (version) => {
    if (!shadow.stands.isBehind) return false
    shadow.stands.again()
    return make(version)
  }
  /**
   * The component that the editor shows by itself over the page, and what of its samples the app could not be made with.
   * @type {{ asked: import('./sampled.js').Asked, refused: Set<string>, made: import('./sampled.js').Sampled } | null}
   */
  let staged = null
  const sampledAt = () => (staged ? { [SAMPLES]: staged.made.places } : {})
  /** The samples of the code as it is now. */
  const sampling = ({ asked, refused }) => {
    const made = sampledOf(desk.page, asked, refused)
    return made && { asked, refused, made }
  }
  const putOnStage = (next) => {
    staged = next
    shadow.sample(staged?.made.text ?? null)
  }
  /** Nobody has written the samples, so what is wrong with them is left out, and the project hears nothing of it. @returns {boolean} whether there was something */
  const leaveOut = (problem) => {
    const wrong = staged && refusedIn(staged.made, problem)
    if (!wrong) return false
    putOnStage(wrong.length ? sampling({ ...staged, refused: new Set([...staged.refused, ...wrong]) }) : null)
    places = { ...places, files: { ...places.files, ...sampledAt() } }
    tell('places', { version: places.version, files: sampledAt(), wears: {}, gone: gone.told((pattern) => shadow.like(pattern)) })
    return true
  }
  /** The app has got something that it sees only when it starts, and could not be made with the code that was there then. */
  let isDue = false
  /** Puts the code as it is into the app. Where it is not enough that the app goes on with it, the app starts again. */
  const run = async (version, isFull = false) => {
    if (lost !== null) return tryAgain()
    await allHere()
    const { starts } = runner
    const problem = await runner.reload({ isFull: isFull || isDue })
    if (!runner.isOpen) return null
    if (runner.starts !== starts) [gone, startedWith] = [new Gone(), version]
    // With code that no app can be made of none has started again.
    if (problem) sent.forEach(isHere)
    if (!problem) {
      isDue = isFrail = false
      tell('ran', { version })
      return problem
    }
    if (leaveOut(problem)) return run(version, isFull)
    if (shadow.stands.learn(problem, { isOpen: true })) return run(version, make(version) || isFull)
    // What the app is to begin anew for is still to come, whatever makes it whole again.
    isDue ||= isFull
    return problem
  }
  /** What the files had for each other when the page has been told of the widgets in all of them. */
  let known = {}
  let later
  const isKnown = ({ libraries }) => known.libraries === libraries && known.version === libraries.version
  const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other)
  /** What a name stands for in a file is known only once the file that has it is there, and may be another thing when that has changed. So the page hears anew of files too that say the same as before. */
  const tellOthers = async () => {
    const { page: project } = desk
    // An edit that the app could not be made with has been taken back.
    project.learn()
    if (isKnown(project)) return
    const { libraries } = project
    const { version } = libraries
    const [told, wears] = [{}, {}]
    for (const [name, had] of Object.entries(places.files)) {
      const file = `lib/${name}`
      if (!isThere(project, file)) continue
      const now = shownIn(project, file)
      // One that has changed meanwhile is told when the app gets it.
      if (now.text !== shadow.texts.get(file) || !shadow.isMarked(file, now.marks) || (isSame(now.places, had) && isSame(now.wears, places.wears[name]))) continue
      ;[told[name], wears[name]] = [now.places, now.wears]
    }
    known = { libraries, version }
    if (!Object.keys(told).length) return
    places = { ...places, files: { ...places.files, ...told }, wears: { ...places.wears, ...wears } }
    tell('places', { version: places.version, files: told, wears, gone: gone.told((pattern) => shadow.like(pattern)) })
  }
  /** It can wait until the editor has what it asks for, and until nobody pulls at a colour any more. */
  const tellSoon = () => {
    clearTimeout(later)
    later = setTimeout(() => inTurn(tellOthers).catch((error) => logger.error(error.stack)), SOON)
  }

  /**
   * Shows these files as they are now.
   * @returns {Promise<string | null>} what is wrong with them, when the app cannot be made with that code
   */
  const show = async (files) => {
    // While other files come into the folder, the edits for them are not those of the project yet.
    const { page: project } = desk
    project.hear(files)
    if (!isKnown(project)) tellSoon()
    const [texts, marks] = [new Map(), new Map()]
    const [told, wears] = [{}, {}]
    let hasOther = false
    for (const file of files) {
      if (!isPart(file)) continue
      const now = isThere(project, file) ? shownIn(project, file) : NONE
      if (now.text === null && isThere(project, file)) hasOther = shadow.copy(file) || hasOther
      else texts.set(file, now.text), marks.set(file, now.marks)
      if (isDart(file)) [told[file.slice(4)], wears[file.slice(4)]] = [now.places, now.wears]
    }
    const next = staged && sampling(staged)
    if (!hasOther && next?.made.text === staged?.made.text && ![...texts].some(([file, text]) => hadOf(project, file) !== text)) return desk.project.problem
    await allHere()
    const version = places.version + 1
    // Flutter makes code out of its own translations each time.
    const changes = [...texts].filter(([file]) => !isWords(file)).map(([file, text]) => [file, hadOf(project, file), text])
    shadow.put(texts, marks)
    putOnStage(next)
    Object.assign(told, sampledAt())
    const isBegun = keepUp(version)
    shadow.number(version, project.added())
    for (const edit of project.edits) if (edit.type === 'picture' && edit.piece) for (const word of [edit.was, edit.code]) pictured.add(word)
    gone = gone.after(changes.map(([file, was, is]) => [was, is, !isDart(file)]), (words) => shadow.says(words))
    tell('places', { version, files: told, wears, gone: gone.told((pattern) => shadow.like(pattern)) })
    places = { version, files: { ...places.files, ...told }, wears: { ...places.wears, ...wears } }
    return run(version, changes.some((change) => isOther(project, ...change)) || isBegun)
  }
  /** The page takes letters in that an edit has brought, before there are words in them. A library of fonts looks for its own once, when the app begins. */
  const bringLetters = async (files) => {
    if (!files.includes(PUBSPEC)) return
    await allHere()
    tell('letters')
    if (desk.project.letters().files.length) isDue = true
  }
  /** Refuses an edit that the app cannot be made with: it would stand among the others and never be seen. */
  const compile = async (changed) => {
    const { project } = desk
    const files = changed.filter(isPart)
    // Code that was wrong before says nothing about this edit.
    if (lost !== null || !runner.isOpen || project.showOriginal || project.problem) return
    const wasDue = isDue
    await bringLetters(changed)
    const before = new Map(files.map((file) => [file, hadOf(project, file)]))
    const marks = new Map(shadow.marks)
    const [{ files: at, wears }, had, stage] = [places, gone, staged]
    const problem = await show(files)
    if (!problem) return
    shadow.put(before, marks)
    putOnStage(stage)
    places = { ...places, files: at, wears }
    gone = had
    isDue = wasDue
    const as = (known, none) => Object.fromEntries(files.filter(isDart).map((file) => [file.slice(4), known[file.slice(4)] ?? none]))
    tell('places', { version: places.version, files: { ...as(at, []), ...sampledAt() }, wears: as(wears, {}), gone: gone.told((pattern) => shadow.like(pattern)) })
    const [first] = problemsIn(problem)
    const said = problem.slice(0, LONGEST)
    if (first?.phrase) throw new BuildError('Эту фразу Flutter не прочитает. В фигурных скобках стоит то, что подставляет код, поэтому лишних скобок в ней быть не может.', said)
    throw new BuildError(`С этой правкой приложение не собирается, поэтому её здесь нет. Flutter пишет: ${first?.message ?? problem.split('\n')[0]}`, said)
  }
  /** The pictures that the app has asked for, by what was in them then. */
  const given = new Map()
  /** Those that have become others since the tool of Flutter has taken them along. */
  const newer = new Set()
  /** Lets the app forget those that are others by now. It keeps a drawing of lines for as long as it runs. */
  const renew = async (files) => {
    const { project } = desk
    const others = files.filter((file) => given.has(file) && project.bytes(file) && digest(project.bytes(file)) !== given.get(file))
    if (!others.length || !runner.isOpen) return
    for (const file of others) {
      given.delete(file)
      newer.add(file)
    }
    tell('pictures', { names: others.map((file) => project.images().addressOf(file)) })
    if (others.some((file) => /\.svg$/i.test(file))) await run(places.version, true)
  }
  /** What is written down for the app and what is read of it go one after another. */
  let turn = Promise.resolve()
  const inTurn = (run) => {
    const mine = turn.then(run)
    turn = mine.catch(() => {})
    return mine
  }

  /** Asked by a page that goes on with something that no code makes any more. It is enough that one of them asks. */
  const again = (version) => inTurn(async () => {
    if (runner.isOpen && startedWith < version) await run(places.version, true)
  })

  const lackIn = (problem) => lacks(problem, (name) => desk.project.lib.packages.dirs.has(name), desk.project.pubspec())
  const saidOf = (problem) => lackIn(problem) ?? firstOf(problem)
  /** What the page hears of it. An error in the code can be put right there, and what is lacking somebody has to bring. */
  const toldOf = (problem) => ({ text: problem && saidOf(problem), isError: Boolean(problem) && !lackIn(problem) && problemsIn(problem).length > 0 })
  const report = (problem) => {
    const { project } = desk
    // Of an app that could not be made at all the page hears in another way.
    if (lost !== null) return
    if (problem !== project.problem) tell('problem', toldOf(problem))
    project.problem = problem
  }
  /**
   * Gives the app what somebody has brought for it since it runs: other packages, letters, files that it takes along.
   * @param {{ hasPackages?: boolean, hasLetters?: boolean, isFull?: boolean, gone?: string[], beside?: string[] }} what `beside` are files of packages that stand beside the project, and `gone` families of letters that are there no more
   */
  const supply = ({ hasPackages = false, hasLetters = false, isFull = false, gone: lacking = [], beside = [] }) => inTurn(async () => {
    if (lost === null && !runner.isOpen) return
    const { page: project } = desk
    const { stands: had } = shadow
    const { tags } = had
    project.learn()
    if (hasPackages || beside.length) shadow.renew()
    const isOtherwise = make() || beside.some((file) => isOther(project, project.rel(file), had.textOf(file), shadow.stands.textOf(file)))
    shadow.retake()
    taken.renew()
    watchAll()
    noteData()
    if (hasLetters) await bringLetters([PUBSPEC])
    const isNew = isFull || isOtherwise || (lacking.length > 0 && project.fonts().some(({ name }) => lacking.includes(name)))
    const problem = await run(places.version, isNew)
    // Scripts of the page itself come only with another page.
    if (!problem && shadow.stands.tags !== tags) host.reload()
    host.icons.forget()
    report(problem)
    tellSoon()
    desk.seen('add', path.join(root, entry))
  }).catch((error) => logger.error(error.stack))

  /** Why there is no app, whether that is something that only the person can bring, and whether the app is being made once more. */
  const lack = () => {
    const known = unmade(lost, { root, packages: shadow.stands.packages })
    const count = new Set(problemsIn(lost).map(({ file, line }) => `${file}:${line}`)).size
    const text = known ? known.text[0].toUpperCase() + known.text.slice(1) : `${count > 1 ? `Ошибок: ${count}. Первая: ` : ''}${saidOf(lost)}`
    return { problem: text, isLack: Boolean(known) || !count, isTried: Boolean(trying) }
  }
  const toMend = () => unbuilt(lost ?? desk.project.problem ?? '', shadow.stands.packages)
  /** Makes the app with the code that is there now, when that could not be done before. It takes as long as the first time, and nobody waits for it. */
  const tryAgain = () => {
    isStale = true
    if (trying || isClosed) return null
    const make = async () => {
      while (isStale && !isClosed) {
        isStale = false
        const { version } = places
        try {
          await begin()
        } catch (error) {
          lost = error.message
          continue
        }
        await inTurn(async () => {
          ;[lost, gone, startedWith] = [null, new Gone(), version]
          // What has been changed in the meantime comes the usual way.
          report(isStale ? await run(places.version, true) : runner.phraseProblem)
          isStale = false
        })
      }
    }
    trying = make().catch((error) => logger.error(error.stack)).finally(() => {
      trying = null
      lost === null ? tell('reload') : tell('unbuilt', lack())
    })
    tell('unbuilt', lack())
    return null
  }

  const host = {
    platform: 'flutter', title: `Flutter ${version}`.trim(), root, base, logger, listening,
    tools: [path.join(sdk, 'bin')], rules: RULES,
    resolve: async () => null,
    makeProject: (about) => new FlutterProject(about),
    icons: new FlutterIcons(() => desk.project, () => here),
    stuck: (start) => (start.state === 'unbuilt' ? toMend() : stuck(start, usedOn(root).isOnlyThere, shadow.stands.unbuilt)),
    async left() {
      await trying
      return (lost === null ? toldOf(desk.project.problem).isError : !lack().isLack) ? toMend() : null
    },
    /** What an app is made of comes from elsewhere for the most part, and only there it says how it is called by now. */
    beside: (task) => (task.about === 'start' ? shelfOf(shadow.stands.packages, [...shadow.texts].flatMap(([file, text]) => (isDart(file) && text) || []), lost ?? desk.project.problem ?? '') : new Map()),
    async refresh(files) {
      if (lost === null && !runner?.isOpen) return
      report(await inTurn(async () => {
        await bringLetters(files)
        const said = await show(files)
        await renew(files)
        return said
      }))
    },
    /**
     * Has the app make some looks of a component, for the editor to show them in the place of the page. Without a component it has its page back.
     * @param {{ key: string | null, cells?: import('./sampled.js').Cell[], id?: string | null }} asked
     * @returns {Promise<{ number: number | null, lacks?: string[], same?: string[] }>} the number of the code that has them, with those that nothing could be made up for, and those that are like the first one. Null where the app cannot show any
     */
    samples: ({ key, cells = [], id = null }) => inTurn(async () => {
      const next = key && lost === null && runner.isOpen ? sampling({ asked: { key, cells, id }, refused: new Set() }) : null
      if (!next) {
        putOnStage(null)
        return { number: null }
      }
      const isOther = next.made.text !== staged?.made.text
      putOnStage(next)
      if (isOther) {
        await allHere()
        const version = places.version + 1
        shadow.number(version, desk.page.added())
        places = { ...places, version, files: { ...places.files, ...sampledAt() } }
        tell('places', { version, files: sampledAt(), wears: {}, gone: gone.told((pattern) => shadow.like(pattern)) })
        const problem = await run(version)
        report(problem)
        if (problem) return { number: null }
      }
      const { lacks, same } = staged?.made ?? {}
      return staged ? { number: places.version, lacks, same } : { number: null }
    }),
    reload: () => tell('reload'),
    send: tell,
    modules: () => [],
    loaded: () => desk.project.data().map((file) => path.join(root, file)),
  }
  desk = await openDesk(host)
  const { project } = desk
  const entry = entryOf(root, desk.options)
  if (!entry) throw new StartError('в папке lib нет файла main.dart, с которого начинается приложение.')
  const supplies = new Supplies(root)
  shadow = new Shadow({ root, sdk, dir: aside(root, 'flutter'), name: project.name, entry, scripts: [...SCRIPTS.keys()], args: desk.options.args })
  taken = new Taken({ dir: shadow.dir, name: project.name, packages: () => shadow.stands.packages.dirs, letters: () => desk.project.letters() })
  make()
  /** What has changed on the disk. The first build takes minutes, and what somebody writes in the meantime the app gets once it is there. */
  const changed = new Set()
  let isUp = false
  let timer
  const takeIn = async () => {
    const files = [...changed]
    changed.clear()
    for (const one of files) desk.seen(fs.existsSync(one) ? 'change' : 'unlink', one)
    const beside = files.filter((one) => isDart(one) && !project.isInside(one) && shadow.stands.textOf(one) !== null)
    await host.refresh(files.filter((one) => !beside.includes(one)).map((one) => desk.project.rel(one)))
    if (beside.length) await supply({ beside })
  }
  const seen = (_, file) => {
    changed.add(file)
    clearTimeout(timer)
    if (isUp) timer = setTimeout(() => takeIn().catch((error) => logger.error(error.stack)), 60)
  }
  const phrases = () => [...desk.page.phrases().files].filter(isPart)
  const watchers = new Map()
  /** The code, folders with what the app takes along or is translated by, and packages that stand beside the project. What it takes from its other packages nobody changes. */
  const watchAll = () => {
    const homes = [...assetsIn(desk.page.pubspec()), ...phrases()].map((file) => path.posix.dirname(`${file}.`)).filter((home) => !/^(\.|packages\/)/.test(home))
    const dirs = [...new Set([...['lib', ...homes].map((home) => path.join(root, home)), ...shadow.stands.near])].filter((dir) => fs.existsSync(dir))
    for (const dir of dirs) if (!watchers.has(dir) && !dirs.some((other) => dir.startsWith(other + path.sep))) watchers.set(dir, watch(dir, seen))
  }
  watchAll()
  const stopWatching = () => {
    for (const one of watchers.values()) one.close()
    supplies.close()
    clearTimeout(timer)
    clearTimeout(later)
  }
  const files = [...new Set([...filesIn(root), ...phrases().filter(isWords), ...project.created(), ...project.edits.map((e) => e.file).filter(isPart)])]
  shadow.tidy(files)
  const [told, wears] = [{}, {}]
  for (const file of files) {
    const { text, marks, places: at, wears: worn } = shownIn(project, file)
    if (text === null) {
      shadow.copy(file)
      continue
    }
    shadow.put(new Map([[file, text]]), new Map([[file, marks]]))
    if (isDart(file)) [told[file.slice(4)], wears[file.slice(4)]] = [at, worn]
  }
  /** Data that the app takes along are remembered as they are, for the day when they change. */
  const noteData = () => {
    for (const file of desk.page.data()) if (!shadow.texts.has(file)) shadow.texts.set(file, project.disk(file))
  }
  noteData()
  // The drafts may ask for more of the packages than what is on the disk.
  keepUp()
  places = { version: 0, files: told, wears }
  known = { libraries: project.libraries, version: project.libraries.version }

  project.compile = async (files) => (lost === null ? inTurn(() => compile(files)) : undefined)

  const log = process.env.TASWEER_LOG ? (line) => fs.appendFileSync(process.env.TASWEER_LOG, `${line}\n`) : () => {}
  runner = new Runner({
    sdk, dir: shadow.dir, start: shadow.start, port: await freePort(), args: desk.options.args ?? [], log,
    starting() {
      sent = [...listeners.values()].filter((page) => !coming.has(page))
      sent.forEach(comes)
      tell('starts')
    },
    /** The app in the page goes on, but nothing new would come to it any more. */
    ended() {
      // Nobody knows what it has stumbled over.
      putOnStage(null)
      lost = runner.heard() || 'Flutter закончил работу сам. Откройте проект заново.'
      // One that stops each time would go on like this.
      if (isFrail) return tell('unbuilt', lack())
      isFrail = true
      tryAgain()
    },
  })
  process.once('exit', () => runner.close())
  doing('Flutter собирает приложение. В первый раз это может занять несколько минут.', 10 * 60_000)
  const begin = async () => {
    for (;;) {
      try {
        await runner.open((step) => log(step))
        shadow.hasBegun()
        return await keep(runner.address, () => runner.isOpen)
      } catch (error) {
        if (isClosed || !shadow.stands.learn(error.message)) throw error
        if (!here) doing('Часть пакетов в браузере не собирается, и Flutter собирает приложение ещё раз, уже без неё.', 10 * 60_000)
        make()
      }
    }
  }
  try {
    await begin()
    project.problem = runner.phraseProblem
  } catch (error) {
    const known = unmade(error.message, { root, packages: shadow.stands.packages })
    if (known || !problemsIn(error.message).length) {
      stopWatching()
      throw known ? new StartError(known.text, known.code) : new StartError(`приложение не запустилось. Flutter пишет: ${error.message.slice(0, 600)}`)
    }
    // What is wrong in the code of the project can be put right in the editor, by Claude as well.
    ;[lost, project.problem] = [error.message, null]
    logger.error(`  Приложение не собирается. ${lack().problem}`)
  }

  const letters = new Letters({ sdk, phone: usedOn(root).phone })
  /** What has to be said to the page in another way than the tool says it. */
  const otherWords = (address) => {
    if (NAMES.test(address)) return (said) => said.replaceAll(`${runner.address}/`, '/')
    const [asked] = address.split('?')
    return asked === LIST ? (said) => JSON.stringify(letters.among(taken.among(JSON.parse(said)))) : asked === FILES ? (said) => taken.withThose(said) : null
  }
  /** Gives what the tool of Flutter has at an address, or what `otherwise` does when it has nothing there. */
  const pass = (req, res, address = req.url, otherwise = null, tries = 3) => {
    const reworded = otherWords(address)
    const headers = { ...req.headers, host: `127.0.0.1:${runner.port}`, ...(reworded && { 'accept-encoding': 'identity' }) }
    // What the page has kept of these may be old, though the file of the tool is the same.
    if (reworded) delete headers['if-none-match']
    const upstream = http.request({ host: '127.0.0.1', port: runner.port, method: req.method, path: address, headers }, (answer) => {
      if (otherwise && answer.statusCode === 404) return void answer.resume().once('end', otherwise)
      if (!reworded || answer.statusCode !== 200) return void answer.pipe(res.writeHead(answer.statusCode, answer.headers))
      answer.toArray().then((parts) => {
        const said = reworded(Buffer.concat(parts).toString())
        const { 'transfer-encoding': _, etag, ...own } = answer.headers
        res.writeHead(200, { ...own, 'cache-control': 'no-store', 'content-length': Buffer.byteLength(said) }).end(said)
      }, failed)
    })
    const isPlain = req.method === 'GET'
    const failed = ({ code }) => {
      if (res.headersSent) return void res.destroy()
      // The tool hangs up on whoever asks for a file that it is just writing anew.
      if (isPlain && code === 'ECONNRESET' && tries) return void setTimeout(pass, 50, req, res, address, otherwise, tries - 1)
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' }).end('Приложение сейчас не отвечает.')
    }
    upstream.on('error', failed)
    isPlain ? upstream.end() : req.pipe(upstream)
  }
  const by = `Dart/${dartIn(sdk)} (dart:io)`
  // An address with a long question in it is no trouble for a phone.
  const server = http.createServer({ maxHeaderSize: 1 << 18 }, (req, res) => {
    const [route] = req.url.split('?')
    const [, part] = ENGINE.exec(route) ?? []
    const script = SCRIPTS.get(route) ?? LATER.get(route) ?? (part && engineAt(part))
    if (script) {
      return void fs.readFile(script, (error, code) => {
        if (error) return void res.writeHead(404).end()
        res.writeHead(200, { 'content-type': route.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', 'cache-control': 'no-store' }).end(code)
      })
    }
    const letter = letters.at(route)
    if (letter) return void fs.createReadStream(letter).on('error', () => res.destroy()).pipe(res.writeHead(200, { 'content-type': 'font/ttf', 'cache-control': 'max-age=86400' }))
    if (route.startsWith(OUT)) return void (desk.allowed(req.headers.host) ? goOut(req, res, { by }) : res.writeHead(403).end())
    const asked = (name) => new URL(req.url, 'http://localhost').searchParams.get(name)
    const isOwn = req.method === 'POST' && req.headers.origin === `http://${req.headers.host}`
    if (route === THERE && isOwn) {
      isHere(asked('page'))
      return void res.writeHead(204).end()
    }
    if (route === AGAIN && isOwn) return void again(Number(asked('version'))).then(() => res.writeHead(204).end(), () => res.writeHead(500).end())
    const failed = (error) => void res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(error.stack))
    const { url } = req
    const picture = route.startsWith(ASSETS) && isPicture(route) ? desk.project.images().fileAt(route) : null
    if (picture) {
      const { project } = desk
      const own = () => res.writeHead(200, { 'content-type': typeOf(picture) ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(project.bytes(picture))
      given.set(picture, digest(project.bytes(picture)))
      // The drafts may have another picture there. One that the app does not take along yet the tool has never heard of.
      req.url = `/${picture.split('/').map(encodeURIComponent).join('/')}`
      return void desk.handle(req, res, (error) => {
        req.url = url
        if (error) return failed(error)
        newer.has(picture) ? own() : pass(req, res, url, own)
      })
    }
    const other = taken.at(route)
    if (other) {
      const give = () => fs.createReadStream(other.file).on('error', () => res.destroy()).pipe(res.writeHead(200, { 'content-type': other.type, 'cache-control': 'no-store' }))
      return void (other.isPlain ? give() : pass(req, res, url, give))
    }
    void desk.handle(req, res, (error) => {
      if (error) return failed(error)
      // A page of the app is always the same file, whatever its address is.
      const isPage = req.method === 'GET' && /text\/html/.test(req.headers.accept ?? '') && !/\.\w+$/.test(route)
      if (isPage && lost !== null) return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(nothing(shadow.name))
      pass(req, res, isPage ? '/' : req.url)
    })
  })
  /** Lets a page of the app hear the news, and no other one: any page may open a web socket to any server. */
  const listen = (req, socket, head) => {
    const { host: at, origin } = req.headers
    if (!desk.allowed(at) || !URL.canParse(origin) || new URL(origin).host !== at) return void socket.end('HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n')
    const page = new URL(req.url, 'http://localhost').searchParams.get('page')
    const line = new PageSocket(req, socket, head, {
      heard() {},
      ended() {
        listeners.delete(line)
        isHere(page)
      },
    })
    listeners.set(line, page)
    if (lost === null) comes(page)
    tell('places', places, [line])
    if (lost !== null) tell('unbuilt', lack(), [line])
    else if (project.problem) tell('problem', toldOf(project.problem), [line])
  }
  // The app is told of new code through a socket of the tool.
  server.on('upgrade', (req, socket, head) => {
    if (req.url === LINE) return holdLine(req, socket, head, desk.allowed)
    if (req.url.startsWith(`${NEWS}?`)) return listen(req, socket, head)
    const upstream = net.connect(runner.port, '127.0.0.1', () => {
      const headers = Object.entries({ ...req.headers, host: `127.0.0.1:${runner.port}`, ...(req.headers.origin && { origin: runner.address }) }).map(([name, value]) => `${name}: ${value}`)
      upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`)
      upstream.write(head)
      socket.pipe(upstream).pipe(socket)
    })
    for (const [one, other] of [[socket, upstream], [upstream, socket]]) one.on('error', () => other.destroy())
  })
  const open = await freeOf(port ? [port] : portsFor(root, FIRST))
  await new Promise((done, failed) => server.once('error', failed).listen(open, '127.0.0.1', done))
  here = `http://127.0.0.1:${open}`
  const address = `http://localhost:${open}${base}`
  answers(address)

  // The system of a Mac may tell of the last changes a moment later than the app is there.
  for (const one of watchers.values()) one.look()
  isUp = true
  if (changed.size) await takeIn()
  // The tool that runs is one of the Flutter that the packages were for.
  supplies.watch(({ isOfAnother, ...what }) => (isOfAnother ? tell('problem', { text: 'Проект перешёл на другую версию Flutter. Откройте его заново.' }) : supply(what)))
  server.once('close', () => {
    isClosed = true
    stopWatching()
    runner.close()
    desk.close()
  })
  return address
}
