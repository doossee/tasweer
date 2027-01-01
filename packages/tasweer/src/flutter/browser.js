// What the code of an app for phones has to become for a browser to run it. Only the copy that runs is changed, and each line with something to see stays where it is.
import path from 'node:path'
import { lex, NUMBER } from '../dart/lex.js'
import { read } from '../dart/syntax.js'
import { argOf, madeIn } from '../dart/values.js'
import { children } from '../nodes.js'
import { isNative, withNative } from './ffi.js'
import { isPigeon, quieted } from './quiet.js'

/** The last whole number that a browser and a phone both have. */
const LAST = BigInt(2 ** 63 - 1024)
const LONG = /\b(\d[\d_]{15,}|0[xX][\da-fA-F_]{14,})\b/

/** The sum that the database isar has in its handbook for numbers out of texts, and which many others have as well: it begins with this number, and goes on by the other. */
const SUM = /\b(?:var|int) (\w+) = 0xcbf29ce484222325;([^]*?)\breturn \1;/gi
/**
 * A browser has it only nearly, and very different texts get the same number then, so that one object takes the place of another. Here its two halves are reckoned each by itself.
 * @param {string} code
 */
const withSums = (code) => code.replace(SUM, (all, name, within) => {
  const [above, times] = [`${name}Above`, new RegExp(`\\b${name} \\*= 0x100000001b3;`, 'gi')]
  const next = within.replace(times, `{ ${above} = ${above} * 435 + ${name} * 256 + ${name} * 435 ~/ 0x100000000; ${name} = ${name} * 435 % 0x100000000; ${above} %= 0x100000000; }`)
  // Where something else is done with it, it stays as it is.
  if (next === within || new RegExp(`\\b${name}\\b(?! \\^= )`).test(within.replace(times, '').replace(/\/\/.*/g, ''))) return all
  return `var ${name} = 0x84222325, ${above} = 0xcbf29ce4;${next}return (${above} < 0x80000000 ? ${above} : ${above} - 0x100000000) * 0x100000000 + ${name};`
})

/** A browser has no exact number for many of the long ones, and code with such a number is refused. These are they, each with the nearest one that it has. */
function* longIn(code) {
  if (!LONG.test(code)) return
  let words
  try {
    ;({ words } = lex(code, []))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return
  }
  for (const { t, v, s, e } of words) {
    if (t !== NUMBER || !/^(\d[\d_]*|0[xX][\da-fA-F_]+)$/.test(v)) continue
    const whole = BigInt(v.replaceAll('_', ''))
    const near = BigInt(Number(whole))
    if (near !== whole) yield { s, e, near: near > LAST ? LAST : near }
  }
}
export const hasLong = (code) => !longIn(code).next().done
/** Programs that write code like to put them there, as the names of things, and there the nearest one does. */
export function shortened(long) {
  const code = withSums(long)
  let [out, at] = ['', 0]
  for (const { s, e, near } of longIn(code)) [out, at] = [out + code.slice(at, s) + near, e]
  return out + code.slice(at)
}

const OF_DART = /^[ \t]*(import|export)\s+(['"])dart:ui\2([^;'"]*);/gm
/** What a plugin lays over the app, a map or a page, it tells the browser through this name. Flutter once had it in `dart:ui` and has it in a library of its own now, and plugins of some years ago still look for it there. */
export function withViews(code) {
  if (code.includes('dart:ui_web')) return code
  return code.replace(OF_DART, (line, word, quote, told) => {
    const [, prefix] = /\bas\s+(\w+)/.exec(told) ?? []
    // A file that only gives the whole of that library on is how others get it.
    const isWanted = word === 'export' ? !told.trim() : new RegExp(`${prefix ? `\\b${prefix}\\s*\\.\\s*` : '(?<![\\w.$])'}platformViewRegistry\\b`).test(code)
    return isWanted ? `${line} ${word} 'dart:ui_web'${prefix ? ` as ${prefix}` : ''} show platformViewRegistry;` : line
  })
}

const NOT_FOR = /throw UnsupportedError\(\s*(['"])DefaultFirebaseOptions (?:have not been configured for (\w+)|are not supported)[^;]*;/g
/** The settings of Firebase are code too, which a program writes for the devices that it has been asked for. For all others there is an error in it, and here the ones for a phone do. */
function withFirebase(code) {
  const names = [...code.matchAll(/\bFirebaseOptions (\w+) = /g)].map(([, name]) => name)
  const phone = names.find((name) => /^(ios|android)$/.test(name))
  if (!phone) return code
  return code.replace(NOT_FOR, (all, _, device) => (device === 'web' ? '' : `return ${phone};`) + all.replace(/[^\n]/g, ''))
}

/** `themeMode: settings.mode`: an app may say by itself which of its themes it shows. While the panel with all of its colours is open, it is that one which is looked at there. */
function withModes(code, file) {
  if (!/\bthemeMode\s*:/.test(code) || !/\bdarkTheme\s*:/.test(code)) return code
  let tree
  try {
    const { file, errors } = read(code)
    if (errors.length) return code
    tree = file
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return code
  }
  const first = tree.list.find(({ type }) => type === 'Import')
  const places = []
  const look = (node) => {
    // Nobody is asked about a constant.
    if (node.word === 'const' || node.type === 'Const' || (node.type === 'Field' && node.words.has('const'))) return
    const made = madeIn(node)
    const said = /^(Get)?MaterialApp$/.test(made?.name) && argOf(made.call, 'darkTheme') && argOf(made.call, 'themeMode')?.value
    // Whatever stands on the same line after it would not be where the project has it.
    if (said && /^\s*,?\s*(\/\/.*)?$/.test(code.slice(said.end).split('\n', 1)[0])) places.push([said.start, 'tasweerMode('], [said.end, `, ${made.prefix ? `${made.prefix}.` : ''}ThemeMode.values)`])
    for (const child of children(node)) look(child)
  }
  look(tree)
  if (!first || !places.length) return code
  const bridge = path.posix.relative(path.posix.dirname(file), 'lib/tasweer_bridge/bridge.dart')
  let [out, at] = ['', 0]
  for (const [place, text] of [[first.start, `import '${bridge}' show tasweerMode; `], ...places]) [out, at] = [out + code.slice(at, place) + text, place]
  return out + code.slice(at)
}

/**
 * @param {string} code of the project itself. What its packages need is in stands.js
 * @param {string} file
 */
export function forBrowser(code, file) {
  const short = shortened(code)
  const own = short.includes('DefaultFirebaseOptions') ? withFirebase(short) : isPigeon(short) ? quieted(short) : withModes(short, file)
  return isNative(own) ? withNative(own) : own
}
