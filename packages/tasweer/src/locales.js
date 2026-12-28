// Finds translation files and changes single phrases in them.
import fs from 'node:fs'
import path from 'node:path'
import { parse, parseExpression } from '@babel/parser'
import { children } from './parse.js'

const CODES = new Set('ab af ak am ar as az be bg bn bs ca cs cy da de el en eo es et eu fa fi fr ga gl gu he hi hr hu hy id is it ja ka kk km kn ko ky lo lt lv mk ml mn mr ms my nb ne nl nn no pa pl ps pt ro ru sd si sk sl so sq sr sv sw ta te tg th tk tl tr tt ug uk ur uz vi zh zu'.split(' '))
const isLocale = (s) => /^[a-z]{2}([-_]\w{2,4})?$/i.test(s) && CODES.has(s.slice(0, 2).toLowerCase())
const HOME = /^(locales?|i18n|langs?|languages?|translations?|messages|intl|dictionar(y|ies))$/i
/** Names that say "phrases are here" and stand in no key. */
const HOLDER = /^(index|default|resources?|strings|phrases|texts)$/i
const isHolder = (name) => HOME.test(name) || HOLDER.test(name) || isLocale(name)
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'out'])

const isPlace = (name, home) => {
  const stem = name.replace(/\.(json|[cm]?[jt]s)$/, '')
  return stem !== name && !/\.(d|test|spec|config)$/.test(stem) && (home || HOME.test(stem) || stem.split('.').some(isLocale))
}
/** Whether a file may hold phrases, judging by its name. */
export const mayHold = (rel) => isPlace(rel.split('/').at(-1), rel.split('/').slice(0, -1).some((d) => HOME.test(d)))

function* walk(dir, home = false, depth = 0) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory() && depth < 9) yield* walk(full, home || HOME.test(e.name), depth + 1)
    else if (isPlace(e.name, home)) yield full
  }
}

