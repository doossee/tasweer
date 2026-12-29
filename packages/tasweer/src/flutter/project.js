// A project of Flutter: the same drafts as those of a site, over files of Dart and what its packages say.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { knowSizes } from '../classes.js'
import { blockOf, parentAt, unitsIn } from '../dart/change.js'
import { Libraries } from '../dart/libraries.js'
import { isDart, keysIn, knowProject } from '../dart/module.js'
import { askedOf, freeNames } from '../dart/names.js'
import { reach } from '../dart/reach.js'
import { countsOf, sumOf } from '../dart/units.js'
import { contextAt, themed, UNITS } from '../dart/values.js'
import { EditError } from '../errors.js'
import { slotsOf } from '../icu.js'
import { missing, unmarked } from '../ids.js'
import { readLocales } from '../locales.js'
import { parseModule } from '../parse.js'
import { hash, Project } from '../project.js'
import { fileOf } from '../renames.js'
import { readSkin } from '../skin.js'
import { packagesOf } from './packages.js'
import { sampleOf } from './samples.js'
import { usedOn } from './shadow.js'
import { constantsOf, rolesOf, themeOf } from './tokens.js'
import { codeOf, isLeftOut, isWords } from './words.js'

/** What tools write by themselves. */
const MADE = /\.(g|gr|gen|freezed|config|mocks|pb|pbenum|pbjson|pbserver|chopper|swagger|reflectable|template)\.dart$|(^|\/)(generated|gen|l10n|firebase_options\.dart|generated_plugin_registrant\.dart)(\/|$)/
/** What belongs to other platforms has no phrases of the app. */
const PLATFORMS = new Set(['android', 'ios', 'macos', 'windows', 'linux', 'web'])
/** Libraries that everything on a page is made of. Newer apps take Material from a package of its own. */
const DRAWS = /^package:(flutter|material_ui|cupertino_ui)\/(material|material_ui|cupertino|cupertino_ui|widgets)\.dart$/
const USUAL = ['package:material_ui/material_ui.dart', 'package:flutter/material.dart', 'package:flutter/widgets.dart']

/** Sizes that grow with the screen come from here. */
export const SCREEN = 'package:flutter_screenutil/flutter_screenutil.dart'

/** Parts that almost every design system has, whatever stands before their names: `app_button.dart`. */
const PRIMITIVES = /(^|_)(button|input|text_?field|badge|card|chip|select|dropdown|checkbox|switch|dialog|modal|bottom_?sheet|tooltip|tabs?|avatar|label|radio|loader|spinner|app_?bar|divider|tile|snack_?bar|toast)$/

const addressOf = (place) => place.into ?? place.before ?? place.after
const WRAPS = { row: 'flex flex-row gap-', column: 'flex flex-col gap-', box: 'p-' }
const ROOM = 16

/** The folder with the most parts of a design system, or null when none looks like one. */
export function findUi(files) {
  const found = new Map()
  for (const file of files) {
    const dir = path.posix.dirname(file)
    if (PRIMITIVES.test(path.posix.basename(file, '.dart'))) for (const one of [dir, path.posix.dirname(dir)]) found.set(one, (found.get(one) ?? 0) + (one === dir ? 1 : 0.4))
  }
  const [best] = [...found].filter(([dir, n]) => n >= 1.5 && dir !== 'lib' && dir !== '.').sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
  return best?.[0] ?? null
}

export class FlutterProject extends Project {
  /** @param {ConstructorParameters<typeof Project>[0]} about */
  constructor(about) {
    super({ ...about, options: { ...about.options, src: 'lib' } })
    this.name = nameOf(this.root)
    /** What the files of the project have in them now, with whole files that the drafts have brought. */
    this.lib = { texts: new Map(), packages: null, stamp: '' }
    this.libraries = new Libraries({
      resolve: (uri) => (uri.startsWith(`package:${this.name}/`) ? path.join(this.src, uri.slice(this.name.length + 9)) : (this.lib.packages?.resolve(uri) ?? null)),
      read: (file) => this.lib.texts.get(file) ?? (this.isInside(file) ? null : readText(file)),
      isFixed: (file) => !this.isInside(file) && !this.lib.near?.some((dir) => file.startsWith(dir)),
    })
    this.learn()
    this.foundUi = about.options?.ui ?? findUi(this.filesLike(/\.dart$/))
    this.uiDir = this.foundUi ?? 'lib/ui'
  }

