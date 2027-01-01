// The pages of an app on Expo Router: they are the files in "app", and each stands at the address that its folders make.
import path from 'node:path'
import { inOrder } from '../next/pages.js'

/** `+html` is what stands around every page, `+api` answers questions, and `_layout` holds the pages beside it. */
const NO_PAGE = /(^|\/)(_layout|\+html|\+native-intent|\+middleware|\+not-found)$|\+api$/
const CODE = /(\.web)?\.[jt]sx?$/
/** Only phones have these. */
const ELSEWHERE = /\.(ios|android|native|tv|macos|windows)\.[jt]sx?$/
/** `[id]` is `:id` in the address of a page, and `[...rest]` stands for one part and more. */
const partOf = (name) => name.replace(/^\[\.\.\.(.+)\]$/, ':$1+').replace(/^\[(.+)\]$/, ':$1')
/** A folder in brackets is no part of the address. `(home,search)` are two of them in one. */
const isGroup = (name) => /^\(.+\)$/.test(name)

/**
 * @param {string[]} files all files of the project
 * @param {string} home the folder with the pages
 * @returns {{ path: string, own: string[], around: string[] }[]}
 */
export function pagesIn(files, home) {
  /** Files by their names without the end. What is for the browser alone wins. */
  const named = new Map()
  for (const file of files) {
    if (!file.startsWith(`${home}/`) || !CODE.test(file) || ELSEWHERE.test(file)) continue
    const name = file.slice(home.length + 1).replace(CODE, '')
    if (!named.has(name) || /\.web\.\w+$/.test(file)) named.set(name, file)
  }
  const pages = new Map()
  for (const [name, file] of named) {
    if (NO_PAGE.test(name)) continue
    const parts = name.split('/')
    const around = parts.flatMap((_, i) => named.get(path.posix.join(...parts.slice(0, parts.length - 1 - i), '_layout')) ?? [])
    const at = `/${parts.filter((part, i) => !isGroup(part) && !(part === 'index' && i === parts.length - 1)).map(partOf).join('/')}`
    // Two tabs may share a page, and then it has an address in each of them.
    if (!pages.has(at)) pages.set(at, { own: [file], around })
  }
  return [...pages].map(([at, page]) => ({ path: at, ...page })).sort(inOrder)
}
