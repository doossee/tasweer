// Why an element looks the way it does: the line of a stylesheet that wins for each thing, found the way the browser finds it.

/** A rule that a stylesheet of the page has. */
export type PageRule = {
  /** With those that it is nested in. */
  selector: string
  /** The selectors of the list one by one. */
  each: Selector[]
  style: CSSStyleDeclaration
  /** Where it comes from, as far as the page tells. */
  file: string
  /** It is from this very file, and not from one that this file takes in. */
  isExact?: boolean
  /** On which screens and where else it works, the outer condition first. */
  at: string[]
  layer: number[]
  order: number
}
type Selector = { text: string; weight: number }

/** The line that wins. `rule` is null for what the element says in its own `style`. */
export type Said = { dom: Element; rule: PageRule | null; by: Selector; name: string; value: string; important: boolean }
/** Rules that are not asked. Null stands for what an element says itself, in its own tag. */
export type But = (PageRule | null)[]

const isClosing: Record<string, string> = { "(": ")", "[": "]" }
/** Cuts a text at signs that stand in no brackets and in no quotes. */
export function split(text: string, at = ","): string[] {
  const parts: string[] = []
  const open: string[] = []
  let from = 0
  let quote = ""
  for (let i = 0; i < text.length; i++) {
    const sign = text[i]
    if (sign === "\\") i++
    else if (quote) quote = sign === quote ? "" : quote
    else if (sign === '"' || sign === "'") quote = sign
    else if (isClosing[sign]) open.push(isClosing[sign])
    else if (sign === open.at(-1)) open.pop()
    else if (!open.length && at.includes(sign)) {
      parts.push(text.slice(from, i))
      from = i + 1
    }
  }
  return [...parts, text.slice(from)].map((part) => part.trim()).filter(Boolean)
}

/** Where the bracket that opens at a place is closed. */
function endOf(text: string, from: number): number {
  const open: string[] = []
  let quote = ""
  for (let i = from; i < text.length; i++) {
    const sign = text[i]
    if (sign === "\\") i++
    else if (quote) quote = sign === quote ? "" : quote
    else if (sign === '"' || sign === "'") quote = sign
    else if (isClosing[sign]) open.push(isClosing[sign])
    else if (sign === open.at(-1)) {
      open.pop()
      if (!open.length) return i
    }
  }
  return text.length
}

const [ID, CLASS, TAG] = [1e6, 1e3, 1]
const NAME = String.raw`(?:\\.|[\w-]|[^\x00-\x7f])+`
const PIECE = new RegExp(String.raw`(?<id>#${NAME})|(?<cls>\.${NAME})|(?<attr>\[)|(?<element>::${NAME})|:(?<state>${NAME})|(?<tag>${NAME})|.`, "gsu")
/** Written with one colon, as they were before there were two. */
const OLD = /^(before|after|first-line|first-letter)$/
const heaviest = (list: string) => Math.max(0, ...split(list).map(weigh))

/** How much a selector weighs against the others: first its ids, then its classes, then its tags. */
export function weigh(selector: string): number {
  let sum = 0
  PIECE.lastIndex = 0
  for (let found = PIECE.exec(selector); found; found = PIECE.exec(selector)) {
    const { id, cls, attr, element, state, tag } = found.groups!
    const at = PIECE.lastIndex
    if (id) sum += ID
    else if (cls) sum += CLASS
    else if (attr) {
      sum += CLASS
      PIECE.lastIndex = endOf(selector, at - 1) + 1
    } else if (tag) sum += TAG
    else if (element || state) {
      const isCalled = selector[at] === "("
      const end = isCalled ? endOf(selector, at) : at
      const within = isCalled ? selector.slice(at + 1, end) : ""
      if (element) sum += TAG
      else if (/^(is|not|has|matches|-webkit-any|-moz-any)$/.test(state)) sum += heaviest(within)
      else if (/^nth-(last-)?child$/.test(state)) sum += CLASS + heaviest(within.split(/\sof\s/)[1] ?? "")
      else if (state !== "where") sum += OLD.test(state) ? TAG : CLASS
      const last = PIECE.lastIndex
      PIECE.lastIndex = isCalled ? end + 1 : last
    }
  }
  return sum
}

