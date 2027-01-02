// A copy of the project that the app is started from. The code in it has the drafts, and everything else is the project's own: nothing
// is written into the project while the person only tries things.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { MARKED } from '../dart/lex.js'
import { isDart, librariesNow } from '../dart/module.js'
import { lacksIn } from '../dart/reshell.js'
import { faceOf, joined, joinedLook } from '../dart/shells.js'
import { apartBy } from '../dart/spacing.js'
import { isPiece } from '../dart/spans.js'
import { wornBy } from '../dart/uses.js'
import { argOf } from '../dart/values.js'
import { stringsInDart } from '../dart/words.js'
import { unmarked } from '../ids.js'
import { shapeOf } from '../slots.js'
import { assetsIn, PUBSPEC } from './assets.js'
import { forBrowser } from './browser.js'
import { isForWeb, optionsIn } from './firebase.js'
import { plainly as plainOf } from './once.js'
import { listIn, packagesOf } from './packages.js'
import { NONE, SAMPLED } from './sampled.js'
import { Stands } from './stands.js'
import { townOf } from './town.js'

/** What belongs to other platforms, to tools, or to the copy itself. */
const ASIDE = new Set(['lib', 'web', 'build', 'pubspec.yaml', 'pubspec.lock', 'android', 'ios', 'macos', 'windows', 'linux', 'test', 'integration_test', 'test_driver', 'node_modules'])
/** The folder in `lib` with what Tasweer adds. */
export const OWN = 'tasweer_bridge'
const PARTS = fileURLToPath(new URL('./app/', import.meta.url))
const FILES = ['bridge', 'shell', 'told', 'phone', 'answers', 'known', 'bases', 'views', 'threads', 'line', 'longs', 'trust', 'samples'].map((name) => `${name}.dart`)
/** The package that parts of plugins for browsers tell of themselves. */
const REGISTRAR = 'flutter_web_plugins'
/** A project may have begun years ago and be written in the Dart of that time, but what is added here is not. */
const OF_NOW = '// @dart=3.8\n'

const PAGE = `<!DOCTYPE html>
<html>
<head>
  <base href="$FLUTTER_BASE_HREF">
  <meta charset="UTF-8">
  <title>Flutter</title>
</head>
<body>
  <script src="flutter_bootstrap.js" async></script>
</body>
</html>
`

const textOf = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')
function write(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
  return true
}

/** What the app is made for, by the folders that a project has for each kind of device. */
export function usedOn(root) {
  const has = (...names) => names.some((name) => fs.existsSync(path.join(root, name)))
  const isOnlyThere = !has('web', 'macos', 'windows', 'linux')
  return { phone: has('ios') ? 'iOS' : 'android', isOnPhone: isOnlyThere || has('ios', 'android'), isOnlyThere }
}

const PLAIN_PAGE = /<meta name="description" content="A new Flutter project\.">/
const OWN_SCRIPT = /<script\b[^>]*\bsrc="(?!(?:flutter_bootstrap|flutter|main\.dart|splash\/splash)\.js")/
const ASKS = /\bkIsWeb\b/
const OF_BROWSERS = /\bdart(?::|\.library\.)(?:html|js)|\bpackage:(?:web|flutter_web_plugins)\/|\b(?:usePathUrlStrategy|setUrlStrategy)\b/
/**
 * Whether somebody has made the app for browsers too. A new project gets a page for them by itself, so that alone does not say it, and neither does what a program writes about Firebase.
 * @param {string} page
 * @param {string[]} codes
 * @param {boolean} [wasForPhones] whether it was taken for one of phones alone the last time. When its code asks by now where it runs, that is how it has learned to do without something here, and no more
 */
export function isForBrowsers(page, codes, wasForPhones = false) {
  const says = (code) => (OF_BROWSERS.test(code) || (!wasForPhones && ASKS.test(code))) && !/\bclass DefaultFirebaseOptions\b/.test(code)
  return Boolean(page) && (!PLAIN_PAGE.test(page) || OWN_SCRIPT.test(page) || codes.some(says))
}

