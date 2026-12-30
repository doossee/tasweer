// Projects seen on this computer, so the home screen can list them. Kept in ~/.tasweer.
import { fork } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { adoptFile, oldHome } from './legacy.js'
import { realOf } from './packages.js'

const FILE = path.join(process.env.TASWEER_HOME ?? path.join(os.homedir(), '.tasweer'), 'projects.json')

if (!process.env.TASWEER_HOME) adoptFile(path.join(oldHome, 'projects.json'), FILE)

const read = () => {
  let list
  try {
    list = JSON.parse(fs.readFileSync(FILE, 'utf8'))
  } catch {
    return []
  }
  // One folder may have been opened by several names, and it is one project.
  const found = new Map()
  for (const p of list.map((p) => ({ ...p, root: realOf(p.root) }))) if (!found.has(p.root)) found.set(p.root, p)
  return [...found.values()]
}

export function register(project) {
  const list = known()
  const at = list.findIndex((p) => p.root === project.root)
  // A project keeps its place, so the list does not jump each time one is started.
  at < 0 ? list.unshift(project) : list.splice(at, 1, project)
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true })
    fs.writeFileSync(FILE, JSON.stringify(list, null, 2))
  } catch {} // A read-only home folder only costs the list of other projects.
}

export const known = () => read().filter((p) => fs.existsSync(p.root))

/**
 * The ports to open a project at, the best one first. What its pages keep in the browser goes by the port. So it is the one that the project had the last time, and never one that another project has.
 * @param {string} root
 * @param {number} first
 */
export function* portsFor(root, first) {
  const at = new Map(known().map((p) => [p.root, URL.canParse(p.url) ? Number(new URL(p.url).port) : 0]))
  const own = at.get(root)
  at.delete(root)
  const others = new Set(at.values())
  if (own >= first && !others.has(own)) yield own
  for (let port = first; port < 65536; port++) if (port !== own && !others.has(port)) yield port
}

/**
 * Asks the server that has a project open for something of the editor. With https it has a certificate that nobody but its owner vouches for,
 * and on this computer that is enough.
 * @param {{ body?: object, wait?: number }} [how]
 */
export const call = (url, name, { body, wait } = {}) =>
  new Promise((done, fail) => {
    const at = new URL(`__tasweer/${name}`, url)
    const headers = body && { 'content-type': 'application/json', origin: at.origin }
    const asked = (at.protocol === 'https:' ? https : http).request(at, { method: body ? 'POST' : 'GET', headers, rejectUnauthorized: false, signal: wait && AbortSignal.timeout(wait) }, async (answer) => {
      try {
        let text = ''
        for await (const piece of answer.setEncoding('utf8')) text += piece
        done(JSON.parse(text))
      } catch (error) {
        fail(error)
      }
    })
    asked.on('error', fail).end(body && JSON.stringify(body))
  })

/** Whether another process has a project open at this address, whoever started it. A server that starts anew finds itself there. */
export const isRunning = ({ root, url }, wait = 400) => call(url, 'ping', { wait }).then((r) => r.root === root && r.pid !== process.pid, () => false)

/** The address of the editor that has a project open. A second one would fight with it over the same drafts. */
export async function editorOf(root) {
  const project = known().find((p) => p.root === root)
  return project && (await isRunning(project, 3000)) ? new URL('__tasweer/', project.url).href : null
}

/** Other projects, and whether their dev server answers right now. */
export const others = (root) =>
  Promise.all(
    known().filter((p) => p.root !== root).map(async (p) => {
      const running = await isRunning(p)
      return { ...p, running }
    })
  )

export const forget = (root) => {
  fs.writeFileSync(FILE, JSON.stringify(read().filter((p) => p.root !== root), null, 2))
}

/** Children started from the home screen. They end together with this process. */
const children = new Set()
process.on('exit', () => children.forEach((c) => c.kill()))

const BIN = fileURLToPath(new URL('../bin/tasweer.js', import.meta.url))
const MINUTE = 60_000

/**
 * Start a project's dev server with the editor in it.
 * @param {{ env?: object, execPath?: string, bin?: string, onLog?(text: string): void, onStep?(text: string): void }} [options] `onStep` is told what the start is at, when it takes long
 * @returns {{ child: import('node:child_process').ChildProcess, ready: Promise<string> }} ready gives its address
 */
export function start(root, { env = process.env, execPath = process.execPath, bin = BIN, onLog, onStep } = {}) {
  const child = fork(bin, [root], { execPath, execArgv: [], env: { ...env, INIT_CWD: '', NODE_ENV: '' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
  children.add(child)
  let log = ''
  for (const out of [child.stdout, child.stderr]) {
    out.on('data', (d) => {
      log = (log + String(d).replace(/\x1b\[[\d;]*m/g, '')).slice(-6000)
      onLog?.(log)
    })
  }
  const ready = new Promise((resolve, reject) => {
    let timer
    const wait = (patience = MINUTE) => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        child.kill()
        const minutes = Math.round(patience / MINUTE)
        reject(new Error(`Проект не запустился за ${minutes > 1 ? `${minutes} мин` : 'минуту'}.`))
      }, patience)
    }
    wait()
    child.on('message', (m) => {
      if (m.doing) {
        wait(m.patience)
        return onStep?.(m.doing)
      }
      clearTimeout(timer)
      m.url ? resolve(m.url) : reject(Object.assign(new Error(m.error[0].toUpperCase() + m.error.slice(1)), { code: m.code }))
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('exit', () => {
      clearTimeout(timer)
      children.delete(child)
      reject(new Error(`Проект не запустился. ${log.trim().slice(-1500)}`))
    })
  })
  return { child, ready }
}

/** Open a folder named by a person. @returns {Promise<string>} its address */
export const launch = (folder) => start(path.resolve(folder.trim().replace(/^~(?=\/|$)/, os.homedir()))).ready
