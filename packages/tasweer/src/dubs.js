// A block gets a class of its own when its look is to be another one and no rule is about it alone: what that is called, and how it comes into the code.
import { classesAsked, isByName, sheetsTaken } from './cssmodules.js'
import { classKey } from './classes.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { everyClass } from './looks.js'
import { isSfc } from './nodes.js'
import { apply } from './render.js'
import { rulesIn, sheetsIn } from './sheets.js'

/** What people call the tags of a page. All others are called by the last word of their name. */
const CALLS = Object.entries({
  title: 'h1 h2 h3 h4 h5 h6', text: 'p span small strong em b i u s mark time abbr cite del ins sub sup dd', link: 'a', image: 'img picture', icon: 'svg', list: 'ul ol dl menu', item: 'li', field: 'input textarea select',
  cell: 'td th', row: 'tr', head: 'thead', body: 'tbody', code: 'pre kbd samp', caption: 'figcaption', quote: 'blockquote', line: 'hr', term: 'dt', side: 'aside',
}).flatMap(([name, tags]) => tags.split(' ').map((tag) => [tag, name]))
const calls = new Map(CALLS)
const wordsOf = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z\d]+/).filter(Boolean)
/** One word for a block. */
function wordFor({ tag, texts, phrases, dynamicText, node }) {
  const own = wordsOf((node.said ?? tag).split('.').at(-1)).at(-1) ?? ''
  if (own === 'div' || !/^[a-z][a-z\d]{0,11}$/.test(own)) return calls.get(own) ?? (texts.length || phrases.length || dynamicText ? 'text' : 'block')
  return calls.get(own) ?? own
}

const STYLES = {
  kebab: { is: /^[a-z\d]+(-[a-z\d]+)+$/, of: (words) => words.join('-') },
  camel: { is: /^[a-z\d]+([A-Z][a-z\d]*)+$/, of: (words) => words.map((word, i) => (i ? word[0].toUpperCase() + word.slice(1) : word)).join('') },
  parts: { is: /^[a-z\d]+(-[a-z\d]+)*__[a-z\d]+(-[a-z\d]+)*$/, of: (words) => (words.length > 1 ? `${words.slice(0, -1).join('-')}__${words.at(-1)}` : words[0]) },
  snake: { is: /^[a-z\d]+(_[a-z\d]+)+$/, of: (words) => words.join('_') },
}
/** How the classes of a sheet are written, or else how such ones are written as a rule. */
function styleOf(names, usual) {
  const count = (style) => names.filter((name) => STYLES[style].is.test(name)).length
  return [usual, ...Object.keys(STYLES)].reduce((best, style) => (count(style) > count(best) ? style : best))
}

const CLASSES = /\.((?:\\.|[\w-]|[^\x00-\x7f])+)/gu
const namesIn = (rules) => [...new Set(rules.flatMap(({ selectors }) => selectors.flatMap((one) => [...one.matchAll(CLASSES)].map(([, name]) => name.replace(/\\(.)/g, '$1')))))]
/** Words that say nothing of what a block is: `footer-inner` is of the footer. */
const EMPTY = /^(block|text|list|item|inner|outer|wrapper|wrap|container|content|box|root|main)$/
/** Longer ones nobody wants to read. */
const LONG = 3

/** Whether the rules of a sheet are about the component alone that it stands in. */
export function isApart(project, file, sheet = 0) {
  if (project.selectors) return !project.commonSheets().includes(file)
  if (!isSfc(file)) return false
  const own = sheetsIn(file, project.current(file))
  return !own.length || !own[sheet]?.isOpen
}

/** The classes that a block has already, and how it asks for them. */
function wornBy(live, { id, className }, source) {
  return source === null ? everyClass(className) : (classesAsked(live).blocks.get(id) ?? []).flatMap((ask) => (ask.source === source && ask.name) || [])
}

/**
 * A name for a class that nothing else in reach goes by. In styles of its own a component needs no more than a word, `title`, and for all of the site that is told apart by what it stands in: `hero-title`.
 * @param {{ file: string, sheet?: number, source: string | null, busy?: string[] | true }} home the sheet that its rule comes to, and how the code asks for that. `busy` are words that other styles of the page have rules
 *   about, those of Bootstrap about `nav` and `row`, or true where nobody can read them
 */
function nameFor(project, live, element, { file, sheet, source, busy = [] }) {
  const rules = (one) => rulesIn(one, project.current(one) ?? '')
  const isAlone = source !== null || isApart(project, file, sheet)
  const own = namesIn(rules(file))
  const mine = [...live.elements.values()]
  const taken = new Set([...own, ...(source === null && Array.isArray(busy) ? busy : [])])
  const add = (names) => names.forEach((name) => taken.add(name))
  if (source !== null) for (const all of [classesAsked(live).blocks, classesAsked(live).loose]) for (const asks of all.values()) add(asks.flatMap((ask) => (ask.source === source && ask.name) || []))
  else {
    for (const one of project.commonSheets()) add(namesIn(rules(one)))
    for (const one of mine) add(everyClass(one.className))
  }
  if (!isAlone) {
    for (const one of project.filesLike(/\.(css|scss|less|sass)$/)) if (!isByName(one)) add(namesIn(rules(one)))
    for (const mod of project.scan().mods.values()) for (const one of project.live(mod).elements.values()) add(everyClass(one.className))
  }
  const style = styleOf(own, source === null ? 'kebab' : 'camel')
  return freeName(live, element, { word: wordFor(element), style, taken, isSmall: isAlone && (source !== null || busy !== true), namesOf: (at) => wornBy(live, at, source) })
}

