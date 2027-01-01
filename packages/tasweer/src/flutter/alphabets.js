// Which letters a text needs, and which ones a font has.

/**
 * @typedef {object} Script
 * @property {RegExp} test tells its letters from others
 * @property {string} letters some of them, for a look into a font
 * @property {string[]} subsets what Google Fonts calls them
 */
const of = (script, letters, ...subsets) => ({ test: new RegExp(`\\p{Script=${script}}`, 'u'), letters, subsets })
/** By the names that the standard has for them. @type {Record<string, Script>} */
export const SCRIPTS = {
  Latn: of('Latin', 'Aaz', 'latin'),
  /** Letters with more signs than those of the west of Europe: Polish, Czech or Turkish ones. */
  Latx: { test: /[\u0100-\u019f\u01a2-\u01ae\u01b1-\u024f]/u, letters: 'ąłžş', subsets: ['latin-ext'] },
  Viet: { test: /[\u01a0\u01a1\u01af\u01b0\u1ea0-\u1ef9]/u, letters: 'ơạệ', subsets: ['vietnamese'] },
  Cyrl: of('Cyrillic', 'Бжя', 'cyrillic'),
  Grek: of('Greek', 'Ωλ', 'greek'),
  Arab: of('Arabic', 'عم', 'arabic'),
  Hebr: of('Hebrew', 'אש', 'hebrew'),
  Deva: of('Devanagari', 'कम', 'devanagari'),
  Beng: of('Bengali', 'কম', 'bengali'),
  Guru: of('Gurmukhi', 'ਕਮ', 'gurmukhi'),
  Gujr: of('Gujarati', 'કમ', 'gujarati'),
  Orya: of('Oriya', 'କମ', 'oriya'),
  Taml: of('Tamil', 'கம', 'tamil'),
  Telu: of('Telugu', 'కమ', 'telugu'),
  Knda: of('Kannada', 'ಕಮ', 'kannada'),
  Mlym: of('Malayalam', 'കമ', 'malayalam'),
  Sinh: of('Sinhala', 'කම', 'sinhala'),
  Thai: of('Thai', 'กม', 'thai'),
  Laoo: of('Lao', 'ກມ', 'lao'),
  Khmr: of('Khmer', 'កម', 'khmer'),
  Mymr: of('Myanmar', 'ကမ', 'myanmar'),
  Geor: of('Georgian', 'აბ', 'georgian'),
  Armn: of('Armenian', 'Աբ', 'armenian'),
  Ethi: of('Ethiopic', 'ሀለ', 'ethiopic'),
  Hang: of('Hangul', '가한', 'korean'),
  Kana: { test: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, letters: 'あア', subsets: ['japanese'] },
  Hani: of('Han', '中人', 'chinese-simplified', 'chinese-traditional', 'chinese-hongkong', 'japanese'),
}

/** The scripts that there are letters of in a text. @param {string} text @returns {string[]} */
export const scriptsIn = (text) => Object.keys(SCRIPTS).filter((script) => SCRIPTS[script].test.test(text))

/** All the signs that a font of TrueType or OpenType has a drawing for, or null for another file. @param {Buffer} bytes @returns {((code: number) => boolean) | null} */
function drawnIn(bytes) {
  const many = bytes.toString('latin1', 0, 4) === 'ttcf' ? bytes.readUInt32BE(12) : 0
  if (!many && ![0x00010000, 0x4f54544f, 0x74727565].includes(bytes.readUInt32BE(0))) return null
  const count = bytes.readUInt16BE(many + 4)
  const at = Array.from({ length: count }, (_, i) => many + 12 + i * 16).find((one) => bytes.toString('latin1', one, one + 4) === 'cmap')
  if (at === undefined) return null
  const table = bytes.readUInt32BE(at + 8)
  const places = Array.from({ length: bytes.readUInt16BE(table + 2) }, (_, i) => table + bytes.readUInt32BE(table + 4 + i * 8 + 4))
  const kindOf = (place) => bytes.readUInt16BE(place)
  // The one with signs beyond the first 65 536 has all of them.
  const whole = places.find((place) => kindOf(place) === 12)
  if (whole !== undefined) {
    const groups = Array.from({ length: bytes.readUInt32BE(whole + 12) }, (_, i) => [0, 4].map((more) => bytes.readUInt32BE(whole + 16 + i * 12 + more)))
    return (code) => groups.some(([first, last]) => code >= first && code <= last)
  }
  const plain = places.find((place) => kindOf(place) === 4)
  if (plain === undefined) return null
  const parts = bytes.readUInt16BE(plain + 6) / 2
  const [ends, starts] = [plain + 14, plain + 16 + parts * 2]
  const ranges = Array.from({ length: parts }, (_, i) => [bytes.readUInt16BE(starts + i * 2), bytes.readUInt16BE(ends + i * 2)])
  return (code) => code < 0xffff && ranges.some(([first, last]) => code >= first && code <= last)
}

/**
 * The scripts that a font has letters of. None for one of icons, and null for a file that cannot be read.
 * @param {Buffer} bytes
 * @returns {string[] | null}
 */
export function scriptsOf(bytes) {
  let isDrawn
  try {
    isDrawn = drawnIn(bytes)
  } catch {
    return null // It ends before it should.
  }
  return isDrawn && Object.keys(SCRIPTS).filter((script) => [...SCRIPTS[script].letters].every((letter) => isDrawn(letter.codePointAt(0))))
}
