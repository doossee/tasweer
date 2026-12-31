// Pictures of an app. Which one is shown is said by a string, `Image.asset('assets/images/tea.png')`, that may stand in the widget itself, in the data, or
// behind a name: `AppImages.tea`. Here is what such strings come to, and how another picture takes the place of one.
import path from 'node:path'
import MagicString from 'magic-string'
import { EditError } from '../errors.js'
import { indentAt, lineStart } from '../layout.js'
import { wordsOf } from '../slug.js'
import { isPicture } from '../sources.js'
import { constantAt, worth, worthOf } from './icons.js'
import { addImports, stringOf } from './imports.js'
import { written } from './lex.js'
import { librariesNow, piecesOf } from './module.js'
import { placeOf, saysIn, standing } from './places.js'
import { insert, remove, rowOf } from './rows.js'
import { argOf, bare, fixedBy, madeIn, madeOnce, placesOf, unfix } from './values.js'

/**
 * @typedef {string | { asks: string | null }} Piece words, or what the code puts between them: `asks` is the name of that, `icon` for `${item.icon}`
 * @typedef {import('./places.js').Place & {
 *   value: string | null, pieces: Piece[], behind: { unit: object, home: import('./libraries.js').Thing | null, name: string } | null
 * }} Place a piece of code that names a picture. `value` is all of its address, or null when only the app knows that. `behind` is the constant that a name leads to
 */