/**
 * The simplest name for a look of its own that nothing else goes by: a word for the block, or with what stands around it, or with its component.
 * @param {{ word: string, style: keyof STYLES, taken: Set<string>, isSmall: boolean, namesOf(element: object): string[] }} how `isSmall` where a word alone will do, and `namesOf` gives what another block goes by already
 */
function freeName(live, element, { word, style, taken, isSmall, namesOf }) {
  /** What stands before the word: the nearest thing around it that has a name, and the component. */
  const around = []
  for (let at = live.elements.get(element.parent); at && !around.length; at = live.elements.get(at.parent)) {
    const all = namesOf(at).filter((name) => /^[a-z][\w-]*$/i.test(name) && !classKey(name) && !/\d{3}|__[\w-]*\d/.test(name)).map(wordsOf)
    const words = all.find((one) => one.length && one.length < LONG && one.at(-1) !== word) ?? []
    around.push(...(words.length > 1 && EMPTY.test(words.at(-1)) ? words.slice(0, -1) : words))
  }
  const component = wordsOf(element.owner ?? '').slice(0, LONG)
  const longer = [around, component].filter((words) => words.length && /^[a-z]/.test(words[0]) && words.at(-1) !== word).map((words) => [...words, word])
  // `top-bar-title` would pass for a place on the page, and `topbar-title` is a name.
  const glued = longer.flatMap(([first, second, ...rest]) => (rest.length ? [[first + second, ...rest]] : []))
  const isFree = (name) => !taken.has(name) && !classKey(name)
  const tries = [...(isSmall || !longer.length ? [[word]] : []), ...longer, ...glued].map(STYLES[style].of).filter((name) => !classKey(name))
  const found = tries.find(isFree)
  if (found) return found
  const next = (name, n) => `${name}${style === 'camel' ? '' : '-'}${n}`
  // `text-2` is a size of letters to some, and then it is `page-text-2`. Nobody takes `text2` for anything.
  const base = tries.find((name) => !classKey(next(name, 2)))
  let n = 2
  while (!isFree(base ? next(base, n) : `${word}${n}`)) n++
  return base ? next(base, n) : `${word}${n}`
}

/** What the tags of an app on React Native are called, where their own last word says something else. */
const PARTS = new Map(Object.entries({ view: 'box', pressable: 'button', opacity: 'button', highlight: 'button', feedback: 'button', linking: 'link', input: 'input', image: 'image', background: 'image', media: 'image' }))
/** A name for a new style in a table that has some already. `namesOf` gives those that another block goes by. */
export function entryFor(live, element, taken, namesOf) {
  const last = wordsOf(element.tag.split('.').at(-1)).at(-1) ?? ''
  const word = /^h[1-6]$/.test(last) ? 'title' : (PARTS.get(last) ?? (/^[a-z][a-z\d]{0,11}$/.test(last) ? last : 'box'))
  return freeName(live, element, { word, style: styleOf([...taken], 'camel'), taken, isSmall: true, namesOf })
}

/** What the code of a file calls a sheet that has other names on the page. Null for one that everybody knows by its classes, and undefined for one that the file does not take. */
export async function sourceOf(project, live, file, sheet = 0) {
  if (langOf(live) === 'vue' && file === live.file) {
    const { called } = sheetsIn(file, project.current(file))[sheet] ?? {}
    return called ? `?${called}` : null
  }
  if (!isByName(file)) return null
  if (langOf(live) !== 'jsx' && langOf(live) !== 'astro') return undefined
  for (const { source } of sheetsTaken(live)) if ((await project.resolveFile(source, live.file)) === file) return source
  return undefined
}

/**
 * The class by which rules are to be about a block and nothing else: the one that it has got among the drafts, or a new one.
 * @param {{ file: string, sheet?: number, source?: string | null, busy?: string[] | true, together?: object }} home
 * @param {{ ids?: string[], born?: object[] }} home.together `ids` are all that is changed at once. Those of a kind share a new class, and `born` has the ones that there are for this
 * @returns {{ name: string, word: string, file: string, sheet?: number, pair: string | null, edit: object | null } | null} `edit` gives it to the block, where that has not got it yet. Null where the code has no place for one
 */
export function classFor(project, id, { file, sheet, source, busy, together: { ids = [id], born = [] } = {} }) {
  const { live, element } = project.find(id)
  if (!element || source === undefined) return null
  const all = project.edits.filter((e) => e.type === 'dub')
  const isSame = (e, { name, sheet: home, nth = 0 }) => e.name === name && e.sheet === home && (e.nth ?? 0) === nth
  const known = all.find((e) => e.id === id && e.rev === project.read(live.file).rev && all.every((one) => ids.includes(one.id) || !isSame(one, e)))
  const word = wordFor(element)
  if (known) return { name: known.name, word, file: known.sheet, sheet: known.nth, pair: known.pair, edit: null }
  const shared = born.find((e) => e.word === word && e.sheet === file && (e.nth ?? 0) === (sheet ?? 0))
  const name = shared?.name ?? nameFor(project, live, element, { file, sheet, source, busy })
  const edit = { type: 'dub', file: live.file, id, name, sheet: file, ...(sheet && { nth: sheet }), ...(source !== null && { from: source }), quiet: true }
  try {
    apply(live, { ...edit, uid: 'trial' })
  } catch (error) {
    if (!(error instanceof EditError)) throw error
    return null
  }
  return { name, word, file, sheet, pair: shared?.pair ?? null, edit }
}
