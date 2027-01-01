// Where the look of the page is written: in a rule of the project's own stylesheets, or in the theme of its library of components.
import { propertyOf, splitClass } from "tasweer/classes"

import type { Library, SheetRule, Sheets, Way } from "@/lib/api"
import { cascadeOn, endOf, isStronger, posed, split, weigh, type PageRule, type Said } from "@/lib/cascade"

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
/** Whether two elements are made alike, as the lines of a list are. */
export const isLike = (one: Element, other: Element) => one.localName === other.localName && one.getAttribute("class") === other.getAttribute("class")
/** What tells one of a kind from another: its words, or what is drawn in it. */
export const saysOf = (dom: Element) => dom.textContent!.trim() || (dom.matches("svg") ? dom : dom.querySelector("svg"))?.innerHTML || ""
const isHere = (page: string, file: string) => `/${page.split("?")[0]}`.endsWith(`/${file}`)
/** The number that the page has for a sheet in its file. Null where it tells the place that asks for the file instead. */
const numberOn = (page: string) => (/[?&]src\b/.test(page) ? null : Number(page.match(/[?&]index=(\d+)/)?.[1] ?? 0))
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

const keys = new Map<string, string>()
/** A list of selectors by what is in it. Tools that take nested rules apart put it in an order of their own, and the browser has a word for a choice, `:is(.a, .b) .c`. */
function keyOf(selector: string): string {
  const open = (one: string): string[] => {
    const at = one.indexOf(":is(")
    if (at < 0) return [one]
    const end = endOf(one, at + 3)
    return split(one.slice(at + 4, end)).flatMap((part) => open(one.slice(0, at) + part + one.slice(end + 1)))
  }
  if (!keys.has(selector)) keys.set(selector, [...new Set(split(spelling(selector)).flatMap(open))].sort().join(", "))
  return keys.get(selector)!
}

/** What a line should say: a size of the page, a colour, or something else in the words of CSS. With `gone` it is to say nothing any more. */
export type Want = { px: number } | { color: true } | { text: string } | { gone: true } | null
/** What a change is to be about, and as far as possible about nothing else: the component that is open, or a single block. */
export type Reach = {
  /** What it shows on the page, from which on nothing is its own any more. */
  tops: Element[]
  /** Whether a class is there only for this. The styles of a component may be about its own tags alone, and with `isMarked` only those are asked. */
  isOwn(name: string, isMarked?: boolean): boolean
  /** The component, or the one that the block stands in, by its key and by its file. */
  home?: string | null
  file?: string
  isBlock?: boolean
  /** The first of `tops` is the tag that a component stands in, as Angular has them, and not yet one of its code. */
  isHost?: boolean
  /** The class of the one place that is meant. Nothing may be written for it that is not about this class. */
  only?: string
}
/** Lines of an element that are to be another, `padding-left`, and the state of it that they are for. */
type Lines = Reach & {
  dom: HTMLElement
  names: string[]
  state: string
  /** Rules that only this copy of the component goes by. The place is found as if they were not there, so that it is a place for all the others. */
  but?: PageRule[]
}
type Goal = Lines & {
  want: Want
  /** It is said beside what there is, and never in its place: whoever takes it away has what was there before. */
  isBeside?: boolean
  /** Only this very element is meant, and no others that go by the same name. */
  isAlone?: boolean
}
/** What makes a rule be about nothing else: a class, or the tag that a component stands in, and the element that has it. One with a `mark` is only good in the styles of the component itself, and needs no more than that. */
type Anchor = { at: Element | null; name: string | null; start: string; mark: string | null }

/**
 * Which of the sheets in its file each sheet of the page is. Frameworks count them in ways of their own: some leave out what is empty, and others begin with the last one.
 * So where a file has several, they are known by what is in them. Null for one that nobody can tell.
 */