/** A field of Material with another decoration and other letters. All else that it is told stays. */
const FIELDED = `(dynamic was, dynamic decoration, dynamic style, dynamic align) => fields.InputDecorator(key: was.key, decoration: decoration, baseStyle: style, textAlign: align, ${['textAlignVertical', 'isFocused', 'isHovering', 'expands', 'isEmpty', 'child'].map((name) => `${name}: was.${name}`).join(', ')})`

export class Shadow {
  /**
   * @param {{ root: string, dir: string, sdk: string, name: string, entry: string, scripts: string[], args?: string[] }} about `entry` is the file that the app starts from, `lib/main.dart` as a rule, `scripts` the addresses of what the page needs, and `args` what the project adds to `flutter run`
   */
  constructor(about) {
    Object.assign(this, about)
    /** What was written last, by the names of files, and what stands in it for the page alone. */
    this.texts = new Map()
    this.marks = new Map()
    this.strings = new Map()
    /** The code of the samples that the editor shows, or null while it shows the pages of the app. */
    this.samples = null
  }

  /** The strings of each file of code or data that the app is made of. */
  *#said() {
    for (const [file, text] of this.texts) {
      if (text === null || !/\.(dart|json)$/.test(file)) continue
      if (this.strings.get(file)?.text !== text) {
        const all = new Set([...text.matchAll(/'([^'\\\n]*)'|"([^"\\\n]*)"/g)].map(([, one, other]) => one ?? other))
        this.strings.set(file, { text, all, shapes: new Set([...all].map(shapeOf)) })
      }
      yield this.strings.get(file)
    }
  }
  /** Whether the code has a string with these words anywhere, whatever it puts among them. */
  says(words) {
    const shape = shapeOf(words)
    for (const { shapes } of this.#said()) if (shapes.has(shape)) return true
    return false
  }
  /** @param {RegExp} pattern @returns {string[]} the strings that look like this */
  like(pattern) {
    return [...this.#said()].flatMap(({ all }) => [...all].filter((words) => pattern.test(words)))
  }

  /**
   * Makes all that the app needs beside its own code. `units` are those that it counts its sizes in, `counted` is the library that has them, `added` is what it adds to its theme, and
   * `drawings` is what a drawing of lines may be told, when it has the package for such ones, `drawn`. `fields` is the library that its fields to write in are from, and `version` the number of the code.
   * @returns {boolean} whether the app begins in another way now. One that runs has to start again for that
   */
  make({ takesArgs, units = [], counted = '', added, drawings = [], drawn = '', fields = null, version = 0 }) {
    const { root, dir, name } = this
    fs.mkdirSync(path.join(dir, 'lib'), { recursive: true })
    for (const file of [PUBSPEC, 'pubspec.lock']) if (fs.existsSync(path.join(root, file))) write(path.join(dir, file), fs.readFileSync(path.join(root, file), 'utf8'))
    this.#link()
    // What the drafts have made of files beside the code stood among the links that are new now.
    for (const [file, text] of this.texts) if (!file.startsWith('lib/') && (text ?? '') !== textOf(path.join(root, file))) this.#lay(file, text)
    const packages = this.#packages()
    this.#page()
    const put = (file, text) => write(path.join(dir, 'lib', OWN, file), text.startsWith('// @dart=') ? text : OF_NOW + text)
    for (const file of [...FILES, ...(this.stands.hasPages ? ['pages.dart'] : [])]) put(file, fs.readFileSync(path.join(PARTS, file), 'utf8'))
    // Only the widgets of a newer Flutter tell Dart itself where they were made.
    const framework = path.join(this.sdk, 'packages', 'flutter', 'lib', 'src', 'widgets', 'framework.dart')
    const tells = textOf(framework).includes('track-creation-locations')
    put('place.dart', fs.readFileSync(path.join(PARTS, tells ? 'place.dart' : 'place_before.dart'), 'utf8'))
    this.number(version, added)
    this.sample(this.samples)
    const more = [
      units.length && `units: {${units.map((unit) => `'${unit}': () => 1.${unit}`).join(', ')}}`,
      fields && `fielded: (made: ${FIELDED}, form: (dynamic round, dynamic side) => fields.OutlineInputBorder(borderRadius: round, borderSide: side), all: (dynamic context) => fields.Theme.of(context).inputDecorationTheme)`,
      drawings.length && `drawn: (dynamic was, String address) => drawings.SvgPicture(drawings.SvgNetworkLoader(address), ${drawings.map((one) => `${one}: was.${one}`).join(', ')})`,
    ].filter(Boolean)
    const { phone, isOnlyThere } = usedOn(root)
    const used = `phone: TargetPlatform.${phone}, isOnlyThere: ${isOnlyThere}`
    // It is there when some plugin of the app has something for browsers.
    const hasPlugins = packages.some((one) => one.name === REGISTRAR)
    const from = (all, isForBrowsers = false) => [...all].map(([one, { file, made }]) => ({ file: `package:${one}/${file}`, made, isForBrowsers }))
    const parts = [...from(this.stands.there), ...from(this.stands.late, true)]
    if (this.stands.hasPages) parts.push({ file: 'pages.dart', made: 'Pages' })
    const { name: town, country, latitude, longitude } = townOf()
    const here = `town: (name: ${JSON.stringify(town)}, country: '${country}', latitude: ${latitude}, longitude: ${longitude})`
    // An extension works whatever name its library goes by.
    return write(this.start, `${OF_NOW}import 'package:flutter/foundation.dart';
${hasPlugins ? `import 'package:flutter_web_plugins/flutter_web_plugins.dart' as plugins;\n` : ''}${units.length ? `import '${counted}' as sizes;\n` : ''}${drawings.length ? `import '${drawn}' as drawings;\n` : ''}${fields ? `import '${fields}' as fields;\n` : ''}${parts.map(({ file }, i) => `import '${file}' as part${i};\n`).join('')}import 'package:${name}/${path.posix.relative('lib', this.entry)}' as app;

${this.stands.engines.length ? "import 'bases.dart';\n" : ''}import 'bridge.dart';
import 'phone.dart';
import '${SAMPLED}' as samples;
import 'version.dart';

Future<void> main(${takesArgs ? 'List<String> args' : ''}) async {
  await unpack();
${this.stands.engines.length ? `  await haveMachine(<String>[${this.stands.engines.filter((name) => name !== 'sqlite').map((name) => `'${name}'`).join(', ')}]);\n` : ''}  standIn(${[used, here, `forBrowsers: ${!this.stands.phone}`, ...(hasPlugins ? ['pass: plugins.webPluginRegistrar.handleFrameworkMessage'] : [])].join(', ')});
${parts.length ? `  beginWith(<void Function()>[${parts.map(({ made, isForBrowsers }, i) => (isForBrowsers ? `() => part${i}.${made}.registerWith(plugins.webPluginRegistrar)` : `part${i}.${made}.registerWith`)).join(', ')}]);\n` : ''}  begin(version, ${JSON.stringify(pathToFileURL(path.join(dir, 'lib')).href).replaceAll('$', '\\$')}, ${used}, ${['sampled: () => (ways: samples.ways, ground: samples.ground)', 'added: added', 'given: given', ...more].join(', ')});
  run(${takesArgs ? '() => (app.main as dynamic Function(List<String>))(args)' : 'app.main'});
}
`)
  }
  /** The file that the app starts from here. */
  get start() {
    return path.join(this.dir, 'lib', OWN, 'main.dart')
  }

  /** The app runs with what has been made for it. Which parts of its plugins are for browsers the tool has written down now, and it does not do that again. */
  hasBegun() {
    this.begun = this.stands.plugins.web
  }
  /** Goes by the packages that are there now. */
  renew() {
    this.stands = this.#stands().after(this.stands)
  }
  /** Has the tool look once more at the letters and files that the app takes along: it does when the list of them is newer than what it has. Some systems count the time of a file in whole seconds. */
  retake() {
    const soon = new Date(Date.now() + 1000)
    fs.utimesSync(path.join(this.dir, PUBSPEC), soon, soon)
  }

  /** Pictures, fonts and the rest stay where they are. */
  #link() {
    const { root, dir } = this
    // Settings are often kept in `.env`, and the app takes that along like a picture.
    const taken = new Set(assetsIn(textOf(path.join(root, PUBSPEC))).map((file) => file.split('/')[0]))
    const wanted = new Set(fs.readdirSync(root).filter((file) => (!file.startsWith('.') || file.startsWith('.env') || taken.has(file)) && !ASIDE.has(file)))
    for (const file of fs.readdirSync(dir)) {
      const full = path.join(dir, file)
      const isLink = fs.lstatSync(full).isSymbolicLink()
      if (isLink && (!wanted.has(file) || fs.readlinkSync(full) !== path.join(root, file))) fs.unlinkSync(full)
      else if (isLink) wanted.delete(file)
      // A folder that had a file with drafts the last time. What is in it are links, and the project's own files are not touched.
      else if (wanted.has(file)) fs.rmSync(full, { recursive: true })
    }
    for (const file of wanted) if (!fs.existsSync(path.join(dir, file))) fs.symlinkSync(path.join(root, file), path.join(dir, file))
  }

  /** What stands in the place of packages that are not for browsers. */
  #stands() {
    const { root, entry, name, args } = this
    const page = textOf(path.join(root, 'web', 'index.html'))
    const codes = filesIn(root).filter(isDart).map((file) => textOf(path.join(root, file)))
    const { phone } = usedOn(root)
    const firebase = { options: optionsIn(root, { phone, args }), isOnlyThere: ![...codes, page].some(isForWeb) }
    const read = (file) => this.texts.get(path.relative(root, file).split(path.sep).join('/')) ?? null
    // While the list of them is being written, those of before go on.
    const packages = packagesOf(root, this.stands?.packages.file) ?? this.stands?.packages
    const made = (phone) => new Stands(path.join(this.dir, '.dart_tool', 'tasweer'), { packages, start: path.join(root, entry), own: name, read, town: townOf(), firebase, begun: this.begun ?? null, phone })
    // What the app is made for does not change while it runs.
    if (this.stands) return made(this.stands.phone)
    const first = isForBrowsers(page, codes, /\bforBrowsers: false\b/.test(textOf(this.start))) ? made(null) : null
    return first && !first.isRefused ? first : made(phone.toLowerCase())
  }

