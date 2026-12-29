// Tells what comes, goes and changes in the folders of a project. Vite has a watcher that others may ask, and most frameworks have none.
import fs from 'node:fs'
import path from 'node:path'

const posix = (file) => file.split(path.sep).join('/')
/** Nothing in there is a part of the site. */
const isAside = (rel) => /(^|\/)(node_modules|\.[^/]+)(\/|$)/.test(rel)
/** An editor of code may write a file in several steps. */
const SETTLED = 30

/** What tells one version of a file from another. A link to a folder may lead back to where it stands, so it is not followed. */
const stampOf = (file) => {
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  if (!stat?.isDirectory()) return stat ? `${stat.mtimeMs} ${stat.size}` : null
  return fs.lstatSync(file).isSymbolicLink() ? null : 'folder'
}

/**
 * @param {string} root
 * @param {(event: 'add' | 'change' | 'unlink', file: string) => void} seen
 * @returns {{ files(): string[], close(): void }} `files` are those that are there now
 */
export function watch(root, seen) {
  const known = new Map()
  const add = (file, tell) => {
    if (isAside(posix(path.relative(root, file)))) return
    const stamp = stampOf(file)
    if (stamp === 'folder') {
      for (const name of namesIn(file)) add(path.join(file, name), tell)
      return
    }
    if (!stamp || known.get(file) === stamp) return
    const event = known.has(file) ? 'change' : 'add'
    known.set(file, stamp)
    if (tell) seen(event, file)
  }
  const look = (file) => {
    if (stampOf(file)) return add(file, true)
    for (const one of [...known.keys()]) {
      if (one !== file && !one.startsWith(file + path.sep)) continue
      known.delete(one)
      seen('unlink', one)
    }
  }
  const waiting = new Map()
  const watchers = new Map()
  /** Everything but the files right in the project, and what is not of the site, stands in a folder that is watched as a whole. */
  const open = (dir, recursive) => {
    if (watchers.has(dir)) return
    try {
      const watcher = fs.watch(dir, { recursive }, (_, name) => {
        if (name === null || isAside(posix(name))) return
        const file = path.join(dir, name)
        clearTimeout(waiting.get(file))
        waiting.set(file, setTimeout(() => {
          waiting.delete(file)
          if (!recursive && stampOf(file) === 'folder') open(file, true)
          look(file)
        }, SETTLED))
      })
      // A folder that is gone has nothing more to tell.
      watcher.on('error', () => close(dir))
      watchers.set(dir, watcher)
    } catch {}
  }
  const close = (dir) => {
    watchers.get(dir)?.close()
    watchers.delete(dir)
  }
  add(root, false)
  open(root, false)
  for (const name of namesIn(root)) if (!isAside(name) && stampOf(path.join(root, name)) === 'folder') open(path.join(root, name), true)
  return {
    files: () => [...known.keys()],
    close() {
      for (const timer of waiting.values()) clearTimeout(timer)
      for (const dir of [...watchers.keys()]) close(dir)
    },
  }
}

function namesIn(dir) {
  try {
    return fs.readdirSync(dir)
  } catch {
    return [] // It may not be read, or is gone already.
  }
}
