// Where the look of the page is written: in a rule of the project's own stylesheets, or in the theme of its library of components.
import { propertyOf, splitClass } from "tasweer/classes"

import type { Library, SheetRule, Sheets, Way } from "@/lib/api"
import { cascadeOn, isStronger, posed, split, weigh, type PageRule, type Said } from "@/lib/cascade"

type Token = { component: string | null; token: string }

/** The way a library makes the name of a variable out of a name of its theme. */
export const variableOf = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z]+)([A-Z][a-z0-9]+)/g, "$1-$2").replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase()

/** Components whose classes are called in another way than they are. */
const CALLED: Record<string, string> = { btn: "Button", picker: "DatePicker", "float-btn": "FloatButton", "scroll-number": "Badge", ribbon: "Badge", qrcode: "QRCode", "picker-calendar": "Calendar", "color-picker": "ColorPicker" }

const books = new WeakMap<Library, { tokens: Map<string, Token>; parts: Map<string, string> }>()
/** The names of a theme by their variables, and its components by their classes. */
function bookOf(library: Library) {
  if (!books.has(library)) {
    const all = Object.entries(library.components)
    const tokens = new Map<string, Token>(library.global.map((token) => [variableOf(token), { component: null, token }]))
    for (const [component, names] of all) for (const token of names) tokens.set(variableOf(component + token[0].toUpperCase() + token.slice(1)), { component, token })
    books.set(library, { tokens, parts: new Map([...all.map(([name]) => [variableOf(name), name] as [string, string]), ...Object.entries(CALLED)]) })
  }
  return books.get(library)!
}

/** Marks that a framework puts on the rules of one component, so that they are about nothing else. */
const SCOPE = /:where\((?:\.svelte-|\.astro-|\[data-)[^)]*\)|\[data-(?:v|astro-cid|s)-[\w-]+\]|\.(?:svelte|astro)-[\w-]+|\[_ngcontent-[\w-]+\]/g
/** The tag that a component of Angular stands in has a mark of its own. */
const HOST = /\[_nghost-([\w-]+)\]/g
/** The same in the code: what is to stay without such a mark. */
const UNSCOPED = /(?::deep|::v-deep|:global|:slotted)\(((?:[^()]|\([^()]*\))*)\)|::v-deep\s+|:global\s+/g
const BEYOND = /\s*(?:::ng-deep|\/deep\/|>>>)\s*/g
const AT_HOST = /:host\(((?:[^()]|\([^()]*\))*)\)/g
/** A rule of the page and one of the code in the same words. */
const asOnPage = (selector: string) => selector.replace(HOST, ":host").replace(SCOPE, "")
const asInCode = (selector: string) => selector.replace(UNSCOPED, (_, within = "") => within).replace(BEYOND, " ").trim().replace(AT_HOST, "$1:host")
/** The mark that the tags of a component have, as its rules ask for it. */
const markIn = (selector: string) => selector.replace(HOST, "[_ngcontent-$1]").match(SCOPE)?.[0] ?? null