  /** The app takes its packages from where the project does, and its own code from here. */
  #packages() {
    const { dir, name } = this
    this.stands ??= this.#stands()
    const { file, config } = this.stands.packages
    const base = path.dirname(file)
    const stands = this.stands.put()
    const at = (uri) => (uri.startsWith('file:') ? uri : pathToFileURL(path.resolve(base, decodeURIComponent(uri))).href)
    const packages = config.packages.map((one) => ({ ...one, rootUri: one.name === name ? '../' : stands.has(one.name) ? pathToFileURL(stands.get(one.name)).href : at(one.rootUri) }))
    // One of the stands is for a library of Dart itself.
    const { languageVersion } = packages.find((one) => one.name === 'flutter') ?? {}
    const more = new Map(stands)
    // What the tool has written down of the plugins asks for this one as well, and it may be gone with the last of them.
    if (this.begun?.size) more.set(REGISTRAR, path.join(this.sdk, 'packages', REGISTRAR))
    for (const [one, dir] of more) if (!packages.some((other) => other.name === one)) packages.push({ name: one, rootUri: pathToFileURL(dir).href, packageUri: 'lib/', languageVersion })
    write(path.join(dir, '.dart_tool', 'package_config.json'), JSON.stringify({ ...config, packages }, null, 2))
    const graph = listIn(path.join(base, 'package_graph.json'))
    if (graph) write(path.join(dir, '.dart_tool', 'package_graph.json'), JSON.stringify({ ...graph, roots: [name] }, null, 2))
    return packages
  }

  /** The page that the app stands on: that of the project, when it has one, with the scripts that the app runs by here. */
  #page() {
    const { root, dir, scripts, name } = this
    const own = path.join(root, 'web')
    const [has, index] = [fs.existsSync(own), path.join(own, 'index.html')]
    if (has) for (const file of fs.readdirSync(own, { recursive: true })) {
      const from = path.join(own, file)
      if (file !== 'index.html' && fs.statSync(from).isFile()) {
        fs.mkdirSync(path.dirname(path.join(dir, 'web', file)), { recursive: true })
        fs.copyFileSync(from, path.join(dir, 'web', file))
      }
    }
    const page = (fs.existsSync(index) ? fs.readFileSync(index, 'utf8') : PAGE).replace(/(?=<\/body>)/i, () => this.stands.tags)
    const tags = scripts.map((script) => `<script src="${script}" data-app="${name}"></script>`)
    write(path.join(dir, 'web', 'index.html'), /<head[^>]*>/i.test(page) ? page.replace(/<head[^>]*>/i, (head) => [head, ...tags].join('\n  ')) : tags.join('') + page)
  }

  /** A file outside of `lib` gets a place of its own among the links: what is written through one of them would come to the project. */
  #apart(file) {
    let at = this.dir
    for (const name of path.posix.dirname(file).split('/').filter((name) => name !== '.')) {
      at = path.join(at, name)
      if (!fs.existsSync(at)) return
      if (!fs.lstatSync(at).isSymbolicLink()) continue
      const own = fs.realpathSync(at)
      fs.unlinkSync(at)
      fs.mkdirSync(at)
      for (const one of fs.readdirSync(own)) fs.symlinkSync(path.join(own, one), path.join(at, one))
    }
    const place = path.join(this.dir, file)
    if (fs.lstatSync(place, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(place)
  }

  /**
   * Puts the code there as the page is to show it.
   * @param {Map<string, string | null>} files texts by their names in the project, and null for one that is gone
   * @param {Map<string, Mark[]>} [marks] what goes into them for the page
   * @returns {boolean} whether anything has changed
   */
  put(files, marks = new Map()) {
    let isNew = false
    for (const [file, text] of files) {
      const own = marks.get(file) ?? []
      if (this.texts.get(file) === text && this.isMarked(file, own)) continue
      this.#lay(file, text, own)
      this.texts.set(file, text)
      this.marks.set(file, own)
      isNew = true
    }
    return isNew
  }
  /** Whether a file has these marks already. */
  isMarked(file, marks) {
    return JSON.stringify(this.marks.get(file) ?? []) === JSON.stringify(marks)
  }
  #lay(file, text, marks) {
    const at = path.join(this.dir, file)
    if (!file.startsWith('lib/')) this.#apart(file)
    if (text === null) fs.rmSync(at, { force: true })
    else write(at, isDart(file) ? forBrowser(withMarks(text, marks), file) : text)
  }

  has(file) {
    return fs.existsSync(path.join(this.dir, file))
  }

  /** The same for a file that no draft is in: one that is no text, or code that a program writes. @returns {boolean} whether it is another one now */
  copy(file) {
    const [from, to] = [this.root, this.dir].map((dir) => path.join(dir, file))
    if (!fs.existsSync(from)) return false
    const own = fs.readFileSync(from)
    const bytes = isDart(file) ? Buffer.from(forBrowser(own.toString(), file)) : own
    if (fs.existsSync(to) && bytes.equals(fs.readFileSync(to))) return false
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, bytes)
    return true
  }

  /** Takes away what an earlier copy has left. */
  tidy(files) {
    const known = new Set([...files, ...[...FILES, 'pages.dart', 'main.dart', 'place.dart', 'version.dart', SAMPLED].map((name) => `lib/${OWN}/${name}`)])
    const lib = path.join(this.dir, 'lib')
    for (const one of fs.readdirSync(lib, { recursive: true, withFileTypes: true })) {
      const full = path.join(one.parentPath ?? one.path, one.name)
      if (one.isFile() && !known.has(path.relative(this.dir, full).split(path.sep).join('/'))) fs.rmSync(full)
    }
  }

  /** Lays the samples beside the code, see sampled.js. @param {string | null} text @returns {boolean} whether they are others now */
  sample(text) {
    this.samples = text
    return write(path.join(this.dir, 'lib', OWN, SAMPLED), text ?? OF_NOW + NONE)
  }

  /**
   * From now on new widgets are known to be of this version of the code.
   * @param {ReturnType<import('./project.js').FlutterProject['added']>} [added] what the app has for its pages beside the theme of Flutter
   */
  number(version, { keys = {}, from = {} } = {}) {
    const read = (key) => `'${key}': (dynamic one) => one.${key}`
    const table = (lines) => `{${lines.map((line) => `\n  ${line},`).join('')}${lines.length ? '\n' : ''}}`
    const given = Object.entries(from)
    write(path.join(this.dir, 'lib', OWN, 'version.dart'), `${OF_NOW}import 'package:flutter/widgets.dart';
${given.map(([, uri], i) => `import '${uri}' as part${i};\n`).join('')}
/// The number of the code that runs now: a widget is told by its place, and places change.
int version() => ${version};

/// How to read what the app adds to its theme, by the names of the classes.
Map<String, Map<String, Object? Function(dynamic)>> added() => ${table(Object.entries(keys).map(([home, all]) => `'${home}': {${all.map(read).join(', ')}}`))};

/// Those of them that are no part of the theme of Flutter, and how to get them.
Map<String, Object? Function(BuildContext)> given() => ${table(given.map(([home], i) => `'${home}': (BuildContext context) => part${i}.${home}.of(context)`))};
`)
  }
}

