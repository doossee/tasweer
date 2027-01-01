// Files that an app takes along: `pubspec.yaml` lists them. One that is not on the list is in the project, and yet on no phone.
import path from 'node:path'

export const PUBSPEC = 'pubspec.yaml'

const dirOf = (file) => path.posix.dirname(file)
const indentOf = (line) => line.match(/^[ \t]*/)[0].length
/** A line of nothing but a note, or of nothing at all. */
const isEmpty = (line) => /^\s*(#.*)?$/.test(line)
/** `- assets/images/`, or `- path: assets/logo.svg` with more to say about it. */
const itemIn = (line) => line.match(/^\s*-\s+(?:path:\s*)?(["']?)([^"'#]+?)\1\s*(?:#.*)?$/)?.[2] ?? null

/** Where the list is: the line of `flutter:`, that of `assets:` in it, and the lines of its items. */
function listIn(lines) {
  const endOf = (from, isIn) => {
    let end = from + 1
    for (let i = from + 1; i < lines.length && (isEmpty(lines[i]) || isIn(lines[i])); i++) if (!isEmpty(lines[i])) end = i + 1
    return end
  }
  const top = lines.findIndex((line) => /^flutter:\s*(#.*)?$/.test(line))
  if (top < 0) return { top, key: -1, items: [] }
  const last = endOf(top, (line) => /^\s/.test(line))
  const key = lines.findIndex((line, i) => i > top && i < last && /^\s+assets:/.test(line))
  if (key < 0) return { top, last, key, items: [] }
  const end = endOf(key, (line) => indentOf(line) > indentOf(lines[key]) || (indentOf(line) === indentOf(lines[key]) && /^\s*-/.test(line)))
  // What an item says of itself, such as the kinds of the app that it is for, may be a list too.
  const first = lines.slice(key + 1, end).find((line) => !isEmpty(line))
  const items = lines.flatMap((line, i) => (i > key && i < end && first && indentOf(line) === indentOf(first) && itemIn(line) ? [{ at: i, path: itemIn(line) }] : []))
  return { top, last, key, end, items }
}
const linesOf = (text) => text.split(/\r?\n/)
/** `assets: [assets/images/, assets/logo.png]` */
const inRow = (line) => line?.match(/^(\s+assets:\s*\[)([^\]]*)(\].*)$/) ?? null

/**
 * What an app takes along: files, and folders with a slash at the end, which stand for the files right in them.
 * @param {string} text of `pubspec.yaml`
 * @returns {string[]}
 */
export function assetsIn(text) {
  const lines = linesOf(text)
  const { key, items } = listIn(lines)
  const row = inRow(lines[key])
  return row ? row[2].split(',').map((one) => one.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : items.map((item) => item.path)
}
/** Whether an app takes a file along. */
export const isTaken = (listed, file) => listed.some((one) => one === file || one === `${dirOf(file)}/`)

/** What an app is told of itself apart from that list: its letters, and how it is drawn. */
export function settingsIn(text) {
  const lines = linesOf(text)
  const { top, last, key, end } = listIn(lines)
  return top < 0 ? '' : lines.filter((line, i) => i > top && i < last && !isEmpty(line) && !(key >= 0 && i >= key && i < end)).join('\n')
}
/** The line that the letters begin with among those settings, or -1. */
const lettersAt = (lines) => lines.findIndex((line) => /^\s+fonts:/.test(line) && indentOf(line) === indentOf(lines[0]))
/** The same settings without the letters. */
export function lookIn(text) {
  const lines = settingsIn(text).split('\n')
  const key = lettersAt(lines)
  const isOfThem = (line) => indentOf(line) > indentOf(lines[key]) || (indentOf(line) === indentOf(lines[key]) && /^\s*-/.test(line))
  const end = key < 0 ? -1 : lines.findIndex((line, i) => i > key && !isOfThem(line))
  return lines.filter((_, i) => key < 0 || i < key || (end >= 0 && i >= end)).join('\n')
}
/**
 * The letters that an app brings, as Flutter tells the page of them.
 * @returns {{ family: string, fonts: { asset: string, weight?: number, style?: string }[] }[]}
 */
export function familiesIn(text) {
  const lines = settingsIn(text).split('\n')
  const key = lettersAt(lines)
  const families = []
  for (const line of key < 0 ? [] : lines.slice(key + 1)) {
    const [, item, name, , value] = line.match(/^\s*(-\s+)?([\w-]+):\s*(["']?)([^"'#]*?)\3\s*(?:#.*)?$/) ?? []
    if (!item && indentOf(line) <= indentOf(lines[key])) break
    if (item && ['family', 'fonts'].includes(name)) families.push({ family: '', fonts: [] })
    else if (item) families.at(-1)?.fonts.push({})
    const family = families.at(-1)
    const font = family?.fonts.at(-1)
    if (name === 'family' && family) family.family = value
    else if (font && name === 'weight') font.weight = Number(value)
    else if (font && ['asset', 'style'].includes(name)) font[name] = value
  }
  return families.map(({ family, fonts }) => ({ family, fonts: fonts.filter(({ asset }) => asset) })).filter(({ family, fonts }) => family && fonts.length)
}
/** Words that need no quotes in such a file. */
const plain = (words) => (/^[A-Za-z][\w ./-]*$/.test(words) ? words : `"${words}"`)
/**
 * `pubspec.yaml` with these letters in it. A family that is there already gets only the files that it lacks.
 * @param {string} text
 * @param {ReturnType<typeof familiesIn>} families
 */
export function withFamilies(text, families) {
  const end = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = linesOf(text)
  for (const { family, fonts } of families) {
    const there = familiesIn(lines.join('\n'))
    const had = there.find((one) => one.family === family)
    const lacking = fonts.filter(({ asset }) => !had?.fonts.some((one) => one.asset === asset))
    if (!lacking.length) continue
    const { top, last } = listIn(lines)
    const first = top < 0 ? -1 : lines.findIndex((line, i) => i > top && !isEmpty(line))
    const key = first < 0 || first >= last ? -1 : lines.findIndex((line, i) => i >= first && i < last && /^\s+fonts:/.test(line) && indentOf(line) === indentOf(lines[first]))
    const indent = key < 0 ? (first < 0 || first >= last ? 2 : indentOf(lines[first])) : indentOf(lines[key])
    // An empty list may say so: `fonts: []`
    if (key >= 0) lines[key] = lines[key].replace(/fonts:\s*(\[\s*\]|~|null)/, 'fonts:')
    const stop = key < 0 ? -1 : lines.findIndex((line, i) => i > key && !isEmpty(line) && (indentOf(line) < indent || (indentOf(line) === indent && !/^\s*-/.test(line))))
    const inList = (at) => at > key && (stop < 0 || at < stop) && !isEmpty(lines[at])
    const item = key < 0 ? -1 : lines.findIndex((line, i) => inList(i) && /^\s*-/.test(line))
    const own = item < 0 ? indent + 2 : indentOf(lines[item])
    /** The lines of the files, as far in as those of the others there. */
    const filesAt = (from) => {
      const at = lines.findIndex((line, i) => i >= from && inList(i) && /^\s*-\s+asset:/.test(line))
      return at < 0 ? own + 4 : indentOf(lines[at])
    }
    const written = (far) => lacking.flatMap(({ asset, weight, style }) => [`${' '.repeat(far)}- asset: ${plain(asset)}`, ...Object.entries({ weight, style }).flatMap(([name, value]) => (value ? `${' '.repeat(far + 2)}${name}: ${value}` : []))])
    /** After the last line of something that goes on for as long as the lines go further in. */
    const after = (at, far) => {
      let next = at + 1
      for (let i = at + 1; i < lines.length && (isEmpty(lines[i]) || indentOf(lines[i]) > far); i++) if (!isEmpty(lines[i])) next = i + 1
      return next
    }
    if (had) {
      const at = lines.findLastIndex((line, i) => inList(i) && had.fonts.some(({ asset }) => itemOf(line) === asset))
      const far = indentOf(lines[at])
      lines.splice(after(at, far), 0, ...written(far))
    } else if (key >= 0) {
      const at = lines.findLastIndex((line, i) => inList(i) && /^\s*-/.test(line) && indentOf(line) === own)
      const isApart = there.length > 1 && /^\s*$/.test(lines[at - 1])
      lines.splice(at < 0 ? key + 1 : after(at, own), 0, ...(isApart ? [''] : []), `${' '.repeat(own)}- family: ${plain(family)}`, `${' '.repeat(own + 2)}fonts:`, ...written(at < 0 ? own + 4 : filesAt(key)))
    } else {
      const said = [`${' '.repeat(indent)}fonts:`, `${' '.repeat(indent + 2)}- family: ${plain(family)}`, `${' '.repeat(indent + 4)}fonts:`, ...written(indent + 6)]
      if (top >= 0) lines.splice(last, 0, ...said)
      else {
        while (lines.length && !lines.at(-1).trim()) lines.pop()
        lines.push('', 'flutter:', ...said, '')
      }
    }
  }
  return lines.join(end)
}
/** `- asset: assets/fonts/Inter-Bold.ttf` */
const itemOf = (line) => line.match(/^\s*-\s+asset:\s*(["']?)([^"'#]+?)\1\s*(?:#.*)?$/)?.[2] ?? null

/** The files with them. */
export const lettersIn = (text) => familiesIn(text).flatMap(({ fonts }) => fonts.map(({ asset }) => asset))

/** `pubspec.yaml` with another file where one has been named by itself. */
export function withOther(text, was, is) {
  const lines = linesOf(text)
  const { key, items } = listIn(lines)
  const swap = (at) => (lines[at] = lines[at].replace(was, () => is))
  if (inRow(lines[key]) && assetsIn(text).includes(was)) swap(key)
  for (const item of items) if (item.path === was) swap(item.at)
  return lines.join(text.includes('\r\n') ? '\r\n' : '\n')
}
/** What `pubspec.yaml` says apart from its list. */
export function besideList(text) {
  const lines = linesOf(text)
  const { key, end } = listIn(lines)
  return key < 0 ? text : lines.filter((_, i) => i < key || i >= end).join('\n')
}

/**
 * `pubspec.yaml` with these files in it.
 * @param {string} text
 * @param {string[]} files those that are not there yet
 * @param {(folder: string) => boolean} isWhole whether all of a folder may go along. If not, the files are named one by one
 */
export function withAssets(text, files, isWhole) {
  const end = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = linesOf(text)
  const wanted = [...new Set(files.map((file) => (isWhole(dirOf(file)) ? `${dirOf(file)}/` : file)))].map((one) => (/^[\w./@-]+$/.test(one) ? one : `"${one}"`))
  const { top, last, key, items } = listIn(lines)
  const row = inRow(lines[key])
  if (row) lines[key] = `${row[1]}${[...row[2].split(',').map((one) => one.trim()).filter(Boolean), ...wanted].join(', ')}${row[3]}`
  else if (items.length) {
    const { at } = items.at(-1)
    const indent = lines[at].match(/^\s*/)[0]
    // What an item says of itself stands under it, and goes further in than the next one.
    let next = at + 1
    while (next < lines.length && !isEmpty(lines[next]) && indentOf(lines[next]) > indent.length) next++
    lines.splice(next, 0, ...wanted.map((one) => `${indent}- ${one}`))
  } else if (key >= 0) lines.splice(key + 1, 0, ...wanted.map((one) => `${lines[key].match(/^\s*/)[0]}  - ${one}`))
  else if (top >= 0) lines.splice(last, 0, '  assets:', ...wanted.map((one) => `    - ${one}`))
  else {
    while (lines.length && !lines.at(-1).trim()) lines.pop()
    lines.push('', 'flutter:', '  assets:', ...wanted.map((one) => `    - ${one}`), '')
  }
  return lines.join(end)
}
/**
 * `pubspec.yaml` with what a new font needs there.
 * @param {string} text
 * @param {{ brings?: ReturnType<typeof familiesIn>, takes?: string[] }} edit `takes` are files that a library of fonts looks for among the others
 */
export function withLetters(text, { brings = [], takes = [] }) {
  const listed = assetsIn(text)
  const wanted = takes.filter((file) => !isTaken(listed, file))
  const next = withFamilies(text, brings)
  return wanted.length ? withAssets(next, wanted, () => false) : next
}
