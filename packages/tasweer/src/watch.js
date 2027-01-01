// Tells what comes, goes and changes in the folders of a project. Vite has a watcher that others may ask, and most frameworks have none.
import fs from 'node:fs'
import path from 'node:path'

const posix = (file) => file.split(path.sep).join('/')
/** Nothing in there is a part of the site. */
const ASIDE = /(^|\/)(node_modules|\.[^/]+)(\/|$)/
/** An editor of code may write a file in several steps. */
const SETTLED = 30
/** When to look at all files once more after a folder has been taken in. The system of a Mac begins to tell some time after it was asked to, and is silent about all folders while it takes in one more. */
const AGAIN = [300, 3000]
/** Whether the system tells of all that is inside of a folder. Where it does not, Node makes up for that, and loses sight of a file once another one has been put in its place, as git does it. */
const TELLS_ALL = /^(darwin|win32)$/.test(process.platform)

/** What tells one version of a file from another. A link to a folder may lead back to where it stands, so it is not followed. */
const stampOf = (file) => {
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  if (!stat?.isDirectory()) return stat ? `${stat.mtimeMs} ${stat.size}` : null
  return fs.lstatSync(file).isSymbolicLink() ? null : 'folder'
}

/**
 * @param {string} root
 * @param {(event: 'add' | 'change' | 'unlink', file: string) => void} seen
 * @param {{ besides?: RegExp, made?: string[] }} [how] `besides` are names of files that are told of although a dot stands before them, `.postcssrc.json`.
 *   `made` are folders right in the project that hold none of its code: only what somebody makes of it, and that may be very much
 * @returns {{ files(): string[], look(): void, close(): void }} `files` are those that are there now, and `look` finds at once what the system has not told of yet
 */
export function watch(root, seen, { besides, made = [] } = {}) {
  const isAside = (file) => {
    const rel = posix(path.relative(root, file))
    return (ASIDE.test(rel) && !besides?.test(rel)) || made.includes(rel.split('/', 1)[0])
  }
  const known = new Map()
  const add = (file, tell) => {
    if (isAside(file)) return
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
  let looks = []
  /** Finds what nobody has told of. */
  const lookAgain = () => {
    for (const file of [...known.keys()]) if (!stampOf(file)) look(file)
    add(root, true)
  }
  const forget = () => looks.forEach(clearTimeout)
  const waiting = new Map()
  /** By folder: `one` watches it, and `id` is which folder it is. Another one may come under the same name. */
  const watchers = new Map()
  /** The project itself is watched without what is inside of its folders, since not all of that is of the site. */
  const open = (dir) => {
    const { ino, birthtimeMs } = fs.statSync(dir, { throwIfNoEntry: false }) ?? {}
    const id = `${ino} ${birthtimeMs}`
    if (!ino || watchers.get(dir)?.id === id) return
    close(dir)
    const recursive = TELLS_ALL && dir !== root
    try {
      const one = fs.watch(dir, { recursive }, (_, name) => {
        const file = name === null ? null : path.join(dir, name)
        if (!file || isAside(file)) return
        clearTimeout(waiting.get(file))
        waiting.set(file, setTimeout(() => {
          waiting.delete(file)
          if (stampOf(file) === null) close(file)
          else if (!recursive && stampOf(file) === 'folder') open(file)
          look(file)
        }, SETTLED))
      })
      // A folder that is gone has nothing more to tell.
      one.on('error', () => close(dir))
      watchers.set(dir, { one, id })
      forget()
      looks = AGAIN.map((after) => setTimeout(lookAgain, after))
    } catch {}
    if (!recursive) for (const file of namesIn(dir).map((name) => path.join(dir, name))) if (!isAside(file) && stampOf(file) === 'folder') open(file)
  }
  /** Lets go of a folder with all that is in it. */
  const close = (dir) => {
    for (const [at, { one }] of [...watchers]) {
      if (at !== dir && !at.startsWith(dir + path.sep)) continue
      one.close()
      watchers.delete(at)
    }
  }
  add(root, false)
  open(root)
  return {
    files: () => [...known.keys()],
    look: lookAgain,
    close() {
      for (const timer of waiting.values()) clearTimeout(timer)
      forget()
      close(root)
    },
  }
}

/** Where those who put packages into a project write down what they have done: npm, pnpm, and Yarn in the one and the other of its kinds. The folder itself is another one with each package that comes right into it. */
const NOTED = ['', '.package-lock.json', '.modules.yaml', '.yarn-integrity', '.yarn-state.yml']
/** So often it is looked whether there are others. */
const OFTEN = 2000
/**
 * Tells once other packages have been put into a project. There are too many of them to be watched one by one.
 * @param {string} root
 * @param {() => void} seen
 * @returns {{ close(): void }}
 */
export function watchPackages(root, seen) {
  const homes = []
  // Those of a large repository lie at its top.
  for (let dir = root; homes.at(-1) !== dir; dir = path.dirname(dir)) homes.push(dir)
  const stampNow = () => homes.flatMap((home) => NOTED.map((name) => fs.statSync(path.join(home, 'node_modules', name), { throwIfNoEntry: false })?.mtimeMs)).join()
  let last = stampNow()
  let isMoving = false
  const timer = setInterval(() => {
    const was = last
    last = stampNow()
    if (last === was && isMoving) seen()
    // Whoever does that may still be at it.
    isMoving = last !== was
  }, OFTEN)
  timer.unref()
  return { close: () => clearInterval(timer) }
}

function namesIn(dir) {
  try {
    return fs.readdirSync(dir)
  } catch {
    return [] // It may not be read, or is gone already.
  }
}