const sumOf = (code) => createHash('sha1').update(plainOf(code)).digest('base64url').slice(0, 8)
/** The function or the field that a widget is made in, and whether something inside of that makes it, which may be asked at another time. */
function homeOf(way) {
  const at = way.findLastIndex(({ type }) => type === 'Class' || type === 'File') + 1
  return { home: way[at], isLater: way.slice(at + 1).some(({ type }) => type === 'Function' || type === 'NamedFunction') }
}
/**
 * What the page knows of a widget.
 * @typedef {object} Place
 * @property {string} at line and column
 * @property {string} id
 * @property {string} tag
 * @property {string} sum a sum of all its code
 * @property {string} own the same without the widgets in it and without words
 * @property {string} inside a sum of the widgets right in it
 * @property {number} home the function that makes it, below zero when something inside of that function does
 * @property {string} [row] the widget whose others it keeps apart, when the code puts it between all of them
 * @property {true} [gap] all that it does is to keep others apart, like an empty box
 * @property {true} [apart] such boxes keep the widgets in it apart, and not a gap that it has itself
 * @property {string[]} [words] those that it is told, apart from its text
 * @property {(string | null)[]} [said] its text in pieces: `null` for one that the code puts in
 * @property {string} [block] the block of the page that it is a part of, where that is made of several widgets: the id of the innermost one
 * @property {import('../dart/shells.js').Role | 'core'} [role] what it is to that block
 * @property {true} [isFace] the block is as large on the page as this one of its widgets
 * @property {string} [lacks] what the code has nothing for yet and would be said by a box right around this widget, `paint p size`, by the names in `MADE` of ../classes.js, and by single properties where the block has the others
 * @property {string[]} [owns] what the look of the block has from this one, where that is not the face
 */

