// The code of the samples: a component of the app by itself, in all that it can look like. The copy of the app has it beside its own code, and the app that runs makes them, see app/samples.dart.
import path from 'node:path'
import { maker } from '../dart/madeup.js'
import { attempt } from '../dart/spell.js'
import { madeIn, valueOf } from '../dart/values.js'
import { problemsIn } from './runner.js'

/** The file in the folder with what Tasweer adds. */
export const SAMPLED = 'sampled.dart'
/** With nothing to show. It has to do for an app without Material too. */
export const NONE = `import 'package:flutter/widgets.dart';

Map<String, List<WidgetBuilder>> get ways => {};
Widget ground(BuildContext context, Color? paper, Widget child) => child;
`

/** So many places of the code are looked at to see what a component is told. */
const PLACES = 12
/** So many of them are tried, the one that says most first. */
const TRIES = 3
/** A picture that says nothing, for the place of one that only the running app knows. */
const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAB4AQMAAABPbGssAAAABlBMVEXW1tYAAABkiipBAAAAGUlEQVR42u3BAQ0AAADCoPdPbQ8HFAAADwYJ2AABe5SMGwAAAABJRU5ErkJggg=='
/** What ticks for a sample, see app/samples.dart. */
const STILL = { sort: 'class', name: 'Still' }
const DART = ['ui', 'async', 'collection', 'convert', 'math', 'typed_data', 'developer', 'io', 'js_interop', 'isolate']
/** The least Dart that the code here needs. */
const LEAST = [3, 8]

/**
 * @typedef {{ id: string, props?: Record<string, string | boolean | null>, way?: string }} Cell one look of the component: what it is told for that, and the constructor that makes it
 * @typedef {{ key: string, cells: Cell[], id?: string | null }} Asked the component, and a copy of it that the others are to be like
 * @typedef {{ text: string, places: import('./shadow.js').Place[], lacks: string[], same: string[], lines: { from: number, to: number, code: string }[] }} Sampled `lacks` are the cells that nothing could be made up for, those that are the `same` are made like the first one, and `lines` say where the code of each try stands
 */

/**
 * By what address a file gets the library of a thing.
 * @param {import('./project.js').FlutterProject} project
 * @param {Set<string>} [refused] addresses among them are those of libraries that the app cannot have
 * @returns {(thing: import('../dart/libraries.js').Thing) => string | null}
 */
export function addressesOf(project, refused = new Set()) {
  const { libraries, lib: { packages } } = project
  const { host } = libraries
  /** By what addresses the project takes things from others, those first that most of its files know. */
  const addresses = () => {
    const counts = new Map(project.takes.draws.map((uri) => [uri, Infinity]))
    for (const unit of libraries.units.values()) if (!host.isFixed(unit.path)) for (const { uri } of unit.imports) if (/^(package|dart):/.test(uri)) counts.set(uri, (counts.get(uri) ?? 0) + 1)
    return [...counts].toSorted(([, a], [, b]) => b - a).flatMap(([uri]) => (refused.has(uri) ? [] : uri))
  }
  let taken
  return (thing) => {
    const { path: file } = libraries.libraryOf(thing.unit)[0]
    if (project.isInside(file)) return project.uriOf(project.rel(file))
    // For a browser a package may have something else in the place of one of its files, so it is asked the way that the project asks it.
    taken ??= addresses()
    const uri = taken.find((uri) => libraries.named(host.resolve(uri), thing.name) === thing)
    if (uri) return uri
    const own = DART.find((name) => host.resolve(`dart:${name}`) === file)
    const home = packages.homeOf(file)
    const last = own ? `dart:${own}` : home ? `package:${home}/${path.relative(packages.libOf(file), file).split(path.sep).join('/')}` : null
    return refused.has(last) ? null : last
  }
}
/** How the new file calls what it takes from others: each library has a name of its own in it, so that no name is there twice. */
function callers(project, refused) {
  const { libraries } = project
  const names = new Map()
  const known = new Map()
  const core = libraries.host.resolve('dart:core')
  const addressOf = addressesOf(project, refused)
  const prefixOf = (uri) => {
    if (!names.has(uri)) names.set(uri, `tsw${names.size}`)
    return names.get(uri)
  }
  return {
    prefixOf,
    /** The name of a thing. Null for one that only its own library can name. */
    nameOf(thing) {
      if (thing === STILL) return `${prefixOf('samples.dart')}.${thing.name}`
      if (!thing.name || thing.name.startsWith('_')) return null
      if (!known.has(thing)) known.set(thing, libraries.libraryOf(thing.unit)[0].path === core ? '' : addressOf(thing))
      const uri = known.get(thing)
      return uri === null ? null : uri && `${prefixOf(uri)}.${thing.name}` || thing.name
    },
    /** The lines that bring them. Those too whose names nobody says: an extension works without that. */
    brought: () => [...names].map(([uri, name]) => `import '${uri}' as ${name};\n`).join(''),
  }
}

/**
 * Where the address of a picture comes from that is only known by its name: whoever shows it says so.
 * @param {import('./project.js').FlutterProject} project @param {() => { code: string, unit: object }[]} files
 * @param {() => string} onWeb the address of one that is not among the files of the app
 */
