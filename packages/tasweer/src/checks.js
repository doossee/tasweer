// The project's own checks: which there are, and running them the way a person would in a terminal.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { siteIn } from './angular/workspace.js'
import { readConfig } from './config.js'
import { own } from './packages.js'

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** Commands that run everything there is. */
const WHOLE = { scripts: ['check', 'checks', 'check:all', 'validate', 'verify', 'ci', 'precommit', 'pre-commit'], files: ['scripts/check.sh', 'scripts/checks.sh', 'script/check', 'bin/check', 'check.sh'] }
/** The rest by kind. `known` tells that a bigger command already does it. */
const KINDS = [
  { kind: 'types', label: 'Типы', names: ['typecheck', 'type-check', 'types', 'check:types', 'check-types', 'types:check', 'tsc'], known: /\btsc\b|type-?check|check-?types|svelte-check|\bastro check\b/ },
  { kind: 'lint', label: 'Правила кода', names: ['lint', 'eslint', 'lint:check', 'biome'], known: /\blint\b|eslint|biome|oxlint|\b(flutter|dart) analyze\b/ },
  { kind: 'tests', label: 'Тесты', names: ['test:unit', 'unit', 'test:ci', 'test'], known: /\b(npm|pnpm|yarn|bun) (run )?test\b|test:unit|\bvitest\b|\bjest\b|\b(flutter|dart|very_good) test\b/ },
]
/** Such scripts need a browser or a server, wait for a person, or do nothing. */
const NOT_HERE = /playwright|cypress|\be2e\b|storybook|--watch(?!=false|All=false)|no test specified/

const RUNNERS = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['package-lock.json', 'npm']]
/** The package manager of a folder, or of the closest one above it that has a lock file. */
export function managerOf(top, folder) {
  for (let dir = folder; ; dir = path.posix.dirname(dir)) {
    const at = path.join(top, dir)
    const found = RUNNERS.find(([lock]) => fs.existsSync(path.join(at, lock)))
    if (found) return { name: found[1], lock: path.posix.join(dir, found[0]), folder: dir }
    if (dir === '.' || !dir) return { name: 'npm', lock: null, folder }
  }
}

/** An app of Flutter needs no scripts for that, its tools check it by themselves. Null when there is no such app in the folder. */
function flutterIn(dir) {
  if (!fs.existsSync(path.join(dir, 'pubspec.yaml'))) return null
  const tests = path.join(dir, 'test')
  const hasTests = fs.existsSync(tests) && fs.readdirSync(tests, { recursive: true }).some((file) => /_test\.dart$/.test(file))
  return { lint: 'flutter analyze', ...(hasTests && { tests: 'flutter test' }) }
}

/**
 * Whether a file tells what is run here: scripts of packages, what is installed, hooks and their settings, a file that is a check itself.
 * @param {(string | { command: string })[]} [listed]
 */
export function isCommand(file, listed = []) {
  const named = [...WHOLE.files, ...listed.flatMap((c) => String(c.command ?? c).split(/\s+/)).map((f) => path.posix.normalize(f))]
  return /(^|\/)(\.|package\.json$|makefile$|lefthook|lint-staged|pubspec(_overrides)?\.(yaml|lock)$|analysis_options\.yaml$|dart_test\.yaml$|build\.yaml$)/i.test(file) || RUNNERS.some(([lock]) => path.posix.basename(file) === lock) || named.some((f) => `/${file}`.endsWith(`/${f}`))
}

/** Whether a package.json asks for a package. */
export const usesIn = (at) => {
  const { dependencies, devDependencies } = readJson(path.join(at, 'package.json')) ?? {}
  return (name) => Boolean(dependencies?.[name] ?? devDependencies?.[name])
}

/** What angular.json says of the site in a folder. */
const angularIn = (at) => {
  try {
    return siteIn(at, readConfig(at).project)
  } catch {
    return null
  }
}

