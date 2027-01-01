// Lines of bytes, as the databases of the page keep them: see isarobject.js and boxobject.js.

const writer = new TextEncoder()
const reader = new TextDecoder('utf-8', { ignoreBOM: true })
export const textOf = (bytes) => reader.decode(bytes)
export const bytesOf = (text) => writer.encode(text)

/** Which of two comes first. */
export function inBytes(one, other) {
  const count = Math.min(one.length, other.length)
  for (let i = 0; i < count; i++) if (one[i] !== other[i]) return one[i] - other[i]
  return one.length - other.length
}

/** A browser takes only so many letters at once. */
const MANY = 1024
/** One letter for each byte, so that the order of two is that of their letters. */
export function letters(bytes) {
  let all = ''
  for (let i = 0; i < bytes.length; i += MANY) all += String.fromCharCode(...bytes.subarray(i, i + MANY))
  return all
}
