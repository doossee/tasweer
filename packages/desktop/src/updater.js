// Keeps the app up to date from the releases on GitHub. Electron's own updater takes only versions
// signed with the same Apple certificate, and versions before 1.50 have none, so the check, the
// download and the swap (swap.sh) are done here. This one also brings the old version back when the
// new one does not start.
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const REPO = 'doossee/tasweer'
export const FEED = `https://api.github.com/repos/${REPO}/releases/latest`
export const RELEASES = `https://github.com/${REPO}/releases/latest`
const FILES = `https://github.com/${REPO}/releases/download/`
const BUNDLE_ID = 'dev.tasweer.desktop'

export function isNewer(version, than) {
  const [a, b] = [version, than].map((v) => v.split('.').map(Number))
  if ([...a, ...b].some(Number.isNaN)) return false
  const at = a.findIndex((n, i) => n !== (b[i] ?? 0))
  return at >= 0 && a[at] > (b[at] ?? 0)
}

/** The archive for this kind of Mac. Without a checksum there is nothing to compare a download with. */
export function pickRelease(release, arch, files = FILES) {
  const version = release.tag_name?.match(/^v(\d+\.\d+\.\d+)$/)?.[1]
  const asset = release.assets?.find((a) => a.name === `Tasweer-${version}-${arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`)
  const sha256 = asset?.digest?.match(/^sha256:([0-9a-f]{64})$/)?.[1]
  if (!version || !sha256 || !asset.browser_download_url.startsWith(files)) return null
  return { version, sha256, url: asset.browser_download_url }
}

const call = (file, args) =>
  new Promise((resolve, reject) => execFile(file, args, { timeout: 180_000 }, (error, stdout) => (error ? reject(error) : resolve(stdout.trim()))))

/** What the app at this place says of whoever may replace it: the same name and, once it has a certificate, the same developer. */
const designated = async (app) => (await call('/usr/bin/codesign', ['--display', '-r-', app])).match(/^designated => (.+)$/m)?.[1]

/** Fails when the new app is not whole, or is not by the developer of the one it replaces. */
export async function prove(fresh, bundle) {
  await call('/usr/bin/codesign', ['--verify', '--deep', '--strict', fresh])
  // A signature without a certificate may say nothing, and then any other will do.
  const requirement = await designated(bundle)
  if (requirement) await call('/usr/bin/codesign', ['--verify', `-R=${requirement}`, fresh])
}

/** Whether the app at this place can be replaced by a program of the same person. */
export function obstacle(bundle) {
  // An app opened right from Downloads runs from a copy that macOS keeps somewhere read-only.
  if (bundle.includes('/AppTranslocation/')) return 'move'
  try {
    for (const dir of [bundle, path.dirname(bundle)]) fs.accessSync(dir, fs.constants.W_OK)
    return null
  } catch {
    return 'manual'
  }
}

export class Updater {
  /**
   * @param {{ version: string, arch: string, bundle: string, dir: string, fetch: typeof fetch, changed(): void, feed?: string, files?: string }} host
   */
  constructor(host) {
    this.host = host
    /** @type {{ status: 'loading' | 'ready' | 'move' | 'manual' | 'failed', version: string, percent?: number } | null} what the window offers */
    this.offer = null
    this.checking = null
  }

  file = (name) => path.join(this.host.dir, name)

  set(offer) {
    this.offer = offer
    this.host.changed()
  }

  /** Tells the program that made the swap that this version works. */
  started() {
    if (!fs.existsSync(this.host.dir)) return
    fs.writeFileSync(this.file('started'), this.host.version)
    for (const name of ['new', `${this.host.version}.zip`]) fs.rmSync(this.file(name), { recursive: true, force: true })
  }

  /** @returns {Promise<'latest' | 'offered' | 'error'>} */
  check() {
    // Two checks at once would write into the same file.
    return (this.checking ??= this.look()
      .catch((error) => {
        this.note(error.message)
        return 'error'
      })
      .finally(() => (this.checking = null)))
  }

