// Stands for the tool of Flutter: it runs in the copy of an app, makes nothing of it, and writes down what it is asked for. A line with BROKEN in it is code that cannot be made into an app.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import readline from 'node:readline'

const args = process.argv.slice(2)
const say = (message) => console.log(JSON.stringify([message]))
const note = (what) => fs.appendFileSync(path.join('.dart_tool', 'asked.txt'), `${what}\n`)
function broken() {
  for (const name of fs.readdirSync('lib', { recursive: true })) {
    const file = path.posix.join('lib', name)
    const line = name.endsWith('.dart') ? fs.readFileSync(file, 'utf8').split('\n').findIndex((one) => one.includes('BROKEN')) : -1
    if (line >= 0) return `${file}:${line + 1}:1: Error: Not found: 'BROKEN'.`
  }
  return null
}

note('run')
// The first build takes a while, and a test says when it is over.
while (process.env.TOOL_WAITS && !fs.existsSync(process.env.TOOL_WAITS)) await new Promise((done) => setTimeout(done, 20))
http.createServer((req, res) => res.end('app')).listen(Number(args[args.indexOf('--web-port') + 1]), '127.0.0.1', () => {
  say({ event: 'app.start', params: { appId: 'app' } })
  say({ event: 'app.started', params: { appId: 'app' } })
})
for await (const line of readline.createInterface({ input: process.stdin })) {
  const [{ id, params }] = JSON.parse(line)
  note(params.fullRestart ? 'restart' : 'reload')
  const problem = broken()
  if (problem) console.log(problem)
  say({ id, result: problem ? { code: 1, message: 'Try again after fixing the above error(s).' } : { code: 0, message: 'ok' } })
}