  /** Whether a file is one of those that the person edits here, and not of a package. */
  isInside(file) {
    return typeof file === 'string' ? file.startsWith(this.src + path.sep) : false
  }

  isSource(file) {
    return isDart(file) && this.isInside(file) && !MADE.test(this.rel(file))
  }

  /** Where the packages are is written down once more each time they are brought. */
  findPackages() {
    const found = packagesOf(this.root)
    const stamp = found && `${found.file} ${fs.statSync(found.file).mtimeMs}`
    if (stamp === this.lib.stamp && this.lib.packages) return
    Object.assign(this.lib, { packages: found, stamp, near: [...(found?.dirs ?? [])].filter(([name, { isNear }]) => isNear && name !== this.name).map(([, { root }]) => root + path.sep) })
    for (const file of [...this.libraries.units.keys()]) this.libraries.forget(file)
    for (const kept of [this.libraries.given, this.libraries.sorts]) kept.clear()
  }

  /** Reads what the files of the project have for each other, with what Claude has made of them in the drafts. */
  learn() {
    this.findPackages()
    const { libraries } = this
    // What a file is with its drafts can be told only when it is known what the others have, and that may be new too.
    for (let n = 0, version = -1; n < 3 && libraries.version !== version; n++) {
      version = libraries.version
      const texts = new Map()
      for (const file of this.filesLike(/\.dart$/)) texts.set(path.join(this.root, file), this.drafts(file) ?? this.disk(file))
      this.lib.texts = texts
      for (const file of new Set([...texts.keys(), ...libraries.units.keys()])) if (!libraries.host.isFixed(file)) libraries.unit(file)
    }
    if (this.takes?.version === libraries.version) return
    const uses = new Map()
    let [near, whole] = [0, 0]
    for (const [file, { imports }] of libraries.units) {
      if (!this.isInside(file)) continue
      for (const { uri } of imports) {
        const isWay = !/^\w+:/.test(uri)
        if (isWay) near++
        else if (uri.startsWith(`package:${this.name}/`)) whole++
        else uses.set(uri, (uses.get(uri) ?? 0) + 1)
      }
    }
    const used = [...uses].sort((a, b) => b[1] - a[1]).map(([uri]) => uri)
    this.takes = { version: libraries.version, isRelative: near > whole, draws: [...new Set([...used.filter((uri) => DRAWS.test(uri)), ...USUAL])].filter((uri) => libraries.host.resolve(uri)), used: used.filter((uri) => !DRAWS.test(uri)), homes: new Map() }
    // Versions of a file from git may have to be joined before any page has been read.
    this.introduce()
  }

  /** A file that the drafts have rewritten as a whole, by Claude for one. Any other edit changes nothing that the rest of the project knows of. */
  drafts(file) {
    if (!this.edits.some((e) => e.type === 'patch' && e.file === file)) return null
    const mod = this.isModule(file) ? this.readOrNull(file) : null
    return mod ? unmarked(this.live(mod).code) : null
  }

  /** The address of a library that has something by this name: first what the pages are made with, then the project itself, then packages that it uses already. */
  home(name) {
    const { homes, draws, used } = this.takes
    if (!homes.has(name)) {
      const { libraries } = this
      const has = (uri) => libraries.named(libraries.host.resolve(uri), name)
      const own = () => [...libraries.units.values()].filter((unit) => this.isInside(unit.path) && unit.things.has(name) && !unit.of).map((unit) => this.uriOf(this.rel(unit.path)))
      homes.set(name, draws.find(has) ?? own()[0] ?? used.find(has) ?? null)
    }
    return homes.get(name)
  }
  /** How a file of the project is called in the code. */
  uriOf(file) {
    return `package:${this.name}/${path.posix.relative('lib', file)}`
  }

