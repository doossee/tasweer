// Projects of this computer: their dev servers, and the sessions kept in their folders.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { findApps } from 'tasweer/apps'
import { adoptProject } from 'tasweer/legacy'
import { platformOf } from 'tasweer/platforms'
import { call, forget, isRunning, known, register, start } from 'tasweer/registry'
import { Sessions } from 'tasweer/sessions'
import { find, nodeFor } from './environment.js'

const LOCKS = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun', 'package-lock.json': 'npm' }
const plainText = (text) => text.replace(/\x1b\[[\d;?]*[a-zA-Z]/g, '')

/** What cannot be found and where to get it, for tools that a person installs themselves. */
const MISSING = {
  npm: ['node', 'На компьютере не найден Node.js. Без него зависимости не установить.'],
  npx: ['node', 'На компьютере не найден Node.js. Без него зависимости не установить.'],
  flutter: ['flutter', 'На компьютере не найден Flutter. Без него проект не открыть.'],
  dart: ['flutter', 'На компьютере не найден Flutter. Без него проект не открыть.'],
}

/** What can be done for a project that does not start: while it is being done, and when nothing has come of it. */
const HELP = {
  install: ['Ставятся зависимости', 'Зависимости не установились.'],
  generate: ['Делается код, которого не хватает', 'Код сделать не получилось.'],
  web: ['Ставятся пакеты для браузера', 'Пакеты не установились.'],
}

/** The command that brings what a project needs, and the folder it is run from. For a package manager that is above the app in a monorepo. */
function installerOf(root) {
  const own = platformOf(root)?.install?.(root)
  if (own) return own
  const args = ['install']
  for (let dir = root; ; dir = path.dirname(dir)) {
    const lock = Object.keys(LOCKS).find((f) => fs.existsSync(path.join(dir, f)))
    if (lock) return { name: LOCKS[lock], args, dir }
    if (fs.existsSync(path.join(dir, '.git')) || dir === path.dirname(dir)) return { name: 'npm', args, dir: root }
  }
}

export class Projects {
  /** @param {{ env: Promise<object>, changed(): void }} host */
  constructor(host) {
    this.host = host
    /** @type {Map<string, any>} by folder */
    this.map = new Map()
    this.load()
  }

  load() {
    for (const { root, name, url } of known()) if (!this.map.has(root)) this.map.set(root, this.create(root, name, url))
  }

  create(root, name = path.basename(root), url = null) {
    const project = { root, name, url, status: 'stopped', error: '', needs: null, step: '', log: '', child: null, seen: 0, sessions: [], session: null }
    adoptProject(root)
    this.readSessions(project)
    return project
  }

  /** @returns {boolean} whether they have changed since the last look */
  readSessions(project) {
    const file = path.join(project.root, '.tasweer', 'sessions.json')
    const time = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0
    if (time === project.seen) return false
    const saved = new Sessions(project.root)
    Object.assign(project, { seen: time, sessions: saved.summary(), session: saved.current?.id ?? null })
    return true
  }

  refresh() {
    if ([...this.map.values()].filter((p) => this.readSessions(p)).length) this.host.changed()
  }

  /** @returns {string[]} the projects found in a folder; a single one is added right away */
  add(folder) {
    const apps = findApps(folder)
    if (apps.length === 1 && !this.map.has(apps[0])) {
      const project = this.create(apps[0])
      this.map = new Map([[project.root, project], ...this.map])
      register({ name: project.name, root: project.root, url: 'http://localhost:5173/' })
    }
    return apps
  }

  set(project, change) {
    Object.assign(project, change)
    this.host.changed()
  }

  async start(root) {
    const project = this.map.get(root)
    if (!project || ['starting', 'installing', 'running'].includes(project.status)) return
    const attempt = (project.attempt = Symbol())
    this.set(project, { status: 'starting', error: '', needs: null, step: '', log: '' })
    // Already started from a terminal: two servers would fight over the same drafts.
    const url = known().find((p) => p.root === root)?.url
    if (url && (await isRunning({ root, url }))) return this.set(project, { url, status: 'running' })
    const { execPath, env } = await nodeFor(await this.host.env, root)
    if (project.attempt !== attempt || project.status !== 'starting') return
    const { child, ready } = start(root, { execPath, env, onLog: (log) => (project.log = log), onStep: (step) => project.child === child && this.set(project, { step }) })
    project.child = child
    try {
      const url = await ready
      child.once('exit', () => {
        if (project.child === child) this.set(project, { child: null, status: 'failed', error: 'Сервер проекта остановился.' })
      })
      this.set(project, { url, status: 'running' })
    } catch (error) {
      if (project.child === child) this.set(project, { child: null, status: 'failed', error: error.message, needs: error.code ?? null })
    }
  }

  /** @param {'install' | 'generate' | 'web'} [what] what the start has asked for, see StartError */
  async install(root, what = 'install') {
    const project = this.map.get(root)
    if (!project || project.status === 'installing') return
    const env = await this.host.env
    const [step, failed] = HELP[what]
    const { name, args, dir, near = [] } = what === 'install' ? installerOf(root) : platformOf(root)[what](root)
    const file = find(name, { PATH: [...near, env.PATH].join(path.delimiter) })
    if (!file) {
      const [needs, error] = MISSING[name] ?? ['node', `Проект ставит зависимости через ${name}, а он не найден на компьютере.`]
      return this.set(project, { status: 'failed', needs, error })
    }
    this.set(project, { status: 'installing', step, error: '', needs: null, log: [name, ...args].join(' ') })
    const child = spawn(file, args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
    project.child = child
    let shown = 0
    for (const out of [child.stdout, child.stderr]) {
      out.on('data', (d) => {
        project.log = (project.log + plainText(String(d))).slice(-6000)
        if (Date.now() - shown < 200) return
        shown = Date.now()
        this.host.changed()
      })
    }
    const code = await new Promise((resolve) => {
      child.on('error', () => resolve(-1))
      child.on('close', resolve)
    })
    if (project.child !== child) return
    project.child = null
    if (code !== 0) return this.set(project, { status: 'failed', needs: what, error: failed })
    project.status = 'stopped'
    return this.start(root)
  }

  /** Renames a set of edits or removes it. A server that works with the project keeps its sets in memory, so then it is asked to. */
  async changeSet(root, act, { id, name }) {
    const url = known().find((p) => p.root === root)?.url
    if (url && (await isRunning({ root, url }))) return void (await call(url, `session-${act}`, { body: { id, name } }))
    const saved = new Sessions(root)
    saved[act](id, name)
    saved.save()
  }

  /** Resolves when the server is really gone. */
  stop(root) {
    const project = this.map.get(root)
    const child = project?.child
    if (!project) return
    this.set(project, { child: null, status: 'stopped', error: '', needs: null })
    if (!child || child.exitCode !== null) return
    return new Promise((resolve) => {
      const force = setTimeout(() => child.kill('SIGKILL'), 2500)
      child.once('exit', () => {
        clearTimeout(force)
        resolve()
      })
      child.kill()
    })
  }

  stopAll = () => Promise.all([...this.map.keys()].map((root) => this.stop(root)))

  async remove(root) {
    await this.stop(root)
    forget(root)
    this.map.delete(root)
    this.host.changed()
  }

  /** For the window, without processes. */
  list = () => [...this.map.values()].map(({ child, seen, attempt, log, ...p }) => ({ ...p, log: log.trim().split('\n').slice(-40).join('\n'), own: Boolean(child) }))
}
