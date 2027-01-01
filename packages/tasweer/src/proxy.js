// Hands what a browser asks for on to another server of this computer: one that a framework runs in a process of its own.
import http from 'node:http'
import net from 'node:net'

const HOST = '127.0.0.1'
/** These are about one line, and not about what goes over it. */
const OF_LINE = ['connection', 'keep-alive', 'transfer-encoding', 'proxy-connection']

/**
 * @param {number} port
 * @param {(error: Error) => string} [failed] what to say when that server does not answer
 * @param {(headers: import('node:http').IncomingHttpHeaders) => import('node:http').OutgoingHttpHeaders} [told] what to say to the browser in the place of its headers
 */
export function proxyTo(port, failed = (error) => error.message, told = (headers) => headers) {
  return {
    /** @param {(error: Error) => void} [unheard] what to do with a question for a page that has not reached that server at all: it has just ended, or it has closed a line that was kept open */
    request(req, res, unheard) {
      const out = http.request({ host: HOST, port, method: req.method, path: req.url, headers: req.headers }, (answer) => {
        // Somebody else has answered meanwhile.
        if (res.writableEnded) return void answer.destroy()
        const headers = { ...told(answer.headers) }
        for (const name of OF_LINE) delete headers[name]
        res.writeHead(answer.statusCode, answer.statusMessage, headers)
        // The first words of a page may come long before the last ones.
        res.flushHeaders()
        answer.pipe(res)
        answer.on('error', () => res.destroy())
      })
      out.on('error', (error) => {
        if (res.writableEnded) return
        if (res.headersSent || res.destroyed) return void res.destroy()
        const isLost = error.code === 'ECONNREFUSED' || (error.code === 'ECONNRESET' && out.reusedSocket)
        if (unheard && isLost && /^(GET|HEAD)$/.test(req.method)) return unheard(error)
        res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end(failed(error))
      })
      res.on('close', () => out.destroy())
      req.pipe(out)
    },
    /** A line that stays open, for news about the code. */
    upgrade(req, socket, head) {
      const out = net.connect(port, HOST, () => {
        const lines = req.rawHeaders.flatMap((name, i) => (i % 2 ? [] : [`${name}: ${req.rawHeaders[i + 1]}`]))
        out.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${lines.join('\r\n')}\r\n\r\n`)
        if (head.length) out.write(head)
        out.pipe(socket)
        socket.pipe(out)
      })
      socket.on('end', () => out.destroy())
      for (const [one, other] of [[out, socket], [socket, out]]) for (const event of ['error', 'close']) one.on(event, () => other.destroy())
    },
  }
}
