// A session is a named set of drafts with a branch of its own. It outlives the dev server.
import fs from 'node:fs'
import path from 'node:path'
import { EditError } from './render.js'
import { slug } from './slug.js'
import { adopt } from './tasks.js'

/** Letters of a name that a list still has room for. */
const LONG = 60

export class Sessions {
  constructor(root) {
    this.dir = path.join(root, '.tasweer')
    this.file = path.join(this.dir, 'sessions.json')
    this.list = []
    this.current = null
    /** Where the page takes its data from, for this developer only. */
    this.data = { url: null, writes: false }
    /** Checks this developer does not want before sending. */
    this.off = []
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this.data = { ...this.data, ...saved.data }
      this.off = saved.off ?? []
      // Drafts made before version 0.3 are addressed differently and cannot be replayed.
      this.list = saved.list.map((s) => ({ past: [], future: [], ...s, edits: s.edits.filter((e) => e.uid), tasks: (s.tasks ?? []).map(adopt) }))
      this.current = this.list.find((s) => s.id === saved.current) ?? null
    } catch {}
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true })
    // The folder ignores itself, so drafts never end up in the developer's commits.
    fs.writeFileSync(path.join(this.dir, '.gitignore'), '*\n')
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify({ current: this.current?.id ?? null, data: this.data, off: this.off, list: this.list }, null, 1))
    fs.renameSync(`${this.file}.tmp`, this.file)
  }

  /** Without a name it is called by the day, so nobody has to think of one. */
  create(name) {
    const day = `Правки ${new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long' })}`
    let title = name?.trim() || day
    for (let n = 2; !name?.trim() && this.list.some((s) => s.name === title); n++) title = `${day}, ${n}`
    const base = slug(title)
    let id = base
    for (let n = 2; this.list.some((s) => s.id === id || s.branch === `tasweer/${id}`); n++) id = `${base}-${n}`
    const now = new Date().toISOString()
    this.current = { id, name: title, auto: !name?.trim(), branch: `tasweer/${id}`, created: now, updated: now, edits: [], sources: {}, past: [], future: [], tasks: [], saved: null, applied: 0 }
    this.list.unshift(this.current)
    return this.current
  }

  find(id) {
    const found = this.list.find((s) => s.id === id)
    if (!found) throw new EditError('Набор правок не найден.')
    return found
  }

  open(id) {
    return (this.current = this.find(id))
  }

  /** A set that nobody has named is called by the first thing that was done in it. */
  entitle(text) {
    const words = text?.replace(/\s+/g, ' ').trim()
    if (!this.current?.auto || !words) return
    this.rename(this.current.id, words.length > LONG ? `${words.slice(0, LONG).replace(/\s+\S*$/, '')}…` : words)
    this.current.auto = true
  }

  /** The branch follows the name until something has been committed to it. */
  rename(id, name) {
    const session = this.find(id)
    if (!name?.trim()) throw new EditError('Назовите набор правок.')
    session.name = name.trim()
    session.auto = false
    if (session.saved) return
    const base = `tasweer/${slug(session.name)}`
    session.branch = base
    for (let n = 2; this.list.some((s) => s !== session && s.branch === session.branch); n++) session.branch = `${base}-${n}`
  }

  remove(id) {
    this.list = this.list.filter((s) => s.id !== id)
    if (this.current?.id === id) this.current = null
  }

  /** What the UI shows in lists. */
  summary() {
    return this.list.map((session) => {
      const { id, name, branch, updated, edits, saved, sent, tasks } = session
      return {
        id, name, branch, updated, edits: new Set(edits.flatMap((e) => (e.quiet ? [] : e.type === 'locale' ? [e.space, ...e.path].join() : e.uid))).size, commit: saved?.commit ?? null, status: statusOf(session),
        tasks: tasks.filter((t) => t.status !== 'done').length, working: tasks.some((t) => ['running', 'waiting'].includes(t.status)),
        sent: sent ? { branch: sent.branch, target: sent.target, title: sent.title, url: sent.url, made: sent.made, at: sent.at, merged: Boolean(sent.merged), task: Boolean(sent.task), needs: sent.needs ?? null, held: Object.keys(sent.marks).length } : null,
      }
    })
  }
}

/** The edits that steps of the history have put into files. */
export const writtenIn = (past = []) => past.flatMap(({ edits, files, said }) => (said ? edits.filter((e) => files[e.file]) : []))

export const fingerprint = (edits) => JSON.stringify(edits.map(({ rev, uid, v, ...e }) => e))

/** Whether the open request has what the set has: nothing has been edited since then, and nothing given up. An update may have put the edits into other places. */
function isThere({ edits, sent, past }) {
  const written = writtenIn(past)
  const isSent = (e) => sent.marks[e.uid] === (e.v ?? 0)
  // What was written into the files after the sending has not gone with it.
  if (!written.every(isSent)) return false
  if (sent.edits === fingerprint(edits)) return true
  const left = new Set([...edits, ...written].map((e) => e.uid))
  return edits.every(isSent) && (sent.merged || sent.taken || Object.keys(sent.marks).every((uid) => left.has(uid)))
}

function statusOf({ edits, saved, sent, applied, past }) {
  if (sent && isThere({ edits, sent, past }) && (edits.length || Object.keys(sent.marks).length)) return sent.merged ? 'merged' : 'sent'
  if (edits.length) return saved?.edits === fingerprint(edits) ? 'saved' : 'draft'
  return applied ? 'applied' : 'empty'
}
