// What the page gets in place of some files of the project: those that have drafts in them. The editor writes it down beside the site, and
// whoever reads the files for Next takes it from there. A process of Next has no other way to ask: it has several, and they come and go.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/** Files as they are with the drafts, each with what it was made of. */
const CHANGED = '.tasweer/changed'
/** Files that the project does not have yet, and pictures that take the place of others. The code of the page asks for them by this name. */
const ADDED = '.tasweer/added'
/** Stands in a copy that is not needed any more. A file that goes while webpack is at work is never missed there, and one that says something else is. */
const NOTHING = 'null'
/** Next hears of a file the moment it is saved, and the drafts in it take a little longer to find their new places. */
const LATE = 1500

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

/** The same for a file that has just been read. One that was made of another version of it is not for this one. */
export async function changedFor(root, file, code) {
  const rev = revOf(code)
  for (const until = Date.now() + LATE; ; await new Promise((done) => setTimeout(done, 20))) {
    const changed = changedIn(root, file)
    // The code may have read the drafts already.
    if (!changed || changed.rev === rev || changed.code === code) return changed
    if (Date.now() > until) return null
  }
}

const filesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name)) : [])

/** The folder with these files. Only one server writes there, and what an earlier one has left goes with the first look. */
export class Copies {
  constructor(root) {
    this.root = root
    /** What is there, by the name from the project. */
    this.there = new Map()
    for (const file of [CHANGED, ADDED].flatMap((dir) => filesIn(path.join(root, dir)))) this.there.set(path.relative(root, file).split(path.sep).join('/'), null)
  }

  /**
   * Makes the folder hold these files and no others.
   * @param {Map<string, string | Buffer>} wanted
   */
  keep(wanted) {
    // What is asked for has to be there before anybody asks.
    for (const name of [...wanted.keys()].sort((a, b) => b.startsWith(ADDED) - a.startsWith(ADDED))) this.put(name, wanted.get(name))
    // And a page that still has the old code may ask once more for what is not needed any longer. It goes the next time.
    for (const name of [...this.there.keys()]) {
      if (wanted.has(name)) this.leaving.delete(name)
      else if (name.startsWith(CHANGED) && this.there.get(name) !== null) this.put(name, NOTHING)
      else if (this.there.get(name) !== null && !this.leaving.has(name)) this.leaving.add(name)
      else {
        fs.rmSync(path.join(this.root, name), { force: true })
        this.there.delete(name)
        this.leaving.delete(name)
      }
    }
  }

  leaving = new Set()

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
  }
}
