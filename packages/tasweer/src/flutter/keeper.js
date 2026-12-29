// Before Flutter 3.47 the tool forgets an app a little while after its last page has closed, and leaves the next page waiting for ever.
// This stands for a page that never closes. It shows nothing, and says yes to all that it is asked.
import { randomUUID } from 'node:crypto'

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

/**
 * What to answer to a message of the tool, or null when it waits for nothing.
 * @param {string} text
 */
export function answerTo(text) {
  const message = JSON.parse(text)
  const [name, ...said] = Array.isArray(message) ? message : []
  if (!Object.hasOwn(ANSWERS, name)) return null
  const isFlat = typeof said[0] !== 'object'
  const id = isFlat ? said[said.indexOf('id') + 1] : said[0].id
  const result = name === 'ServiceExtensionRequest' ? (isFlat ? { resultJson: '{}' } : { result: {} }) : {}
  return writeMessage(isFlat, ANSWERS[name], { id, success: true, ...result })
}

/** How a page tells the tool that it is there, out of the script that every page of the app begins with. Null where the tool can do without. */
export function greetingIn(script) {
  const told = Object.fromEntries([...script.matchAll(/window\.\$(\w+) = "([^"]+)"/g)].map(([, name, value]) => [name, value]))
  const { dwdsVersion: version, dwdsDevHandlerPath: socket, dartAppId: appId, dartEntrypointPath: entrypointPath } = told
  if (!version || !socket || !appId || !isBefore(version, 27, 0, 1)) return null
  return { socket, hello: () => writeMessage(isBefore(version, 26, 2, 4), 'ConnectRequest', { appId, instanceId: randomUUID(), entrypointPath }) }
}

/**
 * Stays with the app for as long as the tool runs it.
 * @param {string} address of the tool
 * @param {() => boolean} isOpen
 */
export async function keep(address, isOpen) {
  const script = await fetch(`${address}/main_module.bootstrap.js`).then((res) => (res.ok ? res.text() : ''), () => '')
  const greeting = greetingIn(script)
  // Older versions of Node have no sockets of this kind. The app can do without, for as long as a page of it is open.
  if (!greeting || typeof WebSocket === 'undefined') return
  const connect = () => {
    const socket = new WebSocket(greeting.socket)
    socket.onopen = () => socket.send(greeting.hello())
    socket.onmessage = ({ data }) => {
      const answer = answerTo(String(data))
      if (answer) socket.send(answer)
    }
    socket.onerror = () => {}
    socket.onclose = () => isOpen() && setTimeout(() => isOpen() && connect(), 1000).unref()
  }
  connect()
}
