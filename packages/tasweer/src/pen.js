// Writes into the code of a file. In a file of Angular the markup may be a string of its class, and what is written there must not end that string.
import MagicString from 'magic-string'

/** The same text for a place between such quotes. What has a sign before it stays: a block that goes from one place to another brings its own. */
export const inQuotes = (text, quote) => text.replace(quote === '`' ? /\\[^]|\\$|`|\$(?=\{)/g : new RegExp(`\\\\[^]|\\\\$|[\`${quote}]|\\$(?=\\{)`, 'g'), (one) => (one.length > 1 ? one : `\\${one}`))

const SIGNS = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' }
/** What a string of the code says: `\`` is one sign on the page. */
export const outOfQuotes = (text) => text.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r\n|[^]))/gi, (_, long, four, two, sign) => (sign === undefined ? String.fromCodePoint(parseInt(long ?? four ?? two, 16)) : /[\r\n]/.test(sign) ? '' : (SIGNS[sign] ?? sign)))

export class Pen extends MagicString {
  /** @param {{ start: number, end: number, quote: string }[]} strings where markup stands between quotes, without them */
  constructor(code, strings = []) {
    super(code)
    Object.defineProperty(this, 'strings', { value: strings.map((one) => ({ ...one })) })
  }

  /** The string that a place is in. None in most files. */
  around(start, end = start) {
    return this.strings.find((one) => start >= one.start && end <= one.end) ?? null
  }

  /** Words of a person for such a place. A string of the code takes `\` for a sign of its own. */
  typed(at, text) {
    return this.around(at) ? text.replace(/\\/g, '\\\\') : text
  }

  fitting(start, end, text) {
    const home = this.around(start, end)
    if (!home) return text
    if (home.quote !== '`' && text.includes('\n')) {
      // Only one kind of quotes may have several lines between them.
      if (/`|\$\{/.test(this.original.slice(home.start, home.end))) text = text.replace(/\r?\n/g, '\\n')
      else {
        super.overwrite(home.start - 1, home.start, '`')
        super.overwrite(home.end, home.end + 1, '`')
        home.quote = '`'
      }
    }
    return inQuotes(text, home.quote)
  }

  appendLeft(at, text) {
    return super.appendLeft(at, this.fitting(at, at, text))
  }
  appendRight(at, text) {
    return super.appendRight(at, this.fitting(at, at, text))
  }
  prependLeft(at, text) {
    return super.prependLeft(at, this.fitting(at, at, text))
  }
  prependRight(at, text) {
    return super.prependRight(at, this.fitting(at, at, text))
  }
  overwrite(start, end, text, options) {
    return super.overwrite(start, end, this.fitting(start, end, text), options)
  }
}

export const penFor = ({ code, sfc }) => new Pen(code, sfc?.strings)
