// The drawings that a font has for its letters. Most icons of an app on React Native are such letters, and as lines they need no font to be seen.

/** One letter may be put together of others, and these of others again. */
const DEEP = 8

/**
 * @param {Buffer} bytes a TrueType font, as all fonts of icons are
 * @returns {{ drawn(code: number): { side: number, width: number, middle: number, path: string } | null } | null} `side` is how large a letter is meant to be in the measure of the font, `width` the room that this one takes,
 *   and `middle` how high the middle of a line is. Null for a font of another kind
 */
export function openFont(bytes) {
  const [u16, i16, u32] = [(at) => bytes.readUInt16BE(at), (at) => bytes.readInt16BE(at), (at) => bytes.readUInt32BE(at)]
  const tables = new Map(Array.from({ length: u16(4) }, (_, i) => [bytes.toString('latin1', 12 + i * 16, 16 + i * 16), u32(20 + i * 16)]))
  const [head, hhea, hmtx, loca, glyf, cmap] = ['head', 'hhea', 'hmtx', 'loca', 'glyf', 'cmap'].map((name) => tables.get(name))
  if ([head, hhea, hmtx, loca, glyf, cmap].includes(undefined)) return null
  const maps = Array.from({ length: u16(cmap + 2) }, (_, i) => cmap + u32(cmap + 8 + i * 8))
  // The twelfth kind knows letters that have no room in the fourth one.
  const map = maps.find((at) => u16(at) === 12) ?? maps.find((at) => u16(at) === 4)
  if (map === undefined) return null
  const side = u16(head + 18)
  const middle = (i16(hhea + 4) + i16(hhea + 6)) / 2
  const spans = u16(map) === 12 ? Array.from({ length: u32(map + 12) }, (_, i) => [0, 4, 8].map((part) => u32(map + 16 + i * 12 + part))) : null

  /** The number of a letter among the drawings. The first of them stands for letters that are not there. */
  const numberOf = (code) => {
    if (spans) {
      const [start, , first] = spans.find(([start, end]) => code >= start && code <= end) ?? [0, 0, -code]
      return first + code - start
    }
    const size = u16(map + 6)
    for (let i = 0; i < size; i += 2) {
      if (u16(map + 14 + i) < code) continue
      const [start, shift, place] = [u16(map + 16 + size + i), u16(map + 16 + 2 * size + i), map + 16 + 3 * size + i]
      if (start > code) return 0
      const number = u16(place) ? u16(place + u16(place) + (code - start) * 2) : code
      return number && (number + shift) & 0xffff
    }
    return 0
  }

  /** The lines of a drawing by their points. A point that is not on its line bends it. */
  const linesOf = (number, deep = 0) => {
    const isLong = u16(head + 50) === 1
    const [from, to] = [number, number + 1].map((n) => (isLong ? u32(loca + n * 4) : u16(loca + n * 2) * 2))
    if (from === to || deep > DEEP) return []
    const count = i16(glyf + from)
    let at = glyf + from + 10
    if (count < 0) {
      const all = []
      for (let flags = 0x20; flags & 0x20; ) {
        flags = u16(at)
        const other = linesOf(u16(at + 2), deep + 1)
        const [x, y] = !(flags & 2) ? [0, 0] : flags & 1 ? [i16(at + 4), i16(at + 6)] : [bytes.readInt8(at + 4), bytes.readInt8(at + 5)]
        at += flags & 1 ? 8 : 6
        const share = () => i16((at += 2) - 2) / 0x4000
        let [a, b, c, d] = [1, 0, 0, 1]
        if (flags & 8) a = d = share()
        else if (flags & 0x40) [a, d] = [share(), share()]
        else if (flags & 0x80) [a, b, c, d] = [share(), share(), share(), share()]
        all.push(...other.map((line) => line.map((p) => ({ ...p, x: a * p.x + c * p.y + x, y: b * p.x + d * p.y + y }))))
      }
      return all
    }
    if (!count) return []
    const ends = Array.from({ length: count }, (_, i) => u16(at + i * 2))
    at += count * 2
    at += 2 + u16(at)
    const flags = []
    while (flags.length <= ends.at(-1)) {
      const flag = bytes[at++]
      flags.push(...Array(1 + (flag & 8 ? bytes[at++] : 0)).fill(flag))
    }
    /** Each point says how far it is from the one before it. */
    const along = (isShort, isSame) => {
      let value = 0
      return flags.map((flag) => {
        if (flag & isShort) value += flag & isSame ? bytes[at++] : -bytes[at++]
        else if (!(flag & isSame)) value += i16((at += 2) - 2)
        return value
      })
    }
    const [xs, ys] = [along(2, 16), along(4, 32)]
    const points = flags.map((flag, i) => ({ x: xs[i], y: ys[i], isOn: Boolean(flag & 1) }))
    return ends.map((end, i) => points.slice(i ? ends[i - 1] + 1 : 0, end + 1))
  }

  const between = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, isOn: true })
  const said = ({ x, y }) => `${Math.round(x * 10) / 10} ${Math.round(-y * 10) / 10}`
  const pathOf = (line) => {
    const start = line.findIndex(({ isOn }) => isOn)
    const points = start < 0 ? [between(line.at(-1), line[0]), ...line] : [...line.slice(start), ...line.slice(0, start)]
    let path = `M${said(points[0])}`
    for (let i = 1; i < points.length; i++) {
      if (points[i].isOn) { path += `L${said(points[i])}`; continue }
      const next = points[(i + 1) % points.length]
      path += `Q${said(points[i])} ${said(next.isOn ? next : between(points[i], next))}`
      if (next.isOn) i++
    }
    return `${path}z`
  }

  return {
    drawn(code) {
      const number = numberOf(code)
      const path = number ? linesOf(number).filter(({ length }) => length > 1).map(pathOf).join('') : ''
      return path ? { side, width: u16(hmtx + Math.min(number, u16(hhea + 34) - 1) * 4), middle, path } : null
    },
  }
}