function sheetsOn(rules: PageRule[], { alikeTo, fileOf, isSigned }: { alikeTo(rule: PageRule): SheetRule[]; fileOf(page: string): string | null; isSigned: boolean }): Map<string, number | null> {
  const found = new Map(rules.map(({ file }) => [file, numberOn(file)]))
  if (isSigned) return found
  const all = new Map<string, PageRule[]>()
  for (const rule of rules) if (/\.(vue|svelte|astro)$/.test(fileOf(rule.file) ?? "") && found.get(rule.file) !== null) all.set(rule.file, [...(all.get(rule.file) ?? []), rule])
  const pairs: { page: string; file: string; sheet: number; alike: number; off: number }[] = []
  for (const [page, its] of all) {
    const file = fileOf(page)!
    const scores = new Map<number, number>()
    for (const rule of its) {
      const said = [...rule.style]
      const best = new Map<number, number>()
      for (const one of alikeTo(rule)) {
        if (one.file !== file) continue
        // The page has a line for each side of what the code says at once.
        const same = one.says.filter(([name]) => said.some((line) => line === name || line.startsWith(`${name}-`))).length
        best.set(one.sheet ?? 0, Math.max(best.get(one.sheet ?? 0) ?? 0, 1 + same / Math.max(one.says.length, 1)))
      }
      for (const [sheet, score] of best) scores.set(sheet, (scores.get(sheet) ?? 0) + score)
    }
    for (const [sheet, alike] of scores) pairs.push({ page, file, sheet, alike, off: Math.abs(sheet - found.get(page)!) })
    found.set(page, null)
  }
  const taken = new Set<string>()
  for (const { page, file, sheet } of pairs.sort((a, b) => b.alike - a.alike || a.off - b.off)) {
    if (found.get(page) !== null || taken.has(`${file}?${sheet}`)) continue
    found.set(page, sheet)
    taken.add(`${file}?${sheet}`)
  }
  return found
}

