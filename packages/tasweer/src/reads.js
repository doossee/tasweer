// Texts that a site reads from the disk by itself: articles, data. Where the drafts have other words for one, the site gets those.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TEXT = /\.(mdx?|markdown|json|ya?ml|txt|toml|csv|html?)$/i
/** Our own code, by its address and by its path. */
const OURS = [new URL('.', import.meta.url).href, fileURLToPath(new URL('.', import.meta.url))]

/** Whether it is our own code that has called this function: we want to know what is on the disk. */
function isOurs(called) {
  const { stackTraceLimit } = Error
  const at = {}
  Error.stackTraceLimit = 1
  Error.captureStackTrace(at, called)
  Error.stackTraceLimit = stackTraceLimit
  return OURS.some((own) => String(at.stack).includes(own))
}

/**
 * From now on whoever reads a text of the project in this process may get another one than the file holds.
 * @param {string} root
 * @param {(file: string, full: string) => string | null} textOf what a file is to hold for whoever asks now. Null for what is on the disk
 */
export function readThrough(root, textOf) {
  const { readFile, readFileSync, promises } = fs
  const { readFile: later } = promises
  const ask = (given, called) => {
    const full = typeof given === 'string' ? path.resolve(given) : given instanceof URL && given.protocol === 'file:' ? fileURLToPath(given) : null
    const file = full?.startsWith(root + path.sep) && TEXT.test(full) ? path.relative(root, full).split(path.sep).join('/') : null
    return file && !/(^|\/)(node_modules|\.[^/]+)\//.test(file) && !isOurs(called) ? textOf(file, full) : null
  }
  const as = (text, how) => {
    const encoding = typeof how === 'string' ? how : how?.encoding
    return encoding ? Buffer.from(text).toString(encoding) : Buffer.from(text)
  }
  fs.readFileSync = function read(file, how) {
    const text = ask(file, read)
    return text === null ? readFileSync.apply(this, arguments) : as(text, how)
  }
  fs.readFile = function read(file, ...rest) {
    const text = ask(file, read)
    if (text === null) return readFile.apply(this, arguments)
    const [how, done] = rest.length > 1 ? rest : [null, rest[0]]
    process.nextTick(() => done(null, as(text, how)))
  }
  promises.readFile = async function read(file, how) {
    const text = ask(file, read)
    return text === null ? later.apply(this, arguments) : as(text, how)
  }
  syncBuiltinESMExports()
}
