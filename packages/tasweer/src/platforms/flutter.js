// An app on Flutter, shown the way it is in a browser.
import fs from 'node:fs'
import path from 'node:path'
import { StartError } from '../errors.js'
import { packagesOf } from '../flutter/packages.js'

/** The first one whose apps take new code in any browser without losing their place. */
const LEAST = [3, 35]
const SAID = '3.35'

const textOf = (root) => (fs.existsSync(path.join(root, 'pubspec.yaml')) ? fs.readFileSync(path.join(root, 'pubspec.yaml'), 'utf8') : '')

/** @type {import('./index.js').Platform} */
export const flutter = {
  name: 'flutter',
  // A package for others has no app in it.
  isIn: (dir) => /^\s+flutter:\s*$[\s\S]*?^\s+sdk:\s*flutter/m.test(textOf(dir)) && fs.existsSync(path.join(dir, 'lib')) && fs.readdirSync(path.join(dir, 'lib')).some((file) => /^main(_\w+)?\.dart$/.test(file)),

  async check(root) {
    const packages = packagesOf(root)
    if (!packages?.sdk || !fs.existsSync(packages.sdk)) throw new StartError(`в ${root} не установлены зависимости. Выполните flutter pub get и запустите снова.`, 'install')
    const version = packages.version ?? fs.readFileSync(path.join(packages.sdk, 'version'), 'utf8').trim()
    const [major, minor] = version.split('.').map(Number)
    if (major < LEAST[0] || (major === LEAST[0] && minor < LEAST[1])) throw new StartError(`нужен Flutter ${SAID} или новее, а в проекте ${version}.`)
    return { version, sdk: packages.sdk }
  },

  async begin(root, found) {
    const { beginFlutter } = await import('../flutter/begin.js')
    return beginFlutter(root, found)
  },

  async start(root, found, how) {
    const { startFlutter } = await import('../flutter/host.js')
    return startFlutter(root, found, how)
  },

  install: (root) => ({ name: 'flutter', args: ['pub', 'get'], dir: root }),
}