  /** The file behind an address in the code. Those of other packages are none of the project. */
  async resolveFile(source, file) {
    const own = `package:${this.name}/`
    const at = source.startsWith(own) ? path.posix.join('lib', source.slice(own.length)) : /^\w+:/.test(source) ? null : path.posix.join(path.posix.dirname(file), source)
    return at && this.exists(at) ? at : null
  }

  /** The parser asks what is known of the project that it reads for. */
  introduce() {
    knowProject({ libraries: this.libraries, root: this.root, name: this.name, isRelative: this.takes.isRelative, homes: (name) => this.home(name), isSliver: (thing) => this.isSliver(thing), counts: () => this.counts() })
  }
  parse(rel, code) {
    this.introduce()
    const rev = hash(code)
    const hit = this.cache.get(rel)
    const { version } = this.libraries
    if (hit?.rev === rev && hit.version === version) return hit
    const mod = Object.assign(parseModule(rel, code), { rev, version })
    this.cache.set(rel, mod)
    return mod
  }

  /** What the app may count its sizes in, beside pixels. An older package does not have all of them. */
  units() {
    const { members = [] } = this.libraries.named(this.libraries.host.resolve(SCREEN), 'SizeExtension') ?? {}
    return [...UNITS].filter((unit) => members.includes(unit))
  }
  /** How the sizes of the whole project are counted. */
  counts() {
    return sumOf([...this.cache.values()].filter((mod) => mod.dart).map(countsOf))
  }

  /** What a widget of the project shows first is a part of a page that scrolls. */
  isSliver(thing, deep = 0) {
    const file = this.rel(thing.unit.path)
    if (deep > 8 || !this.isModule(file)) return thing.name.startsWith('Sliver')
    const mod = this.readOrNull(file)
    const root = mod?.elements.get(mod.components.get(thing.name)?.root)
    return Boolean(root) && (root.tag.startsWith('Sliver') || this.isSliver(root.thing, deep + 1))
  }

  scan() {
    this.learn()
    return super.scan()
  }

  keyOfThing(thing) {
    const file = thing && this.isInside(thing.unit.path) ? this.rel(thing.unit.path) : null
    return file && this.isModule(file) ? `${file}#${thing.name}` : null
  }

  /** What only the server needs to know of a widget leads from one thing to the next without an end. */
  async infoOf({ thing, how, told, around, words, pieces, nameAt, at, way, holds, look, asked, ...el }, mod, mods) {
    const info = await super.infoOf(el, mod, mods)
    const { can, busy } = el.className ?? {}
    return { ...info, className: info.className && { ...info.className, can, busy, units: unitsIn(mod) ?? undefined }, component: this.keyOfThing(thing), icon: undefined }
  }

  /** Flutter makes a function of a phrase that the code puts something in, and the code tells it only what it has told it until now. */
  async stagePhrase(edit) {
    if (isWords(this.phrases().at(edit.space, edit.locale)?.file ?? '')) {
      const same = this.phrases().phrases.find((p) => p.layers[edit.locale]?.some((l) => l.space === edit.space && l.path.join('.') === edit.path.join('.')))
      const known = new Set(Object.values(same?.layers ?? {}).flat().flatMap(({ value }) => slotsOf(value)))
      const fresh = slotsOf(edit.value).find((slot) => !known.has(slot))
      if (fresh) throw new EditError(`Код не знает, что подставить вместо {${fresh}}. Попросите Claude.`)
    }
    return super.stagePhrase(edit)
  }
  phrases(read = (rel) => this.text(rel)) {
    return readLocales(this.root, read, PLATFORMS)
  }
  asks(file, _code, { key }) {
    return this.timesAsked(file, _code, key) > 0
  }
  timesAsked(file, _code, key) {
    const mod = this.isModule(file) ? this.readOrNull(file) : null
    return mod ? (keysIn(this.live(mod)).get(key) ?? 0) : 0
  }

  async componentKey() {
    return null // Every widget knows itself what it is.
  }

  /** The app starts by itself, and nothing can take the place of its pages. */
  async gate() {
    return null
  }

