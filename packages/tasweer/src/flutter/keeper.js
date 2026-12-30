// The first page that the tool hears of, and one that never closes. It shows nothing, and says yes to all that it is asked.
// Of two pages that come first at the same moment the tool lets only one run the app, and the other stays white: as when a computer and
// a phone stand side by side. And before Flutter 3.47 it forgets an app a little while after its last page has closed, and leaves the next one waiting.
import { randomUUID } from 'node:crypto'
import { visit } from './socket.js'

/** The tool begins all that it needs for finding faults when its first page comes, and that takes it about a second. */
const PATIENCE = 10_000

/** Whether a version is older than another one: `25.1.0+2` than 27.0.1. */
const isBefore = (version, ...other) => {
  const own = version.split(/[.+-]/).map(Number)
  const at = other.findIndex((n, i) => n !== own[i])
  return at >= 0 && own[at] < other[at]
}

/** The answers by what is asked. */
const ANSWERS = { HotReloadRequest: 'HotReloadResponse', HotRestartRequest: 'HotRestartResponse', ServiceExtensionRequest: 'ServiceExtensionResponse' }

/** Messages are lists: `["HotReloadRequest", "id", "1"]` in the older versions, and `["HotReloadRequest", { "id": "1" }]` after them. */
const writeMessage = (isFlat, name, said) => JSON.stringify(isFlat ? [name, ...Object.entries(said).flat()] : [name, said])
const readMessage = (text) => {
  const message = JSON.parse(text)
  return Array.isArray(message) ? message : []
}

/**
 * What to answer to a message of the tool, or null when it waits for nothing.
 * @param {string} text
 */
export function answerTo(text) {
  const [name, ...said] = readMessage(text)
  if (!Object.hasOwn(ANSWERS, name)) return null
  const isFlat = typeof said[0] !== 'object'
  const id = isFlat ? said[said.indexOf('id') + 1] : said[0].id
  const result = name === 'ServiceExtensionRequest' ? (isFlat ? { resultJson: '{}' } : { result: {} }) : {}
  return writeMessage(isFlat, ANSWERS[name], { id, success: true, ...result })
}

/** How a page tells the tool that it is there, out of the script that every page of the app begins with. */
export function greetingIn(script) {
  const told = Object.fromEntries([...script.matchAll(/window\.\$(\w+) = "([^"]+)"/g)].map(([, name, value]) => [name, value]))
  const { dwdsVersion: version, dwdsDevHandlerPath: socket, dartAppId: appId, dartEntrypointPath: entrypointPath } = told
  if (!version || !socket || !appId) return null
  return { socket, hello: () => writeMessage(isBefore(version, 26, 2, 4), 'ConnectRequest', { appId, instanceId: randomUUID(), entrypointPath }) }
}

/**
 * Stays with the app for as long as the tool runs it. Comes back when the tool has let it in, and is ready for the pages that people see.
 * @param {string} address of the tool
 * @param {() => boolean} isOpen
 */
export async function keep(address, isOpen, patience = PATIENCE) {
  const script = await fetch(`${address}/main_module.bootstrap.js`).then((res) => (res.ok ? res.text() : ''), () => '')
  const greeting = greetingIn(script)
  if (!greeting) return
  const come = () =>
    new Promise((done) => {
      let [page, isIn] = [null, false]
      const over = setTimeout(() => (page?.close(), done()), patience)
      const heard = (message) => {
        const text = String(message)
        const answer = answerTo(text)
        if (answer) page.say(answer)
        if (readMessage(text)[0] !== 'RunRequest') return
        isIn = true
        clearTimeout(over)
        done()
      }
      const ended = () => {
        clearTimeout(over)
        done()
        // A tool that has never let it in has another way of doing this. The app can do without.
        if (isIn && isOpen()) setTimeout(() => isOpen() && come(), 1000).unref()
      }
      visit(greeting.socket, { heard, ended }).then((end) => (page = end).say(greeting.hello()), ended)
    })
  await come()
}
