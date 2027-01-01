// Pictures of the site: finds where the code says which one is shown, and puts another one there, or a new one
// beside it, the way the project does it: in the same folder, by an import or by an address.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import MagicString from 'magic-string'
import { digest, isHeavy, isMoving, isSame, KEPT, nameFor, sizeOfSvg, stemOf, typeOf } from './assets.js'
import { deafTo, drawnFrom, fileOfTag, fitted, goneFrom, inColorAround, kindOf, LARGE, linesOf, readCode, readSvg, sizeAsIcon } from './drawings.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { placeless } from './exif.js'
import { addImports, dropImports, quoteOf } from './imports.js'
import { sameEnds, step } from './layout.js'
import { plainText } from './literals.js'
import { madeAround, references, topNames } from './names.js'
import { drawsVectors, imageTag, sizeStyle, unscaled, uriIn } from './native/pictures.js'
import { isSfc, parseModule, parseSource, tagName } from './parse.js'
import { fitting, mayTell, picturesIn, seamIn, withoutPicture } from './prose.js'
import { sourceOf } from './render.js'
import { stylesIn } from './selectors.js'
import { constantsOf } from './sitemap.js'
import { wordsOf } from './slug.js'
import { addressesIn, decoded, isAsked, isBase, isPicture, names, partOf, placesIn, placesOf, renamed, swapped } from './sources.js'

/** Attributes that name a picture and do not show it, or do something else altogether. */
const ASIDE = /^(on[A-Z]\w*|key|id|ref|href|to|alt|title|aria-.*)$/
/** Parts of an address that the code alone does not tell: one that is the same each time, such as `import.meta.env.VITE_CDN`, and one that a list or a component is given. */
const [UNKNOWN, VARIES] = ['\0', '\x01']
/** Folders where pictures are kept as a rule, the most telling first. */
const FOLDERS = { import: ['assets/images', 'assets/img', 'assets/pictures', 'assets', 'images', 'img'], address: ['images', 'img', 'assets/images', 'assets/img', 'pictures', 'assets'] }
/** At the top of the public folder these stand for the site itself, in a tab of the browser or on a phone, and no page shows them. */
const SIGNS = /^(favicon|apple-touch-icon|android-chrome|mstile|safari-pinned-tab|maskable|pwa-|icon-?\d)/i
/** Long texts: help and articles, and data that are written like the beginning of one. */
const TEXT = /\.(md|mdx|markdown|ya?ml)$/i
/** Data of the site may be large, and what is larger than this is no list of a page. */
const MOST_DATA = 2_000_000
/** Folders of small drawings: a photo has no place there. */
const DRAWINGS = /(^|\/)(icons?|svgs?|logos?|flags|sprites?)$/i
const FROM_DATA = 'Эта картинка приходит из данных, а не из кода сайта.'
const ELSEWHERE = 'Этот текст приходит не из файлов проекта, и картинку сюда не поставить.'
const BY_ADDRESS = 'Код берёт эту картинку по адресу из интернета, и файл на её место так не поставить. Попросите Claude.'
const NO_SVG = 'Рисунок SVG телефон так не покажет: для этого в приложении нужен expo-image. Возьмите картинку в PNG.'
const PUT_TOGETHER = 'Адрес этой картинки код собирает из данных, и вместе с ней сменились бы другие.'
/** How a place of the code may say which picture it shows: by all of its address, or by the end of it. */
const WAYS = ['shows', 'ends']
const GONE = 'Этой картинки уже нет. Выберите её ещё раз.'
const WORKED_OUT = 'Этот рисунок код собирает сам, поэтому файлом его не заменить.'
const GIVEN = 'Этот рисунок получает свой вид из настроек в коде, а у файла вид уже свой.'
/** A new drawing with more to read than this is better off in a file of its own. */
const LONG = 4000

