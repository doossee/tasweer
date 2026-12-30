// Pictures of an app. They are chosen, kept and brought to the project as those of a site are, but the code calls a picture by its place in the project, and it may
// stand in a widget, in the data, or behind a name for all pictures of the app.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import MagicString from 'magic-string'
import { sizeOfSvg } from '../assets.js'
import { unitsIn } from '../dart/change.js'
import { stringOf } from '../dart/imports.js'
import { constantFor, makerOf, mayBe, missingIn, nameAfter, packageOf, pictureMade, placesIn, renamedAt, saying, shownAt, toldAs, usesOf, withConstant } from '../dart/pictures.js'
import { sizedAs } from '../dart/units.js'
import { EditError } from '../errors.js'
import { Images } from '../images.js'
import { isPicture } from '../sources.js'
import { assetsIn, besideList, isTaken, PUBSPEC } from './assets.js'

const FROM_DATA = 'Эта картинка приходит из данных, а не из кода приложения.'
const PUT_TOGETHER = 'Адрес этой картинки код собирает из данных, и вместе с ней сменились бы другие.'
const NOT_EVERYWHERE = 'Картинки AVIF Flutter показывает не на всех телефонах. Сохраните её как WebP, JPEG или PNG.'
const IN_COPIES = 'У этой картинки есть копии для чётких экранов (2.0x, 3.0x), и менять их надо вместе. Попросите Claude.'
/** Copies of a picture for sharper screens lie in folders beside it: `images/2.0x/tea.png`. */
const COPY = /(^|\/)\d+(\.\d+)?x\/[^/]+$/
/** Folders where the pictures of an app are kept as a rule, the most telling first. */
const FOLDERS = { photo: ['assets/images', 'assets/img', 'assets/pictures', 'images', 'assets'], drawing: ['assets/icons', 'assets/svg', 'assets/svgs', 'assets/vectors', 'assets/images', 'images', 'assets'] }
const DRAWINGS = /(^|\/)(icons?|svgs?|vectors?|logos?|flags)$/i
/** By these names a thing is told a picture, and by those it is known itself: with another one it would be another thing. */
const PICTURES = /(icon|ima?ge?|pic|photo|asset|avatar|logo|cover|banner|poster|thumb|illustration|art|file|svg)/i
const ITSELF = /^_?(id|uid|slug|key|code|type|kind|route|path|value|title|label|text)$/i

/** What may name a picture beside the code of the app: its settings, data and tests, and tools that make the sign of the app out of one. */
const TEXTS = /\.(dart|ya?ml|json|arb|md|html|xml|plist|gradle|kts|kt|java|swift|mm?|txt|csv|js|sh)$/i
/** Folders with nothing in them that a person has written. */
const MADE = new Set(['build', 'Pods', 'node_modules', 'ephemeral', 'DerivedData'])
/** What is larger is no text that a person reads. */
const MOST = 1 << 20

function* textsOf(root, dir = '') {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || MADE.has(entry.name)) continue
    const file = path.posix.join(dir, entry.name)
    if (entry.isDirectory()) yield* textsOf(root, file)
    else if (TEXTS.test(entry.name) && fs.statSync(path.join(root, file)).size < MOST) yield file
  }
}

const isVector = (file) => /\.svg$/i.test(file)
const isFar = (address) => /^https?:\/\//i.test(address)
const dirOf = (file) => path.posix.dirname(file)
const line = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const decoded = (text) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const normal = (address) => {
  try {
    return new URL(address).href
  } catch {
    return address
  }
}

/** What a new picture is told of its size, `own` is that of its file. */
function sizesOf(own, isDrawn, { side, room, fills, stretch }, units) {
  if (fills) return isDrawn ? [] : ['fit: BoxFit.cover']
  const say = (name, size) => `${name}: ${sizedAs(String(Math.round(size)), name === 'width' ? 'across' : 'along', units)}`
  if (!own?.width || !own.height) return side ? [say('height', side)] : []
  const isInRow = Boolean(room) && !stretch
  const high = isInRow && side ? Math.min(side, own.height) : own.height
  const wide = (own.width * high) / own.height
  if (isInRow && wide > room) return side ? [say('width', high), say('height', high), ...(isDrawn ? [] : ['fit: BoxFit.cover'])] : [say('width', room)]
  if (isDrawn) return [say('width', wide), say('height', high)]
  return high < own.height ? [say('height', high)] : []
}
const addressOf = (place) => place.into ?? place.before ?? place.after
const newId = () => randomBytes(4).toString('hex')

