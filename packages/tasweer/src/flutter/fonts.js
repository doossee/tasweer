// Another font for a whole app: which ones there are to choose from, and how one comes into all of its code at once, with its files when the project has none.
import fs from 'node:fs'
import path from 'node:path'
import { familiesOf, methodOf } from '../dart/fonts.js'
import { fold, foldText, output } from '../draft.js'
import { EditError } from '../errors.js'
import { newId } from '../project.js'
import { scriptsIn, scriptsOf } from './alphabets.js'
import { assetsIn, familiesIn, isTaken, lettersIn, PUBSPEC } from './assets.js'
import { facesFor, families, fetchFamily, fileOf } from './google.js'

/** What the styles of Flutter have themselves, and what most apps make bold words with. */
const USUAL = [400, 500, 700]
const SAID = /\bFontWeight\.(w[1-9]00|bold|normal)\b|\bfontWeight:\s*\.(w[1-9]00|bold|normal)\b/g
const SLANTED = /\bFontStyle\.italic\b|\bfontStyle:\s*\.italic\b/
const weightOf = (word) => ({ bold: 700, normal: 400 })[word] ?? Number(word.slice(1))
/** So many signs make a heavy file, and an app gets only those weights of them that it asks for. */
const HEAVY = ['Hani', 'Hang']
/** Where files of letters go when a project has none yet. */
const HOMES = ['assets/fonts', 'fonts']
/** A library that may not fetch letters while the app runs has to find them among its files. */
const ALONE = /\ballowRuntimeFetching\s*=\s*false\b/

const codesOf = (project) => [...project.cache.values()].filter((mod) => mod.dart).map((mod) => project.live(mod).code)
/** The faces that an app needs of a family. */
function facesIn(project, name) {
  const codes = codesOf(project)
  const said = codes.flatMap((code) => [...code.matchAll(SAID)].map(([, one, other]) => weightOf(one ?? other)))
  const isHeavy = families().get(name).scripts.some((script) => HEAVY.includes(script))
  return facesFor(name, { weights: [...new Set([400, ...(isHeavy ? [] : USUAL), ...said])].sort(), hasItalic: codes.some((code) => SLANTED.test(code)) })
}
/**
 * The files of a family from Google, kept beside the drafts. What has come once is not asked for again.
 * @returns {Promise<{ files: { face: import('./google.js').Face, kept: string }[], terms: { name: string, kept: string } | null }>}
 */
export async function fetchFont(project, name) {
  if (!families().has(name)) throw new EditError(`Шрифта ${name} нет ни в проекте, ни в Google Fonts.`)
  const faces = facesIn(project, name)
  const key = JSON.stringify([name, faces])
  const { fetched, assets } = project
  const last = fetched.get(key)
  const known = last && (await last.catch(() => null))
  if (known && [...known.files, known.terms].every((one) => !one || assets.has(one.kept))) return known
  const coming = fetchFamily(name, faces).then(({ files, terms }) => ({
    files: files.map(({ face, bytes }) => ({ face, kept: assets.put(bytes, 'ttf') })),
    terms: terms && { name: terms.name, kept: assets.put(Buffer.from(terms.text), 'txt') },
  }))
  fetched.set(key, coming)
  return coming
}

const plain = (words) => words.toLowerCase().replace(/[^\p{L}\d]/gu, '')
/** Where the files of a font go: beside those of the others, and into a folder of its own where each of them has one. */
function folderFor(project, name) {
  const own = familiesIn(project.disk(PUBSPEC)).flatMap(({ family, fonts }) => fonts.map(({ asset }) => asset).filter((asset) => !asset.startsWith('packages/')).slice(0, 1).map((asset) => ({ family, dir: path.posix.dirname(asset) })))
  const apart = own.find(({ family, dir }) => plain(path.posix.basename(dir)) === plain(family))
  if (apart) {
    const [dir, was] = [path.posix.dirname(apart.dir), path.posix.basename(apart.dir)]
    const words = name.replace(/ /g, /[-_ ]/.exec(was)?.[0] ?? '')
    return path.posix.join(dir, was === was.toLowerCase() ? words.toLowerCase() : words)
  }
  const many = own.reduce((all, { dir }) => all.set(dir, (all.get(dir) ?? 0) + 1), new Map())
  const [most] = [...many].sort((a, b) => b[1] - a[1])
  return most && most[0] !== '.' ? most[0] : (HOMES.find((dir) => project.exists(dir)) ?? HOMES[0])
}

