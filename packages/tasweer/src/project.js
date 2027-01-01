// Builds the model the editor works with: elements, components, usages, hand-written look-alikes.
import { isUtf8 } from 'node:buffer'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { aboutOf, stageAbout } from './about.js'
import { asSeen, tagTold } from './asis.js'
import { Assets, digest, isSame } from './assets.js'
import { carry, rewritten } from './carry.js'
import { changeClasses, classKey, isToken, knowSteps, propertyOf, splitClass, tokens } from './classes.js'
import { classesAsked } from './cssmodules.js'
import { isMute, isSheet, readCss, tailwindColors, tailwindIn } from './styles.js'
import { applyPatch, createTwoFilesPatch } from 'diff'
import { bornId, fold, foldText, output, play } from './draft.js'
import { kindOf } from './drawings.js'
import { entryOf, findGate } from './gate.js'
import { HEAD } from './head.js'
import { isLetters } from './iconnames.js'
import { apartIn, changeIconIn, findIcon, fromSet, hasFiles, iconIn, iconOf, isSet, knowPackages, needOf, setsOf, tagOf } from './icons.js'
import { Images, isAdding, placesFor } from './images.js'
import { isTyped } from './imports.js'
import { saidInTag } from './inline.js'
import { cut, startOf } from './layout.js'
import { findLiterals, literalsBy, plainText, rarest, stringsIn, writeLiteral } from './literals.js'
import { findSaid, isProse, mayTell, proseAt, writeProse } from './prose.js'
import { everyClass } from './looks.js'
import { changeText, fillGaps, isChoice, kinOf, listsIn, NAMES, pairUp, placeIn, thingAt, thingOf } from './lists.js'
import { findPhrases, fits, formsOf, isAsked, isJoined, languageOf, likeOf, mayHold, plainKey, readLocales, sayer } from './locales.js'
import { dialectOf, langOf } from './dialect.js'
import { knowTags, readAs as readAngular, writtenAs } from './angularfile.js'
import { isOfReact } from './astrofile.js'
import { RESULTS, writtenIn } from './config.js'
import { asked } from './packages.js'
import { pascal } from './sfc.js'
import { isSfc, looksIn, looksOf, namedIn, oneMore, ownKeys, parseModule, parseSource, propsType, readExports, toldTo, typesAsked, typeTable } from './parse.js'
import { hasMarkup, isMarkup } from './react.js'
import { alongWith, checkGuards, doesAnswer, functionOf, handsOwn, hooksIn, lostNames, reach, sourcesIn } from './reach.js'
import { freeNames, madeBy, topNames } from './names.js'
import { boxFor, plainBlock, wordsFor, wordsInTexts } from './native/blocks.js'
import { colorsOf } from './native/colors.js'
import { isOnPhones, plainly } from './native/files.js'
import { familyIn } from './native/letters.js'
import { linesTold } from './native/looks.js'
import { settingsFor } from './native/settings.js'
import { isHolder, isPhoto, isScroll } from './native/tags.js'
import { openersOf } from './openers.js'
import { outcomesOf } from './outcomes.js'
import { calledAs, namesTogether } from './ownnames.js'
import { CHANGED, paintsOf } from './paints.js'
import { outOfQuotes, penFor } from './pen.js'
import { stagePiece, stagePieces } from './pieces.js'
import { codeAt, editsAt, fileOf, isCalledSo, moves, otherwise, rebased, relativeImport, takenBy } from './renames.js'
import { classesOf, EditError, missing, movable, present, sourceOf, unmarked } from './render.js'
import { settingsOf, toldIn, typesFor } from './settings.js'
import { shapesOf } from './shapes.js'
import { fileKey, keyIn, settle } from './settle.js'
import { takesOne, withAround } from './single.js'
import { besideOld, colorsNamed, isColor, isSameWay, isStyled, rawFor, readSkin, saysColors, saysForAll, valueAt, STYLES } from './skin.js'
import { isPicture, names } from './sources.js'
import { hasClasses, plainName, Selectors, takenIn } from './selectors.js'
import { askedBy, constantsOf, routesIn, writtenOut } from './sitemap.js'
import { stillness } from './still.js'
import { template } from './templates.js'
import { misplacedIn, readAs } from './sveltefile.js'
import { stockOf, themeOf, withUsual } from './theme.js'
import { detach, marksOf } from './twins.js'
import { asksOf, bringing, bringingNew, helpsIn } from './uses.js'

export const hash = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12)
export const newId = () => randomBytes(4).toString('hex')
const posix = (p) => p.split(path.sep).join('/')

/** What `Map.groupBy` gives. Node 20, which many projects still work with, has none. */
const grouped = (list, keyOf) => {
  const groups = new Map()
  for (const one of list) {
    const key = keyOf(one)
    if (groups.has(key)) groups.get(key).push(one)
    else groups.set(key, [one])
  }
  return groups
}

const CODE = /(?<!\.(d|test|spec|stories))\.[cm]?[jt]sx?$/
/** Files that may put something on a page. */
const SHOWS = /\.([jt]sx?|vue|svelte|astro)$/
/** Files that may hold a class of Angular. */
const CLASSES = /(?<!\.(d|test|spec|stories))\.ts$/
/** A file without markup that holds styles of React Native. */
const SAYS_STYLES = /\b(StyleSheet|ViewStyle|TextStyle|ImageStyle)\b/

/** All files of a folder, without those of the folders in `apart`. */
function* walk(dir, apart = new Set(), isInner = false) {
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    // Somebody else's folder in it may not be opened, and with another branch one may be gone by now.
    if (!isInner) throw error
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (!entry.isDirectory()) yield full
    else if (!apart.has(full)) yield* walk(full, apart, true)
  }
}
/** What a file holds. Nothing, when it is gone by now. */
const textAt = (file) => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return ''
  }
}

/** A file larger than this is not written by people. */
const MANY = 1 << 20

const addressOf = (place) => place.into ?? place.before ?? place.after
/** Tells which elements stand in a piece of the code. */
const within = ({ start, end }) => ({ node }) => node.start >= start && node.end <= end
/** An edit that cannot be made, with the reason in the place of what it would have given. */
const noted = (error) => {
  if (error instanceof EditError) return { error }
  throw error
}
const isVoid = new Set(['input', 'textarea', 'img', 'hr'])
/** What a stylesheet for all of a site is mostly called, in the project of any framework. */
const COMMON = /(^|\/)(index|main|app|globals?|styles?|base|site|common)\.\w+$/i
/** One that somebody else has made, and the project keeps a copy of. */
const BROUGHT = /\.min\.\w+$|(^|\/)(vendors?|third[-_]?party|node_modules)\//i
/** Undo steps kept with a session. */
const HISTORY = 50

/** What makes a row or a column of blocks: classes, and styles for a site where no class of Tailwind does anything. */
const WRAPS = {
  row: ['flex gap-4', "{ display: 'flex', gap: '1rem' }"],
  column: ['flex flex-col gap-4', "{ display: 'flex', flexDirection: 'column', gap: '1rem' }"],
}
const wrapped = ([classes, style], isMute) => `<div ${isMute ? `style={${style}}` : `className="${classes}"`}>\n  <p>Текст</p>\n</div>`
/** Blocks that need no component. */
const BLOCKS = {
  heading: (isMute) => `<h2${isMute ? '' : ' className="text-2xl font-semibold"'}>Заголовок</h2>`,
  text: () => '<p>Текст</p>',
  row: (isMute) => wrapped(WRAPS.row, isMute),
  column: (isMute) => wrapped(WRAPS.column, isMute),
}

/** Hooks of React and of common packages that keep something for one component. */
const OWN = /^use(State|TemplateRef|Model|Reducer|Ref|Id|Transition|Optimistic|ActionState|Form|Disclosure|Toggle|Boolean)$/

