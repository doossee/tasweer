// The way of the edits to the people who look at them: a branch from the newest code, the checks of
// the project, a push and a request to merge. All of it goes on in a copy of the repository beside
// the developer's folder (a git worktree), so nothing in that folder changes.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { called } from './called.js'
import { checksOf, isCommand, makerOf, managerOf, run, tail } from './checks.js'
import { ask, dataOf } from './claude.js'
import { whyNot } from './refusal.js'
import { slug } from './slug.js'
import { isPicture } from './sources.js'

const TYPED = /^(\w+)(?:\(([^)]+)\))?!?: /
/** Where the results of the checks go in the description. */
const RESULTS = '{{checks}}'
const TEMPLATE = /^(default|(pull|merge)_request_template)\.md$/i
const FOLDER = 'tasweer-send-'
/** Folders in a project of Flutter where its tools keep things for themselves, copies of packages among them. */
const DART_TOOLS = /(^|\/)(build|\.[^/]+)\//
/** Hooks of the project are for the person's commit and push, not for what is done here to prepare them. */
const QUIET = ['-c', `core.hooksPath=${os.devNull}`]

class Stopped extends Error {}

const readText = (file) => {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return null
  const content = fs.readFileSync(file)
  return content.includes(0) ? null : content.toString()
}
const put = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}
/** The words of a file, or null when it is a picture or the like. */
const wordsOf = (bytes) => (bytes.includes(0) ? null : bytes.toString())
const isSame = (a, b) => (a && b ? a.equals(b) : (a ?? null) === (b ?? null))
const names = (list) => list.split('\0').filter(Boolean)
const most = (words) => [...new Set(words)].sort((a, b) => words.filter((w) => w === b).length - words.filter((w) => w === a).length)[0]
/** What went wrong, for the person. */
const why = (error) => (error.stderr ? `Git остановился с ошибкой. Попробуйте ещё раз.\n${error.stderr}` : error.message).trim()
/** What a tool said, without the numbers that differ from run to run. */
const said = (log) => new Set(log.split('\n').map((l) => l.replace(/\d+/g, '#').trim()).filter(Boolean))

/** Something may still be writing there. What cannot be removed now is swept at the next start. */
const remove = (dir) => {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  } catch {}
}
const copies = new Map()
function drop(dir, top) {
  try {
    execFileSync('git', ['worktree', 'remove', '--force', '--force', dir], { cwd: top, stdio: 'ignore' })
  } catch {}
  remove(path.dirname(dir))
  if (!fs.existsSync(path.dirname(dir))) copies.delete(dir)
}
process.on('exit', () => copies.forEach((top, dir) => drop(dir, top)))

/** Copies that were left because Tasweer did not get to close as usual. */
export async function sweepCopies(repo) {
  const tmp = fs.realpathSync(os.tmpdir())
  for (const name of fs.readdirSync(tmp).filter((n) => n.startsWith(FOLDER))) {
    try {
      process.kill(Number(name.slice(FOLDER.length).split('-')[0]), 0)
    } catch (error) {
      if (error.code === 'ESRCH') remove(path.join(tmp, name))
    }
  }
  // Only what was made here: a worktree of the person's own may be on a disk that is not connected right now.
  const listed = await repo.call(['worktree', 'list', '--porcelain']).catch(() => '')
  for (const [, dir] of listed.matchAll(/^worktree (.*)$/gm)) {
    if (path.basename(path.dirname(dir)).startsWith(FOLDER) && !fs.existsSync(dir)) await repo.call(['worktree', 'remove', '--force', '--force', dir]).catch(() => {})
  }
}

/**
 * Packages are linked one by one: what tools keep beside them, such as .vite and .cache, stays
 * apart, and packages of this very repository lead into the copy.
 */
function linkPackages(top, copy, folder) {
  const [from, to] = [top, copy].map((dir) => path.join(dir, folder, 'node_modules'))
  if (!fs.existsSync(from) || fs.existsSync(to)) return
  const link = (name) => {
    try {
      const real = path.relative(top, fs.realpathSync(path.join(from, name)))
      const own = !real.startsWith('..') && !real.split(path.sep).includes('node_modules')
      fs.symlinkSync(own ? path.join(copy, real) : path.join(from, name), path.join(to, name))
    } catch {} // It leads nowhere in the folder either.
  }
  fs.mkdirSync(to, { recursive: true })
  for (const name of fs.readdirSync(from)) {
    // No package has such a name. SvelteKit keeps there what it makes of the code, and through a link the copy would write that into the folder itself.
    if (name.startsWith('$')) {
      fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true })
      continue
    }
    if (name.startsWith('@')) {
      fs.mkdirSync(path.join(to, name))
      for (const inner of fs.readdirSync(path.join(from, name))) link(path.join(name, inner))
    } else if (!name.startsWith('.') || name === '.bin' || name === '.pnpm') link(name)
  }
}

/** Where a server shows a repository, by the address git uses. */
export function pageOf(url) {
  const [, host, rest] = url.match(/^(?:https?:\/\/(?:[^@/]*@)?|ssh:\/\/(?:[^@/]*@)?|[^@/:]+@)([\w-]+(?:\.[\w-]+)+)(?::\d+)?[:/](.+?)(?:\.git)?\/?$/) ?? []
  return host ? { page: `https://${host}/${rest}`, kind: /gitlab/.test(host) ? 'gitlab' : host === 'github.com' ? 'github' : null } : null
}

const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const TEXT = { type: 'string' }
const DESCRIBED = shape({ branch: TEXT, title: TEXT, description: TEXT })
const REVIEWED = shape({ findings: { type: 'array', items: shape({ file: TEXT, line: { type: 'integer' }, serious: { type: 'boolean' }, text: TEXT }) } })
/** Here Claude only looks. */
const LOOKING = { tools: ['Read', 'Glob', 'Grep'], flags: [['--no-session-persistence'], ['--disallowedTools', 'Read(**/.env)', 'Read(**/.env.*)']] }

/**
 * @typedef {{ id: string, label: string, command?: string, folder?: string, status: 'waiting' | 'running' | 'ok' | 'failed' | 'off', seconds?: number, note?: string, old?: boolean }} Step
 *   `old`: it fails without the edits too, so they are not to blame
 * @typedef {{ branch: string, server: string, target: string, task: boolean, base: string, commit: string, tip: string, disk: string | null, title: string, url: string | null, made: boolean, at: string, merged?: boolean, taken?: boolean }} Sent
 *   `base` and `commit` hold the edits between them, `tip` is what was pushed: others may work in the branch too. `task`: it is the branch that the person works in. `disk`: the files as they were in the folder, when they had something that is in no commit. `made`: the request to merge is open. `taken`: the folder has got the edits with the code
 */
