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
/**
 * The letters that an app brings, as Flutter tells the page of them.
 * @returns {{ family: string, fonts: { asset: string, weight?: number, style?: string }[] }[]}
 */
export function familiesIn(text) {
  const lines = settingsIn(text).split('\n')
  const key = lines.findIndex((line) => /^\s+fonts:\s*(#.*)?$/.test(line) && indentOf(line) === indentOf(lines[0]))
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
