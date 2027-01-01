// Who has a stylesheet: the components that bring it along, or all of the site. What is only there with one of them is no place for the look of another.
import fs from 'node:fs'
import path from 'node:path'
import { isSfc } from './nodes.js'
import { isMarkup } from './react.js'
import { broughtIn, hasStyles, sheetsIn } from './sheets.js'

const { posix } = path
const STYLES = /\.(css|scss|sass|less)$/
const CODE = /(?<!\.(d|test|spec|stories))\.([cm]?[jt]sx?|vue|svelte|astro)$/
/** Other files that are there whenever this one is. What `import('./page')` asks for comes later, or never. */
const TAKES = /(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*|<style\b[^>]*?\ssrc=)(["'])([^"'\n]+)\1/g
/** Where all pages of a site begin, and what stands around each of them. */
const BEGINS = /^(?:src\/|app\/)*(?:(?:main|index|app|root|client|entry[\w.-]*)\.\w+$|pages\/_app\.\w+$|(?:routes\/)?(?:[([][^/]*\/)*(?:\+?layout|__root)\.\w+$|layouts?\/)/i

/** What a file is called by another one, with its ending and without it. A part of Sass has a line before its name that few people write, and a folder is called for its index. */
function callsOf(file) {
  const names = [file, file.replace(/(^|\/)_(?=[^/]+$)/, '$1')].flatMap((name) => [name, name.replace(/\.[^./]+$/, '')])
  return [...new Set([...names, ...(names[3].endsWith('/index') ? [names[3].slice(0, -6)] : [])])]
}
/** Finds the files that one of them may mean by an address. Where that begins with a name of the project for a folder, `@/ui/card.css`, all count that end so. */
function finder(files) {
  const byCall = new Map()
  const byName = new Map()
  const add = (all, key, one) => all.set(key, [...(all.get(key) ?? []), one])
  for (const file of files) {
    for (const call of callsOf(file)) {
      add(byCall, call, file)
      add(byName, posix.basename(call), { call, file })
    }
  }
  return (said, from) => {
    const source = said.replace(/[?#].*$/s, '')
    const near = byCall.get(posix.join(posix.dirname(from), source))
    if (near || /^\.{1,2}\//.test(source)) return near ?? []
    const end = source.replace(/^(?:~|@|#|\$lib|src)?\//, '').replace(/^~(?=\w)/, '')
    return (byName.get(posix.basename(end)) ?? []).filter(({ call }) => call === end || call.endsWith(`/${end}`)).map(({ file }) => file)
  }
}

/** What the files of the code take from others, once for each version of a file. */
const taken = new Map()
function takenBy(full) {
  const { mtimeMs, size } = fs.statSync(full, { throwIfNoEntry: false }) ?? {}
  if (!size) return []
  const stamp = `${mtimeMs} ${size}`
  if (taken.get(full)?.stamp !== stamp) taken.set(full, { stamp, all: [...new Set([...fs.readFileSync(full, 'utf8').matchAll(TAKES)].map((m) => m[2]))] })
  return taken.get(full).all
}

/**
 * Those who bring a sheet along by themselves. `null` stands for somebody of whom nobody knows where they are, and `''` for all of the site.
 * @returns {{ bringers: Map<string, Set<string | null>>, takes: Record<string, string[]> }} `takes` has the sheets that each file of the code, or component of Angular, names itself
 */
function bringersOf(project, homes, find, codeOf) {
  const all = new Map()
  const takes = {}
  const add = (sheet, holder) => all.set(sheet, (all.get(sheet) ?? new Set()).add(holder))
  const take = (sheet, by) => (takes[by] = [...new Set([...(takes[by] ?? []), sheet])])
  if (project.selectors) {
    const { classes, codes } = project.selectors
    for (const sheet of homes) add(sheet, '')
    const keyOf = ({ file, name, template }) => `${template ?? file}#${name}`
    for (const one of classes.values()) for (const sheet of one.sheets) add(sheet, keyOf(one)), take(sheet, keyOf(one))
    const templates = [...project.selectors.templates].map(([file, by]) => ({ file, by, code: codeOf(file) }))
    for (const { file, by, code } of templates) {
      if (!hasStyles(file, code)) continue
      sheetsIn(file, code).forEach((_, n) => by.forEach((one) => (add(`${file}?${n}`, keyOf(one)), take(`${file}?${n}`, keyOf(one)))))
    }
    // Those between quotes are counted through all of the file.
    for (const [file, code] of codes) {
      if (!hasStyles(file, code)) continue
      const its = [...classes.values()].filter((one) => one.file === file)
      sheetsIn(file, code).forEach(({ start }, n) => {
        const one = its.find(({ one: { meta } }) => meta && meta.start <= start && start < meta.end)
        add(`${file}?${n}`, one ? keyOf(one) : null)
        if (one) take(`${file}?${n}`, keyOf(one))
      })
    }
    return { bringers: all, takes }
  }
  const files = project.filesLike(CODE)
  // Code that asks for `./Card` means code, and a stylesheet is always called with its ending.
  const isMeant = (source) => (one) => !STYLES.test(one) || STYLES.test(source.replace(/[?#].*$/s, ''))
  const next = new Map(files.map((file) => [file, takenBy(path.join(project.root, file)).flatMap((source) => find(source, file).filter(isMeant(source)))]))
  const always = new Set(files.filter((file) => BEGINS.test(posix.relative(project.rel(project.src), file))))
  for (const file of always) for (const one of next.get(file) ?? []) if (CODE.test(one)) always.add(one)
  for (const [file, its] of next) {
    for (const sheet of its) {
      if (!STYLES.test(sheet)) continue
      add(sheet, always.has(file) ? '' : isSfc(file) || isMarkup(file) ? file : null)
      take(sheet, file)
    }
  }
  return { bringers: all, takes }
}

/**
 * Who has which sheet, by the names of the files. One in the class or in the template of a component of Angular has its number there after the name: `src/card.ts?1`. Those that nobody is known to have are left out.
 * @param {import('./project.js').Project} project
 * @param {{ sheets: string[], homes: string[], codeOf: (file: string) => string }} known `homes` are there on all of the site
 * @returns {{ held: Record<string, string[]>, takes: Record<string, string[]>, parts: Record<string, string[]> }} `held` has components by their keys or their files, and `''` for all of the site.
 *   `takes` is the other way round, with those alone that a file names itself. `parts` are the sheets that another one takes in, with those that they take in, in the order of the page
 */
export function holdersOf(project, { sheets, homes, codeOf }) {
  const files = [...new Set([...sheets, ...homes])]
  const find = finder([...files, ...(project.selectors ? [] : project.filesLike(CODE))])
  const { bringers, takes } = bringersOf(project, homes, find, codeOf)
  /** The sheets that take this one in: it is there with each of them. */
  const around = new Map()
  const inside = new Map()
  for (const file of files) {
    broughtIn(file, codeOf(file)).forEach((all, n) => {
      const by = /\.([cm]?ts|html?)$/i.test(file) ? `${file}?${n}` : file
      for (const part of all.flatMap((source) => find(source, file))) {
        if (!STYLES.test(part) || part === file) continue
        around.set(part, (around.get(part) ?? new Set()).add(by))
        inside.set(by, [...(inside.get(by) ?? []), part])
      }
      // The styles in a component of Vue are there with it, and so is what they take in.
      if (isSfc(file)) bringers.set(file, new Set([file]))
    })
  }
  const found = {}
  for (const sheet of new Set([...bringers.keys(), ...around.keys()])) {
    const holders = new Set()
    const seen = new Set()
    const visit = (one) => {
      if (seen.has(one)) return
      seen.add(one)
      const [own, more] = [bringers.get(one) ?? [], around.get(one) ?? []]
      for (const holder of own) holders.add(holder)
      for (const by of more) visit(by)
    }
    visit(sheet)
    if (holders.has('')) found[sheet] = ['']
    else if (holders.size && !holders.has(null)) found[sheet] = [...holders]
  }
  /** What stands before a sheet on the page: those that it takes in come first, each of them once. */
  const before = (one, seen) => (inside.get(one) ?? []).flatMap((part) => (seen.has(part) ? [] : [...before(part, seen.add(part)), part]))
  return { held: found, takes, parts: Object.fromEntries([...inside.keys()].map((one) => [one, before(one, new Set([one]))])) }
}
