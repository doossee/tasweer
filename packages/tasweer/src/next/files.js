// Texts that the code of a site reads from the disk itself: articles, data. Where the drafts have other words for one, the code gets those.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { changedIn, revOf } from './copies.js'

const TEXT = /\.(mdx?|markdown|json|ya?ml|txt|toml|csv|html?)$/i

/**
 * @param {string} root
 * @param {() => boolean} isAsked whether it is the site that reads now, and not Next itself
 * @param {(file: string) => void} read hears of each file once
 */
export function readDrafts(root, isAsked, read) {
  const known = new Set()
  const { readFile, readFileSync, promises } = fs
  const { readFile: later } = promises
  /** What a file holds with the drafts. Null for one that has none, and for what is no text of the project. */
  const draftOf = (given) => {
    if (!isAsked()) return null
    const full = typeof given === 'string' ? path.resolve(given) : given instanceof URL && given.protocol === 'file:' ? fileURLToPath(given) : null
    const file = full?.startsWith(root + path.sep) && TEXT.test(full) ? path.relative(root, full).split(path.sep).join('/') : null
    if (!file || /(^|\/)(node_modules|\.[^/]+)\//.test(file)) return null
    if (!known.has(file)) {
      known.add(file)
      read(file)
    }
    const changed = changedIn(root, file)
    // Drafts of an earlier version are not for this one.
    return changed && fs.existsSync(full) && revOf(readFileSync(full, 'utf8')) === changed.rev ? changed.code : null
  }
  const as = (text, how) => {
    const encoding = typeof how === 'string' ? how : how?.encoding
    return encoding ? Buffer.from(text).toString(encoding) : Buffer.from(text)
  }
  fs.readFileSync = function (file, how) {
    const text = draftOf(file)
    return text === null ? readFileSync.apply(this, arguments) : as(text, how)
  }
  fs.readFile = function (file, ...rest) {
    const text = draftOf(file)
    if (text === null) return readFile.apply(this, arguments)
    const [how, done] = rest.length > 1 ? rest : [null, rest[0]]
    process.nextTick(() => done(null, as(text, how)))
  }
  promises.readFile = async function (file, how) {
    const text = draftOf(file)
    return text === null ? later.apply(this, arguments) : as(text, how)
  }
  syncBuiltinESMExports()
}