  insertableIn(lives, components) {
    return [...lives.values()].flatMap((mod) =>
      [...mod.components.values()].flatMap(({ name, thing }) => {
        const key = `${mod.file}#${name}`
        const { system, kind, usages, exported } = components[key]
        if (!exported || (!system && kind !== 'reused') || !this.sample(thing)) return []
        return [{ key, name, system, uses: usages.length }]
      })
    )
  }
  sample(thing) {
    const { version } = this.libraries
    if (this.samples?.version !== version) this.samples = { version, of: new Map() }
    const { of } = this.samples
    if (!of.has(thing)) of.set(thing, sampleOf(thing, this.libraries))
    return of.get(thing)
  }

  async loadPalette() {
    this.theme()
  }

  constants() {
    const { version } = this.libraries
    if (this.consts?.version !== version) this.consts = { version, ...constantsOf([...this.libraries.units.values()].filter((unit) => this.isInside(unit.path)), this.libraries) }
    return this.consts
  }
  /** A class of the library that the pages are made with. */
  drawn(name) {
    const { libraries } = this
    return this.takes.draws.map((uri) => libraries.named(libraries.host.resolve(uri), name)).find(Boolean) ?? null
  }

  theme() {
    const constants = this.constants()
    if (this.steps?.constants !== constants) {
      const value = themeOf(constants, { hasMaterial: Boolean(this.drawn('TextTheme')) })
      knowSizes(Object.keys(value.text))
      this.steps = { constants, value }
    }
    return this.steps.value
  }

  /** The names that the project has for its colours go before those of the theme. */
  colors() {
    if (this.options.colors) return Object.fromEntries(this.options.colors.map((name) => [name, `var(--color-${name})`]))
    return { ...this.constants().colors, ...Object.fromEntries(rolesOf(this.drawn('ColorScheme'))) }
  }

  /** Themes of an app are made in the code, and cannot be changed here yet. */
  skin() {
    return (this.noSkin ??= readSkin({}, { files: [], text: () => '' }))
  }

  /** An edit that the app cannot be made with is none: `compile` is there while the app runs, and throws. */
  async stageAll(edits) {
    return this.made(await super.stageAll(edits))
  }
  async paste(...about) {
    return this.made(await super.paste(...about))
  }
  async made(done) {
    if (!this.isAsked) await this.compile?.(done.files)
    return done
  }
  /** Asked while a block is carried over the page, and there the app has to stay as it is. */
  async refusal(change) {
    this.isAsked = true
    try {
      return await super.refusal(change)
    } finally {
      this.isAsked = false
    }
  }

  /** What is behind the colours that the pages use, whether or not the project has a name for them. */
  async model() {
    const model = await super.model()
    const used = Object.fromEntries([...this.cache.values()].flatMap((mod) => [...this.tried(mod).colors].filter(([, value]) => value)))
    return { ...model, colorValues: { ...used, ...model.colorValues }, onPhone: usedOn(this.root).isOnPhone }
  }

  async prepare(edit, live, mods) {
    if (edit.type === 'text') edit.was = live.elements.get(edit.id)?.texts.find((t) => t.index === edit.index)?.value
    if (edit.type === 'wrap') {
      if (!Object.hasOwn(WRAPS, edit.direction)) throw new EditError('Неизвестное направление.')
      edit.classes = WRAPS[edit.direction] + this.nameOfRoom(ROOM)
    }
    // A block that comes from another place is ready.
    if (edit.type !== 'insert' || edit.needs) return
    edit.needs = []
    if (edit.block) edit.code = this.block(edit.block, live, live.elements.get(addressOf(edit.place)))
    else if (edit.componentKey) {
      const [file, name] = edit.componentKey.split('#')
      const component = mods.get(file)?.components.get(name)
      const goal = live.elements.get(addressOf(edit.place))
      if (component && file === live.file && name === goal?.owner) throw new EditError(`${name} нельзя положить внутрь него самого.`)
      edit.code = component && this.sample(component.thing)
      edit.needs.push({ component: name, importPath: file === live.file ? null : this.uriOf(file) })
    }
    if (!edit.code) throw new EditError('Это нельзя вставить само по себе. Попросите Claude.')
  }

