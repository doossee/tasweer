// The same few versions of a file are compared again and again while two sides are put together. What has been read from them once is kept for that time.

/** So long nobody asks for it, and it is forgotten. */
const PAUSE = 10_000

/**
 * @template T
 * @param {(name: string, code: string) => T} read what it gives must not be changed by anybody
 * @param {(name: string) => string} [sortOf] what of the name matters
 * @param {number} [room] how much code there may be, in letters
 * @returns {(name: string, code: string) => T}
 */
export function recent(read, sortOf = (name) => name, room = 600_000) {
  const known = new Map()
  let size = 0
  let timer = null
  const drop = (key) => {
    size -= key.length
    known.delete(key)
  }
  return (name, code) => {
    const key = `${sortOf(name)}\n${code}`
    clearTimeout(timer)
    timer = setTimeout(() => [...known.keys()].forEach(drop), PAUSE)
    timer.unref()
    const value = known.has(key) ? known.get(key) : read(name, code)
    if (known.has(key)) drop(key)
    known.set(key, value)
    size += key.length
    for (const old of known.keys()) {
      if (size <= room || old === key) break
      drop(old)
    }
    return value
  }
}