const isFar = (address) => /^https?:\/\//i.test(address)
/** What a widget may be told to show a picture. */
export const isAddress = (text) => isFar(text) || isPicture(text.split(/[?#]/)[0])
const isWords = (piece) => typeof piece === 'string'
const isSum = (e) => e?.type === 'Binary' && e.sign === '+'

/** What the code puts into an address: its words when they are known, or else its name. */
function pieceOf(node, at) {
  const value = worth(node, at)
  if (['string', 'number'].includes(typeof value)) return String(value)
  const e = bare(node)
  return { asks: (e.type === 'Name' || e.type === 'Member' ? e.name : null) ?? null }
}
/** The words that a string is made of, or that several of them come to. */
function piecesAt(node, at) {
  const e = bare(node)
  if (isSum(e)) return [...piecesAt(e.left, at), ...piecesAt(e.right, at)]
  return e.type === 'String' ? piecesOf(at.code, e).map(({ words, slot }) => words ?? pieceOf(slot.value, at)) : [pieceOf(e, at)]
}
/** Neighbours that are known are one piece. */
const joined = (pieces) => pieces.reduce((all, piece) => (isWords(piece) && isWords(all.at(-1)) ? [...all.slice(0, -1), all.at(-1) + piece] : [...all, piece]), [])
const isString = (e) => e?.type === 'String' || (isSum(e) && [e.left, e.right].some((one) => isString(bare(one))))

/** The class of the file that a piece of code stands in: its constants are called there by their short names. */
const homeIn = (mod, path) => mod.unit.things.get(path.findLast((node) => node.type === 'Class')?.name) ?? null

const found = new WeakMap()
/**
 * Places of a file that name a picture, in order.
 * @param {ReturnType<typeof import('./module.js').parseDart>} mod
 * @returns {Place[]}
 */
export function placesIn(mod, libraries) {
  const seen = found.get(mod)
  if (seen?.version === libraries.version) return seen.places
  const constants = new Map()
  const places = standing(mod, (node, path) => {
    const at = { code: mod.code, libraries, scope: mod.unit, home: homeIn(mod, path), way: path }
    if (isString(node)) {
      const pieces = joined(piecesAt(node, at))
      const value = pieces.every(isWords) ? pieces.join('') : null
      if (value !== null) return isAddress(value) ? { name: value, value, pieces, behind: null } : null
      return pieces.some((piece) => isWords(piece) && /[/.]/.test(piece)) ? { name: pieces.map((piece) => (isWords(piece) ? piece : '*')).join(''), value, pieces, behind: null, goesOn: true } : null
    }
    if (node.type !== 'Name' && node.type !== 'Member') return null
    // What the code around has made is said there.
    if (node.type === 'Name' && madeOnce(node.name, at)) return null
    const constant = constantAt(node, at)
    if (!constant) return null
    const key = `${constant.scope.path}#${constant.home?.name ?? ''}.${node.name}`
    if (!constants.has(key)) constants.set(key, worthOf(constant, libraries))
    const value = constants.get(key)
    return typeof value === 'string' && isAddress(value) ? { name: value, value, pieces: [value], behind: { unit: constant.scope, home: constant.home, name: node.name } } : null
  })
  found.set(mod, { version: libraries.version, places })
  return places
}

/**
 * Places of a file that say exactly these words: a part of an address, that the code puts the rest around.
 * @returns {Place[]}
 */
export const saying = (mod, words) => standing(mod, (node) => {
  if (node.type !== 'String') return null
  const pieces = piecesOf(mod.code, node)
  return pieces.length === 1 && pieces[0].words === words ? { name: words, value: words, pieces: [words], behind: null } : null
})

/** How many places of a file use a constant. */
export const usesOf = (mod, { unit, home, name }, libraries) => placesIn(mod, libraries).filter(({ behind }) => behind?.name === name && behind.unit.path === unit.path && behind.home?.name === home?.name).length

/** What the code would have to put into an address for it to be this one. Null when it is another one, or when there is more than one thing to put in. */
export function missingIn(pieces, address) {
  const open = pieces.filter((piece) => !isWords(piece))
  if (open.length !== 1) return null
  const at = pieces.indexOf(open[0])
  const [before, after] = [pieces.slice(0, at), pieces.slice(at + 1)].map((all) => all.join(''))
  const isIt = address.length > before.length + after.length && address.startsWith(before) && address.endsWith(after)
  return isIt ? address.slice(before.length, address.length - after.length) : null
}
/** Whether an address may come out of these pieces at all. */
export const mayBe = (pieces, address) => new RegExp(`^${pieces.map((piece) => (isWords(piece) ? piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '.*')).join('')}$`, 's').test(address)

/** The name by which something is told: `icon` in `NavItem(icon: 'home')`, or in the map `{'icon': 'home'}`. */
export function toldAs({ path }, mod, libraries) {
  for (let i = path.length - 2; i > 0; i--) {
    const [node, next] = [path[i], path[i + 1]]
    if (node.type === 'Arg' && node.name) return node.name
    if (node.type === 'Entry') return next === node.value ? (saysIn(node.key, mod.code)[0] ?? null) : null
    if (node.type === 'Made') return node.name
    if (node.type !== 'Call') continue
    const { name, prefix, way } = madeIn(node) ?? {}
    const thing = name ? libraries.find(mod.unit, name, prefix) : null
    const arg = path.slice(i).find((one) => one.type === 'Arg')
    return (thing?.ways?.has(way) ? libraries.toldBy(thing, way).filter((told) => !told.named)[placesOf(node).indexOf(arg)]?.name : null) ?? null
  }
  return null
}

// --- What shows a picture ------------------------------------------------------------------------------------------------------------------

/** Where it is from: a file of the app, or the net. `isDrawn` are drawings of lines, which Flutter itself does not know. */
const MAKERS = {
  'Image.asset': { of: 'flutter', isWidget: true },
  'Image.network': { of: 'flutter', isWidget: true, isFar: true },
  AssetImage: { of: 'flutter' },
  ExactAssetImage: { of: 'flutter' },
  NetworkImage: { of: 'flutter', isFar: true },
  'SvgPicture.asset': { of: 'flutter_svg', isWidget: true, isDrawn: true },
  'SvgPicture.network': { of: 'flutter_svg', isWidget: true, isDrawn: true, isFar: true },
  CachedNetworkImage: { of: 'cached_network_image', isWidget: true, isFar: true },
  CachedNetworkImageProvider: { of: 'cached_network_image', isFar: true },
  'ExtendedImage.asset': { of: 'extended_image', isWidget: true },
  'ExtendedImage.network': { of: 'extended_image', isWidget: true, isFar: true },
  ExtendedAssetImageProvider: { of: 'extended_image' },
  ExtendedNetworkImageProvider: { of: 'extended_image', isFar: true },
}
/** Those of a package that a file of the app is shown by, whatever stands there until now. */
const SHOWN = { widget: ['Image', 'asset'], drawn: ['SvgPicture', 'asset'], made: ['AssetImage', ''] }
const NO_DRAWINGS = 'Flutter сам не показывает рисунки SVG, а пакета flutter_svg в проекте нет. Выберите PNG, JPEG или WebP.'
/** The library of a widget that shows a picture. */
function homeOfMaker([name], homes) {
  const uri = homes(name)
  if (!uri) throw new EditError(NO_DRAWINGS)
  return uri
}
/**
 * A new widget that shows a file of the app.
 * @param {string} said what it is told instead of the file: an address between quotes, or a name
 * @param {string[]} told all else
 */
export function pictureMade(said, isDrawn, told, homes) {
  const maker = isDrawn ? SHOWN.drawn : SHOWN.widget
  return { code: `${maker.join('.')}(${[said, ...told].join(', ')})`, needs: [{ component: maker[0], importPath: homeOfMaker(maker, homes) }] }
}

/** What a picture may be told of how it is drawn, by the names of other widgets for the same. */
const SAME = { semanticsLabel: 'semanticLabel', semanticLabel: 'semanticsLabel' }
/** They say where the old one was. */
const ITS_OWN = /^(package|bundle|headers|scale)$/
/** Something that builds all of the look by itself. */
const BUILDS = /^(imageBuilder|loadStateChanged)$/

/** The call that is told an address, if it is one of those that show a picture. */
export function makerOf({ path }, mod, libraries) {
  const i = path.findLastIndex((node) => node.type === 'Call' && madeIn(node))
  // Between them there are only brackets, conditions and the name that it is told by.
  if (i < 0 || path.slice(i + 1).some((node) => !['Args', 'Arg', 'Brackets', 'Choice', 'Sure', 'Const', 'String', 'Binary', 'Name', 'Member'].includes(node.type))) return null
  const { call, prefix, name, way } = madeIn(path[i])
  const arg = path.slice(i).find((node) => node.type === 'Arg')
  const maker = MAKERS[way ? `${name}.${way}` : name]
  if (!maker || !arg || !new RegExp(`/${maker.of}(-[^/]+)?/lib/`).test(libraries.find(mod.unit, name, prefix)?.unit.path ?? '')) return null
  return { ...maker, call, arg, name, way, isAlone: bare(arg.value) === path.at(-1) }
}

/** The package that a picture is said to be from: `Image.asset('a.png', package: 'ui_kit')`. */
export function packageOf({ path }, mod, libraries) {
  const call = path.findLast((node) => node.type === 'Call' && madeIn(node))
  const arg = call && argOf(call, 'package')
  return arg ? (worth(arg.value, { code: mod.code, libraries, scope: mod.unit, home: homeIn(mod, path), way: path }) ?? null) : null
}

/**
 * What has to stand in the code for a file of the app to be shown in a place.
 * @param {{ isDrawn: boolean, isFar: boolean }} was what is shown there now
 * @param {boolean} isDrawn whether the new one is a drawing of lines
 * @returns {{ maker: ReturnType<typeof makerOf>, by: string[] | null }} `by` is another widget that has to show it, if this one cannot
 */
export function shownAt(place, mod, was, isDrawn, { libraries, homes }) {
  const maker = makerOf(place, mod, libraries)
  if (!maker) {
    if (was.isFar) throw new EditError('Код берёт эту картинку по адресу в интернете, и файл проекта он так не покажет. Попросите Claude.')
    if (was.isDrawn !== isDrawn) throw new EditError(was.isDrawn ? 'Код ждёт здесь рисунок SVG, а это картинка другого вида. Выберите SVG или попросите Claude.' : 'Код ждёт здесь PNG, JPEG или WebP, а это рисунок SVG. Выберите другой файл или попросите Claude.')
    return { maker, by: null }
  }
  if (!maker.isFar && Boolean(maker.isDrawn) === isDrawn) return { maker, by: null }
  // Of two pictures that a condition chooses from only one is another one now.
  if (!maker.isAlone) throw new EditError('Какую картинку здесь показать, решает код. Попросите Claude.')
  if (isDrawn && !maker.isWidget) throw new EditError('Рисунок SVG здесь не показать: Flutter ждёт PNG, JPEG или WebP.')
  if (maker.call.args.list.some((arg) => BUILDS.test(arg.name))) throw new EditError('Вид этой картинки собирает код, и файл проекта сюда сам не встанет. Попросите Claude.')
  const by = isDrawn ? SHOWN.drawn : maker.isWidget ? SHOWN.widget : SHOWN.made
  homeOfMaker(by, homes)
  return { maker, by }
}

/** Makes one that shows a picture another one, with all that both of them are told. */
function remake(s, mod, { call, arg }, [name, way], value) {
  const { libraries, homes } = librariesNow()
  const uri = homes(name)
  const thing = libraries.named(libraries.host.resolve(uri), name)
  const takes = new Set(libraries.toldBy(thing, way).map((told) => told.name))
  const locals = addImports(s, mod, [{ component: name, importPath: uri }])
  s.overwrite(call.callee.start, call.callee.end, [locals.get(name), way].filter(Boolean).join('.'))
  const { list } = call.args
  const row = rowOf(call.args)
  const gone = []
  for (const one of list) {
    if (one === arg) continue
    if (one.name && !ITS_OWN.test(one.name) && takes.has(one.name)) continue
    const other = takes.has(SAME[one.name]) ? SAME[one.name] : null
    if (other) s.overwrite(one.start, one.value.start, `${other}: `)
    else gone.push(one)
  }
  const isFirst = list.filter((one) => !gone.includes(one))[0] === arg
  // An address without a name goes before all that has one.
  if (arg.name && !isFirst) gone.push(arg)
  else s.overwrite(arg.start, arg.end, value)
  if (gone.length) remove(s, mod, row, ...gone)
  if (gone.includes(arg)) insert(s, mod, row, list.findIndex((one) => !gone.includes(one)), value)
}

// --- Constants --------------------------------------------------------------------------------------------------------------------------------

/** The constant beside one that comes to an address already, by its name. */
export function constantFor({ behind: { unit, home, name } }, address, libraries) {
  const all = home ? [...home.fixed].map(([key, { value }]) => [key, value]) : [...unit.things.values()].flatMap((thing) => (thing.sort === 'value' ? [[thing.name, thing.value]] : []))
  return all.find(([key, text]) => key !== name && text && worthOf({ text, scope: unit, home }, libraries) === address)?.[0] ?? null
}

const capital = (word) => word[0].toUpperCase() + word.slice(1)
/** What a constant is called for another file: `logoImage` of logo.png makes `teaImage` of tea.png, and `IC_LOGO` makes `IC_TEA`. */
export function nameAfter(name, was, is, isTaken) {
  const [old, words] = [was, is].map((file) => wordsOf(path.posix.basename(file).replace(/\.[^.]*$/, '')))
  const isLoud = /^_?[A-Z][A-Z\d_]*$/.test(name)
  const say = isLoud ? (all) => all.join('_').toUpperCase() : /[a-z\d]_[a-z\d]/.test(name) ? (all) => all.join('_') : (all) => all.map((word, i) => (i ? capital(word) : word)).join('')
  const [stem, next] = [say(old), say(words).replace(/^(?=\d)/, 'picture')]
  const at = stem ? name.toLowerCase().lastIndexOf(stem.toLowerCase()) : -1
  const [before, after] = at < 0 ? [name.match(isLoud ? /^_?/ : /^_?(?:(?:k|img|ic|icon|image|pic|photo|svg|asset)(?=[A-Z]))?/)[0], ''] : [name.slice(0, at), name.slice(at + stem.length)]
  const own = before + (/[a-z\d]$/i.test(before) ? capital(next) : next) + after
  for (let n = 1; ; n++) if (!isTaken(n > 1 ? own + n : own)) return n > 1 ? own + n : own
}

/** The code of a file with one more constant, made like the one that a place stands in. Null when that one has not got a line of its own. */
export function withConstant(mod, place, name, address) {
  const { code } = mod
  const field = place.path.findLast((node) => node.type === 'Field' || node.type === 'Constant')
  if (!field || field.list?.length !== 1 || code.slice(lineStart(code, field.start), field.start).trim()) return null
  const copy = new MagicString(code)
  copy.overwrite(field.list[0].at.start, field.list[0].at.end, name)
  readdress(copy, mod, place, address)
  const [, tail] = code.slice(field.end).match(/^([^\S\n]*(?:\/\/[^\n]*)?)(?=\r?\n|$)/) ?? []
  if (tail === undefined) return null
  const isApart = /\n[^\S\n]*\r?\n[^\S\n]*$/.test(code.slice(0, field.start)) && /^[^\S\n]*\r?\n[^\S\n]*\r?\n/.test(code.slice(field.end + tail.length))
  const s = new MagicString(code)
  s.appendRight(field.end + tail.length, `${isApart ? '\n' : ''}\n${indentAt(code, field.start)}${copy.slice(field.start, field.end)}`)
  return s.toString()
}

// --- Writing ----------------------------------------------------------------------------------------------------------------------------------

/** The place that an edit is about, wherever it stands by now. */
export function pictureFor(mod, edit, libraries) {
  const all = edit.piece ? saying(mod, edit.was) : placesIn(mod, libraries)
  return placeOf(all, edit, ({ value, behind }) => value === edit.was && Boolean(behind) === Boolean(edit.behind))
}

/** Puts the address of another file in a place. What the code puts before the name of the file stays there. */
function readdress(s, mod, { path: way, value }, to) {
  const e = way.at(-1)
  const last = e.type === 'String' ? piecesOf(mod.code, e).at(-1) : null
  const [was, is] = [value, to].map((one) => ({ dir: path.posix.dirname(one), name: path.posix.basename(one) }))
  const [{ part, piece } = {}, ...others] = last?.at ?? []
  if (part && !others.length && was.dir === is.dir && last.words.endsWith(was.name)) {
    const words = written(last.words.slice(0, -was.name.length) + is.name, piece)
    if (words !== null) return void s.overwrite(part.start, part.end, words)
  }
  // All of it is known before the app runs, as it was before that.
  s.overwrite(e.start, e.end, stringOf(to, mod.code))
}

/** Another name for the file of a place, which stays what it is. */
export function renamedAt(s, mod, place, to) {
  const from = packageOf(place, mod, librariesNow().libraries)
  readdress(s, mod, place, from ? to.replace(`packages/${from}/`, '') : to)
}

/**
 * Another picture in the place of one.
 * @param {{ id?: string, way: string, was: string, code: string, behind?: true, constant?: string, piece?: true, by?: string[] }} edit `code` is what the place says from now on, or what the `constant` beside the old one does, and `by` the widget that has to show it.
 *   With `piece` it is only a part of an address
 */
export function repicture(s, mod, edit) {
  const { libraries, homes } = librariesNow()
  const place = pictureFor(mod, edit, libraries)
  if (!place) throw new EditError('Картинка в коде уже другая.')
  const e = place.path.at(-1)
  const said = edit.constant ? mod.code.slice(e.start, (e.at ?? e).start) + edit.constant : stringOf(edit.code, mod.code)
  const maker = edit.piece ? null : makerOf(place, mod, libraries)
  if (edit.by) {
    const thing = libraries.named(libraries.host.resolve(homes(edit.by[0])), edit.by[0])
    if (fixedBy(place.path) && !thing?.ways?.get(edit.by[1])?.isConst) unfix(s, mod, [...place.path.slice(0, place.path.indexOf(maker.call) + 1), { type: 'New' }])
    return remake(s, mod, maker, edit.by, said)
  }
  const from = maker && argOf(maker.call, 'package')
  if (from) remove(s, mod, rowOf(maker.call.args), from)
  if (place.behind || edit.piece) s.overwrite(e.start, e.end, said)
  else readdress(s, mod, place, edit.code)
}
