// Folders in the project for what only the editor needs: the drafts, and what a framework builds for it.
import fs from 'node:fs'
import path from 'node:path'

/** @returns {string} the folder with this name in there, which is made if need be */
export function aside(root, name = '') {
  const home = path.join(root, '.tasweer')
  const dir = path.join(home, name)
  fs.mkdirSync(dir, { recursive: true })
  // It ignores itself, so nothing of it ends up in the developer's commits.
  const file = path.join(home, '.gitignore')
  if (!fs.existsSync(file)) fs.writeFileSync(file, '*\n')
  return dir
}

/** The same for what can be made again at any time. The checks of the project never look there, and would not like the code of a whole build. */
export function built(root, name = '') {
  const dir = path.join(root, 'node_modules/.cache/tasweer', name)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}
