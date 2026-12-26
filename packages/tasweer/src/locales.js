// Finds translation files and changes single phrases in them.
import fs from 'node:fs'
import path from 'node:path'
import { parse, parseExpression } from '@babel/parser'

const CODES = new Set('ab af ak am ar as az be bg bn bs ca cs cy da de el en eo es et eu fa fi fr ga gl gu he hi hr hu hy id is it ja ka kk km kn ko ky lo lt lv mk ml mn mr ms my nb ne nl nn no pa pl ps pt ro ru sd si sk sl so sq sr sv sw ta te tg th tk tl tr tt ug uk ur uz vi zh zu'.split(' '))
const isLocale = (s) => /^[a-z]{2}([-_]\w{2,4})?$/i.test(s) && CODES.has(s.slice(0, 2).toLowerCase())
const HOME = /^(locales?|i18n|langs?|languages?|translations?|messages|intl|dictionar(y|ies))$/i
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'out'])

function* walk(dir, home = false, depth = 0) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue
    const full = path.join(dir, e.name)
    const stem = e.name.replace(/\.(json|[cm]?[jt]s)$/, '')
    if (e.isDirectory() && depth < 9) yield* walk(full, home || HOME.test(e.name), depth + 1)
    else if (stem !== e.name && !/\.(d|test|spec|config)$/.test(stem) && (home || HOME.test(stem) || stem.split('.').some(isLocale))) yield full
  }
}

const unwrap = (n) =>
  n?.type === 'TSAsExpression' || n?.type === 'TSSatisfiesExpression' || n?.type === 'ParenthesizedExpression' ? unwrap(n.expression)
  : n?.type === 'CallExpression' ? unwrap(n.arguments[0])
  : n
const keyOf = (p) => (p.type === 'ObjectProperty' && !p.computed ? String(p.key.name ?? p.key.value) : null)

/** The objects with phrases in a file: a JSON file is one, a module may hold several. */
function objectsIn(file, code) {
  if (file.endsWith('.json')) return [unwrap(parseExpression(code))]
  const { program } = parse(code, { sourceType: 'module', plugins: /ts$/.test(file) ? ['typescript'] : [] })
  return program.body.flatMap((node) => {
    const d = node.type.startsWith('Export') ? node.declaration : node
    const values = d?.type === 'VariableDeclaration' ? d.declarations.map((v) => v.init) : [d]
    return values.map(unwrap)
  }).filter((n) => n?.type === 'ObjectExpression')
}

function phrases(object, prefix = []) {
  return object.properties.flatMap((p) => {
    const key = keyOf(p)
    const value = key !== null && unwrap(p.value)
    if (!value) return []
    if (value.type === 'ObjectExpression') return phrases(value, [...prefix, key])
    if (value.type === 'StringLiteral') return [{ path: [...prefix, key], value: value.value, node: value }]
    if (value.type === 'TemplateLiteral' && !value.expressions.length) return [{ path: [...prefix, key], value: value.quasis[0].value.cooked, node: value }]
    return []
  })
}

/** Phrases of one file by language. `inner` is the way to the language inside a file that holds several. */
function readFile(rel, code) {
  const parts = rel.replace(/\.(json|[cm]?[jt]s)$/, '').split(/[/.]/)
  const at = parts.findLastIndex(isLocale)
  const found = []
  objectsIn(rel, code).forEach((object, index) => {
    const keys = object.properties.map(keyOf)
    if (keys.length > 1 && keys.every((k) => k && isLocale(k))) {
      for (const p of object.properties) {
        const value = unwrap(p.value)
        if (value.type === 'ObjectExpression') found.push({ locale: keyOf(p), space: `${parts.join('/')}#${index}`, index, inner: [keyOf(p)], list: phrases(value) })
      }
    } else if (at >= 0) {
      const space = parts.filter((_, i) => i !== at).join('/')
      found.push({ locale: parts[at], space: index ? `${space}#${index}` : space, index, inner: [], list: phrases(object) })
    }
  })
  return found
}

const files = new Map() // Parsed files by path and content.

/**
 * All phrases of the project. A phrase has the same key in every language of its space.
 * @param {(rel: string) => string | null} read contents with drafts applied
 * @returns {{ locales: string[], phrases: { space: string, path: string[], key: string, values: Record<string, string> }[], at(space: string, locale: string): { file: string, index: number, inner: string[] } | undefined }}
 */