/** `pubspec.yaml` with all that somebody else has made of it, and without the fonts that came with edits like this one: each of those brings its own. */
const ownList = (project) => foldText(PUBSPEC, project.disk(PUBSPEC), project.edits.filter((e) => e.file === PUBSPEC && e.type !== 'font')).code

/** The files of a font, and the line for each of them in `pubspec.yaml`. */
async function bring(project, { was, value, pair, library }) {
  const { files, terms } = await fetchFont(project, value)
  const dir = library ?? folderFor(project, value)
  const fonts = files.map(({ face, kept }) => ({ ...face, kept, file: path.posix.join(dir, fileOf(value, face)) }))
  const all = [...fonts, ...(terms ? [{ kept: terms.kept, file: path.posix.join(dir, terms.name) }] : [])]
  // One that is there already stays as it is.
  const assets = all.filter(({ file }) => !project.exists(file)).map(({ file, kept }) => ({ type: 'asset', uid: newId(), pair, file, rev: '', kept, created: true, quiet: true }))
  const more = library ? { takes: fonts.map(({ file }) => file) } : { brings: [{ family: value, fonts: fonts.map(({ file, weight, isItalic }) => ({ asset: file, ...(weight !== 400 && { weight }), ...(isItalic && { style: 'italic' }) })) }] }
  return [{ type: 'font', uid: newId(), pair, file: PUBSPEC, rev: '', was, value, name: value ?? '', ...more }, ...assets]
}
/** The folder where an app has the letters of its library of fonts, when that may not fetch any by itself. */
function shelfOf(project, was) {
  if (!codesOf(project).some((code) => ALONE.test(code))) return null
  const listed = assetsIn(project.pubspec())
  const files = listed.flatMap((one) => (one.endsWith('/') ? project.filesLike(/\.(ttf|otf)$/i, path.join(project.root, one)).filter((file) => path.posix.dirname(file) === one.slice(0, -1)) : [one]))
  const start = `${was.replace(/ /g, '')}-`
  const found = files.find((file) => path.posix.basename(file).startsWith(start)) ?? files.find((file) => /\.(ttf|otf)$/i.test(file))
  return found ? path.posix.dirname(found) : null
}

/**
 * What is known of the fonts of an app once one looks at its files as well: a name that the code may ask a library for, and that no file goes by, is one of the library.
 * @param {import('./project.js').FlutterProject} project
 * @param {import('../dart/fonts.js').Font[]} fonts
 * @returns {(import('../dart/fonts.js').Font & { files: string[] })[]} places that are `isLettered` have their letters from the library
 */
export function withFiles(project, fonts) {
  const own = familiesIn(project.pubspec())
  return fonts.map(({ asked, places, ...font }) => {
    const files = own.find(({ family }) => family === font.name)?.fonts.map(({ asset }) => asset) ?? []
    const lettered = places.map((place) => ({ ...place, isLettered: /^(made|asked)$/.test(place.kind) || Boolean(asked && !files.length && !place.isStraight) }))
    return { ...font, library: font.library ?? (lettered.some(({ isLettered }) => isLettered) ? asked : undefined), places: lettered, files }
  })
}

/**
 * These edits with one more: the font that the words have by now gives way to another one.
 * @param {{ was: string | null, value: string, pair?: string, isBare?: boolean }} about `was` is null for the letters of the phone. What is `isBare` is only what becomes of the code
 */
