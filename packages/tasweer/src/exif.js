// A phone writes into a photo where it was taken, to within a few steps. On a site anybody could read that, so the place
// is taken out before the photo goes there. All other bytes stay as they are, and so does the picture.

/** The entry that leads to the place. */
const GPS = 0x8825
/** How many bytes one value of each kind takes. */
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8]
const ENTRY = 12

/** What the camera has written: lists of entries that lead to other lists and to longer values by their distance from the beginning. */
function clearEntries(all) {
  const end = all[0] === 0x49 ? 'LE' : 'BE'
  const short = (at) => all[`readUInt16${end}`](at)
  const long = (at) => all[`readUInt32${end}`](at)
  const blank = (at, size) => all.fill(0, Math.min(at, all.length), Math.min(at + size, all.length))
  const entriesOf = (list) => Array.from({ length: short(list) }, (_, i) => list + 2 + i * ENTRY)
  const main = long(4)
  const entries = entriesOf(main)
  const lead = entries.find((at) => short(at) === GPS)
  if (!lead) return
  const place = long(lead + 8)
  const parts = entriesOf(place)
  for (const at of parts) {
    const size = (SIZES[short(at + 2)] ?? 0) * long(at + 4)
    // Up to four bytes stand in the entry itself.
    if (size > 4) blank(long(at + 8), size)
  }
  blank(place, 2 + parts.length * ENTRY)
  // The entries after it move up, together with the address of the next list that stands behind them.
  const last = main + 2 + entries.length * ENTRY + 4
  all.copyWithin(lead, lead + ENTRY, last)
  blank(last - ENTRY, ENTRY)
  all[`writeUInt16${end}`](entries.length - 1, main)
}

/** The same in words, as programs for photos and drones write it down: `exif:GPSLatitude="41,18.66N"`, or between two tags. */
function clearWords(text) {
  const [, name, value] = text.toString('latin1').match(/^(:gps\w+(?:\s*=\s*["']|[^<>]*>))([^"'<]*)/i) ?? []
  if (value) text.fill(' ', name.length, name.length + value.length)
}

function* findAll(bytes, sign) {
  for (let at = bytes.indexOf(sign); at >= 0; at = bytes.indexOf(sign, at + 1)) yield at
}

/** A JPEG without the place where it was taken, or the same bytes when it does not tell. */
export function placeless(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes
  const copy = Buffer.from(bytes)
  // Phones keep more pictures behind the first one, and each may have notes of its own. Two bytes before them say how long they are.
  for (const at of findAll(copy, 'Exif\0\0')) {
    try {
      clearEntries(copy.subarray(at + 6, at - 2 + copy.readUInt16BE(at - 2)))
    } catch {
      // They break off, and nobody else can read them either.
    }
  }
  for (const sign of [':GPS', ':Gps']) for (const at of findAll(copy, sign)) clearWords(copy.subarray(at, at + 1000))
  return copy.equals(bytes) ? bytes : copy
}