/** Where a new rule can stand: after one of those that a sheet has, or at its end. `order` is the place that the page gives it then. */
type Place = { file?: string; sheet?: number; after?: string; order: number; /** What the rules there are about has this mark. Null where nobody knows it. */ mark?: string | null }
/** The ways to write a selector in a sheet, each with what the page has then. Rules of a component are only about its own tags, and most frameworks have a word for what is in there besides them. With `isBound` it may not be about anything outside of the component. */
function* wordings({ file = "", mark }: Place, selector: string, isBound: boolean): Generator<{ text: string; onPage: string }> {
  if (mark === undefined) return yield { text: selector, onPage: selector }
  const [, kind] = file.match(/\.(vue|svelte|astro)$/) ?? []
  // A name may begin with a digit, and that has a space of its own after it.
  const parts = selector.split(/(?<!\\[\da-f]{1,6})\s+/i)
  const marked = (some: string[]) => {
    const last = some.findLastIndex((one) => one !== ">")
    return some.map((one, i) => (one === ">" || (kind === "vue" && i !== last) ? one : kind === "svelte" && i ? `${one}:where(${mark})` : one + mark)).join(" ")
  }
  if (mark) yield { text: selector, onPage: marked(parts) }
  // Angular has a word for it too, but wants nobody to use it any more.
  if (!kind) return
  for (let i = parts.length - 1; mark && i > 0; i--) if (parts[i] !== ">") yield { text: `${parts.slice(0, i).join(" ")} ${kind === "vue" ? ":deep" : ":global"}(${parts.slice(i).join(" ")})`, onPage: `${marked(parts.slice(0, i))} ${parts.slice(i).join(" ")}` }
  if (!isBound) yield { text: `:global(${selector})`, onPage: selector }
  else if (mark && kind === "vue") yield { text: `:deep(${selector})`, onPage: `${mark} ${selector}` }
}
/** Classes that a framework gives and takes by itself: they tell what a person has done with a field, or which page is open. */
const TOLD = /^ng-((un)?touched|pristine|dirty|(in)?valid|pending|submitted|star-inserted|animat|trigger|tns-)|^router-link-(exact-)?active$/
/** Classes that are made by a program, and are other ones tomorrow. */
const MADE = /^(css|sc|jss|emotion|makeStyles)-|^_|__[\w-]{5,}$|^[a-z]{1,2}[A-Z\d][\w]{3,6}$/
/** Libraries of components call the parts of theirs so, even where they dress them by other classes. */
const LIBRARIES = /^(Mui|mantine-|chakra-|p-|el-|v-|rs-|bp\d-|ant-|q-|mat-|mdc-)[\w-]*[A-Za-z]/
const CLASSES = /\.((?:\\.|[\w-]|[^\x00-\x7f])+)/gu
const classesIn = (selector: string) => [...selector.matchAll(CLASSES)].map(([, name]) => name.replace(/\\(.)/g, "$1"))
/** What a selector asks to be there, without what it asks to be missing. */
const asked = (selector: string) => selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, "")
const escaped = (name: string) => CSS.escape(name)
const isHere = (page: string, file: string) => `/${page.split("?")[0]}`.endsWith(`/${file}`)
/** Which of the sheets in its file a rule of the page is from. Null where the page tells the place that asks for the file instead. */
const sheetOn = (page: string) => (/[?&]src\b/.test(page) ? null : Number(page.match(/[?&]index=(\d+)/)?.[1] ?? 0))
const saidAt = (list: string[]) => list.map((one) => one.toLowerCase().replace(/\s+/g, "").replace(/^@media(only)?screenand/, "@media")).join()

const spelled = new Map<string, string>()
let probe: CSSStyleSheet | null = null
/** A selector the way that the browser writes it. */
function spelling(selector: string): string {
  if (!spelled.has(selector)) {
    probe ??= new CSSStyleSheet()
    try {
      probe.insertRule(`${selector} {}`)
      spelled.set(selector, (probe.cssRules[0] as CSSStyleRule).selectorText)
      probe.deleteRule(0)
    } catch {
      spelled.set(selector, selector)
    }
  }
  return spelled.get(selector)!
}

/** What a line should say: a size of the page, a colour, or something else in the words of CSS. */
export type Want = { px: number } | { color: true } | { text: string } | null
/** What a change is to be about, and as far as possible about nothing else: the component that is open, or a single block. */
export type Reach = {
  /** What it shows on the page, from which on nothing is its own any more. */
  tops: Element[]
  /** Whether a class is there only for this. The styles of a component may be about its own tags alone, and with `isMarked` only those are asked. */
  isOwn(name: string, isMarked?: boolean): boolean
  /** The file of the component, or of the one that the block stands in. */
  file?: string
  isBlock?: boolean
  /** The first of `tops` is the tag that a component stands in, as Angular has them, and not yet one of its code. */
  isHost?: boolean
}
type Goal = Reach & {
  dom: HTMLElement
  /** The lines that are to be another: `padding-left`. */
  names: string[]
  state: string
  want: Want
}
/** What a rule begins with so that it is about nothing else: a class, or the tag that a component stands in. One with a `mark` is only good in the styles of the component itself. */
type Anchor = { name: string | null; start: string; mark: string | null }

