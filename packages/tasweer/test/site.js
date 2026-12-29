// A project with the editor's server and a stand-in for Claude Code, for tests of the whole way.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import tasweer from '../src/plugin.js'

export const temp = (name) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `tasweer-${name}-`)))
const PAGE = `export function Page() {
  return (
    <main className="p-4">
      <h1 className="text-xl">Платежи</h1>
      <p>Сегодня</p>
    </main>
  )
}
`

/**
 * A stand-in for Claude Code. `script` is run in the copy with what Claude was told in "text" and its options in "args", changes `main` with swap(from, to)
 * and answers with say(message).
 */
export function standIn(script, main = 'src/Page.tsx') {
  const bin = path.join(temp('bin'), 'claude')
  const log = path.join(path.dirname(bin), 'log.jsonl')
  fs.writeFileSync(
    bin,
    `#!/usr/bin/env node
import('node:fs').then(async ({ default: fs }) => {
  const args = process.argv.slice(2)
  const text = fs.readFileSync(0, 'utf8')
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  const print = (m) => console.log(JSON.stringify(m))
  const swap = (from, to, file = ${JSON.stringify(main)}) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(from, to))
  const say = (result) => print({ type: 'result', subtype: 'success', is_error: false, result })
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, text, cwd: process.cwd() }) + '\\n')
  ${script}
})
`,
    { mode: 0o755 }
  )
  const was = process.env.TASWEER_CLAUDE
  process.env.TASWEER_CLAUDE = bin
  return {
    told: () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)),
    end() {
      if (was === undefined) delete process.env.TASWEER_CLAUDE
      else process.env.TASWEER_CLAUDE = was
    },
  }
}

/**
 * A project with the editor's server and a stand-in for Claude Code that runs `script`. A shared
 * project is in git and has a server that others work with too. `plugins` are those of the project itself,
 * and `pluginsFor` makes all of them for a site of a framework.
 */
export async function open(script, { inside = '', files = {}, shared = false, plugins = [], pluginsFor = () => [...plugins, tasweer({}, true)] } = {}) {
  const top = temp('talk')
  const root = path.join(top, inside)
  const put = (name, text, at = root) => {
    fs.mkdirSync(path.dirname(path.join(at, name)), { recursive: true })
    fs.writeFileSync(path.join(at, name), text)
  }
  put('src/Page.tsx', PAGE)
  put('package.json', '{"type":"module"}')
  for (const [name, text] of Object.entries(files)) put(name, text, top)
  const git = (...args) => execFileSync('git', args, { cwd: top, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  if (shared) {
    const origin = temp('origin')
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
    git('init', '-q', '-b', 'main')
    git('add', '-A')
    git('commit', '-qm', 'start')
    git('remote', 'add', 'origin', origin)
    git('push', '-qu', 'origin', 'main')
  }
  const claude = standIn(script)
  process.env.TASWEER_OFFLINE = '1'
  const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: pluginsFor(root), server: { port: 0, host: '127.0.0.1' }, optimizeDeps: { noDiscovery: true } })
  await server.listen()
  const url = `http://127.0.0.1:${server.httpServer.address().port}`
  const call = async (name, body) => {
    const res = await fetch(`${url}/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify(body) })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error)
    return data
  }
  /** The model once it is as wanted. */
  const until = async (wanted) => {
    for (let i = 0; i < 200; i++) {
      const model = await call('model')
      if (wanted(model)) return model
      await new Promise((done) => setTimeout(done, 40))
    }
    throw new Error(`Не дождались: ${JSON.stringify((await call('model')).tasks)}`)
  }
  const model = await call('model')
  const id = (tag) => Object.values(model.elements).find((e) => e.tag === tag).id
  return {
    root, url, server, call, until, id, git,
    told: claude.told,
    async close() {
      await server.close()
      claude.end()
    },
  }
}

/** Somebody else who works on the same project, and sends what they do straight to its branch. */
export function colleague(site, name = 'Мария Петрова') {
  const root = temp('colleague')
  execFileSync('git', ['clone', '-q', site.git('remote', 'get-url', 'origin'), root])
  const env = { ...process.env, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: 'maria@localhost' }
  const git = (...args) => execFileSync('git', args, { cwd: root, env, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  return {
    root, git,
    /** `changes` are new contents of files, null for one that goes, or pairs of old and new pieces of the code. */
    push(changes, message = 'feat: other words') {
      for (const [file, body] of Object.entries(changes)) {
        const at = path.join(root, file)
        if (body === null) fs.rmSync(at)
        else if (typeof body === 'string' || Buffer.isBuffer(body)) {
          fs.mkdirSync(path.dirname(at), { recursive: true })
          fs.writeFileSync(at, body)
        } else {
          const text = body.reduce((all, [from, to]) => {
            if (!all.includes(from)) throw new Error(`В ${file} нет «${from}»`)
            return all.replace(from, to)
          }, fs.readFileSync(at, 'utf8'))
          fs.writeFileSync(at, text)
        }
      }
      git('add', '-A')
      git('commit', '-qm', message)
      git('push', '-q')
    },
  }
}
