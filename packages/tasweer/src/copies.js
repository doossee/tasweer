// What the page gets in place of some files of the project: those that have drafts in them. The editor writes it down beside the site, and
// whoever reads the files for a framework in a process of its own takes it from there. That one has no other way to ask: Next has several
// processes, Angular several threads, and they come and go.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/** Files as they are with the drafts, each with what it was made of. */
const CHANGED = '.tasweer/changed'
/** Files that the project does not have yet, and pictures that take the place of others. The code of the page asks for them by this name. */
const ADDED = '.tasweer/added'
/** Stands in a copy that is not needed any more. A file that goes while webpack is at work is never missed there, and one that says something else is. */
const NOTHING = 'null'
/** A framework hears of a file the moment it is saved, and the drafts in it take a little longer to find their new places. */
const [LATE, PAUSE] = [1500, 20]

export const changedAt = (file) => `${CHANGED}/${file}.json`
export const addedAt = (file) => `${ADDED}/${file}`
/** What tells one version of a file from another. A mark at the start of a file is no part of its text. */
export const revOf = (text) => createHash('sha1').update(text.replace(/^\uFEFF/, '')).digest('hex').slice(0, 12)

/** @returns {{ rev: string, code: string, map?: object } | null} */
export function changedIn(root, file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, changedAt(file)), 'utf8'))
  } catch {
    return null
  }
}

/** What there is for this version of a file, and `undefined` while that is only being made. */
function madeOf(root, file, code, rev) {
  const changed = changedIn(root, file)
  // The code may have read the drafts already.
  return !changed || changed.rev === rev || changed.code === code ? changed : undefined
}
/** The same for a file that has just been read. One that was made of another version of it is not for this one. */
export async function changedFor(root, file, code) {
  const rev = revOf(code)
  for (const until = Date.now() + LATE; ; await new Promise((done) => setTimeout(done, PAUSE))) {
    const changed = madeOf(root, file, code, rev)
    if (changed !== undefined || Date.now() > until) return changed ?? null
  }
}
/** The same for whoever cannot wait but by standing still. */
export function changedNow(root, file, code) {
  const rev = revOf(code)
  const still = new Int32Array(new SharedArrayBuffer(4))
  for (const until = Date.now() + LATE; ; Atomics.wait(still, 0, 0, PAUSE)) {
    const changed = madeOf(root, file, code, rev)
    if (changed !== undefined || Date.now() > until) return changed ?? null
  }
}

const allIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).map((e) => ({ full: path.join(e.parentPath ?? e.path, e.name), isFile: e.isFile() })) : [])

/** The file of the project that a copy is of. */
const fileOf = (name) => (name.startsWith(ADDED) ? name.slice(ADDED.length + 1) : name.slice(CHANGED.length + 1, -'.json'.length))

/** The folder with these files. Only one server writes there, and what an earlier one has left goes with the first look. */
export class Copies {
  /**
   * @param {string} root
   * @param {{ isExact?: boolean }} [how] whether what is not needed any more goes at once, and the folders that it leaves empty. A framework that makes a page anew only when it is asked for may still ask for it
   */
  constructor(root, { isExact = false } = {}) {
    this.root = root
    this.isExact = isExact
    /** What is there, by the name from the project. */
    this.there = new Map()
    const all = [CHANGED, ADDED].flatMap((dir) => allIn(path.join(root, dir)))
    for (const { full, isFile } of all) if (isFile) this.there.set(path.relative(root, full).split(path.sep).join('/'), null)
    if (isExact) for (const { full, isFile } of all.toReversed()) if (!isFile) this.leave(full)
  }

  /** Takes a folder away that nothing is in any more. Somebody may look for `tea.ts` by the name of `tea`, and must not find it there. */
  leave(folder) {
    try {
      fs.rmdirSync(folder)
    } catch {
      return false // There is something in it.
    }
    return true
  }

  /**
   * Makes the folder hold these files and no others.
   * @param {Map<string, string | Buffer>} wanted
   * @param {{ isBusy?: boolean }} [now] while a site is being put together nothing goes that has only been here: whoever has just been sent for it may never get over that. It is among those `leaving` until the next look
   * @returns {string[]} the files of the project that the page gets otherwise now
   */
  keep(wanted, { isBusy = false } = {}) {
    this.fresh = new Set()
    // What is asked for has to be there before anybody asks.
    for (const name of [...wanted.keys()].sort((a, b) => b.startsWith(ADDED) - a.startsWith(ADDED))) this.put(name, wanted.get(name))
    // And a page that still has the old code may ask once more for what is not needed any longer. It goes the next time.
    for (const name of [...this.there.keys()]) {
      if (wanted.has(name)) this.leaving.delete(name)
      else if (!this.isExact && name.startsWith(CHANGED) && this.there.get(name) !== null) this.put(name, NOTHING)
      else if (!this.isExact && this.there.get(name) !== null && !this.leaving.has(name)) this.leaving.add(name)
      else if (isBusy && this.isBorn(name)) this.leaving.add(name)
      else {
        const file = path.join(this.root, name)
        if (this.isBorn(name)) this.dropped.add(fileOf(name))
        fs.rmSync(file, { force: true })
        if (this.isExact) for (let dir = path.dirname(file); path.relative(this.root, dir).split(path.sep).length > 2 && this.leave(dir); ) dir = path.dirname(dir)
        this.fresh.add(fileOf(name))
        this.there.delete(name)
        this.leaving.delete(name)
      }
    }
    return [...this.fresh]
  }

  leaving = new Set()
  /** Files that have been here, and are nowhere now. */
  dropped = new Set()
  /** Whether a copy is all that there is of a file. */
  isBorn(name) {
    return name.startsWith(ADDED) && !fs.existsSync(path.join(this.root, fileOf(name)))
  }

  put(name, text) {
    const was = this.there.get(name) ?? null
    if (was !== null && (typeof was === 'string' || typeof text === 'string' ? was === text : was.equals(text))) return
    const file = path.join(this.root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    // Nobody may find half of it.
    const half = path.join(path.dirname(file), `.${path.basename(file)}.half`)
    fs.writeFileSync(half, text)
    fs.renameSync(half, file)
    this.there.set(name, text)
    this.fresh.add(fileOf(name))
    this.dropped.delete(fileOf(name))
  }
}
