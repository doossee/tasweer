// Phrases that an app of Flutter keeps in its own code: `{'en': {'title': 'Market'}}` with a language on each name, `{'title': {'en': 'Market'}}`
// with one on each name of a phrase, or a map or a class for each language.
import { isLocale, keyOf, phrasesOf } from '../laid.js'
import { children } from '../nodes.js'
import { librariesNow, plainOf } from './module.js'
import { comesTo } from './names.js'
import { read } from './syntax.js'
import { bare, valueOf } from './values.js'

/** Short words that are names in any code: `{'id': 'tea'}` is not said in Indonesian. */
const PLAIN = new Set(['am', 'as', 'be', 'he', 'hi', 'id', 'is', 'it', 'lo', 'mr', 'ms', 'my', 'ne', 'no', 'pa', 'ps', 'si', 'so', 'ta', 'te', 'to'])
/** Languages by what people call them in code. */
const CALLED = {
  arabic: 'ar', azerbaijani: 'az', bengali: 'bn', bangla: 'bn', chinese: 'zh', czech: 'cs', dutch: 'nl', english: 'en', farsi: 'fa', french: 'fr', german: 'de', greek: 'el', gujarati: 'gu', hebrew: 'he', hindi: 'hi',
  indonesian: 'id', italian: 'it', japanese: 'ja', kazakh: 'kk', korean: 'ko', kyrgyz: 'ky', malay: 'ms', marathi: 'mr', persian: 'fa', polish: 'pl', portuguese: 'pt', punjabi: 'pa', romanian: 'ro', russian: 'ru', spanish: 'es',
  swedish: 'sv', tajik: 'tg', tamil: 'ta', telugu: 'te', thai: 'th', turkish: 'tr', turkmen: 'tk', ukrainian: 'uk', urdu: 'ur', uzbek: 'uz', vietnamese: 'vi',
}
/** What a list of the languages themselves is called: `{'en': 'English', 'ru': 'Русский'}`. */
const LIST = /lang|locale|countr|flag/i

const areTongues = (names) => names.length > 0 && names.every((name) => name !== null && isLocale(name)) && names.some((name) => !PLAIN.has(name))
/** Whether a map is one phrase in several languages. */
const isSaid = (object) => areTongues(object.properties.map(keyOf)) && object.properties.every((p) => /^(String|Template)Literal$/.test(p.value.type))

/**
 * The language in a name of the code or of a file, `enUS`, `LanguageRu` or `strings_uz`, and what is left of the name without it.
 * @returns {{ locale: string, rest: string } | null}
 */
export function tongueIn(name) {
  const words = [...name.matchAll(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g)]
  for (const [i, word] of words.entries()) {
    const low = word[0].toLowerCase()
    const code = Object.hasOwn(CALLED, low) ? CALLED[low] : /^[a-z]{2}$/.test(low) && isLocale(low) && (words.length === 1 || !PLAIN.has(low)) ? low : null
    if (!code) continue
    const end = word.index + low.length
    const land = low.length === 2 ? /^[_-]?([A-Za-z]{2})(?![a-z])/.exec(name.slice(end)) : null
    return { locale: land ? `${code}_${land[1].toUpperCase()}` : code, rest: name.slice(0, word.index) + name.slice(end + (land?.[0].length ?? 0)) }
  }
  return null
}

/**
 * Whatever in a file may hold phrases, by the name that it stands under: every map that is written out, and the strings of a class. It has the shape that objects of JavaScript have.
 * `isLone` is set where nothing can be added to it.
 * @param {string} file its place in the project
 * @returns {Map<string, { node: object, isLone?: true }>}
 */
