// Icons of the site: the sets that the project takes them from, the places of the code that say which one is shown,
// and another one in such a place.
import path from 'node:path'
import MagicString from 'magic-string'
import { become } from './become.js'
import { dialectOf, langOf } from './dialect.js'
import { EditError } from './errors.js'
import { FILE, folderOf, isFiles, nameOfFile, plainName } from './iconnames.js'
import { addImports, tidied } from './imports.js'
import { references } from './names.js'
import { filesIn, own, partsOf } from './packages.js'
import { children, parseModule, tagName } from './parse.js'
import { pascal } from './sfc.js'

/** Only the project can tell its packages from folders of its own that go by another name. */
const packages = new Set()
export const knowPackages = (names) => names.forEach((name) => packages.add(name))

/** A package that gives icons by their names: `lucide-react`, `react-icons/fa`, `@phosphor-icons/react`. In "astro-icon" there is only one component, for all icons that there are. */
export const isSet = (source) => isFiles(source) || /^(?![./~#]|@\/|astro-icon(?:\/|$)).*(icon|lucide|feather|phosphor|heros)/i.test(source)

/** Sets for Svelte and Astro have a file for each of their icons too, and many take them from there: `@lucide/svelte/icons/arrow-right`. */
export const hasFiles = (source) => isFiles(source) || /svelte|astro/.test(source)
const APART = /^(@[^/]+\/[^/]+|[^@/][^/]*)\/(?:[\w.-]+\/)*?([\w-]+?)(?:\.svelte|\.astro|\.js)?$/
const ENDING = /\.(svelte|astro|js)$/
/** What an import brings of a set: the icon, or all of them as `*`. `apart` is its file, where it comes by itself. */
export function fromSet({ source, imported, typeOnly }) {
  if (typeOnly) return null
  const [, owner, folder, one] = (imported === 'default' && source.match(FILE)) || []
  if (packages.has(owner)) return { source: `${owner}${folder}/*.svg`, name: nameOfFile(one), apart: source }
  if (!isSet(source)) return null
  if (imported !== 'default') return { source, name: imported }
  const [, set, file] = (hasFiles(source) && source.match(APART)) || []
  if (!set) return null
  const name = pascal(file)
  return { source: set, name: /^@tabler\//.test(set) && !/^Icon/.test(name) ? `Icon${name}` : name, apart: source }
}
const among = (names, name) => names.includes(name) || names.some((one) => plainName(one) === plainName(name))

/** The sets that the project takes its icons from, the one that is used most first. */
export function setsOf(mods) {
  const uses = new Map()
  for (const { imports } of mods) for (const { source } of imports.map(fromSet).filter(Boolean)) uses.set(source, (uses.get(source) ?? 0) + 1)
  return [...uses].sort((a, b) => b[1] - a[1]).map(([source]) => source)
}

/** The icon behind a tag: `<Home />`, or `<Icons.Home />` where a set comes as a whole. */
export function iconOf(mod, tag) {
  const [local, part] = tag.split('.')
  const i = mod.imports.find((x) => x.local === local && !x.typeOnly)
  const icon = i && fromSet(i)
  if (!icon || (icon.name === '*') !== Boolean(part)) return null
  return { ...icon, name: part ?? icon.name, whole: part ? local : null }
}

/**
 * The file of its own that an icon is to be taken from, where the code beside takes them so. Null for one that comes from the set as a whole.
 * @param {string} root where the package is looked for from
 * @param {{ apart?: string }[]} around other icons of this set, those whose ways count
 */
export function apartIn(root, source, name, around) {
  if (isFiles(source)) {
    const [owner, folder] = folderOf(source)
    const { dir } = own(root, owner) ?? {}
    const file = dir && [...filesIn(dir, folder, '.svg').keys()].find((one) => plainName(nameOfFile(one)) === plainName(name))
    return file ? source.replace('*', () => file) : null
  }
  const like = around.filter((one) => one.apart)
  if (!like.length || like.length * 2 < around.length) return null
  const { dir } = own(root, source) ?? {}
  if (!dir) return null
  const rest = like[0].apart.slice(source.length + 1)
  const [folder, end] = [path.posix.dirname(rest), rest.match(ENDING)?.[0] ?? '']
  const all = [...partsOf(dir, folder).keys()].filter((part) => path.posix.dirname(part) === folder && (part.match(ENDING)?.[0] ?? '') === end)
  const called = [name, name.replace(/Icon$/, ''), name.replace(/^(Icon|Lucide)(?=[A-Z\d])/, '')]
  const found = called.flatMap((one) => all.find((part) => plainName(path.posix.basename(part, end)) === plainName(one)) ?? [])[0]
  return found ? `${source}/${found}` : null
}
/** The file in the folder of its package that such an import leads to. Null for any other import. */
export function fileApart(root, source) {
  const icon = fromSet({ source, imported: 'default' })
  const { dir } = (icon && own(root, icon.source)) ?? {}
  const part = icon && source.slice(icon.source.length + 1)
  return (dir && partsOf(dir, path.posix.dirname(part)).get(part)) ?? null
}

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
const stringOf = (node) => (node?.type === 'StringLiteral' ? node.value : node?.type === 'JSXExpressionContainer' ? stringOf(node.expression) : null)

/** What a place of the code stands in, from the file down to itself. */
function wayTo(ast, { start, end }) {
  const way = [ast.program]
  for (let next = ast.program; next; ) {
    next = [...children(next)].find((child) => child.start <= start && child.end >= end)
    if (next) way.push(next)
  }
  return way
}

/** The names around a place: `ICONS`, `/orders`. They outlive changes of the code beside it. */
const namesAround = (way) => way.flatMap((node, i) => {
  if (node.type === 'ArrayExpression') return node.elements.indexOf(way[i + 1])
  return /^(VariableDeclarator|FunctionDeclaration|ClassMethod|ClassProperty|ObjectMethod|ObjectProperty|JSXAttribute|JSXOpeningElement)$/.test(node.type) ? (nameOf(node.id ?? node.key ?? node.name) ?? []) : []
})

/** What the code says of the thing that a place belongs to: `/orders` for `{ to: '/orders', icon: Cart }` and `{ '/orders': Cart }`. */
const wordsAround = (way) => way.flatMap((node, i) => {
  if (node.type === 'ObjectProperty') return nameOf(node.key) ?? []
  if (node.type === 'SwitchCase') return stringOf(node.test) ?? []
  const beside = node.type === 'ObjectExpression' ? node.properties.filter((p) => p !== way[i + 1]).map((p) => p.value) : node.type === 'JSXOpeningElement' ? node.attributes.map((a) => a.value) : node.type === 'ArrayExpression' && way[i + 1]?.type !== 'ObjectExpression' ? node.elements : []
  return beside.flatMap((one) => stringOf(one) ?? [])
})

/** Tells templates of Angular which icons there are, and shows none of them: `provideLucideIcons(LucideLeaf)`. The settings of a class do the same. */
const GIVES = /^provide[A-Z]\w*Icons$/
/**
 * Places of a file that give an icon of a set as a value: `{ '/orders': Cart }`, `icon={Cart}`. A tag is an element and has an id of its own.
 * @param {string[] | null} names only these icons
 * @returns {{ start: number, end: number, short: boolean, was: string, way: string, words: string[], line: number }[]}
 */
export function saidIn(mod, source, names = null) {
  const known = new Map(mod.imports.flatMap((i) => {
    const icon = fromSet(i)
    return icon?.source === source && icon.name !== '*' && (!names || among(names, icon.name)) ? [[i.local, icon.name]] : []
  }))
  if (!known.size) return []
  const taken = new Map()
  return references(mod.ast.program).flatMap(({ name, type, short, start, end }) => {
    if (!known.has(name) || type) return []
    const way = wayTo(mod.ast, { start, end })
    if (way.some((n) => /^(Import|Export)(Default|Namespace)?Specifier$|^Decorator$/.test(n.type) || (n.type === 'CallExpression' && GIVES.test(n.callee.name))) || /^JSX(Identifier|MemberExpression)$/.test(way.at(-1).type)) return []
    const around = namesAround(way).join('/')
    const n = taken.get(`${around} ${name}`) ?? 0
    taken.set(`${around} ${name}`, n + 1)
    return [{ start, end, short, was: known.get(name), way: n ? `${around}#${n}` : around, words: wordsAround(way), line: way.at(-1).loc.start.line }]
  })
}

/** What an icon is called in a file that has something else by its name: beside `Link` of a router, `LinkIcon`. */
const otherName = (name) => `${name.replace(/Icon$/, '')}Icon`
/** What a tag of an icon needs in its file. A template of Angular takes nothing by itself: its class is told of what stands in it (uses.js). */
export const needOf = ({ name, source, apart }, lang = 'jsx') => {
  if (isFiles(source) && !apart) throw new EditError('Такой иконки в наборе нет.')
  if (lang === 'angular') return { component: name, importPath: null }
  return { component: name, imported: apart ? 'default' : name, importPath: apart ?? source, other: otherName(name) }
}

/** Attributes that say how a drawing behaves where it stands, and not how it is drawn. */
export const STAYS = /^(key|ref|className|style|id|role|title|slot|tabIndex|on[A-Z]\w*|aria-.*|data-.*)$/
/** What else a tag may be told that a component takes as well: `v-if="isOpen"`, `*ngIf="isOpen"`, `[class.big]="isBig"`. */
const KEEPS = { vue: /^v-(if|else|else-if|for|show|once|memo)\b/, angular: /^(\*|#|\[(class|style)\.)/ }

/**
 * The markup of an icon.
 * @param {import('./dialect.js').Dialect} [dialect]
 */
export function tagOf(local, props = {}, more = [], dialect = dialectOf({})) {
  const { text, tag, ends } = dialect.tag?.(local) ?? { text: local }
  return `<${[text, ...Object.entries(props).map(([name, value]) => dialect.attr(name, value, true)), ...more].join(' ')}${ends ? `></${tag}>` : ' />'}`
}

/**
 * Puts another icon where one stands. In a tag only its name changes. A drawing that is written out in the code, or is a component
 * of the project, gives way to a tag with `props`.
 * @param {{ id?: string, way?: string, was: string | null, name: string, source: string, apart?: string | null, from?: string, props?: Record<string, string | number | boolean> }} edit `from` is the set of the old one, where it is another
 */
export function changeIcon(s, mod, edit) {
  if (!isSet(edit.source) || !/^[A-Z]\w*$/.test(edit.name)) throw new EditError('Такой иконки в наборе нет.')
  const gone = () => new EditError('Иконка в коде уже другая.')
  if (!edit.id) {
    const all = saidIn(mod, edit.from ?? edit.source, [edit.was])
    const same = all.filter((one) => one.way === edit.way)
    const [place, ...rest] = same.length ? same : all
    if (!place || rest.length) throw gone()
    const local = addImports(s, mod, [needOf(edit)]).get(edit.name)
    s.overwrite(place.start, place.end, place.short ? `${mod.code.slice(place.start, place.end)}: ${local}` : local)
    return
  }
  const element = mod.elements.get(edit.id)
  if (!element) throw new EditError('Элемент не найден: файл изменился. Обновите страницу редактора.')
  const { openingElement: open, closingElement: close, start, end } = element.node
  const icon = iconOf(mod, element.tag)
  const lang = langOf(mod)
  if (edit.was !== null) {
    if (icon?.name !== edit.was) throw gone()
    if (lang === 'angular') return become(s, mod, element, edit.name)
    const next = icon.whole && icon.source === edit.source ? `${icon.whole}.${edit.name}` : addImports(s, mod, [needOf(edit)], { after: edit.id }).get(edit.name)
    for (const tag of [open, close]) if (tag) s.overwrite(tag.name.start, tag.name.end, next)
    return
  }
  const local = addImports(s, mod, [needOf(edit, lang)], { after: edit.id }).get(edit.name)
  const kept = open.attributes.filter((a) => (a.type === 'JSXAttribute' ? STAYS.test(tagName(a.name)) : KEEPS[lang]?.test(mod.code.slice(a.start, a.end)))).map((a) => mod.code.slice(a.start, a.end))
  s.overwrite(start, end, tagOf(local, edit.props, kept, dialectOf(mod)))
}

/** The same in a file without markup. */
export function changeIconIn(file, code, edit) {
  const was = parseModule(file, code)
  const s = new MagicString(code)
  changeIcon(s, was, edit)
  return tidied(was, s.toString())
}

/** So far from the file of an element its icons are looked for. */
export const LEVELS = 3
const trimmed = (word) => String(word).split(/[?#]/)[0].replace(/(.)\/$/, '$1')

/**
 * Where the code says which icon this is.
 * @param {import('./project.js').Project} project
 * @param {{ ids: string[], source: string, names: string[], said?: string[] }} asked `ids` are the elements that it comes through, the nearest first, `names` what the set calls it, and `said` the words that stand with it on the page and in its data
 * @returns {Promise<{ file: string, line: number, was: string, id?: string, way?: string, by?: string, words: string[] }[]>} one place, or several that only the person can tell apart. `by` is the element that is given the icon
 */
export async function findIcon(project, { ids, source, names, said = [] }) {
  const files = []
  for (const id of ids) {
    const { file, live, element } = project.find(id)
    if (!element) continue
    files.push(file)
    const icon = iconOf(live, element.tag)
    if (icon?.source === source && among(names, icon.name)) return [{ file, id, line: element.line, was: icon.name, words: [] }]
    // `<Tag icon={Star} />`: what an element is given is said in its tag, and tags inside of it speak for themselves.
    const { start, end } = element.node.openingElement
    const inner = [...live.elements.values()].filter((e) => e.node.start > start && e.node.end <= end).map((e) => e.node)
    const given = saidIn(live, source, names).filter((p) => p.start > start && p.end < end && !inner.some((n) => n.start < p.start && n.end > p.end))
    if (given.length) return given.map((p) => ({ ...plain(file, p), by: id }))
  }
  const seen = new Set()
  let near = files
  for (let level = 0; level <= LEVELS && near.length; level++) {
    const found = []
    const next = []
    for (const file of new Set(near)) {
      if (seen.has(file)) continue
      seen.add(file)
      const mod = project.readable(file)
      if (!mod) continue
      found.push(...saidIn(mod, source, names).map((p) => plain(file, p)))
      next.push(...project.besides(file))
      for (const i of mod.imports) if (!isSet(i.source)) next.push(await project.resolveFile(i.source, file))
    }
    if (found.length) return closest(found, said)
    near = next.filter((file) => file && project.exists(file) && project.isCode(file) && !file.includes('node_modules/') && !file.startsWith('..'))
  }
  return []
}

const plain = (file, { way, was, words, line }) => ({ file, way, was, words, line })

/** Of the places that show the same icon, those whose words stand with it on the page. */
export function closest(places, said) {
  const heard = new Set(said.flatMap((word) => [String(word), trimmed(word)]))
  const rated = places.map((place) => place.words.filter((word) => heard.has(word) || heard.has(trimmed(word))).length)
  const most = Math.max(...rated)
  return places.filter((_, i) => rated[i] === most)
}
