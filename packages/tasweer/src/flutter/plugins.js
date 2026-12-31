// What plugins are made of. An app takes one package, and others have what it does on each kind of device: `pubspec.yaml` says which, and in
// which class. Some have something for browsers too.
import fs from 'node:fs'
import path from 'node:path'

const indentOf = (line) => /^\s*/.exec(line)[0].length
const KEY = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/
const valueOf = (text) => text.replace(/\s+#.*$/, '').replace(/^(["'])(.*)\1$/, '$2')

/** Lines that stand under one of them, further in than it. */
function under(lines, at) {
  const end = lines.findIndex((line, i) => i > at && indentOf(line) <= indentOf(lines[at]))
  return lines.slice(at + 1, end < 0 ? lines.length : end)
}
/** Those of some lines that are right under the others, by their keys, each with what stands under it. */
function keysIn(lines) {
  const first = lines.length ? indentOf(lines[0]) : 0
  return new Map(lines.flatMap((line, i) => {
    const [, key, value] = (indentOf(line) === first && KEY.exec(line)) || []
    return key ? [[key, { value: valueOf(value), lines: under(lines, i) }]] : []
  }))
}

const linesOf = (text) => text.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith('#'))
/**
 * What a `pubspec.yaml` says of a plugin.
 * @param {string} text
 * @returns {{ of: string | null, on: Record<string, Record<string, string>> } | null} `of`: the plugin that it is a part of. `on`: what it has for each kind of device, by the names that Flutter has for those
 */
export function pluginIn(text) {
  const plugin = keysIn(keysIn(linesOf(text)).get('flutter')?.lines ?? []).get('plugin')
  if (!plugin) return null
  const keys = keysIn(plugin.lines)
  const on = [...keysIn(keys.get('platforms')?.lines ?? [])].map(([name, { lines }]) => [name, Object.fromEntries([...keysIn(lines)].map(([key, { value }]) => [key, value]))])
  return { of: keys.get('implements')?.value ?? null, on: Object.fromEntries(on) }
}

/**
 * Parts for browsers that do not do for an app what it counts on when nobody has ever opened it in one. They say no where a phone asks the person, take an address of the page for one that has opened
 * the app, or need more on the page than an app for phones has there. Such an app goes without them, and answers.dart says what a phone would.
 */
const NOT_THESE = new Set([
  'app_links_web', 'uni_links_web', 'permission_handler_html', 'geolocator_web', 'location_web', 'device_info_plus', 'camera_web', 'mobile_scanner', 'qr_code_scanner', 'google_sign_in_web',
  'google_maps_flutter_web', 'mapbox_maps_flutter_web', 'maplibre_gl_web', 'flutter_inappwebview_web', 'flutter_local_notifications_web', 'image_cropper_for_web', 'flutter_image_compress_web',
  'record_web', 'flutter_sound_web', 'flutter_native_splash', 'share_plus', 'fluttertoast', 'flutter_blue_plus_web', 'mixpanel_flutter', 'purchases_flutter', 'amplitude_flutter', 'posthog_flutter', 'flutter_branch_sdk',
])
/** What these do is done here another way: see phone.dart, and pages.dart. */
const DONE = /^(path_provider|webview_flutter)_/

/** All the plugins of a project, and which of their parts it begins with here. */
export class Plugins {
  /**
   * @param {Map<string, { root: string }>} dirs packages by their names
   * @param {{ skip: (name: string) => boolean, phone: 'ios' | 'android' | null }} how `phone`: the app is only for such ones
   */
  constructor(dirs, { skip, phone }) {
    Object.assign(this, { dirs, phone })
    this.all = new Map()
    for (const [name, { root }] of dirs) {
      const about = path.join(root, 'pubspec.yaml')
      const text = !skip(name) && fs.existsSync(about) ? fs.readFileSync(about, 'utf8') : ''
      const plugin = pluginIn(text)
      if (plugin) this.all.set(name, { ...plugin, text })
    }
    /** Which plugin a package is a part of. That is told by the plugin itself, or by the package. */
    this.homes = new Map([...this.all].flatMap(([name, { on }]) => Object.values(on).flatMap((part) => (part.default_package ? [[part.default_package, name]] : []))))
  }
  homeOf(name) {
    return this.homes.get(name) ?? this.all.get(name).of ?? name
  }

