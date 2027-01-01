// What Angular says of mistakes in the code, in as many words as a person needs: what is wrong, and where. It shows pieces of the code besides,
// with signs under them that only stand right in a terminal, and tells some of it several times.
import path from 'node:path'

const ERROR = /^\S \[ERROR\] /m
/** One mistake often brings many more. */
const ENOUGH = 3

/**
 * @param {string} text what has come from Angular
 * @param {string} root of the project: places in the code are named from there
 */
export function plainly(text, root) {
  const [, ...errors] = text.split(ERROR)
  if (!errors.length) return text.trim()
  const told = errors.map((error) => {
    const what = error.split(/\n[ \t]*\n/)[0].replace(/ \[plugin [^\]]+\]$/, '').trim()
    const where = error.match(/^ {4}(\S.*:\d+:\d+):$/m)?.[1]
    return where && !what.includes(where) ? `${what}\n${where}` : what
  })
  const all = [...new Set(told)].map((one) => one.replaceAll(root + path.sep, '').replaceAll(`${root.split(path.sep).join('/')}/`, ''))
  return [...all.slice(0, ENOUGH), ...(all.length > ENOUGH ? [`И ещё ошибок: ${all.length - ENOUGH}.`] : [])].join('\n\n')
}