  async look() {
    const { version, arch, bundle, fetch, feed = FEED, files } = this.host
    const response = await fetch(feed, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Tasweer' }, cache: 'no-store' })
    if (!response.ok) throw new Error(`the list of releases answered ${response.status}`)
    const release = pickRelease(await response.json(), arch, files)
    if (!release || !isNewer(release.version, version)) return 'latest'
    if (this.offer?.version === release.version && this.offer.status === 'ready') return 'offered'
    const failed = fs.existsSync(this.file('failed')) && fs.readFileSync(this.file('failed'), 'utf8').trim()
    const status = failed === release.version ? 'failed' : obstacle(bundle)
    if (!status) {
      this.set({ status: 'loading', version: release.version, percent: 0 })
      try {
        await this.prepare(release)
      } catch (error) {
        this.set(null)
        throw error
      }
    }
    this.set({ status: status ?? 'ready', version: release.version })
    return 'offered'
  }

  /** Downloads and unpacks. Nothing is run or put in place before it has proved to be the release. */
  async prepare({ version, sha256, url }) {
    const zip = this.file(`${version}.zip`)
    fs.mkdirSync(this.host.dir, { recursive: true })
    for (const name of fs.readdirSync(this.host.dir)) if (name.endsWith('.zip') && name !== `${version}.zip`) fs.rmSync(this.file(name))
    if (!fs.existsSync(zip)) {
      const response = await this.host.fetch(url)
      if (!response.ok) throw new Error(`the download answered ${response.status}`)
      const size = Number(response.headers.get('content-length'))
      let got = 0
      const count = async function* (chunks) {
        for await (const chunk of chunks) {
          got += chunk.length
          const percent = size ? Math.min(99, Math.floor((got / size) * 100)) : 0
          if (percent > this.offer.percent) this.set({ ...this.offer, percent })
          yield chunk
        }
      }.bind(this)
      await pipeline(Readable.fromWeb(response.body), count, fs.createWriteStream(`${zip}.part`))
      fs.renameSync(`${zip}.part`, zip)
    }
    const hash = createHash('sha256')
    await pipeline(fs.createReadStream(zip), hash)
    if (hash.digest('hex') !== sha256) {
      fs.rmSync(zip)
      throw new Error('the download is not what was released')
    }
    fs.rmSync(this.file('new'), { recursive: true, force: true })
    await call('/usr/bin/ditto', ['-x', '-k', zip, this.file('new')])
    const app = this.file('new/Tasweer.app')
    await prove(app, this.host.bundle)
    const info = (key) => call('/usr/bin/plutil', ['-extract', key, 'raw', path.join(app, 'Contents/Info.plist')])
    if ((await info('CFBundleIdentifier')) !== BUNDLE_ID || (await info('CFBundleShortVersionString')) !== version) throw new Error('the archive holds another app')
  }

  /** From here on swap.sh waits for the app to quit. */
  swap() {
    const { bundle, dir } = this.host
    // The script goes away with the old version, so a copy of it does the work.
    const script = this.file('swap.sh')
    fs.copyFileSync(fileURLToPath(new URL('./swap.sh', import.meta.url)), script)
    const kept = ['TASWEER_USER_DATA', 'TASWEER_HOME', 'TASWEER_FEED'].filter((name) => process.env[name]).flatMap((name) => ['--env', `${name}=${process.env[name]}`])
    spawn('/bin/sh', [script, String(process.pid), bundle, this.file('new/Tasweer.app'), dir, this.offer.version, ...kept], { detached: true, stdio: 'ignore', cwd: '/' }).unref()
  }

  note(text) {
    try {
      fs.mkdirSync(this.host.dir, { recursive: true })
      fs.appendFileSync(this.file('log.txt'), `${new Date().toISOString()} ${text}\n`)
    } catch {}
  }
}
