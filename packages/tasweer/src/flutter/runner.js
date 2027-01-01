// Keeps the app running: `flutter run` is asked in lines of JSON, and tells in the same way what becomes of it.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const isWindows = process.platform === 'win32'
/**
 * The tool stays when the one who has started it is gone, and it takes a gigabyte. So a line is held open to something that waits beside
 * it: whatever way this process ends, the line ends with it, and then the tool is stopped.
 */
const BESIDE = `exec 4<&0
"$@" <&4 3<&- 4<&- &
tool=$!
{ cat <&3; kill $tool; sleep 3; kill -9 $tool; } >/dev/null 2>&1 4<&- &
exec 3<&- 4<&-
wait $tool`
/** Words of the tool that say nothing about the code. */
const NOISE = /^(Woah! You appear|We strongly recommend running the flutter|\/$|📎|App failed to start|Waiting for|Launching|Performing|Recompile complete|Restarted|Reloaded|This app is linked|Debug service|lib[\\/]\S+ is being served|To hot|A Dart VM|The Flutter DevTools|For a more detailed|Flutter run key|Try again after|Failed to (re)?compile)/

/** The tool answers in one line and says what is wrong in another, and the last of that may come a moment later. */
const AFTER = 50

/** What it says of a file that the app took along and that is gone now. It stumbles over each of them only once. */
const LOST = /^Flutter failed to copy .+ due to source location error/

/** A phrase that cannot be read, `[app_ru.arb:title] ICU Lexing Error: …`: the app goes on with the words that it had. */
const PHRASE = /^\[(\S+\.arb):(\S+)\] (?:ICU )?(.+)$/gm

/** What is wrong with a constant comes only some lines further on: `…: Context: The key 'FontWeight {value: 400.0}' does not have a primitive operator '=='.` */
function wholeOf(message, text, end) {
  const more = /evaluation error:$/.test(message) && /^.+?: (?:Context|Info): (.+)$/m.exec(text.slice(end))
  return more ? `${message} ${more[1]}` : message
}

/**
 * What is wrong with the code, out of all that the tool has said: `lib/a.dart:3:7: Error: …`.
 * @returns {{ file: string, line: number | null, message: string, phrase?: string }[]} `phrase` is the key of one that cannot be read
 */
export function problemsIn(text) {
  const found = [...text.matchAll(/^(?:org-dartlang-app:\/*|package:[^/\s]+\/|file:\/\/)?(\S+?\.dart|(?:\/|[A-Z]:\\)[^:]+?\.dart):(\d+):\d+: Error: (.+)$/gm)]
  const phrases = [...text.matchAll(PHRASE)].map(([, file, phrase, message]) => ({ file, line: null, message, phrase }))
  return [...phrases, ...found.map((one) => ({ file: one[1], line: Number(one[2]), message: wholeOf(one[3], text, one.index + one[0].length) }))]
}

export class Runner {
  /**
   * @param {{ sdk: string, dir: string, start: string, port: number, args?: string[], log?(line: string): void, starting?(): void, ended?(): void }} about
   *   `starting` is called when the app is about to begin from the beginning, and `ended` when the tool has stopped by itself, though the app was there
   */
  constructor({ sdk, dir, start, port, args = [], log = () => {}, starting = () => {}, ended = () => {} }) {
    Object.assign(this, { sdk, dir, start, port, args, log, starting, ended })
    this.child = null
    this.app = null
    this.asked = new Map()
    this.count = 0
    /** How many times the app has started from the beginning since it is open. */
    this.starts = 0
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
    // What draws the app lies in the SDK, so nobody has to be asked for it.
    const how = ['-d', 'web-server', '--web-port', String(this.port), '--web-hostname', '127.0.0.1', '--no-web-resources-cdn', '--no-pub']
    const args = ['--no-version-check', '--suppress-analytics', 'run', '--machine', ...how, ...this.args, '-t', path.relative(this.dir, this.start)]
    this.said = []
    const [file, all] = isWindows ? [flutter, args] : ['/bin/sh', ['-c', BESIDE, 'sh', flutter, ...args]]
    // Someone may have turned the web off in the settings of their Flutter.
    const env = { ...process.env, FLUTTER_SUPPRESS_ANALYTICS: 'true', FLUTTER_WEB: 'true' }
    const child = spawn(file, all, { cwd: this.dir, env, stdio: ['pipe', 'pipe', 'pipe', 'pipe'] })
    this.child = child
    let rest = ''
    let isThere = false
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
        // Some of what keeps an app from its start is told nowhere else.
        if (event === 'app.stop' && params.error) this.said.push(params.error)
        if (event === 'daemon.logMessage' && params.level !== 'status') this.said.push(params.message)
        if (event === 'app.started') {
          isThere = true
          done()
        }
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
        child.stdio[3].destroy()
        const isOwn = this.child === child
        if (isOwn) Object.assign(this, { child: null, app: null })
        for (const answer of this.asked.values()) answer({ error: 'closed' })
        this.asked.clear()
        setTimeout(() => {
          failed(new Error(this.heard()))
          if (isOwn && isThere) this.ended()
        }, AFTER)
      })
    })
  }

  /** What the tool has said, without what it says every time. */
  heard() {
    return this.said.join('\n').split('\n').filter((line) => line.trim() && !NOISE.test(line.trim())).join('\n')
  }

  /** What is wrong with the translation files, or null. The app runs all the same. */
  get phraseProblem() {
    const said = this.heard()
    return said.match(PHRASE) ? said : null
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
  async #reload({ isFull = false, isAgain = false }) {
    if (!this.isOpen) return null
    this.said = []
    if (isFull) {
      this.starts++
      this.starting()
    }
    const { result, error } = await this.#ask('app.restart', { appId: this.app, fullRestart: isFull, pause: false, reason: 'save' })
    if (!error && result?.code === 0) return this.phraseProblem
    if (LOST.test(error) && !isAgain) return this.#reload({ isFull, isAgain: true })
    await sleep(AFTER)
    // Nothing is wrong with the code when the tool itself has gone.
    if (!this.isOpen) return null
    const problem = this.heard() || result?.message || String(error)
    // A page that was closed or is busy has not answered in time, or the engine of a page has stumbled over its own end. The code is there, and the page gets it when it is loaded again.
    if (/timed out - received \d+\/\d+ responses/.test(problem) || (isFull && /failed in some clients/.test(problem) && !problemsIn(problem).length)) return this.phraseProblem
    // It may be all right, only not for an app that is in the middle of something: classes have become something else.
    if (!isFull && !problemsIn(problem).length) return this.#reload({ isFull: true })
    return problem
  }

  close() {
    const { child } = this
    if (!child) return
    this.child = null
    if (isWindows) child.kill()
    child.stdio[3].destroy()
  }
}

const readLine = (line) => {
  try {
    return JSON.parse(line)[0]
  } catch {
    return null
  }
}