/** What a selector asks of an element, or of one that this stands in. Without a tag, an id and a class it asks for nothing in particular. `by` tells how it hangs on the one before it, `>` or a space. */
export type Step = { by: string; tag: string | null; ids: string[]; classes: string[]; /** It is the tag that a component of Angular stands in. */ isHost: boolean }
const unescaped = (name: string) => name.replace(/\\(.)/g, "$1")
/** A selector piece by piece, from the outside in. States and attributes are left out: they only make it be about less. */
export function stepsOf(selector: string): Step[] {
  const steps: Step[] = []
  let [at, by] = [null as Step | null, ""]
  PIECE.lastIndex = 0
  for (let found = PIECE.exec(selector); found; found = PIECE.exec(selector)) {
    const { id, cls, attr, element, state, tag } = found.groups!
    const from = PIECE.lastIndex
    if (/^[\s>+~]$/.test(found[0])) {
      by = found[0].trim() || by || " "
      at = null
      continue
    }
    if (!at) steps.push((at = { by: steps.length ? by : "", tag: null, ids: [], classes: [], isHost: false }))
    by = ""
    if (id) at.ids.push(unescaped(id.slice(1)))
    else if (cls) at.classes.push(unescaped(cls.slice(1)))
    else if (tag) at.tag = tag.toLowerCase()
    else if (attr) PIECE.lastIndex = endOf(selector, from - 1) + 1
    else if (element || state) {
      if (state === "host") at.isHost = true
      if (selector[from] === "(") PIECE.lastIndex = endOf(selector, from) + 1
    }
  }
  return steps
}

/** A selector with the one it is nested in. */
export function nested(selector: string, parent: string): string {
  if (!parent) return selector
  const around = split(parent).length > 1 || /[\s>+~]/.test(parent) && /\S&/.test(selector) ? `:is(${parent})` : parent
  return split(selector).map((one) => (/&/.test(one) ? one.replaceAll("&", around) : `${around} ${one}`)).join(", ")
}

type AnyRule = CSSRule & { selectorText?: string; style?: CSSStyleDeclaration; cssRules?: CSSRuleList; conditionText?: string; name?: string; nameList?: readonly string[]; styleSheet?: CSSStyleSheet | null; layerName?: string | null; media?: MediaList }

/**
 * What a rule about nothing says, which the server puts at the end of what the page has of one file where nothing else tells which one it was. Without a name it stands behind some that nobody knows the file of.
 * The name of its class may have become any other one.
 */
const SIGN = "--tasweer-file"

