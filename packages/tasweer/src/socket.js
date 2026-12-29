// A line between the server and each page that is open. Vite has one of its own. A browser opens only six of the usual requests to a site
// at once, for all of its windows together, and one that never ends would hold one of them.
import { createHash } from 'node:crypto'

const KEY = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const [TEXT, CLOSE, PING, PONG] = [1, 8, 9, 10]
/** Nothing that a page has to say is as long as that. */
const MOST = 1 << 20

/** One message as it goes over the wire. A server does not cover what it says, and a page always does. */
function frame(kind, bytes) {
  const head = bytes.length < 126 ? Buffer.from([0x80 | kind, bytes.length]) : Buffer.alloc(bytes.length < 1 << 16 ? 4 : 10)
  if (bytes.length >= 126) {
    head[0] = 0x80 | kind
    head[1] = head.length === 4 ? 126 : 127
    head.length === 4 ? head.writeUInt16BE(bytes.length, 2) : head.writeBigUInt64BE(BigInt(bytes.length), 2)
  }
  return Buffer.concat([head, bytes])
}

const inWords = (event, data) => frame(TEXT, Buffer.from(JSON.stringify({ event, data })))

/** The next message of what has come. Null while a part of it is missing. */
function nextIn(bytes) {
  if (bytes.length < 2) return null
  let size = bytes[1] & 0x7f
  let at = 2
  if (size >= 126) {
    const wide = size === 126 ? 2 : 8
    if (bytes.length < at + wide) return null
    size = wide === 2 ? bytes.readUInt16BE(at) : Number(bytes.readBigUInt64BE(at))
    at += wide
  }
  const mask = bytes[1] & 0x80 ? bytes.subarray(at, (at += 4)) : null
  if (size > MOST) return { kind: CLOSE, rest: Buffer.alloc(0) }
  if (bytes.length < at + size) return null
  const said = Buffer.from(bytes.subarray(at, at + size))
  if (mask) for (let i = 0; i < said.length; i++) said[i] ^= mask[i % 4]
  return { kind: bytes[0] & 0x0f, said, rest: bytes.subarray(at + size) }
}

/** Pages of other sites may not listen, whatever address they have found for this computer. */
function isOwn({ headers: { origin, host } }, isAllowed) {
  try {
    return isAllowed(host) && (!origin || new URL(origin).host === host)
  } catch {
    return false
  }
}

/** @param {(event: string, data: any, answer: (event: string, data?: object) => void) => void} heard what a page says, and a way to answer only that one */
export function linesTo(heard) {
  const open = new Set()
  return {
    /** Answers a request to go over to the other protocol. `isAllowed` tells whether the site may be edited at an address. */
    accept(req, socket, head = Buffer.alloc(0), isAllowed = () => true) {
      const key = req.headers['sec-websocket-key']
      if (!key || !isOwn(req, isAllowed)) return void socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      const answer = createHash('sha1').update(key + KEY).digest('base64')
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${answer}\r\n\r\n`)
      socket.setTimeout?.(0)
      socket.setNoDelay?.(true)
      open.add(socket)
      const end = () => (open.delete(socket), socket.destroy())
      let bytes = head
      const read = (more) => {
        bytes = Buffer.concat([bytes, more])
        for (let one; (one = nextIn(bytes)); ) {
          bytes = one.rest
          if (one.kind === CLOSE) return end()
          if (one.kind === PING) socket.write(frame(PONG, one.said))
          if (one.kind !== TEXT) continue
          try {
            const { event, data } = JSON.parse(one.said)
            heard(event, data, (event, data = {}) => socket.write(inWords(event, data)))
          } catch {} // Not one of ours.
        }
      }
      socket.on('data', read)
      for (const event of ['error', 'close', 'end']) socket.on(event, end)
      if (head.length) read(Buffer.alloc(0))
    },
    send(event, data = {}) {
      const bytes = inWords(event, data)
      for (const socket of open) socket.write(bytes)
    },
    close() {
      for (const socket of open) socket.end(frame(CLOSE, Buffer.alloc(0)))
      open.clear()
    },
  }
}
