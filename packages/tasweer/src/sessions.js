// A session is a named set of drafts with a branch of its own. It outlives the dev server.
import fs from 'node:fs'
import path from 'node:path'
import { EditError } from './render.js'

const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }

export const slug = (name) =>
  [...name.toLowerCase()].map((c) => LATIN[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'session'

export class Sessions {
  constructor(root) {
    this.dir = path.join(root, '.tasweer')
    this.file = path.join(this.dir, 'sessions.json')
    this.list = []
    this.current = null
    /** Where the page takes its data from, for this developer only. */
    this.data = { url: null, writes: false }
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this.data = { ...this.data, ...saved.data }
      // Drafts made before version 0.3 are addressed differently and cannot be replayed.
      this.list = saved.list.map((s) => ({ past: [], future: [], ...s, edits: s.edits.filter((e) => e.uid), tasks: (s.tasks ?? []).map((t) => (['running', 'waiting'].includes(t.status) ? { ...t, status: 'failed', step: '', answer: 'Прервано: Tasweer был закрыт.' } : t)) }))
      this.current = this.list.find((s) => s.id === saved.current) ?? null
    } catch {}
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true })
    // The folder ignores itself, so drafts never end up in the developer's commits.
    fs.writeFileSync(path.join(this.dir, '.gitignore'), '*\n')
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify({ current: this.current?.id ?? null, data: this.data, list: this.list }, null, 1))
    fs.renameSync(`${this.file}.tmp`, this.file)
  }

  /** Without a name it is called by the day, so nobody has to think of one. */
  create(name) {
    const title = name?.trim() || `Правки ${new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long' })}`
    const base = slug(title)
    let id = base
    for (let n = 2; this.list.some((s) => s.id === id || s.branch === `tasweer/${id}`); n++) id = `${base}-${n}`
    const now = new Date().toISOString()
    this.current = { id, name: title, branch: `tasweer/${id}`, created: now, updated: now, edits: [], sources: {}, past: [], future: [], tasks: [], saved: null, applied: 0 }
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

  /** The branch follows the name until something has been committed to it. */
  rename(id, name) {
    const session = this.find(id)
    if (!name?.trim()) throw new EditError('Назовите набор правок.')
    session.name = name.trim()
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
    return this.list.map(({ id, name, branch, updated, edits, saved, applied, tasks }) => ({
      id, name, branch, updated, edits: edits.length, tasks: tasks.filter((t) => t.status !== 'done').length, working: tasks.some((t) => ['running', 'waiting'].includes(t.status)), commit: saved?.commit ?? null,
      status: edits.length && fingerprint(edits) !== saved?.edits ? 'draft' : saved && edits.length ? 'saved' : applied ? 'applied' : 'empty',
    }))
  }
}

export const fingerprint = (edits) => JSON.stringify(edits.map(({ rev, uid, ...e }) => e))
