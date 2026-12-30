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

/** The version of a Flutter that stands in a folder. */
function versionOf(sdk) {
  if (!sdk) return null
  const [told, plain] = [path.join(sdk, 'bin', 'cache', 'flutter.version.json'), path.join(sdk, 'version')]
  if (fs.existsSync(told)) return JSON.parse(fs.readFileSync(told, 'utf8')).frameworkVersion ?? null
  return fs.existsSync(plain) ? fs.readFileSync(plain, 'utf8').trim() : null
}

/**
 * @param {string} root
 * @returns {{ file: string, sdk: string | null, version: string | null, dirs: Map<string, { root: string, lib: string, isNear: boolean }>, resolve(uri: string): string | null, libOf(file: string): string | null } | null} null when nobody has brought them yet.
 *   One that `isNear` is not brought from anywhere: it stands beside the project, and its files may change too
 */
export function packagesOf(root) {
  const file = configOf(root)
  if (!file) return null
  const config = JSON.parse(fs.readFileSync(file, 'utf8'))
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
  let own = null
  const coreOf = (name) => {
    own ??= new Map([...(fs.existsSync(path.join(core, '_embedder.yaml')) ? fs.readFileSync(path.join(core, '_embedder.yaml'), 'utf8') : '').matchAll(/"dart:([\w.]+)"\s*:\s*"([^"]+)"/g)].map(([, lib, where]) => [lib, where]))
    return path.join(core, own.get(name) ?? path.join(name, `${name}.dart`))
  }
  return {
    file, dirs, sdk, version: config.flutterVersion ?? versionOf(sdk),
    resolve(uri) {
      if (uri.startsWith('dart:')) return core ? coreOf(uri.slice(5)) : null
      const [, name, rest] = uri.match(/^package:([^/]+)\/(.+)$/) ?? []
      const dir = dirs.get(name)
      return dir ? path.join(dir.lib, decodeURIComponent(rest)) : null
    },
    /** The folder of a package with all that others may take from it, by any file in there. An address like `/pages/home.dart` begins in it. */
    libOf: (file) => [...dirs.values()].find(({ lib }) => file.startsWith(lib + path.sep))?.lib ?? null,
  }
}