/**
 * Tells where something in the code of a file stands once the marks of its elements are gone. It is asked from the top to the bottom.
 * @returns {(at: number) => [number, number]} the line and the column
 */
function plainly(code) {
  const marks = [...code.matchAll(new RegExp(MARKED.source, 'g'))].map((m) => ({ start: m.index, end: m.index + m[0].length }))
  const plain = unmarked(code)
  const starts = [0]
  for (let i = plain.indexOf('\n'); i >= 0; i = plain.indexOf('\n', i + 1)) starts.push(i + 1)
  let [gone, next, line] = [0, 0, 0]
  return (at) => {
    while (next < marks.length && marks[next].end <= at) gone += marks[next].end - marks[next++].start
    const place = at - gone
    while (line + 1 < starts.length && starts[line + 1] <= place) line++
    return [line + 1, place - starts[line] + 1]
  }
}

/**
 * Something that the copy of a file has for the page alone.
 * @typedef {[line: number, column: number, text: string]} Mark where it goes in the code of the project
 */
/** Where something of a line is in the copy. @param {Mark[]} marks */
const movedBy = (marks, line, column) => `${line}:${marks.reduce((sum, [on, at, text]) => (on === line && at <= column ? sum + text.length : sum), column)}`
const withMarks = (code, marks) => {
  if (!marks.length) return code
  const lines = code.split('\n')
  for (const [line, column, text] of marks.toReversed()) lines[line - 1] = lines[line - 1].slice(0, column - 1) + text + lines[line - 1].slice(column - 1)
  return lines.join('\n')
}

