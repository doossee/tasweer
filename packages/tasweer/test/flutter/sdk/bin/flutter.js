// Stands for the tool of Flutter: it runs in the copy of an app, makes nothing of it, and writes down what it is asked for. A line with BROKEN in it is code that cannot be made into an app, and so is one that asks for a package
// that is not there. Of what the app takes along it knows nothing but a list of letters and an empty one of files, as they were at the beginning, as an older Flutter does.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import readline from 'node:readline'

const args = process.argv.slice(2)
const say = (message) => console.log(JSON.stringify([message]))
const note = (what) => fs.appendFileSync(path.join('.dart_tool', 'asked.txt'), `${what}\n`)
function broken() {
  const { packages } = JSON.parse(fs.readFileSync(path.join('.dart_tool', 'package_config.json'), 'utf8'))
  const refused = ['BROKEN', ...(fs.existsSync(path.join('.dart_tool', 'refuses.txt')) ? [fs.readFileSync(path.join('.dart_tool', 'refuses.txt'), 'utf8')] : [])]
  const wrongIn = (line) => {
    const [, uri, name] = /^import '(package:(\w+)\/[^']+)'/.exec(line) ?? []
    return refused.find((words) => line.includes(words)) ?? (name && !packages.some((one) => one.name === name) ? uri : null)
  }
  for (const name of fs.readdirSync('lib', { recursive: true }).filter((one) => one.endsWith('.dart'))) {
    const file = path.posix.join('lib', name)
    for (const [i, line] of fs.readFileSync(file, 'utf8').split('\n').entries()) if (wrongIn(line)) return `${file}:${i + 1}:1: Error: Not found: '${wrongIn(line)}'.`
  }
  return null
}

note('run')
// The first build takes a while, and a test says when it is over.
while (process.env.TOOL_WAITS && !fs.existsSync(process.env.TOOL_WAITS)) await new Promise((done) => setTimeout(done, 20))
const first = broken()
if (first) {
  console.log(first)
  console.log('Failed to compile application.')
  process.exit(1)
}
const letters = JSON.stringify([{ family: 'MaterialIcons', fonts: [{ asset: 'fonts/MaterialIcons-Regular.otf' }] }])
/** A list with nothing in it, the way Flutter writes it. */
const files = JSON.stringify(Buffer.from([13, 0]).toString('base64'))
const answer = (req, res) => {
  if (!req.url.startsWith('/assets/')) return res.end('app')
  // As when it is writing a file anew that somebody asks for.
  if (fs.existsSync(path.join('.dart_tool', 'hangs.txt'))) {
    fs.rmSync(path.join('.dart_tool', 'hangs.txt'))
    return void req.socket.destroy()
  }
  if (req.url === '/assets/AssetManifest.bin.json') return res.end(files)
  if (req.url !== '/assets/FontManifest.json') return res.writeHead(404).end()
  res.writeHead(req.headers['if-none-match'] === 'one' ? 304 : 200, { etag: 'one' }).end(req.headers['if-none-match'] === 'one' ? '' : letters)
}
http.createServer(answer).listen(Number(args[args.indexOf('--web-port') + 1]), '127.0.0.1', () => {
  say({ event: 'app.start', params: { appId: 'app' } })
  say({ event: 'app.started', params: { appId: 'app' } })
})
for await (const line of readline.createInterface({ input: process.stdin })) {
  const [{ id, params }] = JSON.parse(line)
  // As when the system has taken its memory away.
  if (fs.existsSync(path.join('.dart_tool', 'dies.txt'))) {
    fs.rmSync(path.join('.dart_tool', 'dies.txt'))
    process.exit(1)
  }
  note(params.fullRestart ? 'restart' : 'reload')
  const problem = broken()
  if (problem) console.log(problem)
  say({ id, result: problem ? { code: 1, message: 'Try again after fixing the above error(s).' } : { code: 0, message: 'ok' } })
}