export function mapsIn(file, code) {
  const { file: tree, errors } = read(code)
  if (errors.length) throw errors[0]
  const { libraries, root } = librariesNow()
  const scope = libraries.unit(`${root}/${file}`)
  const classes = new Map(tree.list.flatMap((line) => (line.type === 'Class' ? [[line.name, line]] : [])))
  const madeIn = (list, name) => {
    for (const line of list) {
      if (line.type === 'Getter' && line.name === name) return comesTo(line.body)
      const made = line.type === 'Field' && line.list.find((one) => one.name === name)
      if (made) return made.value
    }
    return null
  }
  /** The words that a key is: a string, or a name that stands for one, `titleKey` or `Keys.title`. */
  const wordsOf = (node, home, deep = 0) => {
    const e = bare(node)
    if (e?.type === 'String') return plainOf(code, e) ?? null
    const owner = e?.type === 'Member' && bare(e.value).type === 'Name' ? bare(e.value).name : null
    if ((e?.type !== 'Name' && !owner) || deep > 3) return null
    const own = owner ? madeIn(classes.get(owner)?.list ?? [], e.name) : (madeIn(home?.list ?? [], e.name) ?? madeIn(tree.list, e.name))
    if (own) return wordsOf(own, owner ? classes.get(owner) : home, deep + 1)
    const thing = scope && libraries.find(scope, owner ?? e.name)
    const { code: text, node: value } = valueOf((owner ? thing?.fixed?.get(e.name)?.value : thing?.value) ?? 'null')
    const said = plainOf(text, value)
    return typeof said === 'string' ? said : null
  }

  const shapeOf = (node, home) => {
    const e = bare(node)
    if (e?.type === 'Table') return objectOf(e, home)
    // Things of a list have numbers for their names.
    if (e?.type === 'List') return { type: 'ObjectExpression', isList: true, start: e.open, end: e.end, properties: e.list.map((one, i) => propertyOf(one, String(i), one, home)) }
    if (e?.type !== 'String') return { type: 'Named', node: e, home: home?.name ?? null, start: e?.start, end: e?.end }
    const words = plainOf(code, e)
    return typeof words === 'string' ? { type: 'StringLiteral', value: words, start: e.start, end: e.end, dart: e } : { type: 'TemplateLiteral', expressions: [e], start: e.start, end: e.end }
  }
  const propertyOf = ({ start, end }, key, value, home) => ({ type: 'ObjectProperty', computed: key === null, key: { value: key }, value: shapeOf(value, home), start, end })
  const objectOf = (table, home) => ({
    type: 'ObjectExpression', start: table.open, end: table.end,
    properties: table.list.map((one) => (one.type === 'Spread' ? { type: 'SpreadElement', argument: shapeOf(one.value, home), start: one.start, end: one.end } : propertyOf(one, one.type === 'Entry' ? wordsOf(one.key, home) : null, one.value, home))),
  })

  const found = new Map()
  const add = (name, made) => {
    let key = name
    for (let n = 2; found.has(key); n++) key = `${name}.${n}`
    // A phrase that stands alone is called what it stands under.
    found.set(key, isSaid(made.node) ? { node: { type: 'ObjectExpression', start: made.node.start, end: made.node.end, properties: [{ type: 'ObjectProperty', key: { value: key }, value: made.node, start: made.node.start, end: made.node.end }] }, isLone: true } : made)
  }
  const visit = (node, name, home) => {
    if (node.type === 'Table' && node.list.some((one) => one.type === 'Entry' || one.type === 'Spread')) return add(name, { node: objectOf(node, home) })
    for (const child of children(node)) visit(child, name, home)
  }
  const visitLine = (line, home) => {
    const under = (name) => (home ? `${home.name}.${name}` : name)
    if (line.type === 'Field') for (const { name, value } of line.list) if (value) visit(value, under(name), home)
    if (/^(Getter|Method|NamedFunction)$/.test(line.type)) visit(line.body, under(line.name), home)
  }
  for (const line of tree.list) {
    visitLine(line, null)
    if (line.type !== 'Class' || !line.name) continue
    for (const member of line.list) visitLine(member, line)
    const own = line.list.flatMap((m) => (m.type === 'Getter' ? [{ name: m.name, value: comesTo(m.body) }] : m.type === 'Field' ? m.list : [])).filter(({ value }) => typeof plainOf(code, value) === 'string')
    if (own.length) found.set(line.name, { node: { type: 'ObjectExpression', start: line.start, end: line.end, properties: own.map(({ name, value }) => propertyOf(value, name, value, line)) }, isLone: true })
  }
  return found
}

/** @typedef {{ file: string, index: string, inner: string[], tail?: string[], isLone?: boolean, list: { path: string[], value: string, start: number, end: number, at: number }[] }} Place where one language has its phrases */

/**
 * Phrases of the maps of each language, with those that say the same in the others. A language may have several maps, and another one may have parted its phrases otherwise.
 * @param {string} name
 * @param {Map<string, Place[]>} tongues
 */
