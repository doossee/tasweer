// Lines to servers. An app on a phone opens them itself: for its requests, for a certificate of its own, for a protocol that no browser knows.
// A page can only have a web socket, so it has one to here for each line, and the line itself goes out from here. See app/line.dart.
import dns from 'node:dns'
import http from 'node:http'
import net from 'node:net'
import tls from 'node:tls'
import { homeOf } from './outside.js'
import { PageSocket } from './socket.js'

/** The page asks for a line here. */
export const LINE = '/__tasweer/flutter/line'

/** What a certificate says of itself, in the words that Dart has for it. */
function aboutOf(certificate) {
  if (!certificate?.raw) return null
  const line = (of = {}) => Object.entries(of).flatMap(([name, value]) => [value].flat().map((one) => `/${name}=${one}`)).join('')
  const { subject, issuer, valid_from: since, valid_to: until, raw, fingerprint = '' } = certificate
  return { subject: line(subject), issuer: line(issuer), since: Date.parse(since), until: Date.parse(until), der: raw.toString('base64'), sha1: fingerprint.replaceAll(':', '') }
}

/** Why a certificate is not good, in the words that Dart gives an app. */
const DOUBTS = {
  DEPTH_ZERO_SELF_SIGNED_CERT: 'self signed certificate', SELF_SIGNED_CERT_IN_CHAIN: 'self signed certificate in certificate chain',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'unable to get local issuer certificate', UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'unable to get local issuer certificate',
  UNABLE_TO_GET_ISSUER_CERT: 'unable to get issuer certificate', CERT_HAS_EXPIRED: 'certificate has expired', CERT_NOT_YET_VALID: 'certificate is not yet valid',
  ERR_TLS_CERT_ALTNAME_INVALID: 'Hostname mismatch',
}
/** The same for a line that could not be made safe at all. */
const unsafely = ({ code = '', message }) => {
  const [, name] = /^ERR_(?:SSL|TLS)_(\w+)/.exec(code) ?? []
  return name ? `${name}(tls_record.cc:127)` : /wrong version number/i.test(message) ? 'WRONG_VERSION_NUMBER(tls_record.cc:127)' : /^E(PROTO|RR_)/.test(code) ? message : null
}

/** A proxy that the settings of the computer name for other computers, or null. */
function proxyFor(host) {
  const { env } = process
  const told = env.https_proxy || env.HTTPS_PROXY
  if (!told || net.isIP(host) || !host.includes('.') || !URL.canParse(told)) return null
  const apart = (env.no_proxy || env.NO_PROXY || '').split(',').map((name) => name.trim().replace(/^\*?\./, '')).filter(Boolean)
  return apart.some((name) => name === '*' || host === name || host.endsWith(`.${name}`)) ? null : new URL(told)
}
/** A line to a server. @returns {Promise<net.Socket>} */
const lineTo = ({ host, port }, begun) =>
  new Promise((done, failed) => {
    const go = () => {
      const line = net.connect({ host, port, allowHalfOpen: true })
      begun(line)
      line.setNoDelay(true)
      line.once('error', failed).once('connect', () => {
        line.off('error', failed)
        done(line)
      })
    }
    const proxy = proxyFor(host)
    if (!proxy) return go()
    const { hostname, port: at, username, password } = proxy
    const who = username && { 'proxy-authorization': `Basic ${Buffer.from(`${decodeURIComponent(username)}:${decodeURIComponent(password)}`).toString('base64')}` }
    const asked = http.request({ host: hostname, port: at || 80, method: 'CONNECT', path: `${host}:${port}`, headers: { host: `${host}:${port}`, ...who } })
    begun(asked)
    asked.once('connect', ({ statusCode }, line, head) => {
      if (head.length) line.unshift(head)
      if (statusCode === 200) return done(line)
      line.destroy()
      go()
    })
    asked.once('error', go).end()
  })

/**
 * @typedef {object} Safe how a line is made safe
 * @property {string} name the server that has to be at the other end
 * @property {string[]} [protocols]
 * @property {string[]} [trusted] certificates that the app brings
 * @property {boolean} [isOnly] whether only those are good
 * @property {{ chain: string, key: string, password?: string }} [own] the certificate of the app itself
 */

