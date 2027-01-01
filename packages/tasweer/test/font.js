// A small TrueType font for tests, built by hand: only what it takes to draw a letter.

const u16 = (...all) => { const bytes = Buffer.alloc(all.length * 2); all.forEach((n, i) => bytes.writeUInt16BE(n & 0xffff, i * 2)); return bytes }
const u32 = (...all) => { const bytes = Buffer.alloc(all.length * 4); all.forEach((n, i) => bytes.writeUInt32BE(n >>> 0, i * 4)); return bytes }
const even = (bytes) => (bytes.length % 2 ? Buffer.concat([bytes, Buffer.alloc(1)]) : bytes)

/** Lines by their points, `[x, y]`, and `[x, y, false]` for one that only bends the line. Or other letters by their place in the font, each with where it goes and how large it is: `{ of: 1, x: 100, y: 0, scale: 0.5 }`. */
function glyphOf(what) {
  if (!what.length) return Buffer.alloc(0)
  const box = u16(0, 0, 0, 0)
  if (what[0].of !== undefined) {
    const parts = what.map(({ of, x = 0, y = 0, scale }, i) => u16(1 | 2 | (scale ? 8 : 0) | (i < what.length - 1 ? 0x20 : 0), of, x, y, ...(scale ? [scale * 0x4000] : [])))
    return Buffer.concat([u16(-1), box, ...parts])
  }
  const points = what.flat()
  const steps = (axis) => u16(...points.map((point, i) => point[axis] - (points[i - 1]?.[axis] ?? 0)))
  let end = -1
  return even(Buffer.concat([u16(what.length), box, u16(...what.map((line) => (end += line.length))), u16(0), Buffer.from(points.map(([, , isOn = true]) => Number(isOn))), steps(0), steps(1)]))
}

/** The fourth kind of a map has no room for letters above `ffff`. Here each letter is a span of its own. */
function mapOf(codes) {
  const pairs = codes.map((code, i) => [code, i + 1]).sort(([a], [b]) => a - b)
  if (codes.some((code) => code > 0xffff)) return Buffer.concat([u16(12, 0), u32(16 + pairs.length * 12, 0, pairs.length), ...pairs.map(([code, number]) => u32(code, code, number))])
  const all = [...pairs, [0xffff, 0]]
  const size = all.length * 2
  return Buffer.concat([u16(4, 16 + size * 4, 0, size, 0, 0, 0), u16(...all.map(([code]) => code)), u16(0), u16(...all.map(([code]) => code)), u16(...all.map(([code, number]) => (number ? number - code : 1))), u16(...all.map(() => 0))])
}

/**
 * @param {Record<string, { width?: number, lines: object[] }>} letters by their signs. Those that are made of others count from one, in this order
 * @param {{ side?: number, isLong?: boolean }} [how] `side` is how large a letter is meant to be
 */
export function fontWith(letters, { side = 1000, isLong = false } = {}) {
  const all = [{ width: side, lines: [] }, ...Object.values(letters)]
  const glyphs = all.map(({ lines }) => glyphOf(lines))
  const places = glyphs.reduce((ends, bytes) => [...ends, ends.at(-1) + bytes.length], [0])
  const head = Buffer.alloc(54)
  head.writeUInt16BE(side, 18)
  head.writeUInt16BE(Number(isLong), 50)
  const hhea = Buffer.alloc(36)
  hhea.writeInt16BE(side * 0.8, 4)
  hhea.writeInt16BE(side * -0.2, 6)
  hhea.writeUInt16BE(all.length, 34)
  const tables = {
    head, hhea,
    hmtx: Buffer.concat(all.map(({ width = side }) => u16(width, 0))),
    loca: isLong ? u32(...places) : u16(...places.map((at) => at / 2)),
    glyf: Buffer.concat(glyphs),
    cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), mapOf(Object.keys(letters).map((sign) => sign.codePointAt(0)))]),
  }
  let at = 12 + Object.keys(tables).length * 16
  const list = Object.entries(tables).map(([name, bytes]) => { const line = Buffer.concat([Buffer.from(name), u32(0, at, bytes.length)]); at += bytes.length; return line })
  return Buffer.concat([u32(0x10000), u16(list.length, 0, 0, 0), ...list, ...Object.values(tables)])
}

/** A square whose corner is at `x`, `y`: what an icon is in tests. */
export const square = (x, y, side) => [[x, y], [x, y + side], [x + side, y + side], [x + side, y]]