async function withFont(project, before, { was, value, pair = newId(), isBare = false }) {
  project.edits = before
  const font = project.fonts().find(({ name }) => name === was)
  if (!font) return before
  const { library, places } = font
  if (library && !methodOf(library, value)) throw new EditError(`В установленной версии ${library.name} нет шрифта ${value}.`)
  // Where the words of the app have their letters from a library, a style that stands alone gets them from there as well.
  const main = was === null ? project.fonts().find((one) => one.isMain && one.library)?.library : null
  const way = main && methodOf(main, value)
  const begins = way ? `${main.name}.${way}(` : undefined
  const made = []
  const byFile = new Map()
  for (const place of places) byFile.set(place.file, [...(byFile.get(place.file) ?? []), place])
  for (const [file, all] of was === value ? [] : byFile) {
    project.writable(file)
    const mod = project.read(file)
    project.sources[mod.rev] = mod.code
    const ways = all.filter(({ kind }) => was === null || kind === 'led').map((place) => place.way)
    const edit = { type: 'font', uid: newId(), pair, file, rev: mod.rev, was, value, name: value, ...(ways.length && { ways }), ...(begins && { font: begins }) }
    project.edits = [...project.edits, edit]
    if (fold(mod, project.editsFor(mod)).failed.has(edit)) throw new EditError(project.refusedBy(edit) ?? 'Каким здесь быть шрифту, решает код. Попросите Claude.')
    made.push(edit)
  }
  if (!isBare) {
    const isThere = familiesIn(ownList(project)).some(({ family }) => family === value)
    if (!isThere && !places.every(({ isLettered, isTheme }) => isLettered || (was === null && !isTheme && begins))) made.push(...(await bring(project, { was, value, pair })))
    const shelf = library && was !== value ? shelfOf(project, was) : null
    if (shelf) made.push(...(await bring(project, { was, value, pair, library: shelf })))
  }
  // All of it is one change, and is told of once.
  return [...before, ...made.map(({ quiet: _, ...edit }, i) => (i ? { ...edit, quiet: true } : edit))]
}

/** The code of a file with these edits, and how many of them do not fit. */
function codeWith(project, edits, file) {
  const mod = project.read(file)
  const { draft, failed } = fold(mod, edits.filter((e) => e.file === file && e.rev === mod.rev))
  return `${failed.size} ${output(mod, draft)}`
}

/**
 * Another font for all words of an app that have this one. Whoever goes on and takes a third one has changed the first one for that.
 * @param {import('./project.js').FlutterProject} project
 * @param {{ was: string | null, value: string }} input `was` is null for the letters of the phone. Where both are the same, only the files come that the project lacks
 */
export async function stageFont(project, { was, value }) {
  const { edits: before } = project
  project.scan()
  if (!project.fonts().some(({ name }) => name === was)) throw new EditError('Этого шрифта в коде уже нет. Обновите страницу редактора.')
  try {
    const former = new Map(before.filter((e) => e.type === 'font' && e.value === was).map((e) => [e.pair, e.was]))
    let next = null
    if (former.size) {
      const bare = await withFont(project, before, { was, value, isBare: true })
      let other = before.filter((e) => !former.has(e.pair))
      for (const [pair, first] of former) if (first !== value) other = await withFont(project, other, { was: first, value, pair })
      if (!former.has(was)) other = await withFont(project, other, { was, value })
      const files = new Set([...bare, ...other].filter((e) => e.type === 'font' && e.file !== PUBSPEC).map((e) => e.file))
      if ([...files].every((file) => codeWith(project, bare, file) === codeWith(project, other, file))) next = other
    }
    next ??= await withFont(project, before, { was, value })
    project.edits = next
    return { files: [...new Set([...before, ...next].filter((e) => e.type === 'font' && !(before.includes(e) && next.includes(e))).map((e) => e.file))], select: null }
  } catch (error) {
    project.edits = before
    throw error
  }
}

