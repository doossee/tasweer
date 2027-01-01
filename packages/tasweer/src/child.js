// A framework in a process of its own. It is started anew whenever its settings change, and the editor stays where it is meanwhile.
import { fork } from 'node:child_process'
import { StartError } from './errors.js'

/**
 * @param {string} file what the process runs. It finds its settings in `process.env.TASWEER_SITE`
 * @param {object} how
 * @param {string} how.title what the framework is called
 * @param {{ root: string }} how.settings what the file is told
 * @param {NodeJS.ProcessEnv} how.env
 * @param {string[]} [how.before] what Node is told besides
 * @param {(what: string, about: any) => void} how.heard what it tells of the pages that it makes
 * @returns {{ config: Promise<object>, ready: Promise<number>, gone: Promise<boolean>, say(message: object): void, stop(): void }} `config` is what the framework makes of the settings of the site, `ready` the port that it answers at,
 *   and `gone` tells whether it has ended by itself. Where the site has a mistake that the framework waits to see mended, `ready` fails, and the port comes to `heard` once there is one
 */
export function launch(file, { title, settings, env, before = [], heard }) {
  const child = fork(file, [], { cwd: settings.root, execArgv: before, env: { ...env, TASWEER_SITE: JSON.stringify(settings) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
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
    child.on('exit', () => {
      fail(`${title} не запустился.`)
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