export type Written = ReturnType<typeof writtenOn>
/** Reads the page together with the code that dresses it. Once one of them has changed, it has to be read anew. */
export function writtenOn(doc: Document, { rules, library, homes = [], isSigned = false }: Sheets) {
  const cascade = cascadeOn(doc)
  const win = doc.defaultView!
  const bySelector = new Map<string, SheetRule[]>()
  for (const rule of rules) {
    const key = spelling(asInCode(rule.selector))
    bySelector.set(key, [...(bySelector.get(key) ?? []), rule])
  }
  const files = [...new Set([...rules.map(({ file }) => file), ...homes])].sort((a, b) => b.length - a.length)
  const found = new Map<string, string | null>()
  /** The file of the code that the page has a rule from. The names of several may end alike, and then the longest is the whole one. */
  const fileOf = (page: string) => {
    if (!found.has(page)) found.set(page, files.find((file) => (isSigned ? page.split("?")[0] === file : isHere(page, file))) ?? null)
    return found.get(page)!
  }
  /** Rules of files whose classes get other names on the page: each is named by the one that it holds. */
  const moduleClasses = new Map<string, string[]>()
  for (const { file, selector } of rules) if (/\.module\.\w+$/.test(file)) moduleClasses.set(file, [...new Set([...(moduleClasses.get(file) ?? []), ...classesIn(selector)])].sort((a, b) => b.length - a.length))
  const named = (page: string, selector: string) => {
    const names = moduleClasses.get(fileOf(page) ?? "")
    return names ? selector.replace(CLASSES, (all, name: string) => `.${names.find((one) => new RegExp(`(^|_|-)${escaped(one)}(_|-|$)`).test(name)) ?? name}`) : selector
  }

  const sources = new Map<PageRule, SheetRule | null>()
  /** The other way round: the last place that the page has a rule of the code in. */
  const places = new Map<SheetRule, PageRule>()
  /** What each component has on its tags, by the file with its styles. One of Angular may have several of them in it. */
  const marks = new Map<string, string>()
  const componentIn = ({ file, sheet = 0 }: SheetRule) => (/\.[cm]?ts$/.test(file) ? `${file}?${sheet}` : file)
  const shown = new Set(cascade.rules.map(({ file }) => fileOf(file)))
  const met = new Map<string, number>()
  for (const rule of cascade.rules) {
    const alike = rule.file.includes("/node_modules/") ? [] : (bySelector.get(spelling(asOnPage(named(rule.file, rule.selector)))) ?? [])
    const [home, sheet] = [fileOf(rule.file), sheetOn(rule.file)]
    // One without a name may be from any file that the page has no other name for. Where all of ours have one, it is somebody else's.
    const all = alike.filter((one) => (home || /\.\w+$/.test(rule.file.split("?")[0]) ? one.file === home && (sheet === null || (one.sheet ?? 0) === sheet) : !isSigned && !shown.has(one.file)))
    const same = all.filter(({ at }) => saidAt(at.filter((one) => /^@(media|supports)/.test(one))) === saidAt(rule.at))
    const key = `${rule.file} ${rule.selector} ${rule.at}`
    const nth = met.get(key) ?? 0
    met.set(key, nth + 1)
    const source = same[Math.min(nth, same.length - 1)] ?? (all.length === 1 && all[0].at.length && rule.at.length ? all[0] : null)
    sources.set(rule, source)
    if (!source) continue
    places.set(source, rule)
    const mark = markIn(rule.selector)
    if (mark) marks.set(componentIn(source), mark)
  }
  /** The rule of the code that a rule of the page is made from. Null for one of a library, and for a class of Tailwind. */
  const sourceOf = (rule: PageRule | null | undefined) => (rule && sources.get(rule)) ?? null
  /** Classes that the project has rules for. */
  const own = new Set(rules.flatMap(({ selector }) => classesIn(asked(selector))))

  const prefix = library ? (cascade.rules.flatMap(({ style }) => [...style].flatMap((name) => name.match(/^--(.+)-color-primary$/)?.[1] ?? [])).sort((a, b) => a.length - b.length)[0] ?? null) : null
  const tokenOf = (variable: string): Token | null => (library && prefix && variable.startsWith(`--${prefix}-`) && bookOf(library).tokens.get(variable.slice(prefix.length + 3))) || null
  const libraryClass = (dom: Element) => [...dom.classList].find((name) => prefix && name.startsWith(`${prefix}-`) && !/-css-var$/.test(name)) ?? null
  /** The component of the library that an element is a part of. */
  const componentOf = (dom: Element): string | null => {
    const name = libraryClass(dom)
    if (!name || !library) return null
    const words = name.slice(prefix!.length + 1).split("-")
    for (let n = words.length; n; n--) {
      const found = bookOf(library).parts.get(words.slice(0, n).join("-"))
      if (found) return found
    }
    return null
  }
  const componentAt = (dom: Element): string | null => {
    for (let at: Element | null = dom; at; at = at.parentElement) {
      const found = componentOf(at)
      if (found) return found
    }
    return null
  }
  /** The names of the theme that a line goes by, the nearest first. Another component may have one of the same name, and that is none of this one. */
  const tokensOf = (line: Said, state: string) =>
    cascade.trail(line, state).flatMap(({ name, said }) => {
      const token = tokenOf(name)
      return token && said ? [{ ...token, component: token.component ?? componentAt(line.dom), isShared: token.component === null, variable: name, at: said.dom as HTMLElement, value: said.value }] : []
    })

  const isInside = (dom: Element, tops: Element[]) => tops.some((top) => top.contains(dom))
  /** Whether a line is only about the state, and not about the element at all times. */
  const isForState = ({ dom, rule, by }: Said, state: string) => !state || (rule !== null && !dom.matches(posed(by.text, "")))
  /** A rule about all buttons or all text of the site is no place for the look of one part. */
  const isPrecise = ({ by }: Said) => by.weight >= 1000 && !/^\W*(html|:root|body)?[.[][\w-]*(light|dark|theme)[\w-]*\]?$/.test(by.text)

  type Named = ReturnType<typeof tokensOf>[number]
  /** Gives a name of the theme other values for a moment, and tells what the element has with them. What it has only in a state is held up for that long, and nothing around it may take its time to change. */
  function trying<T>({ variable, at }: Pick<Named, "variable" | "at">, { dom, names, state }: Pick<Goal, "dom" | "names" | "state">, test: (tryOut: (text: string) => string[], look: CSSStyleDeclaration) => T): T {
    const held = (state ? names : []).map((name) => [name, dom.style.getPropertyValue(name), dom.style.getPropertyPriority(name)])
    const slow: { style: CSSStyleDeclaration; had: string; how: string }[] = []
    for (let one: HTMLElement | null = dom; one; one = one === at ? null : one.parentElement) slow.push({ style: one.style, had: one.style.transition, how: one.style.getPropertyPriority("transition") })
    const had = at.style.getPropertyValue(variable)
    const look = win.getComputedStyle(dom)
    const lines = state ? names.map((name) => cascade.said(dom, name, state)) : []
    for (const { style } of slow) style.setProperty("transition", "none", "important")
    for (const line of lines) if (line) dom.style.setProperty(line.name, line.value, "important")
    try {
      return test((text) => (at.style.setProperty(variable, text), names.map((name) => look.getPropertyValue(name))), look)
    } finally {
      had ? at.style.setProperty(variable, had) : at.style.removeProperty(variable)
      for (const line of lines) if (line) dom.style.removeProperty(line.name)
      for (const [name, value, priority] of held) value ? dom.style.setProperty(name, value, priority) : dom.style.removeProperty(name)
      for (const { style, had, how } of slow) had ? style.setProperty("transition", had, how) : style.removeProperty("transition")
    }
  }
  /** Whether the look of an element changes with a name of the theme: a line may go by several of them, of which each says something else. */
  const moves = (one: Named, dom: HTMLElement, name: string, state: string) =>
    trying(one, { dom, names: [name], state }, (tryOut) => {
      const [now] = tryOut(one.value)
      const size = one.value.match(/^(-?[\d.]+)(px)?$/)
      return tryOut(size ? `${Number(size[1]) + 1}${size[2] ?? ""}` : "rgb(1, 2, 3)")[0] !== now
    })

  /** What the project says of it by itself: a rule of its own, or a name in the theme. */
  const saidBy = (dom: HTMLElement, name: string, tops: Element[], state = "") => {
    const line = cascade.said(dom, name, state)
    if (!line || !isForState(line, state)) return null
    const source = sourceOf(line.rule)
    if (source) return isPrecise(line) && isInside(line.dom, tops) ? { line, source, theme: null } : null
    const tokens = tokensOf(line, state)
    const token = tokens.length > 1 ? tokens.find((one) => moves(one, dom, name, state)) : tokens[0]
    const theme = token && (library!.said.findLast((one) => one.token === token.token && one.component === token.component) ?? library!.said.find((one) => one.token === token.token && one.component === ""))
    return theme ? { line, source: null, theme } : null
  }

  /** Tries on the page what a name of the theme has to be for that. Null when it does not decide it. */
  const solve = (one: Named, goal: Goal): { px: number } | { text: string | number } | object | null => {
    const { value } = one
    const { want } = goal
    return want && trying(one, goal, (tryOut, look) => {
      if ("color" in want) return tryOut("rgb(1, 2, 3)").every((got) => got === "rgb(1, 2, 3)") ? {} : null
      if ("text" in want) {
        const [first] = tryOut(value)
        const got = tryOut(want.text)
        const size = Number.parseFloat(look.fontSize)
        const isIt = got.every((one) => one === want.text || Math.abs(Number.parseFloat(one) / size - Number(want.text)) < 0.02)
        return isIt && (got[0] !== first || value === want.text) ? { text: Number(want.text) || want.text } : null
      }
      const now = Number.parseFloat(value)
      if (!/^-?[\d.]+px$/.test(value)) return null
      const sizes = (list: string[]) => list.map(Number.parseFloat)
      const [from, to] = [sizes(tryOut(value)), sizes(tryOut(`${now + 8}px`))]
      const slope = (to[0] - from[0]) / 8
      if (!slope || Number.isNaN(slope)) return null
      const px = Math.round((now + (want.px - from[0]) / slope) * 100) / 100
      return px >= 0 && sizes(tryOut(`${px}px`)).every((one) => Math.abs(one - want.px) < 0.6) ? { px } : null
    })
  }

  /** The class by which a library of components calls an element. */
  const theirName = (dom: Element): string | null => libraryClass(dom) ?? [...dom.classList].find((name) => !MADE.test(name) && !TOLD.test(name) && !propertyOf(splitClass(name).util) && (LIBRARIES.test(name) || (libraryClasses().has(name) && !own.has(name)))) ?? null
  /** The class that says what an element is, of those that a library or the project goes by. */
  const nameOf = (dom: Element): string | null => libraryClass(dom) ?? [...dom.classList].find((name) => own.has(name) && !TOLD.test(name)) ?? theirName(dom)
  let theirs: Set<string> | null = null
  const sheetOf = ({ style }: PageRule) => style.parentRule?.parentStyleSheet
  /** Classes such as `gap-2`, which a tool has made from what the code asks for, stand in a sheet of their own kind. They tell nothing of what an element is. */
  const isUtility = ({ file, selector }: PageRule) => !file.includes("/node_modules/") && /^\.[^\s:.>+~[]+$/.test(selector) && Boolean(propertyOf(classesIn(selector)[0]))
  const libraryClasses = () => {
    if (!theirs) {
      const made = new Set(cascade.rules.filter((rule) => !sourceOf(rule) && isUtility(rule)).map(sheetOf))
      theirs = new Set(cascade.rules.flatMap((rule) => (sourceOf(rule) || made.has(sheetOf(rule)) ? [] : classesIn(asked(rule.selector)))))
    }
    return theirs
  }
  /** An element in the words of a selector: what it is, and with `by` also what state or kind of it those rules are about. */
  const wordsFor = (dom: Element, by: string[] = [], names = [nameOf(dom)], but: string | null = null): string | null => {
    if (!names[0]) return null
    const kinds = by.flatMap((selector) => classesIn(asked(split(selector, " >+~").at(-1) ?? ""))).filter((one) => one !== but && dom.classList.contains(one) && !MADE.test(one) && !TOLD.test(one) && !/-css-var$/.test(one))
    return `${/^(td|th|tr)$/.test(dom.localName) ? dom.localName : ""}${[...new Set([...names, ...kinds])].map((name) => `.${escaped(name!)}`).join("")}`
  }

  /** Where on the page each sheet ends. */
  const ends = new Map<string | null, number>()
  for (const [file, order] of [...cascade.rules.map(({ file, order }) => [fileOf(file), order] as const), ...[...places].map(([{ file }, { order }]) => [file, order] as const)]) ends.set(file, Math.max(ends.get(file) ?? 0, order))
  /** Less than nothing for one that the page does not have, as far as anybody can tell. */
  const endOf = (file: string) => ends.get(file) ?? -1
  const placeAfter = (rule: SheetRule): Place => {
    const { selector, order } = places.get(rule)!
    // What stays without a mark by a word of its own says nothing of the rules beside it.
    const isMarked = markIn(selector) !== null || rule.selector !== asInCode(rule.selector) || /\.svelte$/.test(rule.file)
    return { file: rule.file, ...(rule.sheet && { sheet: rule.sheet }), after: rule.selector, order, ...(isMarked && { mark: marks.get(componentIn(rule)) ?? null }) }
  }
  /** The first of those that say the same. */
  const distinct = (some: Place[]) => some.filter((one, i) => some.findIndex((other) => other.file === one.file && other.mark === one.mark) === i)
  /** The sheets for a new rule about such a class, the best one first: where others are about it, then those for all of the site, and at last those of single components. */
  const placesFor = (name: string, isAnchored: boolean): Place[] => {
    const about = rules.filter((rule) => classesIn(rule.selector).includes(name)).reverse()
    const near = about.filter((rule) => places.has(rule)).map(placeAfter)
    const [family] = name.match(/^[a-z]+-/i) ?? [null]
    const counts = new Map<string, number>()
    if (family) for (const { file, selector } of rules) if (selector.includes(`.${family}`)) counts.set(file, (counts.get(file) ?? 0) + 1)
    // Not every page has all of them, as far as anybody can tell.
    const common = homes.map((file): Place => ({ file, order: endOf(file) })).sort((a, b) => Number(b.order >= 0) - Number(a.order >= 0) || (counts.get(b.file!) ?? 0) - (counts.get(a.file!) ?? 0))
    const others = [...places.keys()].filter(({ file }) => /\.(vue|svelte|astro)$/.test(file)).reverse().map(placeAfter)
    const away = about.filter((rule) => !places.has(rule) && (homes.includes(rule.file) || !homes.length)).slice(0, 1).map((rule): Place => ({ file: rule.file, after: rule.selector, order: endOf(rule.file) }))
    return [
      ...distinct(near.filter(({ mark }) => isAnchored || mark === undefined)), ...(common.some(({ order }) => order >= 0) ? [] : away), ...common,
      ...distinct([...others.filter(({ mark }) => mark === undefined), ...others.map((one) => ({ ...one, mark: null }))]), ...(homes.length ? [] : [...away, { order: endOf("") }]),
    ]
  }

  /** The styles of a component itself: after the last rule there about the class, or else at their end. */
  const placesIn = (mark: string, name: string | null): Place[] => {
    const all = [...places].flatMap(([rule, { selector }]) => (markIn(selector) === mark ? rule : [])).reverse()
    return distinct([...all.filter(({ selector }) => name !== null && classesIn(selector).includes(name)), ...all].map(placeAfter))
  }

  /** What the tags of a component have on them, and no others. Angular tells it on the tag that the component stands in. */
  const markFor = ({ tops: [top], file, isHost }: Reach): string | null => {
    if (!isSigned) return marks.get(file ?? "") ?? null
    const start = isHost ? "_nghost-" : "_ngcontent-"
    const told = [...top.attributes].find(({ name }) => name.startsWith(start))
    return told ? `[_ngcontent-${told.name.slice(start.length)}]` : null
  }
  /** A component of Angular stands in a tag of its own. All pages without a name for theirs stand in the same one. */
  const tagFor = ({ tops: [top], isBlock, isHost }: Reach): string | null => {
    const tag = (isSigned && !isBlock && (isHost ? top : top.parentElement)?.localName) || ""
    return tag.includes("-") && tag !== "ng-component" ? tag : null
  }
  /** What makes a rule about an element be about nothing else than what is open. Empty when there is nothing of the kind: the part looks the same on all of the site then. */
  const anchorsFor = (dom: Element, reach: Reach): Anchor[] => {
    const { tops, isOwn, file, isBlock } = reach
    const around: Element[] = []
    for (let at: Element | null = dom; at && isInside(at, tops); at = at.parentElement) around.push(at)
    const nameIn = (some: Element[], isMarked: boolean) => some.flatMap(({ classList }) => [...classList]).find((name) => own.has(name) && !TOLD.test(name) && !(prefix && name.startsWith(`${prefix}-`)) && isOwn(name, isMarked)) ?? null
    const name = nameIn(around, false)
    if (name) return [{ name, start: `.${escaped(name)}`, mark: null }]
    const [mark, tag] = [markFor(reach), tagFor(reach)]
    // Nobody knows where to write into styles that no rule of the page is from.
    const marked = mark && placesIn(mark, null).length ? around.filter((one) => one.matches(mark)) : []
    const its = nameIn(marked, true)
    return [
      ...(its ? [{ name: its, start: `.${escaped(its)}`, mark }] : []),
      // Without a class it is about all tags of the component that are alike.
      ...(!isBlock && (marked[0] === dom || (marked.length && /\.vue$/.test(file ?? ""))) ? [{ name: null, start: "", mark }] : []),
      ...(tag ? [{ name: null, start: tag, mark: null }] : []),
    ]
  }
  /** Whether a rule of the project is about nothing else than what is open. */
  const isOnlyAbout = ({ selector }: PageRule, source: SheetRule, reach: Reach): boolean => {
    const { isOwn, isBlock } = reach
    const [mark, tag] = [markFor(reach), tagFor(reach)]
    const isMarked = mark !== null && markIn(selector) === mark
    return split(source.selector).every((one) => {
      const names = classesIn(asked(one))
      return names.some((name) => isOwn(name)) || (isMarked && (!isBlock || names.some((name) => isOwn(name, true)))) || (tag !== null && new RegExp(`^${tag}(?![\\w-])`).test(one))
    })
  }

  /** Selectors for a new rule that is about this part, the simplest one first. */
  const selectorsFor = ({ dom, names, state, tops }: Goal, winner: Said | null, anchor: Anchor | null): string[] => {
    const by = winner?.rule && winner.dom === dom ? [winner.by.text, ...names.flatMap((name) => { const line = cascade.said(dom, name, state); return line ? cascade.trail(line, state).flatMap(({ said }) => (said?.dom === dom && said.rule ? said.by.text : [])) : [] })] : []
    const around: Element[] = []
    for (let at = dom.parentElement; at && isInside(at, tops); at = at.parentElement) around.push(at)
    // The class that it is only about may stand on the element itself.
    const its = anchor?.name && dom.classList.contains(anchor.name) ? anchor.name : null
    const theirs = its && theirName(dom)
    const own = its ? wordsFor(dom, by, [its], theirs) : wordsFor(dom, by)
    const holder = own ? null : around.find((one) => nameOf(one))
    // One without a name is known by where it stands.
    const last = own ?? (holder ? `${wordsFor(holder)} ${dom.parentElement === holder ? "> " : ""}${dom.localName}` : null)
    if (!last) return []
    const when = /^(hover|active|focus-visible|disabled)$/.test(state) ? `:${state}` : ""
    const end = last + when
    const start = anchor?.start && !its ? `${anchor.start} ` : ""
    const more = around.filter((one) => one !== holder).flatMap((one) => wordsFor(one) ?? []).filter((one, i, all) => all.indexOf(one) === i && one !== anchor?.start)
    // The outermost says the most, and after it those that are the closest.
    const tries = [start + end, ...(theirs ? [wordsFor(dom, by, [theirs, its]) + when] : []), ...[more.slice(-1), [...more.slice(-1), ...more.slice(0, 1)]].filter((list) => list.length).map((list) => `${start}${[...new Set(list)].join(" ")} ${end}`)]
    return [...tries, ...["$&$&", "$&$&$&", "$&$&$&$&"].map((again) => `${start}${end.replace(/\.(?:\\.|[\w-])+/, again)}`)]
  }
  /** A selector for less than it is about: what makes it so stands before it, or on one of its tags. */
  const narrowed = (selector: string, { name, start }: Anchor): string[] => {
    const parts = split(selector, " ")
    const on = name === null ? [] : parts.flatMap((one, i) => (/^[>+~]$/.test(one) ? [] : [[...parts.slice(0, i), one.replace(/^[\w-]*(?:\.(?:\\.|[\w-])+)*/, (words) => words + start), ...parts.slice(i + 1)].join(" ")]))
    return [`${start} ${selector}`.trim(), ...on]
  }
  /** A new rule that wins over what there is now, in the first of the sheets that can say it. `rival` is what is said about the element itself: what it only takes from the one around it gives way to every rule. */
  const newRule = (dom: Element, state: string, rival: Said | null, selectors: string[], places: Place[], isBound = false): Way | null => {
    if (rival?.important) return null
    const wins = (weight: number, order: number) => !rival?.rule || rival.rule.layer.length > 1 || weight > rival.by.weight || (weight === rival.by.weight && order >= rival.rule.order)
    for (const { order, mark, ...place } of places)
      for (const selector of selectors)
        for (const { text, onPage } of wordings({ order, mark, ...place }, selector, isBound))
          if (wins(weigh(onPage), order) && dom.matches(posed(onPage, state))) return { to: "new", selector: text, ...place }
    return null
  }

  const strongest = (lines: (Said | null)[]) => lines.filter((line) => line !== null).reduce<Said | null>((best, line) => (!best || isStronger(line, best) ? line : best), null)
  const place = ({ file, selector, at, nth }: SheetRule): Way => ({ to: "rule", file, selector, at, nth })

  /**
   * The places that could say it, the best one first: where it is said now, or else a rule for what is open alone, if anything tells that from the rest of the site.
   * If nothing does, it is the theme of the library, and then a rule for the part wherever it stands.
   */
  const waysTo = (goal: Goal): Way[] => {
    const { dom, names, state, tops } = goal
    const winner = strongest(names.map((name) => cascade.said(dom, name, state)))
    const rival = strongest(names.map((name) => cascade.saidOn(dom, name, state)))
    // What stands in the `style` of the element itself wins over everything.
    if (rival && !rival.rule) return []
    const now = winner && sourceOf(winner.rule) && isPrecise(winner) && isInside(winner.dom, tops) ? sourceOf(winner.rule)! : null
    const isSaid = now !== null && (isForState(winner!, state) || Boolean(now.applies))
    const anchors = anchorsFor(dom, goal)
    /** Others go by it as well, and nobody has asked for another look of those. */
    const isShared = isSaid && anchors.length > 0 && !isOnlyAbout(winner!.rule!, now, goal)
    const others = cascade.about(dom, state).flatMap(([rule, by]) => {
      const source = sourceOf(rule)
      const line = source && source !== now && !rule.at.length && names.length ? { dom, rule, by, name: names[0], value: "", important: false } : null
      const isAbove = line && (!rival?.rule || (!rival.important && isStronger(line, rival)))
      return line && isAbove && isPrecise(line) && (!state || isForState(line, state) || source!.applies) ? [{ source: source!, weight: by.weight, isBound: anchors.length > 0 && isOnlyAbout(rule, source!, goal) }] : []
    }).filter(({ isBound }) => isBound === anchors.length > 0).sort((a, b) => b.weight - a.weight)
    const byName: Way[] = (winner && library?.file && isForState(winner, state) ? tokensOf(winner, state) : []).flatMap((token) => {
      // One that the look goes by at all times is not only about the state.
      const isAlways = state !== "" && moves(token, dom, names[0], "")
      const found = token.component && !isAlways && solve(token, goal)
      return found ? [{ to: "library" as const, component: token.component!, token: token.token, ...found }] : []
    })
    // The words of a tab stand in its middle only as long as all that goes by the same height gets another one.
    const isTall = names.some((name) => /height$/.test(name))
    const like = others.slice(0, 1).map(({ source }) => place(source))
    /** A new rule that is only about what is open. */
    const bound = () => {
      for (const anchor of anchors) {
        const its = anchor.mark && placesIn(anchor.mark, anchor.name)
        const placesOf = (selector: string) => its || placesFor(anchor.name ?? classesIn(selector)[0], anchor.name !== null)
        // The same parts that go by a rule of the project now, but only here.
        const less = isShared && isForState(winner!, state) ? narrowed(asOnPage(named(winner!.rule!.file, winner!.by.text)), anchor) : []
        const all = selectorsFor(goal, winner, anchor)
        const made = (less.length && newRule(winner!.dom, state, winner, less, placesOf(less[0]), Boolean(its))) || (all.length && newRule(dom, state, rival, all, placesOf(all[0]), Boolean(its)))
        if (made) return [made]
      }
      return []
    }
    const common = () => {
      const all = selectorsFor(goal, winner, null)
      const made = all.length > 0 && newRule(dom, state, rival, all, placesFor(classesIn(all[0])[0], false))
      return made ? [made] : []
    }
    return [...(isSaid && !isShared ? [place(now)] : []), ...(isTall ? byName : []), ...(anchors.length ? [...like, ...bound()] : [...(isTall ? [] : byName), ...like, ...common()])]
  }
  /** Whether a change of an element may stay with what is open. */
  const isAnchored = (dom: Element, reach: Reach) => anchorsFor(dom, reach).length > 0

  return { cascade, sourceOf, componentAt, componentOf, nameOf, theirName, wordsFor, saidBy, waysTo, isAnchored, prefix, own }
}