function* spacesOf(name, tongues) {
  const all = new Map()
  for (const [locale, places] of tongues) {
    for (const place of places) {
      for (const one of place.list) {
        const key = JSON.stringify(one.path)
        if (!all.has(key)) all.set(key, new Map())
        all.get(key).set(locale, { place, one })
      }
    }
  }
  /** Which maps have the same phrases: one that a language does not have yet goes to where its neighbours are. */
  const kin = new Map()
  for (const own of all.values()) {
    for (const [, { place }] of own) {
      for (const [locale, { place: other }] of own) {
        const met = kin.get(place) ?? kin.set(place, new Map()).get(place)
        const near = met.get(locale) ?? met.set(locale, new Map()).get(locale)
        near.set(other, (near.get(other) ?? 0) + 1)
      }
    }
  }
  const nearest = (own, locale) => [...own.values()].flatMap(({ place }) => [...(kin.get(place).get(locale) ?? [])]).sort(([, a], [, b]) => b - a)[0]?.[0]
  const spaces = new Map()
  for (const own of all.values()) {
    const at = [...tongues].map(([locale, places]) => [locale, own.get(locale)?.place ?? nearest(own, locale) ?? places[0]])
    const id = at.map(([locale, place]) => tongues.get(locale).indexOf(place)).join('.')
    if (!spaces.has(id)) spaces.set(id, new Map(at.map(([locale, place]) => [locale, { ...place, list: [] }])))
    for (const [locale, { one }] of own) spaces.get(id).get(locale).list.push(one)
  }
  for (const [id, languages] of spaces) for (const [locale, { isLone, list, ...place }] of languages) yield { ...place, locale, space: /[1-9]/.test(id) ? `${name}/${id}` : name, names: [], over: false, list: isLone ? list.map((one) => ({ ...one, lone: true })) : list }
}

/** The phrases of a map with a language on each name of them, `{'title': {'en': 'Market'}}`. */
function* turnedIn(object, prefix = []) {
  for (const p of object.properties) {
    const key = keyOf(p)
    const value = key === null ? null : p.value
    if (value?.type !== 'ObjectExpression') continue
    if (!isSaid(value)) yield* turnedIn(value, [...prefix, key])
    else if (!LIST.test(key)) yield { path: [...prefix, key], object: value }
  }
}

