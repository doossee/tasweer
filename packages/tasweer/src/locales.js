// Finds translation files and changes single phrases in them.
import fs from 'node:fs'
import path from 'node:path'
import { parseExpression } from '@babel/parser'
import { stringOf } from './dart/imports.js'
import { mapsIn } from './dart/locales.js'
import { isDart } from './dart/module.js'
import { stringLike } from './dart/words.js'
import { firstForm, formsIn, withForm } from './icu.js'
import { isLocale, keyOf, phrasesOf, propertyAt, readModule, textOf, unwrap, valueAt } from './laid.js'
import { inAnyCase } from './literals.js'
import { isTelling, piecesOf } from './slots.js'

const HOME = /^(locales?|i18n|l10n|langs?|languages?|translations?|messages|intl|dictionar(y|ies))$/i
/** Names that say "phrases are here" and stand in no key. */
const HOLDER = /^(index|default|resources?|strings|phrases|texts)$/i
const isHolder = (name) => HOME.test(name) || HOLDER.test(name) || isLocale(name)
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'out'])
const KIND = /\.(json|arb|[cm]?[jt]s)$/
/** Files of Flutter with phrases: JSON too, with what is said about a phrase beside it, `"@title": {…}`. */
const isArb = (file) => file.endsWith('.arb')

const isPlace = (name, home) => {
  const stem = name.replace(KIND, '')
  return isArb(name) || (stem !== name && !/\.(d|test|spec|config)$/.test(stem) && (home || HOME.test(stem) || stem.split('.').some(isLocale)))
}
/** Whether a file may hold phrases, judging by its name. */
export const mayHold = (rel) => isPlace(rel.split('/').at(-1), rel.split('/').slice(0, -1).some((d) => HOME.test(d)))

function* walk(dir, skip, home = false, depth = 0) {
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {} // It may not be read, or is gone by now.
  for (const e of entries) {
    if (e.name.startsWith('.') || SKIP.has(e.name) || (!depth && skip.has(e.name))) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory() && depth < 9) yield* walk(full, skip, home || HOME.test(e.name), depth + 1)
    else if (isPlace(e.name, home)) yield full
  }
}

const isData = (file) => /\.(json|arb)$/.test(file)
/** What a file with phrases holds, see `readModule`. A JSON file is one object. */
const objectsIn = (file, code) => (isData(file) ? { objects: [{ node: unwrap(parseExpression(code)), top: true }], laid: [] } : readModule(code, /ts$/.test(file)))

/** What a file of Flutter has. What is said about a phrase is none, and one with its forms inside is as many of them: `cart_one`, `cart_many`. */
const phrasesOfArb = (object) =>
  phrasesOf(object).filter((p) => !p.path[0].startsWith('@'))
    .flatMap((p) => formsIn(p.value)?.map(({ form, value }) => ({ ...p, path: [...p.path.slice(0, -1), `${p.path.at(-1)}_${form}`], value })) ?? [p])

/** An object with a language on each of its names. A list of languages, `{ ru: "Русский" }`, is not one. */
const languagesOf = (object) => {
  const own = object?.type === 'ObjectExpression' ? object.properties : []
  return own.every((p) => isLocale(keyOf(p) ?? '') && textOf(unwrap(p.value)) === null) ? own.map(keyOf) : []
}

