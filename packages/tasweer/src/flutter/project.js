// A project of Flutter: the same drafts as those of a site, over files of Dart and what its packages say.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { knowSteps, sizesOf, tokens } from '../classes.js'
import { inHand, mayBeOn, namesOf, ownFor, sourceWith } from '../dart/along.js'
import { asSeen } from '../dart/asis.js'
import { blockOf, linesWith, unitsIn } from '../dart/change.js'
import { fieldsIn } from '../dart/fields.js'
import { stepOf } from '../dart/gaps.js'
import { wayOf } from '../dart/imports.js'
import { iconNamed, isIconWidget, isSetOfIcons, placesIn, setBy, shownIn, stylesOf, takesFrom, widgetFor } from '../dart/icons.js'
import { Libraries, OF_FLUTTER } from '../dart/libraries.js'
import { spokenIn } from '../dart/locales.js'
import { gripOf, isLone } from '../dart/lone.js'
import { dressed, isDart, keysIn, knowProject } from '../dart/module.js'
import { askedOf, freeNames } from '../dart/names.js'
import { itemFor } from '../dart/pairs.js'
import { isAddress, packageOf, placesIn as picturesIn } from '../dart/pictures.js'
import { reach, wayToPlace } from '../dart/reach.js'
import { readyCode, readyIn, settingsOf } from '../dart/ready.js'
import { wideIn } from '../dart/room.js'
import { roundAt } from '../dart/rounds.js'
import { makesOf } from '../dart/reshell.js'
import { holderIn, inCode, isPartOf, joined, joinedLook, movesAs, standsFor } from '../dart/shells.js'
import { apartBy, thingsIn } from '../dart/spacing.js'
import { isBar, spotFor, spotsOf } from '../dart/spots.js'
import { asShares } from '../dart/stand.js'
import { standing } from '../dart/standing.js'
import { stirring } from '../dart/stirring.js'
import { styleAt } from '../dart/styles.js'
import { colorAt, skinIn } from '../dart/theme.js'
import { countsOf, sizedAs, sumOf } from '../dart/units.js'
import { isSame } from '../dart/uses.js'
import { knowsTheme, themed, UNITS, valueOf } from '../dart/values.js'
import { EditError } from '../errors.js'
import { letterOf } from '../glyphs.js'
import { closest, LEVELS } from '../icons.js'
import { slotsOf } from '../icu.js'
import { missing, unmarked } from '../ids.js'
import { readLocales } from '../locales.js'
import { parseModule } from '../parse.js'
import { hash, lineOnDisk, newId, Project } from '../project.js'
import { fileOf } from '../renames.js'
import { isSameWay } from '../skin.js'
import { isPicture } from '../sources.js'
import { assetsIn, familiesIn, isTaken, PUBSPEC, withAssets, withOther } from './assets.js'
import { fetchFont, findFonts, fontsNow, lettersOf, stageFont, withFiles } from './fonts.js'
import { families } from './google.js'
import { FlutterImages } from './images.js'
import { movedIn, packagesOf } from './packages.js'
import { freshIn } from './samples.js'
import { entryOf, usedOn } from './shadow.js'
import { constantsOf, rareIn, rolesOf, rolesUsed, stockIn, STYLES, themeOf } from './tokens.js'
import { detach } from './twins.js'
import { codeOf, isLeftOut, isWords, madeOfWords } from './words.js'

/** What tools write by themselves. */
const MADE = /\.(g|gr|gen|freezed|config|mocks|pb|pbenum|pbjson|pbserver|chopper|swagger|reflectable|template)\.dart$|(^|\/)(generated|gen|firebase_options\.dart|generated_plugin_registrant\.dart)(\/|$)/
/** What belongs to other platforms has no phrases of the app. */
const PLATFORMS = new Set(['android', 'ios', 'macos', 'windows', 'linux', 'web'])
/** Libraries that everything on a page is made of. Newer apps take Material from a package of its own. */
const DRAWS = /^package:(flutter|material_ui|cupertino_ui)\/(material|material_ui|cupertino|cupertino_ui|widgets)\.dart$/
const USUAL = ['package:material_ui/material_ui.dart', 'package:flutter/material.dart', 'package:flutter/widgets.dart']

/** Sizes that grow with the screen come from here. */
export const SCREEN = 'package:flutter_screenutil/flutter_screenutil.dart'

/** What the pubspec of an app says when it brings the letters of these icons along. */
const LETTERED = { Icons: /^\s+uses-material-design:\s*true/m, CupertinoIcons: /^\s+cupertino_icons\s*:/m }

/** Drawings of lines come from here. */
export const SVG = 'package:flutter_svg/flutter_svg.dart'
/** What a drawing may be told, in all versions of that library together. */
const OF_SVG = new Set(['key', 'width', 'height', 'fit', 'alignment', 'matchTextDirection', 'allowDrawingOutsideViewBox', 'placeholderBuilder', 'colorFilter', 'semanticsLabel', 'excludeFromSemantics', 'clipBehavior', 'errorBuilder', 'imageBuilder', 'renderingStrategy'])
/** What an app may have among its packages and not use yet. */
const MORE = { SvgPicture: SVG }
/** Parts that almost every design system has, whatever stands before their names: `app_button.dart`. */
const PRIMITIVES = /(^|_)(button|input|text_?field|badge|card|chip|select|dropdown|checkbox|switch|dialog|modal|bottom_?sheet|tooltip|tabs?|avatar|label|radio|loader|spinner|app_?bar|divider|tile|snack_?bar|toast)$/

/** Data and long texts. Nobody has written a larger one by hand. */
const DATA = /\.(json|md|markdown|txt|csv|ya?ml|html?)$/i
const LARGE = 2e6

const addressOf = (place) => place.into ?? place.before ?? place.after
/** A package with more sets of icons than that has collected those of others, and nobody wants to look through them all. */
const KIN = 8
/** Edits that are about a block of a page, and so about all the widgets that it is made of. */
const OF_BLOCKS = /^(class|move|remove|duplicate|wrap|insert|prop)$/
/** These are a page by themselves, or lie over one. */
const APART = /(Dialog|Sheet|Drawer|Overlay|Popup|Page|Screen|Route|Provider|Scope|Layout|Scaffold|Shell)$/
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

/** What a look puts before a constant that is in no class: `lib__ui__sizes` for `lib/ui/sizes.dart`. */
const headOf = (file) => file.replace(/\.dart$/, '').split('/').map((part) => part.replace(/\W+/g, '_')).join('__')