export class FlutterImages extends Images {
  /** The names of files in Dart are written like this. */
  get style() {
    return 'snake'
  }

  /** The app asks for a file at `/assets/` and its name in the code. The editor calls one that is on its way by its place alone. */
  fileAt(address) {
    if (isFar(address)) return null
    const route = address.split(/[?#]/)[0]
    for (const at of [route.replace(/^\/assets\//, ''), route.slice(1)]) {
      // Names with other letters may come here in a double wrap.
      for (const name of new Set([decoded(at), decoded(decoded(at))])) {
        const file = this.isHere(this.fileOf(name))
        if (file) return file
      }
    }
    return null
  }
  /** A package calls its own pictures by its name, and has them in `lib`. */
  fileOf(name) {
    const own = `packages/${this.project.name}/`
    return name.startsWith(own) ? `lib/${name.slice(own.length)}` : name
  }
  /** What the code calls a picture of the project. */
  addressOf(file) {
    return file.startsWith('lib/') ? `packages/${this.project.name}/${file.slice(4)}` : file
  }
  isShared() {
    return true
  }
  shown(src) {
    const file = this.fileAt(src)
    return { address: src, full: normal(src), file, name: isFar(src) ? null : file ? this.addressOf(file) : decoded(src.replace(/^\/assets\//, '')), drawn: null }
  }

  /** Whether a place says that this picture is to be shown. */
  isAt({ file, live, place }, { name, full }) {
    if (place.value === null) return false
    if (name === null) return isFar(place.value) && normal(place.value) === full
    const from = packageOf(place, live, this.project.libraries)
    return from ? `packages/${from}/${place.value}` === name : place.value === name || this.addressOf(this.fileOf(place.value)) === name
  }

  /** @returns {Promise<object[]>} the same as for a site. The widgets that a picture comes through are asked first, and then the data in the files near by */
  async find({ ids = [], src, nth = [], words = '' }) {
    this.why = null
    const { project } = this
    const shown = this.shown(src)
    const files = []
    /** An address that the code puts together, and what it needs for that. */
    let open = null
    for (const id of ids) {
      const { file, live, element } = project.find(id)
      if (!element) continue
      files.push(file)
      const mine = (places) => places.filter((place) => place.holder === element).map((place) => ({ file, live, place }))
      const own = mine(placesIn(live, project.libraries))
      const found = own.find((one) => this.isAt(one, shown))
      if (found) return this.choices(found, shown)
      if (!shown.name) continue
      const part = open && this.partIn(mine(saying(live, open.words)), open)
      if (part) return [part]
      for (const { place } of own) {
        const missing = missingIn(place.pieces, shown.name)
        if (missing !== null && !open) open = { place, words: missing, asks: place.pieces.find((piece) => typeof piece !== 'string').asks, shown }
      }
    }
    if (open) {
      const part = this.ofData(files, (live) => saying(live, open.words), (one) => this.partIn([one], open), nth, words)
      if (part.length === 1) return [this.partIn(part, open)]
      this.why = PUT_TOGETHER
      return this.itself(shown)
    }
    const found = this.ofData(files, (live) => placesIn(live, project.libraries), (one) => this.isAt(one, shown), nth, words)
    if (found.length === 1) return this.choices(found[0], shown)
    if (found.length) return found.map((one) => this.placed(one, shown, one.about))
    this.why = FROM_DATA
    return this.itself(shown)
  }

  /** The data in the files around these, the nearest first: of several things that have the same picture the one is meant that says the same words, or that stands in the same row. */
  ofData(files, placesOf, isIt, nth, words) {
    const read = line(words)
    const closer = (all, test) => {
      const found = all.filter(test)
      return found.length ? found : all
    }
    const isNamed = ({ about }) => Boolean(about) && read.includes(line(about))
    const isAt = ([at, of]) => ({ place }) => place.lists.some((list) => list.at === at && list.size === of)
    /** It says something else and stands in another row: the page has its picture from somewhere else. */
    const isOther = (one) => Boolean(read && one.about && one.place.lists.length) && !isNamed(one) && !nth.some((row) => isAt(row)(one))
    for (const group of this.project.around(files, true)) {
      const all = group.flatMap((file) => {
        const live = this.project.readable(file)
        if (!live) return []
        const about = (place) => place.words.find((one) => read.includes(line(one))) ?? place.words[0] ?? null
        return placesOf(live).filter((place) => !place.holder).map((place) => ({ file, live, place, about: about(place) })).filter(isIt)
      }).filter((one) => !isOther(one))
      if (all.length) return nth.reduce((found, row) => closer(found, isAt(row)), closer(all, isNamed))
    }
    return []
  }

  /** A place as it is known outside. */
  placed({ file, live, place }, shown, about = null) {
    const { holder, way, value, line, behind } = place
    return { place, file, mod: live, line, name: null, about, way, was: value, target: shown.file ? { file: shown.file } : { address: shown.address, full: shown.full }, ...(holder && { id: holder.id, element: holder }), ...(behind && { behind: true }) }
  }
  /** Of a part of an address: another picture has to lie in the same folder. */
  partIn(all, { asks, place, shown }) {
    const { libraries } = this.project
    const one = all.find(({ live, place }) => {
      const name = toldAs(place, live, libraries)
      return name && !ITSELF.test(name) && (name === asks || PICTURES.test(name))
    })
    return one ? { ...this.placed(one, shown), target: { file: shown.file, beside: true }, pieces: place.pieces } : null
  }
  /** A name for a picture leads to the place where that is said. When others use it too, only the person knows whether they are to change as well. */
  choices(one, shown) {
    const home = one.place.behind && this.behind(one.place)
    if (!home) return [this.placed(one, shown)]
    const { behind } = one.place
    const uses = [...this.project.scan().mods.values()].reduce((sum, mod) => sum + usesOf(this.project.live(mod), behind, this.project.libraries), 0)
    if (uses < 2) return this.choices(home, shown)
    return [this.placed(home, shown, 'Везде, где стоит эта картинка'), this.placed(one, shown, 'Только здесь')]
  }
  behind({ value, behind: { unit, home, name } }) {
    const { project } = this
    const file = project.rel(unit.path)
    const live = project.isModule(file) ? project.readable(file) : null
    const way = [home?.name, name].filter(Boolean).join('/')
    const place = live && placesIn(live, project.libraries).find((one) => !one.holder && one.value === value && one.way === way)
    return place ? { file, live, place } : null
  }

  lastAt({ id, file, way, target }) {
    const mine = this.project.edits.filter((e) => e.type === 'picture' && (id ? e.id === id : !e.id && e.file === file))
    return mine.find((e) => e.way === way) ?? mine.find((e) => target.file && e.picture?.file === target.file)
  }
  /** A place can name any file of the project. */
  takesAddress() {
    return true
  }

  async inTag(place, file, { pair, picture }) {
    const { project } = this
    const { mod, id, way, was, behind, target, pieces } = place
    const address = this.addressOf(file)
    const at = { type: 'picture', ...(id ? { id } : { file: place.file }), way, was, pair, picture }
    const stage = async (edit) => (await project.stage(edit)).files
    if (pieces) {
      const code = missingIn(pieces, address)
      if (code === null) throw new EditError(`Код ждёт здесь файл ${path.extname(target.file)}, а эта картинка другого вида. Сохраните её в нём и поставьте ещё раз.`)
      return stage({ ...at, code, piece: true })
    }
    const { libraries } = project
    const homes = (name) => project.home(name)
    const { by } = shownAt(place.place, mod, { isDrawn: isVector(target.file ?? new URL(target.full).pathname), isFar: !target.file }, isVector(file), { libraries, homes })
    const edit = { ...at, code: address, ...(by && { by }), ...(behind && { behind }) }
    const before = project.edits
    try {
      const { name, files = [] } = (behind && this.constantOf(place.place, target.file, file, { pair, title: picture.name })) || {}
      return [...files, ...(await stage({ ...edit, ...(name && { constant: name }) }))]
    } catch (error) {
      project.edits = before
      throw error
    }
  }
  inCode(place, file, about) {
    return this.inTag(place, file, about)
  }
  /** The name that a file has beside that of another one, or gets there. Null when it cannot have one. */
  constantOf(place, was, file, { pair, title }) {
    const { project } = this
    const known = constantFor(place, this.addressOf(file), project.libraries)
    if (known) return { name: known }
    const more = this.withName(place, was, file)
    if (!more) return null
    const { files } = project.stagePatches([more.change], pair, title)
    project.edits = project.edits.map((e) => (e.pair === pair && e.type === 'patch' ? { ...e, quiet: true } : e))
    project.learn()
    return { name: more.name, files }
  }
  /** One more name among those that the app has for its pictures. */
  withName(place, was, file) {
    const home = this.behind(place)
    const { behind } = place
    if (!home || !was || home.place.behind) return null
    const mod = this.plain(home.file)
    const at = mod && placesIn(mod, this.project.libraries).find((one) => !one.holder && one.way === home.place.way && one.value === home.place.value)
    const taken = new Set(behind.home ? [...behind.home.fixed.keys(), ...(behind.home.members ?? [])] : mod?.names)
    const name = nameAfter(behind.name, was, file, (one) => taken.has(one))
    const after = at && withConstant(mod, at, name, this.addressOf(file))
    return after ? { name, change: { file: home.file, before: mod.code, after } } : null
  }

  /** A small drawing stands in an app as any other picture does. */
  async keep(data) {
    const about = await this.project.assets.keep(data)
    if (/\.avif$/.test(about.kept)) throw new EditError(NOT_EVERYWHERE)
    return about
  }

  /** Of a list from the net a file cannot take the place of one: what shows the others knows only such as they are. */
  async named(all) {
    const named = []
    for (const asked of all) {
      const places = await this.find(asked)
      named.push(places.length > 0 && places.every(({ target, place, mod }) => target.address && this.takesFile(place, mod)))
    }
    return { named }
  }
  takesFile(place, mod) {
    const { project } = this
    try {
      shownAt(place, mod, { isDrawn: false, isFar: true }, false, { libraries: project.libraries, homes: (name) => project.home(name) })
      return true
    } catch (error) {
      if (!(error instanceof EditError)) throw error
      return false
    }
  }

  /** Whether anything still asks for a picture. */
  isAsked(file) {
    const { root, libraries } = this.project
    const name = this.addressOf(file)
    const isIt = (live, place) => (place.value === null ? mayBe(place.pieces, name) : this.isAt({ live, place }, { name }))
    const codes = [...this.codes.keys()].filter((at) => this.plain(at)?.dart)
    if (codes.some((at) => placesIn(this.plain(at), libraries).some((place) => isIt(this.plain(at), place)))) return true
    const word = path.posix.basename(file)
    const textOf = (at) => (at === PUBSPEC ? besideList(this.project.pubspec()) : (this.project.text(at) ?? ''))
    return [...textsOf(root)].some((at) => !codes.includes(at) && textOf(at).includes(word))
  }

  /** One with copies is made lighter by hand, all of them together. */
  async weigh(all) {
    const { weights } = await super.weigh(all)
    return { weights: weights.map((one, i) => (one.heavy && this.copiesOf(this.fileAt(all[i])).length ? { ...one, heavy: false } : one)) }
  }
  async lighten(asked) {
    const file = this.fileAt(asked.src)
    if (file && this.copiesOf(file).length) throw new EditError(IN_COPIES)
    return super.lighten(asked)
  }

  anew(file, asked, light) {
    if (this.copiesOf(file).length) throw new EditError(IN_COPIES)
    return super.anew(file, asked, light)
  }
  copiesOf(file) {
    const name = path.posix.basename(file)
    return this.project.filesLike(COPY, path.join(this.project.root, dirOf(file))).filter((one) => path.posix.basename(one) === name && dirOf(dirOf(one)) === dirOf(file))
  }

  /** Where the app calls its pictures by names, most of them at least: a place that does so, and tells the most of what a new one is to be called. */
  pattern(file) {
    const { project } = this
    const { libraries } = project
    const isShown = (place, live) => {
      const maker = place.value && place.holder ? makerOf(place, live, libraries) : null
      return Boolean(maker) && !maker.isFar
    }
    const all = [...project.scan().mods.values()].map((mod) => project.live(mod)).flatMap((live) => placesIn(live, libraries).filter((place) => isShown(place, live)))
    const named = all.filter(({ behind, value }) => behind && this.isHere(this.fileOf(value)))
    if (named.length <= all.length / 2) return null
    const far = ({ value }) => [isVector(value) !== isVector(file), dirOf(this.fileOf(value)) !== dirOf(file)].map(Number)
    return named.sort((a, b) => far(a)[0] - far(b)[0] || far(a)[1] - far(b)[1])[0]
  }

  /**
   * Puts new pictures on the page. Without any it only tells whether there is a place for one.
   * @param {{ place: object, pictures: { kept: string, name?: string, file?: string, width?: number, height?: number }[], look?: { side?: number, room?: number, fills?: boolean, stretch?: boolean } }} asked
   *   `look` is what there is for a picture on the page. A row has no end for what is in it, so there a picture is no higher than its `side`, and no wider than there is `room`. It `fills` a place
   *   that has a size of its own already. One that would `stretch` with the width of the page, larger than it is, stands at the side
   */
  async add({ pictures, look = {}, ...input }) {
    if (input.seam) return super.add({ pictures, look, ...input })
    const { project } = this
    const { live, element } = project.find(addressOf(input.place))
    if (!element) throw new EditError('Элемент не найден: файл изменился. Обновите страницу редактора.')
    const homes = (name) => project.home(name)
    if (!pictures.length) return project.stage({ ...input, ...pictureMade("''", false, [], homes) })
    const pair = newId()
    const units = unitsIn(live)
    const files = new Set()
    let { place } = input
    let select = null
    for (const { width, height, kept, ...picture } of pictures) {
      const { file, fresh } = await this.place({ kept, ...picture }, { from: live.file, owner: element.owner })
      const title = path.posix.basename(file)
      const like = this.pattern(file)
      const { name, files: changed = [] } = (like && this.constantOf(like, this.fileOf(like.value), file, { pair, title })) || {}
      const own = isVector(file) ? sizeOfSvg(project.assets.read(kept).toString()) : { width, height }
      const { code, needs } = pictureMade(name ? [like.behind.home?.name, name].filter(Boolean).join('.') : stringOf(this.addressOf(file), live.code), isVector(file), sizesOf(own, isVector(file), look, units), homes)
      if (name) needs.push({ component: like.behind.home?.name ?? name, importPath: project.uriOf(project.rel(like.behind.unit.path)) })
      const isAside = look.stretch && own?.width < look.room
      const done = await project.stage({ ...input, place, code: isAside ? `Align(alignment: Alignment.centerLeft, child: ${code})` : code, needs, pair, picture: { files: [file] } })
      if (fresh && !files.has(file)) project.bring({ file, kept, pair })
      for (const one of [...changed, ...done.files, file]) files.add(one)
      // The next one stands behind it.
      if (done.select) place = { after: done.select }
      select ??= isAside ? (done.select?.replace(/:0$/, ':1') ?? null) : done.select
    }
    return { files: [...files], select }
  }

  /** Pictures that the app takes along, and all that lie beside them. */
  pictures() {
    const { project } = this
    const listed = assetsIn(project.pubspec())
    const folders = new Set([...listed.map((one) => (one.endsWith('/') ? one.slice(0, -1) : dirOf(one))), 'assets', 'images'].map((one) => this.fileOf(one)))
    const outer = [...folders].filter((dir) => dir !== '.' && ![...folders].some((other) => other !== dir && dir.startsWith(`${other}/`)))
    const there = outer.flatMap((dir) => project.filesLike(/./, path.join(project.root, dir)))
    const brought = project.edits.filter((e) => e.type === 'asset').map((e) => e.file)
    return [...new Set([...there, ...listed.filter((one) => !one.endsWith('/') && project.exists(one)), ...brought])].filter((file) => isPicture(file) && !COPY.test(file))
  }

  /** Where the project keeps such pictures, those first that the app takes along, or where most projects do. */
  async folder(from, kind) {
    const vector = kind === 'svg'
    const listed = assetsIn(this.project.pubspec())
    const own = this.pictures().filter((file) => isVector(file) === vector && (vector || !DRAWINGS.test(dirOf(file))))
    const taken = own.filter((file) => isTaken(listed, this.addressOf(file)))
    const counts = new Map()
    for (const file of taken.length ? taken : own) counts.set(dirOf(file), (counts.get(dirOf(file)) ?? 0) + 1)
    const [best] = [...counts].sort((a, b) => b[1] - a[1])
    if (best) return best[0]
    const there = new Set([...listed.filter((one) => one.endsWith('/')).map((one) => one.slice(0, -1)), ...this.pictures().map(dirOf)])
    return FOLDERS[vector ? 'drawing' : 'photo'].find((dir) => there.has(dir) || (dir !== 'assets' && this.project.exists(dir))) ?? 'assets/images'
  }

  /** Files that name a picture, as they are once it goes by another name. None when some code puts that name together: it would still ask for the old one. */
  async renaming(old, file) {
    const changes = []
    for (const [at, code] of this.codes) {
      if (!/\.\w+/.test(code)) continue
      const mod = this.plain(at)
      if (!mod?.dart) continue
      const places = placesIn(mod, this.project.libraries)
      if (places.some((place) => place.value === null && mayBe(place.pieces, this.addressOf(old)))) return []
      const mine = places.filter((place) => !place.behind && this.isAt({ live: mod, place }, { name: this.addressOf(old) }))
      if (!mine.length) continue
      const s = new MagicString(code)
      for (const place of mine) renamedAt(s, mod, place, this.addressOf(file))
      changes.push({ file: at, before: code, after: s.toString() })
    }
    return changes
  }
}
