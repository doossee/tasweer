// What the code of an app for phones has to become for a browser to run it. Only the copy that runs is changed, and each line stays where it is.
import { lex, NUMBER } from '../dart/lex.js'

/** The last whole number that a browser and a phone both have. */
const LAST = BigInt(2 ** 63 - 1024)
const LONG = /\b(\d[\d_]{15,}|0[xX][\da-fA-F_]{14,})\b/

/** A browser has no exact number for many of the long ones, and code with such a number is refused. Programs that write code like to put them there, as the names of things, and there the nearest one does. */
export function forBrowser(code) {
  if (!LONG.test(code)) return code
  let words
  try {
    ;({ words } = lex(code, []))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return code
  }
  let [out, at] = ['', 0]
  for (const { t, v, s, e } of words) {
    if (t !== NUMBER || !/^(\d[\d_]*|0[xX][\da-fA-F_]+)$/.test(v)) continue
    const whole = BigInt(v.replaceAll('_', ''))
    const near = BigInt(Number(whole))
    if (near === whole) continue
    out += code.slice(at, s) + (near > LAST ? LAST : near)
    at = e
  }
  return out + code.slice(at)
}