/** `ng test` goes through the tests and ends only when Vitest runs them without a browser. Karma opens one and stays there. */
function endsByItself(at, script) {
  if (!/\bng\s+(test|t)\b/.test(script)) return true
  const { builder = '', options = {} } = angularIn(at)?.tests ?? {}
  return /^@angular\/build:unit-test$/.test(builder) && options.runner !== 'karma' && !options.browsers?.length && !options.watch
}

/** What checks the types where no script does. To `tsc` itself the files of Vue, Svelte and Astro are nothing, and it would call every import of one an error. */
function typesOf(at) {
  const settings = path.join(at, 'tsconfig.json')
  if (!fs.existsSync(settings)) return null
  const uses = usesIn(at)
  if (uses('@angular/core')) {
    // What its templates say is known only to its own compiler.
    const types = fs.existsSync(path.join(at, 'node_modules/.bin/ngc')) && angularIn(at)?.types
    return types ? `npx ngc -p ${types} --noEmit` : null
  }
  // Without that package Astro asks in the terminal whether to install it.
  if (uses('astro')) return own(at, '@astrojs/check') ? 'npx astro check' : null
  const tool = uses('svelte') ? 'svelte-check' : uses('nuxt') || uses('vue') ? 'vue-tsc' : 'tsc'
  if (!fs.existsSync(path.join(at, 'node_modules/.bin', tool))) return null
  if (tool === 'svelte-check') return `npx svelte-check --tsconfig ./${fs.existsSync(path.join(at, 'tsconfig.app.json')) ? 'tsconfig.app.json' : 'tsconfig.json'}`
  if (uses('nuxt')) return 'npx nuxt typecheck'
  return /"references"/.test(fs.readFileSync(settings, 'utf8')) ? `npx ${tool} -b` : `npx ${tool} --noEmit`
}

/** How a framework makes what git does not keep and the code cannot be checked without, the types of its pages for one. Null when there is none. */
export function makerOf(at) {
  const uses = usesIn(at)
  if (uses('nuxt')) return 'npx nuxt prepare'
  if (uses('@sveltejs/kit')) return 'npx svelte-kit sync'
  if (uses('astro')) return 'npx astro sync'
  const [major, minor] = (uses('next') && own(at, 'next')?.version.split('.').map(Number)) || []
  return major > 15 || (major === 15 && minor >= 5) ? 'npx next typegen' : null
}

/**
 * What the project checks its code with. Its own list in tasweer.json wins; otherwise it is found
 * out from the scripts of the project and of the repository around it.
 * @param {string} top the repository
 * @param {string} folder the project in it, "." when it is all of it
 * @param {(string | { name?: string, command: string, folder?: string })[]} [listed]
 * @returns {{ id: string, label: string, command: string, folder: string }[]}
 */
export function checksOf(top, folder, listed) {
  if (listed) {
    return listed.map((c) => (typeof c === 'string' ? { command: c } : c)).filter((c) => c.command).map((c) => ({ id: c.command, label: c.name ?? 'Проверка', command: c.command, folder: c.folder ?? folder }))
  }
  const found = []
  const covered = []
  const flutter = flutterIn(path.join(top, folder))
  for (const dir of new Set([folder, '.'])) {
    const own = readJson(path.join(top, dir, 'package.json'))
    const scripts = own?.scripts ?? {}
    const run = (name) => `${managerOf(top, dir).name} run ${name}`
    const add = (kind, label, command) => found.push({ id: `${kind}:${dir}`, label, command, folder: dir })
    const all = WHOLE.scripts.find((name) => scripts[name] && !NOT_HERE.test(scripts[name]))
    const file = WHOLE.files.find((name) => fs.existsSync(path.join(top, dir, name)))
    if (file) {
      add('all', 'Проверки проекта', `bash ${file}`)
      covered.push(fs.readFileSync(path.join(top, dir, file), 'utf8'))
    } else if (all) {
      add('all', 'Проверки проекта', run(all))
      covered.push(scripts[all])
    }
    for (const { kind, label, names } of KINDS) {
      if (found.some((c) => c.id.startsWith(`${kind}:`))) continue
      if (flutter) {
        // Scripts of a package around it are about something else.
        if (dir === folder && flutter[kind]) add(kind, label, flutter[kind])
        continue
      }
      const name = names.find((n) => scripts[n] && !NOT_HERE.test(scripts[n]) && endsByItself(path.join(top, dir), scripts[n]))
      if (name) add(kind, label, run(name))
      else if (kind === 'types' && dir === folder) {
        const command = typesOf(path.join(top, dir))
        if (command) add(kind, label, command)
      }
    }
  }
  return found.filter((c) => {
    const own = KINDS.find(({ kind }) => c.id.startsWith(`${kind}:`))
    return !own || !covered.some((text) => own.known.test(text))
  })
}

