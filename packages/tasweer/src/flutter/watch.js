// Tells which files change in a folder and in all those below it.
import fs from 'node:fs'
import path from 'node:path'

/**
 * On Linux Node watches the files of a tree one by one, and loses each that another one takes the place of, which is what git and many editors do.
 * There every folder is watched by itself: a folder tells of what is in it by name.
 * @param {string} root
 * @param {(file: string) => void} tell gets the way from the root, with slashes
 * @param {{ isWhole?: boolean }} [how] whether the system can watch a tree as one
 * @returns {() => void} ends it
 */
export function watchTree(root, tell, { isWhole = process.platform !== 'linux' } = {}) {
  if (isWhole) {
    const watcher = fs.watch(root, { recursive: true }, (_, name) => name && tell(name.split(path.sep).join('/')))
    return () => watcher.close()
  }
  const watchers = new Map()
  /** `isNew` when it has come while the rest is being watched: nobody has told of what is in it. */
  const add = (dir, isNew) => {
    const full = path.join(root, dir)
    let files
    try {
      files = fs.readdirSync(full, { withFileTypes: true })
      watchers.get(dir)?.close()
      const watcher = fs.watch(full, (_, name) => {
        if (!name) return
        const file = dir + name
        if (isFolder(path.join(root, file))) add(`${file}/`, true)
        else tell(file)
      })
      watcher.on('error', () => watcher.close())
      watchers.set(dir, watcher)
    } catch {
      return // It has gone meanwhile.
    }
    for (const entry of files) {
      if (entry.isDirectory()) add(`${dir}${entry.name}/`, isNew)
      else if (isNew) tell(dir + entry.name)
    }
  }
  add('', false)
  return () => watchers.forEach((watcher) => watcher.close())
}
const isFolder = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isDirectory() ?? false