/** Of a piece of a text Flutter shows this to nobody but to a program that reads the page aloud. */
const SPOKEN = 'semanticsIdentifier'
/**
 * Flutter knows where each widget was made, and of the pieces of a text it does not. So in the copy each of them says it itself: `TextSpan(semanticsIdentifier: 'tasweer:home.dart:12:7', text: 'Войти')`.
 * @param {object} mod a file with its drafts
 * @returns {Mark[]}
 */
export function marksIn(mod) {
  const pieces = [...mod.elements.values()].filter((el) => isPiece(el) && !el.how && el.told.some(({ name }) => name === SPOKEN) && !argOf(el.node, SPOKEN))
  const file = mod.file.replace(/^lib\//, '')
  if (!pieces.length || /['$\\]/.test(file)) return []
  const placeOf = plainly(mod.code)
  const marks = []
  for (const { at, node } of pieces.sort((a, b) => a.at - b.at)) {
    const place = movedBy(marks, ...placeOf(at))
    marks.push([...placeOf(node.args.start + 1), `${SPOKEN}: 'tasweer:${file}:${place}', `])
  }
  return marks
}

/**
 * Where the widgets of a file stand in the code that runs, the way Flutter tells of them. That code has no marks but those for the page.
 * @param {object} mod a file with its drafts
 * @returns {Place[]}
 */
export function placesOf(mod) {
  const { code } = mod
  const [marks, placeOf] = [marksIn(mod), plainly(code)]
  const all = [...mod.elements.values(), ...mod.fills].sort((a, b) => a.at - b.at)
  /** What is right in each of them: widgets, and words that are not in one of those. */
  const parts = new Map(all.map((el) => [el, []]))
  const open = []
  for (const part of [...all.map((el) => ({ start: el.at, end: el.node.end, el })), ...stringsInDart(code)].sort((a, b) => a.start - b.start)) {
    while (open.length && open.at(-1).node.end <= part.start) open.pop()
    const words = open.at(-1)?.words
    // The text of a widget is told by its pieces.
    if (open.length && !(words && !part.el && part.start >= words.start && part.end <= words.end)) parts.get(open.at(-1)).push(part)
    if (part.el) open.push(part.el)
  }
  const homes = new Map()
  return all.map((el) => {
    const { id, at, tag, pieces, node, way, row, thing, how } = el
    const { home, isLater } = homeOf(way)
    if (!homes.has(home)) homes.set(home, homes.size + 1)
    let [own, from] = ['', node.start]
    for (const { start, end } of [...parts.get(el), ...(el.words ? [el.words] : [])].sort((a, b) => a.start - b.start)) [own, from] = [`${own}${code.slice(from, start)}''`, end]
    const [inside, words] = [parts.get(el).flatMap((part) => part.el?.id ?? []), parts.get(el).flatMap((part) => (part.el ? [] : part.value))]
    return {
      at: movedBy(marks, ...placeOf(at)), id, tag,
      sum: sumOf(unmarked(code.slice(node.start, node.end))), own: sumOf(unmarked(own + code.slice(from, node.end))), inside: inside.length ? sumOf(inside.join()) : '',
      home: isLater ? -homes.get(home) : homes.get(home), ...(row ? { row } : apartBy(mod, el)), ...(isOurs(thing) ? { of: nameOf(thing, how) } : {}),
      ...(words.length ? { words } : {}), ...(pieces?.length ? { said: pieces.map((piece) => piece.words ?? null) } : {}), ...partOf(mod, el),
    }
  })
}
/** What a widget is to the block that it is a part of, where that is made of several. The page has one element for all of them, see app/boxes.js. @returns {Partial<Place>} */
function partOf(mod, el) {
  if (!mod.elements.has(el.id)) return {}
  const block = joined(mod, el)
  const { core, members, roles } = block
  const lacks = lacksIn(mod, block).get(el)
  const more = lacks ? { lacks: lacks.join(' ') } : {}
  if (members.length < 2) return more
  const owns = [...joinedLook(block).owners].flatMap(([property, voice]) => (voice.element === el ? property : []))
  return { block: core.id, role: roles[members.indexOf(el)], ...(faceOf(block) === el ? { isFace: true } : owns.length ? { owns } : {}), ...more }
}

const isOurs = (thing) => Boolean(thing?.unit.path.startsWith(`${librariesNow().root}/`))
/** A widget of the project by its file, its name and its constructor. */
const nameOf = ({ unit, name }, how) => `${path.relative(librariesNow().root, unit.path).split(path.sep).join('/')} ${name}${how && `.${how}`}`
/**
 * Which widgets in one of the project wear what a copy of that is told of its look. A button is told all of it at once, and is a box, a button in that, and words.
 * @param {object} mod the file as it is shown, with its `places`
 * @returns {Record<string, Record<string, string[]>>} `{ 'lib/button.dart AppButton': { 'lib/button.dart:40:16': ['bg', 'radius'] } }`
 */
export function wearsOf(mod, places) {
  const { libraries, root } = librariesNow()
  const unit = libraries.unit(path.join(root, mod.file))
  if (!unit) return {}
  // What the project knows of a file is what is on the disk, or what Claude has made of it. The first is what all in it is called by.
  const ids = unit.code === unmarked(mod.code) ? new Map(places.map(({ at, id }) => [at, id])) : null
  const marks = ids && marksIn(mod)
  const idAt = (at) => ids?.get(movedBy(marks, ...at.split(':').map(Number))) ?? `${mod.file}:${at}`
  const all = {}
  for (const name of mod.components.keys()) {
    const thing = unit.things.get(name)
    for (const how of thing?.ways.keys() ?? []) {
      const found = {}
      for (const { takes = [], props } of wornBy(thing, how, { libraries, root }).parts) {
        for (const at of takes) (found[idAt(at)] ??= []).push(...props)
      }
      if (Object.keys(found).length) all[nameOf(thing, how)] = found
    }
  }
  return all
}

/** Files of `lib`, those too that are not code. */
export function filesIn(root) {
  const lib = path.join(root, 'lib')
  if (!fs.existsSync(lib)) return []
  return fs.readdirSync(lib, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => path.relative(root, path.join(one.parentPath ?? one.path, one.name)).split(path.sep).join('/'))
}
/** The file that the app starts from: the usual one, or the first of those for different versions of it. */
export function entryOf(root, options = {}) {
  if (options.entry) return options.entry
  if (fs.existsSync(path.join(root, 'lib', 'main.dart'))) return 'lib/main.dart'
  const others = filesIn(root).filter((file) => /^lib\/main_\w+\.dart$/.test(file))
  return others.find((file) => /dev|debug|local/.test(file)) ?? others[0] ?? null
}
export { isDart }
