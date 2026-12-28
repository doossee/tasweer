// The same few versions of a file are compared again and again while two sides are put together. What has been read from them once is kept for that time.

/**
 * @template T
 * @param {(name: string, code: string) => T} read what it gives must not be changed by anybody
 * @param {{ sortOf?(name: string): string, room?: number, pause?: number | null }} [how] what of the name matters, how much code there may be, in letters, and after what time without a question it is all forgotten
 * @returns {(name: string, code: string) => T}
 */
export function recent(read, { sortOf = (name) => name, room = 600_000, pause = 10_000 } = {}) {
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
    if (pause !== null) timer = setTimeout(() => [...known.keys()].forEach(drop), pause).unref()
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
