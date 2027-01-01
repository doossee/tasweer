// The marks that the editor knows the elements of a page by, in the files that have no drafts.
import { readAs } from '../angularfile.js'
import { preview } from '../draft.js'
import { parseModule } from '../parse.js'

let isReady = false

/** @returns {string} */
export function marked(root, file, code) {
  if (!isReady) readAs(root)
  isReady = true
  try {
    return preview(parseModule(file, code)).code
  } catch {
    return code // Angular says better what is wrong with it.
  }
}
