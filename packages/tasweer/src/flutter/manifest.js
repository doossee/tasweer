// The list of all files that an app takes along. Flutter writes it in the signs that it sends things to a phone with, and a page gets that as one long word.

/** The app asks here which files it has. */
export const FILES = '/assets/AssetManifest.bin.json'
const [DOUBLE, TEXT, LIST, TABLE] = [6, 7, 12, 13]

/** @returns {Map<string, Map<string, string | number>[]>} by the name of a file all of its kinds: `asset` is the name of one, `dpr` for how fine a screen it is */
export function readFiles(text) {
  const bytes = Buffer.from(JSON.parse(text), 'base64')
  let at = 0
  const taken = (many) => (at += many) - many
  const size = () => {
    const first = bytes[taken(1)]
    const wide = first === 254 ? 2 : 4
    return first < 254 ? first : bytes.readUIntLE(taken(wide), wide)
  }
  const next = () => {
    const kind = bytes[taken(1)]
    if (kind === TEXT) {
      const many = size()
      return bytes.toString('utf8', taken(many), at)
    }
    if (kind === LIST) return Array.from({ length: size() }, next)
    if (kind === TABLE) return new Map(Array.from({ length: size() }, () => [next(), next()]))
    if (kind !== DOUBLE) throw new Error(`The list of files has a sign ${kind} that nobody knows.`)
    // Such a number begins where eight go into the place without a rest.
    taken(-at & 7)
    return bytes.readDoubleLE(taken(8))
  }
  return next()
}

/** The same the other way round. */
export function writeFiles(files) {
  const parts = []
  let length = 0
  const put = (...bytes) => {
    parts.push(Buffer.from(bytes))
    length += bytes.length
  }
  const size = (many) => (many < 254 ? put(many) : many <= 0xffff ? put(254, many & 255, many >> 8) : put(255, many & 255, many >> 8 & 255, many >> 16 & 255, many >>> 24))
  const write = (value) => {
    if (typeof value === 'number') {
      const number = Buffer.alloc(8)
      number.writeDoubleLE(value)
      put(DOUBLE)
      put(...Buffer.alloc(-length & 7), ...number)
    } else if (typeof value === 'string') {
      const text = Buffer.from(value)
      put(TEXT)
      size(text.length)
      put(...text)
    } else {
      const all = [...value]
      put(Array.isArray(value) ? LIST : TABLE)
      size(all.length)
      for (const one of Array.isArray(value) ? all : all.flat()) write(one)
    }
  }
  write(files)
  return JSON.stringify(Buffer.concat(parts).toString('base64'))
}