/** Whether code asks for a phrase by its key, or by the end of it. */
const asks = (code, { key }) => key.split('.').some((_, i, names) => {
  const name = names.slice(i).join('.')
  return (i === 0 || i < names.length - 1) && ['"', "'", '`'].some((q) => code.includes(q + name + q))
})
const isFull = (key) => /[.:]/.test(key)
/** How many times the code names a phrase by this key. One name alone may be anything, so it counts only in a call. */
const timesAsked = (code, key) => ['"', "'", '`'].reduce((n, quote) => n + code.split((isFull(key) ? '' : '(') + quote + key + quote).length - 1, 0)
/** A string that reads like words for a person, and not like a key, an address or a list of classes. */
const isSaid = (text) => /[^\x00-\x7F]/.test(text) || (/^\p{Lu}|\p{L} \p{L}/u.test(text.trim()) && !tokens(text).some((token) => /-|:|\[/.test(token) && propertyOf(token)))
/** So many places are enough to choose from. */
const FOUND = 12
/** The beginning of an address that no other file has a part of. */
const NOWHERE = { at: '', around: [] }
/** The pages of a site map that are made of these files, the closest to them first. */
const closest = (pages, files) => pages.map(([at, reach]) => [at, Math.min(...files.map((file) => reach.get(file) ?? Infinity))]).filter(([, far]) => far < Infinity).sort((a, b) => a[1] - b[1]).map(([at]) => at)

const patchOf = (file, before, after) => createTwoFilesPatch(file, file, before, after, '', '', { context: 3 })
/** Edits that have become others, or nothing at all. Those that go over what stands on the same code already come last. */
const instead = (edits, next, isOver = false) => {
  const last = isOver ? edits.filter((e) => next.has(e)) : []
  const now = (e) => (next.has(e) ? (next.get(e) ?? []) : e)
  return [...edits.filter((e) => !last.includes(e)).flatMap(now), ...last.flatMap(now)]
}
/**
 * What cannot stand without edits that go: all that was made together with them. Only a class that a block got for its look is there for each rule about it. One of these
 * leaves alone, and the last one takes the class along.
 * @param {object[]} edits
 * @param {object[]} gone some of these, or edits that have been among them until now
 */
function goingWith(edits, gone) {
  const uids = new Set(gone.map((e) => e.uid))
  const pairs = new Map()
  for (const { pair } of gone) if (pair) pairs.set(pair, edits.filter((e) => e.pair === pair))
  const isWhole = (all) => !all.some((e) => e.type === 'dub') || all.every((e) => e.type === 'dub' || uids.has(e.uid)) || all.some((e) => e.type === 'dub' && uids.has(e.uid))
  return edits.filter((e) => pairs.has(e.pair) && (uids.has(e.uid) || isWhole(pairs.get(e.pair))))
}
/** Of a block on its way to another file there is no half: when the person lets one go, the other goes too. What Claude has done in several files is no such pair. */
const whole = (edits, refused) => {
  const gone = goingWith(edits, [...refused].filter(({ pair }) => pair && !pair.includes('/')))
  return edits.filter((e) => !gone.includes(e))
}
/** Pictures are there for the code that shows them, and go when it does. Those with a name of their own stay, and so does one that takes the place of another: it is told of by itself then. */
const tidied = (edits) => {
  const pairs = new Set(edits.filter((e) => e.type !== 'asset' || e.name).map((e) => e.pair))
  return edits.flatMap((e) => {
    if (e.type !== 'asset' || pairs.has(e.pair)) return e
    if (!e.over || e !== edits.findLast((o) => o.type === 'asset' && o.file === e.file)) return []
    const { quiet, ...one } = e
    return quiet ? { ...one, picture: { file: e.file } } : e
  })
}
const isReadable = (file, code, read = parseModule) => {
  try {
    return Boolean(read(file, code))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return false
  }
}
/** An edit that only has something be there for the others that it is made with: a name that other files can import, a class that a component takes. Nothing is left to do where the code has it. */
const isNeed = ({ type }) => type === 'share' || type === 'lend'

/** Questions about a file, by names that no other file has for its own. */
const askIn = (name, pick, run) => {
  const done = run((key) => pick(keyIn(name, key)))
  return { ...done, disputes: done.disputes.map((d) => ({ ...d, key: keyIn(name, d.key) })) }
}
/** Edits that follow from the others are found out anew for another version of a file (`keepUses`), and nobody is asked about them. One that others have been made upon stays what it is. */
const derived = (edits) => new Set(edits.filter((e, i) => e.type === 'uses' && !edits.slice(i + 1).some((other) => other.file === e.file && other.rev === e.rev)))
/** What the person has chosen and no edit of theirs reaches. */
const jointOf = (file, rev, { rest }) => (rest ? [{ type: 'patch', uid: newId(), file, rev, name: 'С правками коллег', joint: true, patch: patchOf(file, rest.from, rest.to) }] : [])

/** What a component of such a file is among the tags of a page of Astro. @returns {import('./dialect.js').Kind} */
const kindOfTag = (file) => (isMarkup(file) ? 'jsx' : true)
/** Something of React that answers to what a person does, or that its parts know each other by. */
const [ANSWERS, TOGETHER] = [/\buse(State|Reducer|Effect|Ref)\s*\(|\bon[A-Z]\w*\s*[=:]|["'](@radix-ui\/|radix-ui|@base-ui)/, /\b(create|use)Context\b|["'](@radix-ui\/|radix-ui|@base-ui|@headlessui|@ark-ui)/]
/** A library that leaves all looks to others comes in parts that know each other: its `Select.Item` is nothing outside of a `Select.Root`. */
const IN_PARTS = /^(@radix-ui\/|radix-ui$|@base-ui|@headlessui\/|@ark-ui\/)/
const isPart = (mod, name, above = []) =>
  [...mod.elements.values()].some(({ owner, parent, tag }) => {
    if (owner !== name || parent) return false
    const [of, part] = tag.split('.')
    if (part) return !/^(Root|Provider)$/.test(part) && IN_PARTS.test(mod.imports.find(({ local }) => local === of)?.source ?? '')
    return mod.components.has(of) && ![name, ...above].includes(of) && isPart(mod, of, [name, ...above])
  })
/** A component of React for a page of Astro. The page has no more of it than what it looks like, unless it is told to start it. */
function alive(name, { code, parts }, { code: its }) {
  if (parts.length > 1 && TOGETHER.test(its)) throw new EditError(`${name} состоит из нескольких частей React, а на странице Astro они друг о друге не знают. Соберите его в отдельном файле .tsx и вставьте сюда целиком.`)
  return parts.length < 2 && ANSWERS.test(its) ? code.replace(/^<[\w.]+/, '$& client:load') : code
}

/** Folders inside of the code that are not a part of it. */
const ASIDE = /(^|\/)(node_modules|\.[^/]+)\//

/**
 * What a framework tells of a project that its code does not say. It may change at any time.
 * @typedef {{ folder: string, at: string, fits?: (file: string) => boolean }} Share a folder with files that the site gives out as they are, and where they are in its address: `{ folder: 'src/assets', at: '/assets' }`.
 *   `fits` tells which of them, by the way to a file in the folder, where not all are given out
 * @typedef {object} Known
 * @property {() => Map<string, { file: string, imported: string }>} [names] components that every file may use without an import, by the names they have there
 * @property {() => { path: string, own: string[], around: string[] }[]} [pages] the pages, with the files that each of them is made of and those of what it stands in
 * @property {() => boolean} [tailwind] whether the styles of Tailwind are there although no style sheet of the project says so
 * @property {Record<string, string>} [folders] what the code calls folders of the project from any place in it: `{ '~/': 'app/' }`
 * @property {boolean} [loose] whether elements of React may stand in a plain .js too
 * @property {RegExp} [addressed] tags of components that take pictures by their address alone, and none that is imported
 * @property {{ address: string, tag: string, from: string, takes: RegExp, imported?: string, only?: string }} [pictures] an import of a picture gives more than its address here, which is in its part `address`. The component `tag` that comes `from` a package takes the whole of it, as others do that come from packages like `takes`.
 *   It is what the package gives by default unless `imported` names it, and with `only` there is none for code in other languages than that
 * @property {boolean} [based] whether the code itself writes the address of the site before those of the public folder, and nobody else puts it there
 * @property {(address: string) => string | null} [behind] the file of the project that the page has under such an address, those of the public folder aside. By default they are called the same
 * @property {(file: string) => boolean} [still] whether the markup of a file is made on the server only. Nothing in it can answer to what a person does
 * @property {(address: string) => string} [plain] a picture may come through a service that makes it smaller: its address without that
 * @property {() => string[]} [made] folders of the project that the framework puts what it makes of the site in
 * @property {Share[]} [shares] all folders that the site gives out as they are, where that is more than a public one. New files come to the first
 * @property {() => string[]} [configs] the settings of TypeScript that say what the code calls folders, the ones that count first
 * @property {string[]} [homes] folders that the config of Tailwind 3 may be in, the one that matters most first. The project itself by default
 * @property {string} [head] the page that says what the site is called and looks like from outside, index.html by default
 * @property {boolean} [relative] whether addresses in the code count from where the site stands, so that they do without its base
 * @property {() => string[]} [sheets] the stylesheets that every page has, where the others are only for the component that names them
 */

export class Project {
  /**
   * @param {{ root: string, resolve: (source: string, importer: string) => Promise<string | null>, options?: import('./config.js').Options, base?: string, publicDir?: string, known?: Known }} options
   *   `base` is the address that the site stands at, and `publicDir` the folder with files that it gives out as they are
   */
  constructor({ root, resolve, options = {}, base = '/', publicDir = '', known = {} }) {
    this.root = root
    this.base = base
    this.known = known
    /** Folders that the settings of the styles may be in. */
    this.homes = known.homes ?? [root]
    /** @type {Share[]} what the site gives out as it is */
    this.given = known.shares ?? (publicDir && publicDir !== root ? [{ folder: this.rel(publicDir), at: '' }] : [])
    /** Those of the project itself, and the one that new files come to. */
    this.shares = this.given.filter(({ folder }) => !folder.startsWith('..'))
    this.shared = this.sharedFor('png')
    this.head = known.head ?? HEAD
    /** Pictures that wait for the edits to be written. */
    this.assets = new Assets(root)
    /** Names that Claude has been told for the pictures of a talk: `{ file, kept }`. Nobody else may take them. */
    this.promised = () => []
    /** Files with long texts and data that the page is made of. */
    this.loaded = () => []
    this.src = path.join(root, options.src ?? 'src')
    /** How its components are written. Those of Vue and Svelte have a file each. */
    this.lang = writtenIn(root)
    // A site on Astro may have components of others in its own.
    const others = this.lang === 'astro' ? asked(root) : {}
    if (this.lang === 'svelte' || 'svelte' in others) readAs(root)
    if (this.lang === 'angular') readAngular(root)
    knowPackages(Object.keys(others))
    this.hasReact = this.lang === 'jsx' || 'react' in others || 'preact' in others
    this.resolve = resolve
    this.options = options
    this.uiDir = options.ui ?? 'src/components/ui'
    this.edits = []
    /** Source of each file as it was when drafts were made, keyed by revision. */
    this.sources = {}
    /** Undo steps: the drafts before each change, and for "apply" the files it wrote. */
    this.past = []
    this.future = []
    /** Folders that there were none of before something was written into them. */
    this.folders = new Set()
    this.showOriginal = false
    /** What the page shows in place of its files while the person chooses between two versions. */
    this.trial = new Map()
    this.cache = new Map()
    /** Files that hold no components, as far as others take something from them. */
    this.others = new Map()
    this.resolved = new Map()
    /** Files without components as trees, and what the components of a tree can be told by the types of other files. */
    this.trees = new Map()
    this.toldFar = new WeakMap()
    this.palette = {}
    /** The colours that the code of an app on React Native has names for. */
    this.paints = null
    /** Which files of the code may tell the colours of the site. */
    this.looked = new Map()
    /** Which component a tag of a template of Angular stands for. */
    this.selectors = null
    /** Files of its classes that the drafts have changed, as they are with them. */
    this.classed = new Map()
    const files = fs.existsSync(this.src) ? this.files() : []
    this.meetClasses(files)
    this.unnamed = this.findUnnamed(files)
  }

  rel(file) {
    return posix(path.relative(this.root, file))
  }

  /** Whether the types of the code tell what its components can be told. */
  get isTyped() {
    return this.lang === 'jsx'
  }

  /** Everything where the code is. When that is the whole project, what has been made of it and what the site gives out as it is stands there too, and is no code. */
  files() {
    if (path.relative(this.root, this.src)) return [...walk(this.src)]
    return [...walk(this.src, new Set([...RESULTS, ...(this.known.made?.() ?? []), ...this.shares.filter(({ fits }) => !fits).map(({ folder }) => folder)].map((dir) => path.join(this.root, dir))))]
  }

  /** The files that an address of the site may stand for where it gives them out as they are: `public/tea.png` for `/tea.png`. */
  givenAt(address) {
    return this.given.flatMap(({ folder, at, fits }) => {
      const file = address.startsWith(`${at}/`) ? path.posix.join(folder, address.slice(at.length)) : ''
      return file.startsWith(`${folder}/`) && (!fits || fits(file.slice(folder.length + 1))) ? [file] : []
    })
  }
  /** The address of such a file, without that of the site. Null for one that the site does not give out. */
  addressAt(file) {
    const { folder, at } = this.shares.find(({ folder: dir, fits }) => file.startsWith(`${dir}/`) && (!fits || fits(file.slice(dir.length + 1)))) ?? {}
    return folder ? at + file.slice(folder.length) : null
  }
  /** The folder that new files of a kind come to when the site is to give them out: `sharedFor('png')`. Null when it gives out none of them. */
  sharedFor(kind) {
    return this.shares.find(({ fits }) => !fits || fits(`a.${kind}`))?.folder ?? null
  }
  /** The files that the site gives out as they are, with those that only the drafts have. */
  givenFiles(test) {
    return [...new Set(this.shares.flatMap(({ folder }) => this.filesLike(test, path.join(this.root, folder))))].filter((file) => this.addressAt(file) !== null)
  }

  /** Whether a file of this name belongs to the code, whatever is in it. */
  isAmongCode(file) {
    return file.startsWith(this.src + path.sep) && !ASIDE.test(posix(file.slice(this.src.length)))
  }
  /** Whether the name alone tells that there is something to edit in a file. */
  isToldByName(file) {
    return isSfc(file) || (this.hasReact && isMarkup(file))
  }

  /** @param {() => string} [codeOf] the code of a file that is about to be there */
  isSource(file, codeOf) {
    if (!this.isAmongCode(file)) return false
    if (this.isToldByName(file) || this.unnamed.has(file)) return true
    // What the drafts have added or changed is what it was taken for then: the file may be gone, and the class that shows it may not be readable just now.
    return this.edits.some((e) => e.rev && path.join(this.root, e.file) === file) || Boolean(codeOf && this.isUnnamed(file, codeOf))
  }

  /** Whether a file holds something to edit although its name does not tell: beside the components of Vue and Svelte those with the looks that a component can have, `buttonVariants` in button/index.ts, in a project on Angular its classes and their templates, and with some frameworks a plain .js with elements in it. */
  isUnnamed(file, codeOf) {
    if (this.lang === 'angular') {
      if (file.endsWith('.html')) return Boolean(this.selectors?.of(this.rel(file)))
      return CLASSES.test(file) && (hasClasses(codeOf()) || /\b(cva|tv)\s*\(/.test(codeOf()))
    }
    if (this.lang !== 'jsx') return /(?<!\.(d|test|spec|stories))\.[jt]s$/.test(file) && /\b(cva|tv)\s*\(/.test(codeOf())
    if (this.known.native && /(?<!\.(d|test|spec|stories))\.[cm]?[jt]s$/.test(file) && SAYS_STYLES.test(codeOf())) return true
    return Boolean(this.known.loose) && /\.[cm]?js$/.test(file) && hasMarkup(file, codeOf())
  }

  findUnnamed(files) {
    return new Set(files.filter((file) => this.isUnnamed(file, () => textAt(file))))
  }

  /** Parse with a cache keyed by content. What the tags of a template stand for is told by other files. */
  parse(rel, code) {
    const rev = hash(code)
    const about = this.selectors?.about(rel) ?? ''
    const hit = this.cache.get(rel)
    if (hit?.rev === rev && hit.about === about) return hit
    const mod = Object.assign(parseModule(rel, code), { rev, about })
    this.cache.set(rel, mod)
    return mod
  }

  /** Finds out what the tags of the templates stand for in a project on Angular, by its classes as the drafts have them. */
  meetClasses(files) {
    if (this.lang !== 'angular') return
    const codes = new Map()
    for (const file of files) {
      const code = CLASSES.test(file) ? textAt(file) : ''
      if (hasClasses(code)) codes.set(this.rel(file), code)
    }
    /** An edit on the page changes neither what a component is called nor what it takes. Code that is written by Claude may, and so may what comes along with a block. */
    const written = [...new Set(this.edits.filter(({ type, file }) => /^(patch|uses)$/.test(type) && CLASSES.test(file)).map((e) => e.file))]
    const more = [...this.edits.flatMap(({ takes }) => takes ?? []), ...written.flatMap((file) => (codes.has(file) ? takenIn(file, codes.get(file)) : []))]
    const keyOf = (file) => hash(JSON.stringify([this.disk(file), this.edits.filter((e) => e.file === file)]))
    const fresh = []
    /** Those of them that make no class may hand others on. */
    const drafted = new Map()
    const know = (file, code) => {
      const [its, other] = hasClasses(code) ? [codes, drafted] : [drafted, codes]
      other.delete(file)
      its.set(file, code)
    }
    for (const file of written) {
      const known = this.classed.get(file)
      if (known?.key === keyOf(file)) know(file, known.code)
      else fresh.push(file)
    }
    const meet = () => {
      this.selectors = new Selectors(this.root, codes, more, drafted, this.known.configs)
      knowTags(this.selectors)
    }
    meet()
    if (!fresh.length) return
    for (const file of fresh) {
      const code = this.codeWith(file)
      this.classed.set(file, { key: keyOf(file), code })
      know(file, code)
    }
    meet()
  }

  /** The code of a class with its drafts, or of a file that hands classes on. When it cannot be read, it is as it is on the disk. */
  codeWith(file) {
    const own = this.edits.filter((e) => e.file === file)
    if (own.some(({ rev }) => !rev)) return foldText(file, this.disk(file), own).code
    try {
      const mod = this.read(file)
      return unmarked(this.live(mod).code)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return this.disk(file)
    }
  }

  exists(rel) {
    return fs.existsSync(path.join(this.root, rel))
  }

  /** The files that belong to this one: in Angular a class and its template are two halves of one component. */
  besides(rel) {
    return this.selectors?.besides(rel) ?? []
  }

  /** Contents on disk; a file that so far lives only in drafts is empty. */
  disk(rel) {
    return textAt(path.join(this.root, rel))
  }

  /** A file on the disk as it is, letter for letter. Null when there is none. */
  raw(rel) {
    return this.exists(rel) ? fs.readFileSync(path.join(this.root, rel)) : null
  }

  /** The same with the drafts: a picture of theirs is the one that is going to be there. */
  bytes(rel) {
    const drafted = this.drawing(rel)
    return drafted ? this.assets.read(drafted) : this.raw(rel)
  }

  /** Whether somebody else has put another picture under the name of this one. The person may have said that theirs takes its place: `over` is what they have seen there. */
  isTaken(rel, { kept, over }) {
    const there = this.raw(rel)
    return there !== null && !isSame(there, kept) && digest(there) !== over
  }

  read(rel) {
    return this.parse(rel, this.disk(rel))
  }

  isModule(rel, codeOf) {
    return this.isSource(path.join(this.root, rel), codeOf)
  }

  /** Files that drafts add to the project. */
  created() {
    return [...new Set(this.edits.filter((e) => e.created).map((e) => e.file))].filter((file) => !this.exists(file))
  }

  /** The edit that brings a picture to this place, if there is one. The last one: a drawing may have been changed after it had come. */
  asset(file) {
    return this.edits.findLast((e) => e.type === 'asset' && e.file === file) ?? null
  }

  /** The picture that the drafts show under this name, by the name it is kept under: one that waits for them, or a drawing with other code in it. While the person chooses between two, it is the chosen one. */
  drawing(file) {
    const tried = !this.showOriginal && this.trial.get(file)?.kept
    if (tried) return tried
    const asset = this.asset(file)
    // There may be another one of this name on the disk: the page had it before, or somebody else has put it there.
    if (asset) return this.exists(file) && (this.showOriginal || this.isTaken(file, asset)) ? null : asset.kept
    if (this.showOriginal || !/\.svg$/i.test(file) || !this.edits.some((e) => e.file === file)) return null
    return this.assets.put(Buffer.from(this.text(file)), 'svg')
  }

  /** Whether there is such a file, on the disk or in the drafts. */
  holds(file) {
    return this.exists(file) || Boolean(this.drawing(file))
  }

  /** Files of the code, or of another folder, with such names. Those of the drafts too. */
  filesLike(test, dir = this.src) {
    const there = fs.existsSync(dir) ? (dir === this.src ? this.files() : [...walk(dir)]).map((file) => this.rel(file)) : []
    return [...new Set([...there, ...this.created().filter((file) => path.join(this.root, file).startsWith(dir + path.sep) && !this.asset(file))])].filter((file) => test.test(file))
  }

  /** Contents with drafts, for files that are not components. They may be put over what somebody else has made of the file. */
  text(rel, code = this.disk(rel)) {
    if (!this.exists(rel) && !this.edits.some((e) => e.file === rel)) return null
    return foldText(rel, code, this.showOriginal ? [] : this.edits.filter((e) => e.file === rel)).code
  }

  scan() {
    const mods = new Map()
    const broken = []
    const files = this.files()
    // With a file that has come or gone an import may lead elsewhere. What moves before the watcher is ready, it never tells about.
    const names = files.join('\n')
    this.meetClasses(files)
    this.unnamed = this.findUnnamed(files)
    if (names !== this.names) Object.assign(this, { names, resolved: new Map() })
    for (const file of files) {
      if (!this.isSource(file)) continue
      const rel = this.rel(file)
      try {
        mods.set(rel, this.read(rel))
      } catch (error) {
        broken.push({ file: rel, message: error.message })
      }
    }
    for (const rel of this.created()) if (this.isModule(rel)) mods.set(rel, this.read(rel))
    /** Components of Vue by their names: a tool or the app itself may make them known everywhere, and then no file imports them. */
    this.byName = grouped([...mods.values()].filter((mod) => langOf(mod) === 'vue'), (mod) => mod.sfc.name)
    return { mods, broken }
  }

  /** The component that a name means where nothing is imported under it. */
  async calledSo(name, mods, any = false) {
    if (this.known.names) {
      const names = this.known.names()
      // Nuxt loads a component later when its name begins so.
      const { file, imported } = names.get(name) ?? names.get(name.replace(/^Lazy(?=[A-Z])/, '')) ?? {}
      return this.exported(file, imported, mods, any)
    }
    const same = this.byName?.get(name) ?? []
    return same.length === 1 ? `${same[0].file}#${name}` : null
  }

  /** Edits of this file that still stand on its current code. */
  editsFor(mod) {
    return this.edits.filter((e) => e.file === mod.file && e.rev === mod.rev)
  }

  /** The module with its drafts, or the module itself when there are none. */
  live(mod) {
    const edits = this.editsFor(mod)
    return edits.length ? fold(mod, edits).draft : mod
  }

  /** The drafts, and what the person is trying on over them. */
  tried(mod) {
    const live = this.live(mod)
    const by = this.trial.get(mod.file)
    if (!by) return live
    if (mod.tried?.live !== live || mod.tried.by !== by) {
      mod.tried = { live, by, next: live }
      try {
        mod.tried.next = play(live, { type: 'patch', uid: 'trial', ...by })
      } catch (error) {
        if (!(error instanceof EditError)) throw error
      }
    }
    return mod.tried.next
  }

  /** What the page runs. */
  shown(mod) {
    return this.showOriginal ? mod : this.tried(mod)
  }

  /** The same for a file that is not a component. */
  shownText(rel) {
    return (!this.showOriginal && this.trial.get(rel)?.text) || this.text(rel)
  }

  /**
   * Shows on the page what a choice would make of it, in the places it is about and nowhere else. The drafts stay as they are.
   * @param {Map<string, { from: string | null, to: string | null }>} versions what a file would be with what is on the page now, and with what is chosen
   * @returns {Promise<{ files: string[], unseen: string[] }>} files that look different from now on, and those where the choice cannot be seen yet
   */
  async tryOn(versions) {
    const before = this.trial
    const plain = this.as(this.state())
    const trial = new Map()
    const unseen = []
    for (const [file, { from, to }] of versions) {
      if (from === to) continue
      if (isPicture(file)) {
        // A picture is one thing: it is the chosen one, or nothing that can be shown.
        if (!to) unseen.push(file)
        else if (!plain.bytes(file)?.equals(Buffer.from(to))) trial.set(file, { kept: this.assets.put(Buffer.from(to), path.extname(file).slice(1)) })
        continue
      }
      const mod = this.isModule(file) && this.exists(file) ? this.readOrNull(file) : null
      const page = mod ? output(mod, this.live(mod)) : this.isModule(file) ? null : this.text(file)
      const text = [page, from, to].includes(null) ? null : settle(file, { base: from, mine: page, theirs: to }, () => 'theirs').text
      if (text === page) continue
      if (text === null || (mod && !(await this.stands(file, page, text)))) unseen.push(file)
      else trial.set(file, mod ? { patch: patchOf(file, unmarked(this.live(mod).code), text) } : { text })
    }
    this.trial = trial
    const look = (all, file) => JSON.stringify(all.get(file))
    return { files: [...new Set([...before.keys(), ...trial.keys()])].filter((file) => look(before, file) !== look(trial, file)), unseen }
  }

  /** Whether code from another version would run here: all that it asks for has to be in the folder already. */
  async stands(file, before, after) {
    if (!isReadable(file, after)) return false
    const mods = new Map()
    const [was, is] = [before, after].map((code) => {
      const ast = parseSource(code, file)
      const own = topNames(ast)
      return { loose: freeNames(ast.program).filter((name) => !own.has(name)), imports: importsOf(ast) }
    })
    if (is.loose.some((name) => !was.loose.includes(name))) return false
    for (const { source, imported } of is.imports) {
      if (was.imports.some((i) => i.source === source && i.imported === imported)) continue
      const id = await this.resolve(source, path.join(this.root, file)).catch(() => null)
      if (!id || (!id.includes('/node_modules/') && imported !== '*' && !(await this.exported(this.rel(id.split('?')[0]), imported, mods, true)))) return false
    }
    return true
  }

  /** Edits that the code has no place for any more. What was made together with them waits too: half of a move would lose the block. */
  stale(mods = { get: (file) => this.readOrNull(file) }) {
    const stale = new Set()
    const halves = new Set()
    let found
    do {
      found = stale.size
      for (const file of new Set(this.edits.map((e) => e.file))) {
        const edits = this.edits.filter((e) => e.file === file && !halves.has(e))
        const picture = this.asset(file)
        if (picture) {
          if (this.isTaken(file, picture)) for (const e of edits) stale.add(e)
          continue
        }
        const mod = this.isModule(file) && mods.get(file)
        const mine = this.isModule(file) ? edits.filter((e) => e.rev === mod?.rev) : edits
        const { failed } = mod ? fold(mod, mine) : foldText(file, this.disk(file), mine)
        for (const e of edits) if (failed.has(e) || !mine.includes(e)) stale.add(e)
      }
      for (const e of goingWith(this.edits, [...stale])) if (!stale.has(e)) for (const set of [stale, halves]) set.add(e)
    } while (stale.size > found)
    return stale
  }

  /** Edits of a file that the person can decide about: the code has something else in their places by now. */
  waitingIn(file) {
    const picture = this.asset(file)
    if (picture) return { mod: null, waiting: this.isTaken(file, picture) ? this.edits.filter((e) => e.file === file) : [] }
    const isThere = this.exists(file)
    const mod = isThere && this.isModule(file) ? this.readOrNull(file) : null
    const isKnown = this.isModule(file) && (!isThere || mod)
    const own = derived(this.edits)
    // Those over a file that was only in the drafts stand on nothing: `sources` has an empty one for it.
    return { mod, waiting: isKnown ? this.edits.filter((e) => e.file === file && e.rev !== mod?.rev && !own.has(e) && (e.created ? isThere : this.sources[e.rev] !== undefined)) : [] }
  }

  /** Edits that the code has in it already, on a branch that they were sent to for one. */
  present(mods) {
    const older = this.edits.filter((e) => mods.has(e.file) && e.rev !== mods.get(e.file).rev && this.sources[e.rev])
    return new Set(older.filter((e) => this.carried(mods.get(e.file), e.rev).moot.has(e)))
  }

  /** Edits that were made together with these. */
  pairedWith(edits) {
    const pairs = new Set(edits.map((e) => e.pair).filter(Boolean))
    return this.edits.filter((e) => pairs.has(e.pair))
  }

  async resolveFile(source, file) {
    const { resolved } = this
    const key = `${source}\0${path.dirname(file)}`
    if (resolved.has(key)) return resolved.get(key)
    const find = (source) => this.resolve(source, path.join(this.root, file)).catch(() => null)
    // TypeScript has people write `./card.js` for card.ts, and not every tool goes along with that before it has read the file.
    const id = (await find(source)) ?? (/\.js$/.test(source) ? await find(source.replace(/js$/, 'ts')) : null)
    const found = id && !id.includes('/node_modules/') ? this.rel(id.split('?')[0]) : null
    // A file that is not there yet may appear later.
    if (id) resolved.set(key, found)
    return found
  }

  /** A file of the code with its drafts, also one that holds no markup. Null when it cannot be read: the page shows what is wrong with it. */
  readable(file) {
    try {
      return this.isModule(file) ? this.live(this.read(file)) : parseModule(file, this.text(file) ?? '')
    } catch {
      return null
    }
  }

  /** The code of a file as a tree, also when it holds no components. It is read again only when it says something else. */
  treeOf(file, mods) {
    if (mods.has(file)) return mods.get(file).ast
    const code = textAt(path.join(this.root, file))
    const kept = this.trees.get(file)
    if (kept?.code === code) return kept.ast
    let ast = null
    try {
      ast = parseSource(code, file)
    } catch {
      // The page shows what is wrong with it.
    }
    this.trees.set(file, { code, ast })
    return ast
  }

  /** What a component can be told, where the types of that are in other files. Null when its own file has them all. */
  async toldFrom(mod, component, treeOf) {
    const known = this.toldFar.get(mod.ast) ?? this.toldFar.set(mod.ast, new Map()).get(mod.ast)
    const kept = known.get(component.name)
    if (kept && [...kept.far].every(([file, ast]) => treeOf(file) === ast)) return kept.told
    const read = async (source, from) => {
      const file = await this.resolveFile(source, from)
      const ast = file && treeOf(file)
      return ast ? { file, ast } : null
    }
    const found = await typesFor(mod, propsType(component, typeTable(mod.ast)), read)
    const told = found && toldTo(component, found.types)
    known.set(component.name, { far: found?.far ?? new Map(), told })
    return told
  }

  /** What a file takes and gives, also when it holds no components. */
  moduleOf(file, mods) {
    const mod = mods.get(file)
    if (mod) return mod
    const read = () => fs.readFileSync(path.join(this.root, file), 'utf8')
    try {
      const code = read()
      const rev = hash(code)
      const known = this.others.get(file)
      if (known?.rev === rev) return known
      const ast = parseSource(code, file)
      // Hardly anybody asks for the tree, and of all the files of a big project it would take too much room.
      const next = { file, rev, imports: importsOf(ast), ...readExports(ast), get ast() { return parseSource(read(), file) } }
      this.others.set(file, next)
      return next
    } catch {
      return null
    }
  }

  /** The component behind an exported name, also when index files pass it on. */
  async exported(file, name, mods, any = false, depth = 0) {
    if (!file || depth > 5) return null
    const source = this.moduleOf(file, mods)
    if (!source) return null
    const local = source.exports.get(name)
    // The markup of a component of Angular may stand in a file of its own.
    const markup = local && this.selectors?.homeOf(file, local).split('#')[0]
    if (markup && markup !== file && mods.get(markup)) return `${markup}#${local}`
    if (local && (source.components?.has(local) || (any && !source.imports.some((i) => i.local === local)))) return `${file}#${local}`
    const passed = source.passed.get(name) ?? (local && source.imports.find((i) => i.local === local))
    if (passed) return this.exported(await this.resolveFile(passed.source, file), passed.imported, mods, any, depth + 1)
    for (const star of source.stars) {
      const key = await this.exported(await this.resolveFile(star, file), name, mods, any, depth + 1)
      if (key) return key
    }
    return null
  }

  /** Where a component may take the place of the app's pages. Null when that cannot be told, or the project says itself what goes around components. */
  async gate() {
    if (this.options.wrap || this.lang !== 'jsx') return null
    const entry = entryOf(this.disk(HEAD))?.file
    if (!entry) return null
    const seen = new Map()
    const mods = {
      get: (file) => {
        if (!seen.has(file)) seen.set(file, this.isModule(file) && this.exists(file) ? this.readOrNull(file) : null)
        return seen.get(file) ?? undefined
      },
    }
    // The same files give the same place.
    if (this.gated && [...this.gated.revs].every(([file, rev]) => mods.get(file)?.rev === rev) && this.gated.entry === entry) return this.gated.gate
    const gate = await findGate(entry, mods, (tag, mod) => this.componentKey(tag, mod, mods)).catch(() => null)
    this.gated = { entry, gate, revs: new Map([...seen].map(([file, mod]) => [file, mod?.rev])) }
    return gate
  }

  readOrNull(rel) {
    return this.parseOrNull(rel, this.disk(rel))
  }

  parseOrNull(rel, code) {
    try {
      return this.parse(rel, code)
    } catch {
      return null
    }
  }

  /** What a file has on the disk, by the name that it is going to have. Null when there is none. */
  diskFor(file, moved) {
    const now = moved?.was.get(file) ?? file
    if (!this.exists(now)) return null
    return moved ? codeAt(this.disk(now), now, file, moved) : this.disk(now)
  }

  /** Where the thing behind an import is made. Null when it is not in the project. */
  async keyOf({ source, imported }, file, mods) {
    return this.exported(await this.resolveFile(source, file), imported, mods, true)
  }

  /** Whether each component that calls a hook gets something of its own from it. A hook of a package is known only by its name. */
  async isOwn(hook, file, mods, depth = 0) {
    const i = this.moduleOf(file, mods)?.imports.find((x) => x.local === hook)
    const [home, name] = (i ? await this.keyOf(i, file, mods) : `${file}#${hook}`)?.split('#') ?? []
    const source = home && depth < 5 && this.moduleOf(home, mods)
    const fn = source && functionOf(source.ast, name)
    if (!fn) return OWN.test(i && i.imported !== 'default' ? i.imported : hook)
    const own = new Set()
    for (const inner of new Set(hooksIn(fn))) if (await this.isOwn(inner, home, mods, depth + 1)) own.add(inner)
    return handsOwn(fn, (inner) => own.has(inner))
  }

  /** Two components may have the same hook, but a state of one of them is not the state of the other. */
  async checkHooks(hooks, file, mods) {
    const own = []
    for (const { name, line } of hooks) if (await this.isOwn(line.match(/ = ([\w$]+)/)[1], file, mods)) own.push(name)
    if (own.length) throw new EditError('Блок связан с тем, что стоит рядом, и в другом месте он потерял бы эту связь.')
  }

  /** @param {boolean} [any] also names that are not functions, such as `const Dialog = Primitive.Root` */
  async componentKey(tag, mod, mods, any = false) {
    const name = tag.split('.')[0]
    if (!/^[A-Z]/.test(name)) return null
    if (langOf(mod) === 'angular' && mod.sfc.uses.has(name)) {
      const { file, name: own } = mod.sfc.uses.get(name)
      const key = file && this.selectors.homeOf(file, own)
      return key && mods.get(key.split('#')[0])?.components.has(own) ? key : null
    }
    const isOwn = !mod.sfc || !mod.imports.some((i) => i.local === name && !i.typeOnly)
    if ((isOwn && mod.components.has(name)) || (any && [...mod.exports.values()].includes(name) && !mod.imports.some((i) => i.local === name))) return `${mod.file}#${name}`
    const imported = mod.imports.find((i) => i.local === name)
    if (!imported) return langOf(mod) === 'vue' ? this.calledSo(name, mods, any) : null
    // `<Card.Root>` is what the file behind `import * as Card` calls "Root".
    const part = imported.imported === '*' ? tag.split('.')[1] : null
    return this.exported(await this.resolveFile(imported.source, mod.file), part ?? imported.imported, mods, any)
  }

  /** Load the drafts of a session. Returns the files whose preview changes. */
  load(session) {
    const files = this.edits.map((e) => e.file)
    this.edits = session?.edits ?? []
    this.sources = session?.sources ?? {}
    this.past = session?.past ?? []
    this.future = session?.future ?? []
    this.showOriginal = false
    files.push(...this.trial.keys())
    this.trial = new Map()
    return [...new Set([...files, ...this.edits.map((e) => e.file)])]
  }

  /** What a session keeps on disk. */
  state() {
    return { edits: this.edits, sources: this.sources, past: this.past, future: this.future }
  }

  /** Files that the edits change and that are not there: somebody has taken them away, or has called them otherwise. */
  lost() {
    const born = this.created()
    return [...new Set(this.edits.filter((e) => e.type !== 'asset').map((e) => e.file))].filter((file) => !born.includes(file) && !isCalledSo(this.root, file))
  }

  /**
   * What the edits need to know to go along with files that are called otherwise. Null when none of it is about them.
   * @param {Map<string, string>} names files by their old names
   * @returns {Promise<import('./renames.js').Moved | null>}
   */
  async moved(names) {
    const all = [this, ...this.past, ...this.future].flatMap(({ edits }) => edits)
    /** Where the name does not tell what is in a file, one that is not there under its new name yet is still what it has been. */
    const isAsBefore = (old, file) => path.extname(old) === path.extname(file) && this.isAmongCode(path.join(this.root, file)) && ![old, file].some((one) => this.isToldByName(one))
    // An edit of a component needs one, and a file that the edits make themselves is another one.
    const isAlike = (old, file) => this.isModule(old) === this.isModule(file) || isAsBefore(old, file)
    const known = new Map([...names].filter(([old, file]) => isAlike(old, file) && !this.edits.some((e) => e.file === file && e.created)))
    if (!known.size) return null
    const takes = (e) => [e, ...(e.needs ?? [])].flatMap(({ importPath, resolved = [] }) => [importPath, ...resolved]).filter(Boolean)
    return moves(known, await this.aliases(known, all.map((e) => [e.file, [...takes(e), ...takenBy(e.patch ?? ''), ...takenBy(this.sources[e.rev] ?? '')]])))
  }

  /**
   * Addresses that begin with a name for a folder, `@/ui/card`, and lead to files that are called otherwise, by what they are going to be.
   * @param {Map<string, string>} names files by their old names
   * @param {[string, string[]][]} takes files of the code and what they take from others
   */
  async aliases(names, takes) {
    const found = new Map()
    for (const [file, sources] of takes) for (const source of sources) {
      const next = !source.startsWith('.') && !found.has(source) && otherwise(source, names)
      if (next && ((await this.resolveFile(source, file)) === next.old || (await this.resolveFile(next.source, file)) === next.file)) found.set(source, next.source)
    }
    return found
  }

  /** The same project with the drafts of a session that is not open. */
  as({ edits, sources, past, future }) {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, { edits, sources: { ...sources }, past, future, showOriginal: false, trial: new Map() })
  }

  /** Follow files that changed on disk: move drafts along with the code they belong to. */
  follow(mods) {
    const own = derived(this.edits)
    for (const mod of mods.values()) {
      const revs = new Set(this.edits.filter((e) => e.file === mod.file && e.rev !== mod.rev && this.sources[e.rev] && !own.has(e)).map((e) => e.rev))
      for (const rev of revs) {
        const { next, moot } = this.carried(mod, rev)
        // What others go by has to be there for them, whoever has written it into the code or taken it out again.
        const needs = this.edits.filter((e) => e.file === mod.file && e.rev === rev && isNeed(e) && !fold(mod, [e]).failed.size)
        // What the code has already stays the way it was made: in another branch it may be needed again.
        const moved = new Map([...[...next].filter(([e, to]) => to && !moot.has(e)), ...needs.map((e) => [e, { ...e, rev: mod.rev }])])
        if (!moved.size) continue
        this.edits = instead(this.edits, moved, this.editsFor(mod).length > 0)
        this.sources[mod.rev] = mod.code
      }
    }
    const used = new Set([this.edits, ...this.past.map((p) => p.edits), ...this.future.map((p) => p.edits)].flat().map((e) => e.rev))
    this.sources = Object.fromEntries(Object.entries(this.sources).filter(([rev]) => used.has(rev)))
  }

  /**
   * What becomes of the edits when files get other contents, null for one that goes away. Nothing changes yet.
   * @param {Map<string, string | Buffer | null>} files pictures as they are, and the others as texts
   * @param {{ pick(key: string): string | undefined, isBack?(edit: object): boolean, nameOf?(file: string): string, moved?: import('./renames.js').Moved | null, isLook?: boolean, read?: typeof parseModule }} how what the person has said about a dispute,
   *   which edits come with the new contents and will be dropped, what the file is called in the repository, and which files have other names there: `files` go by these.
   *   `isLook` asks only for the disputes and the texts, and `read` may keep the versions of a file between two looks
   * @returns {{ disputes: object[], edits: object[], sources: Record<string, string>, texts: Map<string, string | Buffer | null>, refused: Set<object> }}
   *   `texts` are the files with the edits, and `refused` the edits that the person has let go
   */
  forecast(files, { pick, isBack = () => false, nameOf = (file) => file, moved = null, isLook = false, read = parseModule }) {
    const disputes = []
    const texts = new Map()
    const refused = new Set()
    const state = moved ? editsAt(this.state(), moved, hash) : this
    /** The same project with these edits: they tell what is in a file that is not there under this name yet. */
    const ahead = moved ? this.as(state) : this
    const sources = moved ? { ...state.sources } : {}
    const first = new Map(state.edits.map((e, i) => [e, this.edits[i]]))
    let { edits } = state
    const follows = derived(edits)
    for (const [file, there] of files) {
      const isModule = ahead.isModule(file)
      const isAsset = edits.some((e) => e.type === 'asset' && e.file === file)
      // The edits change a drawing by its code.
      const after = Buffer.isBuffer(there) && !isAsset ? there.toString() : there
      const before = this.diskFor(file, moved)
      const mod = isModule && before !== null ? this.parseOrNull(file, before) : null
      const all = edits.filter((e) => e.file === file && !follows.has(e) && (!isModule || e.rev === (mod?.rev ?? hash(''))))
      const [own, under] = [all.filter((e) => !isBack(e)), all.filter(isBack)]
      if (!own.length || after === before) continue
      // Somebody has left it half-written. The edits wait until it can be read again.
      if (isModule && after !== null && !isReadable(file, after, read)) {
        texts.set(file, after)
        continue
      }
      const done = isAsset ? this.hung(own, after, pick, nameOf(file)) : ahead.taken(file, { own, under, before, after }, pick, nameOf(file), { isLook, read })
      disputes.push(...done.disputes.map((d) => ({ ...d, file, texts: done.texts })))
      texts.set(file, done.text)
      if (isLook) continue
      for (const e of done.refused) refused.add(first.get(e))
      const rev = isModule && after !== null ? hash(after) : ''
      if (rev) sources[rev] = after
      // What the code has already is not an edit any more.
      edits = [...instead(edits, new Map([...done.next].map(([e, to]) => [e, done.moot.has(e) ? null : to]))), ...jointOf(file, rev, done)]
    }
    return { disputes, edits: isLook ? null : tidied(whole(edits, refused)), sources, texts, refused }
  }

  /**
   * Edits wait when the code has other things in their places. What there is to decide then, and what becomes of them. Nothing changes yet.
   * @param {{ pick?(key: string): string | undefined, nameOf?(file: string): string, isLook?: boolean, read?: typeof parseModule }} [how] as for `forecast`, and so is the answer
   */
  decide({ pick = () => undefined, nameOf = (file) => file, isLook = false, read = parseModule } = {}) {
    const next = this.as(this.state())
    const disputes = []
    const texts = new Map()
    const refused = new Set()
    for (const file of new Set(this.edits.map((e) => e.file))) {
      const { mod, waiting } = next.waitingIn(file)
      const revs = [...new Set(waiting.map((e) => e.rev))]
      for (const rev of revs) {
        // Those that stand on another version go over these.
        const how = { isLook: isLook && rev === revs.at(-1), read }
        const own = waiting.filter((e) => e.rev === rev)
        const [{ created }] = own
        const onto = mod ? next.editsFor(mod) : []
        const done = this.asset(file) ? this.hung(own, this.raw(file), pick, nameOf(file)) : mod && !created ? askIn(nameOf(file), pick, (ask) => next.carried(mod, rev, ask, how)) : this.taken(file, { own, under: [], before: created ? null : next.sources[rev], after: mod?.code ?? null }, pick, nameOf(file), how)
        disputes.push(...done.disputes.map((d) => ({ ...d, file, texts: done.texts })))
        texts.set(file, done.text)
        if (how.isLook) continue
        for (const e of done.refused) refused.add(e)
        // What the code has got in some other way stays the way it was made: in another branch it may be needed again.
        const moved = new Map([...done.next].filter(([e]) => done.refused.has(e) || !done.moot.has(e)).map(([e, to]) => [e, done.refused.has(e) ? null : to]))
        next.edits = [...instead(next.edits, moved, onto.length > 0), ...jointOf(file, mod?.rev ?? hash(''), done)]
        if (mod) next.sources[mod.rev] = mod.code
      }
    }
    return { disputes, edits: isLook ? null : whole(next.edits, refused), sources: next.sources, texts, refused }
  }

  /** The same for a picture that somebody else has brought another one for. */
  hung(own, there, pick, name) {
    const { kept } = own.at(-1)
    const mine = this.assets.has(kept) ? this.assets.read(kept) : null
    const texts = { base: null, mine: null, theirs: null }
    const nothing = { next: new Map(), moot: new Set(), refused: new Set(), disputes: [], texts }
    if (there === null || isSame(there, kept)) return { ...nothing, text: mine }
    const key = fileKey(name, undefined, there)
    const side = pick(key) ?? null
    return {
      ...nothing,
      next: new Map(side ? own.map((e) => [e, side === 'mine' ? { ...e, over: digest(there) } : null]) : []),
      refused: new Set(side === 'theirs' ? own : []),
      disputes: [{ key, kind: 'file', side, base: null, mine: null, theirs: null, bytes: { mine, theirs: there } }],
      text: side === 'mine' ? mine : there,
    }
  }

  /** The same for one file. */
  taken(file, { own, under, before, after }, pick, name, { isLook = false, read = parseModule } = {}) {
    const isModule = this.isModule(file)
    const isDrawing = isPicture(file)
    // The file is there on one side only, or both have made it, or it is a drawing: half of one and half of another make none.
    if ((before === null && !under.length) || after === null || isDrawing) {
      const was = isModule && read(file, before ?? '')
      const textWith = (edits) => (isModule ? output(was, fold(was, edits).draft) : foldText(file, before ?? '', edits).code)
      const texts = { base: before, mine: textWith([...under, ...own]), theirs: after }
      const nothing = { next: new Map(), moot: new Set(), refused: new Set(), texts, disputes: [] }
      if (texts.mine === after) return { ...nothing, next: new Map(own.map((e) => [e, null])), text: after }
      const both = isDrawing && before !== null && after !== null ? foldText(file, after, own) : null
      if (both?.failed.size === 0) return { ...nothing, text: both.code }
      const key = fileKey(name, after === null ? 'theirs' : undefined, after ?? before)
      const side = pick(key) ?? null
      const bytes = isDrawing && { bytes: { mine: Buffer.from(texts.mine), theirs: after === null ? null : Buffer.from(after) } }
      const done = { ...nothing, text: side === 'mine' ? texts.mine : after, disputes: [{ key, kind: 'file', side, ...(after === null && { by: 'theirs' }), base: null, mine: null, theirs: null, ...bytes }] }
      if (isLook || !side) return done
      if (side !== 'mine') return { ...done, next: new Map(own.map((e) => [e, null])), refused: new Set(own) }
      // Each of them stays what it was for the person, and goes over the version of the others.
      let code = after ?? ''
      own.forEach((e, i) => {
        const to = textWith([...under, ...own.slice(0, i + 1)])
        const { created, ...edit } = rewritten(e, file, code, to)
        done.next.set(e, to === code ? null : { ...edit, rev: isModule ? hash(after ?? '') : '', ...(after === null && !i && { created: true }) })
        code = to
      })
      return done
    }
    return askIn(name, pick, (ask) => carry(own, { file, before: before ?? '', after, under }, { isModule, rev: isModule ? hash(after) : '', parse: (code) => read(file, code), pick: ask, isLook }))
  }

  /** What becomes of the edits that stand on an older version of a file. Those that the new code disputes wait there. */
  carried(mod, rev, pick = null, { isLook = false, read = parseModule } = {}) {
    const own = derived(this.edits)
    const [old, onto] = [rev, mod.rev].map((one) => this.edits.filter((e) => e.file === mod.file && e.rev === one && !own.has(e)))
    const key = JSON.stringify([rev, old, onto])
    if (pick || mod.carried?.key !== key) {
      const parse = (code) => (code === mod.code ? mod : read(mod.file, code))
      const done = carry(old, { file: mod.file, before: this.sources[rev], after: mod.code, onto }, { isModule: true, rev: mod.rev, parse, pick: pick ?? (() => undefined), isLook })
      if (pick) return done
      mod.carried = { key, old, done }
    }
    // The same edits may be other objects by now.
    const { old: known, done } = mod.carried
    return { ...done, next: new Map(old.flatMap((e, i) => (done.next.has(known[i]) ? [[e, done.next.get(known[i])]] : []))), moot: new Set(old.filter((e, i) => done.moot.has(known[i]))) }
  }

  async model() {
    let { mods, broken } = this.scan()
    this.follow(mods)
    if (this.keepUses().length) ({ mods, broken } = this.scan())
    const lives = new Map([...mods].map(([file, mod]) => [file, this.tried(mod)]))
    const elements = {}
    const components = {}
    const treeOf = (file) => this.treeOf(file, lives)

    for (const mod of lives.values()) {
      const system = mod.file.startsWith(`${this.uiDir}/`)
      const names = new Map([...mod.exports].map(([given, local]) => [local, given]))
      for (const c of mod.components.values()) {
        const root = mod.elements.get(c.root)
        // What such a component of Angular says of its own tag is told with the rest of it.
        if (!this.isWhole(mod.file, c.name)) continue
        const by = this.selectors?.of(mod.file)
        const home = by ? lives.get(by.file) : null
        const [at, own] = home?.components.has(by.name) ? [home, home.components.get(by.name)] : [mod, c]
        const face = at.elements.get(own.root)
        const all = own.cva ? [{ local: own.cva, cva: at.cvas.get(own.cva) }] : at.sfc ? await this.looksBeside(at, lives) : []
        const told = (this.isTyped && (await this.toldFrom(mod, c, treeOf))) || c
        const looks = all.length ? looksOf(at, own, all) : null
        // One that has no variants says nothing of what the props may say.
        const cva = !looks ? withOptions(plainCva(own.looks ?? c.looks), told.options) : told.options && !Object.keys(looks.groups).length ? { ...told.options, base: plainCva(looks).base } : plainCva(looks)
        components[`${mod.file}#${c.name}`] = {
          key: `${mod.file}#${c.name}`,
          name: c.name, file: mod.file, line: c.line, system,
          exported: names.has(c.name),
          exportedAs: names.get(c.name),
          usages: [], cva,
          slot: !cva && face?.className ? plainSlot(face.className) : null,
          // The tag that it stands in has a look of its own, which nothing inside of it has.
          ...(face?.node.isHost && { host: face.id }),
          empty: !c.takesChildren || isVoid.has(root?.tag),
          takesClass: c.takesClass,
          takesChildren: c.takesChildren,
          props: told.props,
          ...(Object.keys(told.stubs ?? {}).length > 0 && { stubs: told.stubs }),
          ...(c.hands && { hands: c.hands }),
          ...(c.passes?.length > 0 && { passes: c.passes }),
          ...((c.hands || c.passes?.length > 0) && c.takes.length > 0 && { takes: c.takes }),
          ...(c.face && { face: c.face }),
          ...(c.page && { page: true }),
          ...(c.frame && { frame: true }),
        }
      }
      // What stands in no tag of a file may come to any of its components.
      for (const [name, asks] of classesAsked(mod).loose) {
        const all = await this.askedIn(mod, asks)
        for (const c of mod.components.values()) {
          const one = components[`${mod.file}#${c.name}`]
          if (one && [c.name, null].includes(name)) one.byName = [...new Set([...(one.byName ?? []), ...all])]
        }
      }
    }
    /** Names of components that need no import. */
    this.called = new Map()
    for (const [name, { file, imported }] of this.known.names?.() ?? []) {
      const key = await this.exported(file, imported, lives)
      if (key && !this.called.has(key)) this.called.set(key, name)
    }
    /** How the project itself imports each component. */
    this.importedAs = new Map()
    const dressed = []
    for (const mod of lives.values()) {
      for (const el of mod.elements.values()) {
        const info = await this.infoOf(el, mod, lives)
        elements[el.id] = info
        if (info.className && /^[A-Z]/.test(el.tag) && !info.icon && !mod.sfc && !mod.dart) dressed.push({ el, name: info.component?.split('#')[1] ?? el.tag.replaceAll('.', '') })
        if (info.component) {
          components[info.component]?.usages.push(el.id)
          const [local, part] = el.tag.split('.')
          const i = mod.imports.find((x) => x.local === local)
          if (i && !i.source.startsWith('.') && !this.importedAs.has(info.component)) this.importedAs.set(info.component, part ? { ...i, part } : i)
        }
      }
    }
    for (const [id, mark] of marksOf(this, dressed)) elements[id].mark = mark
    for (const c of Object.values(components)) {
      const looped = c.usages.some((id) => elements[id].loop)
      // Several ways may lead to a page, and it is one all the same.
      c.kind = c.system ? 'system' : !c.page && (c.usages.length > 1 || looped) ? 'reused' : 'single'
    }
    this.usages = new Map(Object.values(components).map(({ key, usages }) => [key, usages]))
    if (this.isTyped) await this.findStill(lives, elements, components)
    for (const el of Object.values(elements)) {
      const { cva, slot } = components[el.component] ?? {}
      if (el.props.asChild && !cva && !slot && LOOKLESS.test(el.tag)) el.bare = true
    }
    const theme = this.theme()
    await this.meetPaints(lives)
    const colors = this.colors()
    const stale = this.stale(mods)
    const present = this.present(mods)
    const waiting = [...new Set([...stale].map((e) => e.file))].flatMap((file) => this.waitingIn(file).waiting)
    const waits = new Set([...waiting, ...this.pairedWith(waiting)].filter((e) => stale.has(e) && !present.has(e)))
    const behind = this.behind()
    // Ready to put on a page. Pages and one-off sections are no building blocks.
    this.buttons = Object.values(components).filter((c) => c.system && c.exported && this.kindOf(c.name) === 'Button').map((c) => c.key)
    return {
      insertable: this.insertableIn(lives, components),
      root: path.basename(this.root),
      elements, components, broken,
      custom: findHandWritten(elements, components, (file, component) => this.canHold(file, component), (name) => this.kindOf(name)),
      strays: findStrays(elements, components, Object.keys(colors)),
      colors: this.paints?.offered ?? Object.keys(colors),
      colorValues: colors,
      skin: this.skin(),
      about: aboutOf(this),
      theme,
      icons: setsOf(mods.values()).filter((source) => !isLetters(source) || familyIn(path.join(this.root, path.dirname(this.iconsIn(source))), source)),
      showOriginal: this.showOriginal,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      edits: this.edits.map((e) => {
        const rest = behind.find((p) => p.own.some((o) => o.uid === e.uid))
        const left = rest && [...new Set(rest.left.map(({ locale }) => (rest.own.some((o) => o.locale === locale) ? 'другие числа' : locale)))]
        return { ...e, stale: stale.has(e), ...(present.has(e) && { present: true }), ...(waits.has(e) && { waits: true }), ...(left && { left }) }
      }),
    }
  }

  /** Marks the building blocks that a sample can be made of, though they are not of the design system. */
  async findStill(mods, elements, components) {
    const made = (key) => mods.get(components[key].file).components.get(components[key].name)
    const blocks = grouped(await Promise.all(Object.values(elements).filter((el) => el.owner && /^[A-Z]/.test(el.tag)).map(async ({ tag, component, owner, file }) => {
      const [name] = tag.split('.')
      const from = !component && mods.get(file).imports.find((i) => i.local === name)
      // What a library has only draws, and so does what the component is told to draw something with.
      const isLost = !component && Boolean(from ? await this.resolveFile(from.source, file) : !madeBy(made(owner).fn).has(name))
      return { tag, component, owner, isLost }
    })), ({ owner }) => owner)
    const isStill = stillness(components, (key) => made(key).hooks, (key) => blocks.get(key) ?? [])
    for (const c of Object.values(components)) if (c.kind === 'reused' && c.exported && isStill(c.key)) c.still = true
  }

  /** What the editor is told about an element. */
  async infoOf(el, mod, mods) {
    const { node, mark, listNode, unitNode, whole, slot, direct, className, ...info } = el
    info.component = await this.componentKey(el.tag, mod, mods)
    info.icon = iconOf(mod, el.tag)?.source
    info.chart = chartOf(mod, el.tag)
    // A drawing that another one can take the place of.
    info.drawing = ['code', 'file'].includes(kindOf(mod, el)) || undefined
    if (takesOne(mod, el)) info.single = true
    if (this.known.native) {
      if (isPhoto(mod, el.tag)) info.picture = true
      if (await this.scrolls(el.tag, mod, mods)) info.scrolls = true
      if (isHolder(mod, el.tag)) Object.assign(info, { takes: true }, !info.scrolls && { lays: true })
      info.settings = settingsFor(mod, el.tag)
      const tells = this.theme().mute || !el.dynamic.includes('style') ? [] : linesTold(mod, el)
      if (tells.length) info.tells = tells
    }
    info.owner = el.owner ? `${mod.file}#${el.owner}` : null
    info.className = className && plainSlot(className)
    const asks = classesAsked(mod).blocks.get(el.id)
    if (asks) info.byName = await this.askedIn(mod, asks)
    const inline = saidInTag(mod, el)
    if (inline !== undefined) info.inline = inline
    info.line = lineOnDisk(el)
    return info
  }

  /** Whether a tag of an app on React Native scrolls: one of a library, or a component that begins with such a one. */
  async scrolls(tag, mod, mods, seen = new Set()) {
    if (isScroll(mod, tag)) return true
    const key = await this.componentKey(tag, mod, mods)
    if (!key || seen.has(key)) return false
    const [file, name] = key.split('#')
    const home = mods.get(file)
    const start = home?.elements.get(home.components.get(name)?.root)
    return Boolean(start) && this.scrolls(start.tag, home, mods, seen.add(key))
  }

  /** Classes that the code asks for by the names of their sheets, `src/card.module.css#title`. The star stands for any of them: only the running page knows which. */
  async askedIn(mod, asks) {
    const found = []
    for (const { source, name, isMaybe } of asks) {
      const file = source.startsWith('?') ? mod.file : await this.resolveFile(source, mod.file)
      if (file) found.push(`${file}#${name ?? '*'}${isMaybe ? '?' : ''}`)
    }
    return found
  }

  /** Components that can be put on a page as they are. Pages and one-off sections are no building blocks. */
  insertableIn(lives, components) {
    return [...lives.values()].flatMap((mod) =>
      [...new Set(mod.exports.values())].flatMap((name) => {
        const key = `${mod.file}#${name}`
        const system = mod.file.startsWith(`${this.uiDir}/`)
        if (this.known.native && !isOnPhones(key, lives)) return []
        if (!system && !(components[key]?.kind === 'reused' && mod.components.get(name)?.plain)) return []
        const family = this.familyOf(mod, lives)
        const made = template(name, family, this.buttonFor(mod.file, lives), langOf(mod))
        return made ? [{ key, name, system, uses: made.parts.reduce((n, p) => n + (components[`${family.home?.get(p) ?? mod.file}#${p}`]?.usages.length ?? 0), 0) }] : []
      })
    )
  }

  /** The looks that a file of one component takes from others: they often stand in one beside it. */
  async looksBeside(mod, mods) {
    const all = []
    for (const i of mod.imports) {
      if (i.typeOnly || !this.unnamed.size) continue
      const [file, name] = (await this.keyOf(i, mod.file, mods))?.split('#') ?? []
      const cva = mods.get(file)?.cvas.get(name)
      if (cva) all.push({ local: i.local, cva })
    }
    return all
  }

  /** Parts that only work together stand in one file in React, and in one folder in Vue and Svelte. `home` tells where each of them is. A folder may be that of a page as well, and what else is in it then stands by itself. */
  familyOf(mod, mods) {
    if (!mod.sfc) return mod
    const dir = path.posix.dirname(mod.file)
    if (langOf(mod) === 'angular') return this.partsOf(mod, mods, dir)
    const all = [...mods.values()].filter((o) => o.sfc && path.posix.dirname(o.file) === dir)
    const root = all.find((o) => o.sfc.name.toLowerCase() === path.posix.basename(dir).replace(/-/g, '').toLowerCase())?.sfc.name
    const parts = root && mod.sfc.name.startsWith(root) ? all.filter((o) => o.sfc.name.startsWith(root)) : [mod]
    return { ...mod, exports: new Map(parts.map((o) => [o.sfc.name, o.sfc.name])), components: new Map(parts.map((o) => [o.sfc.name, o.components.get(o.sfc.name)])), home: new Map(parts.map((o) => [o.sfc.name, o.file])) }
  }

  /** In Angular the parts of a component stand in one file, or each of them has one in the same folder. */
  partsOf(mod, mods, dir) {
    if (mod.components.size > 1) return mod
    const all = [...mods.values()].filter((o) => langOf(o) === 'angular' && path.posix.dirname(o.file) === dir).flatMap((o) => [...o.exports.values()].filter((name) => o.components.has(name) && this.isWhole(o.file, name)).map((name) => ({ name, component: o.components.get(name), file: o.file, mod: o })))
    // Those of a kit may lie deeper: `card/src/lib/hlm-card.ts`.
    const folder = dir.split('/').findLast((one) => !/^(src|lib)$/.test(one))?.replace(/\W/g, '').toLowerCase() || '/'
    const made = (test) => all.find(({ name }) => test(plainName(name).toLowerCase()))
    const root = made((name) => name.endsWith(folder))
    const isOf = ({ name }) => plainName(name).startsWith(plainName(root.name))
    const parts = root && all.some((one) => one.file === mod.file && isOf(one)) ? all.filter(isOf) : all.filter(({ file }) => file === mod.file)
    // What opens a menu may be no component at all, and what is in the menu does nothing without it.
    const isPart = !root && mod.file.startsWith(`${this.uiDir}/`) && Boolean(made((name) => name.startsWith(folder)))
    return { ...mod, isPart, exports: new Map(parts.map(({ name }) => [name, name])), components: new Map(parts.map(({ name, component }) => [name, component])), elements: new Map(parts.flatMap((o) => [...o.mod.elements])), home: new Map(parts.map(({ name, file }) => [name, file])) }
  }
  /** Whether all of a component of Angular is in a file. One with its template elsewhere is there only as far as its own tag goes. */
  isWhole(file, name) {
    return !this.selectors || this.selectors.homeOf(file, name) === `${file}#${name}`
  }

  /** Where a file is among the code. The folders above that are called what the people who made them like. */
  within(file) {
    const at = posix(path.relative(this.src, path.join(this.root, file)))
    return at.startsWith('../') ? file : at
  }
  /** Whether somebody else has made a file: their next version takes the place of all that is changed in it. */
  isBrought(file) {
    return BROUGHT.test(this.within(file))
  }
  /** The stylesheets for all of the site that a new rule can be written into, the main one first. */
  commonSheets() {
    const main = this.cssFile()
    // One that begins with a line is a part of others, and braces are not what every kind of Sass is written with.
    const named = () => this.filesLike(/(?<!\.module)\.(css|scss|less)$/).filter((file) => !path.basename(file).startsWith('_'))
    const all = (this.known.sheets?.() ?? named()).toSorted((a, b) => Number(COMMON.test(b)) - Number(COMMON.test(a)))
    return [...new Set([...(main ? [this.rel(main)] : []), ...all])].filter((file) => /\.(css|scss|less)$/.test(file) && !this.isBrought(file) && !/(^|\/)plugins\//i.test(this.within(file)))
  }

  cssFile() {
    if (this.options.css) return path.join(this.root, this.options.css)
    return this.files().find((file) => isSheet(file) && tailwindIn(textAt(file), this.root)) ?? null
  }

  hasTailwind() {
    return Boolean(this.cssFile() || this.known.tailwind?.())
  }
  /** Whether a class does nothing where no sheet of Tailwind has been found, as far as the packages, the settings and the code tell. */
  isMute() {
    const packages = textAt(path.join(this.root, 'package.json'))
    if (this.muted?.packages !== packages) this.muted = { packages, is: isMute(this.root, () => this.files()) }
    return this.muted.is
  }

  /** The steps of spacing, text and the rest that this project has. */
  theme() {
    const file = this.cssFile()
    const css = file ? readCss(file) : ''
    const on = this.hasTailwind()
    const mute = !on && this.isMute()
    if (this.steps?.css !== css || this.steps.value.on !== on || this.steps.value.mute !== mute) {
      const found = themeOf(this.root, css, this.homes)
      // An app is made for phones: what is changed on a narrow screen is its look, and not that of narrow screens alone.
      const value = { ...(on ? found : withUsual(found)), on, mute, ...(this.known.native && { native: true, max: false }) }
      knowSteps(value)
      // With other names of steps a class may mean something else.
      seen.clear()
      this.steps = { css, value }
    }
    return this.steps.value
  }

  /** Finds the colours that an app on React Native has names for, as its code is now. With Tailwind its styles say them, as those of a site do. */
  async meetPaints(lives) {
    const isNamed = this.known.native && this.theme().mute
    this.paints = isNamed ? await colorsOf(this, lives ?? new Map([...this.scan().mods].map(([file, mod]) => [file, this.tried(mod)]))) : null
  }
  /** Colour tokens by name, with the value CSS knows them by. */
  colors() {
    if (this.options.colors) return Object.fromEntries(this.options.colors.map((c) => [c, this.palette[c] ?? `var(--${c})`]))
    const css = this.cssFile()
    const found = css ? [...readCss(css).matchAll(/--color-([a-z][\w-]*)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]) : []
    if (found.length) return Object.fromEntries(found)
    if (this.paints) return this.paints.values()
    return this.theme().mute ? colorsNamed(this.stylesForAll(), (file) => this.disk(file)) : this.palette
  }

  /** Those of these files that say something. One is looked through again only when it is another file. */
  thatSay(files, says, key = '') {
    return files.filter((file) => {
      const { mtimeMs, size } = fs.statSync(path.join(this.root, file), { throwIfNoEntry: false }) ?? {}
      const stamp = `${mtimeMs} ${size} ${key}`
      if (this.looked.get(file)?.stamp !== stamp) this.looked.set(file, { stamp, says: says(file, this.disk(file)) })
      return this.looked.get(file).says
    })
  }
  /** The files that say in CSS how all of the site looks. The names in a CSS module are only there for its own blocks. */
  stylesForAll() {
    return [...this.filesLike(STYLES).filter((file) => !/\.module\.\w+$/.test(file)), ...this.thatSay(this.filesLike(/\.(vue|svelte|astro)$/), saysForAll)]
  }

  /** The colours of the whole site in each of its themes, and where the code says so. */
  skin() {
    if (this.paints) return this.paints.skin()
    const colors = this.colors()
    const main = this.cssFile()
    const says = saysColors(colors)
    const homes = this.thatSay(this.filesLike(CODE), (_, code) => says(code), Object.values(colors).join())
    // The colours that a theme points at may stand in a file of their own.
    const near = homes.flatMap((file) => [...this.disk(file).matchAll(/\bfrom\s+["'](\.{1,2}\/[^"']+)["']/g)].flatMap(([, to]) => {
      const name = posix(path.join(path.dirname(file), to))
      return ['', '.ts', '.js', '.tsx', '.jsx', '/index.ts', '/index.js'].map((end) => name + end).find((one) => CODE.test(one) && this.exists(one)) ?? []
    }))
    const files = [...new Set([...(main ? [this.rel(main)] : []), ...this.stylesForAll(), ...homes, ...near])]
    const read = (text) => readSkin(colors, { files, text, stock: stockOf(this.root) })
    const old = read((file) => this.disk(file))
    if (this.showOriginal || !this.edits.some((e) => files.includes(e.file))) return old
    const drafted = new Map(this.drafted().map(({ file, code }) => [file, code]))
    return besideOld(read((file) => drafted.get(file) ?? this.disk(file)), old)
  }

  /** What has to be known before the first edit is played: Tailwind 3 keeps its colours in a config file, and a size of text may have a name of its own. */
  async loadPalette() {
    this.palette = await tailwindColors(this.homes).catch(() => ({}))
    this.theme()
  }

  /** Classes the page may need before they exist in any file on disk. */
  draftClasses() {
    const out = new Set()
    const { mods } = this.scan()
    for (const mod of mods.values()) {
      const live = this.tried(mod)
      const slots = looksIn(live).flatMap(({ base, groups }) => [base, ...Object.values(groups).flatMap(Object.values)])
      const needed = new Set(slots.flatMap((slot) => tokens(slot?.classes ?? '')))
      if (live !== mod) {
        // Only what the file on disk does not have: otherwise a changed word would rebuild all the CSS.
        const known = new Set(mod.code.match(/[^\s"'`]+/g))
        const fresh = [...needed, ...[...live.elements.values()].flatMap((el) => everyClass(el.className))].filter((cls) => !known.has(cls))
        for (const cls of fresh) out.add(cls), needed.add(cls)
      }
      // The component stage shows the hover state without a mouse, so it needs these unprefixed.
      for (const cls of needed) {
        const { mod: condition } = splitClass(cls)
        if (/(^|:)hover$/.test(condition)) out.add(cls.slice(condition.length + 1))
      }
    }
    return [...out]
  }

  /**
   * Add an edit to the drafts, or update the one it continues. Edits that change nothing vanish.
   * @returns {Promise<{ files: string[], select: string | null, shared?: { uses: number, was: string | null } }>} `shared` when more than one place has changed
   */
  async stage(input, along) {
    if (input.type === 'locale') return this.stagePhrase(input)
    if (input.type === 'literal') return this.stageLiteral(input)
    if (input.type === 'list') return this.stageList(input)
    if (input.type === 'paint') return this.stagePaint(input)
    if (input.type === 'icon' && !input.id && !this.isModule(input.file)) return this.stageIcon(input)
    if (input.type === 'token') return this.meetPaints().then(() => this.stageToken(input))
    if (input.type === 'head') return stageAbout(this, input)
    if (input.type === 'piece') return stagePiece(this, input)
    if (input.type === 'pieces') return stagePieces(this, input)
    if (input.type === 'picture' && !input.code) return this.images().replace(input)
    if (isAdding(input)) return this.images().add(input)
    const { mods } = this.scan()
    const place = input.place && addressOf(input.place)
    const address = input.id ?? input.target ?? input.cva ?? place
    // An icon or a picture that stands in the data of a file has no address but the file.
    const mod = mods.get(address ? fileOf(address) : input.file)
    if (!mod) throw new EditError('Файл не найден в проекте.')
    this.writable(mod.file)
    this.follow(new Map([[mod.file, mod]]))
    const live = this.live(mod)
    input = withAround(live, input)
    if (input.type === 'move' && fileOf(place) !== mod.file) return this.carry(input, mod, mods, along)
    const edit = { ...input, uid: newId(), file: mod.file, rev: mod.rev, ...(input.type === 'class' && { was: classesOf(live, input) }), ...(along?.size && { along: [...along] }) }
    await this.prepare(edit, live, mods)
    const played = play(live, edit)
    if (langOf(live) === 'svelte' && /^(insert|move|wrap|replace)$/.test(edit.type)) {
      const tags = misplacedIn(played.code)
      if (tags && !misplacedIn(live.code)) throw new EditError(`Блок <${tags[0]}> внутрь <${tags[1]}> не положить: браузер его оттуда вынесет, и Svelte с такой страницей не соберётся.`)
    }
    if (edit.type === 'move') await this.checkHooks(reach(live, live.elements.get(edit.id).whole, live, edit.place, { along }).hooks, mod.file, mods)

    const mine = this.editsFor(mod)
    const before = fold(mod, mine)
    const at = this.continued(edit, mine)
    let next = [...mine, edit]
    if (edit.type === 'class' && edit.alone !== undefined && at >= 0 && mine[at].alone === undefined) {
      // A moment ago it was made for all states of the block, and now it is for one.
      const rest = Object.entries(mine[at].changes).filter(([key]) => !(key in edit.changes))
      next = mine.toSpliced(at, 1, ...(rest.length ? [{ ...mine[at], changes: Object.fromEntries(rest) }] : []), { ...edit, was: edit.alone })
      // A name that is known to all already may be so only for the time that another copy is there, and a class may be taken only for the sake of another place.
    } else if (played.code === live.code && !isNeed(edit)) next = mine
    else if (at >= 0) {
      const old = mine[at]
      const joined = { ...old, ...edit, uid: old.uid, v: (old.v ?? 0) + 1 }
      if (edit.type === 'class') Object.assign(joined, { changes: { ...old.changes, ...edit.changes }, was: old.was })
      if (['text', 'picture', 'icon'].includes(edit.type)) joined.was = old.was
      const without = mine.filter((e) => e !== old)
      const merged = mine.with(at, joined)
      const { code } = fold(mod, merged).draft
      // With a neighbour gone in between, another text may stand in the same place.
      if (edit.type !== 'text' || code === played.code) next = fold(mod, without).draft.code === code ? without : merged
    }
    const after = fold(mod, next)
    if (after.failed.size > before.failed.size) throw new EditError('Правка не сочетается с предыдущими.')

    this.sources[mod.rev] = mod.code
    this.edits = [...this.edits.filter((e) => !mine.includes(e)), ...next]
    this.settle(mod.file)
    if (edit.type === 'variant') return { files: [mod.file, ...(await this.sayElsewhere(edit, live, mods))], select: null }
    const born = bornId(mod.file, edit.uid)
    // What a block has left behind in its old place is not what the person has in hand.
    const isNew = !/^(move|remove)$/.test(edit.type) && after.draft.elements.has(born)
    const uses = edit.type === 'class' ? restyled(live, after.draft) : 0
    return { files: [mod.file], select: isNew ? born : null, ...(uses > 1 && { shared: { uses, was: null } }) }
  }

  /**
   * The type of a component may name each of its looks, `tone: 'plain' | 'bold'`, and stand in another file than they do, or be taken by it from a third one. A new look is said there too.
   * @returns {Promise<string[]>} those files
   */
  async sayElsewhere({ uid, cva: id, group, name }, live, mods) {
    const [home, own] = id.split('#')
    const { groups } = [...live.cvas.values()].find((one) => one.id === id)
    const read = (file) => {
      try {
        return parseModule(file, this.current(file))
      } catch {
        return null
      }
    }
    /** Files with the names that the looks have in them, and the types that others take from there. */
    const found = new Map([[home, { also: [] }]])
    for (const file of this.files().map((one) => this.rel(one)).filter((one) => this.disk(one)?.includes(own))) {
      const mod = read(file)
      const names = file === home ? [own] : []
      for (const i of mod && file !== home ? mod.imports : []) if ((await this.keyOf(i, file, mods)) === id) names.push(i.local)
      for (const local of names) {
        found.set(file, { also: [], ...found.get(file), local })
        for (const type of typesAsked(mod, { name: local }, group)) {
          const i = mod.imports.find((one) => one.local === type)
          const [there, called] = (i && (await this.keyOf(i, file, mods)))?.split('#') ?? []
          if (there) found.set(there, { ...found.get(there), also: [...(found.get(there)?.also ?? []), called] })
        }
      }
    }
    const changes = [...found].flatMap(([file, { local, also }]) => {
      // In the file with the looks themselves its own types have the new one already.
      const mod = file === home && !also.length ? null : read(file)
      const places = mod ? namedIn(mod, { name: local ?? own, groups }, group, also).filter((all) => !all.some((one) => one.literal.value === name)).map((all) => oneMore(mod.code, all, name)) : []
      const after = places.sort((a, b) => b.at - a.at).reduce((code, { at, text }) => code.slice(0, at) + text + code.slice(at), mod?.code)
      return places.length ? [{ file, before: mod.code, after }] : []
    })
    if (!changes.length) return []
    const pair = newId()
    const { files } = this.stagePatches(changes, pair, name)
    this.edits = this.edits.map((e) => (e.uid === uid ? { ...e, pair } : e.pair === pair ? { ...e, quiet: true } : e))
    return files
  }

  /** Edits that leave a file as it was vanish. A block that came through several files does so only when all of them are. */
  settle(file) {
    const files = new Set([file])
    for (const one of files) for (const e of this.pairedWith(this.edits.filter((e) => e.file === one))) files.add(e.file)
    const kept = []
    for (const one of files) {
      // A picture is there for the code that shows it.
      if (this.asset(one)) continue
      const mod = this.isModule(one) && this.readOrNull(one)
      if (!mod) return
      const { draft, failed } = fold(mod, this.editsFor(mod))
      if (output(mod, draft) !== mod.code) return
      kept.push(...this.edits.filter((e) => e.file === one && (e.rev !== mod.rev || failed.has(e))))
    }
    this.edits = this.edits.filter((e) => !files.has(e.file) || kept.includes(e))
  }

  /**
   * A picture comes to the project with the code that shows it: both stand or fall together. It is not told of on its own, unless it
   * has a `name`, and one that is shown twice comes with each of the two.
   */
  bring({ file, kept, pair, name }) {
    this.edits = [...this.edits, { type: 'asset', uid: newId(), pair, file, rev: '', kept, created: true, ...(name ? { name } : { quiet: true }) }]
  }

  /** Takes an edit out together with its pair. */
  drop(edit) {
    const gone = [edit, ...goingWith(this.edits, [edit])]
    this.edits = this.edits.filter((e) => !gone.includes(e))
  }

  /** Pictures that no edit needs any more go. */
  tidy() {
    this.edits = tidied(this.edits)
  }

  /** What finds the pictures of this project and puts others there. */
  images() {
    return new Images(this)
  }

  /** Whether another picture can take the place of one on the page, and where the code names it. */
  findImage(asked) {
    return placesFor(this, asked)
  }

  /** Whether this is a set of icons that the code takes some from. The page may name any package, and only such ones are looked into. */
  hasSet(source) {
    return isSet(source) && this.iconsIn(source) !== null
  }
  /** A file that takes icons from this package. */
  iconsIn(source) {
    return [...this.scan().mods.values()].find((mod) => mod.imports.some((i) => fromSet(i)?.source === source))?.file ?? null
  }
  /** The file that an icon is to come from, where the code takes them from its set one by one. Null for the set as a whole. */
  iconApart(mod, { source, name, id }) {
    // A family of letters comes in the same way as the code beside has it.
    if (isLetters(source)) return [mod, ...this.scan().mods.values()].flatMap(({ imports }) => imports.map(fromSet)).find((icon) => icon?.source === source)?.apart ?? null
    if (!hasFiles(source)) return null
    const all = ({ imports }) => imports.map(fromSet).filter((icon) => icon?.source === source)
    const here = id ? iconOf(mod, mod.elements.get(id)?.tag ?? '') : null
    const near = here?.source === source ? [here] : all(mod)
    return apartIn(path.join(this.root, path.dirname(mod.file)), source, name, near.length ? near : [...this.scan().mods.values()].flatMap(all))
  }

  /** The icon that a tag of the code is. Null for any other tag. */
  iconAt(id) {
    const { live, element } = this.find(id)
    return element ? iconIn(live, element) : null
  }

  /** Where the code says which icon this is. */
  async findIcon(asked) {
    return { places: await findIcon(this, asked) }
  }

  /** Edits that were made as one, in their order. */
  async stageAll(edits) {
    const files = new Set()
    let select = null
    let shared = null
    /** A block that has gone to another file has another address there, and the next ones may stand after it. */
    const born = new Map()
    const moved = edits.filter((edit) => edit.type === 'move')
    const along = this.alongWith(moved.map(({ id }) => id))
    if (along.size) this.checkNames(moved, along)
    for (const edit of edits) {
      const at = edit.place && born.get(addressOf(edit.place))
      const done = await this.stage(at ? { ...edit, place: { [Object.keys(edit.place)[0]]: at } } : edit, edit.type === 'move' ? along : undefined)
      if (edit.type === 'move' && done.select) born.set(edit.id, done.select)
      for (const file of done.files) files.add(file)
      select = done.select ?? select
      shared = done.shared ?? shared
    }
    return { files: [...files], select, shared }
  }

  /** The names that several blocks of one file know each other by, and go together with. Only Angular has such. */
  alongWith(ids) {
    const { mods } = this.lang === 'angular' && ids.length > 1 ? this.scan() : {}
    const mod = mods?.get(fileOf(ids[0]))
    return mod && ids.every((id) => fileOf(id) === mod.file) ? alongWith(this.live(mod), ids) : new Set()
  }

  /** Refuses to move blocks that know each other by a name to where something else goes by it. */
  checkNames(moved, names) {
    const { mods } = this.scan()
    const [{ place }] = moved
    const [from, to] = [moved[0].id, addressOf(place)].map((id) => mods.get(fileOf(id)))
    const there = to && this.live(to)
    if (!there?.elements.has(addressOf(place))) return
    const gone = from === to ? moved.flatMap(({ id }) => there.elements.get(id)?.whole ?? []) : []
    const [taken] = namesTogether(there, place, names, gone).keys()
    if (taken) throw new EditError(`Эти блоки знают друг друга по имени ${taken}, а на новом месте так называется другое. Попросите Claude в чате.`)
  }

  /** Move a block to another file: gone from one, born in the other, together with what it imports. */
  async carry(input, mod, mods, along) {
    const live = this.live(mod)
    const { shares = [], ...ready } = await this.packed(live, input.id, input.place, mods, { along })
    checkGuards(live, live.elements.get(input.id), this.live(mods.get(fileOf(addressOf(input.place)))), input.place)
    const { whole } = movable(live, input.id)
    const pair = newId()
    const shared = await this.share(mod.file, shares, pair)
    // What is changed in it here later has not gone there, so it has to stay then.
    const was = sourceOf(live, whole)
    const gone = await this.stage({ type: 'remove', id: input.id, name: input.name, pair, was, to: fileOf(addressOf(input.place)) })
    const born = await this.stage({ type: 'insert', place: input.place, ...ready, name: input.name, pair, from: mod.file }, along)
    return { files: [...new Set([...shared, ...gone.files, ...born.files])], select: born.select }
  }

  /** Makes names of a file known to all others, for a block that goes to one of them. */
  async share(file, names, pair) {
    return names.length ? (await this.stage({ type: 'share', file, names, name: names.join(', '), pair, quiet: true })).files : []
  }

  /**
   * The source of a block for a place somewhere else, with everything it needs there. `live` is its module, now or as it was when the block was copied.
   * With `bare` the condition it is shown on stays behind.
   */
  async packed(live, id, place, mods, { helps, along, bare = false } = {}) {
    const element = present(live, id)
    const node = (!bare && element.whole) || element.node
    const target = fileOf(addressOf(place))
    const home = mods.get(target)
    if (!home) throw new EditError('Файл не найден в проекте.')
    const there = this.live(home)
    const goal = there.elements.get(addressOf(place))
    if (!goal) throw missing(addressOf(place))
    if (langOf(live) !== langOf(there)) throw new EditError('Эти файлы написаны по-разному, и блок из одного в другом не заработает.')
    const { uses, hooks } = reach(live, node, there, place, { along })
    await this.checkHooks(hooks, live.file, mods)
    if (doesAnswer(node) && this.known.still?.(target)) throw new EditError('Этот блок отвечает на действия человека, а на новом месте страницу собирает только сервер, и там он работать не будет. Перенести его сможет Claude: он сделает для него отдельный файл.')
    const needs = []
    /** What only its own file knows so far. */
    const shares = []
    const isAngular = langOf(live) === 'angular'
    await this.checkEnd(await this.keysIn(live, mods, within(node)), `${target}#${goal.owner}`, mods)
    // A template names no files, and what its class has to take is told to that.
    for (const [name, typeOnly] of isAngular ? [] : uses) {
      const i = live.imports.find((x) => x.local === name)
      const key = i ? await this.keyOf(i, live.file, mods) : `${live.file}#${name}`
      if (key === `${target}#${goal.owner}` && target !== live.file) throw new EditError(`${name} нельзя положить внутрь него самого.`)
      if (key?.startsWith(`${target}#`)) needs.push({ component: name, importPath: null, local: key.slice(target.length + 1) })
      else if (i) {
        const importPath = i.source.startsWith('.') && target !== live.file ? relativeImport(target, path.posix.join(path.posix.dirname(live.file), i.source)) : i.source
        const resolved = []
        for (const x of there.imports) if (key && x.imported === i.imported && (await this.keyOf(x, target, mods)) === key) resolved.push(x.source)
        needs.push({ component: name, imported: i.imported, importPath, resolved, typeOnly })
      } else {
        const [exported] = [...live.exports].find(([, local]) => local === name) ?? []
        if (!exported && (live.sfc || live.dart)) throw new EditError('Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.')
        // What is known only thanks to another copy goes with that one, unless this one asks for it as well.
        if (!exported || !(mods.get(live.file)?.exports.has(exported) ?? true)) shares.push(name)
        needs.push({ component: name, imported: exported ?? name, importPath: relativeImport(target, this.asImported(live.file)), typeOnly })
      }
    }
    const brings = isAngular ? bringing(helps ?? helpsIn(live, element), node, there, goal.owner) : null
    // Without its condition, and as one thing of its list: in Vue and Angular that may stand in the tag itself.
    const { branch, star, params = [] } = element.node
    const loop = element.node.openingElement.attributes.find(({ type, raw }) => type === 'JSXDirective' && /^v-for\b/.test(raw))
    const extra = bare ? (branch?.by ?? star) : node === element.node ? (loop ?? star) : null
    // `@if (user(); as one)` gives a name to what it asks about.
    const given = bare && isAngular ? freeNames({ ...element.node }).filter((name) => params.some((p) => p.name === name)) : []
    if (given.length) throw new EditError('Этот блок показывает данные, которых здесь нет.')
    const said = extra && live.code.slice(extra.start, extra.end).split(/\s+/).map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
    const whole = unmarked(cut(live, node, startOf(live, element.listNode, node)))
    const text = rebased(said ? whole.replace(new RegExp(`\\s+${said}`), '') : whole, sourcesIn(node), live.file, target)
    if (isAngular) return { code: penFor(live).around(node.start) ? outOfQuotes(text) : text, lang: 'angular', needs, ...brings }
    return { code: text, ...(live.sfc && { lang: live.sfc.lang }), needs, shares, ...(hooks.length && { hooks }) }
  }

  /** The components that stand in the markup of a file, by their keys: in what `isIn` says of its elements. */
  async keysIn(mod, mods, isIn) {
    const tags = new Set([...mod.elements.values()].filter(isIn).map((el) => el.tag))
    return (await Promise.all([...tags].map((tag) => this.componentKey(tag, mod, mods)))).filter(Boolean)
  }
  /** All components that a component shows, by their keys: in its own markup, and in that of each of them. */
  async shownBy(key, mods, found = new Set()) {
    const [file, name] = key.split('#')
    const mod = mods.get(file)
    for (const next of mod ? await this.keysIn(this.live(mod), mods, (el) => el.owner === name) : []) if (!found.has(next)) await this.shownBy(next, mods, found.add(next))
    return found
  }
  /**
   * A component that shows itself, be it by way of others, would do so without end, and the page would stop. One that does already knows when to stop.
   * @param {string[]} keys what is about to come into the markup of a component
   * @param {string} own the key of that one
   */
  async checkEnd(keys, own, mods) {
    for (const key of keys) {
      if (key !== own && !(await this.shownBy(key, mods)).has(own)) continue
      if ((await this.shownBy(own, mods)).has(own)) return
      const [name, holder] = [key, own].map((one) => this.kindOf(one.split('#')[1]))
      throw new EditError(key === own ? `${name} нельзя положить внутрь него самого.` : `${name} сюда не положить: внутри него уже есть ${holder}, и они показывали бы друг друга без конца.`)
    }
  }

  /** The same block with what the page shows of it in the place of all that is not known at the other place. */
  async still(live, id, seen, place, mods) {
    const { node } = live.elements.get(id)
    const lost = new Set()
    const { hooks } = reach(live, node, this.live(mods.get(fileOf(addressOf(place)))), place, { lost })
    for (const { name, line } of hooks) if (await this.isOwn(line.match(/ = ([\w$]+)/)[1], live.file, mods)) lost.add(name)
    return asSeen(live, id, this.filed(seen), lost, new Set(freeNames(node).filter((name) => !lost.has(name))))
  }
  /** What an app on React Native shows by the address of a file, its code asks for by the name of it. @param {import('./asis.js').Told} told @returns {import('./asis.js').Told} */
  filed(told) {
    if (!this.known.native || told === null || told === undefined) return told
    if (typeof told === 'string') {
      const file = this.known.behind?.(told)
      return /^\/assets\/\?unstable_path=/.test(told) && file && this.exists(file) ? { is: 'file', of: file } : told
    }
    if (typeof told !== 'object') return told
    if (Array.isArray(told)) return told.map((one) => this.filed(one))
    const allOf = (all) => Object.fromEntries(Object.entries(all).map(([name, one]) => [name, this.filed(one)]))
    if (told.is === 'thing') { const all = allOf(told.of); return all.uri?.is === 'file' ? all.uri : { ...told, of: all } }
    return told.is === 'block' ? { ...told, told: allOf(told.told), ...(told.kids !== undefined && { kids: this.filed(told.kids) }) } : told
  }

  /** Blocks as they are now, each with what the page `seen` shows of it. */
  asNow(ids, seen = []) {
    const { mods } = this.scan()
    return ids.map((id, i) => {
      const mod = mods.get(fileOf(id))
      const live = mod && this.live(mod)
      if (!live?.elements.has(id)) throw missing(id)
      return { id, live, seen: live.sfc || live.dart ? null : seen[i], ...(langOf(live) === 'angular' && { helps: helpsIn(live, live.elements.get(id)) }) }
    })
  }

  /** Remember blocks. They can be put elsewhere even when they are gone from here by then. */
  copy(ids, clip, seen) {
    this.clip = { id: clip, blocks: this.asNow(ids, seen) }
  }

  /**
   * Put copied blocks into a place, in the order they had. `left` is a condition that could not be taken along: nobody knows there what it asks about.
   * With `isStill` they show there for good what the page showed of them, since their data are not known there.
   * @param {string | string[]} clip those that were copied before under this name, or the ids of some that are there now
   * @param {import('./asis.js').Seen[]} [seen] what the page shows of those
   */
  async paste(place, clip, name, seen) {
    const blocks = Array.isArray(clip) ? this.asNow(clip, seen) : this.clip?.id === clip ? this.clip.blocks : null
    if (!blocks) throw new EditError('Скопированного блока уже нет. Скопируйте его ещё раз.')
    const files = []
    let select = null
    let left
    let isStill
    const [first, ...others] = blocks
    const isOne = others.length > 0 && others.every(({ live }) => live === first.live) && langOf(first.live) === 'angular'
    const along = isOne ? alongWith(first.live, blocks.map(({ id }) => id)) : new Set()
    let names = null
    /** Each next one stands after the one before it, which nobody knew when they were copied: what is known in this place is asked of the first. */
    let goal = place
    for (const { id, live, helps, seen } of blocks) {
      const { mods } = this.scan()
      const { whole, node: { star } = {} } = live.elements.get(id) ?? {}
      // `*matCellDef="let row"` and the like are no conditions: without them the block is something else.
      const asks = star && star.name !== 'ngIf' ? undefined : (whole?.expression ?? (whole?.test ? whole : undefined))
      const ready = await this.packed(live, id, place, mods, { helps, along }).catch(async (error) => {
        if (!(error instanceof EditError)) throw error
        const { start, end } = asks?.test ?? asks?.left ?? asks ?? {}
        const bare = asks && (await this.packed(live, id, place, mods, { helps, along, bare: true }).catch(noted))
        if (bare?.code) {
          left = live.code.slice(start, end)
          return bare
        }
        const still = seen && (await this.still(live, id, seen, place, mods).then((one) => this.packed(one.live, one.id, place, mods, { bare: true })).catch(noted))
        if (!still?.code) throw bare?.error ?? error
        isStill = true
        return still
      })
      const { shares = [], ...block } = ready
      if (along.size) {
        names ??= namesTogether(this.live(mods.get(fileOf(addressOf(place)))), place, along)
        block.code = calledAs(block.code, names)
      }
      const pair = shares.length ? newId() : undefined
      files.push(...(await this.share(live.file, shares, pair)))
      const born = await this.stage({ type: 'insert', place: goal, ...block, name, from: live.file, of: id, ...(pair && { pair }) }, new Set([...along].map((one) => names.get(one) ?? one)))
      files.push(...born.files)
      select = born.select ?? select
      if (born.select && !place.into) goal = { after: born.select }
    }
    return { files: [...new Set(files)], select, left, isStill }
  }

  /** Gives some places of a component a look of their own. */
  async detach(asked) {
    const { files, ...alone } = await detach(this, asked)
    return { files, alone }
  }

  /** Whether a component can stand in the markup of a file. Astro puts those of any framework on its pages, and each framework knows only its own. */
  canHold(file, component) {
    const [own, theirs] = [file, component].map((one) => one.match(/\.(astro|vue|svelte)$/)?.[1])
    return this.lang !== 'astro' || own === 'astro' || own === theirs
  }

  /** What a component is, by its name. In Angular that may have more in it: `ButtonComponent`. */
  kindOf(name) {
    return this.lang === 'angular' ? plainName(name) : name
  }

  /** The system's button as a trigger for the dialogs and menus of a file. */
  buttonFor(home, lives) {
    const key = this.buttons.find((one) => this.canHold(home, one.split('#')[0]))
    const [file, name] = key?.split('#') ?? []
    const component = lives.get(file)?.components.get(name)
    if (!component) return null
    if (langOf(lives.get(file)) !== 'svelte') return { key, name }
    // There a trigger is no other element. It is given the looks of a button.
    const looks = component.cva && lives.get(file).exports.get(component.cva) === component.cva ? component.cva : null
    return looks && { key, name, looks }
  }

  phrases(read = (rel) => this.text(rel)) {
    return readLocales(this.root, read)
  }
  /** Whether the code of a file names a phrase. */
  asks(_file, code, phrase) {
    return asks(code, phrase)
  }
  /** How many times it does so by this key. */
  timesAsked(_file, code, key) {
    return timesAsked(code, key)
  }

  /** Tells what a string of the code says to a person: words, or a phrase by its key. Null for what is there only for the code. */
  speaker() {
    const all = this.phrases()
    // The editor speaks Russian, and so does the person.
    const says = sayer(all, all.locales.find((locale) => /^ru\b/i.test(locale)) ?? all.locales[0] ?? null, [])
    return (text) => says(text)?.words ?? (isSaid(text) ? plainText(text) : null)
  }

  /**
   * Phrases behind an element, in every language. `uses` tells in how many places new words will show, and `forms` holds
   * what is said with other numbers, where that is something else: `like` is one of those numbers.
   * @param {{ keys?: string[], texts?: string[], files?: string[], page?: string[], ids?: string[] }} asked `files` with the code around the element, and `page` with other words that are on screen: they tell which language it is
   */
  async findPhrases({ keys = [], texts = [], files = [], page = [], ids = [] }) {
    const all = this.phrases()
    const locale = languageOf(all, page)
    let phrases = findPhrases(all, keys, texts, locale)
    if (!phrases.some((p) => p.named)) {
      const found = await Promise.all(texts.map((text) => this.nearest(findPhrases(all, [], [text], locale), [], files, all)))
      const kept = new Set(found.flatMap((f) => f.phrases).map((p) => JSON.stringify(p.at)))
      phrases = phrases.filter((p) => kept.has(JSON.stringify(p.at)))
    }
    const codes = phrases.length ? this.codes(all) : []
    const formsWith = (p) =>
      all.phrases.filter((o) => o.key === p.key).slice(0, 1).flatMap((phrase) => formsOf(all, phrase)).flatMap(({ key, layers }) => {
        const at = layers[locale]?.at(-1)
        const like = locale && likeOf(locale, key)
        return like !== null && at?.value && at.value !== p.values[locale] ? { like, value: at.value, at: { space: at.space, path: at.path, file: at.file } } : []
      })
    return {
      locale,
      phrases: phrases.slice(0, FOUND).map((p) => {
        const { uses, own } = this.sharing(p, codes, ids)
        const forms = formsWith(p)
        return { ...p, uses: own ? 1 : uses, ...(forms.length && { forms }) }
      }),
    }
  }

  /**
   * Where the words on a page come from: phrases of the translation files, or strings of the code. `joined` is set for a text that is put together from phrases.
   * @param {{ text: string, keys?: string[], files?: string[], page?: string[], prose?: boolean, before?: string[], after?: string[], loaded?: string[] }} asked `prose`: the words are a piece of a long text that has come as one string.
   *   `before` and `after`: what is read right before and after them, the nearest first. `loaded`: files with long texts and data that the page is made of
   */
  async findWords({ text, keys = [], files = [], page = [], prose = false, before = [], after = [], loaded = [] }) {
    const wanted = plainText(text ?? '')
    if (!wanted) return { locale: null, phrases: [], literals: [] }
    const all = this.phrases()
    const locale = languageOf(all, page)
    const phrases = findPhrases(all, keys, [wanted], locale).filter((p) => p.shown)
    if (phrases.some((p) => p.named)) return { locale, phrases: phrases.slice(0, FOUND), literals: [] }
    const inProse = () => ({ locale, phrases: [], literals: proseAt(this.prose(loaded, prose), { text: wanted, before, after, prose }).slice(0, FOUND), joined: false })
    // No code names these, whatever else is called the same.
    if (prose) return inProse()
    // A table names what it says when it is empty, and the words of its columns are named elsewhere.
    if (!phrases.length && keys.length) phrases.push(...findPhrases(all, [], [wanted], locale))
    const codes = this.codes(all)
    // A number or a single letter is mostly made from data, and only what the code around it writes out may be the same one.
    const spoken = /\p{L}{2}/u.test(wanted)
    const around = spoken ? null : new Set((await this.waysOut(files)).flat())
    const literals = codes.flatMap(([file, code]) => {
      if (!spoken && !around.has(file)) return []
      return findLiterals(file, code, wanted).flatMap(({ line, name, own, start }, index) => {
        // `t('title', { defaultValue: 'Title' })` says it only as long as there is no phrase.
        const isRead = (spoken || own) && !(name === 'defaultValue' && phrases.length) && !all.isPhrase(file, start)
        return isRead ? { file, line, name, index } : []
      })
    })
    if (!phrases.length && !literals.length && !isJoined(all, keys, wanted)) return inProse()
    const found = await this.nearest(phrases, literals, files, all)
    if (!found.phrases.length && found.literals.length) {
      // The code may say the same in some other place, while the page has it from an article or from data. The one that says more of what is read around is meant.
      const told = inProse()
      const texts = [...before, ...after].map(plainText).filter(Boolean)
      const saying = new Map([...codes, ...this.prose(loaded)])
      const count = (places) => Math.max(...places.map(({ file }) => texts.filter((text) => findSaid(file, saying.get(file), text).length).length))
      if (told.literals.length && count(told.literals) > count(found.literals)) return told
    }
    return { locale, phrases: found.phrases.slice(0, FOUND), literals: found.literals.slice(0, FOUND), joined: isJoined(all, keys, wanted) }
  }

  /** Files with long texts and data, with drafts included: those that the page has loaded, and those that the site gives out by their address. Phrases have places of their own. */
  prose(loaded, only = false) {
    const drafted = new Map(this.drafted().map((d) => [d.file, d.code]))
    const shared = this.givenFiles(/./)
    const isOurs = (file) => !/^\.\.|(^|\/)node_modules\//.test(file) && this.exists(file) && fs.statSync(path.join(this.root, file)).size < MANY
    return [...new Set([...loaded, ...shared])].filter((file) => (only ? mayTell(file) : isProse(file)) && !mayHold(file) && isOurs(file)).map((file) => [file, drafted.get(file) ?? this.disk(file)])
  }

  /**
   * Lists of the code behind things that stand side by side on the page: columns of a table, tabs, lines of a menu. They are known by their words.
   * @param {{ groups: { items: string[][], at: number }[], files?: string[], page?: string[], beside?: { file: string, path: string } }} asked the things around a place, the closest ones first:
   *   `items` holds the words of each, and `at` tells which one the place is in. One that stands alone may be the chosen one of a closed list.
   *   `beside`: only those are looked for that the things of this list may go to as well
   * @returns {Promise<{ lists: { group: number, file: string, path: string, index: number, ordered: boolean, items: number[], settings: object[], things: { name: string, was: string, line: number, named?: true, words?: object, props?: object, codes?: string[] }[] }[] }>}
   *   at most one list for a group, or with `beside` one group for a list. `items` tells which of its things each one on the page is, or -1, and `words` is the edit that gives a thing another name.
   *   `settings` are what its things can be told, `props` what one is told in plain values, and `codes` what other code decides there
   */
  async findLists({ groups = [], files = [], page = [], beside }) {
    const shown = groups.map(({ items, at }) => ({ items: items.map((words) => words.map(plainText)), at }))
    const words = [...new Set(shown.flatMap(({ items }) => items.flat()))]
    const all = this.phrases()
    const locale = languageOf(all, page.length ? page : words)
    const says = sayer(all, locale, words)
    const drafts = new Map(this.drafted().map((d) => [d.file, d.code]))
    const listsOf = (file) => {
      const code = drafts.get(file) ?? this.disk(file)
      try {
        return { file, code, ...listsIn(file, code) }
      } catch {
        return { file, code, ast: { program: { body: [] } }, lists: [], named: new Map(), keys: [], sources: [] } // The page shows what is wrong with the file.
      }
    }
    const read = []
    let best = []
    // First the files around the place with those that they take things from. A list that is not there may come to them from somewhere else.
    for (let next = files, far = 0; next.length && far < 3 && !(beside ? best.length >= groups.length : best.some((found) => found?.whole)); far++) {
      const fresh = next.map((file) => ({ far, ...listsOf(file) }))
      read.push(...fresh)
      const sources = await Promise.all(fresh.flatMap(({ file, sources }) => sources.map((source) => this.resolveFile(source, file))))
      next = [...new Set([...fresh.flatMap(({ file }) => this.besides(file)), ...sources])].filter((file) => file && this.isCode(file) && !all.files.has(file) && !read.some((r) => r.file === file))
      if (far || !next.length) best = this.matchLists(shown, read, says, locale, beside)
    }
    const lists = best.flatMap((found) => (found ? [found.list] : []))
    if (beside) return { lists }
    const treeOf = async (source, from) => {
      const file = await this.resolveFile(source, from)
      return file ? { file, ast: (read.find((r) => r.file === file) ?? listsOf(file)).ast } : { library: source.split('/').slice(0, source[0] === '@' ? 2 : 1).join('/').replace(/-(pro|premium)$/, '') }
    }
    const told = async (list) => {
      const { ast, lists } = read.find((r) => r.file === list.file)
      const { node, things } = lists.find((l) => l.path === list.path)
      const objects = things.map(({ body }) => toldIn(body))
      const settings = objects.some(({ props, codes }) => codes.length || Object.keys(props).length) ? await settingsOf({ file: list.file, ast, node, objects }, treeOf) : []
      // What a thing is called stands with its name.
      return { ...list, settings: settings.filter(({ name }) => !NAMES.test(name)), things: list.things.map((thing, i) => ({ ...thing, ...(things[i].body && objects[i]) })) }
    }
    return { lists: await Promise.all(lists.map(told)) }
  }

  /** What components have to be told, by their types, or null for one whose types say nothing of that. `parts` are those that are nothing without the whole. */
  async findShapes({ keys }) {
    const mods = new Map()
    const modOf = (file) => {
      if (!mods.has(file)) mods.set(file, (file && this.readable(file)) || null)
      return mods.get(file)
    }
    const treeOf = (file) => modOf(file)?.ast ?? null
    const read = async (source, from) => {
      const file = await this.resolveFile(source, from)
      const ast = treeOf(file)
      return ast ? { file, ast } : { library: source }
    }
    const found = keys.map(async (key) => {
      const [file, name] = key.split('#')
      // In Angular a component is a class, and a tag of it is told other things than one of React.
      const ast = /\.[jt]sx?$/.test(file) && !modOf(file)?.sfc ? treeOf(file) : null
      return [key, ast && (await shapesOf({ file, ast, name }, read))]
    })
    const all = this.known.native && this.scan().mods
    const parts = keys.filter((key) => {
      const [file, name] = key.split('#')
      return modOf(file)?.elements && (isPart(modOf(file), name) || (all && !isOnPhones(key, all)))
    })
    return { shapes: Object.fromEntries(await Promise.all(found)), parts }
  }

  /** What a file takes something from, as it is with the edits. */
  async takenFrom(source, from) {
    const file = await this.resolveFile(source, from)
    const mod = file && this.readable(file)
    return mod ? { file, ast: mod.ast, code: mod.code } : null
  }

  /** Colours that the code gives to a block by themselves and not in classes, and what else may stand in their place. */
  async findPaints({ id }) {
    const { live, element } = this.find(id)
    return element && !live.dart ? paintsOf(live, id, (source, from) => this.takenFrom(source, from), this.colors()) : { paints: [], sets: [] }
  }

  /** What settings of a block may come to that the code chooses for it: each value with the place where another one can be written. */
  async findOutcomes({ id, names }) {
    const { live, element } = this.find(id)
    const told = element && !live.dart ? names.filter((name) => element.dynamic.includes(name)) : []
    return { outcomes: Object.fromEntries(await Promise.all(told.map(async (name) => [name, await outcomesOf(live, id, name, (source, from) => this.takenFrom(source, from))]))) }
  }

  /** What brings a block to the page that is not there, among what is `seen` on it. */
  async findOpeners({ id, seen }) {
    if (!this.usages) await this.model()
    const { live, element } = this.find(id)
    if (!element || live.dart) return { openers: [], closed: false }
    const files = new Map()
    /** A file is read once for all that is asked here: a state is known by its place in what has been read. */
    const modIn = (file) => files.get(file) ?? files.set(file, this.readable(file)).get(file)
    const read = async (source, from) => {
      const file = await this.resolveFile(source, from)
      const mod = file && modIn(file)
      return mod ? { file, ast: mod.ast, code: mod.code } : null
    }
    const usesOf = (file, fn) => {
      const own = [...(modIn(file)?.components?.values() ?? [])].find((one) => one.fn === fn)
      return this.usages.get(`${file}#${own?.name}`) ?? []
    }
    return openersOf(modIn(fileOf(id)), id, seen, { read, modOf: (id) => modIn(fileOf(id)), usesOf })
  }

  /** The list that fits each group best, or the best group for each one `beside` a list. `whole` is set when nothing in the group is left without a thing of the list. */
  matchLists(groups, read, says, locale, beside) {
    const shown = new Set(groups.flatMap(({ items }) => items.flat()))
    const keys = [...new Set(read.flatMap((r) => r.keys))]
    const named = grouped(read.flatMap(({ file, named }) => [...named].map(([id, said]) => ({ id, file, said }))), (told) => told.id)
    /** What a string of the code says, and what has the words: a phrase, or the string itself. A dash in place of a number is no name. */
    const nameOf = ({ text, start }, file) => says(text) ?? (isSaid(text) && /[\p{L}\d]/u.test(text) ? { words: plainText(text), file, start } : null)
    /** More than one place may tell of the same name: a page has its title, and a line of the menu its own. */
    const byId = (id, file) => {
      const told = (named.get(id) ?? []).toSorted((a, b) => (b.file === file) - (a.file === file)).flatMap((at) => at.said.map((said) => nameOf(said, at.file)))
      const names = [...told, ...keys.map((key) => says(key.replace('*', id)))].filter(Boolean)
      return names.find(({ words }) => shown.has(words)) ?? names[0] ?? null
    }
    const namesOf = ({ said, ids }, file) => {
      const labels = said.flatMap((one) => { const name = nameOf(one, file); return name ? [{ ...name, depth: one.depth }] : [] })
      const top = Math.min(...labels.map((l) => l.depth))
      return top === 0 || !ids.length ? labels.filter((l) => l.depth === top) : ids.map((id) => byId(id, file)).filter(Boolean)
    }
    /** Only its name stands in the list, and what it is the code tells in another place. */
    const isNamed = ({ said, ids, made }) => made || !said.some((one) => !one.depth && nameOf(one) && !(ids.includes(one.text) && says(one.text)))
    const literals = new Map()
    /** The edit that puts other words in the place of a name. */
    const wordsOf = ({ words, phrase, file, start }) => {
      const at = phrase?.layers[locale]?.at(-1)
      if (phrase) return at && { type: 'locale', space: at.space, path: at.path, locale }
      if (!literals.has(file)) literals.set(file, literalsBy(file, read.find((r) => r.file === file).code))
      const own = literals.get(file).get(start)
      return own && { type: 'literal', file, index: own.index, was: words }
    }
    const asked = ({ file, lists }) => (!beside ? lists : file === beside.file ? kinOf(lists, beside.path) : [])
    const lists = read.flatMap(({ file, far, code, lists }) => asked({ file, lists }).map(({ path, things }) => ({ file, far, code, path, things, names: things.map((thing) => namesOf(thing, file)) })))
    const matches = groups.map(({ items, at }, group) =>
      lists.flatMap(({ names, ...list }) => {
        // The first of its words that is a name is what a thing is called: a table has those of all its columns. Farther on come its contents.
        const called = items.map((words) => {
          const word = words.slice(0, 4).find((text) => names.some((own) => own.some((name) => fits(name.words, text))))
          return names.map((own) => word !== undefined && own.some((name) => fits(name.words, word)))
        })
        const { of: same, ordered } = pairUp(names.length, items.length, (t, i) => called[i][t])
        const found = same.filter((t) => t >= 0).length
        const of = ordered ? fillGaps(same, names.length, (t) => !names[t].length && !list.things[t].parts) : same
        const index = at === null ? 0 : (of[at] ?? -1)
        const known = names.filter((n) => n.length).length
        // Several lists may be put together into one, and then each has a part of what stands there.
        const isPart = ordered && same.findLastIndex((t) => t >= 0) - same.findIndex((t) => t >= 0) < found
        const isLike = items.length === 1 ? found === 1 && isChoice(list) : found >= (ordered ? 2 : 3) && (isPart || found >= items.length * 0.75)
        if (beside ? !found || !ordered : index < 0 || !isLike || known < Math.max(2, names.length / 2)) return []
        return [{ ...list, names, group, of, ordered, index, found, left: of.filter((t) => t < 0).length, spare: names.length - found }]
      }),
    )
    const tell = (list) => {
      const { items } = groups[list.group]
      const things = list.things.map((thing, i) => {
        const own = list.names[i]
        const name = own.find(({ words }) => items[list.of.indexOf(i)]?.some((text) => fits(words, text))) ?? own[0]
        const words = name && wordsOf(name)
        const parts = thing.parts?.flatMap((part) => namesOf(part, list.file)[0]?.words ?? []).join(', ')
        return { name: name?.words ?? (parts || thing.ids[0]) ?? thingOf(list.code, thing.node).match(/[\p{L}_$][\w$]*/u)?.[0] ?? '', was: thingOf(list.code, thing.node), line: thing.node.loc.start.line, ...(isNamed(thing) && { named: true }), ...(words && { words }) }
      })
      return { whole: !list.left && items.length > 1, list: { group: list.group, file: list.file, path: list.path, index: list.index, ordered: list.ordered, items: list.of, things } }
    }
    const byFit = (a, b) => b.found - a.found || a.left - b.left
    if (beside) {
      const taken = new Set()
      const best = [...grouped(matches.flat(), ({ path }) => path).values()].map((found) => found.toSorted(byFit)[0])
      return best.toSorted((a, b) => byFit(a, b) || a.spare - b.spare).flatMap((list) => {
        // One that is not on the page may have a line that is called like one of those that are.
        const places = list.of.flatMap((t, i) => (t < 0 ? [] : [`${list.group} ${i}`]))
        if (places.some((place) => taken.has(place))) return []
        for (const place of places) taken.add(place)
        return [tell(list)]
      })
    }
    return matches.map((found, group) => {
      // The lines of a menu may be the same for two kinds of people, and what stands around them tells whose they are.
      const around = (list) => Math.max(0, ...matches.slice(group + 1).flat().filter((o) => o.file === list.file && list.path.startsWith(`${o.path}/`)).map((o) => o.found / (o.found + o.left + o.spare)))
      const [list] = found.toSorted((a, b) => byFit(a, b) || around(b) - around(a) || a.spare - b.spare || a.far - b.far)
      return list && tell(list)
    })
  }

  /** Each of these files with those it takes things from right after it. */
  async waysOut(files) {
    const found = files.filter((f) => this.isModule(f)).map(async (f) => [[f, ...this.besides(f)], (await Promise.all(this.read(f).imports.map((i) => this.resolveFile(i.source, f)))).filter(Boolean)])
    return (await Promise.all(found)).flat()
  }

  /**
   * The same words may stand in many places. The files around them are asked one by one, from the one that shows them to the whole
   * page: what a file names itself comes first, then what is named in those that it uses, and then anything at all.
   */
  async nearest(phrases, literals, files, all) {
    if (phrases.length + literals.length < 2) return { phrases, literals }
    const codes = new Map(this.codes(all))
    for (const around of [...(await this.waysOut(files)), [...codes.keys()]]) {
      const named = phrases.filter((p) => around.some((file) => codes.has(file) && this.asks(file, codes.get(file), p)))
      const written = literals.filter((l) => around.includes(l.file))
      if (named.length || written.length) return { phrases: named, literals: written }
    }
    return { phrases, literals }
  }

  /** Files of the components that a template shows without an import. */
  shownIn(code) {
    const names = this.known.names?.()
    if (!names) return []
    return [...new Set([...code.matchAll(/<([A-Za-z][\w-]*)/g)].map(([, tag]) => pascal(tag)))].flatMap((name) => (names.get(name) ?? names.get(name.replace(/^Lazy(?=[A-Z])/, '')))?.file ?? [])
  }

  /** Every page of the site, and how far from it each file is that it is made of. */
  async siteMap(codes) {
    const named = (name) => {
      const at = codes.find(([, code]) => new RegExp(`\\bconst ${name}\\b`).test(code))
      try {
        const constants = at && constantsOf(parseSource(at[1], at[0]))
        const value = (name) => writtenOut(constants.get(name), value)
        return at ? value(name) : null
      } catch {
        return null
      }
    }
    const routes = codes.map(([file, code]) => [file, routesIn(file, code, named)]).filter(([, found]) => found.length)
    const routers = new Set(routes.map(([file]) => file))
    const code = new Map(codes)
    const asked = new Map()
    const askedIn = (file) => {
      if (!asked.has(file)) asked.set(file, Promise.all([...this.besides(file), ...[...new Set(askedBy(code.get(file) ?? ''))].map((source) => this.resolveFile(source, file)), ...(isSfc(file) ? this.shownIn(code.get(file) ?? '') : [])]))
      return asked.get(file)
    }
    /** A router knows every page there is, so the way does not lead through it. */
    const spread = async (starts, far, reach) => {
      for (let next = starts; next.length; far++) {
        const fresh = [...new Set(next)].filter((file) => file && !reach.has(file))
        for (const file of fresh) reach.set(file, far)
        next = (await Promise.all(fresh.filter((file) => next === starts || !routers.has(file)).map(askedIn))).flat()
      }
      return reach
    }
    const resolved = async (sources, file) => (await Promise.all(sources.map((source) => this.resolveFile(source, file)))).filter(Boolean)
    /** Files with the routes below an address of another file. A module of Angular has them in one more file. */
    const under = new Map()
    for (const [file, found] of routes) {
      for (const { path: at, around, isPart, below } of found) {
        if (!below) continue
        let next = await resolved(below, file)
        for (let deep = 0; deep < 2 && !next.some((one) => routers.has(one)); deep++) next = (await Promise.all(next.map(askedIn))).flat().filter(Boolean)
        for (const one of new Set(next)) if (routers.has(one) && one !== file) under.set(one, [...(under.get(one) ?? []), { file, at, isPart, around: await resolved(around, file) }])
      }
    }
    /** Every way that the addresses of a file may begin. */
    const startsOf = (file, seen = []) => {
      const all = seen.includes(file) ? [] : (under.get(file) ?? [])
      return all.length ? all.flatMap((one) => (one.isPart ? startsOf(one.file, [...seen, file]) : [NOWHERE]).map(({ at, around }) => ({ at: at + one.at, around: [...one.around, ...around] }))) : [NOWHERE]
    }
    const pages = new Map()
    for (const { path: at, own, around } of this.known.pages?.() ?? []) pages.set(at, await spread(around, 100, await spread(own, 0, pages.get(at) ?? new Map())))
    for (const [file, found] of routes) {
      const starts = startsOf(file)
      for (const { path, own, around, isPart, below } of found) {
        if (below) continue
        const [mine, near] = [await resolved(own, file), await resolved(around, file)]
        for (const start of isPart ? starts : [NOWHERE]) {
          const at = `/${`${start.at}${path}`.split('/').filter(Boolean).join('/')}`
          const reach = await spread(mine.length ? mine : [file], 0, pages.get(at) ?? new Map())
          pages.set(at, await spread([...near, ...start.around], 100, reach))
        }
      }
    }
    const entry = !pages.size && entryOf(this.disk(HEAD))?.file
    if (entry) pages.set('/', await spread([entry], 0, new Map()))
    return pages
  }

  /** Addresses of the site. With a file, only of the pages that it is seen on, the closest to it first, and `all` of them beside. */
  async pages({ file } = {}) {
    const pages = [...(await this.siteMap(this.codes(this.phrases())))]
    const all = pages.map(([at]) => at)
    return { pages: file ? closest(pages, [file]) : all, all }
  }

  /**
   * Where the site says these words, or a part of them, with the pages closest to that place and the blocks there that say them.
   * @param {{ text: string, page?: string[] }} asked `page` with words that are on screen: they tell which language it is
   */
  async search({ text, page = [] }) {
    const low = (words) => plainText(words).toLowerCase().replaceAll('ё', 'е')
    const wanted = low(String(text ?? ''))
    const word = rarest(wanted)
    if (!word || wanted.length < 2) return { found: [] }
    const all = this.phrases()
    const codes = this.codes(all)
    const locale = languageOf(all, page)
    const hits = new Map()
    const add = (words, more) => {
      const said = low(words)
      const at = said.indexOf(wanted)
      if (at < 0) return
      const hit = hits.get(words) ?? { text: words, rank: said === wanted ? 0 : !at ? 1 : /[\s«"(]/.test(said[at - 1]) ? 2 : 3, files: new Set(), phrases: [] }
      hits.set(words, hit)
      if (more.file) hit.files.add(more.file)
      if (more.phrase) hit.phrases.push(more.phrase)
    }
    for (const phrase of all.phrases) {
      const values = [locale, ...all.locales].flatMap((l) => phrase.layers[l]?.at(-1)?.value || [])
      const shown = values.find((value) => low(value).includes(wanted))
      if (shown) add(shown, { phrase })
    }
    for (const [file, code] of codes) if (code.toLowerCase().replaceAll('ё', 'е').includes(word)) for (const { value, markup, start } of stringsIn(file, code)) if ((markup || isSaid(value)) && !all.isPhrase(file, start)) add(plainText(value), { file })
    const best = [...hits.values()].sort((a, b) => a.rank - b.rank || a.text.length - b.text.length).slice(0, FOUND)
    if (!best.length) return { found: [] }
    const pages = [...(await this.siteMap(codes))]
    return {
      found: best.map(({ text, files, phrases }) => {
        for (const [file, code] of codes) if (phrases.some((p) => this.asks(file, code, p))) files.add(file)
        return { text, pages: closest(pages, [...files]), files: [...files], ids: [...files].flatMap((file) => this.saying(file, text, phrases)).slice(0, FOUND) }
      }),
    }
  }
  /** The blocks of a file that say these words. */
  saying(file, text, phrases) {
    const says = ({ texts, props, phrases: asked }) => asked.some((raw) => phrases.some((p) => isAsked(p, raw))) || [...texts.map(({ value }) => value), ...Object.values(props)].some((said) => typeof said === 'string' && plainText(said) === plainText(text))
    return [...((this.isModule(file) && this.readable(file)?.elements?.values()) || [])].filter(says).map(({ id }) => id)
  }

  /** The module of an element with its drafts, and the element itself. */
  find(id) {
    const file = fileOf(id)
    const mod = this.isModule(file) && this.readOrNull(file)
    const live = mod && this.live(mod)
    return { file, live, element: live?.elements.get(id) }
  }

  /**
   * Who else says a phrase: in how many places the code asks for it, and which of the elements that the words come through
   * writes its key out, so that it can be given a phrase of its own. `own` is set for a block that was copied in this set
   * of edits, and for its copy: whoever changes the words of one does not mean the other.
   */
  sharing(phrase, codes, ids) {
    const places = ids.map((id) => {
      const at = this.find(id)
      return { ...at, id, keys: [...new Set(at.element ? ownKeys(at.element).map((n) => n.value) : [])].filter((raw) => isAsked(phrase, raw)) }
    })
    const at = places.find(({ keys }) => keys.length)
    const key = plainKey(phrase.key)
    let uses = 0
    for (const [file, code] of codes) {
      // Without the names before it a key means something else in other files.
      const written = new Set([key, key.replace('.', ':'), ...(at?.keys.filter((raw) => isFull(raw) || file === at.file) ?? [])])
      for (const raw of written) uses += this.timesAsked(file, code, raw)
    }
    return { uses, id: at?.id, keys: at?.keys, own: uses > 1 && Boolean(at) && this.isCopied(at) }
  }

  isCopied({ live, element }) {
    const copies = this.edits.filter((e) => ['duplicate', 'twin'].includes(e.type) || (e.type === 'insert' && e.from && (e.of || !e.pair)))
    const covers = (e, el) => {
      if (el.id === e.id || el.id === e.of || el.id.startsWith(bornId(e.file, e.uid, ''))) return true
      const [first, last] = [e.id, e.last].map((id) => live.elements.get(id))
      return Boolean(first && last && el.list === first.list && el.unit >= first.unit && el.unit <= last.unit)
    }
    for (let el = element; el; el = live.elements.get(el.parent) ?? el.slot?.holder) if (copies.some((e) => covers(e, el))) return true
    return false
  }

  /**
   * Other words for a phrase. `ids` are the elements that the words come through, the nearest first. With `alone` only this
   * one gets them, and those are the words that all the others get back.
   * @returns {Promise<{ files: string[], select: null, shared?: { uses: number, was: string | null } }>} `shared` when more than one place has changed; `was` is null when they cannot be told apart
   */
  async stagePhrase({ ids = [], alone, ...input }) {
    const { space, path: way, locale, value } = input
    const all = this.phrases()
    const isIt = (l) => l.space === space && l.path.join('.') === way.join('.')
    const phrase = all.phrases.find((p) => Object.values(p.layers).some((list) => list.some(isIt)))
    const { uses, id = ids.at(-1), keys, own } = phrase ? this.sharing(phrase, this.codes(all), ids) : {}
    const at = phrase?.layers[locale]?.findLast(isIt)
    const isApart = keys && !at?.lone
    if (isApart && (own || alone !== undefined)) return this.separate(phrase, all, { ...input, id, keys, alone })
    const was = at?.value ?? ''
    const twins = this.twinsOf(phrase, all, { space, locale, was })
    const pair = twins.length ? newId() : undefined
    const done = this.putPhrase({ ...input, ...(id && { id }), ...(pair && { pair }) })
    for (const { path } of twins) this.putPhrase({ space, path, locale, value, pair, quiet: true })
    return uses > 1 && was !== value ? { ...done, shared: { uses, was: isApart ? was : null } } : done
  }

  /** Places of the same words for other numbers: to a person "на 2 парковках" and "на 5 парковках" are one phrase. */
  twinsOf(phrase, all, { space, locale, was }) {
    return phrase && was ? formsOf(all, phrase).flatMap((form) => (form === phrase ? [] : (form.layers[locale]?.filter((l) => l.space === space && l.value === was) ?? []))) : []
  }

  /** A free name next to the one of a phrase, and all that goes by it: the forms for one, few and many are one phrase. */
  keyBeside(all, { space, path: way }) {
    const parent = way.slice(0, -1).join('.')
    const last = plainKey(way.at(-1))
    const near = all.phrases.filter((p) => Object.values(p.layers).some((list) => list.some((l) => l.space === space && l.path.slice(0, -1).join('.') === parent)))
    const names = new Set(near.map((p) => plainKey(p.path.at(-1))))
    const base = /\d$/.test(last) ? `${last}Copy` : last
    let n = 2
    while (names.has(base + n)) n++
    const renamed = (key) => key.slice(0, key.lastIndexOf(last)) + base + n + key.slice(key.lastIndexOf(last) + last.length)
    return { forms: near.filter((p) => plainKey(p.path.at(-1)) === last), renamed }
  }

  /** One element gets a phrase of its own: a new key next to the old one, with the words of the old one in all other languages. */
  async separate(phrase, all, { space, path: way, locale, value, id, keys, alone, aside }) {
    const files = []
    const was = phrase.layers[locale]?.at(-1)?.value
    for (const path of [way, ...this.twinsOf(phrase, all, { space, locale, was }).map((twin) => twin.path)]) {
      if (alone) files.push(...this.putPhrase({ space, path, locale, value: alone }).files)
      else if (alone !== undefined) this.edits = this.edits.filter((e) => !(e.type === 'locale' && e.space === space && e.locale === locale && e.path.join('.') === path.join('.')))
    }
    const { forms, renamed } = this.keyBeside(all, { space, path: way })
    const pair = newId()
    for (const was of keys) files.push(...(await this.stage({ type: 'phrase', id, was, value: renamed(was), pair, quiet: true })).files)
    for (const form of forms) {
      for (const [language, list] of Object.entries(form.layers)) {
        const { space, path: at, value: said } = list.at(-1)
        const mine = form === phrase && language === locale
        const same = language === locale && said === was
        if (mine || said) files.push(...this.putPhrase({ space, path: [...at.slice(0, -1), renamed(at.at(-1))], locale: language, value: mine || same ? value : said, after: at.at(-1), pair, ...(mine ? { id, aside } : { quiet: true }) }).files)
      }
    }
    return { files, select: null }
  }

  /**
   * Phrases of these edits that say something new in one language and the old in others: `own` are the edits of the
   * person, `from` is what they say, and `left` holds the languages with the old words. A translation made from other words is old too.
   * The forms for one, few and many are one phrase, and then the other forms of the person's own language may be left as well.
   * `as` is a language, with the form where there are several.
   */
  behind() {
    const nameOf = (locale, { space, path }) => [locale, space, ...path].join('\n')
    const edits = new Map(this.edits.flatMap((e) => (e.type === 'locale' ? [[nameOf(e.locale, e), e]] : [])))
    if (!edits.size) return []
    const all = this.phrases()
    const isOwn = (e) => e && !e.quiet && !e.aside && e.from === undefined
    const editOf = (locale, list) => list.map((at) => edits.get(nameOf(locale, at))).findLast(Boolean)
    const known = new Set()
    return all.phrases.flatMap((phrase) => {
      const { path, layers } = phrase
      if (known.has(phrase) || !Object.entries(layers).some(([locale, list]) => isOwn(editOf(locale, list)))) return []
      const forms = formsOf(all, phrase)
      const said = (forms.length ? forms : [phrase]).flatMap((form) => {
        known.add(form)
        return Object.entries(form.layers).map(([locale, list]) => ({ locale, list, edit: editOf(locale, list), as: forms.length ? `${locale}${form.key.slice(plainKey(form.key).length)}` : locale }))
      })
      const own = said.flatMap(({ edit, as }) => (isOwn(edit) ? { ...edit, as } : []))
      const from = own.map((e) => e.value).join('\n')
      const left = said.flatMap(({ locale, list, edit, as }) => {
        const at = list.findLast((l) => l.space === own[0].space) ?? list.at(-1)
        const twin = edit?.quiet && own.some((e) => e.locale === locale && e.value === edit.value)
        const done = edit ? twin || (!edit.quiet && (edit.from ?? from) === from) : own.some((e) => e.fits?.from === from && e.fits.languages.includes(as))
        return at.value && !done ? { locale, as, ...at } : []
      }).filter((l, i, all) => all.findIndex((o) => nameOf(o.locale, o) === nameOf(l.locale, l)) === i)
      if (!left.length) return []
      const languages = [...new Set([...own, ...left].map((l) => l.locale))]
      const beside = (p) => p !== phrase && !forms.includes(p) && p.path.length === path.length && p.path.slice(0, -1).join() === path.slice(0, -1).join() && languages.every((l) => p.layers[l]?.at(-1).value && !edits.has(nameOf(l, p.layers[l].at(-1))))
      return { key: plainKey(phrase.key), own, from, left, near: all.phrases.filter(beside).slice(0, 8).map((p) => Object.fromEntries(languages.map((l) => [l, p.layers[l].at(-1).value]))) }
    })
  }

  /** Puts translations in, `said` for each of the phrases that were `asked` for. Those that have changed since then wait for the next time. */
  stageTranslations(asked, said) {
    const files = []
    for (const { own, from, left } of this.behind()) {
      const words = said[asked.findIndex((p) => p.from === from && p.own[0].uid === own[0].uid)] ?? {}
      const same = left.filter(({ as, value }) => words[as] === value).map((l) => l.as)
      if (same.length) this.edits = this.edits.map((e) => (e.uid === own[0].uid ? { ...e, fits: { from, languages: same.concat(e.fits?.from === from ? e.fits.languages : []) } } : e))
      for (const { locale, as, space, path, value } of left) {
        const { id, page } = own[0]
        if (words[as] && words[as] !== value) files.push(...this.putPhrase({ space, path, locale, value: words[as], from, id, page }).files)
      }
    }
    return files
  }

  putPhrase({ space, path: way, locale, value, ...more }) {
    const at = this.phrases().at(space, locale)
    if (!at) throw new EditError('Файл перевода не найден.')
    const { file, index, inner, tail } = at
    this.writable(file)
    const mod = this.isModule(file) ? this.read(file) : null
    if (mod) this.follow(new Map([[file, mod]]))
    const same = (e) => e.type === 'locale' && e.file === file && e.index === index && e.locale === locale && e.path.join('.') === way.join('.')
    const { quiet, from: _from, aside: _aside, ...old } = this.edits.find(same) ?? {}
    const edit = { ...old, ...(quiet && { was: old.value }), ...more, type: 'locale', uid: old.uid ?? newId(), ...(old.uid && { v: (old.v ?? 0) + 1 }), file, rev: mod?.rev ?? '', space, path: way, locale, index, inner, ...(tail && { tail }), value }
    const rest = this.edits.filter((e) => !same(e))
    const played = (edits) => {
      const own = edits.filter((e) => e.file === file && (!mod || e.rev === mod.rev))
      if (!mod) return foldText(file, this.disk(file), own)
      const { draft, failed } = fold(mod, own)
      return { code: draft.code, failed }
    }
    const before = played(rest)
    const after = played([...rest, edit])
    if (after.failed.has(edit)) throw new EditError('Для этого текста нет места в файле перевода.')
    if (mod) this.sources[mod.rev] = mod.code
    this.edits = before.code === after.code ? rest : [...rest, edit]
    return { files: [file], select: null }
  }

  /**
   * Take in files changed elsewhere, as one draft that stands or falls together.
   * @param {({ file: string, before: string | null, after: string } | { file: string, created?: boolean, patch: string })[]} changes
   *   whole files or ready patches; `before` is the drafted code they started from
   */
  stagePatches(changes, pair, name) {
    for (const { file } of changes) this.writable(file)
    const editOf = ({ file, before, after, created = before === null, patch }) => ({
      type: 'patch', uid: newId(), pair, name, file,
      rev: this.isModule(file, created && (() => after ?? (applyPatch('', patch) || ''))) ? this.read(file).rev : '',
      ...(created && { created: true }),
      patch: patch ?? createTwoFilesPatch(file, file, before ?? '', after, '', '', { context: 3 }),
    })
    // What makes a page of markup a template of Angular is a class that names it, and that one may come along with it.
    const isLate = ({ file }) => this.selectors && file.endsWith('.html')
    const edits = changes.filter((one) => !isLate(one)).map(editOf)
    if (edits.length < changes.length) {
      const was = this.edits
      this.edits = [...was, ...edits]
      this.meetClasses(this.files())
      this.edits = was
      edits.push(...changes.filter(isLate).map(editOf))
    }
    const next = [...this.edits, ...edits]
    for (const edit of edits) {
      if (edit.rev) {
        const mod = this.read(edit.file)
        this.sources[mod.rev] = mod.code
        play(fold(mod, this.editsFor(mod)).draft, edit)
      } else if (foldText(edit.file, this.disk(edit.file), next.filter((e) => e.file === edit.file)).failed.has(edit)) throw new EditError('Код с тех пор изменился. Поручите это ещё раз.')
    }
    this.edits = next
    return { files: edits.map((e) => e.file), select: null }
  }

  /** What a file holds now, drafts included and marks left out. */
  current(file) {
    return this.edits.some((e) => e.file === file && e.type !== 'asset') ? this.draftOf(file) : this.disk(file)
  }

  /** Whether people write the code of the site in this file. A template of Angular is told from other pages by the class that shows it. */
  isCode(file) {
    return (SHOWS.test(file) || Boolean(this.selectors?.of(file))) && !/\.(test|spec|stories|d|gen)\.[jt]sx?$/.test(file)
  }

  /** The project's own code by file, with drafts included and translations left out. */
  codes(all) {
    const drafted = new Map(this.drafted().map((d) => [d.file, d.code]))
    const files = this.files().map((f) => this.rel(f)).filter((file) => this.isCode(file))
    const created = this.created().filter((file) => this.isCode(file))
    return [...new Set([...files, ...created])].filter((file) => !all.files.has(file)).map((file) => [file, drafted.get(file) ?? this.disk(file)])
  }

  /** Other words in a string of the code. Changing the same string again goes on with the same edit. */
  stageLiteral({ file, index, was, value, id }) {
    const next = plainText(String(value ?? ''))
    if (!next) throw new EditError('Текст не может быть пустым.')
    const same = this.edits.findLast((e) => e.file === file)
    // Those words may have stood in the code before: `at` tells which of them the edit has made.
    const again = same?.literal && (same.literal.at ?? same.literal.index) === index && same.literal.value === was ? same : null
    const before = this.edits
    try {
      if (again) this.edits = this.edits.filter((e) => e !== again)
      const start = again ? again.literal : { index, was }
      if (start.was === next) return { files: [file], select: null }
      const code = this.current(file)
      const place = findSaid(file, code, start.was)[start.index]
      if (!place) throw new EditError('Этот текст в коде уже другой. Обновите страницу редактора.')
      const after = isProse(file) ? writeProse(file, code, place, next) : writeLiteral(code, place, next)
      const done = this.stagePatches([{ file, before: code, after }], null, next)
      Object.assign(this.edits.at(-1), { literal: { index: start.index, was: start.was, value: next, at: findSaid(file, after, next).findIndex((s) => s.end > place.start) }, ...(id && { id }) })
      return done
    } catch (error) {
      this.edits = before
      throw error
    }
  }

  /**
   * A thing of a list goes to another place in it, gets a copy, goes away, or is told something else, like how wide it is. Doing the same again goes on with the same edit.
   * @param {{ file: string, path: string, index: number, was: string, act: 'move' | 'copy' | 'remove' | 'set', to?: number, into?: string, key?: string, value?: string | number | boolean | null, said?: string, name: string, id?: string }} input
   *   `to` is its place, and a copy without one comes right after it. `was` is what the code says of it, `into` the way to another list that it goes to, `key` and `value` what it is told, null when nothing any more, `said` the words it is called by on the page, and `id` the element that shows the list
   */
  stageList({ file, path: way, index, was, act, to, into = way, key, value, said, name, id }) {
    this.writable(file)
    const mod = this.isModule(file) ? this.read(file) : null
    const before = this.edits
    const mine = before.filter((e) => e.file === file && (!mod || e.rev === mod.rev))
    const last = mine.at(-1)
    const isSame = { move: () => (last.into?.path ?? last.path) === way && last.to === index && last.was === was, set: () => last.path === way && last.index === index && last.key === key }[act]
    const again = isSame && last?.type === 'list' && last.act === act && isSame() ? last : null
    const rest = mine.filter((e) => e !== again)
    const draft = mod ? fold(mod, rest).draft : { code: foldText(file, this.disk(file), rest).code }
    const pair = newId()
    const from = again ? { path: again.path, index: again.index } : { path: way, index }
    const isHome = into === from.path
    try {
      const copied = act === 'copy' ? this.copyWords(thingAt(file, draft.code, { path: way, index, was }), said, pair) : null
      const goal = act === 'set' ? { key, value } : to !== undefined && { to, ...(!isHome && { into: placeIn(file, draft.code, into, to) }) }
      const edit = { type: 'list', uid: newId(), file, rev: mod?.rev ?? '', ...from, was: again?.was ?? was, act, ...goal, ...(copied?.files.length && { keys: copied.keys, pair }), name, ...(id && { id }), ...(again && { uid: again.uid, v: (again.v ?? 0) + 1 }) }
      if (mod) {
        this.sources[mod.rev] = mod.code
        play(draft, edit)
      } else changeText(file, draft.code, edit)
      // Moved back to where it was, it has not moved, and told what it was told before, it is told nothing.
      const isBack = again && (act === 'move' ? isHome && again.index === to : (toldIn(thingAt(file, draft.code, again).body).props[key] ?? null) === value)
      this.edits = [...this.edits.filter((e) => e !== again), ...(isBack ? [] : [edit])]
      return { files: [file, ...(copied?.files ?? [])], select: null }
    } catch (error) {
      this.edits = before
      throw error
    }
  }

  /**
   * Another colour where the code says one: a name that it has for it, or a `text` of its own. Changing the same one again goes on with the same edit.
   * Other settings that the code chooses are written the same way.
   * @param {{ name: string, by?: string, said?: string, text?: string, code?: string, at?: string[], also?: import('./paints.js').Place[] } & import('./paints.js').Place} input
   *   `name` is the attribute, `by` the block that shows it, `said` what the new colour is called, `at` the case that a setting is chosen for, and `also` are other places with the same colour, like the stops of a gradient
   */
  stagePaint({ name, by, said, text, code, at: cases, also = [], ...first }) {
    const before = this.edits
    const pair = also.length ? newId() : null
    const given = { name, ...(by && { by }), ...(said && { said }), ...(cases && { at: cases }), ...(code === undefined ? { text } : { code }) }
    try {
      for (const [i, { file, id, way, was }] of [first, ...also].entries()) {
        this.writable(file)
        const mod = this.isModule(file) ? this.read(file) : null
        if (mod) this.sources[mod.rev] = mod.code
        const mine = mod ? this.editsFor(mod) : this.edits.filter((e) => e.file === file)
        const run = (edits) => {
          const { draft, code = draft.code, failed } = mod ? fold(mod, edits) : foldText(file, this.disk(file), edits)
          return { code, failed: failed.size }
        }
        const edit = { type: 'paint', uid: newId(), file, rev: mod?.rev ?? '', ...(id && { id }), way, was, ...given, ...(pair && { pair }), ...(i && { quiet: true }) }
        const [now, next] = [mine, [...mine, edit]].map(run)
        if (next.failed > now.failed) throw new EditError(CHANGED)
        const { text: former, code: _, said: __, ...old } = mine.findLast((e) => e.type === 'paint' && e.id === id && isSameWay(e.way, way)) ?? {}
        const at = mine.findIndex((e) => e.uid === old.uid)
        const others = at < 0 ? [mine] : [mine.toSpliced(at, 1), mine.with(at, { ...old, ...given, v: (old.v ?? 0) + 1 })]
        // The type of a table has taken in the value of before, and without that edit it does not.
        const gist = ({ code }) => (cases ? code.replace(/ \| (['"])([^'"]*)\1/g, (all, _, value) => (value === former ? '' : all)) : code)
        const isSame = (list) => gist(run(list)) === gist(next) && run(list).failed <= now.failed
        this.edits = [...this.edits.filter((e) => !mine.includes(e)), ...(others.find(isSame) ?? [...mine, edit])]
      }
      return { files: [...new Set([first, ...also].map(({ file }) => file))], select: null }
    } catch (error) {
      this.edits = before
      throw error
    }
  }

  /** Another icon in a file without markup. Changing the same one again goes on with the same edit. */
  stageIcon({ type, file, way, was, name, source, from }) {
    this.writable(file)
    const last = this.edits.findLast((e) => e.file === file)
    const again = last?.type === 'icon' && last.way === way && last.source === (from ?? source) && last.name === was ? last : null
    const rest = this.edits.filter((e) => e !== again)
    const { code } = foldText(file, this.disk(file), rest.filter((e) => e.file === file))
    const edit = { type, uid: newId(), file, rev: '', way, was, name, source, from, apart: this.iconApart(parseModule(file, code), { source, name }), ...(again && { uid: again.uid, v: (again.v ?? 0) + 1, was: again.was, from: again.from ?? again.source }) }
    changeIconIn(file, code, edit)
    // The one that was there at first is back.
    this.edits = edit.was === edit.name && (edit.from ?? source) === source ? rest : [...rest, edit]
    return { files: [file], select: null }
  }

  /**
   * Another value for a colour of the whole site, or for its corners. Changing the same one again goes on with the same edit.
   * @param {{ type: 'token', file: string, way: string[], value: string, name: string, theme?: string, also?: { file: string, way: string[] }[] }} input
   *   `also` are other places that say the same: a dark theme may stand there for those who choose it, and once more for those whose computer does
   */
  stageToken({ type, file, way, value, name, theme, also = [] }) {
    const spots = [{ file, way }, ...also]
    const isMine = (e) => e.type === 'token' && spots.some((one) => one.file === e.file && isSameWay(one.way, e.way))
    const before = this.edits
    // What has been written over it since stands on it.
    const mine = before.filter((e, i) => isMine(e) && !before.slice(i).some((one) => one.file === e.file && one.type === 'patch'))
    const [last] = mine
    if (last?.beside) {
      this.edits = before.with(before.indexOf(last), { ...last, value, v: (last.v ?? 0) + 1 })
      return { files: [last.file], select: null }
    }
    const pair = last?.pair ?? newId()
    /** The colour that has come to the palette for this one goes with it, unless another one has taken it since. */
    const came = before.find((e) => e.beside && e.pair === pair && !before.some((one) => one.type === 'token' && !mine.includes(one) && one.value === e.way.at(-1)))
    const gone = [...mine, came]
    const made = []
    const put = (at, more) => {
      this.writable(at.file)
      const mod = this.isModule(at.file) ? this.read(at.file) : null
      if (mod) this.sources[mod.rev] = mod.code
      const edit = { type, uid: newId(), rev: mod?.rev ?? '', pair, ...more, file: at.file, way: at.way, ...(made.length && { quiet: true }) }
      this.edits = [...this.edits, edit]
      if (this.stale().has(edit)) throw new EditError(this.refusedBy(edit) ?? 'Этого места в теме сайта больше нет.')
      return edit
    }
    try {
      this.edits = before.filter((e) => !gone.includes(e))
      for (const spot of spots) {
        const was = this.toldAt(spot)
        // A theme that goes by the names of a palette cannot have a colour of its own.
        const own = this.paints?.wordFor(spot, value)
        const raw = !own && !isStyled(spot.file) && isColor(value) && !isColor(was ?? '') ? rawFor(this.skin().raw, was, value) : null
        const next = raw?.name ?? own?.value ?? value
        if (next === (was ?? '')) continue
        made.push(put(spot, { value: next, ...(own?.isName && { isName: true }), was, name, ...(theme && { theme }), ...(!made.length && last && { uid: last.uid, v: (last.v ?? 0) + 1 }) }))
        if (raw?.beside) made.push(put(raw, { value, beside: raw.beside, name: raw.name, quiet: true }))
      }
      const rest = this.edits.filter((e) => !made.includes(e))
      const at = last ? before.slice(0, before.indexOf(last)).filter((e) => !gone.includes(e)).length : rest.length
      this.edits = rest.toSpliced(at, 0, ...made)
      return { files: [...new Set([...gone.filter(Boolean), ...made].map((e) => e.file))], select: null }
    } catch (error) {
      this.edits = before
      throw error
    }
  }

  /** What stands now at a place that the skin has told of. */
  toldAt({ file, way }) {
    return valueAt(file, this.current(file), way)?.value
  }
  /** The words by which the code has said no to an edit. A stylesheet has none. */
  refusedBy(edit) {
    const steps = this.isModule(edit.file) ? this.read(edit.file).steps : []
    return steps?.find(({ json, error }) => error && json === JSON.stringify(edit))?.error.message ?? null
  }

  /** The copy of a thing has words of its own from the start: whoever calls it something else does not mean the other one. What many places say stays one phrase, unless it is the name of the thing. */
  copyWords({ said: labels }, name, pair) {
    const all = this.phrases()
    const keys = {}
    const files = []
    const codes = this.codes(all)
    for (const { text } of labels) {
      const [found] = text in keys ? [] : findPhrases(all, [text], [name])
      const phrase = found?.named && all.phrases.find((p) => p.key === found.key)
      if (!phrase || (!found.shown && this.sharing(phrase, codes, []).uses > 1)) continue
      const { forms, renamed } = this.keyBeside(all, Object.values(phrase.layers)[0].at(-1))
      keys[text] = renamed(text)
      for (const form of forms)
        for (const [locale, list] of Object.entries(form.layers)) {
          const { space, path: at, value } = list.at(-1)
          if (value) files.push(...this.putPhrase({ space, path: [...at.slice(0, -1), renamed(at.at(-1))], locale, value, after: at.at(-1), pair, quiet: true }).files)
        }
    }
    return { keys, files }
  }

  /** Every file of the drafts with its drafted contents. Pictures are no code, and have none. */
  drafted() {
    return [...new Set(this.edits.filter((e) => e.type !== 'asset').map((e) => e.file))].map((file) => ({ file, code: this.draftOf(file) }))
  }
  draftOf(file) {
    const mine = this.edits.filter((e) => e.file === file)
    if (!this.isModule(file)) return foldText(file, this.disk(file), mine).code
    const mod = this.read(file)
    return output(mod, fold(mod, mine.filter((e) => e.rev === mod.rev)).draft)
  }

  /** Index of an earlier edit of the same thing, or -1. Nothing that rebuilds the element may stand between. */
  continued(edit, edits) {
    const same = (e) =>
      e.type === edit.type &&
      (edit.type === 'text' ? e.id === edit.id && e.index === edit.index
      : edit.type === 'prop' ? e.id === edit.id && e.name === edit.name
      : edit.type === 'class' ? e.target === edit.target
      : edit.type === 'picture' ? e.id === edit.id && e.name === edit.name && e.at === edit.at && e.way === edit.way
      : edit.type === 'icon' ? e.id === edit.id && e.way === edit.way
      : false)
    const at = edits.findLastIndex(same)
    // What all looks of a block have in common may have been changed in another one since.
    if (edit.type === 'class' && (![undefined, edit.alone].includes(edits[at]?.alone) || String(edits[at]?.picked ?? []) !== String(edit.picked ?? []))) return -1
    const rebuilt = edits.findLastIndex((e) => !['text', 'prop', 'phrase', 'class', 'variant', 'picture', 'icon'].includes(e.type) && (e.id === edit.id || e.id === edit.target || e.type === 'insert' || e.type === 'duplicate'))
    if (at > rebuilt) return at
    // Dragging the same block again just changes where it lands.
    return edit.type === 'move' && edits.at(-1)?.type === 'move' && edits.at(-1).id === edit.id ? edits.length - 1 : -1
  }

  /** What a template of Angular gets from a package. How that is written there has to be known before any class takes it. */
  taking(live, { name, source }) {
    if (langOf(live) !== 'angular') return {}
    const one = { source, imported: name }
    this.selectors.take(one)
    if (!this.selectors.waysOf(`${source}#${name}`).length) throw new EditError('Такой иконки в наборе нет.')
    return { takes: [one] }
  }

  /** Fill in what the server knows and the editor does not. */
  async prepare(edit, live, mods) {
    // The first import of a page gives it a script, and that is to be one like those of the other files.
    if (live.sfc && !live.sfc.setup && this.hasTypes(mods)) edit.typed = live.sfc.typed = true
    if (edit.type === 'text') edit.was = live.elements.get(edit.id)?.texts.find((t) => t.index === edit.index)?.value
    const [from, to] = [edit.id, edit.place && addressOf(edit.place)].map((id) => live.elements.get(id))
    if (edit.type === 'move' && from && to && from.owner !== to.owner) {
      const node = from.whole ?? from.node
      await this.checkEnd(await this.keysIn(live, mods, within(node)), `${live.file}#${to.owner}`, mods)
      // Two classes of Angular may stand in one file, and each of them knows only what it has taken.
      if (langOf(live) === 'angular') Object.assign(edit, bringing(helpsIn(live, from), node, live, to.owner))
    }
    const styled = edit.type === 'class' && live.elements.get(edit.target)
    if (styled && !styled.hasClassName) {
      const [file, name] = (await this.componentKey(styled.tag, live, mods))?.split('#') ?? []
      if (mods.get(file)?.components.get(name)?.takesClass === false) throw new EditError(`Вид ${name} меняется только внутри него. Откройте его или оберните в ряд.`)
      if (file && langOf(live) === 'astro') edit.kind = kindOfTag(file)
    }
    // An app on React Native ends with an error there.
    const isLaying = edit.type === 'class' && this.known.native && Object.entries(edit.changes).some(([key, value]) => value !== null && /(^|\/)(items|justify)$/.test(key))
    if (isLaying && live.elements.has(edit.target) && (await this.scrolls(live.elements.get(edit.target).tag, live, mods))) throw new EditError('Прокрутке нельзя задать выравнивание: на телефоне приложение упадёт. Выровняйте то, что внутри неё.')
    const holder = edit.place?.into && live.elements.get(edit.place.into)
    if (holder) {
      const [file, name] = (await this.componentKey(holder.tag, live, mods))?.split('#') ?? []
      if (mods.get(file)?.components.get(name)?.takesChildren === false) throw new EditError(`Внутрь ${name} ничего не положить: он показывает только своё.`)
    }
    if (edit.type === 'picture' && edit.drawn) edit.code = dialectOf(live).markup(edit.code)
    if (edit.type === 'icon') Object.assign(edit, { apart: this.iconApart(live, edit) }, edit.id && this.taking(live, edit))
    if (edit.type === 'variant') {
      const cva = [...live.cvas.values()].find((c) => c.id === edit.cva)
      if (cva?.groups[edit.group]?.[edit.name]) throw new EditError(`Вариант «${edit.name}» уже есть.`)
      if (!/^[a-z][\w-]*$/i.test(edit.name)) throw new EditError('Имя варианта: латиница, цифры и дефис, начиная с буквы.')
      if (/[\\\n]|\$\{/.test(edit.classes)) throw new EditError('Недопустимые символы в классах.')
    }
    if (edit.type === 'wrap') {
      if (!Object.hasOwn(WRAPS, edit.direction)) throw new EditError('Неизвестное направление.')
      const [classes, style] = WRAPS[edit.direction]
      Object.assign(edit, this.theme().native ? boxFor(this, edit.direction, live) : this.theme().mute ? { style } : { classes })
    }
    if (edit.type === 'replace') {
      const [file, name] = edit.componentKey.split('#')
      const component = mods.get(file)?.components.get(name)
      const element = live.elements.get(edit.id)
      if (!element || !component) throw new EditError('Элемент или компонент не найден.')
      await this.checkEnd([edit.componentKey], `${live.file}#${element.owner}`, mods)
      Object.assign(edit, await this.wanted(edit.componentKey, live, mods))
      if (langOf(live) === 'astro') edit.kind = kindOfTag(file)
      // A button of shadcn-svelte is a link by itself as soon as it has an address, and so is many a one of Astro.
      if (langOf(live) === 'angular') Object.assign(edit, bringingNew([edit.componentKey]))
      const isLink = (langOf(live) === 'angular' && writtenAs(edit.componentKey, element.node.said)?.tag === element.node.said) || /^(svelte|astro)$/.test(langOf(mods.get(file))) && element.tag === 'a' && [...mods.get(file).elements.values()].some((e) => e.tag === 'a' || (e.tag === 'Tag' && /['"]a['"]/.test(mods.get(file).code)))
      edit.wrap = this.kindOf(name) === 'Button' && !isLink && !['button', 'div', 'span'].includes(element.tag)
      if (edit.wrap && !component.asChild) throw new EditError(`${name} в этом проекте не бывает ссылкой, поэтому заменить её на него нельзя.`)
    }
    if (edit.type === 'insert') {
      // A block carried over from another file comes ready.
      if (edit.needs) {
        if (!edit.lang) edit.code = dialectOf(live).markup(edit.code)
        return
      }
      edit.needs = []
      const theirs = new Set()
      /** Which component a name is. */
      const called = new Map()
      if (edit.icon) {
        const { name, source, props, paint } = edit.icon
        Object.assign(edit, this.taking(live, { name, source }))
        const need = needOf({ name, source, apart: this.iconApart(live, { name, source }) }, langOf(live))
        // The name that the app has for its colour, where that can be said there.
        const said = paint && this.paints ? await this.paints.say(live, live.elements.get(edit.place.into ?? edit.place.before ?? edit.place.after).node, paint) : null
        edit.needs.push(need, ...(said?.needs ?? []))
        if (said?.hooks) edit.hooks = said.hooks
        const told = { ...(isLetters(source) && { name }), ...props }
        if (said?.text) delete told.color
        edit.code = tagOf(need.component, told, said?.text ? [`color={${said.text}}`] : [])
        called.set(need.component, `${source}#${name}`)
        if (isOfReact(source)) theirs.add(need.component)
      } else if (edit.block && this.theme().native) Object.assign(edit, await plainBlock(this, edit.block, live, mods, edit.place))
      else if (edit.block) edit.code = Object.hasOwn(BLOCKS, edit.block) ? BLOCKS[edit.block](this.theme().mute) : null
      else {
        const [file, name] = edit.componentKey.split('#')
        const home = mods.has(file) ? this.familyOf(mods.get(file), mods) : null
        if (!this.importedAs) await this.model()
        const button = this.buttonFor(file, mods)
        const { told, inside } = edit
        const text = told && this.theme().native ? await wordsFor(this, live, mods, edit.place) : null
        let isText = false
        const textOf = (between) => ((isText = true), text.tag(between))
        const made = !home ? null : told ? { code: tagTold(live, name, this.filed({ is: 'thing', of: told }).of, inside, text ? textOf : undefined), parts: [name] } : template(name, home, button, langOf(live))
        if (isText) edit.needs.push(text.need)
        // From here on the code has it.
        delete edit.told
        delete edit.inside
        edit.code = made?.code
        if (made && langOf(live) === 'astro' && langOf(home) === 'jsx') {
          edit.code = alive(name, made, home)
          for (const part of [...made.parts, 'Button']) theirs.add(part)
        }
        if (made?.button) edit.needs.push({ ...(await this.wanted(button.key, live, mods)), ...(button.looks && { component: button.looks, imported: button.looks }) })
        const keys = (made?.parts ?? []).map((part) => `${home.home?.get(part) ?? file}#${part}`)
        await this.checkEnd(keys, `${live.file}#${to?.owner}`, mods)
        for (const key of keys) edit.needs.push(await this.wanted(key, live, mods))
        const all = [...keys, ...(made?.button ? [button.key] : [])]
        for (const key of all) called.set(key.split('#')[1], key)
        if (langOf(live) === 'angular') Object.assign(edit, bringingNew(all))
        if (made && this.theme().native) {
          const { code, needs } = await wordsInTexts(this, edit.code, called, live, mods, edit.place)
          edit.code = code
          edit.needs.push(...needs)
        }
      }
      if (!edit.code) throw new EditError('Этот компонент нельзя вставить сам по себе.')
      edit.code = dialectOf(live).markup(edit.code, theirs, called)
    }
  }

  /** A file by the name that the framework gives to a folder: `~/lib/a.ts`. Null when there is none, and then it is called from where it is needed. */
  shortest(file) {
    const [name, folder] = Object.entries(this.known.folders ?? {}).filter(([, folder]) => file.startsWith(folder)).sort((a, b) => b[1].length - a[1].length)[0] ?? []
    return name ? name + file.slice(folder.length) : null
  }

  /** Whether most components of Vue or Svelte here are written in TypeScript. */
  hasTypes(mods) {
    const scripted = [...mods.values()].filter(({ sfc }) => sfc?.setup ?? sfc?.plain)
    return scripted.filter((mod) => isTyped(mod)).length * 2 > scripted.length
  }

  /** How a folder with an index is imported. Where a script is no TypeScript, not every version of Vite knows that `index.js` may mean index.ts. */
  *waysTo(folder, index, live) {
    const end = langOf(live) === 'svelte' && (index.endsWith('.js') || isTyped(live)) ? '/index.js' : ''
    const near = relativeImport(live.file, folder)
    if (this.options.alias && `${folder}/`.startsWith(`${this.uiDir}/`)) yield this.options.alias + folder.slice(this.uiDir.length) + end
    const named = near.startsWith('../') && this.shortest(`${folder}/`)
    if (named) yield named.slice(0, -1) + end
    yield near + end
  }

  /** The file that gives all parts of a component of Vue or Svelte by their names. */
  indexOf(file, mods) {
    const folder = path.posix.dirname(file)
    return (mods.get(file)?.sfc && ['ts', 'js'].map((end) => `${folder}/index.${end}`).find((one) => this.exists(one))) || null
  }

  /** `<Card.Header>`: how shadcn-svelte calls a part of a component that has several. Null for one that stands alone, and where nobody calls it so. */
  async partOf(key, mods) {
    const [file] = key.split('#')
    const index = langOf(mods.get(file) ?? {}) === 'svelte' ? this.indexOf(file, mods) : null
    const given = index ? this.moduleOf(index, mods)?.exports : null
    if (!given?.has('Root')) return null
    const folder = path.posix.dirname(file)
    if ([...mods.keys()].filter((one) => path.posix.dirname(one) === folder && isSfc(one)).length < 2) return null
    // The whole of it has the longest name of all: "Card" of "Card", "CardHeader" and "CardTitle".
    const root = await this.exported(index, 'Root', mods)
    const whole = root ? mods.get(root.split('#')[0])?.sfc.name : pascal(path.posix.basename(folder))
    for (const [part, local] of given) if (part === local && /^[A-Z]/.test(part) && (await this.exported(index, part, mods)) === key) return { index, whole, part }
    return null
  }

  /** A file as others call it: on React Native one for a certain platform goes by the same name as that for all, and no file by its ending. */
  asImported(file) {
    return this.known.native ? plainly(file).replace(/\.[cm]?[jt]sx?$/, '') : file
  }

  /** How to import a component into this module. */
  async wanted(key, live, mods) {
    const [file, name] = key.split('#')
    if (file === live.file || langOf(live) === 'angular') return { component: name, importPath: null }
    if (!this.canHold(live.file, file)) throw new EditError(`${name} сюда не поставить: он и этот блок сделаны на разных фреймворках. Такие компоненты соединяет только страница или компонент Astro.`)
    if (!this.importedAs) await this.model()
    const said = this.importedAs.get(key)
    const whole = said && said.imported !== '*' ? null : await this.partOf(key, mods)
    if (whole) {
      const here = []
      for (const i of live.imports) if (i.imported === '*' && (await this.resolveFile(i.source, live.file)) === whole.index) here.push(i.source)
      let importPath = said?.source
      if (!importPath) for (const source of this.waysTo(path.posix.dirname(file), whole.index, live)) if ((await this.resolveFile((importPath = source), live.file)) === whole.index) break
      return { component: name, imported: '*', part: whole.part, whole: said?.local ?? whole.whole, importPath, resolved: here }
    }
    const resolved = []
    for (const i of live.imports) if ((await this.componentKey(i.local, live, mods, true)) === key) resolved.push(i.source)
    // Under this name every file has it already.
    const called = live.sfc && this.called.get(key)
    if (called) return { component: name, importPath: null, local: called }
    const known = said
    // Without an example in the project: the alias it uses for the folder next door, or a relative path.
    const cousin = [...this.importedAs].find(([k]) => path.posix.dirname(k.split('#')[0]) === path.posix.dirname(file))
    const given = this.asImported(file)
    const base = (f) => path.posix.basename(f).replace(/\.[jt]sx?$/, '')
    const alias = this.options.alias && given.startsWith(`${this.uiDir}/`) && this.options.alias + given.slice(this.uiDir.length).replace(/\.[jt]sx$/, '')
    const exports = mods.get(file).exports
    const imported = known?.imported ?? (exports.get(name) === name ? name : [...exports].find(([, local]) => local === name)?.[0]) ?? name
    const guesses = [known?.source, cousin && `${path.posix.dirname(cousin[1].source)}/${base(given)}`, cousin && `${cousin[1].source}/${base(given)}`, alias]
    // The folder of a component of Vue or Svelte gives all its parts by their names.
    const index = this.indexOf(file, mods)
    if (index && known?.imported !== name) {
      for (const source of this.waysTo(path.posix.dirname(file), index, live)) if ((await this.exported(await this.resolveFile(source, live.file), name, mods, true)) === key) return { component: name, imported: name, importPath: source, resolved }
    }
    const near = relativeImport(live.file, given)
    let importPath = (near.startsWith('../') && this.shortest(given)?.replace(/\.[jt]sx?$/, '')) || near
    // A guess counts only if it leads to this very component.
    for (const source of guesses.filter(Boolean)) {
      if ((await this.exported(await this.resolveFile(source, live.file), imported, mods, true)) !== key) continue
      importPath = source
      break
    }
    return { component: name, imported, importPath, resolved }
  }

  /**
   * Run a change to the drafts and remember the state before it. All of it is made, or nothing. One that `goesOn` only says the last step in another way, and is
   * taken back together with it.
   */
  async track(change, goesOn = false) {
    const { edits, sources } = this
    const before = structuredClone(edits)
    try {
      const result = await change()
      this.keepNames(before)
      const more = this.keepUses(true)
      if (JSON.stringify(before) !== JSON.stringify(this.edits) && !(goesOn && this.past.length)) this.remember({ edits: before })
      return Array.isArray(result) ? [...new Set([...result, ...more])] : result
    } catch (error) {
      Object.assign(this, { edits, sources })
      throw error
    }
  }

  /**
   * A template of Angular knows only the components that its class takes, or the module of that. When these stand in other files, such a file changes along with
   * the template: `uses` is an edit that nobody has made and nobody is told of. It goes when the template needs nothing of it any more.
   * @param {boolean} [isStrict] refuses what has just come into a template when its class cannot take it
   * @returns {string[]} the files that are others now
   */
  keepUses(isStrict = false) {
    if (this.lang !== 'angular' || !this.edits.length) return []
    let { mods } = this.scan()
    const print = () => JSON.stringify([this.edits.map((e) => [e.uid, e.v, e.rev]), [...mods].map(([file, { rev }]) => [file, rev])])
    if (this.kept?.print === print()) return []
    const before = this.edits
    const isUses = (e) => e.type === 'uses'
    const last = derived(before)
    this.edits = before.filter((e) => !last.has(e))
    if (last.size) ({ mods } = this.scan())
    /** What each class has to take for the templates that stand in other files. */
    const asks = new Map()
    /** Why a template does not get something, by the file. */
    const lacks = new Map()
    for (const file of new Set(this.edits.map((e) => e.file))) {
      const mod = mods.get(file)
      if (langOf(mod ?? {}) !== 'angular') continue
      for (const { file: home, lacks: why = [], ...ask } of asksOf(this.live(mod), mod)) {
        if (why.length) lacks.set(file, [...(lacks.get(file) ?? []), ...why])
        if (home !== file && mods.has(home)) asks.set(home, [...(asks.get(home) ?? []), ask])
      }
    }
    // What Claude has written stays as it is, and Angular tells what is wrong with it.
    for (const [file, all] of isStrict ? lacks : []) {
      const why = this.edits.findLast((e) => e.file === file).type !== 'patch' && all.find((one) => !this.kept?.lacks.get(file)?.includes(one))
      if (why) throw new EditError(why)
    }
    for (const [file, wanted] of asks) {
      const mod = mods.get(file)
      const known = [...last].find((e) => e.file === file)
      const edit = { type: 'uses', uid: known?.uid ?? newId(), file, rev: mod.rev, name: '', quiet: true, asks: wanted }
      try {
        play(this.live(mod), edit)
      } catch (error) {
        if (!(error instanceof EditError)) throw error
        const isNew = ({ owner, add }) => add.some((one) => !this.kept?.asks.get(file)?.some((ask) => ask.owner === owner && ask.add.some((was) => was.imported === one.imported && was.importPath === one.importPath)))
        // What stands there already is another story: somebody has changed the class since then, and Angular tells what is wrong with it.
        if (isStrict && wanted.some(isNew)) throw error
        continue
      }
      this.sources[mod.rev] = mod.code
      this.edits = [...this.edits, edit]
    }
    this.meetClasses(this.files())
    this.kept = { print: print(), asks, lacks }
    const [was, now] = [before, this.edits].map((edits) => (file) => JSON.stringify(edits.filter((e) => isUses(e) && e.file === file).map((e) => e.asks)))
    return [...new Set([...before, ...this.edits].filter(isUses).map((e) => e.file))].filter((file) => was(file) !== now(file))
  }

  /** Refuses a change that takes away what other blocks of a template of Angular name: the `<input #field>` that a button puts the cursor in. `before` are the drafts without it. */
  keepNames(before) {
    if (this.lang !== 'angular') return
    const known = new Set(before.map(({ uid }) => uid))
    const files = new Set(this.edits.flatMap((e) => (/^(move|remove|replace)$/.test(e.type) && !known.has(e.uid) ? e.file : [])))
    if (!files.size) return
    const { mods } = this.scan()
    for (const file of files) {
      const mod = mods.get(file)
      if (langOf(mod ?? {}) !== 'angular') continue
      const names = lostNames(fold(mod, before.filter((e) => e.file === file && e.rev === mod.rev)).draft, this.live(mod))
      if (!names.length) continue
      const isMoved = this.edits.some((e) => e.file === file && !known.has(e.uid) && (e.type === 'move' || e.to))
      throw new EditError(isMoved
        ? `К этому обращаются по имени ${names.join(', ')}, а на новом месте его не найдут. Перенесите вместе с ним и то, чему оно нужно, или попросите Claude в чате.`
        : `К этому обращаются по имени ${names.join(', ')}, и без него страница работать не будет. Уберите сначала то, чему оно нужно, или попросите Claude в чате.`)
    }
  }

  /** Whether the page can be made with an edit shows only once it is there. A site always can, and tells of a mistake itself. */
  async made(done) {
    return done
  }

  /** Why a change to the drafts would be refused, or null. Nothing stays of it. */
  async refusal(change) {
    const { edits, sources } = this
    try {
      await change()
      this.keepNames(edits)
      return null
    } catch (error) {
      if (error instanceof EditError) return error.message
      throw error
    } finally {
      Object.assign(this, { edits, sources })
    }
  }

  /** What is in the files and in no commit yet, in the words it had as a draft: by now its blocks may be gone. A file that is written for the first time after a commit starts anew. */
  told(written) {
    let told = []
    for (const { edits, files = {}, said = {} } of this.past) {
      told = told.filter(({ file }) => !files[file]?.first)
      told.push(...edits.filter((e) => files[e.file] && written.has(e.file) && said[e.uid]).map(({ uid, file }) => ({ uid, file, ...said[uid] })))
    }
    return told
  }

  remember(step) {
    this.past = [...this.past, step].slice(-HISTORY)
    this.future = []
  }

  /**
   * Step back (or forward) through draft states. An applied draft also takes its files back.
   * @returns {{ drafts: string[], files: string[] }} the files that look different from now on, and those that have been written
   */
  travel(from, to, back = true) {
    const step = this[from].at(-1)
    if (!step) return { drafts: [], files: [] }
    /** Of a picture the history knows only where it is kept. */
    const isNow = (file, was) => (was?.kept ? this.exists(file) && isSame(this.raw(file), was.kept) : (this.exists(file) ? this.disk(file) : null) === was)
    for (const [file, { before, after }] of Object.entries(step.files ?? {})) {
      if (!isNow(file, back ? after : before)) {
        throw new EditError('После «Применить» этот код изменили ещё раз, поэтому вернуть его нельзя.')
      }
    }
    const contents = (one) => (one?.kept ? this.assets.read(one.kept) : one)
    this.putAll(Object.entries(step.files ?? {}).map(([file, step]) => {
      const [before, after] = [step.before, step.after].map(contents)
      return back ? { file, before: after, after: before } : { file, before, after }
    }))
    const [was, files] = [this.edits, Object.keys(step.files ?? {})]
    this[from] = this[from].slice(0, -1)
    this[to] = [...this[to], { ...step, edits: was }]
    this.edits = step.edits
    const [had, has] = [was, this.edits].map((edits) => (file) => JSON.stringify(edits.filter((e) => e.file === file)))
    const drafted = [...new Set([...was, ...this.edits].map((e) => e.file))]
    return { drafts: drafted.filter((file) => files.includes(file) || had(file) !== has(file)), files }
  }

  /** Where a file is on the disk, if it may be changed: nothing is written outside of the project, or where letters would be spoiled. A picture has none. */
  writable(file, picture = false) {
    const full = path.join(this.root, file)
    if (![this.root, this.src].some((dir) => full.startsWith(dir + path.sep))) throw new EditError(`Файл ${file} не из этого проекта.`)
    if (!picture && fs.existsSync(full) && !isUtf8(fs.readFileSync(full))) throw new EditError(`Файл ${file} сохранён в старой кодировке. Чтобы не испортить в нём буквы, пересохраните его в UTF-8.`)
    return full
  }

  put(file, code) {
    const full = this.writable(file, isPicture(file))
    let dir = path.dirname(full)
    if (code === null) {
      fs.rmSync(full)
      // A folder that was made only for it goes too.
      for (; this.folders.has(dir) && !fs.readdirSync(dir).length; dir = path.dirname(dir)) {
        fs.rmdirSync(dir)
        this.folders.delete(dir)
      }
      return
    }
    const first = fs.mkdirSync(dir, { recursive: true })
    if (first) for (; dir.length >= first.length; dir = path.dirname(dir)) this.folders.add(dir)
    fs.writeFileSync(full, code)
  }

  /** Write all of the files or none: a block on its way from one to another would be in both. */
  putAll(files) {
    files.forEach(({ file, after }, i) => {
      try {
        this.put(file, after)
      } catch (error) {
        for (const one of files.slice(0, i + 1)) {
          try {
            this.put(one.file, one.before)
          } catch {} // What could not be written is as it was.
        }
        throw error instanceof EditError ? error : new EditError(`Не получилось записать ${file} (${error.code ?? error.message}). Файлы остались как были.`)
      }
    })
  }

  /**
   * Drop an edit, with all that was made together with it, or with what cannot stand without it.
   * Of an edit of classes a part can go: `changes` put these properties back.
   */
  unstage(uid, changes) {
    const edit = this.edits.find((e) => e.uid === uid)
    if (edit && changes) {
      const next = { ...edit, v: (edit.v ?? 0) + 1, changes: { ...edit.changes, ...changes } }
      if (changeClasses(edit.was, next.changes) !== tokens(edit.was).join(' ')) {
        this.edits = this.edits.map((e) => (e === edit ? next : e))
        return [edit.file]
      }
    }
    // Words that a phrase of its own got after the others: it keeps the ones it began with.
    if (edit?.type === 'locale' && edit.was !== undefined) {
      const { was, from: _, ...rest } = edit
      this.edits = this.edits.map((e) => (e === edit ? { ...rest, v: (edit.v ?? 0) + 1, value: was, quiet: true } : e))
      return [edit.file]
    }
    // Translations go together with the words that they were made from.
    const follows = (e) => e.type === 'locale' && e.from !== undefined && edit?.type === 'locale' && edit.from === undefined && e.space === edit.space && e.path.join() === edit.path.join()
    const files = []
    const next = [uid, ...this.edits.filter(follows).map((e) => e.uid)]
    while (next.length) {
      const before = this.edits
      files.push(...this.unstageOne(next.pop()))
      const gone = before.filter((e) => !this.edits.includes(e))
      // The rules for a class that no place has any more are about nothing.
      const names = gone.filter((e) => e.type === 'wear' && !this.edits.some((one) => one.type === 'wear' && one.name === e.name)).map((e) => `.${e.name}`)
      const ruled = this.edits.filter((e) => e.type === 'rule' && names.some((name) => e.selector.split(/(?=[\s.:>+~[])/).includes(name)))
      next.push(...[...goingWith(this.edits, gone), ...ruled].map((e) => e.uid))
    }
    return files
  }

  unstageOne(uid) {
    const edit = this.edits.find((e) => e.uid === uid)
    if (!edit) return []
    if (!this.isModule(edit.file)) {
      this.edits = this.edits.filter((e) => e !== edit)
      return [edit.file]
    }
    const { mods } = this.scan()
    const mod = mods.get(edit.file)
    const failedBefore = mod ? fold(mod, this.editsFor(mod)).failed : new Set()
    const files = [edit.file]
    this.edits = this.edits.filter((e) => e !== edit)
    if (mod) {
      // Edits inside something that is no longer on the page go with it.
      const { failed } = fold(mod, this.editsFor(mod))
      const lost = this.edits.filter((e) => failed.has(e) && !failedBefore.has(e))
      const gone = (e) => lost.includes(e) || lost.some((o) => o.type === 'phrase' && o.pair === e.pair)
      files.push(...this.edits.filter(gone).map((e) => e.file))
      this.edits = this.edits.filter((e) => !gone(e))
    }
    if (edit.type !== 'variant') return files
    // Instances that already use a dropped variant would break, so they go back as well.
    const gone = this.edits.filter((e) => (e.type === 'prop' && e.name === edit.group && e.value === edit.name) || (e.type === 'replace' && e.props[edit.group] === edit.name))
    this.edits = this.edits.filter((e) => !gone.includes(e))
    return [...files, ...gone.map((e) => e.file)]
  }

  /** New contents of every file with live edits. One that `isLocal` belongs to no commit, because git leaves it out. */
  async output() {
    this.keepUses()
    const out = []
    const stale = this.stale()
    for (const file of new Set(this.edits.map((e) => e.file))) {
      const edits = this.edits.filter((e) => e.file === file && !stale.has(e))
      if (!edits.length) continue
      const picture = this.asset(file)
      if (picture) {
        const before = this.raw(file)
        // The block that showed it may have been removed since then.
        if (before ? !isSame(before, picture.kept) : this.isNamed(file)) out.push({ file, before, after: this.assets.read(picture.kept), kept: picture.kept })
        continue
      }
      const before = this.exists(file) ? this.disk(file) : null
      if (!this.isModule(file)) {
        const after = foldText(file, before ?? '', edits).code
        if (after !== before) out.push({ file, before, after })
        continue
      }
      const mod = this.read(file)
      const code = output(mod, fold(mod, edits).draft)
      if (before === null || code !== before) out.push({ file, before, after: await this.formatted(file, mod.code, code) })
    }
    return out
  }

  /** Whether the code of the drafts still has a picture of theirs in it. */
  isNamed(file) {
    return this.drafted().some(({ code }) => names(code, file))
  }

  /** The project's own Prettier, when the file already followed it. */
  async formatted(file, before, after) {
    const full = path.join(this.root, file)
    try {
      const found = await import(pathToFileURL(createRequire(path.join(this.root, 'package.json')).resolve('prettier')))
      // Some versions give everything under one name.
      const prettier = found.resolveConfig ? found : found.default
      const options = { ...(await prettier.resolveConfig(full, { editorconfig: true })), filepath: full }
      if ((await prettier.format(before, options)) !== before) return after
      return await prettier.format(after, options)
    } catch {
      return after // No Prettier here.
    }
  }

  async write() {
    // Everything is rendered and parsed before the first byte is written.
    const written = await this.output()
    const stale = this.stale()
    if (!written.length) return []
    this.putAll(written)
    /** A picture that has given way to another one has to be kept too, or it could not come back. */
    const was = (file, before) => (Buffer.isBuffer(before) ? { kept: this.assets.put(before, path.extname(file).slice(1)) } : before)
    this.remember({ edits: this.edits, files: Object.fromEntries(written.map(({ file, before, after, kept }) => [file, { before: was(file, before), after: kept ? { kept } : after }])) })
    this.edits = this.edits.filter((e) => stale.has(e))
    return written.filter((o) => !o.isLocal).map((o) => o.file)
  }
}

/** How many blocks have other classes now. Those that take them from the same line of the code change together. */
const restyled = (before, after) =>
  [...after.elements].filter(([id, { className }]) => {
    const was = before.elements.get(id)?.className
    return was && className && String(everyClass(was)) !== String(everyClass(className))
  }).length

/** `parts` are there when the code picks from several looks: words that stand always, and lists of those that it picks from. Null is one that comes from elsewhere. */
const plainSlot = ({ target, classes, parts }) => ({
  target, classes,
  ...(parts?.some(({ ways }) => ways) && { parts: parts.map((part) => part.ways?.map((way) => way && way.classes) ?? part.classes) }),
})

function plainCva(looks) {
  if (!looks) return null
  const { id, base, groups, defaults, numbers, typed, required } = looks
  const plain = (values) => Object.fromEntries(Object.entries(values).map(([name, slot]) => [name, slot && plainSlot(slot)]))
  return { id, base: base && plainSlot(base), groups: Object.fromEntries(Object.entries(groups).map(([g, values]) => [g, plain(values)])), defaults, ...(numbers && { numbers }), ...(typed && { typed, required }) }
}
/** The looks that stand in tables of the code, together with what the types of the props say beside them. */
const withOptions = (cva, options) => (cva && options ? { ...cva, groups: { ...options.groups, ...cva.groups }, defaults: { ...options.defaults, ...cva.defaults }, required: [...new Set([...options.required.filter((name) => !(name in cva.groups)), ...cva.required])] } : (cva ?? options))

/** Drafts shift lines, but the developer's editor opens the file as it is on disk. */
const lineOnDisk = (el) => Number(el.id.match(/:(\d+):\d+$/)?.[1] ?? el.line)

const importsOf = (ast) =>
  ast.program.body.filter((n) => n.type === 'ImportDeclaration').flatMap((n) => n.specifiers.map((s) => ({ local: s.local.name, imported: s.imported?.name ?? (s.type === 'ImportDefaultSpecifier' ? 'default' : '*'), source: n.source.value })))

/** Whether a library draws this tag as a chart or a part of one, where classes do nothing. */
const chartOf = (mod, tag) => {
  const [local, part = local] = tag.split('.')
  return mod.imports.find((i) => i.local === local)?.source === 'recharts' ? (/(Chart|Container)$/.test(part) ? 'whole' : 'part') : undefined
}

/** Classes that take away what a browser gives to a button. */
const NO_BOX = /^(bg-transparent|border-0|p[xy]?-0)$/
/** Thousands of elements share a few hundred sets of classes, and they are looked through after each edit. */
const seen = new Map()
const about = (classes) => {
  let known = seen.get(classes)
  if (!known) {
    if (seen.size > 5000) seen.clear()
    const all = tokens(classes)
    known = { keys: new Set(all.map(classKey)), box: all.map(splitClass).some(({ mod, util }) => !mod && !NO_BOX.test(util) && ['p', 'px', 'py', 'bg', 'borderWidth', 'h', 'size'].includes(propertyOf(util))), coloured: all.filter((cls) => ['bg', 'color', 'borderColor'].includes(propertyOf(splitClass(cls).util))) }
    seen.set(classes, known)
  }
  return known
}

/** What only tells what a press does, a trigger of a window say, as the libraries call it. */
const LOOKLESS = /(Trigger|Close|Cancel|Action|Anchor)$/

/** Markup that does the job of a system component without using it. */
function findHandWritten(elements, components, canHold, called) {
  const system = (name, file) => Object.values(components).find((c) => c.system && called(c.name) === name && canHold(file, c.file))?.key
  const found = []
  for (const el of Object.values(elements)) {
    if (!el.owner || components[el.owner]?.system) continue
    // A system component has no place for a look that code changes.
    if (el.component || el.className?.parts?.some((part) => Array.isArray(part) && part.some((way) => way !== null))) continue
    const { keys, box } = about(el.className?.classes ?? '')
    const has = (...props) => props.some((p) => keys.has(`/${p}`))
    const isLink = el.tag === 'a' || /^(Router|Nuxt|Nav)?Link$/.test(el.tag)
    const clickable = el.dynamic.includes('onClick') || el.props.role === 'button'
    let name = null
    // One with a look of its own and no box is words to press, like a link, or goes around something that has a look.
    if (el.tag === 'button') name = el.className && !box ? null : 'Button'
    else if (isLink && has('px', 'p') && has('bg', 'borderWidth')) name = 'Button'
    else if ((el.tag === 'div' || el.tag === 'span') && clickable && has('px', 'p')) name = 'Button'
    else if (el.tag === 'input' && !['checkbox', 'radio', 'file', 'range', 'hidden', 'color', 'submit'].includes(el.props.type)) name = 'Input'
    else if ((el.tag === 'span' || el.tag === 'div') && !clickable && !el.hasElements && has('radius') && has('px') && has('bg', 'borderWidth') && has('fontSize')) name = 'Badge'
    // A plain nested button inside a system one (asChild) is already styled by its parent.
    if (elements[el.parent]?.props.asChild && !elements[el.parent].bare) name = null
    const key = name && system(name, el.owner.split('#')[0])
    if (key) found.push({ id: el.id, component: key })
  }
  return found
}

/** Colours written past the tokens: palette steps and raw values. */
function findStrays(elements, components, colors) {
  return Object.values(elements).flatMap((el) => {
    if (!el.owner || !el.className || components[el.owner]?.system) return []
    const classes = about(el.className.classes).coloured.filter((cls) => !isToken(splitClass(cls).util.replace(/^[a-z]+-/, ''), colors))
    return classes.length ? [{ id: el.id, classes }] : []
  })
}
