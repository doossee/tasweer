// Where the packages are that a project of Dart has: pub writes it down when it brings them.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CONFIG = path.join('.dart_tool', 'package_config.json')

/** The list of packages stands beside `pubspec.yaml`, or higher up where several projects share it. */
export function configOf(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    const file = path.join(dir, CONFIG)
    if (fs.existsSync(file)) return file
    if (dir === path.dirname(dir)) return null
  }
}

/** What is in such a list. Null while it is being written. */
export function listIn(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** The names of the packages that do not stand where they stood. What is in those of another Flutter is different too. */
export function movedIn(was, now) {
  const isSame = (name) => was.version === now.version && was.dirs.get(name)?.lib === now.dirs.get(name)?.lib
  return new Set([...was.dirs.keys(), ...now.dirs.keys()].filter((name) => !isSame(name)))
}

/** The version of a Flutter that stands in a folder. */
function versionOf(sdk) {
  if (!sdk) return null
  const [told, plain] = [path.join(sdk, 'bin', 'cache', 'flutter.version.json'), path.join(sdk, 'version')]
  if (fs.existsSync(told)) return JSON.parse(fs.readFileSync(told, 'utf8')).frameworkVersion ?? null
  return fs.existsSync(plain) ? fs.readFileSync(plain, 'utf8').trim() : null
}

/**
 * @param {string} root
 * @param {string | null} [file] the list of them, when it has been found already
 * @returns {{ file: string, config: { packages: { name: string, rootUri: string }[] }, sdk: string | null, version: string | null, dirs: Map<string, { root: string, lib: string, isNear: boolean }>, resolve(uri: string): string | null, homeOf(file: string): string | null, libOf(file: string): string | null } | null}
 *   null when nobody has brought them yet, or is doing it right now. `config` is the list as it is written. One that `isNear` is not brought from anywhere: it stands beside the project, and its files may change too
 */
export function packagesOf(root, file = configOf(root)) {
  const config = file && listIn(file)
  if (!config) return null
  const base = path.dirname(file)
  const at = (uri, from) => (uri.startsWith('file:') ? fileURLToPath(uri) : path.resolve(from, decodeURIComponent(uri)))
  const dirs = new Map(config.packages.map(({ name, rootUri, packageUri = 'lib/' }) => {
    const dir = at(rootUri, base).replace(/[\\/]$/, '')
    return [name, { root: dir, lib: path.join(dir, decodeURIComponent(packageUri)).replace(/[\\/]$/, ''), isNear: !rootUri.startsWith('file:') }]
  }))
  // Older versions do not name the place of Flutter, but its first package is always in it.
  const sdk = config.flutterRoot ? at(config.flutterRoot, base) : dirs.has('flutter') ? path.resolve(dirs.get('flutter').root, '..', '..') : null
  /** The libraries of Dart itself come with one more package. */
  const core = dirs.get('sky_engine')?.lib
  let [own, homes] = [null, null]
  const coreOf = (name) => {
    own ??= new Map([...(fs.existsSync(path.join(core, '_embedder.yaml')) ? fs.readFileSync(path.join(core, '_embedder.yaml'), 'utf8') : '').matchAll(/"dart:([\w.]+)"\s*:\s*"([^"]+)"/g)].map(([, lib, where]) => [lib, where]))
    return path.join(core, own.get(name) ?? path.join(name, `${name}.dart`))
  }
  return {
    file, config, dirs, sdk, version: config.flutterVersion ?? versionOf(sdk),
    resolve(uri) {
      if (uri.startsWith('dart:')) return core ? coreOf(uri.slice(5)) : null
      const [, name, rest] = uri.match(/^package:([^/]+)\/(.+)$/) ?? []
      const dir = dirs.get(name)
      return dir ? path.join(dir.lib, decodeURIComponent(rest)) : null
    },
    /** The package that a file is in. */
    homeOf(file) {
      homes ??= new Map([...dirs].map(([name, { lib }]) => [lib, name]))
      for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) if (homes.has(dir)) return homes.get(dir)
      return null
    },
    /** The version of Dart that the package of a file is written for. */
    languageOf(file) {
      const name = this.homeOf(file)
      return config.packages.find((one) => one.name === name)?.languageVersion ?? null
    },
    /** The folder of a package with all that others may take from it, by any file in there. An address like `/pages/home.dart` begins in it. */
    libOf: (file) => [...dirs.values()].find(({ lib }) => file.startsWith(lib + path.sep))?.lib ?? null,
  }
}
