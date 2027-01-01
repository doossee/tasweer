// Where the look of the page is written: in a rule of the project's own stylesheets, or in the theme of its library of components.
import { propertyOf, splitClass } from "tasweer/classes"

import type { Library, SheetRule, Sheets, Way } from "@/lib/api"
import { cascadeOn, posed, split, weigh, type PageRule, type Said } from "@/lib/cascade"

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
const SCOPE = /:where\((?:\.svelte-|\.astro-|\[data-)[^)]*\)|\[data-(?:v|astro-cid|s)-[\w-]+\]|\.(?:svelte|astro)-[\w-]+/g
/** The same in the code: what is to stay without such a mark. */
const UNSCOPED = /(?::deep|::v-deep|:global|:slotted)\(((?:[^()]|\([^()]*\))*)\)|::v-deep\s+|:global\s+/g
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
const isHere = (page: string, file: string) => `/${page.split("?")[0]}`.endsWith(`/${file}`)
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
type Goal = {
  dom: HTMLElement
  /** The lines that are to be another: `padding-left`. */
  names: string[]
  state: string
  want: Want
  /** What the component shows on the page, from which on nothing is its own any more. */
  tops: Element[]
  /** Whether a class is there only for this component. */
  isOwn(name: string): boolean
  /** The class of a component that is a copy of another one: nothing may be written for it that is not about this class. */
  mark?: string | null
  /** Rules that only this copy of the component goes by. The place is found as if they were not there, so that it is a place for all the others. */
  but?: PageRule[]
}