/** All rules of the page that work on this screen, in the order that the page has them. */
export function rulesOn(doc: Document): PageRule[] {
  const win = doc.defaultView!
  const found: PageRule[] = []
  /** Layers go by the order in which they are named for the first time. */
  const layers = new Map<string, string[]>()
  const layerAt = (within: string, name: string) => {
    const path = [within, name].filter(Boolean).join(".")
    path.split(".").forEach((part, i, all) => {
      const above = all.slice(0, i).join(".")
      const known = layers.get(above) ?? []
      if (!known.includes(part)) layers.set(above, [...known, part])
    })
    return path
  }
  /** One without a layer, or right in a layer that has more of them inside, is stronger than those. */
  const placeOf = (path: string) => [...(path ? path.split(".").map((part, i, all) => layers.get(all.slice(0, i).join("."))!.indexOf(part)) : []), Infinity]
  let nameless = 0
  /** The first of those that nobody has said the file of. */
  let first = 0
  const paths = new Map<PageRule, string>()
  const read = (rules: CSSRuleList, file: string, parent: string, at: string[], layer: string) => {
    for (const rule of [...rules] as AnyRule[]) {
      const kind = rule.constructor.name
      const sign = rule.style?.length === 1 ? rule.style.getPropertyValue(SIGN).trim() : ""
      if (sign) {
        const name = decodeURI(sign.slice(1, -1))
        for (; first < found.length; first++) Object.assign(found[first], { file: name, isExact: Boolean(name) })
      } else if (kind === "CSSStyleRule" || kind === "CSSNestedDeclarations") {
        const selector = rule.selectorText === undefined ? parent : nested(rule.selectorText, parent)
        if (rule.style!.length) {
          const one: PageRule = { selector, each: split(selector).map((text) => ({ text, weight: weigh(text) })), style: rule.style!, file, at, layer: [], order: found.length }
          paths.set(one, layer)
          found.push(one)
        }
        if (rule.cssRules?.length) read(rule.cssRules, file, selector, at, layer)
      } else if (kind === "CSSMediaRule") win.matchMedia(rule.conditionText!).matches && read(rule.cssRules!, file, parent, [...at, `@media ${rule.conditionText}`], layer)
      else if (kind === "CSSSupportsRule") (win as unknown as { CSS: typeof CSS }).CSS.supports(rule.conditionText!) && read(rule.cssRules!, file, parent, [...at, `@supports ${rule.conditionText}`], layer)
      else if (kind === "CSSLayerStatementRule") rule.nameList!.forEach((name) => layerAt(layer, name))
      else if (kind === "CSSLayerBlockRule") read(rule.cssRules!, file, parent, at, layerAt(layer, rule.name || `(${nameless++})`))
      else if (kind === "CSSScopeRule") read(rule.cssRules!, file, parent, at, layer)
      else if (kind === "CSSImportRule" && rule.styleSheet && (!rule.media?.mediaText || win.matchMedia(rule.media.mediaText).matches)) {
        const within = rule.layerName === null || rule.layerName === undefined ? layer : layerAt(layer, rule.layerName || `(${nameless++})`)
        try {
          read(rule.styleSheet.cssRules, file, parent, at, within)
        } catch {} // It comes from another site.
      }
    }
  }
  for (const sheet of [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])]) {
    if (sheet.disabled || (sheet.media.mediaText && !win.matchMedia(sheet.media.mediaText).matches)) continue
    const from = sheet.ownerNode as Element | null
    first = found.length
    try {
      read(sheet.cssRules, from?.getAttribute?.("data-vite-dev-id") ?? sheet.href ?? "", "", [], "")
    } catch {} // It comes from another site.
  }
  for (const [rule, path] of paths) rule.layer = placeOf(path)
  return found
}

