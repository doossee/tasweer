// Texts that the code of a site reads from the disk itself: articles, data. The process of Next finds their drafts beside the site.
import fs from 'node:fs'
import { readThrough } from '../reads.js'
import { changedIn, revOf } from '../copies.js'

/**
 * @param {string} root
 * @param {() => boolean} isAsked whether it is the site that reads now, and not Next itself
 * @param {(file: string) => void} read hears of each file once
 */
export function readDrafts(root, isAsked, read) {
  const known = new Set()
  const { readFileSync } = fs
  readThrough(root, (file, full) => {
    if (!isAsked()) return null
    if (!known.has(file)) {
      known.add(file)
      read(file)
    }
    const changed = changedIn(root, file)
    // Drafts of an earlier version are not for this one.
    return changed && fs.existsSync(full) && revOf(readFileSync(full, 'utf8')) === changed.rev ? changed.code : null
  })
}
