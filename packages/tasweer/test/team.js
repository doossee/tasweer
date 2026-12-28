// A server that opens requests to merge the way GitLab does, a colleague and the developer, for tests of sending.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Delivery } from '../src/delivery.js'
import { git } from '../src/git.js'

const ME = { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' }
Object.assign(process.env, ME, { TASWEER_CLAUDE: '/nowhere/claude' })
const LINES = Array.from({ length: 20 }, (_, i) => `line ${i}\n`)
export const text = (changes = {}) => LINES.map((l, i) => changes[i] ?? l).join('')
export const PACKAGE = (scripts = {}) => JSON.stringify({ scripts })

/** The project is a folder inside the repository. */
export function team(files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-team-')))
  const server = path.join(dir, 'server')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'develop', server])
  execFileSync('git', ['config', 'receive.advertisePushOptions', 'true'], { cwd: server })
  const hook = `#!/bin/sh\ni=0\nwhile [ $i -lt \${GIT_PUSH_OPTION_COUNT:-0} ]; do eval "printf '%s\\\\n' \\"\\$GIT_PUSH_OPTION_$i\\"" >> '${dir}/options'; i=$((i+1)); done\n[ \${GIT_PUSH_OPTION_COUNT:-0} -gt 0 ] && echo "View merge request:" && echo "  https://gitlab.example.com/team/site/-/merge_requests/7"\ntrue\n`
  fs.writeFileSync(path.join(server, 'hooks/post-receive'), hook, { mode: 0o755 })
  const make = (name) => {
    execFileSync('git', ['clone', '-q', 'server', name], { cwd: dir, stdio: 'ignore' })
    const root = path.join(dir, name)
    return {
      root,
      git: (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(),
      put: (file, body) => (fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }), fs.writeFileSync(path.join(root, file), body)),
      get: (file) => fs.readFileSync(path.join(root, file), 'utf8'),
    }
  }
  const colleague = make('colleague')
  const push = (changes, message = 'fix(app): more') => {
    for (const [file, body] of Object.entries(changes)) body === null ? fs.rmSync(path.join(colleague.root, file)) : colleague.put(file, body)
    colleague.git('add', '-A')
    colleague.git('commit', '-qm', message)
    colleague.git('push', '-q', 'origin', 'HEAD')
  }
  colleague.git('checkout', '-qB', 'develop')
  push({ 'app/src/карточка.tsx': text(), 'app/src/b.tsx': text(), 'app/package.json': PACKAGE(), '.gitignore': 'node_modules\n', ...files })
  const mine = make('mine')
  const root = path.join(mine.root, 'app')
  const repo = git(root)
  /** What Tasweer knows of an edit: the file with it, without it, and in the last commit. */
  const edit = async (file, mineText, base) => ({ file, mine: mineText, base: base === undefined ? fs.readFileSync(path.join(root, file), 'utf8') : base, head: await repo.at('HEAD', file) })
  const prepare = (files, { session = { id: 's1', name: 'Правки 1 января' }, ...host } = {}) => new Delivery({ repo, session, off: [], requests: [], files, changed() {}, heard() {}, ready() {}, ...host })
  const start = async (files, host) => {
    const delivery = prepare(files, host)
    await delivery.start()
    return delivery
  }
  const of = (branch, file) => execFileSync('git', ['show', `${branch}:${file}`], { cwd: server }).toString()
  const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), mine.git('branch', '--list'), mine.git('stash', 'list')]
  return { dir, server, colleague, mine, push, repo, edit, prepare, start, of, state, options: () => fs.readFileSync(path.join(dir, 'options'), 'utf8').trim().split('\n') }
}
export const step = (delivery, id) => delivery.steps.find((s) => s.id.startsWith(id))
