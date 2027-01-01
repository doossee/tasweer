// The port of a server that stands in front of a framework.
import net from 'node:net'
import { StartError } from './errors.js'

/** A framework goes on to the next number when somebody else is at this one, and so does this. */
const TRIED = 50

/** Somebody may be at a port at all addresses of the computer. A Mac would still give us the one of "localhost", and take it from them. */
async function isTaken(port) {
  for (const host of ['0.0.0.0', '::']) {
    const probe = net.createServer()
    const code = await new Promise((done) => probe.once('error', ({ code }) => done(code)).listen({ port, host, exclusive: true }, () => probe.close(() => done(null))))
    if (code === 'EADDRINUSE') return true
  }
  return false
}

/**
 * Takes the first port that is free.
 * @param {import('node:http').Server} server
 * @param {number} wanted
 * @param {boolean} isOnly whether no other one will do
 * @returns {Promise<number>}
 */
export async function listen(server, wanted, isOnly) {
  for (let port = wanted; ; port++) {
    try {
      if (await isTaken(port)) throw Object.assign(new Error('taken'), { code: 'EADDRINUSE' })
      await new Promise((done, fail) => server.once('error', fail).listen(port, 'localhost', () => (server.off('error', fail), done())))
      return port
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || isOnly || port >= wanted + TRIED) throw error.code === 'EADDRINUSE' ? new StartError(`порт ${port} занят другой программой.`) : error
    }
  }
}
