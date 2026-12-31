// Both ends of a web socket, as much of it as the pages of an app and the tool that runs it need: whole messages of any length, both ways.
import { createHash, randomBytes } from 'node:crypto'
import { request } from 'node:http'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const [MORE, TEXT, BYTES, CLOSE, PING, PONG] = [0, 1, 2, 8, 9, 10]
/** Nobody sends a longer one from a page of his own. */
const LONGEST = 1 << 28

/** Mixes the bytes with those of the mask, or takes them apart again. */
function mix(data, mask) {
  const all = Buffer.from(data)
  for (let i = 0; i < all.length; i++) all[i] ^= mask[i & 3]
  return all
}

function frame(kind, data, mask) {
  const { length } = data
  const head = Buffer.alloc(length < 126 ? 2 : length < 1 << 16 ? 4 : 10)
  head[0] = 0x80 | kind
  if (length < 126) head[1] = length
  else if (length < 1 << 16) head.writeUInt16BE(length, (head[1] = 126) && 2)
  else head.writeBigUInt64BE(BigInt(length), (head[1] = 127) && 2)
  if (!mask) return Buffer.concat([head, data])
  head[1] |= 0x80
  return Buffer.concat([head, mask, mix(data, mask)])
}

/** @typedef {{ heard(message: string | Buffer): void, ended?(): void }} On */

/** One end of a socket that both sides have agreed on. */
class End {
  /**
   * @param {import('node:stream').Duplex} socket
   * @param {Buffer} head what has come right after the agreement
   * @param {On} on
   * @param {boolean} isPage A page masks all that it says, and a server never does.
   */
  constructor(socket, head, { heard, ended = () => {} }, isPage) {
    this.socket = socket
    this.heard = heard
    this.isPage = isPage
    this.rest = head
    /** The parts of a message that has not come to its end. */
    this.parts = null
    socket.setNoDelay?.(true)
    socket.on('data', (data) => {
      this.rest = this.rest.length ? Buffer.concat([this.rest, data]) : data
      this.#read()
    })
    socket.once('error', () => socket.destroy())
    socket.once('close', ended)
    if (head.length) setImmediate(() => this.#read())
  }

  #read() {
    while (!this.socket.destroyed && this.rest.length >= 2) {
      const [first, second] = this.rest
      let [length, at] = [second & 127, 2]
      if (length === 126) {
        if (this.rest.length < 4) return
        ;[length, at] = [this.rest.readUInt16BE(2), 4]
      } else if (length === 127) {
        if (this.rest.length < 10) return
        ;[length, at] = [Number(this.rest.readBigUInt64BE(2)), 10]
      }
      const isMasked = Boolean(second & 128)
      if (isMasked === this.isPage || length > LONGEST) return void this.socket.destroy()
      const from = isMasked ? at + 4 : at
      if (this.rest.length < from + length) return
      const data = isMasked ? mix(this.rest.subarray(from, from + length), this.rest.subarray(at, from)) : this.rest.subarray(from, from + length)
      this.rest = this.rest.subarray(from + length)
      this.#take(first & 15, Boolean(first & 128), data)
    }
  }
  #take(kind, isLast, data) {
    if (kind === CLOSE) return void this.socket.end(this.#framed(CLOSE, data.subarray(0, 2)))
    if (kind === PING) return void this.socket.write(this.#framed(PONG, data))
    if (kind === PONG) return
    if (kind !== MORE) this.parts = { kind, all: [] }
    if (!this.parts) return void this.socket.destroy()
    this.parts.all.push(data)
    if (!isLast) return
    const { kind: is, all } = this.parts
    this.parts = null
    const whole = all.length === 1 ? all[0] : Buffer.concat(all)
    this.heard(is === TEXT ? whole.toString() : whole)
  }

  #framed(kind, data) {
    return frame(kind, data, this.isPage ? randomBytes(4) : undefined)
  }

  /** @returns {boolean} whether the other side keeps up; if not, `drained` says when it does again */
  say(message) {
    if (this.socket.destroyed || this.socket.writableEnded) return true
    return this.socket.write(typeof message === 'string' ? this.#framed(TEXT, Buffer.from(message)) : this.#framed(BYTES, message))
  }
  drained(run) {
    this.socket.once('drain', run)
  }
  /** Hears nothing more until `isOn` again. */
  hear(isOn) {
    if (isOn) this.socket.resume()
    else this.socket.pause()
  }
  close() {
    if (!this.socket.destroyed && !this.socket.writableEnded) this.socket.end(this.#framed(CLOSE, Buffer.from([3, 232])))
  }
}

/** The server's end. */
export class PageSocket extends End {
  /**
   * Answers the request that a web socket begins with.
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:stream').Duplex} socket
   * @param {Buffer} head
   * @param {On} on
   */
  constructor(req, socket, head, on) {
    const accepted = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accepted}\r\n\r\n`)
    super(socket, head, on, false)
  }
}

/**
 * Calls a server as a page does. Node 20 has nothing of its own for that.
 * @param {string} address
 * @param {On} on
 * @param {Record<string, string>} [own] headers beside those of a socket
 * @returns {Promise<End>}
 */
export const visit = (address, on, own) =>
  new Promise((done, fail) => {
    const { hostname, port, pathname, search } = new URL(address)
    const headers = { ...own, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': randomBytes(16).toString('base64'), 'sec-websocket-version': '13' }
    request({ hostname, port, path: pathname + search, headers })
      .once('upgrade', (_, socket, head) => done(new End(socket, head, on, true)))
      .once('response', (res) => (res.destroy(), fail(new Error(`${address}: ${res.statusCode}`))))
      .once('error', fail)
      .end()
  })