const SIDES = { top: ["block", "start"], right: ["inline", "end"], bottom: ["block", "end"], left: ["inline", "start"] }
const CORNERS = { "top-left": "start-start", "top-right": "start-end", "bottom-right": "end-end", "bottom-left": "end-start" }
/** Other names that say the same, the narrowest first. */
const ALSO: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(SIDES).flatMap(([side, [way, end]]) => [
    ...["padding", "margin"].map((box) => [`${box}-${side}`, [`${box}-${way}-${end}`, `${box}-${way}`, box]]),
    [side, [`inset-${way}-${end}`, `inset-${way}`, "inset"]],
    ...["width", "style", "color"].map((what) => [`border-${side}-${what}`, [`border-${way}-${end}-${what}`, `border-${way}-${what}`, `border-${what}`, `border-${side}`, `border-${way}-${end}`, `border-${way}`, "border"]]),
  ])),
  ...Object.fromEntries(Object.entries(CORNERS).map(([corner, logical]) => [`border-${corner}-radius`, [`border-${logical}-radius`, "border-radius"]])),
  ...Object.fromEntries(["font-size", "font-weight", "font-style", "font-family", "line-height"].map((name) => [name, ["font"]])),
  ...Object.fromEntries(["", "min-", "max-"].flatMap((limit) => [[`${limit}width`, [`${limit}inline-size`]], [`${limit}height`, [`${limit}block-size`]]])),
  "background-color": ["background"], "background-position": ["background"],
  "row-gap": ["gap"], "column-gap": ["gap"],
  "align-items": ["place-items"], "justify-content": ["place-content"], "align-self": ["place-self"],
  "flex-grow": ["flex"], "flex-shrink": ["flex"], "flex-basis": ["flex"], "flex-direction": ["flex-flow"], "flex-wrap": ["flex-flow"],
  "text-decoration-line": ["text-decoration"], "overflow-x": ["overflow"], "overflow-y": ["overflow"],
}
const BOX = ["top", "right", "bottom", "left"]
/** What one line says of several things at once, for the one that was asked about. */
function partOf(name: string, by: string, value: string): string {
  if (by === name || !/\s/.test(value) || !value.includes("var(")) return value
  const parts = split(value, " ")
  if (/^(padding|margin|inset|border-(width|style|color))$/.test(by)) {
    const side = BOX.findIndex((one) => name.split("-").includes(one))
    return parts.length > 4 ? value : (parts[side] ?? parts[side - 2] ?? parts[0])
  }
  // One of them alone, or the first and the last by the way that a text goes.
  if (/^(padding|margin|inset)-(inline|block)$/.test(by)) return parts[/right|bottom/.test(name) ? 1 : 0] ?? parts[0]
  if (/^border(-\w+)*$/.test(by) && parts.length === 3) return parts[["width", "style", "color"].findIndex((what) => name.endsWith(what))] ?? value
  return value
}
/** The line of a style that says `name`, `padding-left`, maybe together with others. */
export function saidIn(style: CSSStyleDeclaration, name: string) {
  for (const one of [name, ...(ALSO[name] ?? [])]) {
    const value = style.getPropertyValue(one).trim()
    if (value) return { name: one, value: partOf(name, one, value), important: style.getPropertyPriority(one) === "important" }
  }
  return null
}
/** What an element takes from the one around it when nobody says it about the element itself. */
export const INHERITED = new Set(["color", "font-size", "font-weight", "font-style", "font-family", "line-height", "letter-spacing", "text-align", "text-transform", "white-space", "word-spacing", "visibility", "cursor"])

/** What the browser says of some tags by itself, so that it does not come from the ones around them: a button has its own colour and size of text until somebody says something else. */
const ITSELF: [tag: string, names: RegExp][] = [
  ["button, input, select, textarea", /^(color|font-|line-height|letter-spacing|word-spacing|text-|cursor)/],
  ["h1, h2, h3, h4, h5, h6", /^font-(size|weight)$/], ["b, strong, th", /^font-weight$/], ["i, em, cite, dfn, address", /^font-style$/],
  ["code, kbd, samp, pre", /^font-(family|size)$/], ["small", /^font-size$/], ["pre, textarea", /^white-space$/], ["mark", /^color$/], ["a[href]", /^(color|cursor)$/],
]
export const saysItself = (dom: Element, name: string) => ITSELF.some(([tag, names]) => names.test(name) && dom.matches(tag))

/** Whether the styles of the page have a rule for each of these classes, by one of its names. */
export function hasRules(doc: Document, classes: string[][]): boolean {
  const rules = rulesOn(doc)
  // The name of one class may begin with that of another: "mt-2" and "mt-2.5".
  const says = (selector: string, name: string) => selector.split(`.${CSS.escape(name)}`).slice(1).some((rest) => !/^[\w\\-]/.test(rest))
  return classes.every((names) => rules.some(({ selector }) => names.some((name) => says(selector, name))))
}

/** What nobody does with the page while it is edited. */
const IDLE = /:(hover|active|focus|focus-visible|focus-within)(?![\w-])/g
const POSED: Record<string, RegExp> = { hover: /:hover(?![\w-])/g, active: /:(hover|active)(?![\w-])/g, focus: /:(focus|focus-visible|focus-within)(?![\w-])/g, "focus-visible": /:(focus|focus-visible|focus-within)(?![\w-])/g, disabled: /:disabled(?![\w-])/g }
/** The states of an element that its look can be read for as if it was in them. */
export const STATES = Object.keys(POSED)
/** The selector as if the element was in a state, or in none. */
export const posed = (selector: string, state: string) => (state ? selector.replace(POSED[state], ":where(*)") : selector).replace(IDLE, ":not(*)")

