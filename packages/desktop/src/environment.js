// An app opened from Finder gets a bare environment: no Homebrew, no nvm, none of what the
// developer's shell sets up. So the login shell is asked once what it would have given.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const MARK = '__tasweer_env__'
const MIN_NODE = [20, 19]

function askShell() {
  const shell = process.env.SHELL || os.userInfo().shell || '/bin/zsh'
  const script = `process.stdout.write('${MARK}' + JSON.stringify(process.env) + '${MARK}')`
  return new Promise((resolve) => {
    // A shell that waits for a terminal must not stop the app, hence its own group and a time limit.
    const child = spawn(shell, ['-ilc', `"${process.execPath}" -e "${script}"`], { detached: true, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
    let out = ''
    const finish = () => {
      clearTimeout(timer)
      try {
        resolve(JSON.parse(out.split(MARK)[1]))
      } catch {
        resolve({})
      }
    }
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {}
      finish()
    }, 10_000)
    child.stdout.on('data', (d) => (out += d))
    child.on('error', finish)
    child.on('close', finish)
  })
}

/** Where tools live when the shell does not say. Claude Code is often only an alias there. */
const usualPlaces = () => {
  const home = os.homedir()
  const flutter = ['develop/flutter/bin', 'development/flutter/bin', 'flutter/bin', 'fvm/default/bin']
  return ['.local/bin', '.claude/local', '.volta/bin', '.bun/bin', 'Library/pnpm', ...flutter].map((p) => path.join(home, p)).concat('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin')
}

export function find(name, env) {
  return env.PATH.split(path.delimiter).map((dir) => path.join(dir, name)).find((file) => {
    try {
      fs.accessSync(file, fs.constants.X_OK)
      return fs.statSync(file).isFile()
    } catch {
      return false
    }
  })
}

export const run = (file, args, options) =>
  new Promise((resolve) => execFile(file, args, { timeout: 15_000, ...options }, (error, stdout) => resolve(error && !stdout ? null : stdout.trim())))

export async function loadEnvironment() {
  const env = { ...process.env, ...(await askShell()) }
  for (const name of ['ELECTRON_RUN_AS_NODE', '_', 'PWD', 'OLDPWD', 'SHLVL']) delete env[name]
  env.PATH = [...new Set([...(env.PATH ?? '').split(path.delimiter), ...usualPlaces()])].filter(Boolean).join(path.delimiter)
  return env
}

/** The developer's own Node, as in `npm run dev`; the one inside the app when there is none that fits. */
export async function nodeFor(env, cwd) {
  const file = find('node', env)
  const version = file && (await run(file, ['-p', 'process.versions.node'], { env, cwd }))
  if (version) {
    const [major, minor] = version.split('.').map(Number)
    if (major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])) return { execPath: file, env }
  }
  return { execPath: process.execPath, env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
}