const newId = () => randomBytes(4).toString('hex')
/** What the browser and its tools go by. A picture called so would hide it from the file, and from what the dev server adds there. */
const GLOBAL = /^(window|document|self|global|globalThis|location|history|navigator|screen|event|console|fetch|process|module|exports|require)$/
const isVector = (file) => /\.svg$/i.test(file)
const isFar = (address) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(address)
const normal = (address) => {
  try {
    return new URL(address, 'https://localhost').href
  } catch {
    return address
  }
}
/** A name in an address. The words of a style would end at a bracket. */
const coded = (text) => encodeURI(text).replace(/[()]/g, (sign) => (sign === '(' ? '%28' : '%29'))
/** What markup names a picture of the code by, without an import: `src="@/assets/tea.png"`. The tags are those that Vue does this for, and one that a tool of SvelteKit has. */
const isPath = (address) => /^(\.{1,2}\/|[~@#$])/.test(address)
const TAKES = { vue: { img: 'src', source: 'src', video: 'poster' }, svelte: { 'enhanced:img': 'src' } }
/** A tag that makes several pictures of one, in other sizes and kinds. It gives them addresses of its own, takes only what the build sees, and an import has to say that it is for this tag. */
const isRemade = (mod, tag) => langOf(mod) === 'svelte' && tag === 'enhanced:img'
/** `images/a.jpg`: the code puts something before it. With `hasPaths` the markup may also name a file of the code. */
const isPiece = (address, hasPaths = false) => /^[\w%~-]/.test(address) && !isFar(address) && !(hasPaths && isPath(address))
/** The address of a picture as the code writes it. */
const ADDRESS = /(["'`])((?:(?!\1)[^\s\\])*\.(?:png|jpe?g|gif|webp|avif|svg))\1/gi
/** What an import asks of a picture besides its address: `?enhanced`. */
const askedOf = (source) => source?.match(/\?.*$/)?.[0] ?? ''
/** A class that puts a picture behind an element. The build finds only those that stand in the code as they are. */
const isClass = (code) => /-\[[^\]]*\burl\(/.test(code)
/** What stands between the quotes. */
/** Words of the code with their quotes. In a template of Angular that is a string itself there may be a sign before each of these. */
const quotedAt = ({ code }, { start, end }) => code.slice(start, end).replace(/^\\(["'])([^]*)\\\1$/, '$1$2$1')
const innerOf = (mod, node) => (/^(String|Template)Literal$/.test(node.type) ? quotedAt(mod, node).slice(1, -1) : '')
/** An SVG as it is inside of an address: Vite puts small ones there, with other quotes and without blanks. */
const drawn = (text) => decoded(text).replace(/[\s"']+/g, '')
const drawnIn = (address) => {
  const [, coded, data] = address.match(/^data:image\/svg\+xml[^,]*?(;base64)?,(.*)$/is) ?? []
  return data === undefined ? null : drawn(coded ? Buffer.from(data, 'base64').toString() : data)
}
const line = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const camel = (stem) => wordsOf(stem).map((word, i) => (i ? word[0].toUpperCase() + word.slice(1) : word)).join('')
const dirOf = (file) => path.posix.dirname(file)
const boxOf = (size) => (size?.width > 0 && size.height > 0 ? [0, 0, size.width, size.height] : null)
const attrsText = (attrs) => Object.entries(attrs).map(([name, value]) => (value ? ` ${name}="${value}"` : '')).join('')
/** What the tag of a drawing is told: `more` stands for attributes that come from elsewhere. */
function saidBy({ node, className }) {
  const attrs = node.openingElement.attributes
  const has = (test) => attrs.some((a) => a.type === 'JSXAttribute' && test.test(tagName(a.name)))
  return { more: attrs.some((a) => a.type !== 'JSXAttribute'), ref: has(/^ref$/), label: has(/^(aria-label|aria-labelledby|aria-hidden|role|title)$/), size: /(?<!\S)([\w-]+:)*(size|[wh])-/.test(className?.classes ?? '') }
}
/** Pictures of a library, or of another project, are not for this one to change. */
const isOwn = (file) => !file.startsWith('..') && !file.includes('node_modules/')
/** What stands for an app on the screen of a phone, and while it starts. */
const ICONS = /(^|\/)((adaptive|android|notification)-icon|splash|favicon)[^/]*$|\.icon\//i
/** How far two folders are from each other. */
const apart = (a, b) => {
  const [one, two] = [a, b].map((dir) => dir.split('/'))
  let same = 0
  while (same < one.length && one[same] === two[same]) same++
  return one.length + two.length - 2 * same
}

export class Images {
  /** @param {import('./project.js').Project} project */
  constructor(project) {
    this.project = project
    this.known = new Map()
    /** Files that were asked how they call the folders of the project. */
    this.asked = 0
    /** What was found out about the files already, by their code: names at the top, and places that may show a picture. */
    this.tops = new Map()
    this.spots = new Map()
    /** What a place shows, by its piece of the code. */
    this.told = new Map()
    /** Why no place of the code is right for the last picture that was looked for, when there is more to say than that there is none. */
    this.why = null
  }

  /** An app on React Native names all its pictures as files of the code: phones have no addresses for them. */
  get isNative() {
    return Boolean(this.project.known.native)
  }

  /** How the name of a file is written where the others there do not tell. */
  get style() {
    return 'kebab'
  }

  /** The code of the project with its drafts, by file. */
  get codes() {
    return (this.all ??= new Map(this.project.codes(this.project.phrases())))
  }

  /** A file as it is going to be written, read as code. Null when it cannot be. JSON is code too, once it is in brackets. */
  plain(file) {
    if (this.known.has(file)) return this.known.get(file)
    let mod = null
    try {
      if (/\.json$/.test(file)) mod = { file, code: `(${this.project.text(file) ?? this.project.disk(file)})`, imports: [], exports: new Map(), passed: new Map(), stars: [] }
      else mod = parseModule(file, this.codes.get(file) ?? this.project.current(file))
      mod.ast ??= parseSource(mod.code)
    } catch {} // The page shows what is wrong with the file.
    this.known.set(file, mod)
    return mod
  }

  /** The picture of the project behind an address of the page. */
  fileAt(address) {
    const { base, known } = this.project
    const plain = known.plain?.(address) ?? address
    if (isFar(plain)) return null
    const route = decoded(plain.split(/[?#]/)[0])
    if (route.startsWith('/@fs/')) return this.isHere(this.project.rel(route.slice(4)))
    const at = path.posix.join('/', base !== '/' && route.startsWith(base) ? route.slice(base.length) : route)
    return this.project.givenAt(at).find((file) => this.isHere(file)) ?? this.isHere(known.behind?.(plain) ?? at.slice(1))
  }

  isHere(file) {
    return isPicture(file) && this.project.holds(file) ? file : null
  }

  /** The file behind an import. A picture of the public folder may be imported too, by its address on the site. */
  async importOf(source, from) {
    const file = await this.project.resolveFile(source, from)
    return file && this.project.holds(file) ? file : this.fileAt(source)
  }

  /** What a name of a module stands for: a picture, or the code that it was given. Index files pass names on. */
  async defined(mod, name, depth = 0) {
    if (!mod || depth > 6) return null
    const i = mod.imports.find((x) => x.local === name)
    if (i) return this.handed(await this.importOf(i.source, mod.file), i.imported, depth + 1)
    const value = constantsOf(mod.ast).get(name)
    return value ? { mod, value } : null
  }

  /** The same for a name that a file gives to others. */
  async handed(file, name, depth = 0) {
    if (!file || depth > 6) return null
    if (isPicture(file)) return { file }
    const mod = this.plain(file)
    if (!mod) return null
    if (/\.json$/.test(file)) return { mod, value: mod.ast.program.body[0].expression }
    if (mod.exports.has(name)) return this.defined(mod, mod.exports.get(name), depth + 1)
    const passed = mod.passed.get(name)
    if (passed) return this.handed(await this.importOf(passed.source, file), passed.imported, depth + 1)
    for (const star of mod.stars) {
      const found = await this.handed(await this.importOf(star, file), name, depth + 1)
      if (found) return found
    }
    return null
  }

  /** Where the code writes out what `logo` or `photos.hero` is. A place that says it by itself is its own origin. */
  async origin(mod, place, depth = 0) {
    const { node } = place
    let found = null
    if (node.type === 'Identifier') {
      const around = madeAround(mod.ast, node)
      found = around.has(node.name) ? { mod, value: around.get(node.name) } : await this.defined(mod, node.name)
    }
    else if (/^(Optional)?MemberExpression$/.test(node.type) && depth < 6) {
      const whole = await this.origin(mod, { node: node.object }, depth + 1)
      // `photos.hero.src`: the list holds all that the import of the picture gives.
      if (whole.place.node !== node.object && this.isAddress(node) && whole.place.node.type === 'Identifier' && (await this.defined(whole.mod, whole.place.node.name))?.file) return whole
      found = partOf(whole.place.node, node)
      if (found) found.mod = whole.mod
    }
    if (!found?.value || depth > 6) return { mod, place }
    return this.origin(found.mod, { near: false, name: node.name ?? null, about: null, short: false, given: place.given, ...found, node: found.value }, depth + 1)
  }

  /** What a string of the code comes to. */
  async textOf(mod, node, depth = 0) {
    if (isBase(node)) return this.project.base
    const each = async (nodes) => (await Promise.all(nodes.map((one) => this.textOf(mod, one, depth + 1)))).join('')
    switch (node?.type) {
      case 'StringLiteral':
        return node.value
      case 'TemplateElement':
        return node.value.cooked
      case 'TemplateLiteral':
        return each(node.quasis.flatMap((quasi, i) => (i < node.expressions.length ? [quasi, node.expressions[i]] : [quasi])))
      case 'BinaryExpression':
        return each([node.left, node.right])
      case 'TSAsExpression': case 'TSSatisfiesExpression': case 'ParenthesizedExpression':
        return this.textOf(mod, node.expression, depth)
      case 'Identifier': {
        const found = depth < 6 && ((await this.defined(mod, node.name)) ?? { mod, value: madeAround(mod.ast, node).get(node.name) })
        if (found?.value) return this.textOf(found.mod, found.value, depth + 1)
      }
    }
    return references(node ?? {}).every(({ name }) => this.isLasting(mod, name)) ? UNKNOWN : VARIES
  }

  /** Whether a name stands for the same thing each time: one of the browser, or of the top of a file. */
  isLasting(mod, name) {
    if (!this.tops.has(mod.ast)) this.tops.set(mod.ast, topNames(mod.ast))
    return this.tops.get(mod.ast).has(name) || GLOBAL.test(name) || name in globalThis
  }

  /** `photo.src`, where an import of a picture gives more than its address. */
  isAddress({ type, computed, property }) {
    const { pictures } = this.project.known
    return Boolean(pictures) && /^(Optional)?MemberExpression$/.test(type) && !computed && property.name === pictures.address
  }

  /** The tags of a file whose attributes name a picture of the code without an import. Where an import gives more than an address, nobody makes one of what they say. */
  pathsIn(mod) {
    return this.project.known.pictures ? undefined : TAKES[langOf(mod)]
  }

  /** The name of the import in it. */
  importIn(node) {
    return this.isAddress(node) && node.object.type === 'Identifier' ? node.object : null
  }

  /** Nothing but the address of a picture that goes by this name. */
  addressIn(name) {
    const { pictures } = this.project.known
    return pictures ? `${name}.${pictures.address}` : name
  }

  /** Whether a tag takes all that the import of a picture gives, with its size. */
  takesAll(mod, element) {
    const { pictures } = this.project.known
    return Boolean(pictures && mod?.imports.some((i) => i.local === element?.tag && pictures.takes.test(i.source)))
  }

  /** What a place of the code shows: files of the project, addresses, and ends of those that are not known in full. An end that `varies` stands behind something that is another each time. */
  targets(mod, { node, near }) {
    if (!this.told.has(node)) this.told.set(node, this.targetsOf(mod, node, near))
    return this.told.get(node)
  }

  async targetsOf(mod, node, near) {
    if (isAsked(node)) {
      const file = await this.importOf(node.arguments[0].value, mod.file)
      return file && isPicture(file) ? [{ file }] : []
    }
    const uri = this.isNative && uriIn(node)
    if (uri) return this.targetsOf(mod, uri, near)
    const name = node.type === 'Identifier' ? node : this.importIn(node)
    if (name) {
      const found = await this.defined(mod, name.name)
      if (found?.file) return [{ file: found.file }]
      if (name === node) return []
    }
    const found = []
    for (const address of addressesIn(await this.textOf(mod, node))) {
      const varies = address.includes(VARIES)
      const at = Math.max(address.lastIndexOf(UNKNOWN), address.lastIndexOf(VARIES))
      if (at >= 0) {
        if (isPicture(address.slice(at + 1).split(/[?#]/)[0])) found.push({ end: address.slice(at + 1), varies })
        continue
      }
      const file = near && !address.startsWith('/') ? this.isHere(path.posix.join(dirOf(mod.file), decoded(address))) : this.pathsIn(mod) && isPath(address) ? await this.importOf(address, mod.file) : this.fileAt(address)
      found.push(file ? { file } : { address, full: normal(address) })
    }
    return found
  }

  /** What the page shows, by the address that it has there. One from elsewhere may come through a service of the site too. */
  shown(src) {
    const file = this.fileAt(src)
    return { address: src, full: normal(this.project.known.plain?.(src) ?? src), file, drawn: drawnIn(src) }
  }

  /** The picture that a tag has made others of. Their addresses do not tell that. */
  async madeOf(id) {
    const { live, element } = id ? this.project.find(id) : {}
    const attr = element && isRemade(live, element.tag) && element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && tagName(a.name) === 'src')
    for (const said of attr ? placesOf(attr.value) : []) {
      const { mod, place } = await this.origin(live, said)
      const target = (await this.targets(mod, place)).find(({ file }) => file)
      if (target) return target.file
    }
    return null
  }

  isShown(target, shown) {
    if (shown.file || (target.file && !shown.drawn)) return target.file ? target.file === shown.file : Boolean(target.end) && shown.file.endsWith(decoded(target.end))
    if (shown.drawn) return Boolean(target.file) && isVector(target.file) && drawn(this.project.bytes(target.file).toString()) === shown.drawn
    if (target.end) return new URL(shown.full).pathname.endsWith(target.end.split(/[?#]/)[0])
    return target.address !== '' && target.full === shown.full
  }

  async shows(mod, place, shown) {
    const target = (await this.targets(mod, place)).find((one) => this.isShown(one, shown))
    if (!target?.varies) return target
    // `/pies/${name}.jpg` is the address of the others too, and they may well be on other pages.
    this.why = PUT_TOGETHER
  }

  /** The same by the end of its address alone. Another picture has to lie `beside` that one then. */
  async ends(mod, { node }, { file }) {
    return file && node.type === 'StringLiteral' && this.byEnd(node.value) === file ? { file, beside: true } : undefined
  }

  /**
   * The picture behind `tea.jpg` where the code puts the folder before it: `/images/${photo}`. Only what lies in the public
   * folder is there as soon as it is named. Null when several may be meant, such as a photo and its small copy.
   */
  byEnd(words) {
    if (!isPiece(words) || !isPicture(words)) return null
    this.shelf ??= this.pictures().filter((file) => this.isShared(file))
    const end = `/${decoded(words)}`
    const all = this.shelf.filter((file) => file.endsWith(end))
    const isGlued = (file) => {
      const folder = path.posix.basename(file.slice(0, -end.length))
      return [...this.codes.values()].some((code) => ['${', "'", '"', '`'].some((sign) => code.includes(`${folder}/${sign}`)))
    }
    const [one, other] = all.length > 1 ? all.filter(isGlued) : all
    return one && !other ? one : null
  }

  /**
   * Where the code says which picture this is.
   * @param {{ ids?: string[], src: string, sheet?: boolean, nth?: [number, number][], words?: string, beside?: { before: string[], after: string[] } }} asked `ids` are the elements that the picture comes through, the nearest first, `src` is its address on the page, and `sheet` says that the styles of the site have put it there. In a list `nth` is its place in the row and how many there are, the same for the rows around, and `words` stand there with it. `beside` is what is read before and after a picture that no tag of the code shows, as in an article
   * @returns {Promise<object[]>} one place, or several that only the person can tell apart
   */
  async find({ ids = [], src, sheet = false, nth = [], words = '', beside }) {
    this.why = null
    const shown = this.shown(src)
    shown.file ??= await this.madeOf(ids[0])
    const [files, onWay] = [[], []]
    for (const id of ids) {
      const { file, live, element } = this.project.find(id)
      if (!element) continue
      files.push(file)
      for (const attr of element.node.openingElement.attributes) {
        if (attr.type !== 'JSXAttribute' || ASIDE.test(tagName(attr.name))) continue
        for (const [at, said] of placesOf(attr.value).entries()) onWay.push({ said, at, id, element, attr, ...(await this.origin(live, said)) })
      }
    }
    for (const way of WAYS) {
      for (const { said, mod, place, id, element, attr, at } of onWay) {
        const target = await this[way](mod, place, shown)
        if (!target) continue
        if (place !== said) return [{ ...place, target, mod, file: mod.file, line: place.node.loc.start.line }]
        return [{ ...place, target, mod, id, element, attr, name: tagName(attr.name), at, line: element.line }]
      }
    }
    if (this.why) return this.itself(shown)
    // One picture may stand for many things of a list. The words beside it tell which one is meant, and so does its place in the row.
    const closer = (places, test) => {
      const found = places.filter(test)
      return found.length ? found : places
    }
    const isNamed = ({ about }) => Boolean(about) && line(words).includes(line(about))
    const written = beside ? this.inTexts(shown, beside, 1, (places) => closer(places, isNamed)) : []
    if (written.length) return written
    const isAt = ([at, of]) => ({ lists }) => Boolean(lists?.some((list) => list.at === at && list.size === of))
    /** The same file in a list that says something else and stands in another row: the page has its picture from somewhere else. */
    const isOther = (place) => Boolean(words.trim() && place.about && place.lists.length) && !isNamed(place) && !nth.some((row) => isAt(row)(place))
    const styles = sheet ? this.inSheets(files, shown) : []
    const found = styles.length ? styles : await this.nearest(files, shown, isOther, isNamed)
    const all = found.length ? found : this.inTexts(shown, beside)
    return nth.reduce((places, row) => closer(places, isAt(row)), closer(all, isNamed))
  }

  get sheets() {
    return this.project.filesLike(/\.(css|scss|sass|less)$/)
  }

  /** Long texts with their contents, drafts included: those that the page has loaded, and those that lie where the code or the public folder is. */
  get texts() {
    const { project } = this
    return (this.read ??= project.prose([...project.loaded(), ...project.filesLike(TEXT)], true))
  }

  /**
   * Places of long texts that show the picture. Of several those are meant that have the same words around them as the picture on the page, which are read `before` and `after` it.
   * One that a tag of the code shows may stand for a text itself, and then it is named where the text begins.
   * @param {number} [least] so many of the words around have to be the same
   * @param {(places: object[]) => object[]} [told] leaves those of the data that the page tells more of
   */
  inTexts(shown, { before = [], after = [] } = {}, least = 0, told = (places) => places) {
    const found = this.texts.flatMap(([file, text]) => this.inText(file, text, shown))
    const inside = before.length || after.length ? found.filter((place) => !place.isSign) : []
    const all = inside.length ? inside : told(found)
    const [left, right] = [before, after].map((texts) => texts.map(plainText).filter(Boolean))
    const counts = all.map((place) => fitting(place.file, place.text, [place], left, right)[0])
    return all.filter((_, i) => counts[i] === Math.max(least, ...counts))
  }

  inText(file, text, shown) {
    return picturesIn(text, file).flatMap(({ address, ...place }) => {
      const target = this.targetIn(address, file, shown)
      return this.isShown(target, shown) ? [{ ...place, file, text, target, name: null, line: text.slice(0, place.start).split('\n').length }] : []
    })
  }

  /** What an address in a long text leads to. One that does not start at the top is meant from the file or from the page, and both may be behind it. */
  targetIn(address, from, shown) {
    const way = decoded(address.split(/[?#]/)[0])
    if (address.startsWith('/') || isFar(address)) {
      const file = this.fileAt(address)
      return file ? { file } : { address, full: normal(address) }
    }
    const end = `/${way.replace(/^(\.{1,2}\/)+/, '')}`
    const file = shown.file?.endsWith(end) ? shown.file : this.isHere(path.posix.join(dirOf(from), way))
    return file ? { file, beside: true } : { address, full: '' }
  }

  /** The file itself, where the code does not say what it is called: under the same name another picture comes in the place of this one alone. */
  itself({ file }) {
    return file && isOwn(file) && this.project.exists(file) ? [{ file, itself: true, target: { file }, line: null, name: null }] : []
  }

  /** Data in files: what the code imports, and what the page asks for by itself. */
  data() {
    const { project } = this
    const shared = project.givenFiles(/\.json$/)
    return [...new Set([...project.filesLike(/\.json$/), ...shared.filter((file) => !(fs.statSync(path.join(project.root, file), { throwIfNoEntry: false })?.size > MOST_DATA))])]
  }

  /** Places in data and in constants. Those in the files around come first, then in what they import, and then anywhere. Before all of them go those that say the words beside the picture. */
  async nearest(files, shown, isOther, isNamed) {
    const name = shown.file ? path.posix.basename(shown.file) : decoded(new URL(shown.full).pathname).split('/').at(-1)
    if (!name || shown.drawn) return []
    const has = (code) => code.includes(name) || code.includes(encodeURI(name))
    const passed = await this.passedOn(shown, has)
    const wanted = [...this.codes].filter(([, code]) => has(code) || passed.some((one) => code.includes(one))).map(([file]) => file)
    const data = this.data().filter((file) => has(this.project.text(file) ?? ''))
    // It comes from a folder that is read as a whole, or from a server.
    if (!wanted.length && !data.length && !this.sheets.some((file) => has(this.project.text(file) ?? '')) && !this.texts.some(([, text]) => has(text))) return this.itself(shown)
    const used = await Promise.all(files.flatMap((file) => (this.plain(file)?.imports ?? []).map((i) => this.importOf(i.source, file))))
    const groups = [files, used, [...wanted, ...data]].map((group) => [...new Set(group)].filter((file) => wanted.includes(file) || data.includes(file)))
    let near = []
    for (const group of groups) {
      for (const way of WAYS) {
        const found = (await Promise.all(group.map((file) => this.said(file, shown, way)))).flat().filter((place) => !isOther(place))
        if (found.some(isNamed)) return found
        if (!near.length) near = found
      }
    }
    return near
  }

  /** Names under which index files give a picture to others. */
  async passedOn(shown, has) {
    const found = new Set()
    for (const [file, code] of this.codes) {
      if (!has(code) || !/\bexport\b/.test(code)) continue
      const mod = this.plain(file)
      for (const name of [...(mod?.exports.keys() ?? []), ...(mod?.passed.keys() ?? [])]) if (name !== 'default' && (await this.handed(file, name))?.file === shown.file && shown.file) found.add(name)
    }
    return [...found]
  }

  /** Places of one file of the code that show the picture. What another tag shows is another picture, even if the file is the same. */
  async said(file, shown, way) {
    const mod = this.plain(file)
    if (!mod) return []
    if (!this.spots.has(mod)) {
      const styles = this.stylesOf(mod)
      this.spots.set(mod, [...placesIn(mod.ast)].filter(({ tag, node }) => !tag && !styles.includes(node) && (node.type !== 'Identifier' || mod.imports.some((i) => i.local === node.name))))
    }
    const found = []
    for (const place of this.spots.get(mod)) {
      // A part of a sum that has been found as a whole.
      if (found.some(({ node }) => node.start <= place.node.start && node.end >= place.node.end)) continue
      const target = await this[way](mod, place, shown)
      if (target) found.push({ ...place, target, mod, file, line: place.node.loc.start.line })
    }
    return found
  }

  /** Styles that a component of Angular has in its code: `styles: '.hero { … }'`. They are a stylesheet like any other, only that quotes stand around it. */
  stylesOf(mod) {
    return langOf(mod) === 'angular' ? stylesIn(mod.ast) : []
  }

  /** Places of the stylesheets that show the picture. Angular has some that are only for one component, and they count before those of the site. */
  inSheets(files, shown) {
    const { selectors } = this.project
    const codes = selectors ? [...this.codes].filter(([, code]) => code.includes('url(') && /\bstyles\s*:/.test(code)).map(([file]) => file) : []
    const inCode = codes.flatMap((file) => {
      const mod = this.plain(file)
      const styles = mod ? this.stylesOf(mod) : []
      return styles.length ? this.styled(file, shown, mod.code, false).filter(({ start }) => styles.some((node) => node.start < start && node.end > start)) : []
    })
    const all = [...this.sheets.flatMap((file) => this.styled(file, shown)), ...inCode]
    const own = selectors ? files.flatMap((file) => selectors.sheetsOf(file)) : []
    const near = all.filter(({ file }) => own.includes(file))
    return near.length ? near : all
  }

  /** Places of a stylesheet that show the picture. A style in the code of a page looks for it from there, and not from its own file. */
  styled(file, shown, inCode = null, isPage = inCode !== null) {
    const code = inCode ?? this.project.text(file) ?? ''
    if (shown.drawn || !code.includes('url(')) return []
    return [...code.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)].flatMap((m) => {
      const [address] = m[2].split(/[?#]/)
      const at = address.startsWith('/') || isPage ? this.fileAt(address) : isFar(address) ? null : this.isHere(path.posix.join(dirOf(file), decoded(address)))
      const target = at ? { file: at } : { address: m[2], full: normal(m[2]) }
      const isIt = shown.file ? at === shown.file : isFar(address) && target.full === shown.full
      return isIt ? [{ file, css: code, start: m.index, end: m.index + m[0].length, target, line: code.slice(0, m.index).split('\n').length, name: 'url' }] : []
    })
  }

  /** Every picture that the code names, and how it does that. */
  async examples() {
    if (this.seen) return this.seen
    const found = []
    for (const [file, code] of this.codes) found.push(...(await this.namedIn(file, code)))
    return (this.seen = found)
  }

  async namedIn(file, code) {
    const found = []
    for (const { 0: whole, 1: text, index } of code.matchAll(/["'`]((?:[^"'`\n\\]|\\.)*?\.(?:png|jpe?g|gif|webp|avif|svg))(?:\?[^"'`\n]*)?["'`]/gi)) {
      const before = code.slice(Math.max(0, index - 30), index)
      const isImport = /(\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*$/.test(before)
      const isNear = /\bnew URL\(\s*$/.test(before)
      const based = text.replace(/^.*\$\{import\.meta\.env\.BASE_URL\}/, '/')
      const at = isImport || (isSfc(file) && !this.project.known.pictures && isPath(text)) ? await this.importOf(text, file) : isNear ? this.isHere(path.posix.join(dirOf(file), text)) : (this.fileAt(addressesIn(based)[0] ?? based) ?? this.byEnd(text))
      if (at) found.push({ from: file, file: at, source: whole.slice(1, -1), start: index + 1, form: isImport || isNear || !this.isShared(at) ? 'import' : 'address' })
    }
    return found
  }

  /** The same of long texts: other articles tell where a picture of one belongs. */
  ofTexts() {
    return this.texts.flatMap(([from, text]) => picturesIn(text, from).flatMap(({ address }) => {
      const file = address.startsWith('/') ? this.fileAt(address) : null
      return file && this.isShared(file) ? [{ from, file, source: address, form: 'address' }] : []
    }))
  }

  isShared(file) {
    return !this.isNative && this.project.addressAt(file) !== null
  }

  /** Whether TypeScript of this project knows what an import of a picture gives. */
  get isTyped() {
    if (this.project.known.pictures || !this.project.exists('tsconfig.json')) return true
    const told = [...this.project.filesLike(/\.d\.ts$/), ...fs.readdirSync(this.project.root).filter((f) => /^tsconfig.*\.json$|\.d\.ts$/.test(f))]
    return told.some((file) => /vite\/client|declare module\s+["']\*\.(png|jpe?g|webp|svg)/.test(this.project.disk(file)))
  }

  /**
   * The folder for a new picture: where the project keeps such ones, or where most projects do.
   * @param {string} from the file that is going to show it
   * @param {string} kind what the picture is: "png"
   * @param {'address' | null} only a place that can name a picture by its address alone
   */
  async folder(from, kind, only = null) {
    const { project } = this
    const src = project.rel(project.src)
    const vector = kind === 'svg'
    const shared = project.sharedFor(kind)
    /** Whether the site gives out what lies in a folder. */
    const isOut = (folder) => this.isShared(`${folder}/a.${kind}`)
    const examples = [...(await this.examples()), ...(mayTell(from) ? this.ofTexts() : [])].filter((e) => !e.file.startsWith('..') && (!only || e.form === only) && (e.form !== 'address' || isOut(dirOf(e.file))))
    const rated = new Map()
    for (const e of examples) {
      const alike = isVector(e.file) === vector
      // The very top of the public folder is for the icon of the site and the like.
      const weight = (e.from === from ? 60 : 12 / (1 + apart(dirOf(e.from), dirOf(from)))) * (alike ? 1 : 0.1) * (dirOf(e.file) === shared ? 0.3 : 1)
      const key = `${e.form} ${dirOf(e.file)}`
      const group = rated.get(key) ?? { form: e.form, folder: dirOf(e.file), weight: 0, alike: false }
      rated.set(key, Object.assign(group, { weight: group.weight + weight, alike: group.alike || alike }))
    }
    const [best] = [...rated.values()].sort((a, b) => b.weight - a.weight)
    if (best?.alike) return best.folder
    const of = { import: this.isNative ? [src, ''] : [src], address: shared === null ? [] : [shared] }
    const isThere = (folder) => fs.statSync(path.join(project.root, folder), { throwIfNoEntry: false })?.isDirectory()
    // The code may stand right in the project, and there need not be a public folder.
    const usual = (form) => of[form].flatMap((home) => FOLDERS[form].map((name) => path.posix.join(home, name))).find((folder) => isThere(folder) && (form === 'import' || isOut(folder)))
    if (best && !DRAWINGS.test(best.folder) && best.folder !== shared) return usual(best.form) ?? best.folder
    const forms = only ? [only] : best ? [best.form] : ['import', 'address']
    for (const form of forms) if (usual(form)) return usual(form)
    const byAddress = only === 'address' || best?.form === 'address' || (!best && !this.isTyped && project.base === '/')
    return byAddress && shared ? [`${shared}/images`, shared].find(isOut) : path.posix.join(src, 'assets')
  }

  /** Folders with pictures that lie beside the code, `assets` next to `src`. Only an app on React Native takes its pictures from there. */
  get homes() {
    const tops = this.isNative ? [...new Set(FOLDERS.import.map((name) => name.split('/')[0]))] : []
    return tops.map((name) => path.join(this.project.root, name)).filter((dir) => !dir.startsWith(this.project.src + path.sep))
  }

  /** Every picture of the project, those of the drafts too. */
  pictures() {
    const { project } = this
    return [...new Set([...project.filesLike(/./), ...this.homes.flatMap((dir) => project.filesLike(/./, dir)), ...project.givenFiles(/./), ...project.edits.filter((e) => e.type === 'asset').map((e) => e.file)])].filter(isPicture)
  }

  /**
   * The pictures of the project to choose from, the likeliest first: drawings in the place of a drawing and photos in any other, those of the same folder before the rest.
   * @param {string | null} [src] the address on the page of the one that is to be replaced
   * @param {boolean} [drawn] it is a drawing that the code holds itself
   * @returns {(ReturnType<Images['about']> & { now?: true })[]} `now` is the one that is there
   */
  choice(src = null, drawn = false) {
    const { shared } = this.project
    const shown = src && this.shown(src)
    const own = this.pictures().filter(isOwn)
    const now = shown ? own.find((file) => this.isShown({ file }, shown)) : null
    const far = (file) => [isVector(file) !== (drawn || isVector(now ?? '')), now ? apart(dirOf(file), dirOf(now)) : dirOf(file) === shared].map(Number)
    const byName = new Intl.Collator('en', { numeric: true }).compare
    const isAside = this.isNative ? (file) => ICONS.test(file) || (unscaled(file) !== file && own.includes(unscaled(file))) : (file) => dirOf(file) === shared && SIGNS.test(path.posix.basename(file))
    return own
      .filter((file) => file === now || !isAside(file))
      .map((file) => ({ file, far: far(file) }))
      .sort((a, b) => a.far[0] - b.far[0] || a.far[1] - b.far[1] || byName(a.file, b.file))
      .flatMap(({ file }) => {
        const about = this.about(file)
        return about ? [{ ...about, ...(file === now && { now: true }) }] : []
      })
  }

  /** A picture of the project, for somebody who is going to look at it. `version` tells it from any other that has been under this name. */
  about(file) {
    const kept = this.project.drawing(file)
    const there = fs.statSync(kept ? this.project.assets.file(kept) : path.join(this.project.root, file), { throwIfNoEntry: false })
    return there ? { file, version: kept ? kept.slice(0, 8) : Math.round(there.mtimeMs).toString(36), bytes: there.size } : null
  }

  /** The picture may be in the project already: then nothing new is put there. The one that the person has `chosen` there goes before another that is the same. */
  already(kept, { chosen, ...place }) {
    const { length } = this.project.assets.read(kept)
    const isIt = (file) => {
      const full = path.join(this.project.root, file)
      return fs.statSync(full).size === length && isSame(placeless(fs.readFileSync(full)), kept)
    }
    // With one of these signs in its name a file cannot be called by the code.
    const there = this.pictures().filter((file) => this.project.exists(file) && !/[?#'"`\\]/.test(file) && this.reaches(file, place))
    return there.find((file) => file === chosen) ?? there.find(isIt) ?? null
  }

  /** Whether a place can name a file: some can only do it by an address, some only by an import, and some only when it lies in their `folder`. */
  reaches(file, { only, folder }) {
    return only === 'address' ? this.isShared(file) : only === 'import' ? !this.isShared(file) || Boolean(this.project.known.pictures) : only === 'beside' ? dirOf(file) === folder : true
  }

  /** The picture that a path in the code of a file leads to, as far as it can be told without the settings of the build: `@/assets/a.png`. */
  leads(written, from) {
    if (written.startsWith('/')) return this.fileAt(written)
    if (written.startsWith('.')) return this.isHere(path.posix.join(dirOf(from), written))
    const end = `/${written.replace(/^[@~#$][^/]*\//, '')}`
    return this.pictures().filter((file) => `/${file}`.endsWith(end)).sort((a, b) => a.length - b.length)[0] ?? null
  }

  /** Where the new picture is going to be, and whether it has to be brought there. */
  async place({ kept, name, file: chosen }, { from, was, owner, folder, only = this.onlyWay }) {
    if (!KEPT.test(kept ?? '')) throw new EditError('Файла картинки нет. Выберите её ещё раз.')
    const there = this.already(kept, { chosen, only, folder })
    if (there) return { file: there, fresh: false }
    const drafts = [...this.project.edits.filter((e) => e.type === 'asset'), ...this.project.promised()]
    // A drawing that has been changed since then is not the same picture any more.
    const same = drafts.find((e) => e.kept === kept && drafts.every((o) => o.file !== e.file || o.kept === kept) && this.reaches(e.file, { only, folder }))
    if (same) return { file: same.file, fresh: true }
    const kind = path.extname(kept).slice(1)
    const home = folder ?? (await this.folder(from, kind, only))
    const file = `${home}/${nameFor({ given: name, was, owner, kind, beside: this.inside(home, drafts), style: this.style })}`
    if (only === 'address' && !this.isShared(file)) throw new EditError(`Сайт не отдаёт файлы .${kind} по адресу ни из одной папки. Попросите Claude в чате завести такую.`)
    return { file, fresh: true }
  }

  /** How the code names a picture where there is one way for all of it. A template of Angular has no imports, and its class can import no picture. */
  get onlyWay() {
    return this.isNative ? 'import' : this.project.lang === 'angular' ? 'address' : undefined
  }

  /** Names of the pictures in a folder, with those that are on their way there. */
  inside(folder, drafts) {
    const full = path.join(this.project.root, folder)
    return [...(fs.existsSync(full) ? fs.readdirSync(full) : []), ...drafts.filter((e) => dirOf(e.file) === folder).map((e) => path.posix.basename(e.file))].filter(isPicture)
  }

  /** Whether the code writes addresses from the very top, `/images/tea.jpg`, where they could count from the place of the site as well. */
  get isRooted() {
    const all = () => [...this.codes.values()].flatMap((code) => [...code.matchAll(ADDRESS)].filter(([, , address]) => this.fileAt(address)).map(([, , address]) => address.startsWith('/')))
    const most = (list) => list.filter(Boolean).length * 2 > list.length
    return this.project.base === '/' && (this.rooted ??= most(all()))
  }

  /** The address of a picture of the public folder, as the code writes it. */
  addressOf(file) {
    const { base, known } = this.project
    const address = (known.based ? base.replace(/\/$/, '') : '') + coded(this.project.addressAt(file))
    return known.relative && !this.isRooted ? address.slice(1) : address
  }

  /** The same for a class, which the build makes a part of a stylesheet. There an address that counts from elsewhere would be taken for a file beside it. */
  inClass(file) {
    const { base, known } = this.project
    return known.relative ? base.replace(/\/$/, '') + coded(this.project.addressAt(file)) : this.addressOf(file)
  }

  /** What a stylesheet says instead of `old`. Where addresses count from the place of the site, the way to the file is right wherever that is. Styles in the code of a component may have no way to it. */
  inSheet(file, from, old) {
    const was = old.replace(/^url\(\s*["']?/, '')
    const isFile = !this.isShared(file) || (this.project.known.relative && !was.startsWith('/') && !(isFar(was) && /\.[cm]?ts$/.test(from)))
    return isFile ? path.posix.relative(dirOf(from), file).replace(/^(?!\.)/, './') : this.inClass(file)
  }

  /** Whether the bundler tells the code where the site stands: `${import.meta.env.BASE_URL}`. */
  get hasBase() {
    return this.project.base !== '/' && !this.project.known.based && !this.project.known.relative
  }

  /** How a file imports a picture: beside the others, by the name that the project gives to its folders, or from the file itself. */
  async sourceOf(file, from, like) {
    const name = path.posix.basename(file)
    // An index file may have given the old one, and does not know the new one.
    const next = like && dirOf(like.file) === dirOf(file) ? swapped(like.source, path.posix.basename(like.file), name) : null
    if (next) return next
    const beside = (await this.examples()).filter((e) => e.form === 'import' && dirOf(e.file) === dirOf(file))
    const [own, short] = [(e) => e.from === from, (e) => !e.source.startsWith('.')]
    const known = beside.find((e) => own(e) && short(e)) ?? beside.find(own) ?? beside.find(short)
    if (known) return `${dirOf(known.source)}/${name}`
    const relative = path.posix.relative(dirOf(from), file)
    const near = relative.startsWith('.') ? relative : `./${relative}`
    const there = (this.plain(from)?.imports ?? []).map((i) => i.source)
    if (!near.startsWith('../') && there.some((source) => source.startsWith('.'))) return near
    for (const [at, sources] of [[from, there], ...[...this.codes.keys()].map((one) => [one, null])]) {
      for (const source of sources ?? this.plain(at)?.imports.map((i) => i.source) ?? []) {
        if (/^\.|^\//.test(source)) continue
        const to = await this.project.resolveFile(source, at)
        const short = await this.shortened(source, to, file)
        if (short) return short
      }
      if (sources === null && ++this.asked > 40) break
    }
    return near.startsWith('../') ? (this.project.shortest(file) ?? near) : near
  }

  /** `@/ui/button` for src/ui/button.tsx says that `@/` stands for src/. */
  shortened(source, to, file) {
    if (!to) return null
    const [names, folders] = [source.split('/'), to.replace(/(\/index)?\.\w+$/, '').split('/')]
    while (names.length > 1 && names.at(-1) === folders.at(-1)) names.pop(), folders.pop()
    const start = `${folders.join('/')}/`
    return names.length < source.split('/').length && file.startsWith(start) ? `${names.join('/')}/${file.slice(start.length)}` : null
  }

  /** The name of an import, in the way of the one it takes the place of: `heroImg` for hero.jpg makes `teaImg` of tea.jpg. */
  localOf(file, mod, like) {
    const plain = camel(stemOf(file)).replace(/^(?=\d)/, 'picture')
    const was = like && camel(stemOf(like.file))
    const tail = was && like.local.toLowerCase().startsWith(was.toLowerCase()) ? like.local.slice(was.length) : ''
    const own = /^([A-Z]\w*)?$/.test(tail) ? tail : ''
    const cased = like && /^[A-Z]/.test(like.local) ? plain[0].toUpperCase() + plain.slice(1) : plain
    const isFree = (name) => {
      if (GLOBAL.test(name)) return false
      try {
        parseSource(`let ${name}`)
      } catch {
        return false // A word of the language, such as `new`.
      }
      return !new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(mod.code)
    }
    const names = [cased + own, `${cased}Img`, `${cased}Image`]
    for (let n = 2; ; n++) {
      const free = names.find(isFree)
      if (free) return free
      names.push(`${cased}${n}`)
    }
  }

  /** Makes a picture known to a file by a name. */
  async importFor(file, mod, like) {
    const asks = askedOf(like?.source)
    for (const i of mod.imports) if (i.imported === 'default' && askedOf(i.source) === asks && (await this.importOf(i.source, mod.file)) === file) return { component: i.local, imported: 'default', importPath: i.source }
    const source = await this.sourceOf(file, mod.file, like)
    return { component: this.localOf(file, mod, like), imported: 'default', importPath: askedOf(source) ? source : source + asks }
  }

  /** How a new tag names a picture: `"/images/tea.jpg"`, or `{tea}` with the import that it needs. `known` are those that are on their way to the file, and with `whole` the tag takes all that the import gives. */
  async srcOf(file, mod, known = [], whole = false) {
    const address = this.isShared(file) && this.addressOf(file)
    if (address) return { src: this.hasBase ? `{\`\${import.meta.env.BASE_URL}${address.slice(1)}\`}` : `"${address}"`, need: null }
    if (langOf(mod) === 'vue' && this.pathsIn(mod)) return { src: `"${await this.sourceOf(file, mod.file)}"`, need: null }
    const need = known.find((n) => n.file === file) ?? { ...(await this.importFor(file, { ...mod, code: `${mod.code}\n${known.map((n) => n.component).join('\n')}` })), file }
    return { src: `{${whole ? need.component : this.addressIn(need.component)}}`, need }
  }

  /** Where the name of an import stands, somebody may need more of it than the address: how large the picture is. */
  takesImport({ mod, node, element }) {
    return this.isNative || isAsked(node) || Boolean(mod && isRemade(mod, element?.tag)) || (Boolean(this.project.known.pictures) && node?.type === 'Identifier')
  }

  /** Nothing but an address will do in classes, in data that cannot import anything, and where the code makes something of the address first. */
  takesAddress({ mod, node, near, name, given, text, element }) {
    if (text !== undefined || (mod && this.project.known.addressed?.test(element?.tag))) return true
    if (!mod || near || this.isNative || isAsked(node) || node.type === 'Identifier' || this.importIn(node)) return false
    const inner = innerOf(mod, node)
    return name === 'className' || Boolean(given) || /\.json$/.test(mod.file) || isClass(inner) || (!/\burl\(/.test(inner) && isPiece(inner, Boolean(this.pathsIn(mod))))
  }

  /**
   * Another picture for a place of the code, written the way it is written there.
   * @returns {Promise<{ node: object, code: string, needs: object[] }>} `node` is what gives way: the place itself, or the template around a name that is not needed any more
   */
  async written({ mod, node, near, target, attr, element, holder }, file) {
    const asked = isAsked(node) ? node.arguments[0] : null
    if (this.isNative && isVector(file) && !drawsVectors(this.project, mod, element)) throw new EditError(NO_SVG)
    if (asked || (this.isNative && (holder || uriIn(node) || attr?.value === node))) {
      const source = await this.sourceOf(file, mod.file, asked && target.file && { source: asked.value, file: target.file })
      const quote = asked ? quotedAt(mod, asked)[0] : quoteOf(mod)
      return { node: holder ?? node, code: `require(${quote}${source}${quote})`, needs: [] }
    }
    if (this.isNative && node.type !== 'Identifier') throw new EditError(BY_ADDRESS)
    const text = quotedAt(mod, node)
    const named = node.type === 'Identifier' ? node : this.importIn(node)
    const isName = Boolean(named)
    const [was, name] = [target.file, file].map((one) => one && path.posix.basename(one))
    // Beside the old one only the name of the file is another.
    const next = !isName && was && dirOf(target.file) === dirOf(file) ? swapped(text, was, near ? name : coded(name)) : null
    if (next) return { node, code: next, needs: [] }
    const quote = node.type === 'StringLiteral' ? text[0] : quoteOf(mod)
    /** Words of the code, in a template only where something is put into them. */
    const quoted = (words) => ((node.type === 'StringLiteral' ? /\$\{/ : /\$\{|["'\n\\]/).test(words) ? `\`${words}\`` : quote + words + quote)
    const inner = innerOf(mod, node)
    const isStyle = !isName && /\burl\(/.test(text)
    const styles = isStyle ? [...inner.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)] : []
    const old = styles.find((m) => was && names(m[2], was)) ?? styles.at(-1)
    /** An address where the old one was. A veil over the picture stays, and so do the other words of a style. */
    const dressed = (address) => (!isStyle ? address : old ? `${inner.slice(0, old.index)}url(${address})${inner.slice(old.index + old[0].length)}` : `url(${address})`)
    if (this.isShared(file) && !this.takesImport({ mod, node, element })) {
      const address = this.addressOf(file)
      if (isPiece(old?.[2] ?? (isStyle ? '' : inner), Boolean(this.pathsIn(mod)))) return { node, code: quoted(dressed(address.replace(/^\//, ''))), needs: [] }
      if (isStyle && (attr?.value === node || isClass(text))) return { node, code: quote + dressed(isClass(text) ? this.inClass(file) : address) + quote, needs: [] }
      const based = this.hasBase || /\bBASE_URL\b/.test(text) ? `\${import.meta.env.BASE_URL}${address.slice(1)}` : address
      const around = isName && [...placesIn(mod.ast)].find((place) => place.node.expressions?.includes(node))?.node
      if (!around) return { node, code: quoted(dressed(based)), needs: [] }
      const at = around.expressions.indexOf(node)
      return { node: around, code: quoted(mod.code.slice(around.start + 1, around.quasis[at].end) + based + mod.code.slice(around.quasis[at + 1].start, around.end - 1)), needs: [] }
    }
    if (near) {
      const relative = path.posix.relative(dirOf(mod.file), file)
      return { node, code: `${quote}${relative.startsWith('.') ? relative : `./${relative}`}${quote}`, needs: [] }
    }
    if (attr?.value === node && this.pathsIn(mod)?.[element?.tag] === tagName(attr.name)) return { node, code: `${quote}${await this.sourceOf(file, mod.file, was && { source: inner, file: target.file })}${quote}`, needs: [] }
    const like = isName && mod.imports.find((i) => i.local === named.name)
    const need = await this.importFor(file, mod, like && target.file && { ...like, file: target.file })
    const isWhole = node.type === 'Identifier' || (attr && tagName(attr.name) === 'src' && this.takesAll(mod, element))
    const imported = isWhole ? need.component : this.addressIn(need.component)
    return { node, code: isStyle ? quoted(dressed(`\${${imported}}`)) : imported, needs: [need] }
  }

  /**
   * Puts another picture in the place of one.
   * @param {{ ids?: string[], src: string, sheet?: boolean, nth?: [number, number][], words?: string, index?: number, kept: string, name?: string, file?: string, width?: number, height?: number, whole?: { kept: string, name: string, width: number, height: number, at: { x: number, y: number } } }} asked `index` is the choice of the person when there are several places, `file` is where the new one lies when the project has it already, and `whole` is the picture that this one was cut from, with what is seen of it there
   */
  async replace(asked, dropped = null) {
    if (asked.drawn) return this.redraw(asked)
    if (asked.gone) return this.takeOut(asked)
    const { project } = this
    const { ids, src, index, kept, name, file: chosen, width, height, whole } = asked
    if (whole && !project.assets.has(whole.kept ?? '')) throw new EditError(GONE)
    const [place, places] = await this.chosen(asked)
    if (place.itself) return this.anew(place.file, asked)
    const isTag = Boolean(place.id)
    // The same place may have got another picture already: the new one comes instead of that. A lighter file is there for other places too.
    const last = this.lastAt(place)
    const again = last?.picture?.file && !last.picture.light && last.picture.file === place.target.file ? last : null
    if (again) return this.instead(again, (images) => images.replace({ ...asked, src: again.picture.src, index: again.picture.index }, again))
    const drawing = isTag && project.edits.find((e) => e.drawn && e.id === place.id && e.picture.file === place.target.file)
    if (drawing) return this.redraw({ ...asked, ids: [place.id] })
    const old = place.target.file
    const inside = old && isOwn(old)
    const only = place.target.beside ? 'beside' : this.takesAddress(place) ? 'address' : this.takesImport(place) ? 'import' : null
    const [from, owner] = [place.mod?.file ?? place.file, place.element?.owner ?? null]
    const { file, fresh } = await this.place({ kept, name, file: chosen }, { from, owner, was: old, only, folder: inside && (only !== 'address' || this.isShared(old)) ? dirOf(old) : null })
    if (file === old && !fresh) return { files: [], select: null }
    const pair = newId()
    const picture = { file, was: old ?? null, src, name: path.posix.basename(file), ...(places > 1 && { index }), ...(whole && { whole, moved: !dropped || Boolean(dropped.picture.moved) }) }
    const files = isTag ? await this.inTag(place, file, { pair, picture, width, height }) : await this.inCode(place, file, { pair, picture, id: ids?.[0] })
    if (fresh) project.bring({ file, kept, pair })
    project.tidy()
    return { files: [...files, file], select: null }
  }

  /** The edit that has put a picture there, or that has changed the file last. */
  lastAt({ id, name, at, file }) {
    const { edits } = this.project
    return id ? edits.find((e) => e.type === 'picture' && e.id === id && e.name === name && e.at === at) : edits.findLast((e) => e.file === file)
  }

  /** Takes a picture out of a long text. Its file stays, for other places may show it. */
  async takeOut(asked) {
    const { project } = this
    const [{ file, text, target, ...place }] = await this.chosen(asked)
    if (text === undefined) throw new EditError('Этот текст приходит не из файлов проекта, и убрать картинку отсюда нельзя.')
    const next = withoutPicture(text, place)
    if (next === null) throw new EditError('Эта картинка записана в статье необычно, и убрать её может только Claude.')
    // One that this draft has only just put there goes without a trace.
    const last = project.edits.findLast((e) => e.file === file)
    const isNew = last?.picture?.files?.length === 1 && last.picture.files[0] === target.file && this.inText(file, text, target).length === 1
    if (isNew) return project.drop(last), { files: [file, target.file], select: null }
    const name = path.posix.basename(target.file ?? target.address.split(/[?#]/)[0])
    return { files: this.put(file, text, next, { picture: { was: target.file ?? null, src: asked.src, name, gone: true } }), select: null }
  }

  /** Another picture in a file that is called the same from then on. What is in it has to be of the kind that the name says. */
  anew(file, { src, ids, kept }, light = false) {
    const { project } = this
    if (!KEPT.test(kept ?? '')) throw new EditError(GONE)
    if (typeOf(kept) !== typeOf(file)) throw new EditError(`Код ждёт здесь файл ${path.extname(file)}, а эта картинка другого вида.`)
    const there = project.raw(file)
    const edits = project.edits.filter((e) => !(e.type === 'asset' && e.file === file))
    const edit = { type: 'asset', uid: newId(), pair: newId(), file, rev: '', kept, created: true, over: digest(there), picture: { file, was: file, src, name: path.posix.basename(file), ...(light && { light }) }, ...(ids?.[0] && { id: ids[0] }) }
    project.edits = isSame(there, kept) ? edits : [...edits, edit]
    return { files: [file], select: null }
  }

  /** Makes an edit anew, as if the one before had never been there. */
  async instead(last, make) {
    const { project } = this
    const before = project.edits
    project.drop(last)
    try {
      const { files } = await make(project.images())
      // With the picture of the project itself nothing is left of the edit, and the page has to get it back.
      return { files: [...new Set([...files, last.file, last.picture.file])].filter(Boolean), select: null }
    } catch (error) {
      project.edits = before
      throw error
    }
  }

  /**
   * Where the code draws what is seen on the page: in the tag of the drawing itself, or in that of the component that it is in.
   * @param {{ ids?: string[], lines?: string }} asked `ids` are the elements that show nothing but the drawing, the nearest first, and `lines` is what its lines say on the page
   * @returns {Promise<{ mod: object, element: object } | null>}
   */
  async drawing({ ids = [], lines = '' }) {
    // A phone knows none of the tags that would take its place.
    if (this.isNative) return null
    for (const id of ids) {
      const { live, element } = this.project.find(id)
      const found = element ? await this.drawnBy(live, element) : []
      const place = found.length > 1 ? found.find((one) => linesOf(one.element.node) === lines) : found[0]
      // What a component gets into its own tag is no matter of those around it.
      if (place || element?.tag === 'svg') return place ?? null
    }
    return null
  }

  /** Tags that may draw what a tag shows. A component hands its own attributes to them. */
  async drawnBy(mod, element, depth = 0) {
    if (kindOf(mod, element)) return [{ mod, element }]
    const { project } = this
    const { mods } = project.scan()
    const [file, name] = (await project.componentKey(element.tag, mod, mods))?.split('#') ?? []
    if (!mods.has(file) || depth > 4) return []
    const home = project.live(mods.get(file))
    const own = [...home.elements.values()].filter((el) => el.owner === name && el.node.openingElement.attributes.some((a) => a.type === 'JSXSpreadAttribute'))
    return (await Promise.all(own.map((el) => this.drawnBy(home, el, depth + 1)))).flat()
  }

  /**
   * Puts a file in the place of a drawing that the code holds itself, or that it makes a component of.
   * @param {{ ids: string[], lines?: string, kept: string, name?: string, file?: string, width?: number, height?: number, whole?: object, drawn: { size: [number, number], on?: { fill?: string, stroke?: string, strokeWidth?: string }, loose?: boolean } }} asked
   *   `drawn` is how the old one is seen there: its size, what the styles of the page say of its colours and lines, and whether it takes all the room only because nothing says its size
   */
  async redraw(asked) {
    const { project } = this
    const place = await this.drawing(asked)
    const id = place?.element.id ?? asked.ids[0]
    const last = project.edits.find((e) => e.drawn && e.id === id)
    if (last) return this.instead(last, (images) => images.redraw({ ...asked, ids: [id], drawn: last.drawn }))
    if (!place) throw new EditError(WORKED_OUT)
    const { file = null, fresh, kept = asked.kept, needs = [], code } = await this.drawnAs(asked, place)
    if (!code) return { files: [], select: null }
    if (deafTo(place.mod, place.element, code).length) throw new EditError(GIVEN)
    const pair = newId()
    const name = file ?? asked.name ?? asked.file ?? 'drawing.svg'
    const picture = { ...(file && { file }), name: path.posix.basename(name), ...(asked.whole && { whole: asked.whole }) }
    const { files } = await project.stage({ type: 'picture', id, was: goneFrom(place.mod, place.element), code, needs, pair, picture, drawn: asked.drawn })
    if (fresh) project.bring({ file, kept, pair })
    project.tidy()
    return { files: file ? [...files, file] : files, select: null }
  }

  /** What stands in the code for a file: another component of an SVG, the shapes themselves, or a picture where the file is no drawing. */
  async drawnAs(asked, place) {
    const { kept, name, file, width, height, drawn } = asked
    if (!KEPT.test(kept ?? '')) throw new EditError(GONE)
    const { mod, element } = place
    const kind = kindOf(mod, element)
    const text = isVector(kept) ? this.project.assets.read(kept).toString() : null
    if (kind === 'file' && text) return this.asComponent(asked, place)
    const has = saidBy(element)
    // What an icon of a set is given at once with others says nothing to a drawing.
    if (kind === 'icon' && has.more) throw new EditError(GIVEN)
    const svg = text && readSvg(text)
    const [, , w, h] = svg?.box ?? boxOf(text ? sizeOfSvg(text) : { width, height }) ?? [0, 0, ...drawn.size]
    // A component has a size of its own, which goes with it.
    const [wide, high] = kind === 'code' || has.size ? [] : fitted([w, h], drawn.size)
    const attrs = { ...(wide && { width: wide, height: high }), ...(kind === 'icon' && !has.label && { 'aria-hidden': true }) }
    const shapes = svg && drawnFrom(svg, { ...this.partsFor(place, name ?? file), mod, element, attrs, on: drawn.on, old: kind === 'code' ? readCode(mod, element.node) : null })
    if (shapes) return { code: shapes }
    const { file: at, fresh } = await this.place({ kept, name, file }, { from: mod.file, owner: element.owner, was: null })
    const { src, need } = await this.srcOf(at, mod)
    const made = { file: at, fresh, needs: need ? [{ component: need.component, imported: need.imported, importPath: need.importPath }] : [] }
    // Something small stays a drawing to all that is around it, and so does what is given more than its tag says.
    if (has.more || has.ref || (kind !== 'file' && Math.max(...drawn.size) <= LARGE)) return { ...made, code: `<svg${attrsText({ ...attrs, viewBox: `0 0 ${w} ${h}` })}>\n${step(mod.code)}<image href=${src} width="${w}" height="${h}" />\n</svg>` }
    const room = [element.props.width, element.props.height].map((side) => parseFloat(side) || 0)
    const [own, tall] = wide ? [wide, high] : room.every(Boolean) ? fitted([w, h], room) : drawn.loose ? ['100%'] : []
    const { lazy, async: later } = this.habits()
    return { ...made, code: `<img src=${src} alt=""${attrsText({ width: own, height: tall, loading: lazy && 'lazy', decoding: later && 'async' })} />` }
  }

  /** Another SVG beside the old one, made a component the same way: `import Logo from './logo.svg?react'`. */
  async asComponent({ kept: given, name, file: chosen, drawn }, { mod, element }) {
    const { assets } = this.project
    const like = fileOfTag(mod, element.tag)
    const [source, query = ''] = like.source.split(/(?=\?)/)
    const old = await this.importOf(source, mod.file)
    const folder = old && isOwn(old) && !this.isShared(old) ? dirOf(old) : null
    // One that the project has already may stand in other places too, and stays as it is.
    const painted = old && !chosen && inColorAround(assets.read(given).toString(), this.project.bytes(old).toString(), drawn.on)
    const kept = painted ? assets.put(Buffer.from(painted), 'svg') : given
    const { file, fresh } = await this.place({ kept, name, file: chosen }, { from: mod.file, owner: element.owner, was: old, folder, only: 'import' })
    if (file === old && !fresh) return {}
    const importPath = (await this.sourceOf(file, mod.file, old && { source, file: old })) + query
    const known = mod.imports.find((i) => i.source === importPath && i.imported === like.imported && !i.typeOnly)
    const component = known?.local ?? this.localOf(file, mod, { local: like.local, file: old ?? source })
    return { file, fresh, kept, needs: [{ component, imported: like.imported, importPath }], code: `<${component} />` }
  }

  /** What the parts of a drawing are called after, and which names the rest of the code has already. With `gone` it takes the place of what stands there. */
  partsFor({ mod, element: { owner, node } }, given, gone = true) {
    const codes = [...this.codes].map(([file, code]) => (file === mod.file ? (gone ? mod.code.slice(0, node.start) + mod.code.slice(node.end) : mod.code) : code))
    return { name: stemOf(nameFor({ given, owner, kind: 'svg', beside: [] })), isTaken: (id) => codes.some((code) => code.includes(`"${id}"`)) }
  }

  /** The place that is meant, and how many there are. */
  async chosen({ index, ...asked }) {
    const places = await this.find(asked)
    if (!places.length) throw new EditError(this.why ?? FROM_DATA)
    if (places.length > 1 && !places[index]) throw new EditError('Эта картинка записана в коде в нескольких местах. Выберите, где её заменить.')
    return [places[places.length > 1 ? index : 0], places.length]
  }

  async inTag(place, file, { pair, picture, width, height }) {
    const { node, code, needs } = await this.written(place, file)
    const whole = node === place.holder
    const at = placesOf(place.attr.value).findIndex((one) => (whole ? one.holder : one.node) === node)
    const { files } = await this.project.stage({ type: 'picture', id: place.id, name: place.name, at, ...(whole && { whole }), was: sourceOf(place.mod, node), code, needs, pair, picture, ...(width && height && { size: [width, height] }) })
    return files
  }

  async inCode(place, file, { pair, picture, id }) {
    let after
    if (place.text !== undefined) {
      const { text, start, end, target } = place
      const next = target.file && dirOf(target.file) === dirOf(file) ? swapped(text.slice(start, end), path.posix.basename(target.file), coded(path.posix.basename(file))) : null
      return this.put(place.file, text, text.slice(0, start) + (next ?? this.addressOf(file)) + text.slice(end), { pair, picture, id })
    }
    if (place.css !== undefined) {
      const { css, start, end, target } = place
      const old = css.slice(start, end)
      const address = this.inSheet(file, place.file, old)
      const quote = old.match(/^url\(\s*(["'])/)?.[1] ?? (/[\s()]/.test(address) ? '"' : '')
      const next = target.file && dirOf(target.file) === dirOf(file) ? swapped(old, path.posix.basename(target.file), path.posix.basename(address)) : null
      after = css.slice(0, start) + (next && !/[\s()]/.test(next.slice(4, -1)) ? next : `url(${quote}${address}${quote})`) + css.slice(end)
      return this.put(place.file, css, after, { pair, picture, id })
    }
    const { mod, short } = place
    const { node, code, needs } = await this.written(place, file)
    const s = new MagicString(mod.code)
    const local = needs.length ? addImports(s, mod, needs).get(needs[0].component) : null
    const text = local && local !== needs[0].component ? code.replace(needs[0].component, local) : code
    s.overwrite(node.start, node.end, short ? `${node.name}: ${text}` : text)
    if (/\.json$/.test(mod.file)) return this.put(mod.file, mod.code.slice(1, -1), s.toString().slice(1, -1), { pair, picture, id })
    const next = parseModule(mod.file, s.toString())
    const clean = new MagicString(next.code)
    dropImports(clean, next, mod)
    return this.put(mod.file, mod.code, sameEnds(clean.toString(), mod.code), { pair, picture, id })
  }

  put(file, before, after, { pair, picture, id }) {
    const { files } = this.project.stagePatches([{ file, before, after }], pair, picture.name)
    Object.assign(this.project.edits.at(-1), { picture, ...(id && { id }) })
    return files
  }

  /** How much the files behind pictures of the page weigh, and whether lighter ones could take their places: of one that `moves` there is none. With `itself` the code does not name the file, and a lighter one has to be called the same. One from elsewhere has no file here. */
  async weigh(all) {
    const weights = []
    for (const src of all) {
      const file = this.fileAt(src)
      const bytes = file && this.project.bytes(file)
      const heavy = Boolean(bytes) && isHeavy(bytes) && isOwn(file) && !this.hasScales(file)
      const itself = heavy && this.project.exists(file) && !(await this.renaming(file, file)).length
      weights.push({ bytes: bytes ? bytes.length : null, ...(bytes && { file }), heavy, ...(itself && { itself }), ...(bytes && isMoving(bytes) && { moves: true }) })
    }
    return { weights }
  }

  /** Which of these pictures the code names by all of their address, so that a file can take their places. */
  async named(all) {
    const named = []
    for (const asked of all) {
      const places = await this.find(asked)
      named.push(places.length > 0 && places.every(({ target }) => target.address))
    }
    return { named }
  }

  /** Puts files in the places of pictures that the page has from elsewhere. One that no file can take the place of stays as it is. */
  async take(pictures) {
    const { project } = this
    const files = []
    for (const one of pictures) {
      const { edits, sources } = project
      try {
        // Several places may name the same picture. Each of them gets the same file, one after another.
        files.push(...(await project.images().replace({ ...one, index: 0 })).files)
      } catch (error) {
        if (!(error instanceof EditError)) throw error
        Object.assign(project, { edits, sources })
      }
    }
    if (!files.length) throw new EditError(FROM_DATA)
    return files
  }

  /**
   * Puts a lighter file in the place of a picture, wherever the code names it. With a picture that so far exists only in drafts
   * it is as if the light one had been there from the start. One of the project stays on the disk: something else may need it.
   * @param {{ src: string, kept: string }} asked `src` is its address on the page
   */
  async lighten({ src, kept }) {
    const { project } = this
    const old = this.fileAt(src)
    if (!old || !project.assets.has(kept ?? '')) throw new EditError(GONE)
    if (this.hasScales(old)) throw new EditError('Рядом лежат размеры этой картинки для других экранов, и облегчать их нужно вместе. Попросите Claude в чате.')
    const waits = !project.exists(old)
    const file = this.beside(old, path.extname(kept), waits)
    if (waits) {
      const before = project.edits
      const alone = !this.pictures().some((other) => other !== old && path.posix.basename(other) === path.posix.basename(old))
      const { pair } = project.asset(old)
      project.edits = before.map((e) => {
        const isIt = (written) => alone || (written.includes('/') ? this.leads(written, e.file) === old : e.pair === pair)
        const next = JSON.parse(JSON.stringify(e), (key, value) => (typeof value === 'string' ? renamed(value, old, file, isIt) : value))
        if (e.type === 'asset' && e.file === old) next.kept = kept
        return JSON.stringify(next) === JSON.stringify(e) ? e : { ...next, v: (e.v ?? 0) + 1 }
      })
      const changed = project.edits.filter((e, i) => e !== before[i]).map((e) => e.file)
      return { files: [...new Set([...changed, old])], select: null }
    }
    const changes = await this.renaming(old, file)
    if (!changes.length) return this.anew(old, { src, kept }, true)
    const [pair, picture] = [newId(), { file, was: old, src, name: path.posix.basename(file), light: true }]
    const { files } = project.stagePatches(changes, pair, picture.name)
    // One picture is told of once, in however many files it is named.
    project.edits = project.edits.map((e) => (e.pair === pair ? { ...e, picture, ...(e.file !== files[0] && { quiet: true }) } : e))
    project.bring({ file, kept, pair })
    return { files: [...files, file], select: null }
  }

  /** Whether an app has the same picture for other screens beside it: `logo@2x.png`. */
  hasScales(file) {
    return this.isNative && this.inside(dirOf(file), []).some((name) => name !== path.posix.basename(file) && unscaled(name) === path.posix.basename(unscaled(file)))
  }

  /** What the same picture is called in another file: `hero.png` and `hero.webp` lie side by side. One that `waits` for the edits gives its name up. */
  beside(old, end, waits) {
    const { edits, promised } = this.project
    const stem = stemOf(old)
    const taken = this.inside(dirOf(old), [...edits.filter((e) => e.type === 'asset' && !(waits && e.file === old)), ...promised()]).map((name) => name.toLowerCase())
    let name = stem + end
    for (let n = 2; taken.includes(name.toLowerCase()); n++) name = `${stem}-${n}${end}`
    return `${dirOf(old)}/${name}`
  }

  /** Files that name a picture, as they are once it goes by another name. */
  async renaming(old, file) {
    const { project } = this
    const [from, to] = [old, file].map((one) => path.posix.basename(one))
    const data = this.data().map((at) => [at, project.text(at) ?? ''])
    const changes = []
    const change = (file, code, places) => {
      const text = new MagicString(code)
      let last = 0
      // A style may hold a string, and is the same place then.
      for (const { start, end } of places.sort((a, b) => a.start - b.start)) {
        const next = start < last ? null : swapped(code.slice(start, end), from, to)
        if (next) text.overwrite(start, (last = end), next)
      }
      if (last) changes.push({ file, before: code, after: text.toString() })
    }
    for (const [at, code] of [...this.codes, ...data]) {
      if (!code.includes(from) && !code.includes(encodeURI(from))) continue
      const strings = (await this.namedIn(at, code)).filter((e) => e.file === old).map(({ start, source }) => ({ start, end: start + source.length }))
      change(at, code, [...strings, ...this.styled(at, { file: old }, code)])
    }
    for (const [at, text] of this.texts) change(at, text, this.inText(at, text, { file: old }))
    for (const at of this.sheets) change(at, project.text(at) ?? '', this.styled(at, { file: old }))
    return changes
  }

  /** What most pictures of the site have in their tags. */
  habits() {
    const all = [...this.project.scan().mods.values()].flatMap((mod) => [...mod.elements.values()].filter((el) => el.tag === 'img'))
    const most = (has) => all.length > 1 && all.filter(has).length > all.length / 2
    const has = (name) => (el) => name in el.props || el.dynamic.includes(name)
    return { lazy: most((el) => el.props.loading === 'lazy'), async: most((el) => el.props.decoding === 'async'), sized: most((el) => has('width')(el) && has('height')(el)) }
  }

  /** The component that this file is to show a new picture by, with the import that it needs. Null where the framework has none for that, or where the site does without it. */
  frameFor(mod) {
    const { pictures } = this.project.known
    if (!pictures || (pictures.only && langOf(mod) !== pictures.only)) return null
    const { imported = 'default' } = pictures
    const all = [...this.project.scan().mods.values()]
    const has = (test) => all.some((one) => [...one.elements.values()].some((el) => test(one, el)))
    if (has((_, el) => el.tag === 'img') && !has((one, el) => this.takesAll(one, el))) return null
    const own = mod.imports.find((i) => i.imported === imported && pictures.takes.test(i.source))
    return { component: own?.local ?? pictures.tag, imported, importPath: own?.source ?? pictures.from, other: `Site${pictures.tag}` }
  }

  /** Takes in a picture from the editor. `icon`: it is a drawing that may stand in a row of words. */
  async keep(data) {
    const about = await this.project.assets.keep(data)
    return { ...about, ...(this.asIcon(about.kept) && { icon: true }) }
  }

  /** A drawing that is as small as an icon, with its size. */
  asIcon(kept) {
    const text = isVector(kept) ? this.project.assets.read(kept).toString() : null
    const svg = text && readSvg(text)
    const size = svg && sizeAsIcon(svg, sizeOfSvg(text))
    return size ? { svg, size } : null
  }

  /** A new drawing as code, the way icons stand there. Null for one that is better off as a file. `side` is how high the words beside it let it be. */
  inWords({ kept, name }, { mod, element, side }) {
    const { svg, size } = this.asIcon(kept) ?? {}
    if (!svg) return null
    const [width, height] = side ? fitted(size, [side, side]) : size.map(Math.round)
    const code = drawnFrom(svg, { ...this.partsFor({ mod, element }, name, false), mod, element, old: null, attrs: { width, height, 'aria-hidden': true } })
    return code && code.length <= LONG ? code : null
  }

  /**
   * Puts new pictures on the page. Without any it only tells whether there is a place for one.
   * @param {{ place: object, pictures: { kept: string, name?: string, file?: string, width?: number, height?: number, written?: boolean }[], look?: { stretch?: boolean, fluid?: boolean, side?: number } }} asked
   *   `written`: the person has it as code and not as a file. `look` is what the page would do to a picture there: `stretch` it to the size of its neighbours, and whether it is `fluid`, so that it
   *   never gets wider than its place. With `side` it stands in a row of words that are so high
   */
  async add({ pictures, look = {}, ...input }) {
    const { project } = this
    if (input.seam) return this.addToText(pictures, input.seam)
    const { file: from, live, element } = project.find(input.place.into ?? input.place.before ?? input.place.after)
    if (!element) throw new EditError('Элемент не найден: файл изменился. Обновите страницу редактора.')
    if (!pictures.length) return project.stage({ ...input, code: '<img src="" alt="" />', needs: [] })
    const pair = newId()
    const habits = this.habits()
    const frame = this.frameFor(live)
    const [lines, needs, shown, brought] = [[], [], [], []]
    for (const { width, height, written, ...picture } of pictures) {
      const { kept } = picture
      const drawing = !this.isNative && (written || look.side) ? this.inWords(picture, { mod: live, element, side: look.side }) : null
      if (drawing) {
        lines.push(drawing)
        continue
      }
      const { file, fresh } = await this.place(picture, { from, owner: element.owner })
      shown.push(file)
      const size = isVector(file) ? sizeOfSvg(project.assets.read(kept).toString()) : null
      const own = size && !size.own ? [size.width, size.height] : [width, height]
      if (this.isNative) lines.push(await this.nativeTag({ file, from, size: own, isDrawn: isVector(file), look, quote: quoteOf(live) }, needs))
      else {
        // The component knows how large an imported picture is, and has to be told so of any other.
        const isFramed = Boolean(frame) && (!this.isShared(file) || own.every((side) => side > 0))
        const [w, h] = isFramed ? (this.isShared(file) ? own.map(Math.round) : []) : (size && !size.own) || habits.sized ? own : []
        const { src, need } = await this.srcOf(file, live, needs, isFramed)
        for (const one of [need, isFramed && frame]) if (one && !needs.includes(one)) needs.push(one)
        const classes = [look.stretch && 'self-start', look.fluid === false && 'h-auto max-w-full'].filter(Boolean).join(' ')
        const style = [look.stretch && "alignSelf: 'flex-start'", look.fluid === false && "maxWidth: '100%', height: 'auto'"].filter(Boolean).join(', ')
        const shape = !classes ? null : project.hasTailwind() ? `className="${classes}"` : `style={{ ${style} }}`
        const ways = isFramed ? [] : [habits.lazy && 'loading="lazy"', habits.async && 'decoding="async"']
        lines.push([`<${isFramed ? frame.component : 'img'}`, `src=${src}`, 'alt=""', w && h && `width={${w}} height={${h}}`, ...ways, shape, '/>'].filter(Boolean).join(' '))
      }
      if (!fresh || brought.includes(file)) continue
      brought.push(file)
      // The next one of them must not take the same name.
      project.bring({ file, kept, pair })
    }
    const picture = shown.length ? { files: shown } : { name: path.posix.basename(pictures[0].name ?? pictures[0].file ?? 'drawing.svg') }
    const done = await project.stage({ ...input, code: lines.join('\n'), needs: needs.map(({ file: _, ...need }) => need), pair, picture })
    return { ...done, files: [...done.files, ...brought] }
  }

  /** A new picture of an app on React Native. It asks for the file right there, and says how large it is. */
  async nativeTag({ file, from, size, isDrawn, look, quote }, needs) {
    const { draws, ...need } = imageTag(this.project, isDrawn || needs.some(({ importPath }) => importPath === 'expo-image'))
    if (isDrawn && !draws) throw new EditError(NO_SVG)
    if (!needs.some(({ importPath }) => importPath === need.importPath)) needs.splice(0, needs.length, need)
    return `<Image source={require(${quote}${await this.sourceOf(file, from)}${quote})} style={${sizeStyle(size, look, quote)}} />`
  }

  /**
   * Puts new pictures between two pieces of a long text, such as an article in Markdown. Without any it only tells whether there is a place for one.
   * @param {Parameters<typeof seamIn>[1]} seam
   */
  async addToText(pictures, seam) {
    const { project } = this
    const found = seamIn(this.texts, seam, (file, address, src) => {
      const shown = this.shown(src)
      return this.isShown(this.targetIn(address, file, shown), shown)
    })
    if (!found) throw new EditError(ELSEWHERE)
    const { file, code, at, isFirst } = found
    // Where the pictures of a text lie beside it, the new one does too.
    const near = picturesIn(code, file).flatMap(({ address }) => {
      const target = !address.startsWith('/') && this.targetIn(address, file, {})
      return target?.file && isOwn(target.file) ? [{ address, file: target.file }] : []
    })[0]
    if (!near && !project.shared) throw new EditError('У проекта нет папки для файлов, которые статья может назвать по адресу.')
    if (!pictures.length) return { files: [], select: null }
    const pair = newId()
    const [shown, brought, lines] = [[], [], []]
    for (const { kept, name, file: chosen } of pictures) {
      const { file: to, fresh } = await this.place({ kept, name, file: chosen }, { from: file, owner: null, only: near ? 'beside' : 'address', folder: near ? dirOf(near.file) : null })
      shown.push(to)
      lines.push(`![](${near ? near.address.replace(/[^/]*$/, coded(path.posix.basename(to))) : this.addressOf(to)})`)
      if (!fresh || brought.includes(to)) continue
      brought.push(to)
      // The next one of them must not take the same name.
      project.bring({ file: to, kept, pair })
    }
    const end = code.includes('\r\n') ? '\r\n' : '\n'
    const [before, after, words] = [code.slice(0, at), code.slice(at), lines.join(end + end)]
    // An empty line is what tells one piece from another.
    const next = isFirst ? before + words + end + end + after : before + end + end + words + (/^[ \t]*\r?\n[ \t]*(\r?\n|$)/.test(after) || !after.trim() ? '' : end) + after
    const files = this.put(file, code, next, { pair, picture: { files: shown, name: path.posix.basename(shown[0]) } })
    return { files: [...files, ...brought], select: null }
  }
}

/** Whether another picture can take the place of one, and where. Nothing changes. A drawing asks for the file too, once it is known: not every one can stand there. */
export async function placesFor(project, asked) {
  if (asked.drawn) return drawingFor(project, asked)
  const images = project.images()
  const places = await images.find(asked)
  return { why: places.length ? null : (images.why ?? FROM_DATA), places: places.map(({ mod, file = mod?.file, line, name, about = null, itself }) => ({ file, line, name, about, ...(itself && { itself }) })) }
}

async function drawingFor(project, asked) {
  // Nothing of this is meant to stay.
  const images = project.as(project.state()).images()
  const place = await images.drawing(asked)
  try {
    if (asked.kept) await images.redraw(asked)
    else if (!place) throw new EditError(WORKED_OUT)
  } catch (error) {
    if (error instanceof EditError) return { why: error.message, places: [] }
    throw error
  }
  return { why: null, places: place ? [{ file: place.mod.file, line: place.element.line, name: place.element.tag, about: null }] : [] }
}

export const isAdding = (edit) => edit.type === 'insert' && Array.isArray(edit.pictures)