  /** Those that have something for browsers: the file with it and the class that begins it. @returns {Map<string, { file: string, made: string }>} */
  get web() {
    return new Map([...this.all].flatMap(([name, { on: { web } }]) => (web?.fileName && web.pluginClass ? [[name, { file: web.fileName, made: web.pluginClass }]] : [])))
  }
  /** Those of them that the app goes without from the first. */
  get apart() {
    return this.phone ? [...this.web.keys()].filter((name) => NOT_THESE.has(name)) : []
  }

  /** The packages that have something for browsers behind them here. */
  #served(isGone) {
    const all = new Set()
    for (const name of this.web.keys()) {
      if (isGone(name)) continue
      const about = keysIn(linesOf(this.all.get(name).text)).get('dependencies')
      for (const one of [name, this.homeOf(name), ...(about ? keysIn(about.lines).keys() : [])]) if (one === name || this.all.has(one) || one.endsWith('_platform_interface')) all.add(one)
    }
    return all
  }
  /**
   * The plugins that have nothing for a browser here, with what stands between them and an app. They do what they do on a phone.
   * @param {(name: string) => boolean} isGone whether the app goes without the part of that package for browsers
   * @returns {(name: string) => boolean}
   */
  alone(isGone) {
    const served = this.#served(isGone)
    return (name) => (this.all.has(name) || name.endsWith('_platform_interface')) && !served.has(name) && !served.has(this.homes.get(name) ?? this.all.get(name)?.of)
  }

  /** Whether a plugin has something of its own that asks a phone of any kind. What it has for one kind of them is not needed then. */
  #asksItself(home) {
    const { root } = this.dirs.get(`${home}_platform_interface`) ?? {}
    const lib = root && path.join(root, 'lib')
    return Boolean(lib) && fs.existsSync(lib) && fs.readdirSync(lib, { recursive: true }).some((file) => file.endsWith('.dart') && /\bstatic\s+\w+\s+_?instance\s*=(?!\s*Unsupported)/.test(fs.readFileSync(path.join(lib, file), 'utf8')))
  }
  /** Whether the app shows pages of the web on a phone by the plugin that pages.dart is for. */
  get hasPages() {
    const { root } = this.dirs.get('webview_flutter_platform_interface') ?? {}
    return Boolean(this.phone && root) && fs.existsSync(path.join(root, 'lib', 'src', 'webview_platform.dart'))
  }

  /**
   * What such plugins have in Dart for a phone, when they have nothing here for a browser. It asks the parts that are written for the phone, and those are answered here.
   * @param {(name: string) => boolean} isGone whether the app goes without the part of that package for browsers
   * @returns {Map<string, { file: string, made: string }>}
   */
  there(isGone) {
    const { phone, all } = this
    if (!phone) return new Map()
    const covered = new Set([...this.web.keys()].filter((name) => !isGone(name)).map((name) => this.homeOf(name)))
    const found = new Map()
    for (const [name, { on }] of all) {
      const { dartPluginClass: made, dartFileName } = on[phone] ?? {}
      const home = this.homeOf(name)
      if (!made || made === 'none' || covered.has(home) || DONE.test(name) || this.#asksItself(home)) continue
      // Of several that do the same the app gets the one that the plugin itself names.
      if (!found.has(home) || all.get(home)?.on[phone]?.default_package === name) found.set(home, [name, { file: dartFileName ?? `${name}.dart`, made }])
    }
    return new Map(found.values())
  }
}
