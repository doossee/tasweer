// A page's end of the line to the server, for tests: no browser is there, and not every Node has one of its own.
import { randomBytes } from 'node:crypto'
import http from 'node:http'

/** What a page says is covered, and what a server says is not. */
export function covered(kind, text) {
  const [bytes, mask] = [Buffer.from(text), randomBytes(4)]
  const size = bytes.length < 126 ? Buffer.from([0x80 | bytes.length]) : Buffer.from([0x80 | 126, bytes.length >> 8, bytes.length & 255])
  return Buffer.concat([Buffer.from([0x80 | kind]), size, mask, bytes.map((byte, i) => byte ^ mask[i % 4])])
}

/**
 * @param {string} url
 * @param {Record<string, string>} [headers]
 * @returns {Promise<{ socket: import('node:net').Socket, heard: { event: string, data: object }[], raw: Buffer[], say(event: string, data?: object): void }>}
 */
export function lineTo(url, headers = {}) {
  return new Promise((done, fail) => {
    const asked = http.get(url, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } })
    asked.on('error', fail)
    asked.on('response', (res) => (res.destroy(), fail(new Error(`ответ ${res.statusCode}`))))
    asked.on('upgrade', (res, socket, head) => {
      const [heard, raw] = [[], []]
      let bytes = Buffer.alloc(0)
      const read = (more) => {
        for (bytes = Buffer.concat([bytes, more]); bytes.length > 1; ) {
          const [size, from] = bytes[1] < 126 ? [bytes[1], 2] : bytes[1] === 126 ? [bytes.readUInt16BE(2), 4] : [Number(bytes.readBigUInt64BE(2)), 10]
          if (bytes.length < from + size) return
          const [kind, said] = [bytes[0] & 15, bytes.subarray(from, from + size)]
          raw.push({ kind, said })
          if (kind === 1) heard.push(JSON.parse(said))
          bytes = bytes.subarray(from + size)
        }
      }
      read(head)
      socket.on('data', read).on('error', () => {})
      done({ socket, heard, raw, answer: res.headers, say: (event, data) => socket.write(covered(1, JSON.stringify({ event, data }))) })
    })
  })
}