const firsts = new WeakMap()
/** The empty boxes that keep the blocks of a row apart, by their ids, when each of them has a size of its own. Null where there is none, and where only a name stands for one. */
function boxesIn(mod, { look, className }) {
  if (!tokens(className?.classes ?? '').some((util) => util.startsWith('gap-[') && sizesOf(util))) return undefined
  // Of what stands in one place of a list the outer widget is the first.
  if (!firsts.has(mod)) firsts.set(mod, new Map([...mod.elements.values()].map(standing).reverse().map(({ unitNode, id }) => [unitNode, id])))
  return thingsIn(look).map((thing) => (thing && firsts.get(mod).get(thing)) ?? null)
}

export class FlutterProject extends Project {
  /** @param {ConstructorParameters<typeof Project>[0]} about */
  constructor(about) {
    super({ ...about, options: { ...about.options, src: 'lib' } })
    this.name = nameOf(this.root)
    /** Files of fonts that have come from Google, or are on their way. */
    this.fetched = new Map()
    /** What the files of the project have in them now, with whole files that the drafts have brought. */
    this.lib = { texts: new Map(), packages: null, stamp: '', isOfWords: madeOfWords(this.root) }
    this.libraries = new Libraries({
      resolve: (uri) => (uri.startsWith(`package:${this.name}/`) ? path.join(this.src, uri.slice(this.name.length + 9)) : (this.lib.packages?.resolve(uri) ?? null)),
      read: (file) => this.lib.texts.get(file) ?? (this.isInside(file) ? null : readText(file)),
      isFixed: (file) => !this.isInside(file) && !this.lib.near?.some((dir) => file.startsWith(dir)),
      libOf: (file) => (this.isInside(file) ? this.src : (this.lib.packages?.libOf(file) ?? null)),
      headOf: (file) => (this.isInside(file) ? headOf(this.rel(file)) : null),
      languageOf: (file) => this.lib.packages?.languageOf(file) ?? null,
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
    return isDart(file) && this.isInside(file) && !this.isMade(this.rel(file))
  }
  /** Whether some tool has written a file, and will do it again. */
  isMade(file) {
    return MADE.test(file) || Boolean(this.lib?.isOfWords(file))
  }

  /** Where the packages are is written down once more each time they are brought. Until that is done, those of before go on. */
  findPackages() {
    const { packages: was } = this.lib
    const found = packagesOf(this.root, was?.file)
    if (!found && was) return
    const stamp = found && `${found.file} ${fs.statSync(found.file).mtimeMs}`
    if (stamp === this.lib.stamp && was) return
    Object.assign(this.lib, { packages: found, stamp, near: [...(found?.dirs ?? [])].filter(([name, { isNear }]) => isNear && name !== this.name).map(([, { root }]) => root + path.sep) })
    // Most often they are the same ones.
    const moved = was && movedIn(was, found)
    if (moved?.size) this.libraries.move(moved, was.homeOf)
  }

  /** Reads what the files of the project have for each other, with what Claude has made of them in the drafts. */
  learn() {
    this.findPackages()
    this.lib.isOfWords = madeOfWords(this.root)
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
    const lines = [...libraries.units].flatMap(([file, { imports }]) => (this.isInside(file) ? imports.map(({ uri }) => uri) : []))
    const own = `package:${this.name}/`
    for (const uri of lines) if (/^\w+:/.test(uri) && !uri.startsWith(own)) uses.set(uri, (uses.get(uri) ?? 0) + 1)
    const used = [...uses].sort((a, b) => b[1] - a[1]).map(([uri]) => uri)
    this.takes = { version: libraries.version, way: wayOf(lines, own), draws: [...new Set([...used.filter((uri) => DRAWS.test(uri)), ...USUAL])].filter((uri) => libraries.host.resolve(uri)), used: used.filter((uri) => !DRAWS.test(uri)), homes: new Map() }
    // Versions of a file from git may have to be joined before any page has been read.
    this.introduce()
  }

  /** Goes by these files as they are now, when one of them may have something else for the others. */
  hear(files) {
    const { units } = this.libraries
    if (files.some((file) => /\.dart$/.test(file) && units.get(path.join(this.root, file))?.code !== (this.drafts(file) ?? this.disk(file)))) this.learn()
  }

  /** A file that the drafts have rewritten as a whole, by Claude for one, that has a picture, a colour or a size with a name for all of the app, or a widget more. Any other edit changes nothing that the rest of the project knows of. */
  drafts(file) {
    if (!this.edits.some((e) => e.file === file && (['patch', 'token', 'twin'].includes(e.type) || (e.type === 'picture' && !e.id) || (e.type === 'style' && e.changes['/radius'])))) return null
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
      const taken = () => (Object.hasOwn(MORE, name) && new RegExp(`^\\s+${MORE[name].match(/:(\w+)/)[1]}\\s*:`, 'm').test(this.pubspec()) && has(MORE[name]) ? MORE[name] : null)
      homes.set(name, draws.find(has) ?? own()[0] ?? used.find(has) ?? taken())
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
    const top = source.startsWith(own) ? source.slice(own.length) : source.startsWith('/') ? source : null
    const at = top ? path.posix.join('lib', top) : /^\w+:/.test(source) ? null : path.posix.join(path.posix.dirname(file), source)
    return at && this.exists(at) ? at : null
  }

  /** The parser asks what is known of the project that it reads for. */
  introduce() {
    knowProject({ libraries: this.libraries, root: this.root, name: this.name, way: this.takes.way, homes: (name) => this.home(name), uriOf: (file) => this.uriOf(this.rel(file)), addressOf: (set) => this.addressOfSet(set), isSliver: (thing) => this.isSliver(thing), counts: () => this.counts(), fields: () => this.fields(), copiesOf: (thing, unit) => this.copiesOf(thing, unit), wide: () => this.wide(), nowIn: (unit) => this.nowIn(this.rel(unit.path)), isTested: (name) => this.isTested(name) })
  }
  parse(rel, code) {
    this.introduce()
    const rev = hash(code)
    const hit = this.cache.get(rel)
    const { version } = this.libraries
    if (hit?.rev === rev && hit.version === version && isSame(hit.readFrom) && (!hit.fields || hit.fields === this.fields())) return hit
    const mod = Object.assign(dressed(parseModule(rel, code)), { rev, version })
    this.cache.set(rel, mod)
    return mod
  }

  nowIn(file) {
    return this.isModule(file) ? this.live(this.read(file)) : null
  }
  /** The tests are no part of the app, and nobody else reads them here. */
  isTested(name) {
    const word = new RegExp(`(?<![\\w$])${name}(?![\\w$:])`)
    const isAsking = (dir) => fs.readdirSync(dir, { recursive: true }).some((file) => file.endsWith('.dart') && word.test(fs.readFileSync(path.join(dir, file), 'utf8')))
    return ['test', 'integration_test'].some((dir) => this.exists(dir) && isAsking(path.join(this.root, dir)))
  }

  /** What the app may count its sizes in, beside pixels. An older package does not have all of them. */
  units() {
    const { members = [] } = this.libraries.named(this.libraries.host.resolve(SCREEN), 'SizeExtension') ?? {}
    return [...UNITS].filter((unit) => members.includes(unit))
  }
  /** What the theme says of all fields to write in. It is read anew only when one of the files that say so has changed. */
  fields() {
    const { texts } = this.lib
    if (this.dress?.texts !== texts) {
      const codes = [...texts.values()].filter((code) => code?.includes('InputDecorationTheme'))
      const isSame = this.dress?.codes.length === codes.length && codes.every((code, i) => code === this.dress.codes[i])
      this.dress = { texts, codes, value: isSame ? this.dress.value : fieldsIn(codes) }
    }
    return this.dress.value
  }
  /** How the sizes of the whole project are counted. */
  counts() {
    let [n, isSame] = [0, true]
    for (const mod of this.cache.values()) if (mod.dart && this.sum?.mods[n++] !== mod) isSame = false
    if (isSame && this.sum?.mods.length === n) return this.sum.value
    const mods = [...this.cache.values()].filter((mod) => mod.dart)
    this.sum = { mods, value: sumOf(mods.map(countsOf)) }
    return this.sum.value
  }

  /** All places in the files where a widget of the project is used. One of them may be read as it is now, with its drafts. */
  copiesOf({ name, unit }, now) {
    const units = [...this.cache.values()].filter((mod) => mod.dart && mod.unit.path !== now.path).map((mod) => mod.unit)
    const isSame = ({ thing }) => thing.name === name && thing.unit.path === unit.path
    return [now, ...units].flatMap((unit) => [...unit.elements.values()].filter(isSame).map(({ way }) => ({ way, unit })))
  }
  /** The kinds of buttons that the theme makes as wide as they can be. */
  wide() {
    const mods = [...this.cache.values()].filter((mod) => mod.dart && mod.code.includes('ButtonThemeData('))
    if (this.broad?.mods.length !== mods.length || mods.some((mod, i) => mod !== this.broad.mods[i])) this.broad = { mods, kinds: wideIn(mods) }
    return this.broad.kinds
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
    const { names } = this
    const found = super.scan()
    // A file that is gone tells nothing of the project any more.
    if (names !== this.names) for (const file of [...this.cache.keys()]) if (!this.exists(file)) this.cache.delete(file)
    return found
  }

  keyOfThing(thing) {
    const file = thing && this.isInside(thing.unit.path) ? this.rel(thing.unit.path) : null
    return file && this.isModule(file) ? `${file}#${thing.name}` : null
  }

  /** Several widgets around one another are one block, and the editor knows it by the innermost of them: see ../dart/shells.js. */
  blocksIn(mod) {
    return [...mod.elements.values()].filter((element) => !isPartOf(mod, element))
  }
  blockAt(mod, id) {
    const element = mod.elements.get(id)
    return element && movesAs(mod, element)
  }
  lookAt(mod, element) {
    const block = joined(mod, element)
    return block.members.some(({ className }) => className) ? { target: block.core.id, ...joinedLook(block) } : null
  }
  classesAt(mod, edit) {
    const element = mod.elements.get(edit.target)
    return edit.joined && element && !isPartOf(mod, element) ? (this.lookAt(mod, element)?.classes ?? '') : super.classesAt(mod, edit)
  }
  /** The block that a widget belongs to by now, by its id. */
  coreOf(id) {
    const { live, element } = this.find(id)
    return element ? joined(live, element).core.id : null
  }

  /** What only the server needs to know of a widget leads from one thing to the next without an end. */
  async infoOf(element, mod, mods) {
    const { thing, how, told, around, cover, top, words, pieces, nameAt, at, way, holds, look, asked, stand, steps, ...el } = standing(element)
    const block = joined(mod, element)
    const coreOf = (id) => (mod.elements.has(id) ? joined(mod, mod.elements.get(id)).core.id : id)
    // Where a block stands, the outermost of its widgets says, and what is in it, the innermost.
    const [head, outer, shells] = [standing(movesAs(mod, element)), standing(block.members[0]), block.members.slice(0, -1)]
    const { list, unit, moves, loop, alone, page, pages } = head
    const info = await super.infoOf({ ...el, list, unit, moves, loop, alone, page, pages, parent: coreOf(outer.parent) }, mod, mods)
    const { thing: set } = shownIn(mod, element, this.libraries) ?? {}
    const component = this.keyOfThing(thing)
    const grip = gripOf(block.members[0]) ?? gripOf(element)
    const ready = this.toldTo(mod, block, component)
    // One of several choices is a matter of the look of a widget from elsewhere, and a picture is chosen in its own way.
    const isChosen = (name) => Boolean(this.libraries.choicesOf(thing, told.find((t) => t.name === name)?.kind))
    const own = component ? info.props : Object.fromEntries(Object.entries(info.props).filter(([name, value]) => typeof value !== 'string' || !(isAddress(value) || isChosen(name))))
    const makes = page ? [] : makesOf(mod, block)
    const worn = this.lookAt(mod, element) ?? (makes.length ? { target: element.id, classes: '', can: [], busy: [] } : null)
    return {
      ...info, line: lineOnDisk(outer), props: { ...own, ...ready.props }, settings: ready.settings.length ? ready.settings : undefined, component, icon: (set && this.addressOfSet(set)) || undefined,
      className: worn && { target: worn.target, classes: worn.classes, can: worn.can, busy: worn.busy, asks: worn.asks, units: unitsIn(mod) ?? undefined, boxes: boxesIn(mod, element), makes: makes.length ? makes : undefined },
      takes: el.takes || Boolean(holderIn(mod, block)),
      shells: shells.length ? shells.map(({ tag }) => tag) : undefined,
      apart: (head.listNode && isLone(mod, head)) || undefined,
      spots: spotsOf(element),
      ...(grip && { ...grip, grip: coreOf(grip.grip) }),
      ...stepOf(mod, head),
    }
  }
  /** What a person can tell a block beside its look, and what it is told now. What a hint says is told to a widget around the block, and so is which kind of a card it is. */
  toldTo(mod, { core, members }, component) {
    const [own, ...beside] = members.toReversed().map((one) => (one === core && component ? { settings: [], props: {} } : settingsOf(mod, one)))
    // The look has a word for that already.
    const more = beside.flatMap(({ settings, props }) => settings.filter(({ name }) => name !== 'aspectRatio').map((setting) => ({ setting, value: props[setting.name] })))
    const found = { settings: [...own.settings], props: { ...own.props } }
    for (const { setting, value } of more) {
      if (setting.name in core.props || found.settings.some(({ name }) => name === setting.name)) continue
      found.settings.push(setting)
      if (value !== undefined) found.props[setting.name] = value
    }
    return found
  }

  /** How the code gets a set of icons: `package:flutter/material.dart#Icons`. */
  addressOfSet(thing) {
    const { libraries } = this
    const { draws, used } = this.takes
    const known = (this.takes.sets ??= new Map())
    if (!known.has(thing)) {
      const has = (uri) => libraries.named(libraries.host.resolve(uri), thing.name) === thing
      // The libraries of Flutter are large, and whatever is not from there is not looked for in them.
      const uri = this.isInside(thing.unit.path) ? this.uriOf(this.rel(libraries.libraryOf(thing.unit)[0].path)) : (OF_FLUTTER.test(thing.unit.path) ? draws : used).find(has)
      known.set(thing, uri ? `${uri}#${thing.name}` : null)
    }
    return known.get(thing)
  }
  /** Other sets that have come with one: its bold ones, or those that are filled. */
  kinOfSet(source) {
    const { libraries } = this
    const [uri] = source.split('#')
    const known = (this.takes.kin ??= new Map())
    if (!known.has(uri)) {
      const isOwn = uri.startsWith(`package:${this.name}/`) || DRAWS.test(uri)
      const all = isOwn ? [] : [...libraries.all(libraries.host.resolve(uri), { isOwn: true })].filter((thing) => isSetOfIcons(thing, libraries))
      known.set(uri, all.length > KIN ? [] : all)
    }
    return known.get(uri)
  }
  /**
   * The sets that the app takes its icons from, by their addresses: the one that is used most first, and then their kin.
   * @returns {Map<string, import('../dart/libraries.js').Thing>}
   */
  iconSets() {
    const uses = new Map()
    for (const mod of this.cache.values()) if (mod.dart) for (const { thing } of placesIn(mod, this.libraries)) if (thing) uses.set(thing, (uses.get(thing) ?? 0) + 1)
    const used = [...uses].sort((a, b) => b[1] - a[1]).map(([thing]) => thing)
    // An app that has no icons yet may have those that its pages are made with.
    if (!used.length) used.push(...this.usualSets().slice(0, 1))
    const sets = new Map(used.flatMap((thing) => (this.addressOfSet(thing) ? [[this.addressOfSet(thing), thing]] : [])))
    for (const source of [...sets.keys()]) for (const thing of this.kinOfSet(source)) if (this.addressOfSet(thing)) sets.set(this.addressOfSet(thing), thing)
    return sets
  }
  /** Those of Material and of the iPhone, where the app brings their letters along: what most of its pages are made with first. */
  usualSets() {
    const { libraries } = this
    const lettered = Object.entries(LETTERED).flatMap(([name, said]) => (said.test(this.pubspec()) ? [name] : []))
    return this.takes.draws.flatMap((uri) => lettered.flatMap((name) => libraries.named(libraries.host.resolve(uri), name) ?? []))
  }
  iconsIn(source) {
    return this.iconSets().has(source) ? source : null
  }
  hasSet(source) {
    return this.iconsIn(source) !== null
  }
  /** An icon is told by its letter here, never by a tag. */
  iconAt() {
    return null
  }
  /** What the code of the app takes from a set, once for each place. */
  usedIcons(source) {
    const set = setBy(source, this.libraries)
    return [...this.cache.values()].flatMap((mod) => (mod.dart ? placesIn(mod, this.libraries).flatMap(({ thing, name }) => (thing === set ? [name] : [])) : []))
  }

  images() {
    return new FlutterImages(this)
  }
  findFonts(asked) {
    return findFonts(this, asked)
  }
  /** Has the files of a font ready for the edit that brings them. */
  async keepFont({ name }) {
    await fetchFont(this, name)
    return {}
  }
  letters() {
    return lettersOf(this)
  }
  /** What a drawing of lines can be told here. Nothing when the app does not know such ones. */
  drawings() {
    const { libraries } = this
    const [drawing, loader] = ['SvgPicture', 'SvgNetworkLoader'].map((name) => libraries.named(libraries.host.resolve(SVG), name))
    return drawing?.ways?.has('') && loader ? libraries.toldBy(drawing).flatMap(({ name }) => (OF_SVG.has(name) ? [name] : [])) : []
  }
  /** `pubspec.yaml` with the drafts. */
  pubspec() {
    return this.text(PUBSPEC) ?? ''
  }
  /** Data and long texts that the app takes along. */
  data() {
    const inside = (dir) => (this.exists(dir) ? fs.readdirSync(path.join(this.root, dir)).map((name) => dir + name) : [])
    const files = assetsIn(this.pubspec()).flatMap((one) => (one.endsWith('/') ? inside(one) : [one])).filter((file) => DATA.test(file) && this.exists(file))
    return [...new Set(files)].filter((file) => fs.statSync(path.join(this.root, file)).size < LARGE)
  }
  /**
   * Files of the code level by level: these themselves, then those that they take things from, and so on, but not far.
   * @param {boolean} [isAll] at last all the others too
   */
  *around(files, isAll = false) {
    const seen = new Set()
    const fresh = (all) => [...new Set(all)].filter((file) => !seen.has(file) && this.isModule(file) && seen.add(file))
    let near = fresh(files)
    for (let level = 0; level <= LEVELS && near.length; level++) {
      yield near
      near = fresh(near.flatMap((file) => this.takenBy(file)))
    }
    if (isAll) yield fresh(this.filesLike(/\.dart$/))
  }

  /** The widgets that an icon comes through are asked first, and then the data in the files near by. The one that says it nearest has the last word, whatever set it names. */
  async findIcon({ ids, source, names, said = [] }) {
    const { libraries } = this
    const set = setBy(source, libraries)
    if (!set) return { places: [] }
    const styles = stylesOf(set, libraries)?.values ?? [null]
    const letters = new Set(names.flatMap((name) => styles.flatMap((style) => iconNamed(set, name, libraries, style) ?? [])).map(letterOf))
    const isMeant = ({ glyph }) => letters.has(letterOf(glyph))
    const sets = [...this.iconSets()]
    const tell = (places) => ({
      places: closest(places, said).filter(({ place }) => place.thing === set).map(({ file, place }) => ({
        file, line: place.line, was: place.name, words: place.words, way: place.way, ...(place.holder && { id: place.holder.id }),
        sources: sets.filter(([, other]) => takesFrom(place, other, libraries)).map(([id]) => id),
      })),
    })
    const listed = (file, live, isOne) => placesIn(live, libraries).filter((place) => isOne(place) && isMeant(place)).map((place) => ({ file, place, words: place.words }))
    const files = []
    for (const id of ids) {
      const { file, live, element } = this.find(id)
      if (!element) continue
      files.push(file)
      const own = listed(file, live, (place) => place.holder === element)
      if (own.length) return tell(own)
    }
    for (const near of this.around(files)) {
      const found = near.flatMap((file) => {
        const live = this.readable(file)
        return live ? listed(file, live, (place) => !place.holder) : []
      })
      if (found.length) return tell(found)
    }
    return { places: [] }
  }

  /** What most icons of the app say about their size, in the code. Often that is nothing. */
  usualSize() {
    const uses = new Map()
    for (const mod of this.cache.values())
      for (const { thing, className } of mod.dart ? mod.elements.values() : []) {
        if (!isIconWidget(thing, this.libraries)) continue
        const size = tokens(className?.classes ?? '').find((cls) => /^size-\d/.test(cls))?.slice(5) ?? null
        uses.set(size, (uses.get(size) ?? 0) + 1)
      }
    return [...uses].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }
  /** The code of a new icon, with all that it takes from elsewhere. In a place that a widget has for icons it is as large as that widget wants it, and in a bar over a page it is one to press. */
  iconCode({ name, source }, goal) {
    const { libraries } = this
    const set = this.iconSets().get(source)
    const icon = set && iconNamed(set, name, libraries)
    const [uri] = source.split('#')
    const widget = icon && widgetFor(icon.kind, uri, libraries, (one) => this.home(one))
    if (!widget?.uri) throw new EditError('Такой иконки в наборе нет.')
    const isAtHome = Boolean(goal && spotFor(goal, widget.name))
    const size = isAtHome ? null : this.usualSize()
    const code = `${widget.name}(${set.name}.${name}${set.gives?.has(name) ? '()' : ''}${size ? `, size: ${size}` : ''})`
    const needs = [{ component: widget.name, importPath: widget.uri }, { component: set.name, importPath: uri }]
    if (!isAtHome || !isBar(goal.thing)) return { code, needs }
    const [button, more, slot] = /^Cupertino/.test(goal.thing.name) ? ['CupertinoButton', 'padding: EdgeInsets.zero, ', 'child'] : ['IconButton', '', 'icon']
    return { code: `${button}(${more}onPressed: () {}, ${slot}: ${code})`, needs: [...needs, ...[button, ...(more ? ['EdgeInsets'] : [])].map((component) => ({ component, importPath: this.home(component) }))] }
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
  get isTyped() {
    return false
  }
  phrases(read = (rel) => this.text(rel)) {
    return readLocales(this.root, read, PLATFORMS, this.spoken())
  }
  /** Phrases that the code of the app has in itself, and not in files for them. */
  spoken() {
    const drafts = new Map(this.showOriginal ? [] : this.drafted().map(({ file, code }) => [file, code]))
    const texts = new Map([...this.lib.texts].map(([full, code]) => [this.rel(full), code]).map(([file, code]) => [file, drafts.get(file) ?? code]))
    const { version } = this.libraries
    const last = this.said
    if (last?.version !== version || last.texts.size !== texts.size || [...texts].some(([file, code]) => last.texts.get(file) !== code)) {
      this.introduce()
      const of = (isMade) => spokenIn(new Map([...texts].filter(([file]) => this.isMade(file) === isMade)))
      this.said = { version, texts, found: [...of(false), ...of(true).map((one) => ({ ...one, isMade: true }))] }
    }
    return this.said.found
  }
  /** What a tool has made of the translation files says the same at once, and not only when somebody lets it go over them again. */
  putPhrase(input) {
    const copies = this.phrases().copiesOf(input)
    if (!copies.length) return super.putPhrase(input)
    const isSame = (e) => e.type === 'locale' && e.space === input.space && e.locale === input.locale && e.path.join('.') === input.path.join('.')
    const pair = input.pair ?? this.edits.find(isSame)?.pair ?? newId()
    const done = super.putPhrase({ ...input, pair })
    const { locale, value } = input
    return { ...done, files: [...done.files, ...copies.flatMap((copy) => super.putPhrase({ ...copy, locale, value, pair, quiet: true }).files)] }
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
        if (!exported || (!system && kind !== 'reused') || this.isUnseen(thing)) return []
        const fresh = this.sample(thing)
        // One that gets its data by itself would ask for something that is not there.
        if (!fresh || (fresh.isMadeUp && (APART.test(name) || this.stirring()({ file: mod.file, name })))) return []
        return [{ key, name, system, uses: usages.length, ...(fresh.isMadeUp && { isMadeUp: true }) }]
      })
    )
  }
  /** A fresh one of a component, see samples.js. */
  sample(thing) {
    const { version } = this.libraries
    if (this.samples?.version !== version) this.samples = { version, of: new Map(), make: freshIn(this) }
    const { of, make } = this.samples
    if (!of.has(thing)) of.set(thing, make(thing))
    return of.get(thing)
  }
  /** Whether a widget only tells others something, `InheritedWidget`. Nobody sees such a one. */
  isUnseen(thing) {
    const teller = this.drawn('InheritedWidget')
    return Boolean(teller && this.libraries.isKindOf(thing, teller))
  }
  /** Whether something comes with Flutter or with Dart. */
  isFlutters({ unit }) {
    return OF_FLUTTER.test(unit.path) || this.libraries.host.isFixed(unit.path) && /\/(dart-sdk|sky_engine)\//.test(unit.path)
  }