export function pictures(project, files, onWeb) {
  const SHOWS = (name) => new RegExp(`\\b[\\w.]*(?:([Aa]sset)|[Nn]etwork|Url|[Cc]ached|[Rr]emote)[\\w.]*\\s*\\((?:[^;()]|\\([^()]*\\)){0,160}?\\b${name}\\b`, 'g')
  const own = new Map()
  const all = (isDrawn) => {
    if (!own.has(isDrawn)) own.set(isDrawn, project.images().choice(null, isDrawn).map(({ file }) => file).filter((file) => /\.svg$/i.test(file) === isDrawn))
    return own.get(isDrawn)
  }
  /** Null where nobody can tell. */
  const isFromApp = ({ hint, owner }) => {
    if (!/^\w+$/.test(hint)) return null
    const home = files().filter(({ unit }) => unit.path === owner?.unit.path)
    for (const some of [home, files()]) {
      const found = some.flatMap(({ code }) => [...code.matchAll(SHOWS(hint))].map(([, asset]) => Boolean(asset)))
      if (found.length) return found.filter(Boolean).length * 2 >= found.length
    }
    return /(url|uri|link|src|network)/i.test(hint) ? false : null
  }
  return (about) => {
    const { nth, isDrawn = false } = about
    const isOwn = about.from ? about.from === 'app' : isFromApp(about)
    const there = isOwn === false ? [] : all(isDrawn)
    if (there.length) return project.images().addressOf(there[(nth ?? 0) % there.length])
    return isDrawn || isOwn ? null : onWeb()
  }
}

/** What the pages of the app stand on, and the letters that are usual there. */
function groundOf(project, say) {
  const of = (name) => say(project.drawn(name))
  const [main] = project.takes.draws
  if (/material/.test(main)) return `${of('Material')}(color: paper ?? ${of('Theme')}.of(context).scaffoldBackgroundColor, child: child)`
  const on = (style, color) => `${of('DefaultTextStyle')}(style: ${style}, child: ${of('ColoredBox')}(color: paper ?? ${color}, child: child))`
  if (/cupertino/.test(main)) return on(`${of('CupertinoTheme')}.of(context).textTheme.textStyle`, `${of('CupertinoTheme')}.of(context).scaffoldBackgroundColor`)
  return on(`const ${of('TextStyle')}(color: ${of('Color')}(0xFF000000), fontSize: 14)`, `const ${of('Color')}(0xFFFFFFFF)`)
}

/** Some widgets have to stand right in another one, and a part of a page that scrolls in such a page. */
function heldIn(project, mod, name, thing, say) {
  const of = (holder) => say(project.drawn(holder))
  if (project.isSliver(thing)) return [`${of('CustomScrollView')}(shrinkWrap: true, primary: false, slivers: [`, '])']
  const root = mod.elements.get(mod.components.get(name)?.root)
  const outer = [root?.cover, root?.around, root].flat().map((one) => (typeof one === 'string' ? one : one?.tag)).find((tag) => /^(Expanded|Flexible|Spacer|Positioned)\b/.test(tag ?? ''))
  if (!outer) return ['', '']
  return outer.startsWith('Positioned') ? [`${of('Stack')}(children: [`, '])'] : [`${of('Row')}(children: [`, '])']
}

const quoted = (words) => `'${words.replace(/[\\'$]/g, '\\$&').replaceAll('\n', '\\n')}'`
const later = ([a, b], [c, d]) => (a === c ? b >= d : a > c)

/**
 * The code of some looks of a component. For each of them there are several tries, and the app shows the first that works: the first is told what some place of the code tells it, the next all that it can be told,
 * and the last no more than it has to be.
 * @param {import('./project.js').FlutterProject} project
 * @param {Asked} asked
 * @param {Set<string>} [refused] what the app could not be made with: the code of a try, or the address of a library
 * @returns {Sampled | null} null where the component is not there any more
 */
