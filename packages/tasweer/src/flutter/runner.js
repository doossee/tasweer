// Keeps the app running: `flutter run` is asked in lines of JSON, and tells in the same way what becomes of it.
import { spawn } from 'node:child_process'
import path from 'node:path'

const isWindows = process.platform === 'win32'
/** Words of the tool that say nothing about the code. */
const NOISE = /^(Waiting for|Launching|Performing|Recompile complete|Restarted|Reloaded|This app is linked|Debug service|lib[\\/]\S+ is being served|To hot|A Dart VM|The Flutter DevTools|For a more detailed|Flutter run key|Try again after|Failed to (re)?compile)/

/**
 * What is wrong with the code, out of all that the tool has said: `lib/a.dart:3:7: Error: …`.
 * @returns {{ file: string | null, line: number, message: string }[]}
 */
export function problemsIn(text) {
  const found = [...text.matchAll(/^(?:org-dartlang-app:\/*|package:[^/\s]+\/|file:\/\/)?(\S+?\.dart):(\d+):\d+: Error: (.+)$/gm)]
  return found.map(([, file, line, message]) => ({ file, line: Number(line), message }))
}

export class Runner {
  /** @param {{ sdk: string, dir: string, start: string, port: number, args?: string[], log?(line: string): void }} about */
  constructor({ sdk, dir, start, port, args = [], log = () => {} }) {
    Object.assign(this, { sdk, dir, start, port, args, log })
    this.child = null
    this.app = null
    this.asked = new Map()
    this.count = 0
    /** All that has been said since the last question. */
    this.said = []
    this.busy = null
    this.next = null
  }

  get address() {
    return `http://127.0.0.1:${this.port}`
  }

  /**
   * Resolves when the app answers at its address, and fails with all that the tool has said when it does not come to that.
   * @param {(step: string) => void} [doing]
   */
  open(doing = () => {}) {
    const flutter = path.join(this.sdk, 'bin', isWindows ? 'flutter.bat' : 'flutter')
    const args = ['--no-version-check', '--suppress-analytics', 'run', '--machine', '-d', 'web-server', '--web-port', String(this.port), '--web-hostname', '127.0.0.1', '--no-pub', ...this.args, '-t', path.relative(this.dir, this.start)]
    this.said = []
    const child = spawn(flutter, args, { cwd: this.dir, env: { ...process.env, FLUTTER_SUPPRESS_ANALYTICS: 'true' }, stdio: ['pipe', 'pipe', 'pipe'] })
    this.child = child
    let rest = ''
    return new Promise((done, failed) => {
      const hear = (line) => {
        this.log(line)
        const news = line.startsWith('[{') ? readLine(line) : null
        if (!news) return void this.said.push(line)
        if (news.id !== undefined) {
          this.asked.get(news.id)?.(news)
          this.asked.delete(news.id)
        }
        const { event, params } = news
        if (event === 'app.start') this.app = params.appId
        if (event === 'app.progress' && !params.finished && params.message) doing(params.message)
        if (event === 'app.log') this.said.push(params.log)
        if (event === 'daemon.logMessage' && params.level !== 'status') this.said.push(params.message)
        if (event === 'app.started') done()
      }
      child.stdout.setEncoding('utf8').on('data', (text) => {
        rest += text
        const lines = rest.split(/\r?\n/)
        rest = lines.pop()
        lines.forEach(hear)
      })
      child.stderr.setEncoding('utf8').on('data', (text) => {
        this.log(text)
        this.said.push(text)
      })
      child.once('error', failed)
      child.once('exit', () => {
        if (this.child === child) Object.assign(this, { child: null, app: null })
        for (const answer of this.asked.values()) answer({ error: 'closed' })
        this.asked.clear()
        failed(new Error(this.heard()))
      })
    })
  }

  /** What the tool has said, without what it says every time. */
  heard() {
    return this.said.join('\n').split('\n').filter((line) => line.trim() && !NOISE.test(line.trim())).join('\n')
  }

  get isOpen() {
    return Boolean(this.child && this.app)
  }

  #ask(method, params) {
    const id = ++this.count
    return new Promise((done) => {
      this.asked.set(id, done)
      this.child.stdin.write(`${JSON.stringify([{ id, method, params }])}\n`)
    })
  }

  /**
   * Puts the code as it is now into the app, which goes on from where it was. Any number of calls while one is on its way are one more.
   * @param {{ isFull?: boolean }} [how] with `isFull` the app starts from the beginning
   * @returns {Promise<string | null>} what is wrong with the code, or null
   */
  reload(how = {}) {
    if (this.busy) {
      this.next ??= { how: {}, run: this.busy.then(() => this.reload(this.next.how)) }
      if (how.isFull) this.next.how.isFull = true
      return this.next.run
    }
    this.next = null
    this.busy = this.#reload(how).finally(() => (this.busy = null))
    return this.busy
  }
  async #reload({ isFull = false }) {
    if (!this.isOpen) return null
    this.said = []
    const { result, error } = await this.#ask('app.restart', { appId: this.app, fullRestart: isFull, pause: false, reason: 'save' })
    if (!error && result?.code === 0) return null
    const problem = this.heard() || result?.message || String(error)
    // It may be all right, only not for an app that is in the middle of something: classes have become something else.
    if (!isFull && !problemsIn(problem).length && this.isOpen) return this.#reload({ isFull: true })
    return problem
  }

  close() {
    const { child } = this
    if (!child) return
    this.child = null
    child.kill('SIGTERM')
    // What does not listen is stopped a little later.
    setTimeout(() => child.exitCode === null && child.signalCode === null && child.kill('SIGKILL'), 3000).unref()
  }
}

const readLine = (line) => {
  try {
    return JSON.parse(line)[0]
  } catch {
    return null
  }
}
