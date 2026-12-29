// What stands in the place of some packages while the app runs here. Only what the app takes from them in a browser is looked at, and what
// has to be other gets a file of its own: the rest of the package are links to where it has been.
import fs from 'node:fs'
import path from 'node:path'
import { FFI, ffiOf, isNative, quieted, withoutNative } from './quiet.js'

const dartIn = (sdk) => path.join(sdk, 'bin', 'cache', 'dart-sdk', 'lib')
/** Libraries that are for phones and computers alone, and those that are for browsers. */
const NOT_THERE = new Set(['io', 'ffi', 'isolate', 'cli', 'mirrors', 'nativewrappers'])
const ONLY_THERE = /^(js(_\w+)?|html|indexed_db|svg|web_\w+)$/
/** Which libraries of Dart code is told to have, in a browser and on a phone: `import 'a.dart' if (dart.library.io) 'b.dart'`. */
function librariesOf(sdk) {
  const file = path.join(dartIn(sdk), 'libraries.json')
  if (!fs.existsSync(file)) return { browser: (name) => !NOT_THERE.has(name), phone: (name) => !ONLY_THERE.test(name) }
  const all = JSON.parse(fs.readFileSync(file, 'utf8'))
  const has = (name) => (library) => {
    const about = all[name]?.libraries[library]
    return Boolean(about) && about.supported !== false && about.support_conditional_import !== false
  }
  return { browser: has('dartdevc'), phone: has('vm_common') }
}
const NEXT = /^[ \t]*(?:import|export|part)\s+(?!of\b)(['"])(.+?)\1((?:(?:\s|\/\/[^\n]*\n)*if\s*\([^)]*\)\s*(['"]).+?\4)*)/gm
const CASE = /if\s*\(\s*dart\.library\.(\w+)\s*(?:==\s*(['"])true\2\s*)?\)\s*(['"])(.+?)\3/g

const indentOf = (line) => /^\s*/.exec(line)[0].length
/** The part of a plugin that is for browsers, by its `pubspec.yaml`: the file with it and the class that begins it. */
function webPartIn(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith('#'))
  const at = lines.findIndex((line, i) => /^\s+web:/.test(line) && /^\s+platforms:/.test(lines.slice(0, i).findLast((one) => indentOf(one) < indentOf(line)) ?? ''))
  if (at < 0) return null
  const end = lines.findIndex((line, i) => i > at && indentOf(line) <= indentOf(lines[at]))
  const told = lines.slice(at, end < 0 ? lines.length : end).join('\n')
  const [file, made] = ['fileName', 'pluginClass'].map((key) => new RegExp(`\\b${key}:\\s*["']?([\\w./-]+)`).exec(told)?.[1])
  return file && made ? { file, made } : null
}

/** What a browser has nothing for, whatever stands in the place of a phone here. */
const FOR_PHONES = /^[ \t]*import\s+(['"])dart:(ffi|isolate)\1/m
/** How code finds out where it is when it runs. */
const IN_BROWSER = /\bbool\.(?:from|has)Environment\(\s*(['"])dart\.library\.(?:js\w*|html)\1[^)]*\)|\bidentical\(0, ?0\.0\)/g
/** The same code for one that takes itself to be on a phone. */
function forPhone(code) {
  const text = code.replace(IN_BROWSER, 'false')
  if (!/\bkIsWeb\b/.test(text) || !/^import\s+['"]package:flutter\//m.test(text)) return text
  return text.replace(/^(?:import|export)\b[^;]*;|\bkIsWeb\b/gm, (one) => (one === 'kIsWeb' ? 'false' : one))
}

/**
 * The files that an app is made of in a browser, without those of Flutter itself: from its first one on, and from the parts that plugins have for browsers.
 * @param {(name: string) => boolean} isAsThere which packages are to have what they have on a phone
 * @returns {{ files: Map<string, { name: string, code: string, isOther: boolean, next: string[] }>, parts: Map<string, { file: string, made: string }> }} files by their places, each with the package that it is in, the
 *   code that it has here, whether that is not its own, and those files that it asks for, and the parts of plugins by the names of their packages
 */
function filesOf(start, own, packages, isAsThere) {
  const { sdk, dirs, resolve } = packages
  const has = librariesOf(sdk)
  const isOfFlutter = (name) => dirs.get(name).root.startsWith(sdk + path.sep)
  const files = new Map()
  const parts = new Map()
  const todo = []
  const take = (file, name) => {
    if (!files.has(file)) todo.push([file, name])
    files.set(file, files.get(file) ?? null)
    return file
  }
  /** The file that these words stand for in another one, with the package that it is in. */
  const placeOf = (uri, file, name) => {
    if (uri.startsWith('dart:')) return null
    if (!uri.startsWith('package:')) return [path.resolve(path.dirname(file), decodeURIComponent(uri)), name]
    const from = uri.slice(8).split('/')[0]
    return dirs.has(from) && !isOfFlutter(from) ? [resolve(uri), from] : null
  }
  const takeFrom = (uri, file, name) => {
    const place = placeOf(uri, file, name)
    return place ? [take(...place)] : []
  }
  /** The one of several files that the code gets. */
  const chosen = (plain, cases, isThere) => [...cases.matchAll(CASE)].find(([, library]) => isThere(library))?.[4] ?? plain
  take(start, own)
  for (const [name, { root }] of dirs) {
    const about = path.join(root, 'pubspec.yaml')
    const part = !isOfFlutter(name) && fs.existsSync(about) && webPartIn(fs.readFileSync(about, 'utf8'))
    if (part) parts.set(name, { ...part, file: takeFrom(`package:${name}/${part.file}`)[0] })
  }
  while (todo.length) {
    const [file, name] = todo.pop()
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    const code = !isAsThere(name) ? text : forPhone(text).replace(NEXT, (whole, quote, plain, cases) => {
      const other = chosen(plain, cases, has.phone)
      const [there] = placeOf(other, file, name) ?? []
      if (other === chosen(plain, cases, has.browser) || !there || !fs.existsSync(there) || FOR_PHONES.test(fs.readFileSync(there, 'utf8'))) return whole
      return whole.slice(0, whole.length - cases.length).replace(`${quote}${plain}${quote}`, () => `${quote}${other}${quote}`)
    })
    const next = [...code.matchAll(NEXT)].flatMap(([, , plain, cases]) => takeFrom(chosen(plain, cases, has.browser), file, name))
    files.set(file, { name, code, isOther: code !== text, next })
  }
  return { files: new Map([...files].filter(([, about]) => about)), parts }
}
/** All that some files bring along. */
function broughtBy(from, files) {
  const all = new Set(from)
  for (const file of all) for (const next of files.get(file)?.next ?? []) all.add(next)
  return all
}

/**
 * Packages that ask servers. What they use for that on a phone does its work here too, see app/line.dart, and an app counts on it: it lets a certificate of its own through, or adds to what the first words
 * of a web socket say. In an app that is only for phones they are the ones of a phone.
 */
const AS_THERE = new Set(['http', 'dio', 'dio_cookie_manager', 'cookie_jar', 'web_socket', 'web_socket_channel', 'socket_io_client', 'universal_io', 'grpc'])

const written = (text) => JSON.stringify(text).replaceAll('$', '\\$')
const silent = (names) => Object.fromEntries(names.split(' ').map((name) => [name, null]))
/**
 * What some packages need beside that, by their names. `swaps` are words for others, and `own` is what the functions of a class do here, null for nothing.
 * @type {Record<string, (firebase: { options: Record<string, string> | null, isOnlyThere: boolean }) => { swaps?: [RegExp, string | ((...found: string[]) => string)][], own?: Record<string, Record<string, string | null>> } | false | null>}
 */
const MORE = {
  // A phone reads by itself where the Firebase of the app is.
  firebase_core_web: ({ options }) => options && {
    swaps: [[/\binitializeApp\(\{[^}]*\bFirebaseOptions\? options\b[^}]*\}\) async \{/, (head) => `${head}\n    options ??= name == null || name == defaultFirebaseAppName ? const FirebaseOptions(${Object.entries(options).map(([key, value]) => `${key}: ${written(value)}`).join(', ')}) : null;`]],
  },
  firebase_crashlytics_platform_interface: () => ({ swaps: [[/pluginConstants\['isCrashlyticsCollectionEnabled'\]/g, "(pluginConstants['isCrashlyticsCollectionEnabled'] ?? false)"]] }),
  // A browser would ask the person whether it may show messages, and there is nobody to send them. The app goes on as with the yes of a person.
  firebase_messaging_web: ({ isOnlyThere }) => isOnlyThere && {
    own: {
      FirebaseMessagingWeb: {
        ...silent('getToken deleteToken register unregister onRegistered onUnregistered'),
        ...Object.fromEntries(['requestPermission', 'getNotificationSettings'].map((name) => [name, "async { return utils.getNotificationSettings('granted'); }"])),
      },
    },
  },
  firebase_messaging_platform_interface: () => ({
    own: {
      MethodChannelFirebaseMessaging: {
        ...silent('_APNSTokenCheck'),
        ...Object.fromEntries(['requestPermission', 'getNotificationSettings'].map((name) => [name, 'async { return defaultNotificationSettings; }'])),
      },
    },
  }),
  // What a person does here is not to be counted as that of somebody who uses the app.
  firebase_analytics_web: ({ isOnlyThere }) => isOnlyThere && { own: { FirebaseAnalyticsWeb: silent('logEvent setConsent setAnalyticsCollectionEnabled setUserId setUserProperty setUserProperties') } },
  firebase_app_check_web: ({ isOnlyThere }) => isOnlyThere && { own: { FirebaseAppCheckWeb: silent('activate getToken getLimitedUseToken setTokenAutoRefreshEnabled onTokenChange') } },
}

/** A folder like another one, with files of its own among links to what is in that. */
function mirror(from, to, files) {
  fs.mkdirSync(to, { recursive: true })
  const names = fs.readdirSync(from)
  for (const name of fs.readdirSync(to)) if (!names.includes(name)) fs.rmSync(path.join(to, name), { recursive: true, force: true })
  for (const name of names) {
    const [was, at] = [path.join(from, name), path.join(to, name)]
    const inside = new Map([...files].filter(([file]) => file.startsWith(`${name}/`)).map(([file, code]) => [file.slice(name.length + 1), code]))
    const isLink = fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false
    if (inside.size || files.has(name)) {
      if (isLink) fs.unlinkSync(at)
      if (inside.size) mirror(was, at, inside)
      else put(at, files.get(name))
    } else if (!isLink || fs.readlinkSync(at) !== was) {
      fs.rmSync(at, { recursive: true, force: true })
      fs.symlinkSync(was, at)
    }
  }
}
function put(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

export class Stands {
  /**
   * @param {string} dir the folder that they get theirs in
   * @param {{ packages: ReturnType<typeof import('./packages.js').packagesOf>, start: string, own: string, isOnlyThere?: boolean, firebase: { options: Record<string, string> | null, isOnlyThere: boolean } }} about
   *   `start` is the first file of the app and `own` the package of it. `isOnlyThere`: the app is for phones, and nobody has ever built it for a browser
   */
  constructor(dir, about) {
    Object.assign(this, about, { dir })
    /** Packages that stay as they are. */
    this.plain = new Set()
    /** Plugins that go without their part for browsers, by the packages of those. */
    this.mute = new Set()
  }

  /** How the code of a package changes. */
  #how(name) {
    this.known ??= new Map()
    if (!this.known.has(name)) {
      const about = path.join(this.packages.dirs.get(name).root, 'pubspec.yaml')
      const isPlugin = /_(platform_interface|web)$/.test(name) || (fs.existsSync(about) && /^\s+plugin:/m.test(fs.readFileSync(about, 'utf8')))
      this.known.set(name, { isPlugin, ...(MORE[name]?.(this.firebase) || {}) })
    }
    return this.known.get(name)
  }

  #isAsThere(name) {
    return Boolean(this.isOnlyThere) && AS_THERE.has(name) && !this.plain.has(name)
  }

  /** What the app is made of, without the parts that are left out. */
  #used() {
    this.whole ??= filesOf(this.start, this.own, this.packages, (name) => this.#isAsThere(name))
    const { files, parts } = this.whole
    const used = broughtBy([this.start, ...[...parts].flatMap(([name, { file }]) => (this.mute.has(name) ? [] : file))], files)
    return new Map([...files].filter(([file]) => used.has(file)))
  }

  /**
   * Puts all of them in place.
   * @returns {Map<string, string>} the folders of the packages that are other now, by their names
   */
  put() {
    const { dir, plain, mute, own, packages: { dirs, sdk } } = this
    const other = new Map()
    const change = (name, file, code) => {
      if (!other.has(name)) other.set(name, new Map())
      other.get(name).set(path.relative(dirs.get(name).root, file).split(path.sep).join('/'), code)
    }
    let needsNative = false
    for (const [file, { name, code, isOther }] of this.#used()) {
      const native = isNative(code) && !plain.has(FFI)
      needsNative ||= native
      if (name === own || plain.has(name)) continue
      const { swaps = [], ...how } = this.#how(name)
      const quiet = quieted(swaps.reduce((text, [what, by]) => text.replace(what, by), code), how)
      const next = native ? withoutNative(quiet) : quiet
      if (next !== code || isOther) change(name, file, next)
    }
    for (const name of mute) {
      const { file, made } = this.whole.parts.get(name)
      change(name, file, `class ${made} {\n  static void registerWith(Object registrar) {}\n}\n`)
    }
    fs.mkdirSync(dir, { recursive: true })
    if (needsNative) {
      const from = path.join(dartIn(sdk), 'ffi')
      const files = new Map(fs.readdirSync(from).filter((name) => name.endsWith('.dart')).map((name) => [name, fs.readFileSync(path.join(from, name), 'utf8')]))
      for (const [name, code] of ffiOf(files)) put(path.join(dir, FFI, 'lib', name), code)
    }
    const known = new Set([...other.keys(), ...(needsNative ? [FFI] : [])])
    for (const name of fs.readdirSync(dir)) if (!known.has(name)) fs.rmSync(path.join(dir, name), { recursive: true, force: true })
    for (const [name, files] of other) mirror(dirs.get(name).root, path.join(dir, name), files)
    return new Map([...known].map((name) => [name, path.join(dir, name)]))
  }

  /**
   * Packages come in many versions. What stands in the place of one may not fit it, and then the package itself does. And nobody has ever built the part of a plugin for browsers in an app that is made for
   * phones, so nobody knows either when that does not go with the rest of the packages: the app goes without it then.
   * @param {string} said by the compiler
   * @returns {boolean} whether something is to be other from now on, and the app is to be made once more
   */
  learn(said) {
    const { plain, mute } = this
    const before = plain.size + mute.size
    for (const [, name] of said.matchAll(/\.dart_tool[\\/]tasweer[\\/](\w+)/g)) if (!mute.has(name)) plain.add(name)
    const wrong = new Set([...said.matchAll(/^(?:file:\/\/)?(\S.*?\.dart):\d+:\d+: Error:/gm)].map(([, file]) => path.normalize(decodeURI(file))))
    const { files, parts } = this.whole
    for (const file of wrong) if (this.#isAsThere(files.get(file)?.name)) plain.add(files.get(file).name)
    const needed = broughtBy([this.start], files)
    for (const [name, { file }] of parts) {
      if ([...broughtBy([file], files)].some((one) => wrong.has(one) && !needed.has(one))) mute.add(name)
    }
    if (plain.size + mute.size === before) return false
    // Other packages may bring other files along.
    this.whole = null
    return true
  }
}