export type Written = ReturnType<typeof writtenOn>
/** Reads the page together with the code that dresses it. Once one of them has changed, it has to be read anew. */
export function writtenOn(doc: Document, { rules, library }: Sheets) {
  const cascade = cascadeOn(doc)
  const win = doc.defaultView!
  const bySelector = new Map<string, SheetRule[]>()
  for (const rule of rules) {
    const key = spelling(rule.selector.replace(UNSCOPED, (_, within = "") => within))
    bySelector.set(key, [...(bySelector.get(key) ?? []), rule])
  }
  /** Rules of files whose classes get other names on the page: each is named by the one that it holds. */
  const moduleClasses = new Map<string, string[]>()
  for (const { file, selector } of rules) if (/\.module\.\w+$/.test(file)) moduleClasses.set(file, [...new Set([...(moduleClasses.get(file) ?? []), ...classesIn(selector)])].sort((a, b) => b.length - a.length))
  const named = (page: string, selector: string) => {
    const [, names] = [...moduleClasses].find(([file]) => isHere(page, file)) ?? []
    return names ? selector.replace(CLASSES, (all, name: string) => `.${names.find((one) => new RegExp(`(^|_|-)${escaped(one)}(_|-|$)`).test(name)) ?? name}`) : selector
  }

  const sources = new Map<PageRule, SheetRule | null>()
  const met = new Map<string, number>()
  for (const rule of cascade.rules) {
    const from = rule.file.includes("/node_modules/") ? [] : (bySelector.get(spelling(named(rule.file, rule.selector).replace(SCOPE, ""))) ?? [])
    const near = from.filter(({ file }) => isHere(rule.file, file))
    const all = near.length || /\.\w+$/.test(rule.file.split("?")[0]) ? near : from
    const same = all.filter(({ at }) => saidAt(at.filter((one) => /^@(media|supports)/.test(one))) === saidAt(rule.at))
    const key = `${rule.file} ${rule.selector} ${rule.at}`
    const nth = met.get(key) ?? 0
    met.set(key, nth + 1)
    sources.set(rule, same[Math.min(nth, same.length - 1)] ?? (all.length === 1 && all[0].at.length && rule.at.length ? all[0] : null))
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
  const theirName = (dom: Element): string | null => libraryClass(dom) ?? [...dom.classList].find((name) => !MADE.test(name) && !propertyOf(splitClass(name).util) && (LIBRARIES.test(name) || (libraryClasses().has(name) && !own.has(name)))) ?? null
  /** The class that says what an element is, of those that a library or the project goes by. */
  const nameOf = (dom: Element): string | null => libraryClass(dom) ?? [...dom.classList].find((name) => own.has(name)) ?? theirName(dom)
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
  const wordsFor = (dom: Element, by: string[] = []): string | null => {
    const name = nameOf(dom)
    if (!name) return null
    const kinds = [...new Set(by.flatMap((selector) => classesIn(asked(split(selector, " >+~").at(-1) ?? ""))))].filter((one) => one !== name && dom.classList.contains(one) && !MADE.test(one) && !/-css-var$/.test(one))
    return `${/^(td|th|tr)$/.test(dom.localName) ? dom.localName : ""}.${escaped(name)}${kinds.map((kind) => `.${escaped(kind)}`).join("")}`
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
  const stepTo = (dom: Element, holder: Element, from: string, { tops, mark }: Goal): string => {
    const short = `${dom.parentElement === holder ? " >" : ""} ${dom.localName}`
    if (!mark) return short
    const placed = (one: Element) => {
      const all = [...one.parentElement!.children]
      const nth = all.indexOf(one) + 1
      const isAlone = all.every((other) => other === one || other.localName !== one.localName || isLike(other, one))
      return isAlone ? one.localName : `${one.localName}:${nth === 1 ? "first-child" : nth === all.length ? "last-child" : `nth-child(${nth})`}`
    }
    const steps: string[] = []
    for (let at = dom; at !== holder; at = at.parentElement!) steps.unshift(placed(at))
    const isOnly = (step: string) => tops.every((top) => [...top.querySelectorAll(from + step)].every((one) => isLike(one, dom)))
    return [short, `${dom.parentElement === holder ? " >" : ""} ${placed(dom)}`].find(isOnly) ?? steps.map((one) => ` > ${one}`).join("")
  }

  /** A selector for a new rule that is about this part and wins over what there is now. */
  const selectorFor = (goal: Goal, winner: Said | null, anchor: string | null): string | null => {
    const { dom, names, state, tops, but } = goal
    const by = winner?.rule && winner.dom === dom ? [winner.by.text, ...names.flatMap((name) => { const line = cascade.said(dom, name, state, but); return line ? cascade.trail(line, state).flatMap(({ said }) => (said?.dom === dom && said.rule ? said.by.text : [])) : [] })] : []
    const around: Element[] = []
    for (let at = dom.parentElement; at && isInside(at, tops); at = at.parentElement) around.push(at)
    const own = wordsFor(dom, by)
    const holder = own ? null : around.find((one) => nameOf(one) ?? (anchor !== null && one.classList.contains(anchor)))
    const called = anchor && `.${escaped(anchor)}`
    /** One that has the class itself is called by it. What it holds, or what holds it, may have the class too. */
    const byCall = (one: Element, words: string | null): string | null => {
      if (!called || !one.classList.contains(anchor) || classesIn(words ?? "").includes(anchor)) return words
      const isOnly = !tops.some((top) => (top !== one && top.matches(called)) || [...top.querySelectorAll(called)].some((other) => other !== one))
      return isOnly ? called : (words ?? one.localName) + called
    }
    // One that has the class itself needs no other, and one without a name is known by where it stands.
    const isCalled = anchor !== null && dom.classList.contains(anchor) && !classesIn(own ?? "").includes(anchor)
    const held = holder && byCall(holder, wordsFor(holder))
    const last = isCalled ? byCall(dom, own) : (own ?? (held ? held + stepTo(dom, holder!, held, goal) : null))
    if (!last) return null
    const apart = isCalled ? [] : apartBy(last, goal, winner).map((name) => `:not(.${escaped(name)})`).join("")
    const end = `${last}${apart}${state === "hover" || state === "active" || state === "focus-visible" || state === "disabled" ? `:${state}` : ""}`
    const lastOwn = Math.max(-1, ...cascade.rules.filter((rule) => sourceOf(rule)).map(({ order }) => order))
    const wins = (selector: string) => !winner?.rule || !Number.isFinite(winner.by.weight) || (lastOwn > winner.rule.order ? weigh(selector) >= winner.by.weight : weigh(selector) > winner.by.weight)
    const fits = (selector: string) => dom.matches(posed(selector, state))
    const start = called && !last.includes(called) ? `${called} ` : ""
    const more = around.filter((one) => one !== holder).flatMap((one) => wordsFor(one) ?? []).filter((one, i, all) => all.indexOf(one) === i && one !== called)
    // The outermost says the most, and after it those that are the closest.
    const tries = [start + end, ...(isCalled && own && last === called ? [own + end] : []), ...[more.slice(-1), [...more.slice(-1), ...more.slice(0, 1)]].filter((list) => list.length).map((list) => `${start}${[...new Set(list)].join(" ")} ${end}`)]
    const found = tries.find((one) => wins(one) && fits(one))
    if (found) return found
    const doubled = `${start}${end.replace(/\.(?:\\.|[\w-])+/, "$&$&")}`
    return [doubled, `${start}${end.replace(/\.(?:\\.|[\w-])+/, "$&$&$&")}`].find((one) => wins(one) && fits(one)) ?? null
  }

  /** The nearest class around an element, or its own, that the project has only for this component: a rule that begins with it is about nothing else. */
  const anchorFor = (dom: Element, { tops, isOwn, mark }: Pick<Goal, "tops" | "isOwn" | "mark">): string | null => {
    for (let at: Element | null = dom; at && isInside(at, tops); at = at.parentElement) {
      const found = [...at.classList].find((name) => (mark ? name === mark : own.has(name) && !(prefix && name.startsWith(`${prefix}-`)) && isOwn(name)))
      if (found) return found
    }
    return null
  }

  const strongest = (lines: (Said | null)[]) => lines.filter((line) => line !== null).sort((a, b) => Number(b.important) - Number(a.important) || (b.rule ? b.by.weight : Infinity) - (a.rule ? a.by.weight : Infinity) || (b.rule?.order ?? 0) - (a.rule?.order ?? 0))[0] ?? null
  const place = ({ file, selector, at, nth }: SheetRule): Way => ({ to: "rule", file, selector, at, nth })
  const once = (ways: Way[]) => ways.filter((way, i) => ways.findIndex((other) => JSON.stringify(other) === JSON.stringify(way)) === i)

  /** The places that could say it, the best one first: where it is said now, then a rule for this component alone, then the theme, and a rule for the part wherever it stands. */
  const waysTo = (goal: Goal): Way[] => {
    const { dom, names, state, tops, mark, but } = goal
    const winner = strongest(names.map((name) => cascade.said(dom, name, state, but)))
    // What stands in the `style` of the element itself wins over everything.
    if (winner && !winner.rule && winner.dom === dom) return []
    const now = winner && sourceOf(winner.rule) && isPrecise(winner) && isInside(winner.dom, tops) ? sourceOf(winner.rule)! : null
    const ways: Way[] = []
    const anchor = anchorFor(dom, goal)
    if (now && (isForState(winner!, state) || now.applies) && (!mark || classesIn(now.selector).includes(mark))) ways.push(place(now))
    const named = nameOf(dom)
    /** Those that have this from the same line as the part, and are to get another one together with it. */
    const alike = named ? othersBy(`.${escaped(named)}`, goal).filter(({ line }) => line?.rule === winner?.rule) : []
    const others = cascade.about(dom, state).flatMap(([rule, by]) => {
      const source = sourceOf(rule)
      const line = source && !rule.at.length && names.length ? { dom, rule, by, name: names[0], value: "", important: false } : null
      const isAbove = line && (!winner?.rule || by.weight > winner.by.weight || (by.weight === winner.by.weight && rule.order > winner.rule.order))
      return line && isAbove && isPrecise(line) && (!state || isForState(line, state) || source!.applies) && alike.every(({ dom }) => dom.matches(posed(by.text, state))) ? [{ source: source!, weight: by.weight }] : []
    }).sort((a, b) => b.weight - a.weight)
    const add = (isAnchored: boolean) => {
      ways.push(...others.filter(({ source }) => source !== now && (anchor !== null && classesIn(source.selector).includes(anchor)) === isAnchored).slice(0, 1).map(({ source }) => place(source)))
      const selector = selectorFor(goal, winner, isAnchored ? anchor : null)
      if (!selector) return
      const [name] = isAnchored ? [anchor!] : classesIn(selector)
      const last = rules.findLast((rule) => classesIn(rule.selector).includes(name))
      ways.push({ to: "new", selector, ...(last && { after: last.selector, file: last.file }) })
    }
    if (mark) {
      if (anchor) add(true)
      return once(ways)
    }
    const byName: Way[] = (winner && library?.file && isForState(winner, state) ? tokensOf(winner, state) : []).flatMap((token) => {
      // One that the look goes by at all times is not only about the state.
      const isAlways = state !== "" && moves(token, dom, names[0], "", but)
      const found = token.component && !isAlways && solve(token, goal)
      return found ? [{ to: "library" as const, component: token.component!, token: token.token, ...found }] : []
    })
    // The words of a tab stand in its middle only as long as all that goes by the same height gets another one.
    const isTall = names.some((name) => /height$/.test(name))
    if (isTall) ways.push(...byName)
    if (anchor) add(true)
    if (!isTall) ways.push(...byName)
    add(false)
    return once(ways)
  }

  return { cascade, sourceOf, componentAt, componentOf, nameOf, theirName, wordsFor, saidBy, without, waysTo, anchorFor, isUtility, prefix, own }
}