export class Delivery {
  /**
   * @param {{
   *   repo: ReturnType<typeof import('./git.js').git>,
   *   session: { id: string, name: string, sent?: Sent },
   *   checks?: (string | object)[],
   *   src?: string,
   *   platform?: string,
   *   tools?: string[],
   *   off: string[],
   *   requests: string[],
   *   files: { file: string, mine: string | Buffer | null, base: string | Buffer | null, head: string | Buffer | null, disk?: string | Buffer | null, mixed?: boolean }[],
   *   waiting?: string[],
   *   typed?: { branch?: string, title?: string, body?: string },
   *   changed(): void,
   *   heard(step: string, line: string): void,
   *   ready(): void,
   *   same?(): void,
   * }} host `tools` are folders with programs of the project, for its checks. `files` are the edits: `mine` is what they come to, for a picture its bytes or null when it goes, `base` is what they were made on, `head` the last commit, `disk` the folder. `mixed` files hold changes of the person's own too. `waiting`: files with edits that have no place in the code of today. `requests`: what the person asked Claude for. `same`: the open request has it all already. `typed`: words from the try before this one
   */
  constructor(host) {
    this.host = host
    this.env = host.tools?.length ? { PATH: [...host.tools, process.env.PATH].join(path.delimiter) } : {}
    /** Tells one try from another. */
    this.key = randomUUID()
    /** @type {'preparing' | 'ready' | 'sending' | 'sent' | 'same' | 'failed' | 'stopped'} */
    this.status = 'preparing'
    /** @type {Step[]} */
    this.steps = [{ id: 'copy', label: 'Правки на свежем коде', status: 'running' }]
    this.logs = new Map()
    /** @type {{ file: string, line: number | null, serious: boolean, text: string }[]} */
    this.findings = []
    /** What the person has typed stays as it is, whatever Claude comes up with, and goes over to the next try. */
    this.typed = { ...host.typed }
    /** The words of the request. */
    this.words = { branch: '', title: '', body: '', ...this.typed }
    this.problem = ''
    /** What a hook of the project has not let through. @type {'title' | 'push' | null} */
    this.refused = null
    /** Files where the code on the server is another one by now. */
    this.clash = []
    /** The branch to open where the person can say what stays, when it is not the one that the folder is on. */
    this.elsewhere = null
    /** Files that also hold changes of the person's own, which had to come along. */
    this.mixed = host.files.filter((f) => f.mixed).map((f) => f.file)
    /** What the files of an open request would be without the work of others in it. */
    this.wanted = []
    /** It has had to get what is new in the code that it is for. */
    this.renewed = false
    /** Commits of the person's own that are not on the server yet. */
    this.extra = 0
    /** The branch of a task has something that it does not have on the server, if only the newest code of others. */
    this.ahead = false
    /** The branch that the folder is on. */
    this.here = null
    /** The last commit that the branch had on the server when the edits were laid. */
    this.known = null
    this.control = new AbortController()
  }

  get stopped() {
    return this.control.signal.aborted
  }

  /** Nothing stands in the way: what fails without the edits too does not count. */
  get passed() {
    return this.steps.every((s) => s.status !== 'failed' || s.old)
  }

  /** There is a new commit to name, or a new request. */
  get named() {
    return this.files?.length > 0 || !this.known
  }

  step(id) {
    return this.steps.find((s) => s.id === id)
  }

  set(id, news) {
    Object.assign(this.step(id), news)
    if (!this.stopped) this.host.changed()
  }

  /** git in the copy. */
  async git(args, options) {
    const out = await this.host.repo.call(args, { cwd: this.dir, ...options })
    if (this.stopped) throw new Stopped()
    return out
  }

  /** A command of the project in the copy, with its output shown as it comes. */
  async run(id, command, folder = '.', signal = this.control.signal, env) {
    const { repo } = this.host
    const stash = async () => (await repo.call(['stash', 'list', '--format=%H %gs'])).split('\n').filter(Boolean)
    const kept = this.step(id)?.command ? [] : await stash()
    const done = await run(command, { cwd: path.join(this.dir, folder), signal, env: { ...this.env, ...env }, onLine: (line) => this.host.heard(id, line) })
    // The stash is one for the folder and its copies, and a hook that puts its own things there may take out the person's. What goes during a check the person has taken out.
    const left = kept.length ? await stash() : []
    for (const entry of kept.filter((e) => !left.includes(e)).reverse()) {
      const [, commit, words] = entry.match(/^(\S+) (.*)$/)
      await repo.call(['stash', 'store', '--message', words, commit])
    }
    if (this.stopped) throw new Stopped()
    return done
  }

  async start() {
    try {
      await this.plan()
      if (!(await this.copy())) {
        this.status = 'same'
        this.drop()
        return this.host.same?.()
      }
      await this.commit()
      this.set('copy', { status: 'ok' })
      this.find()
    } catch (error) {
      if (this.stopped) return this.drop()
      return this.fail(error)
    }
    await this.work()
  }

  /** From here it goes only from the start. */
  fail(error) {
    this.problem = why(error)
    this.status = 'failed'
    for (const step of this.steps) if (step.status === 'running') step.status = 'failed'
    this.control.abort()
    this.drop()
    this.host.changed()
  }

  stop() {
    this.control.abort()
    this.status = 'stopped'
    this.drop()
  }

  /** Whatever was stopped may go on writing for a moment, so it is done once more when all of that has ended. */
  drop() {
    if (this.dir) drop(this.dir, this.top)
  }

  /** The last commit of a branch as the server has it right now, or null when there is no such branch. */
  async newest(branch) {
    const { repo } = this.host
    const answer = await repo.call(['ls-remote', '--exit-code', '--heads', this.server, `refs/heads/${branch}`], { env: await repo.unattended(), timeout: 30_000 }).catch((error) => {
      if (error.code === 2) return ''
      const said = error.stderr ?? ''
      throw new Error(`${whyNot(error.killed ? 'timeout' : said) ?? 'Сервер не отвечает или не пускает. Проверьте связь и попробуйте ещё раз.'}\n${tail(said, 4, 600)}`.trim())
    })
    return answer.split('\t')[0] || null
  }

  /** The same with all its commits here. While the server is away, the branch is what it was last. */
  async bring(branch) {
    const { repo } = this.host
    const at = `refs/remotes/${this.server}/${branch}`
    try {
      const tip = await this.newest(branch)
      // A clone of one branch does not get the others by itself.
      if (tip && tip !== (await repo.ref(at))) await repo.call(['fetch', '--quiet', '--no-recurse-submodules', this.server, `+refs/heads/${branch}:${at}`], { env: await repo.unattended(), timeout: 60_000 })
      return tip
    } catch {
      return repo.ref(at)
    }
  }

  async count(...commits) {
    return Number(await this.host.repo.call(['rev-list', '--count', ...commits]))
  }

