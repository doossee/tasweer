// The pages of a site on Next: they are the files in "app" and "pages", and each stands at the address that its folders make.
import path from 'node:path'

/** What stands around a page of "app", from its own folder up. */
const AROUND = ['layout', 'template', 'loading', 'error', 'not-found', 'default']
/** Files of "pages" that are no page of their own. */
const NOT_PAGES = /^(_app|_document|_error|404|500|api|api\/.*)$/

/** A folder may be called by the letters as they are in an address. */
const plainName = (name) => {
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}
/** `[id]` is `:id` in the address of a page, `[...slug]` stands for one part and more, and `[[...slug]]` for none too. */
const partOf = (name) => {
  const [, many, one] = name.match(/^\[\[?\.\.\.(.+?)\]\]?$|^\[(.+)\]$/) ?? []
  return many ? `:${many}${name.startsWith('[[') ? '*' : '+'}` : one ? `:${one}` : plainName(name)
}
const joined = (parts) => `/${parts.map(partOf).join('/')}`

/** The home page comes first, a page before what stands deeper, and one with a name of its own before those that any name leads to. */
export const inOrder = (a, b) => {
  const [mine, other] = [a, b].map(({ path: at }) => at.split('/').filter(Boolean))
  const i = mine.findIndex((part, i) => part !== other[i])
  if (i < 0 || other[i] === undefined) return mine.length - other.length
  return mine[i].startsWith(':') - other[i].startsWith(':') || mine[i].localeCompare(other[i])
}

/**
 * @param {string[]} files all files of the project
 * @param {{ src: string, ends?: string[] }} site `src` is the folder that "app" and "pages" stand in, and `ends` are the names that a page may end with
 * @returns {{ path: string, own: string[], around: string[] }[]}
 */
export function pagesIn(files, { src, ends = ['tsx', 'ts', 'jsx', 'js'] }) {
  const home = src === '.' ? '' : `${src}/`
  /** Files by their names without the end. */
  const named = new Map()
  for (const file of files) {
    const end = ends.find((one) => file.endsWith(`.${one}`))
    if (end && file.startsWith(home)) named.set(file.slice(home.length, -end.length - 1), file)
  }
  const pages = new Map()
  for (const [name, file] of named) {
    const parts = name.split('/')
    const [top, last] = [parts.shift(), parts.pop()]
    if (top === 'pages' && last !== undefined) {
      const whole = [...parts, last].join('/')
      if (NOT_PAGES.test(whole)) continue
      pages.set(joined(last === 'index' ? parts : [...parts, last]), { own: [file], around: ['_app', '_document'].flatMap((one) => named.get(`pages/${one}`) ?? []) })
      continue
    }
    // `_parts` holds no pages, and `(.)photo` is seen only on the way from another page.
    if (top !== 'app' || last !== 'page' || parts.some((part) => part.startsWith('_') || /^\(\.+\)/.test(part))) continue
    const at = joined(parts.filter((part) => !/^(\(.*\)|@.*)$/.test(part)))
    const around = parts.concat('').flatMap((_, i) => AROUND.flatMap((one) => named.get(path.posix.join('app', ...parts.slice(0, parts.length - i), one)) ?? []))
    // Several may share one address: each of them has a place of its own there.
    const known = pages.get(at)
    const [own, frames] = parts.some((part) => part.startsWith('@')) ? [[...(known?.own ?? []), file], [...(known?.around ?? []), ...around]] : [[file, ...(known?.own ?? [])], [...around, ...(known?.around ?? [])]]
    pages.set(at, { own, around: [...new Set(frames)] })
  }
  return [...pages].map(([at, page]) => ({ path: at, ...page })).sort(inOrder)
}