const LIMIT = 400_000
const PLAIN = /\x1b\[[\d;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07/g
/** What was set for Tasweer itself or for the site must not reach the project's tools. */
const environment = () => {
  const env = { ...process.env, CI: '1', NO_COLOR: '1', FORCE_COLOR: '0', GIT_TERMINAL_PROMPT: '0' }
  for (const name of Object.keys(env)) if (/^(NODE_ENV|INIT_CWD|ELECTRON_RUN_AS_NODE|TASWEER_\w+|npm_\w+)$/.test(name)) delete env[name]
  return env
}

const running = new Set()
/** A command may start others, and all of them have to end. */
const stop = (child, how = 'SIGTERM') => {
  try {
    process.platform === 'win32' ? child.kill() : process.kill(-child.pid, how)
  } catch {}
}
process.on('exit', () => running.forEach((c) => stop(c, 'SIGKILL')))

/**
 * @param {string | string[]} command a line for the shell, or a program with its arguments
 * @param {{ cwd: string, signal: AbortSignal, env?: object, onLine?(line: string): void }} options
 * @returns {Promise<{ ok: boolean, code: number | null, log: string }>}
 */
export function run(command, { cwd, signal, env, onLine }) {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve({ ok: false, code: null, log: '' })
    const [name, ...args] = [command].flat()
    const child = spawn(name, args, { cwd, shell: typeof command === 'string', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...environment(), ...env } })
    running.add(child)
    let log = ''
    const hear = (piece) => {
      log = (log + piece.replace(PLAIN, '').replace(/\r\n?/g, '\n')).slice(-LIMIT)
      const line = log.trimEnd().split('\n').at(-1).trim()
      // npm repeats the command that it runs, and the command is shown already.
      if (line && !line.startsWith('> ')) onLine?.(line.slice(0, 200))
    }
    for (const out of [child.stdout, child.stderr]) out.setEncoding('utf8').on('data', hear)
    let timer = null
    const done = (code) => {
      clearTimeout(timer)
      running.delete(child)
      signal.removeEventListener('abort', abort)
      resolve({ ok: code === 0, code, log: log.trim() })
    }
    // What a command has left running holds its output open, and may even be out of reach.
    const end = (code) => {
      stop(child)
      timer ??= setTimeout(() => {
        stop(child, 'SIGKILL')
        done(code)
      }, 3000)
    }
    const abort = () => end(null)
    signal.addEventListener('abort', abort, { once: true })
    child.on('error', (error) => {
      log += error.message
      done(null)
    })
    child.on('exit', end)
    child.on('close', done)
  })
}

/** The end of a log, where the tools sum up. Lines with ">" are the package manager repeating the command. */
export function tail(log, lines, letters = 8000) {
  const text = log.split('\n').filter((l) => l.trim() && !l.startsWith('> ')).slice(-lines).join('\n')
  if (text.length <= letters) return text
  // A line that does not fit whole is left out, unless there is no other.
  const cut = text.slice(-letters)
  return cut.slice(cut.indexOf('\n') + 1)
}