  /** Decides where the edits go: a branch of their own that starts from a lasting one, or the branch of a task the folder is on. */
  async plan() {
    const { repo, session } = this.host
    await repo.idle()
    await repo.fetch().catch(() => this.set('copy', { note: 'Сервер не отвечает, беру код, полученный раньше' }))
    const { branch, upstream } = await repo.status()
    this.server = await repo.serverOf(upstream)
    if (!this.server) throw new Error('У репозитория нет сервера, отправлять некуда.')
    this.place = pageOf(await repo.call(['remote', 'get-url', '--push', this.server]))
    const head = await repo.ref('HEAD')
    if (!head) throw new Error('В репозитории ещё нет ни одного коммита.')
    const there = (name) => repo.ref(`refs/remotes/${this.server}/${name}`)
    const { lasting, isTask, base } = await repo.standing(branch, this.server)
    const { sent } = session
    const last = sent && !sent.merged ? await this.bring(sent.branch) : null
    this.here = branch
    const open = last && !(await repo.holds(`refs/remotes/${this.server}/${sent.target}`, sent)) ? sent : null
    if (isTask) {
      // Its place on the server has the same name, whatever it follows: a branch made from develop follows develop at first.
      const extra = await this.count('--no-merges', 'HEAD', '--not', `--remotes=${this.server}`)
      const known = await this.bring(branch)
      Object.assign(this, { task: branch, from: head, join: known, known, extra, open: open?.branch === branch ? open : null })
      // It may have got the newest code of others, which the server does not know of.
      this.ahead = Boolean(known) && !(await repo.isIn(head, known))
      this.target = this.open?.target ?? base
      this.words.branch = branch
    } else if (open) {
      // Sent already and not taken yet: new edits join the same request. Those that the folder has got stay in it as they are.
      Object.assign(this, { open, joined: !open.taken, target: open.target, from: last, known: last })
      this.words.branch = open.branch
    } else {
      this.target = branch && (await there(branch)) ? branch : lasting[0]
      const join = await there(this.target)
      if (join) Object.assign(this, { from: head, join, extra: await this.count('--no-merges', `${join}..HEAD`) })
    }
    if (!this.target) throw new Error('На сервере нет ветки, в которую можно предложить правки.')
  }