  async loadPalette() {
    this.theme()
  }

  constants() {
    const { version } = this.libraries
    if (this.consts?.version !== version) this.consts = { version, ...constantsOf([...this.libraries.units.values()].filter((unit) => this.isInside(unit.path)), this.libraries) }
    return this.consts
  }
  /** What the page has to tell of the theme beside what Flutter has in it, by the names of the classes, and where those are that it asks by themselves. */
  added() {
    const { added, given } = this.constants()
    return { keys: added, from: Object.fromEntries(Object.entries(given).map(([home, { unit }]) => [home, this.uriOf(this.rel(this.libraries.libraryOf(unit)[0].path))])) }
  }
  /** The library that the fields of the pages are from. An app may do without Material. */
  fielded() {
    const { host } = this.libraries
    return this.takes.draws.find((uri) => ['InputDecorator', 'OutlineInputBorder'].every((name) => this.libraries.named(host.resolve(uri), name))) ?? null
  }
  isRoom(mod, element) {
    return Boolean(apartBy(mod, element).gap)
  }
  /** A class of the library that the pages are made with. */
  drawn(name) {
    const { libraries } = this
    return this.takes.draws.map((uri) => libraries.named(libraries.host.resolve(uri), name)).find(Boolean) ?? null
  }

  theme() {
    const constants = this.constants()
    const hasMaterial = Boolean(this.drawn('TextTheme')) && this.goesByRoles('styles')
    if (this.steps?.constants !== constants || this.steps.hasMaterial !== hasMaterial) {
      const value = themeOf(constants, { hasMaterial })
      knowSteps(value)
      this.steps = { constants, hasMaterial, value }
    }
    return this.steps.value
  }
  /** An app that asks a class of its own for the theme, `AppTheme.of(context).primary`, may never go by that of Material, and then what stands there says nothing about it. */
  goesByRoles(kind) {
    const { given, [kind]: own } = this.constants()
    return !Object.keys(own).some((name) => Object.hasOwn(given, name.split('.')[0])) || [...this.cache.values()].some((mod) => mod.dart && rolesUsed(mod)[kind])
  }