const kept = new Map()
/** The same as `mapsIn` for a file as it is now. Nothing for one that cannot be read. */
function mapsOf(file, code) {
  const { version } = librariesNow().libraries
  const known = kept.get(file)
  if (known?.code === code && known.version === version) return known.maps
  let maps = new Map()
  try {
    maps = mapsIn(file, code)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
  kept.set(file, { code, version, maps })
  return maps
}

const hints = new Map()
/** What a file may hold, seen without reading it: maps that name languages, and what has a language in its own name. */
function hintsOf(file, code) {
  const known = hints.get(file)
  if (known?.code === code) return known
  const named = [...code.matchAll(/(['"])([a-z]{2}(?:[-_][A-Za-z]{2,4})?)\1\s*:/g)].some(([, , name]) => isLocale(name) && !PLAIN.has(name))
  const made = [...code.matchAll(/\bclass\s+(\w+)|\b(?:const|final|static|var)\s+(?:[\w<>,? ]+\s+)?(\w+)\s*=\s*(?:const\s*)?(?:<[^>{]*>\s*)?\{/g)].map(([, one, other]) => one ?? other)
  const found = { code, named, called: made.length > 0 && (Boolean(tongueOfFile(file)) || made.some(tongueIn)) }
  hints.set(file, found)
  return found
}
/** The language that a file is for, by its name or by that of a folder. */
function tongueOfFile(file) {
  const parts = file.replace(/\.dart$/, '').split('/')
  for (let i = parts.length - 1; i > 0; i--) {
    const own = i === parts.length - 1 || isLocale(parts[i]) || Object.hasOwn(CALLED, parts[i].toLowerCase()) ? tongueIn(parts[i]) : null
    if (own) return { locale: own.locale, rest: parts.with(i, own.rest).join('/') }
  }
  return null
}

/**
 * What the code of an app says in each language, told the way `readFile` of locales.js does it.
 * @param {Map<string, string>} texts files of the app as they are now, by their places in the project
 */
export function spokenIn(texts) {
  const { libraries, root } = librariesNow()
  const found = []
  const taken = new Set()
  const nameOf = ({ file, index }) => `${file}#${index}`
  const put = (name, tongues) => {
    for (const [locale, places] of tongues) if (!places.length) tongues.delete(locale)
    for (const places of tongues.values()) for (const place of places) taken.add(nameOf(place))
    found.push(...spacesOf(name, tongues))
  }

  /** Where a map is that the code only names: `enUS`, `EnUs.words` or `EnUs().words`. */
  const homeOf = ({ node, home }, file) => {
    const scope = libraries.unit(`${root}/${file}`)
    if (!scope || !/^(Name|Member)$/.test(node?.type)) return null
    if (node.type === 'Name' && home && mapsOf(file, texts.get(file)).has(`${home}.${node.name}`)) return { file, index: `${home}.${node.name}` }
    const at = (thing, index) => (thing?.unit.path.startsWith(`${root}/`) ? { file: thing.unit.path.slice(root.length + 1), index } : null)
    if (node.type === 'Name') return at(libraries.find(scope, node.name), node.name)
    const on = bare(node.value)
    const owner = bare(on?.type === 'Call' ? on.callee : on)
    if (owner?.type === 'Name') return at(libraries.find(scope, owner.name), `${owner.name}.${node.name}`) ?? at(libraries.find(scope, node.name, owner.name), node.name)
    return owner?.type === 'Member' && owner.value.type === 'Name' ? at(libraries.find(scope, owner.name, owner.value.name), `${owner.name}.${node.name}`) : null
  }
  /** Where the phrases of one language are: in a map itself, in one that it only names, and in those that it takes in, `{...home, ...cart}`. */
  function* placesOf(value, at, deep = 0) {
    if (value.type === 'ObjectExpression') {
      const list = phrasesOf(value)
      const others = value.properties.flatMap((p) => (p.type === 'SpreadElement' && p.argument.type === 'Named' ? [p.argument] : []))
      if (list.length || !others.length) yield { ...at, list }
      for (const other of others) yield* placesOf(other, at, deep)
      return
    }
    const home = value.type === 'Named' && deep < 5 ? homeOf(value, at.file) : null
    const map = home && texts.has(home.file) ? mapsOf(home.file, texts.get(home.file)).get(home.index) : null
    if (map) yield* placesOf(map.node, { ...home, inner: [], isLone: map.isLone }, deep + 1)
  }

  for (const [file, code] of texts) {
    if (!hintsOf(file, code).named) continue
    for (const [index, { node, isLone }] of mapsOf(file, code)) {
      const at = { file, index }
      const names = node.properties.map(keyOf)
      if (areTongues(names) && node.properties.every((p) => /^(ObjectExpression|Named)$/.test(p.value.type))) {
        put(nameOf(at), new Map(node.properties.map((p) => [keyOf(p), [...placesOf(p.value, { ...at, inner: [keyOf(p)] })]])))
        continue
      }
      const turned = [...turnedIn(node)]
      const languages = new Set(turned.flatMap(({ object }) => object.properties.map(keyOf)))
      if (!languages.size || (isLone && (languages.size < 2 || LIST.test(index)))) continue
      const said = (locale) => turned.flatMap(({ path, object }) => phrasesOf(object).flatMap((one) => (one.path[0] === locale ? [{ ...one, path }] : [])))
      put(nameOf(at), new Map([...languages].map((locale) => [locale, [{ ...at, inner: [], tail: [locale], isLone, list: said(locale) }]])))
    }
  }

  // Nothing in the code says which language these are for, but their names do.
  const groups = new Map()
  for (const [file, code] of texts) {
    if (!hintsOf(file, code).called) continue
    const ofFile = tongueOfFile(file)
    for (const [index, { node, isLone }] of mapsOf(file, code)) {
      if (taken.has(`${file}#${index}`)) continue
      const own = tongueIn(index)
      const locale = own?.locale ?? ofFile?.locale
      const list = locale ? phrasesOf(node) : []
      if (!list.length) continue
      const name = `${ofFile?.rest ?? file}#${own?.rest ?? index}`
      const tongues = groups.get(name) ?? groups.set(name, new Map()).get(name)
      tongues.set(locale, [...(tongues.get(locale) ?? []), { file, index, inner: [], isLone, list }])
    }
  }
  for (const [name, tongues] of groups) {
    const said = [...tongues.values()].map((places) => new Set(places.flatMap(({ list }) => list.map(({ path }) => path.join('\n')))))
    if (tongues.size > 1 && [...said[0]].some((key) => said.slice(1).some((other) => other.has(key)))) put(name, tongues)
  }
  return found
}
