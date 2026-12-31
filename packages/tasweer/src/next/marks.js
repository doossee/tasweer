// Every file of the project on its way to Next: the elements get the marks that the editor knows them by, and drafts take the place of what is on the disk.
import fs from 'node:fs'
import path from 'node:path'
import { preview } from '../draft.js'
import { parseModule } from '../parse.js'
import { holdsElements } from '../react.js'
import { signed } from '../sheets.js'
import { isSheet, tailwindOf, withDrafts, withSource } from '../styles.js'
import { changedAt, changedFor } from '../copies.js'

const posix = (file) => file.split(path.sep).join('/')

/**
 * @param {{ resourcePath: string, addDependency(file: string): void, getOptions(): { root: string, src: string, classFile: string, touchFile: string } }} loader
 * @param {string} given the code
 * @returns {Promise<{ code: string, map?: object }>}
 */
export async function forPage(loader, given) {
  const { root, src, classFile, touchFile } = loader.getOptions()
  const full = loader.resourcePath
  const file = posix(path.relative(root, full))
  // Packages are nobody's here, and what the drafts have added is what it has to be already.
  if (/(^|\/)(node_modules|\.[^/.][^/]*)\//.test(file)) return { code: given }
  // Sites of one repository may have a sheet together that loads Tailwind for all of them. It is no file of this one, and the look of the drafts comes from it.
  const isShared = file.startsWith('../')
  if (isShared && !isSheet(file)) return { code: given }
  // It may come at any time.
  if (!isShared) loader.addDependency(path.join(root, changedAt(file)))
  const made = isShared ? { code: given } : ((await changedFor(root, file, given)) ?? (holdsElements(file, given, src) ? marked(file, given, full) : { code: given }))
  if (!isSheet(file)) return made
  // The page has the rules of many files in one sheet, and among them those of packages, which nobody signs.
  const code = signed(file, made.code, true)
  const version = tailwindOf(made.code, full, root)
  if (version === 4) return { code: withSource(code, full, { classFile, touchFile }) }
  if (version !== 3) return { code }
  loader.addDependency(classFile)
  return { code: await withDrafts(code, full, { homes: root, classFile, classes: () => fs.readFileSync(classFile, 'utf8').split('\n').filter(Boolean) }) }
}

function marked(file, code, full) {
  try {
    const { map, ...made } = preview(parseModule(file, code))
    return { ...made, map: { ...map, file: full, sources: [full] } }
  } catch {
    return { code } // Next says better what is wrong with it.
  }
}