  /** The names that the project has for its colours go before those of the theme. */
  colors() {
    if (this.options.colors) return Object.fromEntries(this.options.colors.map((name) => [name, `var(--color-${name})`]))
    const mods = [...this.cache.values()].filter((mod) => mod.dart)
    const { colors: own } = this.constants()
    const theme = { ...(this.goesByRoles('colors') && rolesOf(this.drawn('ColorScheme'))), ...rareIn(mods) }
    const stock = stockIn(mods, own)
    return { ...own, ...(mods.some((mod) => rolesUsed(mod).colors) ? { ...theme, ...stock } : { ...stock, ...theme }) }
  }

  /** The colours of the whole app in each of its themes, and those that the code has names for. */
  skin() {
    const mods = [...this.cache.values()].filter((mod) => mod.dart).map((mod) => (this.showOriginal ? mod : this.live(mod)))
    const { version } = this.libraries
    const last = this.skinned
    if (last?.version !== version || last.mods.length !== mods.length || mods.some((mod, i) => mod !== last.mods[i])) {
      const app = { root: this.root, main: entryOf(this.root, this.options), roles: Object.keys(rolesOf(this.drawn('ColorScheme'))), given: Object.keys(this.constants().given), rare: Object.keys(rareIn(mods)), isByRoles: this.goesByRoles('colors'), text: { roles: Object.keys(this.theme().typo).filter((name) => Object.hasOwn(STYLES, name)), styles: Object.keys(this.constants().styles) }, rounds: Object.keys(this.constants().sizes.radius) }
      const own = new Set(familiesIn(this.pubspec()).map(({ family }) => family))
      const { fonts, ...value } = skinIn({ mods, libraries: this.libraries, ...app, families: { has: (name) => own.has(name) || families().has(name) } })
      this.skinned = { version, mods, value, fonts }
    }
    return { ...this.skinned.value, fonts: fontsNow(this, withFiles(this, this.skinned.fonts)) }
  }
  /** Which fonts its words have, with all places of each of them. */
  fonts() {
    this.skin()
    return withFiles(this, this.skinned.fonts)
  }
  /** @override */
  toldAt({ file, way }) {
    return colorAt(this.live(this.read(file)), way, this.libraries) ?? undefined
  }