export const isStronger = (a: Said, b: Said) => {
  if (a.important !== b.important) return a.important
  if (!a.rule || !b.rule) return !a.rule
  const [one, other] = [a.rule.layer, b.rule.layer]
  const i = one.findIndex((place, i) => place !== other[i])
  // Among those that are important the first layer wins.
  if (i >= 0) return a.important ? one[i] < other[i] : one[i] > (other[i] ?? -1)
  return a.by.weight !== b.by.weight ? a.by.weight > b.by.weight : a.rule.order > b.rule.order
}

/** The names of the variables in a value, as they come. */
export const variablesIn = (value: string) => [...new Set([...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name))]

export type Cascade = ReturnType<typeof cascadeOn>
/** Reads the page as it is now. Once it has changed, it has to be read anew. */
export function cascadeOn(doc: Document) {
  const rules = rulesOn(doc)
  const known = new Map<string, Map<Element, [PageRule, Selector][]>>()
  const texts = new Map<string, string>()
  const isMet = (dom: Element, { text }: Selector, state: string) => {
    const key = `${state} ${text}`
    if (!texts.has(key)) texts.set(key, posed(text, state))
    try {
      return dom.matches(texts.get(key)!)
    } catch {
      return false // Parts of an element that only another browser has.
    }
  }
  /** Those that a state has any say in. */
  const lively = new Set(rules.filter(({ selector }) => /:(hover|active|focus|disabled)/.test(selector)))
  /** The rules that are about an element, each with the heaviest of its selectors that is. */
  const about = (dom: Element, state = ""): [PageRule, Selector][] => {
    if (!known.has(state)) known.set(state, new Map())
    const kept = known.get(state)!
    const meet = (some: Iterable<PageRule>) =>
      [...some].flatMap((rule) => {
        const [by] = rule.each.filter((one) => isMet(dom, one, state)).sort((a, b) => b.weight - a.weight)
        return by ? [[rule, by] as [PageRule, Selector]] : []
      })
    if (!kept.has(dom)) kept.set(dom, state ? [...about(dom).filter(([rule]) => !lively.has(rule)), ...meet(lively)] : meet(rules))
    return kept.get(dom)!
  }
  /** The line that wins about the element itself, also when that only sends on to the one around it. The rules in `but` are not asked. */
  const saidOn = (dom: Element, name: string, state = "", but: But = []): Said | null => {
    const own = "style" in dom && !but.includes(null) ? saidIn((dom as HTMLElement).style, name) : null
    let best: Said | null = own && { dom, rule: null, by: { text: "", weight: Infinity }, ...own }
    for (const [rule, by] of about(dom, state)) {
      const line = but.includes(rule) ? null : saidIn(rule.style, name)
      const one = line && { dom, rule, by, ...line }
      if (one && (!best || isStronger(one, best))) best = one
    }
    return best
  }
  /** The line that says `name`, `padding-left`, about an element in a state, or about the one that it has it from. */
  const said = (dom: Element, name: string, state = "", but: But = []): Said | null => {
    const isPassedOn = name.startsWith("--") || INHERITED.has(name)
    for (let at: Element | null = dom; at; at = at.parentElement) {
      const best = saidOn(at, name, state, but)
      const asks = best && (best.value === "inherit" || (isPassedOn && /^(unset|revert|revert-layer)$/.test(best.value)))
      if (best && !asks) return best
      if (!best && (!isPassedOn || saysItself(at, name))) return null
    }
    return null
  }
  /** What a line goes by: the variables in its value, then those in what they say, each with the line that says it. */
  const trail = (line: Said, state = ""): { name: string; said: Said | null }[] => {
    const found = new Map<string, Said | null>()
    let next: Said[] = [line]
    while (next.length)
      next = next.flatMap((one) =>
        variablesIn(one.value).flatMap((name) => {
          if (found.has(name)) return []
          const from = said(one.dom, name, state)
          found.set(name, from)
          return from ?? []
        })
      )
    return [...found].map(([name, said]) => ({ name, said }))
  }
  return { rules, about, saidOn, said, trail }
}
