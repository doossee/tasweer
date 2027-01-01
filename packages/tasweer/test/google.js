// A stand-in for Google Fonts. Its files are fonts as small as can be, with a few letters.
import http from 'node:http'
import { SCRIPTS } from '../src/flutter/alphabets.js'

const [u16, u32] = [(...all) => Buffer.concat(all.map((n) => Buffer.from([n >> 8 & 255, n & 255]))), (...all) => Buffer.concat(all.map((n) => Buffer.from([n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255])))]
/**
 * A file of TrueType that has a drawing for these letters, and for nothing else.
 * @param {string} letters
 * @param {{ isOld?: boolean }} [how] `isOld`: the list of them is one that knows only the first 65 536 signs
 */
export function fontWith(letters, { isOld = false } = {}) {
  const codes = [...new Set([...letters].map((one) => one.codePointAt(0)))].sort((a, b) => a - b)
  const many = codes.length + 1
  const list = isOld
    ? u16(4, 16 + many * 8, 0, many * 2, 0, 0, 0, ...codes, 0xffff, 0, ...codes, 0xffff, ...Array(many * 2).fill(0))
    : Buffer.concat([u16(12, 0), u32(16 + codes.length * 12, 0, codes.length, ...codes.flatMap((code, i) => [code, code, i + 1]))])
  const table = Buffer.concat([u16(0, 1, 3, isOld ? 1 : 10), u32(12), list])
  return Buffer.concat([u32(0x00010000), u16(1, 0, 0, 0), Buffer.from('cmap'), u32(0, 28, table.length), table])
}
/** All letters of some alphabets that the editor looks for in a font. */
export const lettersOf = (...scripts) => scripts.map((script) => SCRIPTS[script].letters).join('')

/**
 * Has the editor ask this one instead of Google, as long as a test goes on.
 * @param {{ lacking?: string[] }} [how] `lacking` are families that it knows nothing of
 * @returns {Promise<{ asked: string[], stop(): void }>} `asked` are the faces that were fetched: `Lobster 400`, `Inter 700 italic`. After `stop` nobody answers any more
 */
export async function standInGoogle(t, { lacking = [] } = {}) {
  const asked = []
  const server = http.createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    const family = searchParams.get('family') ?? ''
    const [name, , tuples = ''] = family.split(/(:ital,wght@)/)
    if (pathname === '/css2' && !lacking.includes(name)) {
      const faces = tuples.split(';').map((one) => one.split(','))
      const rule = ([slant, weight]) => `@font-face {\n  font-family: '${name}';\n  font-style: ${slant === '1' ? 'italic' : 'normal'};\n  font-weight: ${weight};\n  src: url(http://${req.headers.host}/files/${encodeURIComponent(`${name} ${weight}${slant === '1' ? ' italic' : ''}`)}) format('truetype');\n}\n`
      return void res.end(faces.map(rule).join(''))
    }
    if (pathname === '/download/list') return void res.end(`)]}'\n${JSON.stringify({ manifest: { files: [{ filename: 'OFL.txt', contents: `The terms of ${family}` }] } })}`)
    const [, file] = /^\/files\/(.+)$/.exec(pathname) ?? []
    if (!file) return void res.writeHead(400).end()
    asked.push(decodeURIComponent(file))
    res.end(Buffer.concat([fontWith(lettersOf('Latn', 'Cyrl')), Buffer.from(file)]))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  process.env.TASWEER_FONTS = `http://127.0.0.1:${server.address().port}`
  const stop = () => {
    server.closeAllConnections()
    server.close()
  }
  t.after(stop)
  return { asked, stop }
}
