// An app on Flutter, shown the way it is in a browser.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { packagesOf } from '../flutter/packages.js'

/** The first one whose apps take new code in any browser without losing their place. */
const LEAST = [3, 38]

const read = (...at) => (fs.existsSync(path.join(...at)) ? fs.readFileSync(path.join(...at), 'utf8') : '')

/** The Flutter that the project is made with. There may be several of them on a computer, and the tools for phones write down which one it was. */
const ownOf = (root) => [
  path.join(root, '.fvm', 'flutter_sdk'),
  packagesOf(root)?.sdk,
  read(root, 'android', 'local.properties').match(/^flutter\.sdk=(.+)$/m)?.[1].trim(),
  read(root, 'ios', 'Flutter', 'Generated.xcconfig').match(/^FLUTTER_ROOT=(.+)$/m)?.[1].trim(),
].flatMap((sdk) => (sdk ? [path.join(sdk, 'bin')] : []))

/** @type {import('./index.js').Platform} */
export const flutter = {
  name: 'flutter',
  fits: `Flutter ${LEAST.join('.')} или новее`,
  // A package for others has no app in it.
  isIn: (dir) => /^\s+flutter:\s*$[\s\S]*?^\s+sdk:\s*flutter/m.test(read(dir, 'pubspec.yaml')) && fs.existsSync(path.join(dir, 'lib')) && fs.readdirSync(path.join(dir, 'lib')).some((file) => /^main(_\w+)?\.dart$/.test(file)),

  async check(root) {
    const packages = packagesOf(root)
    if (!packages?.sdk || !fs.existsSync(packages.sdk)) throw new StartError(`в ${root} не установлены зависимости. Выполните flutter pub get и запустите снова.`, 'install')
    const { version, sdk } = packages
    // One that somebody has built themselves may have no number.
    const [major, minor] = (version ?? LEAST.join('.')).split('.').map(Number)
    if (major < LEAST[0] || (major === LEAST[0] && minor < LEAST[1])) throw new StartError(`нужен Flutter ${LEAST.join('.')} или новее, а в проекте ${version}.`)
    return { version: version ?? '', sdk }
  },

  async begin(root, found) {
    const { beginFlutter } = await import('../flutter/begin.js')
    return beginFlutter(root, found)
  },

  async start(root, found, how) {
    const { startFlutter } = await import('../flutter/host.js')
    return startFlutter(root, found, how)
  },

  install: (root) => ({ name: 'flutter', args: ['pub', 'get'], dir: root, near: ownOf(root) }),
  upgrade: (root) => ({ name: 'flutter', args: ['pub', 'upgrade', '--major-versions'], dir: root, near: ownOf(root) }),
  generate: (root) => ({ name: 'dart', args: ['run', 'build_runner', 'build', '--delete-conflicting-outputs'], dir: root, near: ownOf(root) }),
}
