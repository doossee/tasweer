// Reads files out of commits. What is asked for at once is read by one program: to start git for every file takes longer than all the rest of an update.
import { randomUUID } from 'node:crypto'

/** git hands over so many bytes at a time, and a file that is larger comes alone. */
const ROOM = 16_000_000

/**
 * @param {(args: string[], options?: object) => Promise<any>} git at the top of the repository
 * @param {boolean} [isForFolder] the way a file would be in the folder, maybe with other ends of lines
 * @returns {(name: string, file?: string) => Promise<Buffer | null>} by what git calls it, `develop:src/Page.tsx`, and its path. Null when there is no such file
 */
export function reads(git, isForFolder = false) {
  const alone = ({ name, done }) => git(['cat-file', isForFolder ? '--filters' : 'blob', name], { bytes: true }).then(done, () => done(null))
  const together = async (row) => {
    // The length that git tells is the one in the repository, and in the folder it may be another. So the files are parted by words that are in none of them.
    const mark = randomUUID()
    const input = row.map(({ oid, file }) => (isForFolder ? `${oid} ${file}\n` : `${oid}\n`)).join('')
    const out = await git(['cat-file', ...(isForFolder ? ['--filters'] : []), `--batch=${mark}`], { bytes: true, input })
    const found = []
    for (let at = out.indexOf(`${mark}\n`); at >= 0; ) {
      const start = at + mark.length + 1
      at = out.indexOf(`${mark}\n`, start)
      found.push(Buffer.from(out.subarray(start, (at < 0 ? out.length : at) - 1)))
    }
    if (found.length !== row.length) throw new Error('git has left something out.')
    row.forEach(({ done }, i) => done(found[i]))
  }
  const rowsOf = async (all) => {
    const said = (await git(['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], { input: all.map(({ name }) => `${name}\n`).join('') })).split('\n')
    const rows = []
    let room = 0
    all.forEach((one, i) => {
      const [, oid, size] = said[i]?.match(/^(\w+) blob (\d+)$/) ?? []
      if (!oid) return one.done(null)
      if (!rows.length || (room -= size) < 0) {
        rows.push([])
        room = ROOM - size
      }
      rows.at(-1).push({ ...one, oid })
    })
    return rows
  }
  let asked = []
  const answer = async () => {
    const all = asked
    asked = []
    // git reads names line by line.
    const isOdd = ({ name }) => all.length === 1 || name.includes('\n')
    all.filter(isOdd).forEach(alone)
    const plain = all.filter((one) => !isOdd(one))
    if (!plain.length) return
    const rows = await rowsOf(plain).catch(() => null)
    if (!rows) return plain.forEach(alone)
    // One that cannot be read, maybe because its filter is not installed, does not take the others with it.
    for (const row of rows) await together(row).catch(() => Promise.all(row.map(alone)))
  }
  return (name, file) =>
    new Promise((done) => {
      if (!asked.length) setImmediate(answer)
      asked.push({ name, file, done })
    })
}
