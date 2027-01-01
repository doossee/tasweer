// A framework in a process of its own. It is started anew whenever its settings change, and the editor stays where it is meanwhile.
import { fork } from 'node:child_process'
import { createInterface } from 'node:readline'
import { stripVTControlCharacters } from 'node:util'
import { StartError } from './errors.js'

/** So many lines of what it writes tell why it has ended. */
const MANY = 200
const MOMENT = 300
const WRONG = /^\w*Error: /
/** What the last mistake is, without the places in the code. Nothing where none was told. */
export function mistakeIn(lines) {
  const all = lines.map(stripVTControlCharacters)
  const from = all.findLastIndex((one) => WRONG.test(one))
  const words = from < 0 ? [] : all.slice(from)
  const to = words.findIndex((one) => /^\s+at /.test(one))
  return words.slice(0, to < 0 ? undefined : to).join('\n').replace(WRONG, '').trim()
}

/**
 * @param {string} file what the process runs. It finds its settings in `process.env.TASWEER_SITE`
 * @param {object} how
 * @param {string} how.title what the framework is called
 * @param {{ root: string }} how.settings what the file is told
 * @param {NodeJS.ProcessEnv} how.env
 * @param {string[]} [how.before] what Node is told besides
 * @param {(line: string) => string | null} [how.line] what it writes comes here line by line, and goes on as this gives it back. The process then does not take the window of the person for its own
 * @param {(what: string, about: any) => void} how.heard what it tells of the pages that it makes
 * @returns {{ config: Promise<object>, ready: Promise<number>, gone: Promise<boolean>, say(message: object): void, stop(): void }} `config` is what the framework makes of the settings of the site, `ready` the port that it answers at,
 *   and `gone` tells whether it has ended by itself. Where the site has a mistake that the framework waits to see mended, `ready` fails, and the port comes to `heard` once there is one
 */
export function launch(file, { title, settings, env, before = [], line, heard }) {
  const out = line ? 'pipe' : 'inherit'
  const child = fork(file, [], { cwd: settings.root, execArgv: before, env: { ...env, TASWEER_SITE: JSON.stringify(settings) }, stdio: ['ignore', out, out, 'ipc'] })
  const last = []
  const pass = (to) => (text) => {
    if (last.push(text) > MANY) last.shift()
    const own = line(text)
    if (own !== null) to.write(`${own}\n`)
  }
  if (line) for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) createInterface({ input: from }).on('line', pass(to))
  const told = {}
  const hear = (name) => {
    const promise = new Promise((done, fail) => (told[name] = { done, fail }))
    promise.catch(() => {}) // Whoever waits for it hears of that too.
    return promise
  }
  const settle = (name, how, about) => {
    told[name]?.[how](about)
    delete told[name]
  }
  const fail = (why) => {
    for (const name of Object.keys(told)) settle(name, 'fail', new StartError(why))
  }
  const [config, ready] = [hear('config'), hear('ready')]
  child.on('message', ({ failed, broken, ...message }) => {
    if (failed) fail(`${title} не запустился. ${failed}`)
    if (broken) settle('ready', 'fail', Object.assign(new StartError(broken), { waits: true }))
    for (const [name, about] of Object.entries(message)) name in told ? settle(name, 'done', about) : heard(name, about)
  })
  let isStopped = false
  const gone = new Promise((done) => {
    child.on('exit', async () => {
      // What it has written may still be on its way, and others that it has started may keep the line open.
      await Promise.race([new Promise((done) => child.on('close', done)), new Promise((done) => setTimeout(done, MOMENT))])
      fail(`${title} не запустился. ${mistakeIn(last)}`.trim())
      done(!isStopped)
    })
  })
  const stop = () => {
    isStopped = true
    // The site may have a way of its own to take leave, and stay. Without a line to here the framework ends in any case.
    if (child.connected) child.disconnect()
    child.kill()
  }
  // It may be about to end.
  const say = (message) => void (child.connected && child.send(message, () => {}))
  return { config, ready, gone, say, stop }
}

/**
 * Something that may be begun anew while the last beginning is not over: settings are saved while the site starts. Whoever waits for one that has made room
 * for another gets what comes of that.
 * @template T
 * @param {() => Promise<T>} begin
 * @returns {() => Promise<T>}
 */
export function latest(begin) {
  let last = null
  return () => {
    const mine = begin().catch((error) => {
      if (last === mine) throw error
      return last
    })
    return (last = mine)
  }
}
