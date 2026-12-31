// Next in a process of its own. It is started anew whenever its settings change, and the editor stays where it is meanwhile.
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { StartError } from '../errors.js'

const RUN = fileURLToPath(new URL('./run.js', import.meta.url))

/**
 * @param {object} settings what run.js is told
 * @param {NodeJS.ProcessEnv} env
 * @param {(what: string, about: any) => void} heard what it tells of the pages that it makes
 * @returns {{ config: Promise<object>, ready: Promise<number>, gone: Promise<boolean>, stop(): void }} `config` is what Next makes of the settings of the site, `ready` the port that it answers at, and `gone` tells whether it has ended by itself
 */
export function launch(settings, env, heard) {
  const child = fork(RUN, [], { cwd: settings.root, execArgv: [], env: { ...env, TASWEER_NEXT: JSON.stringify(settings) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
  const told = {}
  const hear = (name) => {
    const promise = new Promise((done, fail) => (told[name] = { done, fail }))
    promise.catch(() => {}) // Whoever waits for it hears of that too.
    return promise
  }
  const fail = (why) => {
    for (const { fail } of Object.values(told)) fail(new StartError(why))
  }
  const [config, ready] = [hear('config'), hear('ready')]
  child.on('message', ({ failed, ...message }) => {
    if (failed) fail(`Next.js не запустился. ${failed}`)
    for (const [name, about] of Object.entries(message)) name in told ? told[name].done(about) : heard(name, about)
  })
  let isStopped = false
  const gone = new Promise((done) => {
    child.on('exit', () => {
      fail('Next.js не запустился.')
      done(!isStopped)
    })
  })
  const stop = () => {
    isStopped = true
    // The site may have a way of its own to take leave, and stay. Without a line to here Next ends in any case.
    if (child.connected) child.disconnect()
    child.kill()
  }
  return { config, ready, gone, stop }
}