/** `app_ru.arb` has its language after the name, and `app_zh_Hant.arb` more than one word of it. */
const TONGUE = /_(?=[a-z]{2}(?:_[A-Za-z\d]{2,4})*$)/
const partsOf = (rel) => {
  const parts = rel.replace(KIND, '').split(/[/.]/)
  return isArb(rel) ? [...parts.slice(0, -1), ...parts.at(-1).split(TONGUE)] : parts
}
/** The same space of phrases when its file is called otherwise. */
export function spaceAt(space, old, file) {
  const namesOf = (rel) => {
    const parts = partsOf(rel)
    const at = parts.findLastIndex(isLocale)
    return [parts, parts.filter((_, i) => i !== at)].map((all) => all.join('/'))
  }
  const [was, now] = [old, file].map(namesOf)
  const i = was.findIndex((name) => space.startsWith(name) && /^([#>]|$)/.test(space.slice(name.length)))
  return i < 0 ? space : now[i] + space.slice(was[i].length)
}

/**
 * Phrases of one file by language. `inner` is the way to them inside an object, `names` is what the code
 * puts before their keys, and `over` is set for those that take the place of others. The code hands `lone` ones
 * over one by one: `as` is the name it gives them, and a phrase next to them would not reach the page.
 */
function readFile(rel, code) {
  const parts = partsOf(rel)
  const at = parts.findLastIndex(isLocale)
  const file = parts.join('/')
  const found = []
  const { objects, laid } = objectsIn(rel, code)
  for (const { index, to, inner } of laid) {
    const { node, lone } = objects[index]
    const cut = to.findIndex((s) => s === null || isLocale(s))
    const gap = inner.indexOf(null)
    const own = languagesOf(valueAt(node, gap < 0 ? inner : inner.slice(0, gap)))
    const languages = to[cut] ? [to[cut]] : own.length ? own : at >= 0 ? [parts[at]] : []
    const names = to.slice(cut < 0 ? 1 : cut + 1)
    for (const locale of languages) {
      const way = gap >= 0 ? inner.map((s) => s ?? locale) : own.includes(locale) ? [...inner, locale] : inner
      const object = valueAt(node, way)
      const add = (space, more) => {
        const again = found.filter((f) => f.locale === locale && f.space.split('#')[0] === space).length
        found.push({ locale, space: again ? `${space}#${again}` : space, index, over: true, ...more })
      }
      if (object?.type === 'ObjectExpression') {
        const list = phrasesOf(object).map((p) => ({ ...p, ...(lone && { lone }) }))
        // It only brings together words from other places.
        if (!list.length && object.properties.length) continue
        const name = lone ? `=${list[0].path}` : ''
        add(`${file}>${names.join('.')}${name}`, { names, inner: way, list })
      } else if (textOf(object) !== null && way.length && names.length) {
        const { start, end } = propertyAt(node, way)
        add(`${file}>${names.slice(0, -1).join('.')}=${names.at(-1)}`, { names: names.slice(0, -1), inner: way.slice(0, -1), list: [{ path: way.slice(-1), as: names.slice(-1), value: textOf(object), start, end, lone: true }] })
      }
    }
  }
  const taken = new Set(found.flatMap(({ list }) => list.map((p) => p.start)))
  const used = new Set(laid.map((l) => l.index))
  objects.forEach(({ node, name, top, whole }, index) => {
    if ((!top && !whole) || node?.type !== 'ObjectExpression') return
    const add = (locale, space, names, inner) => {
      const object = valueAt(node, inner)
      if (object?.type !== 'ObjectExpression') return
      const list = (isArb(rel) ? phrasesOfArb : phrasesOf)(object).filter((p) => !taken.has(p.start))
      if (list.length || !used.has(index)) found.push({ locale, space, names, index, inner, over: false, list })
    }
    const languages = languagesOf(node)
    if (languages.length > (whole ? 0 : 1)) for (const locale of languages) add(locale, `${file}#${index}`, [], [locale])
    else if (at >= 0) {
      const space = parts.filter((_, i) => i !== at).join('/')
      const after = at < parts.length - 1 ? parts.slice(at + 1) : parts.slice(at - 1, at)
      add(parts[at], index ? `${space}#${index}` : space, name && !isHolder(name) ? [name] : isArb(rel) ? [] : after.filter((p) => !isHolder(p)), [])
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
 * @param {Set<string>} [skip] folders of the project that have none
 * @param {(ReturnType<typeof import('./dart/locales.js').spokenIn>[number] & { isMade?: boolean })[]} [spoken] phrases that the code has in itself. Its files are no translation files, and what `isMade` a tool has written from those
 * @returns {{ locales: string[], files: Set<string>, phrases: { key: string, path: string[], layers: Record<string, { value: string, space: string, path: string[], file: string }[]> }[], at(space: string, locale: string): { file: string, index: number | string, inner: string[], tail?: string[] } | undefined, isPhrase(file: string, start: number): boolean, copiesOf(phrase: { path: string[], locale: string, after?: string }): { space: string, path: string[], after?: string }[] }}
 *   `isPhrase` tells whether a string at this place of the code is one, and `copiesOf` where a tool has written the same phrase once more
 */
export function readLocales(root, read, skip = new Set(), spoken = []) {
  const spaces = new Map()
  const used = new Set()
  const add = (file, { locale, space, ...rest }) => {
    if (!spaces.has(space)) spaces.set(space, new Map())
    spaces.get(space).set(locale, { file, ...rest })
  }
  for (const full of walk(root, skip)) {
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
    for (const one of hit.found) add(rel, one)
    if (hit.found.length) used.add(rel)
  }
  for (const { file, ...one } of spoken) add(file, one)
  const own = new Set(spoken.flatMap(({ file, list }) => list.map(({ at }) => `${at} ${file}`)))
  const out = []
  const locales = new Set()
  const byKey = new Map()
  const laid = ([, languages]) => [...languages.values()].some((l) => l.over)
  const copies = new Map()
  const nameIn = (locale, way, sign = '.') => `${locale.replace('-', '_')} ${way.join(sign)}`
  for (const [space, languages] of [...spaces].sort((a, b) => laid(a) - laid(b))) {
    const own = new Map()
    for (const [locale, { file, names, list, over, isMade }] of languages) {
      if (isMade) {
        for (const { path: way } of list) copies.set(nameIn(locale, way), [...(copies.get(nameIn(locale, way)) ?? []), { space, path: way }])
        continue
      }
      if (list.length) locales.add(locale)
      for (const { path: way, as = way, value, lone } of list) {
        const key = keyIn([...names, ...as])
        const place = { value, space, path: way, file, ...(lone && { lone }) }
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
    if ([...languages.values()].some(({ file }) => isArb(file))) joinForms(own)
    for (const [key, p] of own) byKey.set(key, [...(byKey.get(key) ?? []), p])
    out.push(...own.values())
  }
  return {
    locales: [...locales], files: used, phrases: out,
    at: (space, locale) => spaces.get(space)?.get(locale),
    isPhrase: (file, start) => own.has(`${start} ${file}`),
    copiesOf({ path: way, locale, after }) {
      const last = after ?? way.at(-1)
      const there = [...way.slice(0, -1), last]
      // Some tools make one name of the whole way: `login_title`.
      const found = [...new Set(['.', '_'].flatMap((sign) => copies.get(nameIn(locale, there, sign)) ?? []))]
      return found.map(({ space, path: at }) => ({ space, path: [...at.slice(0, -1), at.at(-1).slice(0, -last.length) + way.at(-1)], ...(after && { after: at.at(-1) }) }))
    },
  }
}

/** One language may say the same with any number where another has a form for each. */
function joinForms(phrases) {
  const forms = [...phrases].filter(([key]) => plainKey(key) !== key)
  for (const [key, { layers }] of forms) for (const [locale, [place]] of Object.entries(phrases.get(plainKey(key))?.layers ?? {})) if (place.value) layers[locale] = [place]
  for (const [key] of forms) phrases.delete(plainKey(key))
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
  const byPlace = (found) => new Map(found.flatMap(({ locale, space, names, over, list }) => list.map(({ path: way, as = way, value }) => [JSON.stringify([locale, space, way]), { locale, space, key: [...names, ...as], over, way, value }])))
  const [old, next] = [byPlace(was), byPlace(now)]
  return [...new Set([...old.keys(), ...next.keys()])].flatMap((id) => {
    const from = old.get(id)
    const to = next.get(id)
    if (from?.value === to?.value) return []
    const { locale, space, key, over, way } = to ?? from
    // What the page says when there is nothing here: the words that these are laid over.
    const layers = all.find((p) => p.key === keyIn(key) && (over || p.layers[locale]?.[0].space === space))?.layers[locale] ?? []
    const own = layers.findIndex((l) => l.space === space && l.file === file)
    // Other words are laid over these, and the page never says them.
    if (to && own < layers.length - 1) return []
    // A language that has no such phrase yet says nothing in it, and has no name for it either.
    const under = (over && layers.slice(0, own < 0 ? undefined : own).at(-1)?.value) || undefined
    return { locale, key, path: way, from: from ? from.value : under, to: to ? to.value : under }
  })
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const line = (s) => s.replace(/\s+/g, ' ').trim()
const seen = new Map() // What each phrase looks like on a page.
function lookOf(value) {
  let look = seen.get(value)
  if (!look) {
    const plain = line(value.replace(/<\/?[\w-]+\s*\/?>/g, ''))
    const parts = piecesOf(plain)
    const isCount = (part) => parts.length === 3 || /^\{+\s*count\b/.test(part)
    const pattern = parts.map((part, i) => (i % 2 ? (isCount(part) ? '(.+)' : '.+') : escape(part))).join('')
    look = { plain, pattern: parts.length > 1 && isTelling(parts) ? new RegExp(`^${pattern}$`) : null }
    seen.set(value, look)
  }
  return look
}
/** "Привет, {{name}}" fits "Привет, Анна", and "Читайте <1>здесь</1>" fits "Читайте здесь". With `isTurned` the code may put the words into other letters, "ПРИВЕТ, АННА". */
export function fits(value, text, isTurned = false) {
  const { plain, pattern } = lookOf(value)
  if (isTurned) return Boolean(plain) && (inAnyCase(plain) === inAnyCase(text) || Boolean(pattern && new RegExp(pattern.source, 'iu').test(text)))
  return Boolean(plain) && (plain === text || Boolean(pattern?.test(text)))
}
/** Whether these words are among others: "Свободно {{count}}" in "Парковка · Свободно 5". */
const isWithin = (value, text) => {
  const { plain, pattern } = lookOf(value)
  return /\p{L}{2}/u.test(plain) && (text.includes(plain) || Boolean(pattern && new RegExp(pattern.source.slice(1, -1)).test(text)))
}
/** The number that "{{count}} мест" shows as "1 250 мест". */
function countIn(value, text) {
  const said = text.match(lookOf(value).pattern ?? /^$/)?.[1]
  const number = said ? Number(said.replace(/\s/g, '').replace(',', '.')) : Number.NaN
  return Number.isNaN(number) ? null : number
}

const PLURAL = /_(zero|one|two|few|many|other)$/
/** A key, or its last name, without the form that depends on a number. */
export const plainKey = (key) => key.replace(PLURAL, '')
const formFor = (locale, number) => {
  try {
    return new Intl.PluralRules(locale.replaceAll('_', '-')).select(number)
  } catch {
    return 'other' // Not a language that the computer knows.
  }
}
/** A number that a form is for: 1, 2, 5. */
export function likeOf(locale, key) {
  const form = key.match(PLURAL)?.[1]
  return (form && [1, 2, 3, 5, 0, 11, 100, 1.5].find((n) => formFor(locale, n) === form)) ?? null
}
const spaceOf = ({ layers }) => Object.values(layers)[0]?.[0]?.space
/** All forms of a phrase that depends on a number: `rows_one`, `rows_many` and `rows` itself. None for one that says the same with any. */
export function formsOf({ phrases: all }, phrase) {
  const plain = plainKey(phrase.key)
  const forms = all.filter((p) => plainKey(p.key) === plain && spaceOf(p) === spaceOf(phrase))
  // `step_one` and `step_two` are only names.
  return forms.some((p) => /_(many|other)$/.test(p.key)) ? forms : []
}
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
/** `day` holds `day.one` and `day.other`, and what the code says beside the key tells which of them is meant. */
const holds = (p, key) => p.key.startsWith(`${key}.`)
/** What a key of the code may stand for: before a colon comes a file of phrases, `menu:title`, or it is only a sign: `Total: `. */
const keysOf = (raw) => [...new Set([raw, raw.replace(':', '.')].map((key) => keyIn([key])))]
/** Whether a key may stand for this phrase, as the code writes it. */
export const isAsked = (p, raw) => keysOf(raw).some((key) => means(p, key) || nearly(p, key))

/**
 * Phrases an element shows: by the keys in its code, or else by what is on screen. Of the forms for one, few and many it is the one that goes with the number there.
 * `named` is true for those the code asks for by name, `shown` for those whose words are among the texts.
 * With `isTurned` they may be there in other letters, large ones in place of small.
 */
export function findPhrases(locales, keys, texts, locale = null, isTurned = false) {
  const { phrases: all } = locales
  const isIt = (value) => texts.some((t) => fits(value, t, isTurned))
  const shows = (p) => Object.values(p.layers).some((places) => places.some(({ value }) => isIt(value)))
  const named = keys.flatMap((raw) => {
    const own = keysOf(raw)
    const among = (fits) => all.filter((p) => own.some((key) => fits(p, key)))
    const same = among(means)
    const shown = same.filter(shows)
    if (shown.length) return shown
    if (same.length) return raw.includes('*') ? [] : same
    const near = among(nearly).filter(shows)
    return near.length ? near : among(holds).filter(shows)
  })
  const found = new Set(named.length ? named : texts.some((t) => /\p{L}/u.test(t)) ? all.filter(shows) : [])
  for (const p of found) {
    const forms = found.size > 1 ? formsOf(locales, p).filter((form) => found.has(form)) : []
    if (forms.length < 2) continue
    const [count] = forms.flatMap(({ layers }) => (layers[locale] ?? []).flatMap(({ value }) => texts.map((t) => countIn(value, t)))).filter((n) => n !== null)
    const ends = (form) => forms.find(({ key }) => key.endsWith(`_${form}`))
    const best = (count !== undefined && ends(formFor(locale, count))) || ends('other') || forms.at(-1)
    for (const form of forms) if (form !== best) found.delete(form)
  }
  return [...found].map((p) => {
    // What is on screen tells which of the layers the page has taken.
    const places = Object.entries(p.layers).map(([locale, list]) => [locale, list.findLast(({ value }) => isIt(value)) ?? list.at(-1)])
    return {
      key: p.key, path: p.path, named: named.length > 0, shown: shows(p),
      values: Object.fromEntries(places.map(([locale, { value }]) => [locale, value])),
      at: Object.fromEntries(places.map(([locale, { space, path, file }]) => [locale, { space, path, file }])),
    }
  })
}

/**
 * What a string of the code says on the page as a key of a phrase, and which phrase that is, or null when it is none.
 * @param {string[]} texts what is on screen: it tells which phrase is meant by the last name of its key, `name` for `users.name`
 * @returns {(raw: string) => { words: string, phrase: object } | null}
 */
export function sayer({ phrases: all }, locale, texts) {
  const shown = new Set(texts)
  const saidBy = (p) => (locale ? p.layers[locale]?.at(-1)?.value : Object.values(p.layers).map((l) => l.at(-1)?.value).find((value) => shown.has(value)))
  const byKey = new Map(all.map((p) => [p.key, p]))
  let byEnd
  return (raw) => {
    const own = keysOf(raw).map((key) => byKey.get(key)).find(Boolean)
    if (own) return saidBy(own) ? { words: saidBy(own), phrase: own } : null
    const key = keysOf(raw).at(-1)
    if (!/^[\w-]+(\.[\w-]+)*$/.test(key)) return null
    if (!byEnd) {
      byEnd = new Map()
      for (const p of all) {
        const words = saidBy(p)
        if (!shown.has(words)) continue
        for (let end = p.key, at; (at = end.indexOf('.')) >= 0; ) byEnd.set((end = end.slice(at + 1)), { words, phrase: p })
      }
    }
    return byEnd.get(key) ?? null
  }
}

/** Whether a text is put together from phrases that the code asks for by these keys. */
export const isJoined = (locales, keys, text) => findPhrases(locales, keys, []).some((p) => Object.values(p.values).some((value) => isWithin(value, text)))

/** The language a page speaks: the one with most of its words. */
export function languageOf({ locales, phrases: all }, texts) {
  const said = new Set(texts)
  const count = Object.fromEntries(locales.map((l) => [l, 0]))
  for (const { layers } of all) for (const [locale, places] of Object.entries(layers)) if (places.some(({ value }) => said.has(value))) count[locale]++
  return locales.reduce((best, l) => (count[l] > (count[best] ?? 0) ? l : best), null)
}

/**
 * New contents of a translation file with one phrase changed or added: after the one that is named by `after`, or at the end. Null when there is no place for it.
 * `tail` is what stands after the names of the phrase: its language, when each phrase has all of its own.
 */
export function setPhrase(file, code, { index, inner, path: way, tail = [], value, after }) {
  const isCode = isDart(file)
  let place
  try {
    place = isCode ? mapsIn(file, code).get(index) : objectsIn(file, code).objects[index]
  } catch {} // Somebody is in the middle of changing it.
  if (!place || typeof value !== 'string') return null
  const json = isData(file)
  const quote = json ? '"' : (code.match(/:\s*(['"])/)?.[1] ?? "'")
  const literal = (s) => (isCode ? stringOf(s, code) : quote === '"' ? JSON.stringify(s) : `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`)
  let at = place.node
  const full = [...inner, ...way, ...tail]
  const own = full.length - tail.length - 1
  for (let i = 0; i < full.length; i++) {
    const property = at.properties.findLast((p) => keyOf(p) === full[i])
    const node = property && unwrap(property.value)
    // `${count} rows` is put together by the code, and words would take the place of that.
    if (node && i === full.length - 1) return textOf(node) !== null ? code.slice(0, node.start) + (node.dart ? stringLike(node.dart, value, code) : literal(value)) + code.slice(node.end) : null
    const form = isArb(file) && !node ? full[i].match(PLURAL)?.[1] : undefined
    if (form) {
      const textAt = (key) => unwrap(at.properties.findLast((p) => keyOf(p) === key)?.value)
      const [own, like] = [full[i], after ?? ''].map((key) => textAt(plainKey(key)))
      if (own) {
        const next = withForm(textOf(own) ?? '', form, value)
        return next && code.slice(0, own.start) + literal(next) + code.slice(own.end)
      }
      // The first form makes the phrase, and the others find it there.
      return setPhrase(file, code, { index, inner, path: [...way.slice(0, -1), plainKey(way.at(-1))], value: firstForm(like && textOf(like), form, value), after: after && plainKey(after) })
    }
    if (node?.type === 'ObjectExpression') at = node
    else if (node || at.isList || ((place.lone || place.isLone) && at === place.node)) return null
    else {
      const last = at.properties.findLast((p) => after && i === own && keyOf(p) === after) ?? at.properties.at(-1)
      const lineStart = (n) => code.lastIndexOf('\n', n - 1) + 1
      const base = code.slice(lineStart(at.start)).match(/^[ \t]*/)[0]
      const indent = last ? code.slice(lineStart(last.start)).match(/^[ \t]*/)[0] : `${base}  `
      const name = (k) => (json || isCode || !/^[A-Za-z_$][\w$]*$/.test(k) ? literal(k) : k)
      const rest = full.slice(i)
      // Code of Dart has a short map on one line, and a comma after the last thing of a long one.
      const isOnOne = (start, end) => isCode && !code.slice(start, end).includes('\n')
      const short = rest.reduceRight((inside, k) => `${name(k)}: ${inside === null ? literal(value) : `{${inside}}`}`, null)
      if (last && isOnOne(at.start, last.end)) return `${code.slice(0, last.end)}, ${short}${code.slice(last.end)}`
      const comma = isCode ? ',' : ''
      const body = last && rest.length > 1 && isOnOne(last.start, last.end) ? short : rest.reduceRight((inside, k, n) => {
        const pad = indent + '  '.repeat(n)
        return `${name(k)}: ${inside === null ? literal(value) : `{\n${pad}  ${inside}${comma}\n${pad}}`}`
      }, null)
      if (last) {
        // A note at the end of its line is about it, and stays there.
        const [, next = '', note = ''] = code.slice(last.end).match(/^(,?)([^\S\n]*(?:\/\/.*|\/\*.*?\*\/))?/)
        return `${code.slice(0, last.end)},${note}\n${indent}${body}${next}${code.slice(last.end + next.length + note.length)}`
      }
      return `${code.slice(0, at.start)}{\n${indent}${body}${comma}\n${base}}${code.slice(at.end)}`
    }
  }
  return null
}