/** All that the app says, in its code and in its translations. */
function saidIn(project) {
  const strings = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\/\/.*|\/\*[\s\S]*?\*\//g
  const inCode = codesOf(project).flatMap((code) => (code.match(strings) ?? []).filter((one) => !one.startsWith('/')))
  return [...inCode, ...project.phrases().phrases.flatMap(({ layers }) => Object.values(layers).flat().map(({ value }) => String(value ?? '')))].join('\n')
}

/** What a font of the project can write, by the first of its files. Null for one that nobody can read here. */
function scriptsAt(project, { fonts }) {
  for (const { asset } of fonts) {
    const bytes = project.holds(asset) ? project.bytes(asset) : null
    if (bytes) return scriptsOf(bytes)
  }
  return null
}

/**
 * The fonts that could take the place of one: those that have all letters which the app needs first, and of them those that most people use.
 * @param {import('./project.js').FlutterProject} project
 * @param {{ of: string | null }} asked
 * @returns {{ own: FontFound[], google: FontFound[] }}
 * @typedef {{ name: string, kind: import('./google.js').Family['kind'] | null, lacks: string[] }} FontFound `lacks` are scripts (alphabets.js) that the app writes with and the font does not have
 */
export function findFonts(project, { of = null }) {
  project.scan()
  const font = project.fonts().find(({ name }) => name === of)
  const needed = scriptsIn(saidIn(project))
  const lacks = (scripts) => (scripts ? needed.filter((script) => !scripts.includes(script)) : [])
  const isBetter = (a, b) => a.lacks.length - b.lacks.length
  const its = font?.library ? new Set(familiesOf(font.library).values()) : null
  const own = its ? [] : familiesIn(project.pubspec()).map((one) => ({ name: one.family, scripts: scriptsAt(project, one) })).filter(({ scripts }) => !scripts || scripts.length)
  const isOwn = (name) => own.some((one) => one.name === name)
  const known = [...families().values()].filter(({ name }) => (its ? its.has(name) : !isOwn(name)))
  const older = its ? [...its].filter((name) => !families().has(name)).map((name) => ({ name, kind: null, scripts: null })) : []
  return {
    own: own.map(({ name, scripts }) => ({ name, kind: families().get(name)?.kind ?? null, lacks: lacks(scripts) })).sort(isBetter),
    google: [...known, ...older].map(({ name, kind, scripts }) => ({ name, kind, lacks: lacks(scripts) })).sort(isBetter),
  }
}

/** From so many bytes on a person has to know how much heavier an app gets with a font. */
const MUCH = 4 << 20
const sizeOf = (project, file) => {
  const kept = project.drawing(file)
  return fs.statSync(kept ? project.assets.file(kept) : path.join(project.root, file), { throwIfNoEntry: false })?.size ?? 0
}
/** What the editor has to know of the fonts that an app has now. @param {ReturnType<typeof withFiles>} fonts */
export const fontsNow = (project, fonts) =>
  fonts.map(({ name, isMain, library, places, files }) => {
    // A phone has Roboto of its own, or something like it.
    const isLacking = name !== null && name !== 'Roboto' && !files.length && !places.every(({ isLettered }) => isLettered)
    const bytes = files.reduce((all, file) => all + sizeOf(project, file), 0)
    return { name, isMain, ...(library && { library: library.name }), ...(isLacking && { isLacking, isKnown: families().has(name) }), ...(bytes >= MUCH && { bytes }) }
  })
/** The letters of an app, with those that the drafts bring. */
export const lettersOf = (project) => ({
  families: familiesIn(project.pubspec()),
  /** What they bring for a library of fonts, that finds its letters by the names of their files. */
  files: project.edits.flatMap((edit) => (edit.type === 'font' && edit.takes) || []),
  /** Where the file is on the disk. */
  at(asset) {
    const text = project.pubspec()
    if (!lettersIn(text).includes(asset) && !isTaken(assetsIn(text), asset)) return null
    const kept = project.drawing(asset)
    return kept ? project.assets.file(kept) : null
  },
})