  /** @returns whether there is anything to send */
  async copy() {
    const { repo, files } = this.host
    const { top, prefix } = await repo.place()
    // Of an open request all may be taken back.
    if (!files.length && !this.extra && !this.ahead && !this.joined) throw new Error('Отправлять пока нечего.')
    if (this.stopped) throw new Stopped()
    Object.assign(this, { top, prefix, folder: prefix.replace(/\/$/, '') || '.' })
    // Some tools show the name of the folder, so it is the usual one.
    this.dir = path.join(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), `${FOLDER}${process.pid}-`)), path.basename(top))
    copies.set(this.dir, top)
    await this.git([...QUIET, 'worktree', 'add', '--quiet', '--detach', this.dir, this.from], { cwd: top })
    if (this.join) {
      await this.git([...QUIET, 'merge', '--quiet', '--ff', '--no-edit', this.join]).catch(async (error) => {
        this.clash = error instanceof Stopped ? [] : names(await this.git(['diff', '--name-only', '--diff-filter=U', '-z'], { raw: true }))
        throw this.clash.length ? new Error('Ваши коммиты не соединяются с новыми на сервере. Сначала обновите ветку.') : error
      })
    }
    this.base = await this.git(['rev-parse', 'HEAD'])
    await this.settle()
    // This is all that goes into the commit: what is brought in later is only for the checks.
    await this.git(['add', '--all', '--', this.folder])
    this.files = await this.changed('--cached', this.base)
    if (!this.files.length && !this.extra && !this.ahead && !this.renewed) {
      if (this.open) return false
      throw new Error(`Эти правки уже есть в ветке ${this.target}.`)
    }
    const sent = this.joined ? this.open : null
    this.clean = sent?.base ?? this.base
    this.hooksPath = path.posix.normalize(await this.git(['config', '--default', '', 'core.hooksPath']))
    this.commands = [...this.files, ...(sent ? await this.changed(sent.base, sent.commit) : [])].filter((f) => isCommand(f, this.host.checks) || f.startsWith(path.posix.join(this.hooksPath, '/')))
    await this.disarm()
    await this.furnish()
    if (this.commands.length) this.set('copy', { note: `Правки меняют команды или настройки проекта: ${[...new Set(this.commands.map((f) => this.own(f)))].join(', ')}. Проверки идут с прежними, а хуки при коммите не запускаются.` })
    return true
  }

  /** Files that differ, by their paths from the top. */
  async changed(...range) {
    return names(await this.git(['diff', '--name-only', '--no-renames', '-z', ...range], { raw: true }))
  }

  /** Lays the edits. An open request may not go together any more with the code that it is for, and then it gets what is new there first. */
  async settle() {
    const { repo } = this.host
    const { open, base, extra, mixed } = this
    let isClean = true
    const lay = async (news) => {
      Object.assign(this, { open, base, extra, clash: [], mixed: [...mixed], wanted: [] })
      if (!isClean) {
        await this.git(['add', '--all'])
        await this.git([...QUIET, 'reset', '--quiet', '--hard', base])
      }
      isClean = false
      if (!news || (await this.renew(news))) await this.lay(this.host.files)
      this.mixed = [...new Set(this.mixed)]
      return !this.clash.length
    }
    const news = open && !this.task ? await this.newsFor(open) : []
    const isLaid = await lay()
    if (isLaid && (!news.length || (await this.goesInto(news[0])))) return
    for (const commit of news) if (await lay(commit)) return void (this.renewed = this.base !== base)
    // The colleagues may look at it all the same.
    if (isLaid) return void (await lay())
    throw new Error(await this.obstacle(open && news[0]))
  }

  /** Why the edits cannot be laid, and what the person can do about it. */
  async obstacle(news) {
    const { host, open, target, clash } = this
    const both = 'В этих файлах вы и коллеги изменили одно и то же.'
    if (clash.some((file) => host.waiting?.includes(file))) return 'В этих файлах правки ждут вашего решения: код на их месте уже другой. Решите, что оставить, и отправьте ещё раз.'
    if (!news || !(await host.repo.isIn(news, 'HEAD'))) {
      if (!open || this.task || this.here === target) return `${both} Обновите ветку: по дороге можно будет выбрать, что оставить.`
      this.elsewhere = target
      return `${both} Откройте ветку ${target}, для которой эти правки: там можно будет выбрать, что оставить.`
    }
    this.elsewhere = open.branch
    return `${both} Они поправили это в самом запросе. Откройте его ветку ${open.branch}: там можно выбрать, что оставить, и отправить ещё раз.`
  }

  /** What an open request may be brought up to: the newest code that it is for, and if that is not enough, the person's own commits over it. */
  async newsFor({ target }) {
    const { repo } = this.host
    const [fresh, head] = await Promise.all([repo.ref(`refs/remotes/${this.server}/${target}`), repo.ref('HEAD')])
    if (!fresh) return []
    const hasOwn = this.joined && this.here === target && head !== fresh && (await repo.isIn(fresh, head))
    return hasOwn ? [fresh, head] : [fresh]
  }

  /** Whether a server can merge what lies in the copy now. An old git does not tell. */
  async goesInto(target) {
    const { repo } = this.host
    if (await repo.isIn(target, this.base)) return true
    await this.git(['add', '--all', '--', this.folder])
    const commit = await this.git(['commit-tree', await this.git(['write-tree']), '-p', this.base, '-m', 'Tasweer'])
    return repo.goTogether(commit, target).catch(() => true)
  }

  /**
   * What is new goes into the request, as if somebody had merged it there by hand. What both have changed becomes what the person has there by now: they have seen the new code.
   * From then on it is as if the edits had been sent over that code.
   * @returns whether that has worked out. Otherwise `clash` tells where it has not
   */
  async renew(news) {
    const { repo, files, waiting = [] } = this.host
    const { open, base: last, prefix } = this
    const called = await repo.renames(open.base, news)
    const was = new Map([...called].map(([old, file]) => [file, old]))
    const at = (commit, file) => repo.bytes(commit, file, '')
    const before = async (commit, file) => (await at(commit, file)) ?? (was.has(file) ? at(commit, was.get(file)) : null)
    /** What was sent, as it is over the new code. */
    const sent = new Map()
    if (!(await repo.isIn(news, last))) {
      const failed = await this.git([...QUIET, '-c', 'merge.directoryRenames=false', 'merge', '--quiet', '--no-ff', '--no-commit', news]).then(() => null, (error) => error)
      const apart = await this.changed('--diff-filter=U')
      if (failed && !apart.length) throw failed
      // Commits of the person's own that went along with the edits may be what does not fit there, and the new code alone does not tell what they have become.
      const isBlind = apart.length > 0 && (!this.joined || (news !== (await repo.ref('HEAD')) && (await this.count('--no-merges', open.base, '--not', news)) > 0))
      for (const file of apart) {
        const edit = files.find((f) => prefix + f.file === file)
        const theirs = await at(news, file)
        const mine = isBlind || (!edit && waiting.includes(this.own(file))) ? undefined : edit ? await this.asWanted(theirs, edit) : theirs
        const next = mine === undefined ? undefined : await this.withMore(mine, await before(open.commit, file), await before(last, file))
        if (next === undefined) this.clash.push(this.own(file))
        else {
          sent.set(file, mine)
          next === null ? fs.rmSync(path.join(this.dir, file), { force: true }) : put(path.join(this.dir, file), next)
        }
      }
      if (this.clash.length) return false
      if (apart.length) await this.git(['add', '--all', '--', ...apart])
      await this.git([...QUIET, 'commit', '--quiet', '--no-verify', '-m', `Merge branch '${this.target}' into ${open.branch}`])
      this.base = await this.git(['rev-parse', 'HEAD'])
      this.extra = await this.count('--no-merges', news, '--not', `--remotes=${this.server}`)
    }
    if (!this.joined) return true
    for (const old of await this.changed(open.base, open.commit)) {
      const file = called.get(old) ?? old
      if (sent.has(file)) continue
      const next = await this.withMore(...(await Promise.all([at(open.commit, old), at(open.base, old), at(news, file)])))
      if (next !== undefined) sent.set(file, next)
    }
    this.open = { ...open, base: news, commit: await repo.commitOver(news, [...sent].map(([file, content]) => ({ file, content })), open.title, '') }
    return true
  }

  /** An edited file over another version of it. Undefined when it does not lie there. */
  async asWanted(theirs, { file, ...texts }) {
    if (typeof texts.mine !== 'string') return isSame(theirs, texts.head) || isSame(theirs, texts.mine) ? texts.mine : undefined
    const next = await this.over(theirs === null ? null : wordsOf(theirs), texts, file)
    return next === null ? undefined : Buffer.from(next)
  }

  /** A file with all that others have added to an older version of it. Undefined when they do not go together. */
  async withMore(mine, was, now) {
    if (isSame(now, was) || isSame(now, mine)) return mine
    const texts = [mine, was, now].map((bytes) => bytes && wordsOf(bytes))
    const next = texts.includes(null) ? null : await this.host.repo.merge(...texts)
    return next === null ? undefined : Buffer.from(next)
  }

  /** Claude may have written the edits, and commands of its own are not run: they stay as they are without the edits. */
  async disarm() {
    if (!this.commands.length) return
    const found = names(await this.git(['ls-files', '-z', `--with-tree=${this.clean}`, '--', ...this.commands], { raw: true }))
    if (found.length) await this.git([...QUIET, 'restore', `--source=${this.clean}`, '--worktree', '--', ...found])
  }

  /** Puts the edits over the newest code, and only them: other changes in the same files stay in the folder. */
  async lay(files) {
    const { repo } = this.host
    const open = this.joined ? this.open : null
    for (const { file, ...texts } of files) {
      const full = path.join(this.dir, this.prefix, file)
      if (typeof texts.mine !== 'string') {
        await this.layPicture(file, full, texts, open)
        continue
      }
      const now = readText(full)
      let next
      if (open) {
        // What was sent before is there, perhaps with somebody's additions.
        const wanted = await this.over(await repo.at(open.base, file), texts, file)
        if (wanted !== null) this.wanted.push({ file, content: wanted })
        const sent = await repo.at(open.commit, file)
        next = wanted === null || (now !== wanted && (now === null) !== (sent === null)) ? null : now === null ? wanted : await repo.merge(wanted, sent, now)
      } else next = await this.over(now, texts, file)
      if (next === null) this.clash.push(file)
      else if (next !== now) put(full, next)
    }
    if (open) await this.takeBack(open, [...files.map((f) => f.file), ...(this.host.waiting ?? [])])
  }

  /** A picture goes as it is: there is nothing in it to put together. It takes the place of the one that the person has seen, or of the one that came from here before. Without anything in it that one is taken away. */
  async layPicture(file, full, { mine, head }, open) {
    if (open) this.wanted.push({ file, content: mine })
    const now = fs.existsSync(full) ? fs.readFileSync(full) : null
    if (isSame(now, mine)) return
    if (now ? head?.equals(now) || (open && (await this.isAsSent(open, file, full))) : !head) mine ? put(full, mine) : fs.rmSync(full)
    else this.clash.push(file)
  }

  /** Whether nobody has touched a file since it was sent. */
  async isAsSent(open, file, full) {
    const { repo } = this.host
    const sent = await repo.ref(`${open.commit}:${this.prefix}${file}`)
    return Boolean(sent) && sent === (await repo.call(['hash-object', '--no-filters', '--', full]))
  }

  /** The edits over some version of a file. Where they touch changes of the person's own, those come along. */
  async over(text, { mine, base, head }, file) {
    const { repo } = this.host
    if (text === null) {
      // Deleted by others in the meantime, or a new one of the person's own.
      if (head !== null) return null
      if (base !== null) this.mixed.push(file)
      return mine
    }
    if (base === null) return text === mine ? mine : null
    const alone = await repo.merge(mine, base, text)
    if (alone !== null || head === null || head === base) return alone
    const together = await repo.merge(mine, head, text)
    if (together !== null) this.mixed.push(file)
    return together
  }

  /** Files that were sent and have no edits any more go back to what they were. */
  async takeBack(open, files) {
    const { repo } = this.host
    const { base, commit } = open
    const sent = names(await repo.call(['diff', '--name-only', '--no-renames', '-z', '--relative', base, commit], { raw: true }))
    for (const file of sent.filter((f) => !files.includes(f))) {
      // In a commit of the person's own by now: it is not an edit any more, but it is not given up either.
      if (await repo.holds('HEAD', open, [this.prefix + file])) continue
      const full = path.join(this.dir, this.prefix, file)
      if (isPicture(file)) {
        if (!fs.existsSync(full) || !(await this.isAsSent(open, file, full))) continue
        const was = await repo.bytes(base, file)
        was ? put(full, was) : fs.rmSync(full)
        continue
      }
      const [was, then, now] = [await repo.at(base, file), await repo.at(commit, file), readText(full)]
      if (now === null || then === null) continue
      if (was === null) now === then ? fs.rmSync(full) : this.clash.push(file)
      else {
        const next = await repo.merge(was, then, now)
        next === null ? this.clash.push(file) : put(full, next)
      }
    }
  }

  /** What the checks need and git does not keep: packages, generated code, files the project lists for its copies. */
  async furnish() {
    const { top, dir } = this
    const list = async (...args) => names(await this.git(['ls-files', '-z', ...args], { cwd: top, raw: true })).filter((f) => !f.includes('node_modules/'))
    const { src = 'src' } = this.host
    // Where the code has no one folder, what is made of it lies in those that git knows.
    const folders = src === 'src' ? [src] : [...new Set((await list('--', this.folder)).map((f) => f.slice(this.prefix.length).match(/^([^./][^/]*)\//)?.[1]).filter(Boolean))]
    // Packages of Dart next to an app may have generated code too, and what its tools keep for themselves is not that.
    const isFlutter = fs.existsSync(path.join(top, this.folder, 'pubspec.yaml'))
    const places = isFlutter ? [':(glob)**/lib/**/*.dart'] : [...folders.map((name) => this.prefix + name), `:(glob)${this.prefix}*.d.ts`]
    const ignored = (await list('--others', '--ignored', '--exclude-standard', '--', ...places)).filter((f) => !isFlutter || !DART_TOOLS.test(f))
    // The same list that Claude Code goes by when it makes a worktree.
    const wanted = fs.existsSync(path.join(top, '.worktreeinclude')) ? await list('--others', '--ignored', '--exclude-from=.worktreeinclude') : []
    // Generated code often hides itself with a .gitignore of its own, and has to stay hidden from hooks that add everything.
    for (const file of [...ignored.filter((f) => /\.([cm]?[jt]sx?|vue|svelte|astro|json|dart|gitignore)$/.test(f)), ...wanted]) {
      const to = path.join(dir, file)
      if (fs.existsSync(to) || !fs.lstatSync(path.join(top, file), { throwIfNoEntry: false })?.isFile()) continue
      fs.mkdirSync(path.dirname(to), { recursive: true })
      fs.copyFileSync(path.join(top, file), to)
    }
    const { name, lock, folder } = managerOf(dir, this.folder)
    if (lock && readText(path.join(dir, lock)) !== readText(path.join(top, lock))) {
      this.set('copy', { note: 'Ставлю пакеты новой версии проекта' })
      const { ok } = await this.run('copy', { npm: 'npm ci --prefer-offline --no-audit --no-fund', pnpm: 'pnpm install --frozen-lockfile --prefer-offline', yarn: 'yarn install --frozen-lockfile', bun: 'bun install --frozen-lockfile' }[name], folder)
      if (!ok) fs.rmSync(path.join(dir, folder, 'node_modules'), { recursive: true, force: true })
      this.set('copy', { note: ok ? '' : 'Пакеты новой версии не поставились, проверяю с теми, что есть' })
    }
    for (const file of await list('--', 'package.json', '*/package.json')) linkPackages(top, dir, path.dirname(file))
    // Husky keeps the folder with the hooks, or what they call in it, out of git.
    const hooks = this.hooksPath
    if (hooks !== '.' && !path.isAbsolute(hooks) && !/^\.git\/|node_modules/.test(hooks) && fs.existsSync(path.join(top, hooks))) {
      fs.cpSync(path.join(top, hooks), path.join(dir, hooks), { recursive: true, force: false, filter: (from) => !this.commands.includes(path.relative(top, from)) })
    }
  }

  /** The commit is made at once, because checks look at commits. Its words may still change. */
  async commit() {
    await this.guess()
    this.tip = this.base
    const at = path.resolve(this.dir, await this.git(['rev-parse', '--git-path', 'hooks']))
    // Husky has a file there for every hook, and those of the project lie one folder up.
    const has = (name) => fs.existsSync(path.join(path.basename(at) === '_' ? path.dirname(at) : at, name))
    this.hooks = ['pre-commit', 'prepare-commit-msg', 'commit-msg'].filter(has)
    this.guarded = has('pre-push')
    const maker = this.hooks.length || checksOf(this.dir, this.folder, this.host.checks).length ? makerOf(path.join(this.dir, this.folder)) : null
    if (maker) await this.run('copy', maker, this.folder)
    if (!this.files.length) return
    let done = null
    const free = !this.commands.length
    if (this.hooks.length && free) {
      this.steps.push({ id: 'hooks', label: 'Проверки при коммите', status: 'running' })
      done = await this.write(this.words.title, true)
      this.logs.set('hooks', done.log)
      this.set('hooks', { status: done.ok ? 'ok' : 'failed' })
    }
    // What the hooks have refused is committed without them: whether it goes any further is for the person to say.
    if (!done?.ok) done = await this.write(this.words.title, !this.hooks.length && free)
    if (!done.ok) throw new Error(`Коммит не создан. ${done.log}`)
    this.tip = await this.git(['rev-parse', 'HEAD'])
    // The checks look at what goes out, not at what the hooks have left beside it.
    if (this.hooks.length) await this.checkout(this.tip)
  }

  /** `git commit` as the person would run it, or without the hooks. */
  async write(message, hooks, ...flags) {
    const file = path.join(path.dirname(this.dir), 'message')
    fs.writeFileSync(file, `${message}\n`)
    const commit = (hooked, ...rest) => this.run(this.step('hooks') ? 'hooks' : 'copy', ['git', ...(hooked ? [] : QUIET), 'commit', '--quiet', ...rest])
    const done = await commit(hooks, ...flags, '-F', file)
    // A hook that adds everything it finds would send files that nobody has seen.
    const more = done.ok && hooks && this.hooks.length ? names(await this.git(['diff', '--name-only', '--no-renames', '-z', this.base, 'HEAD'], { raw: true })).filter((f) => !this.files.includes(f)) : []
    if (!more.length) return done
    this.set('hooks', { note: `Хуки добавили и другие файлы, они не уйдут: ${more.slice(0, 5).join(', ')}${more.length > 5 ? ' и ещё' : ''}` })
    await this.git(['reset', '--quiet', this.base, '--', ...more])
    return { ...(await commit(false, '--amend', '--no-edit')), log: done.log }
  }

  async checkout(commit) {
    await this.git([...QUIET, 'checkout', '--quiet', '--detach', '--force', commit])
    await this.disarm()
  }

  /** A title and a branch in the way the repository names them. Claude has better ones in a while, if it is there. */
  async guess() {
    const { session } = this.host
    const list = async (...args) => (await this.git(args)).split('\n').filter(Boolean)
    this.subjects = await list('log', '-40', '--no-merges', '--format=%s', this.base, '--', this.folder)
    this.branches = (await list('for-each-ref', '--sort=-committerdate', '--format=%(refname)', `refs/remotes/${this.server}`)).map((r) => r.slice(`refs/remotes/${this.server}/`.length)).filter((b) => b !== 'HEAD')
    const about = [...new Set(this.files.map((f) => path.basename(/^index\.\w+$/.test(path.basename(f)) ? path.dirname(f) : f).replace(/\.\w+$/, '')))]
    const typed = this.subjects.map((s) => s.match(TYPED)).filter(Boolean)
    const russian = this.subjects.filter((s) => /[а-яё]/i.test(s)).length > this.subjects.length / 2
    const what = `${russian ? 'поправить' : 'update'} ${about.slice(0, 3).join(', ')}${about.length > 3 ? ` +${about.length - 3}` : ''}`
    const scope = most(typed.map((m) => m[2]).filter(Boolean))
    this.words.title ||= !this.files.length ? (this.subjects[0] ?? '') : typed.length > this.subjects.length * 0.4 ? `fix${scope ? `(${scope})` : ''}: ${what}` : what[0].toUpperCase() + what.slice(1)
    if (this.words.branch) return
    const kinds = this.branches.map((b) => b.match(/^(\w+)\//)?.[1])
    const kind = ['fix', 'bugfix', 'feat', 'feature'].find((k) => kinds.includes(k)) ?? 'tasweer'
    // The name that a set of edits gets by itself says nothing.
    this.words.branch = await this.free(`${kind}/${slug(/^Правки \d/.test(session.name) ? about.slice(0, 3).join(' ') : session.name)}`)
  }

  /** The same name, or the first one after it that nobody has taken. */
  async free(name) {
    let found = name
    for (let n = 2; this.branches.includes(found) || (await this.host.repo.ref(`refs/heads/${found}`)); n++) found = `${name}-${n}`
    return found
  }

  /** Everything that is to be done before sending. */
  find() {
    this.rules = ['REVIEW.md', '.github/REVIEW.md', 'docs/REVIEW.md'].find((f) => fs.existsSync(path.join(this.dir, f)))
    const about = this.files.length > 0
    this.steps.push(
      ...(about ? [{ id: 'describe', label: 'Название и описание от Claude' }] : []),
      ...checksOf(this.dir, this.folder, this.host.checks),
      ...(about && this.host.files.length ? [{ id: 'review', label: this.rules ? `Взгляд Claude по ${path.basename(this.rules)}` : 'Взгляд Claude' }] : []),
    )
    for (const step of this.steps) step.status ??= this.host.off.includes(step.id) ? 'off' : 'waiting'
  }

  /** Goes on until nothing waits. Claude looks and writes while the commands of the project run one after another. */
  async work() {
    if (this.working) return
    this.working = true
    // What was refused before is asked anew.
    Object.assign(this, { status: 'preparing', problem: '', refused: null })
    this.host.changed()
    let parts = []
    try {
      const next = (test) => this.steps.find((s) => s.status === 'waiting' && test(s))
      while (next(() => true)) {
        const commands = async () => {
          for (let step; (step = next((s) => s.command)); ) await this.check(step)
        }
        parts = [commands(), next((s) => s.id === 'describe') && this.describe(), next((s) => s.id === 'review') && this.review()]
        await Promise.all(parts)
        await this.compare()
      }
      this.status = 'ready'
      this.host.changed()
      this.host.ready()
    } catch (error) {
      if (!this.stopped) this.fail(error)
      await Promise.allSettled(parts)
      this.drop()
    } finally {
      this.working = false
    }
  }

  /** @param {Step} step */
  async check(step) {
    const from = Date.now()
    const { signal } = (step.control = new AbortController())
    this.set(step.id, { status: 'running', old: undefined, note: '' })
    const { ok, log } = await this.run(step.id, step.command, step.folder, AbortSignal.any([signal, this.control.signal]))
    this.logs.set(step.id, log)
    // It may have been switched off or asked for anew while it ran.
    if (!signal.aborted) this.set(step.id, { status: ok ? 'ok' : 'failed', seconds: Math.round((Date.now() - from) / 1000) })
  }

  /** A check may have been failing before the edits: what fails is run on the code without them. */
  async compare() {
    const failed = this.steps.filter((s) => s.command && s.status === 'failed' && s.old === undefined)
    if (!failed.length || !this.files.length) return
    await this.checkout(this.base)
    for (const step of failed) {
      this.set(step.id, { status: 'running', note: 'Смотрю, проходит ли она без ваших правок' })
      const { ok, log } = await this.run(step.id, step.command, step.folder)
      const known = said(log)
      const fresh = [...said(this.logs.get(step.id))].some((l) => !known.has(l) && (/fail|error|✗|×|✖|❌|not ok/i.test(l) || this.files.some((f) => l.includes(path.basename(f)))))
      this.set(step.id, { status: 'failed', old: !ok && !fresh, note: '' })
    }
    await this.checkout(this.tip)
  }

  /** What Claude is shown of the edits. */
  async diff() {
    const text = await this.git(['diff', '--no-color', '-U4', this.base, this.tip], { raw: true })
    return text.length > 80_000 ? `${text.slice(0, 80_000)}\n(дальше обрезано, остальное читай в файлах)` : text
  }

  /** The form of a request to merge that the repository keeps. */
  template() {
    for (const folder of ['.gitlab/merge_request_templates', '.github', 'docs', '.']) {
      const at = path.join(this.dir, folder)
      const found = fs.existsSync(at) ? fs.readdirSync(at).filter((n) => n.endsWith('.md')) : []
      const name = found.find((n) => TEMPLATE.test(n)) ?? (folder.endsWith('templates') && found.length === 1 ? found[0] : null)
      if (name) return readText(path.join(at, name))
    }
    return null
  }

  async describe() {
    this.set('describe', { status: 'running', note: '' })
    const template = this.template()
    try {
      const checks = this.steps.filter((s) => s.command && s.status !== 'off').map((s) => s.command)
      const { requests } = this.host
      const found = await this.look('describe', DESCRIBED, 240_000, [
        `Правки ${called(this.host.platform).of} уходят коллегам на проверку. Напиши к ним название ветки, название запроса на слияние (оно же текст коммита) и описание.`,
        this.open && 'Это новый коммит в запрос, который уже открыт. Название должно говорить только о нём.',
        requests.length > 0 && `О чём просил человек, который их делал:\n${requests.map((r) => `- ${r}`).join('\n')}`,
        `Последние коммиты в этой части кода:\n${this.subjects.slice(0, 20).join('\n')}`,
        `Последние ветки на сервере:\n${this.branches.slice(0, 20).join('\n')}`,
        template && `Шаблон описания:\n${template}`,
        `Правки:\n${await this.diff()}`,
        [
          'Правила:',
          '- Следуй правилам этого репозитория: язык, вид названий ветки и коммита, разделы описания. Они в CLAUDE.md, CONTRIBUTING.md и в файлах, на которые те ссылаются. Чего там нет, делай как в последних коммитах и ветках.',
          '- Имя ветки короткое, латиницей, о смысле правок.',
          `- В описании расскажи простыми словами, что изменится для человека ${called(this.host.platform).at} и зачем. Коротко. Только то, что видно из правок и просьб, без выдумок.`,
          `- Проверки выполняет Tasweer: ${checks.join(', ') || 'их в проекте нет'}. Где место их результатам, поставь отдельной строкой ${RESULTS}, вне блока кода. Сам результатов не пиши.`,
          template && '- Сохрани заголовки шаблона. Подсказки в комментариях убери. Пункты, которых по правкам не проверить, оставь неотмеченными. Строки, которые заполняет только команда проекта, убери.',
        ],
      ])
      const branch = String(found?.branch ?? '').trim()
      if (!found?.title) throw new Error('Claude не ответил.')
      if (!this.typed.title) this.words.title = String(found.title).trim().split('\n')[0]
      if (this.typed.body === undefined) this.words.body = String(found.description ?? '').trim()
      if (branch && !this.typed.branch && !this.open && !this.task && (await this.fits(branch))) this.words.branch = await this.free(branch)
      this.set('describe', { status: 'ok' })
    } catch (error) {
      if (this.stopped) throw error
      // Without Claude the person writes the words, so nothing stops here.
      if (this.typed.body === undefined) this.words.body = [template?.replace(/<!--[\s\S]*?-->\n*/g, '').trim(), RESULTS].filter(Boolean).join('\n\n')
      this.set('describe', { status: 'off', note: error.message })
    }
  }

  async review() {
    const step = this.step('review')
    const { signal } = (step.control = new AbortController())
    this.findings = []
    this.set('review', { status: 'running', note: '' })
    try {
      const found = await this.look('review', REVIEWED, 900_000, [
        `Посмотри правки ${called(this.host.platform).of}, перед тем как они уйдут коллегам на проверку. Ты только смотришь и ничего не меняешь.`,
        this.rules ? `Что и как проверять, написано в ${this.rules}. Прочитай его и файлы правил, на которые он ссылается, и следуй им.` : 'Проверь, что правки не ломают поведение и соблюдают правила репозитория из CLAUDE.md и файлов, на которые он ссылается.',
        `Правки:\n${await this.diff()}`,
        [
          'Правила ответа:',
          '- Только о строках, которые добавлены или изменены в этих правках. Остальной код читай, чтобы понять их.',
          '- Замечание нужно, только если можешь показать, что именно не так. Вкус и мелочи не считаются. Линтер, типы и тесты запускаются отдельно, их не повторяй.',
          '- serious: true, если с этим нельзя сливать: ошибка для пользователя, дыра в безопасности или прямое нарушение правил репозитория.',
          '- text: одно-два предложения простыми словами на русском: что не так и что сделать.',
          '- Не больше семи, важные первыми. Если всё хорошо, список пустой.',
        ],
      ], signal)
      if (signal.aborted) return
      if (!Array.isArray(found?.findings)) throw new Error('Claude не ответил.')
      this.findings = found.findings.filter((f) => f?.text).slice(0, 10).map((f) => ({ file: this.own(String(f.file ?? '')), line: Number(f.line) || null, serious: Boolean(f.serious), text: String(f.text) }))
      this.set('review', { status: this.findings.some((f) => f.serious) ? 'failed' : 'ok' })
    } catch (error) {
      if (this.stopped) throw error
      if (!signal.aborted) this.set('review', { status: 'off', note: error.message })
    }
  }

  /** One question to Claude about the copy. */
  async look(id, schema, time, parts, signal = this.control.signal) {
    const text = parts.filter(Boolean).map((p) => (Array.isArray(p) ? p.filter(Boolean).join('\n') : p)).join('\n\n')
    const answer = await ask(text, this.dir, AbortSignal.any([this.control.signal, signal, AbortSignal.timeout(time)]), { ...LOOKING, schema, model: id === 'describe' ? 'sonnet' : null, onStep: (line) => this.host.heard(id, line) })
    if (this.stopped) throw new Stopped()
    return dataOf(answer)
  }

  /** A path in the repository as the project knows it. */
  own(file) {
    return file.startsWith(this.prefix) ? file.slice(this.prefix.length) : file
  }

  fits(branch) {
    return this.host.repo.call(['check-ref-format', `refs/heads/${branch}`]).then(() => true, () => false)
  }

  /** The person switches a check on or off, or wants it once more. */
  turn(id, on) {
    const step = this.step(id)
    if (!step || id === 'copy' || id === 'hooks' || !['preparing', 'ready'].includes(this.status)) return
    step.control?.abort()
    if (id === 'review') this.findings = []
    Object.assign(step, { status: on ? 'waiting' : 'off', note: '', old: undefined })
    if (on) this.work()
  }

  /** Words of the request that the person has typed. */
  type(words) {
    for (const name of Object.keys(this.words)) {
      // Only the description may be left empty.
      if (typeof words[name] !== 'string' || words[name] === this.shown(name) || (name !== 'body' && !words[name].trim())) continue
      // What the checks have said stays theirs, whatever is written around it: the next time they may say something else.
      const results = name === 'body' && this.results()
      this.words[name] = this.typed[name] = results ? words[name].replace(results, () => RESULTS) : words[name]
      this.refused = null
    }
  }

  /** What the checks said, as the description quotes it. */
  results() {
    const ran = this.steps.filter((s) => s.command && ['ok', 'failed'].includes(s.status))
    const text = ran.map((s) => `$ ${s.command}\n${tail(this.logs.get(s.id) ?? '', 5, 1000)}`.trim()).join('\n\n').replaceAll('```', "'''")
    return text && `\`\`\`\n${text}\n\`\`\``
  }

  /** The words as they go out: with what the checks said in its place. */
  shown(name) {
    if (name !== 'body' || !this.words.body.includes(RESULTS)) return this.words[name]
    return this.words.body.replaceAll(RESULTS, () => this.results()).trim()
  }

  /**
   * The step that leaves this computer. It is made only when the person says so.
   * @param {boolean} [anyway] the button said that it goes without the hook that has refused
   * @returns {Promise<Sent | null>} null when it did not work out, and `problem` tells why
   */
  async send(anyway) {
    const { repo } = this.host
    Object.assign(this, { status: 'sending', problem: '', refused: anyway ? this.refused : null })
    this.host.changed()
    try {
      const [branch, title] = [this.words.branch.trim(), this.words.title.trim()]
      if (!title && this.named) throw new Error('Напишите название.')
      if (!branch || !(await this.fits(branch))) throw new Error('Такое имя ветки не подойдёт: нужны латинские буквы, цифры, дефис и косая черта.')
      const now = await this.newest(branch)
      if (now && !this.open && !this.task) throw new Error(`Ветка ${branch} на сервере уже есть. Назовите свою иначе.`)
      if (now !== this.known) {
        this.fail(new Error('Пока шли проверки, в этой ветке на сервере появилось новое. Попробуйте ещё раз: правки лягут поверх.'))
        return null
      }
      if (this.files.length && title !== (await this.git(['log', '-1', '--format=%B', this.tip]))) {
        // A check may have left the copy somewhere else, and only this commit is ours to change.
        await this.checkout(this.tip)
        const hooks = this.step('hooks')?.status === 'ok' && this.refused !== 'title'
        const { ok, log } = await this.write(title, hooks, '--amend')
        if (!ok && hooks) this.refused = 'title'
        if (!ok) throw new Error(`${hooks ? `Проверка проекта при коммите (${this.hooks.join(', ')}) не пропустила это название. Поправьте его или отправьте без проверки.` : 'Коммит не создан.'}\n${tail(log, 8, 600)}`)
        this.tip = await this.git(['rev-parse', 'HEAD'])
      }
      const { open, joined, tip } = this
      // All that can fail comes before the push. After it the edits are with the colleagues, whatever happens here.
      const commit = joined ? await repo.commitOver(open.base, this.wanted, title) : tip
      // What went along from files on the disk will meet them there when it comes back. The rest is still the person's own.
      const along = (f) => f.base === f.head || this.mixed.includes(f.file)
      const unsaved = this.host.files.filter((f) => typeof f.disk === 'string' && f.disk !== f.head && along(f)).map((f) => ({ file: f.file, content: f.disk }))
      const disk = unsaved.length ? await repo.commitOver('HEAD', unsaved, title) : null
      const answer = await this.push(branch, title).catch(async (error) => {
        // The server may have taken it before the answer was lost, or before the person has stopped waiting.
        if ((await this.newest(branch).catch(() => null)) !== tip) throw error
        return ''
      })
      const made = answer.match(/https?:\/\/\S+\/-\/merge_requests\/\d+/)?.[0]
      const offered = this.place?.kind === 'github' ? this.compared(branch, title) : answer.match(/https?:\/\/\S+/)?.[0]
      // Without the first ones a branch that is deleted after the merge would take the commits with it.
      const own = `refs/tasweer/sent/${this.host.session.id}`
      for (const [ref, at] of [[`${own}/commit`, commit], [`${own}/tip`, tip], [`${own}/disk`, disk], [`refs/remotes/${this.server}/${branch}`, tip]]) if (at) await repo.call(['update-ref', ref, at]).catch(() => {})
      this.status = 'sent'
      this.drop()
      // Without new edits the request is all that the branch has.
      const base = joined ? open.base : this.files.length ? this.base : ((await repo.call(['merge-base', tip, `refs/remotes/${this.server}/${this.target}`]).catch(() => null)) ?? this.base)
      return {
        branch, server: this.server, target: this.target, task: Boolean(this.task), base, commit, tip, disk, title: open?.title ?? title,
        url: made ?? open?.url ?? offered ?? null, made: Boolean(made ?? open?.made), at: new Date().toISOString(),
      }
    } catch (error) {
      if (this.stopped) this.drop()
      else {
        Object.assign(this, { status: 'ready', problem: why(error) })
        this.host.changed()
      }
      return null
    }
  }

  /** The page where GitHub offers to open a request, with everything filled in. */
  compared(branch, title) {
    const link = (body) => `${this.place.page}/compare/${encodeURIComponent(this.target)}...${encodeURIComponent(branch)}?${new URLSearchParams({ expand: '1', title, body })}`
    let body = this.shown('body').slice(0, 5000)
    // GitHub does not open a longer link, and a Russian letter takes six in it.
    while (body.length > 1 && link(body).length > 8000) body = `${body.slice(0, -200)}…`
    return link(body)
  }

  /** @returns {Promise<string>} what the server said */
  async push(branch, title) {
    // GitLab opens the request itself when the push asks for it. In a branch that is there already it may be open, and keeps its words and its target.
    const words = this.known ? [] : [`target=${this.target}`, `title=${title}`, `description=${this.shown('body').replace(/\r?\n/g, '\\n')}`]
    const request = this.open || this.place?.kind === 'github' ? [] : ['create', ...words].flatMap((o) => ['-o', `merge_request.${o}`])
    const env = await this.host.repo.unattended()
    const go = (options) => this.run('push', ['git', 'push', ...(this.refused === 'push' ? ['--no-verify'] : []), ...options, this.server, `${this.tip}:refs/heads/${branch}`], '.', this.control.signal, env)
    let done = await go(request)
    if (!done.ok && request.length && /does not support push options/.test(done.log)) done = await go([])
    if (done.ok) return done.log
    const reason = tail(done.log.replace(/^remote: ?/gm, '').replace(/^(hint: |error: failed to push some refs).*$/gm, ''), 12, 1500)
    // Once the server was asked, git tells what became of the branch. Otherwise it was the hook.
    if (this.guarded && this.refused !== 'push' && done.code === 1 && !/^ ! \[|RPC failed|hung up unexpectedly/m.test(done.log)) {
      this.refused = 'push'
      throw new Error(`Проверка проекта перед отправкой (pre-push) не пропустила ветку. Можно отправить без проверки.\n${reason}`)
    }
    // About a branch that it has seen the server says itself what is wrong.
    const why = /^ ! \[/m.test(done.log) && !/not allowed to push/i.test(reason) ? null : whyNot(reason, 'git push')
    throw new Error(`${why ?? 'Сервер не принял ветку.'}\n${reason}`)
  }

  /** What there is to put right, for Claude: a line for the talk, and the details that the person has seen already. */
  complaint() {
    const failed = this.steps.filter((s) => s.status === 'failed' && !s.old && s.id !== 'review')
    const details = [
      ...failed.map((s) => `Проверка «${s.label}»${s.command ? ` (${s.command})` : ''} не прошла. Конец её вывода:\n${tail(this.logs.get(s.id) ?? '', 80)}`),
      this.findings.length > 0 && `Замечания к правкам:\n${this.findings.map((f) => `- ${f.file}${f.line ? `:${f.line}` : ''}: ${f.text}`).join('\n')}`,
    ]
    const names = [...failed.map((s) => `«${s.label}»`), this.findings.length > 0 && 'замечания Claude'].filter(Boolean)
    return { text: `Исправь то, что нашли проверки: ${names.join(', ')}.`, details: details.filter(Boolean).join('\n\n') }
  }

  /** For the editor: everything but the logs. */
  plain() {
    const { key, status, target, problem, clash, elsewhere, mixed, extra, renewed, named, findings, task, open, passed, refused } = this
    return {
      key, status, target, problem, clash, elsewhere, mixed, extra, renewed, named, findings, passed, refused: Boolean(refused), task: Boolean(task), again: Boolean(open),
      branch: this.words.branch, title: this.words.title, body: ['preparing', 'failed'].includes(status) ? null : this.shown('body'),
      // There is something to read of a check that has run.
      steps: this.steps.map(({ control, folder, ...step }) => ({ ...step, said: Boolean(this.logs.get(step.id)) })),
    }
  }
}