/** A certificate and its key are two texts, or one pack of numbers has both. */
const selfOf = ({ chain, key, password }) => (/-----BEGIN/.test(key) ? { cert: chain, key, passphrase: password } : { pfx: Buffer.from(key, 'base64'), passphrase: password })

/**
 * Holds the other end of a line for a page.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:stream').Duplex} socket
 * @param {Buffer} head
 * @param {(host: string) => boolean} isOurs whether Tasweer goes by that name
 */
export function holdLine(req, socket, head, isOurs) {
  // Any page may open a web socket to any server, and only those of the app may go out from here.
  const { host: at, origin } = req.headers
  if (!isOurs(at) || origin !== `http://${at}`) return void socket.end('HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n')
  /** The line, once it stands. */
  let line = null
  let isOver = false
  /** Waits for the word of the app about a certificate that nobody vouches for. */
  let doubt = null
  const tell = (what) => page.say(JSON.stringify(what))
  const fail = (error) => {
    if (isOver) return
    isOver = true
    const unsafe = error.doubt ?? unsafely(error)
    tell(unsafe ? { failed: 'UNSAFE', said: unsafe } : { failed: error.code ?? '', said: error.message })
    page.close()
  }
  /** Lets what comes through go on to the page, no faster than the page takes it. */
  const flow = () => {
    line.on('data', (data) => {
      if (page.say(data)) return
      line.pause()
      page.drained(() => line?.resume())
    })
    line.once('end', () => tell({ ended: true }))
    line.once('close', () => page.close())
  }
  const stand = ({ certificate = null } = {}) => {
    flow()
    const { address, port } = line.address() ?? {}
    tell({ open: { address: line.remoteAddress, port: line.remotePort, from: { address, port }, protocol: line.alpnProtocol || null, certificate } })
  }
  /** @param {Safe} how */
  const makeSafe = ({ name, protocols, trusted = [], isOnly, own }) => {
    line.on('error', () => {})
    const ca = [...(isOnly ? [] : tls.rootCertificates), ...trusted]
    let safe
    try {
      // The app is asked about a bad certificate, as on a phone. Until it has said yes nothing goes through.
      safe = tls.connect({
        socket: line, rejectUnauthorized: false, ...(net.isIP(name) ? {} : { servername: name }), ...(protocols?.length && { ALPNProtocols: protocols }),
        ...((trusted.length || isOnly) && { ca }), ...(own && selfOf(own)),
      })
    } catch (error) {
      return fail(error)
    }
    line = safe
    safe.once('error', fail)
    safe.once('secureConnect', () => {
      const certificate = aboutOf(safe.getPeerCertificate())
      if (safe.authorized) return stand({ certificate })
      const { authorizationError: why } = safe
      doubt = (isGood) => {
        doubt = null
        if (isGood) return stand({ certificate })
        fail({ doubt: `CERTIFICATE_VERIFY_FAILED: ${DOUBTS[why?.code ?? why] ?? why?.message ?? why}(handshake.cc:393)` })
        safe.destroy()
      }
      tell({ doubt: certificate })
    })
  }
  /** Where a server is. It goes the way of the line to it when only a proxy knows that. */
  const find = (host, family) => dns.lookup(homeOf(host), { all: true, family }, (error, all = []) => {
    // A computer that has a name twice in its own list gives the same address twice.
    const found = [...new Set(all.map(({ address }) => address))]
    tell({ found: found.length || !proxyFor(host) ? found : ['192.0.2.1'] })
    page.close()
  })
  const page = new PageSocket(req, socket, head, {
    heard(message) {
      if (typeof message !== 'string') {
        if (!line?.write(message) && line) {
          page.hear(false)
          line.once('drain', () => page.hear(true))
        }
        return
      }
      const { find: host, family, to, safe, isGood, end } = JSON.parse(message)
      if (host) find(host, family)
      else if (to) {
        lineTo({ host: homeOf(to.host), port: to.port }, (one) => (line = one)).then((one) => {
          line = one
          if (isOver) return void one.destroy()
          if (safe) return makeSafe(safe)
          one.once('error', fail)
          stand()
        }, fail)
      } else if (safe && line) {
        for (const event of ['data', 'end', 'close', 'error']) line.removeAllListeners(event)
        makeSafe(safe)
      } else if (isGood !== undefined) doubt?.(isGood)
      else if (end) line?.end()
    },
    ended() {
      isOver = true
      line?.destroy()
      line = null
    },
  })
}