const bare = (n) => (['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'ParenthesizedExpression'].includes(n?.type) ? bare(n.expression) : n)
const unwrap = (n) => {
  const node = bare(n)
  return node?.type === 'CallExpression' ? unwrap(node.arguments[0]) : node
}
const keyOf = (p) => (p.type === 'ObjectProperty' && !p.computed ? String(p.key.name ?? p.key.value) : null)
const valueOf = (object, key) => unwrap(object?.type === 'ObjectExpression' ? object.properties.findLast((p) => keyOf(p) === key)?.value : null)

/** `resources[lang].home` as a list of names. A name that is worked out by the code is null. */
function wayOf(n) {
  const node = bare(n)
  if (node?.type === 'Identifier') return [node.name]
  if (node?.type !== 'MemberExpression') return null
  const before = wayOf(node.object)
  return before && [...before, node.computed ? (node.property.type === 'StringLiteral' ? node.property.value : null) : node.property.name]
}

/**
 * The objects with phrases in a file: a JSON file is one, a module may hold several.
 * `over` tells where an object is laid over phrases read before it, as in `Object.assign(ru.home, extra.ru)`:
 * `to` is the way to those phrases, and `inner` the way inside this object.
 */
function objectsIn(file, code) {
  if (file.endsWith('.json')) return [{ node: unwrap(parseExpression(code)), over: [] }]
  const { program } = parse(code, { sourceType: 'module', plugins: /ts$/.test(file) ? ['typescript'] : [] })
  const objects = []
  const known = new Map() // What the names of the file stand for.
  for (const node of program.body) {
    if (node.type === 'ImportDeclaration') {
      const from = node.source.value.split('/').filter((p) => !/^\.*$/.test(p))
      for (const s of node.specifiers) known.set(s.local.name, s.imported?.name && s.imported.name !== from.at(-1) ? [...from, s.imported.name] : from)
    }
    const d = node.type.startsWith('Export') ? node.declaration : node
    for (const [name, value] of d?.type === 'VariableDeclaration' ? d.declarations.map((v) => [v.id.name, v.init]) : [[null, d]]) {
      const object = unwrap(value)
      if (object?.type === 'ObjectExpression') objects.push({ node: object, name, over: [] })
      else if (name && wayOf(value)) known.set(name, wayOf(value))
    }
  }
  if (!/assign|merge|addResourceBundle/i.test(code)) return objects
  const full = (way, depth = 0) => (depth < 5 && known.has(way[0]) && !isLocale(way[0]) ? full([...known.get(way[0]), ...way.slice(1)], depth + 1) : way)
  const visit = (node) => {
    const call = node.type === 'CallExpression' ? (node.callee.property?.name ?? node.callee.name) : ''
    const [first, ...rest] = node.arguments ?? []
    const [to, sources] =
      call === 'addResourceBundle' ? [[first?.type === 'StringLiteral' ? first.value : null, rest[0]?.value ?? ''], rest.slice(1, 2)]
      : /assign|merge/i.test(call) ? [wayOf(first), rest]
      : []
    if (to) {
      for (const source of sources) {
        const object = bare(source)
        const [name, ...inner] = wayOf(object) ?? []
        if (object.type === 'ObjectExpression') objects.push({ node: object, over: [{ to: full(to), inner: [] }] })
        else if (name) objects.find((o) => o.name === name)?.over.push({ to: full(to), inner })
      }
    }
    for (const child of children(node)) visit(child)
  }
  visit(program)
  return objects
}

function phrases(object, prefix = []) {
  return object.properties.flatMap((p) => {
    const key = keyOf(p)
    const value = key !== null && unwrap(p.value)
    if (!value) return []
    if (value.type === 'ObjectExpression') return phrases(value, [...prefix, key])
    const said = value.type === 'StringLiteral' ? value.value : value.type === 'TemplateLiteral' && !value.expressions.length ? value.quasis[0].value.cooked : null
    return said === null ? [] : [{ path: [...prefix, key], value: said, start: p.start, end: p.end }]
  })
}

const languagesOf = (object) => {
  const keys = object?.type === 'ObjectExpression' ? object.properties.map(keyOf) : []
  return keys.every((k) => k && isLocale(k)) ? keys : []
}

/**
 * Phrases of one file by language. `inner` is the way to them inside an object, `names` is what the code
 * puts before their keys, and `over` is set for those that take the place of others.
 */
function readFile(rel, code) {
  const parts = rel.replace(/\.(json|[cm]?[jt]s)$/, '').split(/[/.]/)
  const at = parts.findLastIndex(isLocale)
  const found = []
  const add = (locale, space, names, index, inner, object, over = false) =>
    object?.type === 'ObjectExpression' && found.push({ locale, space, names, index, inner, over, list: phrases(object) })
  objectsIn(rel, code).forEach(({ node, name, over }, index) => {
    for (const { to, inner } of over) {
      const cut = to.findLastIndex((s) => s === null || isLocale(s))
      const gap = inner.indexOf(null)
      const own = languagesOf(gap < 0 ? inner.reduce(valueOf, node) : inner.slice(0, gap).reduce(valueOf, node))
      const languages = to[cut] ? [to[cut]] : own.length ? own : at >= 0 ? [parts[at]] : []
      const names = to.slice(cut < 0 ? 1 : cut + 1)
      for (const locale of languages) {
        const way = gap >= 0 ? inner.map((s) => s ?? locale) : own.includes(locale) ? [...inner, locale] : inner
        const same = `${parts.join('/')}>${names.join('.')}`
        const again = found.filter((f) => f.locale === locale && f.space.split('#')[0] === same).length
        add(locale, again ? `${same}#${again}` : same, names, index, way, way.reduce(valueOf, node), true)
      }
    }
    if (over.length) return
    const languages = languagesOf(node)
    if (languages.length > 1) for (const locale of languages) add(locale, `${parts.join('/')}#${index}`, [], index, [locale], valueOf(node, locale))
    else if (at >= 0) {
      const space = parts.filter((_, i) => i !== at).join('/')
      const after = at < parts.length - 1 ? parts.slice(at + 1) : parts.slice(at - 1, at)
      add(parts[at], index ? `${space}#${index}` : space, name && !isHolder(name) ? [name] : after.filter((p) => !isHolder(p)), index, [], node)
    }
  })
  return found
}

const files = new Map() // Parsed files by path and content.

/** The key as the code writes it. "translation" is what i18next calls its only namespace, and nobody writes it. */
const keyIn = (names) => names.join('.').replace(/^translation\./, '')

/**
 * All phrases of the project. A phrase has the same key in every language of its space.
 * `layers` holds what is said in each language, with its place: the last one is what the page shows.
 * @param {(rel: string) => string | null} read contents with drafts applied
 * @returns {{ locales: string[], files: Set<string>, phrases: { key: string, path: string[], layers: Record<string, { value: string, space: string, path: string[], file: string }[]> }[], at(space: string, locale: string): { file: string, index: number, inner: string[] } | undefined }}
 */
export function readLocales(root, read) {
  const spaces = new Map()
  const used = new Set()
  for (const full of walk(root)) {
    const rel = path.relative(root, full).split(path.sep).join('/')
    const code = read(rel)
    if (!code || code.length > 2e6) continue
    let hit = files.get(full)
    if (hit?.code !== code) {
      let found = []
      try {
        found = readFile(rel, code)
      } catch {} // Not a file we understand: its texts stay out of reach.
      files.set(full, (hit = { code, found }))
    }
    for (const { locale, space, ...rest } of hit.found) {
      if (!spaces.has(space)) spaces.set(space, new Map())
      spaces.get(space).set(locale, { file: rel, ...rest })
      used.add(rel)
    }
  }
  const out = []
  const locales = new Set()
  const byKey = new Map()
  const laid = ([, languages]) => [...languages.values()].some((l) => l.over)
  for (const [space, languages] of [...spaces].sort((a, b) => laid(a) - laid(b))) {
    const own = new Map()
    for (const [locale, { file, names, list, over }] of languages) {
      if (list.length) locales.add(locale)
      for (const { path: way, value } of list) {
        const key = keyIn([...names, ...way])
        const place = { value, space, path: way, file }
        const under = over ? byKey.get(key) : null
        if (under) {
          for (const p of under) (p.layers[locale] ??= []).push(place)
          continue
        }
        // Each language of the space has a place for the phrase, even when nobody has written it yet.
        if (!own.has(key)) own.set(key, { key, path: way, layers: Object.fromEntries([...languages].map(([l, { file }]) => [l, [{ value: '', space, path: way, file }]])) })
        own.get(key).layers[locale] = [place]
      }
    }
    for (const [key, p] of own) byKey.set(key, [...(byKey.get(key) ?? []), p])
    out.push(...own.values())
  }
  return { locales: [...locales], files: used, phrases: out, at: (space, locale) => spaces.get(space)?.get(locale) }
}

/** What is left of a file without its phrases. */
function restOf(code, found) {
  const cuts = [...new Map(found.flatMap(({ list }) => list.map(({ start, end }) => [start, end])))].sort(([a], [b]) => b - a)
  let rest = cuts.reduce((text, [start, end]) => text.slice(0, start) + text.slice(end), code).replace(/[\s,;]+/g, '')
  // A phrase may have come together with the names it stands under.
  for (let before; before !== rest; ) [before, rest] = [rest, rest.replace(/(?:[\w$]+|"[^"]*"|'[^']*'):\{\}/g, '')]
  return rest
}

/**
 * What the page has to say differently after a change of a translation file. Null when more than phrases has changed.
 * @param all the phrases of the project after it
 * @returns {{ locale: string, key: string[], path: string[], from?: string, to?: string }[] | null}
 * `key` is the way to a phrase with the names that the code puts before it, `path` the way inside its file
 */
export function changesOf(file, before, after, { phrases: all }) {
  let was, now
  try {
    ;[was, now] = [before, after].map((code) => readFile(file, code))
  } catch {
    return null
  }
  if (restOf(before, was) !== restOf(after, now)) return null
  const byPlace = (found) => new Map(found.flatMap(({ locale, space, names, over, list }) => list.map(({ path: way, value }) => [JSON.stringify([locale, space, way]), { locale, space, names, over, way, value }])))
  const [old, next] = [byPlace(was), byPlace(now)]
  return [...new Set([...old.keys(), ...next.keys()])].flatMap((id) => {
    const from = old.get(id)
    const to = next.get(id)
    if (from?.value === to?.value) return []
    const { locale, space, names, over, way } = to ?? from
    // What the page says when there is nothing here: the words that these are laid over.
    const layers = all.find((p) => p.key === keyIn([...names, ...way]) && (over || p.layers[locale]?.[0].space === space))?.layers[locale] ?? []
    const own = layers.findIndex((l) => l.space === space && l.file === file)
    // Other words are laid over these, and the page never says them.
    if (to && own < layers.length - 1) return []
    const under = over ? layers.slice(0, own < 0 ? undefined : own).at(-1)?.value : undefined
    return { locale, key: [...names, ...way], path: way, from: from ? from.value : under, to: to ? to.value : under }
  })
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const line = (s) => s.replace(/\s+/g, ' ').trim()
const seen = new Map() // What each phrase looks like on a page.
/** "Привет, {{name}}" fits "Привет, Анна", and "Читайте <1>здесь</1>" fits "Читайте здесь". */
function fits(value, text) {
  let look = seen.get(value)
  if (!look) {
    const plain = line(value.replace(/<\/?[\w-]+\s*\/?>/g, ''))
    const parts = plain.split(/\{\{?[^}]+\}\}?/)
    look = { plain, pattern: parts.length > 1 && parts.join('').trim().length > 2 ? new RegExp(`^${parts.map(escape).join('.+')}$`) : null }
    seen.set(value, look)
  }
  return Boolean(look.plain) && (look.plain === text || Boolean(look.pattern?.test(text)))
}

const PLURAL = /_(zero|one|two|few|many|other)$/
/** A key, or its last name, without the form that depends on a number. */
export const plainKey = (key) => key.replace(PLURAL, '')
/** Whether the code means this phrase by a key. `title` may stand for `home.title`, but then only the words on the page can tell. */
const means = (p, key) => {
  const own = [p.key, p.path.join('.')]
  // `status.*` is what is known of a key that the code puts together.
  if (key.includes('*')) return own.some((k) => new RegExp(`^${key.split('*').map(escape).join('.+')}$`).test(k))
  return own.some((k) => k === key || plainKey(k) === key)
}
/** The same for a key that is written with more or fewer names before it. Then the words on the page have to agree. */
const nearly = (p, key) => {
  const [full, own] = [p.key, p.path.join('.')].map(plainKey)
  return full.endsWith(`.${key}`) || ((full === own || p.path.length > 1) && key.endsWith(`.${own}`))
}
/** Whether a key may stand for this phrase, as the code writes it. */
export const isAsked = (p, raw) => [means, nearly].some((fits) => fits(p, keyIn([raw.replace(':', '.')])))

/**
 * Phrases an element shows: by the keys in its code, or else by what is on screen.
 * `named` is true for those the code asks for by name, `shown` for those whose words are among the texts.
 */
export function findPhrases({ phrases: all }, keys, texts) {
  const shows = (p) => Object.values(p.layers).some((places) => places.some(({ value }) => texts.some((t) => fits(value, t))))
  const named = keys.flatMap((raw) => {
    const key = keyIn([raw.replace(':', '.')])
    const same = all.filter((p) => means(p, key))
    const shown = same.filter(shows)
    if (shown.length) return shown
    return same.length ? (key.includes('*') ? [] : same) : all.filter((p) => nearly(p, key) && shows(p))
  })
  const found = named.length ? named : texts.some((t) => /\p{L}/u.test(t)) ? all.filter(shows) : []
  return [...new Set(found)].slice(0, 12).map((p) => {
    // What is on screen tells which of the layers the page has taken.
    const places = Object.entries(p.layers).map(([locale, list]) => [locale, list.findLast(({ value }) => texts.some((t) => fits(value, t))) ?? list.at(-1)])
    return {
      key: p.key, path: p.path, named: named.length > 0, shown: shows(p),
      values: Object.fromEntries(places.map(([locale, { value }]) => [locale, value])),
      at: Object.fromEntries(places.map(([locale, { space, path, file }]) => [locale, { space, path, file }])),
    }
  })
}

/** The language a page speaks: the one with most of its words. */
export function languageOf({ locales, phrases: all }, texts) {
  const said = new Set(texts)
  const count = Object.fromEntries(locales.map((l) => [l, 0]))
  for (const { layers } of all) for (const [locale, places] of Object.entries(layers)) if (places.some(({ value }) => said.has(value))) count[locale]++
  return locales.reduce((best, l) => (count[l] > (count[best] ?? 0) ? l : best), null)
}

/** New contents of a translation file with one phrase changed or added: after the one that is named by `after`, or at the end. Null when there is no place for it. */
export function setPhrase(file, code, { index, inner, path: way, value, after }) {
  let object
  try {
    object = objectsIn(file, code)[index]?.node
  } catch {} // Somebody is in the middle of changing it.
  if (!object || typeof value !== 'string') return null
  const json = file.endsWith('.json')
  const quote = json ? '"' : (code.match(/:\s*(['"])/)?.[1] ?? "'")
  const literal = (s) => (quote === '"' ? JSON.stringify(s) : `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`)
  let at = object
  const full = [...inner, ...way]
  for (let i = 0; i < full.length; i++) {
    const property = at.properties.findLast((p) => keyOf(p) === full[i])
    const node = property && unwrap(property.value)
    // `${count} rows` is put together by the code, and words would take the place of that.
    const isPlain = node?.type === 'StringLiteral' || (node?.type === 'TemplateLiteral' && !node.expressions.length)
    if (node && i === full.length - 1) return isPlain ? code.slice(0, node.start) + literal(value) + code.slice(node.end) : null
    if (node?.type === 'ObjectExpression') at = node
    else if (node) return null
    else {
      const last = at.properties.findLast((p) => after && i === full.length - 1 && keyOf(p) === after) ?? at.properties.at(-1)
      const lineStart = (n) => code.lastIndexOf('\n', n - 1) + 1
      const base = code.slice(lineStart(at.start)).match(/^[ \t]*/)[0]
      const indent = last ? code.slice(lineStart(last.start)).match(/^[ \t]*/)[0] : `${base}  `
      const name = (k) => (json || !/^[A-Za-z_$][\w$]*$/.test(k) ? literal(k) : k)
      const rest = full.slice(i)
      const body = rest.reduceRight((inside, k, n) => {
        const pad = indent + '  '.repeat(n)
        return `${name(k)}: ${inside === null ? literal(value) : `{\n${pad}  ${inside}\n${pad}}`}`
      }, null)
      if (last) {
        // A note at the end of its line is about it, and stays there.
        const [, comma = '', note = ''] = code.slice(last.end).match(/^(,?)([^\S\n]*(?:\/\/.*|\/\*.*?\*\/))?/)
        return `${code.slice(0, last.end)},${note}\n${indent}${body}${comma}${code.slice(last.end + comma.length + note.length)}`
      }
      return `${code.slice(0, at.start)}{\n${indent}${body}\n${base}}${code.slice(at.end)}`
    }
  }
  return null
}
