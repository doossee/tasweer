// The server's end of a web socket, as much of it as the pages of an app need: whole messages of any length, both ways.
import { createHash } from 'node:crypto'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const [MORE, TEXT, BYTES, CLOSE, PING, PONG] = [0, 1, 2, 8, 9, 10]
/** Nobody sends a longer one from a page of his own. */
const LONGEST = 1 << 28

function frame(kind, data) {
  const { length } = data
  const head = Buffer.alloc(length < 126 ? 2 : length < 1 << 16 ? 4 : 10)
  head[0] = 0x80 | kind
  if (length < 126) head[1] = length
  else if (length < 1 << 16) head.writeUInt16BE(length, (head[1] = 126) && 2)
  else head.writeBigUInt64BE(BigInt(length), (head[1] = 127) && 2)
  return Buffer.concat([head, data])
}

export class PageSocket {
  /**
   * Answers the request that a web socket begins with.
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:stream').Duplex} socket
   * @param {Buffer} head what has come right after the request
   * @param {{ heard(message: string | Buffer): void, ended?(): void }} on
   */
  constructor(req, socket, head, { heard, ended = () => {} }) {
    this.socket = socket
    this.heard = heard
    this.rest = head
    /** The parts of a message that has not come to its end. */
    this.parts = null
    const accepted = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accepted}\r\n\r\n`)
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
      // A page masks all that it says.
      if (!(second & 128) || length > LONGEST) return void this.socket.destroy()
      if (this.rest.length < at + 4 + length) return
      const mask = this.rest.subarray(at, at + 4)
      const data = Buffer.from(this.rest.subarray(at + 4, at + 4 + length))
      for (let i = 0; i < length; i++) data[i] ^= mask[i & 3]
      this.rest = this.rest.subarray(at + 4 + length)
      this.#take(first & 15, Boolean(first & 128), data)
    }
  }
  #take(kind, isLast, data) {
    if (kind === CLOSE) return void this.socket.end(frame(CLOSE, data.subarray(0, 2)))
    if (kind === PING) return void this.socket.write(frame(PONG, data))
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

  /** @returns {boolean} whether the page keeps up; if not, `drained` says when it does again */
  say(message) {
    if (this.socket.destroyed || this.socket.writableEnded) return true
    return typeof message === 'string' ? this.socket.write(frame(TEXT, Buffer.from(message))) : this.socket.write(frame(BYTES, message))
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
    if (!this.socket.destroyed && !this.socket.writableEnded) this.socket.end(frame(CLOSE, Buffer.from([3, 232])))
  }
}