  /** An edit that the app cannot be made with is none: `compile` is there while the app runs, and throws. */
  async stageAll(edits) {
    return this.made(await super.stageAll(edits))
  }
  async paste(...about) {
    return this.made(await super.paste(...about))
  }
  /** @override */
  async detach(asked) {
    const { files, ...alone } = await detach(this, asked)
    return this.made({ files, alone })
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

  /** Which components do something by themselves, see dart/stirring.js. That goes by the code on the disk, since no edit changes what a widget does. @returns {(component: { file: string, name: string }) => boolean} */
  stirring() {
    const mods = [...this.cache.values()].filter((mod) => mod.unit)
    if (mods.length !== this.stirred?.mods.length || mods.some((mod, i) => mod !== this.stirred.mods[i])) {
      const byPath = new Map(mods.map((mod) => [mod.unit.path, mod]))
      this.stirred = { mods, does: stirring(this.libraries, ({ path }) => byPath.get(path) ?? null) }
    }
    const { does } = this.stirred
    return ({ file, name }) => {
      const thing = this.cache.get(file)?.components.get(name)?.thing
      return Boolean(thing && does(thing))
    }
  }

  /** What is behind the colours that the pages use, whether or not the project has a name for them. */
  async model() {
    const model = await super.model()
    const stirs = this.stirring()
    for (const c of Object.values(model.components)) {
      const { off, ways, thing } = this.live(this.cache.get(c.file)).components.get(c.name)
      if (!c.exported || c.page || c.kind === 'single' || thing.isAbstract || this.isUnseen(thing)) continue
      // Whether there is anything that it can be told is found out when somebody wants to see it.
      Object.assign(c, { ...(!stirs(c) && { still: true }), ...(off && { off }), ...(ways.length > 1 && { ways }) })
    }
    const used = Object.fromEntries([...this.cache.values()].flatMap((mod) => [...this.tried(mod).colors].filter(([, value]) => value)))
    const stands = (name) => Object.values(model.elements).some(({ tag }) => tag.split('.')[0] === name)
    /** An older edit may be about a widget that only says more of a block. */
    const named = (id) => (id && !model.elements[id] && this.coreOf(id)) || id
    const told = (edit) => ({ ...edit, ...Object.fromEntries(['id', 'target', 'last'].flatMap((name) => (edit[name] ? [[name, named(edit[name])]] : []))) })
    return { ...model, edits: model.edits.map((edit) => (OF_BLOCKS.test(edit.type) ? told(edit) : edit)), colorValues: { ...used, ...model.colorValues }, icons: [...this.iconSets().keys()], ready: readyIn(stands('CupertinoApp') && !stands('MaterialApp')), onPhone: usedOn(this.root).isOnPhone }
  }

  /**
   * A style of text of the whole app may be written in two places, for a light theme and for a dark one. Both go together then, and the second one is told of only where it says something else.
   * @param {object} input one edit of the page. `also` are other places with the same style
   */
  async stage(input) {
    if (input.type === 'font') return stageFont(this, input)
    if (input.type !== 'style') return OF_BLOCKS.test(input.type) ? this.stageBlock(input) : super.stage(input)
    const { type, name, theme, changes, also = [] } = input
    const spots = [input, ...also].map(({ file, way }) => ({ file, way }))
    const before = this.edits
    const isOne = (e) => e.type === type && spots.some(({ file, way }) => e.file === file && isSameWay(e.way, way))
    const pair = before.find((e) => e.pair && isOne(e))?.pair ?? (also.length ? newId() : null)
    try {
      const files = new Set()
      for (const spot of spots) for (const file of (await super.stage({ type, name, changes, ...spot, ...(theme && { theme }), ...(pair && { pair }) })).files) files.add(file)
      const [first, ...others] = this.edits.filter((e) => pair && e.type === type && e.pair === pair)
      const gist = (e) => JSON.stringify(Object.entries(e.changes).toSorted())
      this.edits = this.edits.map((e) => (others.includes(e) ? { ...e, quiet: gist(e) === gist(first) } : e))
      return { files: [...files], select: null }
    } catch (error) {
      this.edits = before
      throw error
    }
  }
  /** The editor knows blocks, and not the widgets that they are made of. So what an edit says is about all of these, and what is selected after it is a block as well. */
  async stageBlock(input) {
    const { live, element } = input.type === 'class' ? this.find(input.target) : {}
    const members = element ? joined(live, element).members : []
    const done = await super.stage({ joined: true, ...input })
    if (done.select) return { ...done, select: this.coreOf(done.select) ?? done.select }
    // The widget that a block went by may be gone with its look, or have another one in it that says more.
    const core = members.toReversed().map(({ id }) => this.coreOf(id)).find(Boolean)
    return core && core !== input.target ? { ...done, select: core } : done
  }
  /** How a style begins at a place that has its letters from a library. */
  lettersAt({ file, way }) {
    const values = this.skin().styles.flatMap((style) => Object.values(style.values))
    return values.find(({ at }) => at.some((one) => one.file === file && isSameWay(one.way, way)))?.font
  }

  async prepare(edit, live, mods) {
    if (edit.type === 'style') return void Object.assign(edit, edit.changes['/radius'] ? { was: roundAt(live, edit.way, this.libraries) } : { was: styleAt(live, edit.way, this.libraries), font: this.lettersAt(edit) })
    if (edit.type === 'class' && live.elements.has(edit.target)) edit.changes = asShares(live, standsFor(live, live.elements.get(edit.target)), edit.changes)
    const place = edit.place && inCode(live, edit.place)
    if (edit.type === 'text') edit.was = live.elements.get(edit.id)?.texts.find((t) => t.index === edit.index)?.value
    if (edit.type === 'wrap') {
      if (!Object.hasOwn(WRAPS, edit.direction)) throw new EditError('Неизвестное направление.')
      edit.classes = WRAPS[edit.direction] + this.nameOfRoom(ROOM)
    }
    // A block that comes from another place is ready.
    if (edit.type !== 'insert' || edit.needs) return
    if (edit.icon) return void Object.assign(edit, this.iconCode(edit.icon, live.elements.get(place.into)))
    edit.needs = []
    if (edit.block) edit.code = (/^(text|heading)$/.test(edit.block) && itemFor(live, place)) || this.block(edit.block, live, wayToPlace(live, place))
    else if (edit.componentKey) {
      const [file, name] = edit.componentKey.split('#')
      const component = mods.get(file)?.components.get(name)
      const goal = live.elements.get(addressOf(place))
      if (component && file === live.file && name === goal?.owner) throw new EditError(`${name} нельзя положить внутрь него самого.`)
      const fresh = component && this.sample(component.thing)
      edit.code = fresh?.code
      edit.needs.push({ component: name, importPath: file === live.file ? null : this.uriOf(file) }, ...(fresh?.needs ?? []).map(({ component, importPath, file }) => ({ component, importPath: file === live.file ? null : importPath })))
    }
    if (!edit.code) throw new EditError('Это нельзя вставить само по себе. Попросите Claude.')
    // A project may have a card of its own by the name that Flutter has for one.
    if (edit.block && !edit.needs.length) edit.needs = freeNames(valueOf(edit.code).node).flatMap((name) => (/^[A-Z]/.test(name) && this.home(name) ? { component: name, importPath: this.home(name) } : []))
  }

  /** The project may have a name of its own for a size: `AppSpacing.md`. */
  nameOfRoom(size) {
    return Object.entries(this.constants().sizes.spacing).find(([, px]) => px === size)?.[0] ?? String(size)
  }

  /** The code of a plain block, as this version of Flutter has it. @param {object[]} way down to the place that it is for */
  block(kind, live, way) {
    const at = { code: live.code, scope: live.unit, libraries: this.libraries, way }
    const hasTheme = Boolean(way.length && this.drawn('Theme') && knowsTheme(at))
    const units = unitsIn(live)
    const sized = (size, of) => sizedAs(size, of, units)
    const style = (name, px) => (hasTheme ? themed(['textTheme', name], at) : `TextStyle(fontSize: ${sized(String(px), 'text')}, fontWeight: FontWeight.w600)`)
    const row = this.drawn('Row')
    const gap = (of) => (row && this.libraries.toldBy(row).some((t) => t.name === 'spacing') ? `  spacing: ${sized(this.nameOfRoom(ROOM), of)},\n` : '')
    const text = "Text('Текст')"
    return {
      heading: () => `Text('Заголовок', style: ${style('headlineSmall', 24)})`,
      text: () => text,
      row: () => `Row(\n  mainAxisSize: MainAxisSize.min,\n${gap('across')}  children: [${text}],\n)`,
      column: () => `Column(\n  mainAxisSize: MainAxisSize.min,\n  crossAxisAlignment: CrossAxisAlignment.start,\n${gap('along')}  children: [${text}],\n)`,
    }[kind]?.() ?? readyCode(kind, { style, size: (px, of) => sized(this.nameOfRoom(px), of) })
  }

  async packed(live, id, to, mods, { bare = false } = {}) {
    const element = standing(this.blockAt(live, id))
    if (!element) throw missing(id)
    const target = fileOf(addressOf(to))
    const home = mods.get(target)
    if (!home) throw new EditError('Файл не найден в проекте.')
    const there = this.live(home)
    const place = inCode(there, to)
    const goal = there.elements.get(addressOf(place))
    if (!goal) throw missing(addressOf(place))
    const whole = (!bare && element.whole) || element.top
    const { uses, names, values, open, along } = reach(live, whole, there, place, ownFor(live, whole, there))
    const needs = [...[...uses.keys()].flatMap((name) => this.needed(name, live, there, goal)), ...this.extended(live, [whole, ...values, ...along.map(({ way }) => way.at(-1))], there)]
    const block = blockOf(live, whole === element.whole ? element : { ...element, whole, listNode: null }, { mod: there, place }, names, open)
    if (!along.length) return { code: unmarked(block.code(false)), needs }
    const lines = linesWith(live, along, block).map((line) => ({ ...line, code: inHand(line.code, id) }))
    const gone = namesOf(along)
    return { code: inHand(block.code(false), id), needs, lines, goes: { along: gone, was: sourceWith(live, whole, gone) } }
  }

  async still(live, id, seen, to, mods) {
    const there = this.live(mods.get(fileOf(addressOf(to))))
    return asSeen(live, standing(this.blockAt(live, id)), seen, { there, place: inCode(there, to) }, { colors: this.constants().colors, sets: () => [...this.iconSets().values()] })
  }

  /** What a name of one file is in another: nothing to bring when both know it, or the library that has it. */
  needed(name, live, there, goal) {
    const { libraries } = this
    const { unit } = live
    // What a part knows from other files it has from the one that it belongs to.
    const [head, goalHead] = [unit, there.unit].map((one) => libraries.headOf(one))
    const line = head.imports.find((i) => i.as === name)
    const isSame = live.file === there.file || head.path === goalHead.path
    if (line) {
      const uri = this.wholeUri(line.uri, head.path)
      const known = goalHead.imports.some((i) => i.as === name && libraries.where(i.uri, goalHead.path) === libraries.where(uri, head.path))
      return isSame || known ? [] : [{ component: name, importPath: uri, isPrefix: true, isLater: line.isLater }]
    }
    const thing = libraries.find(unit, name)
    if (thing && thing.unit.path === there.unit.path && name === goal.owner && !isSame) throw new EditError(`${name} нельзя положить внутрь него самого.`)
    if (isSame || !thing) return []
    if (thing.unit.path === there.unit.path) return [{ component: name, importPath: null }]
    if (name.startsWith('_')) throw new EditError('Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.')
    const own = libraries.libraryOf(unit).some(({ things }) => things.get(name)?.unit.path === thing.unit.path) ? this.uriOf(this.rel(head.path)) : null
    const from = own ?? libraries.gives(head, name)?.line.uri
    // Words such as `String` come with the language itself.
    return from ? [{ component: name, importPath: own ?? this.wholeUri(from, head.path) }] : []
  }
  /** Extensions that a block uses: their own names are nowhere in it, and `context.l10n` works only where they are known. */
  extended(live, pieces, there) {
    if (live.file === there.file) return []
    const { libraries } = this
    const asked = new Map()
    for (const piece of pieces) for (const [name, values] of askedOf(piece)) asked.set(name, [...(asked.get(name) ?? []), ...values])
    const isUsed = (thing) => thing.members.some((name) => asked.get(name)?.some((value) => mayBeOn(thing, value, live.unit)))
    const keyOf = ({ unit, name }) => `${unit.path}#${name}`
    const known = new Set(libraries.extensionsFor(there.unit).map(keyOf))
    const used = libraries.extensionsFor(live.unit).filter((thing) => isUsed(thing) && !known.has(keyOf(thing)))
    if (used.some(({ name }) => !name || name.startsWith('_'))) throw new EditError('Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.')
    const { path: head } = libraries.headOf(live.unit)
    const lines = new Map(libraries.extensionsIn(live.unit).map(({ line, thing }) => [thing, this.wholeUri(line.uri, head)]))
    return used.map((thing) => ({ component: thing.name, importPath: lines.get(thing) ?? this.uriOf(this.rel(head)) }))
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
      return freeNames(is.ast).every((name) => known.has(name) || this.libraries.isPrefix(is.unit, name) || this.libraries.find(is.unit, name))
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
    return isDart(file) && !this.isMade(file)
  }

  /** A part of an address says nothing of the kind of the file. */
  isNamed(file) {
    const { pair } = this.asset(file) ?? {}
    // The terms of a font go along with its letters, and nobody names them.
    return super.isNamed(file) || this.edits.some((e) => (e.piece && e.picture?.file === file) || (e.type === 'font' && e.pair === pair))
  }

  /** Pictures that lighter ones stand for by now. All that lies in the folders of an app goes along with it, so one that nobody asks for any more would only make it heavier. */
  spared() {
    const images = this.images()
    const all = new Map(this.edits.flatMap(({ picture }) => (picture?.light && picture.was !== picture.file && this.exists(picture.was) ? [[picture.was, picture.file]] : [])))
    return [...all].filter(([file]) => !images.isAsked(file)).map(([file, instead]) => ({ file, before: this.raw(file), after: null, instead }))
  }

  /** Pictures that code of Claude names for the first time. */
  namedByClaude() {
    const files = new Set(this.edits.flatMap((e) => (e.type === 'patch' && isDart(e.file) ? [e.file] : [])))
    const said = (mod) => (mod?.dart ? picturesIn(mod, this.libraries).filter((place) => place.value && !packageOf(place, mod, this.libraries)).map((place) => place.value) : [])
    return [...files].flatMap((file) => {
      const mod = this.readOrNull(file)
      const known = new Set(this.exists(file) ? said(mod) : [])
      return mod ? said(this.live(mod)).filter((name) => !known.has(name)).map((name) => this.images().fileOf(name)) : []
    })
  }

  /** The files that the drafts show are to go along with the app. */
  withAssets(out) {
    const images = this.images()
    const ofEdits = this.edits.flatMap((e) => (e.type === 'asset' ? (this.exists(e.file) ? [] : [e.file]) : e.picture ? [e.picture.file, ...(e.picture.files ?? [])] : []))
    const shown = [...ofEdits, ...this.namedByClaude()].filter((file) => file && isPicture(file) && (out.some((one) => one.file === file && one.after !== null) || (this.exists(file) && !out.some((one) => one.file === file))))
    const of = out.find((one) => one.file === PUBSPEC)
    const was = of?.after ?? this.pubspec()
    const text = out.reduce((text, { file, instead }) => (instead ? withOther(text, images.addressOf(file), images.addressOf(instead)) : text), was)
    const listed = assetsIn(text)
    const wanted = [...new Set(shown)].map((file) => images.addressOf(file)).filter((name) => !isTaken(listed, name))
    if ((!wanted.length && text === was) || !text) return out
    // Where the project names its files one by one, or has others in that folder that it leaves at home, one more is named by itself.
    const isWhole = (folder) => !listed.some((one) => path.posix.dirname(one) === folder && !one.endsWith('/')) && !fs.existsSync(path.join(this.root, images.fileOf(`${folder}/`)))
    const after = wanted.length ? withAssets(text, wanted, isWhole) : text
    return of ? out.map((one) => (one === of ? { ...one, after } : one)) : [...out, { file: PUBSPEC, before: this.disk(PUBSPEC), after }]
  }

  /** With other words in a translation file the code that Flutter has made of it changes too. */
  async output() {
    const out = this.withAssets([...(await super.output()), ...this.spared()])
    // What tools make anew wherever it is needed stays on this computer.
    for (const one of out) if (this.isMade(one.file) && (await isLeftOut(this.root, one.file))) one.isLocal = true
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