export function sampledOf(project, { key, cells, id = null }, refused = new Set()) {
  const { libraries } = project
  const [file, name] = key.split('#')
  const mods = [...project.scan().mods.values()].filter((mod) => mod.dart).map((mod) => project.shown(mod))
  const mod = mods.find((one) => one.file === file)
  const thing = mod?.components.get(name)?.thing
  if (!thing || thing.isAbstract || name.startsWith('_')) return null
  const { nameOf, prefixOf, brought } = callers(project, refused)
  const say = (one) => one && nameOf(one)
  const files = () => mods
  const tool = maker(libraries, { nameOf, files, drawn: (name) => (name === STILL.name ? STILL : project.drawn(name)), picture: pictures(project, files, () => PICTURE) })

  const isIt = (el) => el.thing?.name === thing.name && el.thing.unit.path === thing.unit.path
  const places = mods.flatMap((one) => [...one.elements.values()].filter((el) => isIt(el) && el.owner !== name).map((el) => ({ el, mod: one })))
  const isNear = ({ el }) => el.id === id || (id !== null && project.coreOf(el.id) === id)
  const told = places.toSorted((a, b) => isNear(b) - isNear(a)).slice(0, PLACES).map((place) => ({ ...place, ...tool.toldAt(place.el, place.mod) }))
  const likely = told.toSorted((a, b) => isNear(b) - isNear(a) || b.sure - a.sure || b.given.size - a.given.size)
  const [open, close] = heldIn(project, mod, name, thing, say)
  const usual = thing.ways.has('') ? '' : [...thing.ways.keys()].find((way) => !way.startsWith('_')) ?? ''

  /** The tries for one look, each with the place of the code that it is like. */
  const triesFor = ({ props = {}, way }) => {
    const looks = (how, given, isFull) => new Map(libraries.toldBy(thing, how).flatMap((one) => {
      if (!Object.hasOwn(props, one.name)) return []
      const value = props[one.name]
      // What the code does not tell it is not there as it is.
      if (value === null && !one.required && !isFull && !given.has(one.name)) return []
      if (typeof value !== 'string') return [[one.name, String(value)]]
      const choice = libraries.choicesOf(thing, one.kind)
      return choice?.values.includes(value) ? [[one.name, `${say(choice)}.${value}`]] : []
    }))
    const callOf = (how, given, more) => attempt(() => {
      const names = new Set(libraries.toldBy(thing, how).map((one) => one.name))
      return tool.callOf(thing, how, new Map([...[...given].filter(([name]) => names.has(name)), ...looks(how, given, more.isFull)]), more)
    })
    const like = way === undefined ? likely : likely.toSorted((a, b) => (b.way === way) - (a.way === way))
    const some = [
      ...like.slice(0, TRIES).map((one) => ({ code: callOf(way ?? one.way, one.given, { types: one.types, letters: new Map(one.letters) }), el: one.el })),
      { code: callOf(way ?? usual, new Map(), { isFull: true }) }, { code: callOf(way ?? usual, new Map(), { isLeast: true }) },
    ]
    return some.filter(({ code }, i) => code !== null && !refused.has(code) && some.findIndex((one) => one.code === code) === i)
  }

  const tries = cells.map((cell) => ({ id: cell.id, all: triesFor(cell) }))
  const ground = groundOf(project, say)
  const prefix = prefixOf(project.takes.draws[0])
  const body = []
  const marks = []
  const lines = []
  let line = 1
  const put = (text) => {
    body.push(text)
    line += text.split('\n').length - 1
  }
  put(`Map<String, List<${prefix}.WidgetBuilder>> get ways => {\n`)
  for (const one of tries) {
    put(`  ${quoted(one.id)}: [\n`)
    for (const { code, el } of one.all) {
      const head = `    (context) => ${open}`
      marks.push({ line, column: head.length, code, el: el ?? likely[0]?.el })
      lines.push({ from: line, to: line + code.split('\n').length - 1, code })
      put(`${head}${code}${close},\n`)
    }
    put('  ],\n')
  }
  put(`};\n${prefix}.Widget ground(${prefix}.BuildContext context, ${prefix}.Color? paper, ${prefix}.Widget child) => ${ground};\n`)

  const own = project.lib.packages.languageOf(path.join(project.root, file))?.split('.').map(Number)
  const head = `// @dart=${(own && later(own, LEAST) ? own : LEAST).join('.')}\n${brought()}\n`
  const above = head.split('\n').length - 1
  return {
    text: head + body.join(''), lacks: tries.filter(({ all }) => !all.length).map(({ id }) => id),
    same: tries.slice(1).filter(({ all }) => all.length && all[0].code === tries[0].all[0]?.code).map(({ id }) => id),
    lines: lines.map(({ from, to, code }) => ({ from: from + above, to: to + above, code })),
    places: marks.flatMap(({ line, column, code, el }) => (el ? [{ ...placeOf(project, el, thing), at: `${line + above}:${column + nameIn(code) + 1}` }] : [])),
  }
}
/** Where Flutter says that such a widget is made: at the last name of the constructor, or at the first one when there are types between them. */
function nameIn(code) {
  const { callee, start } = valueOf(code).node
  return (callee.type === 'Member' && callee.value.type !== 'Typed' ? callee.at.start : callee.start) - start
}
/** A sample is known as the place of the code that it is like. */
function placeOf(project, el, thing) {
  const { way } = madeIn(el.node)
  return { id: project.coreOf(el.id) ?? el.id, tag: way ? `${thing.name}.${way}` : thing.name, sum: '', own: '', inside: '', home: 0 }
}

/**
 * What of it the app cannot be made with.
 * @param {Sampled} sampled @param {string} problem all that Flutter has said
 * @returns {string[] | null} null when nothing that it says is about this file
 */
export function refusedIn({ text, lines }, problem) {
  const own = problemsIn(problem).filter(({ file }) => file.endsWith(`/${SAMPLED}`)).map(({ line }) => line)
  const all = text.split('\n')
  const gone = own.flatMap((line) => /^import '([^']+)'/.exec(all[line - 1])?.[1] ?? [])
  return own.length ? [...gone, ...lines.filter(({ from, to }) => own.some((line) => line >= from && line <= to)).map(({ code }) => code)] : null
}