export function readLocales(root, read) {
  const spaces = new Map()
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
    for (const { locale, space, index, inner, list } of hit.found) {
      if (!spaces.has(space)) spaces.set(space, new Map())
      spaces.get(space).set(locale, { file: rel, index, inner, list })
    }
  }
  const out = []
  const locales = new Set()
  for (const [space, languages] of spaces) {
    const byKey = new Map()
    for (const [locale, { list }] of languages) {
      if (list.length) locales.add(locale)
      for (const p of list) {
        const key = p.path.join('.')
        if (!byKey.has(key)) byKey.set(key, { space, path: p.path, key, values: Object.fromEntries([...languages.keys()].map((l) => [l, ''])) })
        byKey.get(key).values[locale] = p.value
      }
    }
    out.push(...byKey.values())
  }
  return { locales: [...locales], phrases: out, at: (space, locale) => spaces.get(space)?.get(locale) }
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** "Привет, {{name}}" fits "Привет, Анна". */
const fits = (value, text) => {
  if (value.replace(/\s+/g, ' ').trim() === text) return true
  if (!/\{[^}]+\}/.test(value)) return false
  const parts = value.replace(/\s+/g, ' ').trim().split(/\{\{?[^}]+\}\}?/)
  return parts.join('').trim().length > 2 && new RegExp(`^${parts.map(escape).join('.+')}$`).test(text)
}

/** Phrases an element shows: by the keys in its code, or else by what is on screen. */
export function findPhrases({ phrases: all }, keys, texts) {
  const named = keys.flatMap((raw) => {
    const [space, key] = raw.includes(':') ? raw.split(/:(.*)/s) : [null, raw]
    // Plural forms live under the key with a suffix.
    const same = all.filter((p) => (p.key === key || new RegExp(`^${escape(key)}_(zero|one|two|few|many|other)$`).test(p.key)) && (!space || p.space.split('/').includes(space)))
    const seen = same.filter((p) => texts.some((t) => Object.values(p.values).some((v) => v && fits(v, t))))
    return seen.length ? seen : same
  })
  const found = named.length ? named : texts.filter((t) => /\p{L}/u.test(t)).flatMap((t) => all.filter((p) => Object.values(p.values).some((v) => v && fits(v, t))))
  return [...new Set(found)].slice(0, 12)
}

/** New contents of a translation file with one phrase changed or added. Null when there is no place for it. */
export function setPhrase(file, code, { index, inner, path: way, value }) {
  const object = objectsIn(file, code)[index]
  if (!object) return null
  const json = file.endsWith('.json')
  const quote = json ? '"' : (code.match(/:\s*(['"])/)?.[1] ?? "'")
  const literal = (s) => (quote === '"' ? JSON.stringify(s) : `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`)
  let at = object
  const full = [...inner, ...way]
  for (let i = 0; i < full.length; i++) {
    const property = at.properties.findLast((p) => keyOf(p) === full[i])
    const node = property && unwrap(property.value)
    if (node && i === full.length - 1) return ['StringLiteral', 'TemplateLiteral'].includes(node.type) ? code.slice(0, node.start) + literal(value) + code.slice(node.end) : null
    if (node?.type === 'ObjectExpression') at = node
    else if (node) return null
    else {
      const last = at.properties.at(-1)
      const lineStart = (n) => code.lastIndexOf('\n', n - 1) + 1
      const base = code.slice(lineStart(at.start)).match(/^[ \t]*/)[0]
      const indent = last ? code.slice(lineStart(last.start)).match(/^[ \t]*/)[0] : `${base}  `
      const name = (k) => (json || !/^[A-Za-z_$][\w$]*$/.test(k) ? literal(k) : k)
      const rest = full.slice(i)
      const body = rest.reduceRight((inside, k, n) => {
        const pad = indent + '  '.repeat(n)
        return `${name(k)}: ${inside === null ? literal(value) : `{\n${pad}  ${inside}\n${pad}}`}`
      }, null)
      if (last) return `${code.slice(0, last.end)},\n${indent}${body}${code.slice(last.end)}`
      return `${code.slice(0, at.start)}{\n${indent}${body}\n${base}}${code.slice(at.end)}`
    }
  }
  return null
}