  /** The project may have a name of its own for a size: `AppSpacing.md`. */
  nameOfRoom(size) {
    return Object.entries(this.constants().sizes.spacing).find(([, px]) => px === size)?.[0] ?? String(size)
  }

  /** The code of a plain block, as this version of Flutter has it. */
  block(kind, live, goal) {
    const hasTheme = Boolean(goal && contextAt(goal.way) && this.drawn('Theme'))
    const units = unitsIn(live)
    const sized = (n, of) => (units?.[of] && /^\d/.test(n) ? `${n}.${units[of]}` : n)
    const style = () => (hasTheme ? themed(['textTheme', 'headlineSmall'], { code: live.code, scope: live.unit, libraries: this.libraries, way: goal.way }) : `TextStyle(fontSize: ${sized('24', 'text')}, fontWeight: FontWeight.w600)`)
    const row = this.drawn('Row')
    const gap = (of) => (row && this.libraries.toldBy(row).some((t) => t.name === 'spacing') ? `  spacing: ${sized(this.nameOfRoom(ROOM), of)},\n` : '')
    const text = "Text('Текст')"
    return {
      heading: () => `Text('Заголовок', style: ${style()})`,
      text: () => text,
      row: () => `Row(\n  mainAxisSize: MainAxisSize.min,\n${gap('across')}  children: [${text}],\n)`,
      column: () => `Column(\n  mainAxisSize: MainAxisSize.min,\n  crossAxisAlignment: CrossAxisAlignment.start,\n${gap('along')}  children: [${text}],\n)`,
    }[kind]?.()
  }

  async packed(live, id, place, mods, bare = false) {
    const element = live.elements.get(id)
    if (!element) throw missing(id)
    const target = fileOf(addressOf(place))
    const home = mods.get(target)
    if (!home) throw new EditError('Файл не найден в проекте.')
    const there = this.live(home)
    const goal = there.elements.get(addressOf(place))
    if (!goal) throw missing(addressOf(place))
    const whole = (!bare && element.whole) || (element.around[0] ?? element.node)
    const { uses, names } = reach(live, whole, there, place)
    const needs = [...[...uses.keys()].flatMap((name) => this.needed(name, live, there, goal)), ...this.extended(live, whole, there)]
    const block = blockOf(live, whole === element.whole ? element : { ...element, whole, listNode: null }, parentAt(there, place), names)
    return { code: unmarked(block.code(false)), needs }
  }

  /** What a name of one file is in another: nothing to bring when both know it, or the library that has it. */
  needed(name, live, there, goal) {
    const { libraries } = this
    const { unit } = live
    const line = unit.imports.find((i) => i.as === name)
    const isSame = live.file === there.file
    if (line) {
      const uri = this.wholeUri(line.uri, unit.path)
      const known = there.unit.imports.some((i) => i.as === name && libraries.where(i.uri, there.unit.path) === libraries.where(uri, unit.path))
      return isSame || known ? [] : [{ component: name, importPath: uri, isPrefix: true }]
    }
    const thing = libraries.find(unit, name)
    if (thing && thing.unit.path === there.unit.path && name === goal.owner && !isSame) throw new EditError(`${name} нельзя положить внутрь него самого.`)
    if (isSame || !thing) return []
    if (thing.unit.path === there.unit.path) return [{ component: name, importPath: null }]
    if (name.startsWith('_')) throw new EditError('Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.')
    const own = libraries.libraryOf(unit).some(({ things }) => things.get(name)?.unit.path === thing.unit.path) ? this.uriOf(this.rel(libraries.libraryOf(unit)[0].path)) : null
    const from = own ?? libraries.gives(unit, name)?.line.uri
    // Words such as `String` come with the language itself.
    return from ? [{ component: name, importPath: own ?? this.wholeUri(from, unit.path) }] : []
  }
  /** Extensions that a block uses: their own names are nowhere in it, and `context.l10n` works only where they are known. */
  extended(live, whole, there) {
    if (live.file === there.file) return []
    const { libraries } = this
    const asked = askedOf(whole)
    // What is written out tells what it is, and an extension is on one thing.
    const KIN = { num: /^(num|int|double)$/, String: /^String$/, List: /^(List|Iterable)$/, Map: /^Map$/, BuildContext: /^BuildContext$/ }
    const isUsed = ({ members, on }) => members.some((name) => [...(asked.get(name) ?? [])].some((of) => !of || !on || !Object.values(KIN).some((kin) => kin.test(on.name)) || KIN[of].test(on.name)))
    const own = [...live.unit.things.values()].flatMap((thing) => (thing.sort === 'extension' && !thing.name.startsWith('_') ? { thing, line: { uri: this.uriOf(live.file) } } : []))
    const used = [...own, ...libraries.extensionsIn(live.unit)].filter(({ thing }) => isUsed(thing))
    if (!used.length) return []
    const known = new Set([...there.unit.things.values(), ...libraries.extensionsIn(there.unit).map(({ thing }) => thing)].map((thing) => `${thing.unit.path}#${thing.name}`))
    return used.filter(({ thing }) => !known.has(`${thing.unit.path}#${thing.name}`)).map(({ thing, line }) => ({ component: thing.name, importPath: this.wholeUri(line.uri, live.unit.path) }))
  }
  /** The same address from anywhere: a way from one file to another is good for one of them only. */
  wholeUri(uri, from) {
    if (/^\w+:/.test(uri)) return uri
    const file = this.libraries.where(uri, from)
    return this.isInside(file) ? this.uriOf(this.rel(file)) : uri
  }