export type Written = ReturnType<typeof writtenOn>
/** Reads the page together with the code that dresses it. Once one of them has changed, it has to be read anew. */
export function writtenOn(doc: Document, { rules, library, homes = [], held = {}, isSigned = false }: Sheets) {
  const cascade = cascadeOn(doc)
  const win = doc.defaultView!
  const bySelector = new Map<string, SheetRule[]>()
  for (const rule of rules) {
    const key = keyOf(asInCode(rule.selector))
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
  const componentIn = ({ file, sheet = 0 }: Pick<SheetRule, "file" | "sheet">) => (/\.[cm]?ts$/.test(file) ? `${file}?${sheet}` : file)
  /** Who has a sheet: components, by their keys or their files, and `""` for all of the site. Null where nobody knows. */
  const holdersOf = (rule: Pick<SheetRule, "file" | "sheet">) => held[componentIn(rule)] ?? (/\.(vue|svelte|astro)$/.test(rule.file) ? [rule.file] : null)
  /** Whether it is there for one component alone: several may take their styles from the same file. */
  const isAlone = (rule: SheetRule) => { const all = holdersOf(rule); return all?.length === 1 && all[0] !== "" }
  const shown = new Set(cascade.rules.map(({ file }) => fileOf(file)))
  const alikeTo = (rule: PageRule) => (rule.file.includes("/node_modules/") ? [] : (bySelector.get(keyOf(asOnPage(named(rule.file, rule.selector)))) ?? []))
  const sheets = sheetsOn(cascade.rules, { alikeTo, fileOf, isSigned })
  const met = new Map<string, number>()
  /** The last rule of the page in some words, and those of the code from there on. */
  const lasts = new Map<string, { rule: PageRule; left: SheetRule[] }>()
  for (const rule of cascade.rules) {
    const alike = alikeTo(rule)
    const [home, sheet] = [fileOf(rule.file), sheets.get(rule.file) ?? null]
    // One without a name may be from any file that the page has no other name for. Where all of ours have one, it is somebody else's.
    const all = alike.filter((one) => (home || /\.\w+$/.test(rule.file.split("?")[0]) ? one.file === home && (sheet === null || (one.sheet ?? 0) === sheet) : !isSigned && !shown.has(one.file)))
    const same = all.filter(({ at }) => saidAt(at.filter((one) => /^@(media|supports)/.test(one))) === saidAt(rule.at))
    const key = `${rule.file} ${rule.selector} ${rule.at}`
    const nth = met.get(key) ?? 0
    met.set(key, nth + 1)
    const source = same[Math.min(nth, same.length - 1)] ?? (all.length === 1 && all[0].at.length && rule.at.length ? all[0] : null)
    sources.set(rule, source)
    lasts.set(key, { rule, left: same.slice(nth) })
    if (!source) continue
    places.set(source, rule)
    const mark = markIn(rule.selector)
    if (mark) marks.set(componentIn(source), mark)
  }
  /** Tailwind makes one rule of all that stand side by side in the same words. */
  const joined = new Map([...lasts.values()].flatMap(({ rule, left }) => (left.length > 1 ? [[rule, left] as const] : [])))
  for (const [rule, left] of joined) for (const one of left) places.set(one, rule)
  /** The rule of the code that a rule of the page is made from. Null for one of a library, and for a class of Tailwind. Of several it is the one that has the last word about `names`. */
  const sourceOf = (rule: PageRule | null | undefined, names: string[] = []) => {
    const isAbout = ({ says }: SheetRule) => says.some(([line]) => names.some((name) => line === name || name.startsWith(`${line}-`) || line.startsWith(`${name}-`)))
    return (rule && ((names.length && joined.get(rule)?.findLast(isAbout)) || sources.get(rule))) ?? null
  }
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

  const allBy = (selector: string): HTMLElement[] => {
    try {
      return [...doc.querySelectorAll<HTMLElement>(posed(selector, ""))]
    } catch {
      return [] // Parts of an element that only another browser has.
    }
  }
  /** The rule of the project that takes an element off the page, whatever the screen. */
  const hiderOf = (dom: Element): PageRule | null => {
    const line = cascade.said(dom, "display")
    return line?.rule && line.value === "none" && sourceOf(line.rule) && !line.rule.at.some((one) => /^@media/.test(one)) ? line.rule : null
  }
  let gone: HTMLElement[] | null = null
  /** All that the project has such a rule for. Another one may show it all the same, and `hiderOf` tells. */
  const hidden = () => (gone ??= [...new Set(cascade.rules.filter((rule) => rule.style.getPropertyValue("display") === "none" && sourceOf(rule)).flatMap(({ selector }) => allBy(selector)))])
  /** Tells something of an element that is hidden, as if it was there. */
  const asShown = <T>(dom: HTMLElement, read: () => T): T => {
    const rule = hiderOf(dom)
    if (!rule) return read()
    const [value, priority] = [dom.style.getPropertyValue("display"), dom.style.getPropertyPriority("display")]
    dom.style.setProperty("display", cascade.said(dom, "display", "", [rule])?.value ?? "revert", "important")
    try {
      return read()
    } finally {
      value ? dom.style.setProperty("display", value, priority) : dom.style.removeProperty("display")
    }
  }

  const isInside = (dom: Element, tops: Element[]) => tops.some((top) => top.contains(dom))
  /** Whether a line is only about the state, and not about the element at all times. What is pressed is under the mouse too, and a line about that says nothing of being pressed. */
  const isForState = ({ dom, rule, by }: Said, state: string) => !state || (rule !== null && !dom.matches(posed(by.text, state === "active" ? "hover" : "")))
  /** A rule about all buttons or all text of the site is no place for the look of one part. */
  const isPrecise = ({ by }: Said) => by.weight >= 1000 && !/^\W*(html|:root|body)?[.[][\w-]*(light|dark|theme)[\w-]*\]?$/.test(by.text)

  type Named = ReturnType<typeof tokensOf>[number]
  /** Gives a name of the theme other values for a moment, and tells what the element has with them. What it has only in a state, or without the rules of `but`, is held up for that long, and nothing around it may take its time to change. */
  function trying<T>({ variable, at }: Pick<Named, "variable" | "at">, { dom, names, state, but = [] }: Pick<Goal, "dom" | "names" | "state" | "but">, test: (tryOut: (text: string) => string[], look: CSSStyleDeclaration) => T): T {
    const upheld = state || but.length ? names : []
    const held = upheld.map((name) => [name, dom.style.getPropertyValue(name), dom.style.getPropertyPriority(name)])
    const slow: { style: CSSStyleDeclaration; had: string; how: string }[] = []
    for (let one: HTMLElement | null = dom; one; one = one === at ? null : one.parentElement) slow.push({ style: one.style, had: one.style.transition, how: one.style.getPropertyPriority("transition") })
    const had = at.style.getPropertyValue(variable)
    const look = win.getComputedStyle(dom)
    const lines = upheld.map((name) => cascade.said(dom, name, state, but))
    for (const { style } of slow) style.setProperty("transition", "none", "important")
    for (const line of lines) if (line) dom.style.setProperty(line.name, line.value, "important")
    try {
      return test((text) => (at.style.setProperty(variable, text), names.map((name) => look.getPropertyValue(name))), look)
    } finally {
      had ? at.style.setProperty(variable, had) : at.style.removeProperty(variable)
      for (const line of lines) if (line) dom.style.removeProperty(line.name)
      for (const [name, value, priority] of held) value ? dom.style.setProperty(name, value, priority) : dom.style.removeProperty(name)
      // The page has to know that it is as it was before anything may take its time again. Otherwise it glides back from what was tried.
      for (const name of names) look.getPropertyValue(name)
      for (const { style, had, how } of slow) had ? style.setProperty("transition", had, how) : style.removeProperty("transition")
    }
  }
  /** Whether the look of an element changes with a name of the theme: a line may go by several of them, of which each says something else. */
  const moves = (one: Named, dom: HTMLElement, name: string, state: string, but?: PageRule[]) =>
    trying(one, { dom, names: [name], state, but }, (tryOut) => {
      const [now] = tryOut(one.value)
      const size = one.value.match(/^(-?[\d.]+)(px)?$/)
      return tryOut(size ? `${Number(size[1]) + 1}${size[2] ?? ""}` : "rgb(1, 2, 3)")[0] !== now
    })

  /** What the project says of it by itself: a rule of its own, or a name in the theme. */
  const saidBy = (dom: HTMLElement, name: string, tops: Element[], state = "", but?: PageRule[]) => {
    const line = cascade.said(dom, name, state, but)
    if (!line || !isForState(line, state)) return null
    const source = sourceOf(line.rule)
    if (source) return isPrecise(line) && isInside(line.dom, tops) ? { line, source, theme: null } : null
    const tokens = tokensOf(line, state)
    const token = tokens.length > 1 ? tokens.find((one) => moves(one, dom, name, state, but)) : tokens[0]
    const theme = token && (library!.said.findLast((one) => one.token === token.token && one.component === token.component) ?? library!.said.find((one) => one.token === token.token && one.component === ""))
    return theme ? { line, source: null, theme } : null
  }

  /** What an element would have without some of its rules, which is what the others like it have. */
  const without = (dom: HTMLElement, names: string[], but: PageRule[]) => trying({ variable: "--tasweer-none", at: dom }, { dom, names, state: "", but }, (_, look) => names.map((name) => look.getPropertyValue(name)))

  /** Tries on the page what a name of the theme has to be for that. Null when it does not decide it. */
  const solve = (one: Named, goal: Goal): { px: number } | { text: string | number } | object | null => {
    const { value } = one
    const { want } = goal
    if (!want || "gone" in want) return null
    return trying(one, goal, (tryOut, look) => {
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
  const isUtility = ({ file, selector }: PageRule) => !file.includes("/node_modules/") && /^\.[^\s:.>+~[]+$/.test(selector) && Boolean(propertyOf(splitClass(classesIn(selector)[0]).util))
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
  /** Whether a sheet is there wherever what is open stands. One that another component has brought may be missing on the next page, and in a CSS module every class is another one. */
  const isThere = (rule: Pick<SheetRule, "file" | "sheet">, { home, file }: Reach) => !/\.module\.\w+$/.test(rule.file) && (holdersOf(rule)?.some((one) => one === "" || one === home || one === file) ?? (!homes.length || homes.includes(rule.file)))
  /** The sheets for a new rule about such a class, the best one first: where others are about it, then those for all of the site, and at last those of single components. Of those for all it is the one that has the most about the same library. */
  const placesFor = (name: string, selector: string, reach: Reach, isAnchored: boolean): Place[] => {
    const about = rules.filter((rule) => classesIn(rule.selector).includes(name)).reverse()
    const near = about.filter((rule) => places.has(rule) && isThere(rule, reach)).map(placeAfter)
    const families = [...new Set([name, ...classesIn(selector)].flatMap((one) => one.match(/^[a-z]+-/i) ?? []))]
    const counts = new Map<string, number>()
    if (families.length) for (const { file, selector } of rules) if (families.some((family) => selector.includes(`.${family}`))) counts.set(file, (counts.get(file) ?? 0) + 1)
    // Not every page has all of them, as far as anybody can tell.
    const common = homes.map((file): Place => ({ file, order: endOf(file) })).sort((a, b) => Number(isThere({ file: b.file! }, reach)) - Number(isThere({ file: a.file! }, reach)) || Number(b.order >= 0) - Number(a.order >= 0) || (counts.get(b.file!) ?? 0) - (counts.get(a.file!) ?? 0))
    const others = [...places.keys()].filter(({ file }) => /\.(vue|svelte|astro)$/.test(file)).reverse().map(placeAfter)
    const away = about.filter((rule) => !places.has(rule) && isThere(rule, reach)).slice(0, 1).map((rule): Place => ({ file: rule.file, after: rule.selector, order: endOf(rule.file) }))
    return [
      ...distinct(near.filter(({ mark }) => isAnchored || mark === undefined)), ...(common.some(({ order }) => order >= 0) ? [] : away), ...common,
      ...distinct([...others.filter(({ mark }) => mark === undefined), ...others.map((one) => ({ ...one, mark: null }))]), ...(homes.length ? [] : [...away, { order: endOf("") }]),
    ]
  }

  /** The styles of a component itself: after the last rule there about the class, or else at their end. Where others have the same ones, they are no place for what is only about this. */
  const placesIn = (mark: string, name: string | null): Place[] => {
    const all = [...places].flatMap(([rule, { selector }]) => (markIn(selector) === mark && isAlone(rule) ? rule : [])).reverse()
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
  const hostOf = ({ tops: [top], isBlock, isHost }: Reach): Element | null => {
    const host = isSigned && !isBlock ? (isHost ? top : top.parentElement) : null
    return host?.localName.includes("-") && host.localName !== "ng-component" ? host : null
  }
  /** What makes a rule about an element be about nothing else than what is open, the closest first. Empty when there is nothing of the kind: the part looks the same on all of the site then. */
  const anchorsFor = (dom: Element, reach: Reach): Anchor[] => {
    const { tops, isOwn, file, isBlock, only } = reach
    const around: Element[] = []
    for (let at: Element | null = dom; at && isInside(at, tops); at = at.parentElement) around.push(at)
    if (only !== undefined) return around.filter((one) => one.classList.contains(only)).slice(0, 1).map((at) => ({ at, name: only, start: `.${escaped(only)}`, mark: null }))
    /** The nearest of them with a class that is only there. */
    const named = (some: Element[], mark: string | null): Anchor[] => {
      for (const at of some) {
        const name = [...at.classList].find((one) => own.has(one) && !TOLD.test(one) && !(prefix && one.startsWith(`${prefix}-`)) && isOwn(one, mark !== null))
        if (name) return [{ at, name, start: `.${escaped(name)}`, mark }]
      }
      return []
    }
    const [mark, host] = [markFor(reach), hostOf(reach)]
    // Nobody knows where to write into styles that no rule of the page is from.
    const marked = mark && placesIn(mark, null).length ? around.filter((one) => one.matches(mark)) : []
    const isTold = marked[0] === dom
    const byClass = named(around, null)
    // Without a class it is about all tags of the component that are alike.
    const byMark = [...named(marked, mark), ...(!isBlock && (isTold || (marked.length && /\.vue$/.test(file ?? ""))) ? [{ at: null, name: null, start: "", mark }] : [])]
    // A class that is further out is around the tags of other components as well, and the mark is not.
    return [...(isTold && byClass[0]?.at !== dom ? [...byMark, ...byClass] : [...byClass, ...byMark]), ...(host ? [{ at: host, name: null, start: host.localName, mark: null }] : [])]
  }
  /** Whether a rule of the project is about nothing else than what is open. */
  const isOnlyAbout = ({ selector }: PageRule, source: SheetRule, reach: Reach): boolean => {
    const { isOwn, isBlock, only } = reach
    if (only !== undefined) return split(source.selector).every((one) => classesIn(asked(one)).includes(only))
    const tag = hostOf(reach)?.localName
    const mark = markFor(reach)
    const isMarked = mark !== null && markIn(selector) === mark && isAlone(source)
    return split(source.selector).every((one) => {
      const names = classesIn(asked(one))
      return names.some((name) => isOwn(name)) || (isMarked && (!isBlock || names.some((name) => isOwn(name, true)))) || (tag !== undefined && new RegExp(`^${tag}(?![\\w-])`).test(one))
    })
  }

  /** The others that go by a selector, one for each set of classes, and what gives each of them its look. */
  const othersBy = (selector: string, { dom, names, state, tops, but }: Goal) => {
    const met = new Set<string | null>()
    return tops.flatMap((top) => [...top.querySelectorAll(posed(selector, state))]).flatMap((one) => {
      const kind = one.getAttribute("class")
      if (one === dom || met.has(kind)) return []
      met.add(kind)
      return [{ dom: one, line: strongest(names.map((name) => cascade.said(one, name, state, but))) }]
    })
  }
  /** What tells those apart that have another look than a part, like a selected tab: the classes that give it to them. */
  const apartBy = (selector: string, goal: Goal, winner: Said | null): string[] =>
    [...new Set(othersBy(selector, goal).flatMap(({ dom, line }) => {
      if (!line?.rule || line.dom !== dom || line.rule === winner?.rule) return []
      return classesIn(asked(split(line.by.text, " >+~").at(-1) ?? "")).filter((name) => dom.classList.contains(name) && !goal.dom.classList.contains(name) && !MADE.test(name))
    }))]

  /** An element without a name, by where it stands in one that has some. With the class of one place nothing else may be meant by it than those that the code has made in the same way. */
  const stepTo = (dom: Element, holder: Element, from: string, { tops, only, isAlone: isSingle = false }: Goal): string => {
    const start = dom.parentElement === holder ? " > " : " "
    if (only === undefined) return start + dom.localName
    /** With `isSingle` those that are made alike and say something else are others too. */
    const isSame = (one: Element, other: Element, isSingle: boolean) => isLike(one, other) && (!isSingle || saysOf(one) === saysOf(other))
    const placed = (one: Element, isSingle = false) => {
      const all = [...one.parentElement!.children]
      const nth = all.indexOf(one) + 1
      const isAlone = all.every((other) => other === one || other.localName !== one.localName || isSame(other, one, isSingle))
      return isAlone ? one.localName : `${one.localName}:${nth === 1 ? "first-child" : nth === all.length ? "last-child" : `nth-child(${nth})`}`
    }
    const way = (isSingle = false) => {
      const steps: string[] = []
      for (let at = dom; at !== holder; at = at.parentElement!) steps.unshift(` > ${placed(at, isSingle)}`)
      return steps.join("")
    }
    const isOnly = (step: string) => tops.every((top) => [...top.querySelectorAll(from + step)].every((one) => isSame(one, dom, isSingle)))
    return [start + dom.localName, start + placed(dom), ...(isSingle ? [way()] : [])].find(isOnly) ?? way(isSingle)
  }

  /** Selectors for a new rule that is about this part, the simplest one first. */
  const selectorsFor = (goal: Goal, winner: Said | null, anchor: Anchor | null): string[] => {
    const { dom, names, state, tops, but, only } = goal
    const by = winner?.rule && winner.dom === dom ? [winner.by.text, ...names.flatMap((name) => { const line = cascade.said(dom, name, state, but); return line ? cascade.trail(line, state).flatMap(({ said }) => (said?.dom === dom && said.rule ? said.by.text : [])) : [] })] : []
    const around: Element[] = []
    for (let at = dom.parentElement; at && isInside(at, tops); at = at.parentElement) around.push(at)
    const own = goal.isAlone ? null : wordsFor(dom, by)
    // One without a name is known by where it stands.
    const holder = own || anchor?.at === dom ? null : (around.find((one) => one === anchor?.at || nameOf(one)) ?? null)
    if (!own && !holder && !anchor?.at) return []
    const at = holder ?? dom
    /** What it goes by. Where that is what the rule is only about, no other name is needed: with those that it has besides, the rule weighs more. */
    const called = (() => {
      const kinds = holder ? [] : by
      if (at !== anchor?.at) return [wordsFor(at, kinds) ?? at.localName]
      if (only !== undefined) {
        const words = wordsFor(at, kinds) ?? ""
        const both = classesIn(words).includes(only) ? words : words + anchor.start
        // What it holds, or what holds it, may have the class of the place too, and is not meant.
        const isAlone = !tops.some((top) => [top, ...top.querySelectorAll(anchor.start)].some((one) => one !== at && one.matches(anchor.start)))
        return isAlone ? [anchor.start, both] : [words && both !== anchor.start ? both : at.localName + both]
      }
      if (anchor.name === null) return [anchor.start, anchor.start + (wordsFor(at, kinds) ?? "")]
      const theirs = theirName(at)
      return [wordsFor(at, kinds, [anchor.name], theirs)!, ...(theirs ? [wordsFor(at, kinds, [theirs, anchor.name])!] : [])]
    })()
    const when = /^(hover|active|focus-visible|disabled)$/.test(state) ? `:${state}` : ""
    const ends = called.map((name) => {
      const last = holder ? name + stepTo(dom, holder, name, goal) : name
      // Nobody else has the class of the place.
      const apart = only !== undefined && at === anchor?.at && !holder ? [] : apartBy(last, goal, winner)
      return `${last}${apart.map((one) => `:not(.${escaped(one)})`).join("")}${when}`
    })
    const start = anchor?.start && anchor.at !== at ? `${anchor.start} ` : ""
    const more = around.filter((one) => one !== holder).flatMap((one) => wordsFor(one) ?? []).filter((one, i, all) => all.indexOf(one) === i && one !== anchor?.start)
    // The outermost says the most, and after it those that are the closest.
    const tries = [...ends.map((end) => start + end), ...[more.slice(-1), [...more.slice(-1), ...more.slice(0, 1)]].filter((list) => list.length).map((list) => `${start}${[...new Set(list)].join(" ")} ${ends[0]}`)]
    return [...tries, ...["$&$&", "$&$&$&", "$&$&$&$&"].map((again) => `${start}${ends.at(-1)!.replace(/\.(?:\\.|[\w-])+/, again)}`)]
  }
  /** A new rule that wins over what there is now, in the first of the sheets that can say it. `rival` is what is said about the element itself: what it only takes from the one around it gives way to every rule. */
  const newRule = (dom: Element, state: string, rival: Said | null, selectors: string[], places: Place[], isBound = false): Way | null => {
    if (rival?.important) return null
    const wins = (weight: number, order: number) => !rival?.rule || rival.rule.layer.length > 1 || weight > rival.by.weight || (weight === rival.by.weight && order >= rival.rule.order)
    for (const { order, mark, ...place } of places)
      for (const selector of selectors)
        for (const { text, onPage } of wordings({ order, mark, ...place }, selector, isBound))
          if (wins(weigh(onPage), order) && dom.matches(posed(onPage, state))) {
            const way: Way = { to: "new", selector: text, ...place }
            spoken.set(way, onPage)
            return way
          }
    return null
  }

  /** What the rule of a way is called on the page. */
  const spoken = new WeakMap<Way, string>()
  const strongest = (lines: (Said | null)[]) => lines.filter((line) => line !== null).reduce<Said | null>((best, line) => (!best || isStronger(line, best) ? line : best), null)
  const place = (rule: SheetRule): Way => {
    const { file, selector, at, nth } = rule
    const way: Way = { to: "rule", file, selector, at, nth }
    spoken.set(way, places.get(rule)?.selector ?? selector)
    return way
  }
  /** All that is on the page for the rule of a way. */
  const meantBy = (way: Way) => allBy(spoken.get(way) ?? "")
  /** The line that wins now, and the rule of the project that says it in that state. */
  const standing = (lines: Lines) => {
    const { dom, names, state, tops, but, only } = lines
    const winner = strongest(names.map((name) => cascade.said(dom, name, state, but)))
    const source = winner && sourceOf(winner.rule, names)
    const isIt = source && isPrecise(winner) && isInside(winner.dom, tops) && (isForState(winner, state) || source.applies) && (only === undefined || isOnlyAbout(winner.rule!, source, lines))
    return { winner, now: isIt ? source : null }
  }
  /** The words of a tab stand in its middle only as long as all that goes by the same height gets another one. */
  const isTall = (names: string[]) => names.some((name) => /height$/.test(name))
  /** The names of the theme that decide it, where the project has a theme. */
  const themed = (winner: Said | null, state: string) => (winner && library?.file && isForState(winner, state) ? tokensOf(winner, state).filter(({ component }) => component) : [])

  /**
   * The places that could say it, the best one first: where it is said now, or else a rule for what is open alone, if anything tells that from the rest of the site.
   * If nothing does, it is the theme of the library, and then a rule for the part wherever it stands. None when nothing of the project can, or only for other places too.
   */
  const waysTo = (goal: Goal): Way[] => {
    const { dom, names, state, tops, want, but, only, isBeside = false, isAlone = false } = goal
    const { winner, now: says } = standing(goal)
    const now = isBeside ? null : says
    const rival = strongest(names.map((name) => cascade.saidOn(dom, name, state, but)))
    // What stands in the `style` of the element itself wins over everything.
    if (rival && !rival.rule) return []
    if (want && "gone" in want) {
      // What goes is only taken from where it stands, and a name that all of the theme goes by is no part of this.
      const theme = now || only !== undefined ? null : saidBy(dom, names[0], tops, state, but)?.theme
      return now ? [place(now)] : theme?.component ? [{ to: "library", component: theme.component, token: theme.token }] : []
    }
    const anchors = anchorsFor(dom, goal)
    if (only !== undefined && !anchors.length) return now ? [place(now)] : []
    const named = nameOf(dom)
    /** Those that have this from the same line as the part, and are to get another one together with it. */
    const alike = named ? othersBy(`.${escaped(named)}`, goal).filter(({ line }) => line?.rule === winner?.rule) : []
    const others = cascade.about(dom, state).flatMap(([rule, by]) => {
      const source = sourceOf(rule)
      const line = source && source !== now && !rule.at.length && names.length ? { dom, rule, by, name: names[0], value: "", important: false } : null
      const isAbove = line && (!rival?.rule || (!rival.important && isStronger(line, rival)))
      return line && isAbove && isPrecise(line) && (!state || isForState(line, state) || source!.applies) && (!anchors.length || isOnlyAbout(rule, source!, goal)) && alike.every(({ dom }) => dom.matches(posed(by.text, state))) ? [{ source: source!, weight: by.weight }] : []
    }).sort((a, b) => b.weight - a.weight)
    /** Nothing of another kind goes by the same rule. */
    const isPure = (way: Way) => meantBy(way).every((one) => (named ? one.classList.contains(named) : isLike(one, dom)))
    const like = isAlone ? [] : others.slice(0, 1).map(({ source }) => place(source)).filter((way) => !isBeside || isPure(way))
    // A name of the theme is one for all places.
    const byName = (only === undefined ? themed(winner, state) : []).flatMap((token): Way[] => {
      // One that the look goes by at all times is not only about the state.
      const isAlways = state !== "" && moves(token, dom, names[0], "", but)
      const found = !isAlways && solve(token, goal)
      return found ? [{ to: "library", component: token.component!, token: token.token, ...found }] : []
    })
    /** A new rule that is only about what is open. */
    const bound = () => {
      for (const anchor of anchors) {
        const all = selectorsFor(goal, winner, anchor)
        const made = all.length > 0 && newRule(dom, state, rival, all, anchor.mark ? placesIn(anchor.mark, anchor.name) : placesFor(anchor.name ?? classesIn(all.at(-1)!)[0] ?? "", all[0], goal, true), anchor.mark !== null)
        if (made) return [made]
      }
      return []
    }
    const common = () => {
      const all = selectorsFor(goal, winner, null)
      const made = all.length > 0 && newRule(dom, state, rival, all, placesFor(classesIn(all[0])[0] ?? "", all[0], goal, false))
      return made ? [made] : []
    }
    const all = [...(now ? [place(now)] : []), ...(isTall(names) ? byName : []), ...(anchors.length ? [...like, ...bound()] : [...(isTall(names) ? [] : byName), ...like, ...common()])]
    return all.map((way) => (isBeside && way.to === "new" ? Object.assign(way, { isBeside }) : way))
  }
  /** Whether another look of these lines is seen outside of what is open as well: a rule or a theme for all of the site says them, or nothing tells the part from others of its kind. */
  const isCommon = (lines: Lines): boolean => {
    if (lines.only !== undefined) return false
    const { winner, now } = standing(lines)
    if (now) return !isOnlyAbout(winner!.rule!, now, lines)
    return !anchorsFor(lines.dom, lines).length || (isTall(lines.names) && themed(winner, lines.state).length > 0)
  }

  return { cascade, sourceOf, componentAt, componentOf, nameOf, theirName, wordsFor, saidBy, without, waysTo, meantBy, isCommon, isUtility, hiderOf, hidden, asShown, prefix, own }
}
