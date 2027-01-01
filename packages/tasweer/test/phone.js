// An app on React Native as the editor knows it, for tests.
import fs from 'node:fs'
import path from 'node:path'
import { readConfig } from '../src/config.js'
import { addedAt } from '../src/copies.js'
import { ENDS } from '../src/native/files.js'
import { ASSETS, plainAddress } from '../src/native/pictures.js'
import { Project } from '../src/project.js'
import { resolver } from '../src/resolve.js'
import { temp } from './site.js'

const PACKAGE = { dependencies: { expo: '~58.0.0', 'expo-image': '~58.0.0', 'expo-router': '~58.0.0', react: '19.3.0', 'react-native': '0.88.0', 'react-native-web': '~0.21.0' } }

/**
 * @param {Record<string, string | Buffer>} files
 * @returns {{ root: string, project: Project, edit(edit: object): Promise<object>, clear(): void, diff(file: string): string, put(name: string, text: string): void }} `diff` has the lines of a file that the drafts take away and bring
 */
export function appWith(files, { dependencies = {} } = {}) {
  const root = temp('phone')
  const all = { 'package.json': JSON.stringify({ dependencies: { ...PACKAGE.dependencies, ...dependencies } }), ...files }
  for (const [name, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const resolve = resolver(root, { isThere: (file) => project.created().includes(project.rel(file)), ends: ENDS })
  const behind = (address) => { const at = decodeURI(new URL(plainAddress(address), 'http://localhost').pathname); return at.startsWith(ASSETS) ? at.slice(ASSETS.length).replace(addedAt(''), '') : at.slice(1) }
  const project = new Project({ root, resolve: async (source, importer) => resolve(source, importer), options: readConfig(root, {}, '.'), known: { loose: true, native: true, made: () => ['ios', 'android', '.expo'], behind } })
  const diff = (file) => {
    const [was, is] = [project.exists(file) ? project.disk(file) : '', project.current(file)].map((text) => text.split('\n'))
    // So short that the longest common part can be found the plain way.
    const common = was.map(() => [])
    for (let i = was.length - 1; i >= 0; i--) for (let j = is.length - 1; j >= 0; j--) common[i][j] = was[i] === is[j] ? 1 + (common[i + 1]?.[j + 1] ?? 0) : Math.max(common[i + 1]?.[j] ?? 0, common[i][j + 1] ?? 0)
    const out = []
    for (let i = 0, j = 0; i < was.length || j < is.length; ) {
      if (i < was.length && j < is.length && was[i] === is[j]) i++, j++
      else if (i < was.length && (common[i + 1]?.[j] ?? 0) >= (common[i]?.[j + 1] ?? 0)) out.push(`- ${was[i++].trim()}`)
      else out.push(`+ ${is[j++].trim()}`)
    }
    return out.join('\n')
  }
  return { root, project, diff, edit: (edit) => project.stage(edit), clear: () => void (project.edits = []), put: (name, text) => fs.writeFileSync(path.join(root, name), text) }
}