  /** Whether code from another version would run here: all that it asks for has to be there already. */
  async stands(file, before, after) {
    try {
      const [was, is] = [before, after].map((code) => parseModule(file, code))
      const known = new Set(freeNames(was.ast))
      return freeNames(is.ast).every((name) => known.has(name) || is.unit.imports.some((line) => line.as === name) || this.libraries.find(is.unit, name))
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return false
    }
  }

  /** Each of these files with those of the project that it takes things from. */
  async waysOut(files) {
    return files.filter((file) => this.isModule(file)).flatMap((file) => [[file], this.takenBy(file)])
  }
  takenBy(file) {
    const full = path.join(this.root, file)
    const unit = this.libraries.unit(full)
    return (unit?.imports ?? []).map((line) => this.libraries.fileOf(line, full)).filter((one) => one && this.isInside(one)).map((one) => this.rel(one))
  }

  isCode(file) {
    return isDart(file) && !MADE.test(file)
  }

  /** With other words in a translation file the code that Flutter has made of it changes too. */
  async output() {
    const out = await super.output()
    const words = new Map(out.filter(({ file }) => isWords(file)).map(({ file, after }) => [file, after]))
    if (!words.size) return out
    for (const [file, after] of await codeOf(this.root, this.lib.packages?.sdk, words)) {
      const before = this.exists(file) ? this.disk(file) : null
      if (before !== null && before !== after && !(await isLeftOut(this.root, file))) out.push({ file, before, after })
    }
    return out
  }

  /** The way Dart itself lays code out, when the file already followed it. */
  async formatted(file, before, after) {
    const sdk = this.lib.packages?.sdk
    const dart = sdk && path.join(sdk, 'bin', 'cache', 'dart-sdk', 'bin', process.platform === 'win32' ? 'dart.exe' : 'dart')
    if (!isDart(file) || !dart || !fs.existsSync(dart)) return after
    const laid = (code) => new Promise((resolve) => {
      const child = execFile(dart, ['format', '--output=show', '--stdin-name', path.join(this.root, file)], { cwd: this.root, timeout: 20_000, maxBuffer: 1 << 26 }, (error, out) => resolve(error ? null : out))
      child.stdin.on('error', () => {}) // It may have ended before it was given all of the code.
      child.stdin.end(code)
    })
    const plain = (code) => code.replace(/\r\n/g, '\n')
    if (plain((await laid(before)) ?? '') !== plain(before)) return after
    return (await laid(after)) ?? after
  }
}

const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}
/** What the project is called in its own code. */
const nameOf = (root) => readText(path.join(root, 'pubspec.yaml'))?.match(/^name:\s*["']?(\w+)/m)?.[1] ?? path.basename(root)
