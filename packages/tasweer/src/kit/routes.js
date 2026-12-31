// The pages of a site on SvelteKit: they are the folders of its routes, and each stands at the address that they make.
import { inOrder } from '../next/pages.js'

const FILE = /^(?:(.*)\/)?\+(page|layout|error)(?:@([^/]*?))?(\.server)?\.(\w+)$/
const isGroup = (part) => /^\(.*\)$/.test(part)
/** Signs that a folder cannot have in its name are written by their numbers: `[x+3a]` and `[u+1f600]`. */
const unescaped = (part) => part.replace(/\[[xu]\+([\da-f]+)\]/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
/** `[id]` is `:id` in the address of a page, and `[...rest]` stands for any number of parts. One in two pairs of brackets may be left out, and here it is. */
function partOf(part) {
  const plain = unescaped(part)
  const names = [...part.matchAll(/\[+(\.{3})?([\w-]+)(?:=\w+)?\]+/g)]
  if (!names.length) return [plain]
  if (/^\[\[[^\]]*\]\]$/.test(part)) return []
  return [`:${names.map(([, , name]) => name).join('-')}${names.some(([, many]) => many) ? '*' : ''}`]
}

/** The address that the folders of a file make, in parts. */
export const partsOf = (folder) => folder.split('/').filter((part) => part && !isGroup(part)).flatMap(partOf)

/**
 * @param {string[]} files those in the folder of the routes, by their places in it
 * @param {{ home: string, ends?: string[] }} site `home` is that folder, and `ends` are the endings that a component may have
 * @returns {{ path: string, own: string[], around: string[] }[]}
 */
export function pagesOf(files, { home, ends = ['.svelte'] }) {
  /** What stands in each folder: `{ page: { shown, up, all }, layout, error }`. */
  const folders = new Map()
  for (const file of files) {
    const [, folder = '', kind, up, , end] = file.match(FILE) ?? []
    if (!kind) continue
    const here = folders.get(folder) ?? folders.set(folder, {}).get(folder)
    const one = (here[kind] ??= { shown: null, up: undefined, all: [] })
    if (ends.includes(`.${end}`)) Object.assign(one, { shown: file, up })
    // What is seen comes first, and then what brings its data.
    ends.includes(`.${end}`) ? one.all.unshift(`${home}/${file}`) : one.all.push(`${home}/${file}`)
  }
  const above = (folder) => (folder ? folder.split('/').slice(0, -1).join('/') : null)
  /** `+page@(app)` leaves all the frames between itself and the folder "(app)", and `+page@` all but the outermost one. */
  const reset = (folder, name) => {
    if (name === '') return ''
    const parts = folder.split('/')
    const i = parts.lastIndexOf(name)
    return i < 0 ? '' : parts.slice(0, i + 1).join('/')
  }
  const framesOf = (folder, up) => {
    const found = []
    for (let at = up === undefined ? folder : reset(folder, up); at !== null; ) {
      const { layout, error } = folders.get(at) ?? {}
      found.push(...(layout?.all ?? []), ...(error?.all ?? []))
      at = layout?.up === undefined || !at ? above(at) : reset(above(at) ?? '', layout.up)
    }
    return found
  }
  return [...folders].flatMap(([folder, { page }]) => (page?.shown ? [{ path: `/${partsOf(folder).join('/')}`, own: page.all, around: framesOf(folder, page.up) }] : [])).sort(inOrder)
}
