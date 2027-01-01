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
  /** Those of its conditions that ask how wide the window is, also when they stand beside a whole sheet. */
  widths: string[]
  /** It only works in windows of another width than this one. */
  isOff?: boolean
  /** It only works in the dark, on paper, or where something else is not so now. */
  isElse?: boolean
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
export function endOf(text: string, from: number): number {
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
      if (selector[from] !== "(") continue
      const end = endOf(selector, from)
      // `:where(.card)` asks for the same as `.card`.
      PIECE.lastIndex = /^(where|is)$/.test(state) && split(selector.slice(from + 1, end)).length === 1 ? from + 1 : end + 1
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

/** A width of the window at which a look may change: there is one up to `to`, and another from `from` on. */
export type Turn = { to: number; from: number }
/** Windows from one width to another. Null where there is no end. */
export type Windows = { from: number | null; to: number | null }
type Limit = { by: string; n: number }
const LENGTH = String.raw`(-?[\d.]+)(px|r?em)`
/** What a condition asks of the width, in all the ways that it can be said: `(min-width: 48em)`, `(width <= 600px)`, `(400px < width < 900px)`. */
const ABOUT_WIDTH = new RegExp(String.raw`\(\s*(?:(min-|max-)?width\s*:\s*${LENGTH}|(?:${LENGTH}\s*([<>]=?)\s*)?width(?:\s*([<>]=?)\s*${LENGTH})?)\s*\)`, "gi")
export const hasWidth = (condition: string) => /\bwidth\b/i.test(condition)
function limitsIn([, side, plain, plainUnit, first, firstUnit, before, after, last, lastUnit]: (string | undefined)[]): Limit[] {
  // A browser counts sixteen pixels in each of them here, whatever the letters of the page are.
  const sized = (n: string, unit: string) => Number(n) * (unit.toLowerCase() === "px" ? 1 : 16)
  if (plain) return (side === "min-" ? [">="] : side === "max-" ? ["<="] : [">=", "<="]).map((by) => ({ by, n: sized(plain, plainUnit!) }))
  return [...(before ? [{ by: before.replace(/[<>]/, (sign) => (sign === "<" ? ">" : "<")), n: sized(first!, firstUnit!) }] : []), ...(after ? [{ by: after, n: sized(last!, lastUnit!) }] : [])]
}
/** Of the two numbers the one that people say: 1024 for `(max-width: 1024px)`, and 768 for `(max-width: 767px)`. */
export const roundOf = ({ to, from }: Turn) => (to % 2 ? from : to)
/** The widths at which a condition turns. */
export const turnsIn = (condition: string): Turn[] =>
  [...condition.matchAll(ABOUT_WIDTH)].flatMap((one) => limitsIn(one)).map(({ by, n }) => (/^(<=|>)$/.test(by) ? { to: n, from: Math.floor(n) + 1 } : { to: Math.ceil(n) - 1, from: n }))
/** The windows that a condition is about, where it asks for nothing else. Null for any other. */
export function windowsIn(condition: string): Windows | null {
  if (condition.replace(ABOUT_WIDTH, "").replace(/^\s*(@media\b)?|\b(only\s+)?screen\b|\band\b/g, "").trim()) return null
  const limits = [...condition.matchAll(ABOUT_WIDTH)].flatMap((one) => limitsIn(one))
  const [froms, tos] = [limits.flatMap(({ by, n }) => (by === ">=" ? n : by === ">" ? Math.floor(n) + 1 : [])), limits.flatMap(({ by, n }) => (by === "<=" ? n : by === "<" ? Math.ceil(n) - 1 : []))]
  return limits.length ? { from: froms.length ? Math.max(...froms) : null, to: tos.length ? Math.min(...tos) : null } : null
}
const isWithin = (width: number, { by, n }: Limit) => (by === "<" ? width < n : by === "<=" ? width <= n : by === ">" ? width > n : width >= n)
/** Whether a condition is met in a window of such a width that is the same as this one in all the rest. */
const isMetAt = (win: Window, condition: string, width: number) => win.matchMedia(condition.replace(ABOUT_WIDTH, (...one) => `(min-width: ${limitsIn(one).every((limit) => isWithin(width, limit)) ? 0 : 1_000_000}px)`)).matches

type AnyRule = CSSRule & { selectorText?: string; style?: CSSStyleDeclaration; cssRules?: CSSRuleList; conditionText?: string; name?: string; nameList?: readonly string[]; styleSheet?: CSSStyleSheet | null; layerName?: string | null; media?: MediaList }

/**
 * What a rule about nothing says, which the server puts at the end of what the page has of one file where nothing else tells which one it was. Without a name it stands behind some that nobody knows the file of.
 * The name of its class may have become any other one.
 */
const SIGN = "--tasweer-file"

/** The rules of the page that work on this screen, in the order that the page has them. */
export const rulesOn = (doc: Document) => allOn(doc).filter(({ isOff, isElse }) => !isOff && !isElse)
/** The same together with those that would work if the window was wider or narrower. */
function allOn(doc: Document): PageRule[] {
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
  type Around = { parent: string; at: string[]; layer: string; widths: string[]; isOff: boolean; isElse: boolean }
  /** What stands in a condition. The width of the window may keep it from being met, or something else. */
  const under = (condition: string, around: Around): Around => {
    const [isMet, isWide] = [win.matchMedia(condition).matches, hasWidth(condition)]
    return { ...around, widths: isWide ? [...around.widths, condition] : around.widths, isOff: around.isOff || (isWide && !isMet), isElse: around.isElse || (!isWide && !isMet) }
  }
  const read = (rules: CSSRuleList, file: string, around: Around) => {
    const { parent, at, layer, widths, isOff, isElse } = around
    for (const rule of [...rules] as AnyRule[]) {
      const kind = rule.constructor.name
      // `all: unset` has an answer to this as well, but not between quotes.
      const [, , sign] = (rule.style?.length === 1 && rule.style.getPropertyValue(SIGN).trim().match(/^(["'])(.*)\1$/)) || []
      if (sign !== undefined) {
        const name = decodeURI(sign)
        for (; first < found.length; first++) Object.assign(found[first], { file: name, isExact: Boolean(name) })
      } else if (kind === "CSSStyleRule" || kind === "CSSNestedDeclarations") {
        const selector = rule.selectorText === undefined ? parent : nested(rule.selectorText, parent)
        if (rule.style!.length) {
          const one: PageRule = { selector, each: split(selector).map((text) => ({ text, weight: weigh(text) })), style: rule.style!, file, at, widths, ...(isOff && { isOff }), ...(isElse && { isElse }), layer: [], order: found.length }
          paths.set(one, layer)
          found.push(one)
        }
        if (rule.cssRules?.length) read(rule.cssRules, file, { ...around, parent: selector })
      } else if (kind === "CSSMediaRule") {
        read(rule.cssRules!, file, { ...under(rule.conditionText!, around), at: [...at, `@media ${rule.conditionText}`] })
      } else if (kind === "CSSSupportsRule") (win as unknown as { CSS: typeof CSS }).CSS.supports(rule.conditionText!) && read(rule.cssRules!, file, { ...around, at: [...at, `@supports ${rule.conditionText}`] })
      // A layer that only another window has is not there yet, and does not come before others.
      else if ((isOff || isElse) && /^CSS(Layer|Import)/.test(kind)) continue
      else if (kind === "CSSLayerStatementRule") rule.nameList!.forEach((name) => layerAt(layer, name))
      else if (kind === "CSSLayerBlockRule") read(rule.cssRules!, file, { ...around, layer: layerAt(layer, rule.name || `(${nameless++})`) })
      else if (kind === "CSSScopeRule") read(rule.cssRules!, file, around)
      else if (kind === "CSSImportRule" && rule.styleSheet) {
        const within = rule.media?.mediaText ? under(rule.media.mediaText, around) : around
        if ((within.isOff || within.isElse) && typeof rule.layerName === "string") continue
        const layered = rule.layerName === null || rule.layerName === undefined ? layer : layerAt(layer, rule.layerName || `(${nameless++})`)
        try {
          read(rule.styleSheet.cssRules, file, { ...within, layer: layered })
        } catch {} // It comes from another site.
      }
    }
  }
  for (const sheet of [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])]) {
    const top: Around = { parent: "", at: [], layer: "", widths: [], isOff: false, isElse: false }
    if (sheet.disabled) continue
    const around = sheet.media.mediaText ? under(sheet.media.mediaText, top) : top
    const from = sheet.ownerNode as Element | null
    first = found.length
    try {
      read(sheet.cssRules, from?.getAttribute?.("data-vite-dev-id") ?? sheet.href ?? "", around)
    } catch {} // It comes from another site.
  }
  for (const [rule, path] of paths) rule.layer = placeOf(path)
  return found
}

/** Other names that say the same of a side, the narrowest first. Lines of a text begin on the left, or on the right. */
const flowing = (left: string, right: string): Record<string, string[]> => ({
  ...Object.fromEntries(Object.entries({ top: ["block", "start"], [right]: ["inline", "end"], bottom: ["block", "end"], [left]: ["inline", "start"] }).flatMap(([side, [way, end]]) => [
    ...["padding", "margin"].map((box) => [`${box}-${side}`, [`${box}-${way}-${end}`, `${box}-${way}`, box]]),
    [side, [`inset-${way}-${end}`, `inset-${way}`, "inset"]],
    ...["width", "style", "color"].map((what) => [`border-${side}-${what}`, [`border-${way}-${end}-${what}`, `border-${way}-${what}`, `border-${what}`, `border-${side}`, `border-${way}-${end}`, `border-${way}`, "border"]]),
  ])),
  ...Object.fromEntries([[`top-${left}`, "start-start"], [`top-${right}`, "start-end"], [`bottom-${right}`, "end-end"], [`bottom-${left}`, "end-start"]].map(([corner, logical]) => [`border-${corner}-radius`, [`border-${logical}-radius`, "border-radius"]])),
})
const TURNED = flowing("right", "left")
/** The same for all the rest. */
const ALSO: Record<string, string[]> = {
  ...flowing("left", "right"),
  ...Object.fromEntries(["font-size", "font-weight", "font-style", "font-family", "line-height"].map((name) => [name, ["font"]])),
  ...Object.fromEntries(["", "min-", "max-"].flatMap((limit) => [[`${limit}width`, [`${limit}inline-size`]], [`${limit}height`, [`${limit}block-size`]]])),
  "background-color": ["background"], "background-image": ["background"], "background-position": ["background"],
  "row-gap": ["gap"], "column-gap": ["gap"],
  "align-items": ["place-items"], "justify-content": ["place-content"], "align-self": ["place-self"],
  "flex-grow": ["flex"], "flex-shrink": ["flex"], "flex-basis": ["flex"], "flex-direction": ["flex-flow"], "flex-wrap": ["flex-flow"],
  "text-decoration-line": ["text-decoration"], "overflow-x": ["overflow"], "overflow-y": ["overflow"],
}
const BOX = ["top", "right", "bottom", "left"]
/** What one line says of several things at once, for the one that was asked about. */
function partOf(name: string, by: string, value: string, isTurned: boolean): string {
  if (by === name || !/\s/.test(value) || !value.includes("var(")) return value
  const parts = split(value, " ")
  if (/^(padding|margin|inset|border-(width|style|color))$/.test(by)) {
    const side = BOX.findIndex((one) => name.split("-").includes(one))
    return parts.length > 4 ? value : (parts[side] ?? parts[side - 2] ?? parts[0])
  }
  // One of them alone, or the first and the last by the way that a text goes.
  if (/^(padding|margin|inset)-(inline|block)$/.test(by)) return parts[(isTurned ? /left|bottom/ : /right|bottom/).test(name) ? 1 : 0] ?? parts[0]
  if (/^border(-\w+)*$/.test(by) && parts.length === 3) return parts[["width", "style", "color"].findIndex((what) => name.endsWith(what))] ?? value
  return value
}
/** Whether these lines are about the left or the right of something whose text goes from the right to the left. */
export const isTurned = (dom: Element, names: string[]) => names.some((name) => /(^|-)(left|right)(-|$)/.test(name)) && dom.ownerDocument.defaultView?.getComputedStyle(dom).direction === "rtl"
/** The line of a style that says `name` of an element, `padding-left`, maybe together with others. */
export function saidIn(style: CSSStyleDeclaration, name: string, dom: Element) {
  const turned = isTurned(dom, [name])
  for (const one of [name, ...((turned && TURNED[name]) || ALSO[name] || [])]) {
    const value = style.getPropertyValue(one).trim()
    if (value) return { name: one, value: partOf(name, one, value, turned), important: style.getPropertyPriority(one) === "important" }
  }
  return null
}
/** What an element takes from the one around it when nobody says it about the element itself. */
export const INHERITED = new Set(["color", "font-size", "font-weight", "font-style", "font-family", "line-height", "letter-spacing", "text-align", "text-transform", "white-space", "word-spacing", "visibility", "cursor", "direction"])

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

/** The word around everything that turns on a theme, `.dark ` or `[data-theme="light"] `. */
const THEMED = /^[\w:(]*[.[][^\s>]*(?:dark|light|night|theme)[^\s>]*\s*(?:>\s*|\s)(?=\S)/i
/** The names of the variables in a value, as they come. */
export const variablesIn = (value: string) => [...new Set([...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name))]

export type Cascade = ReturnType<typeof cascadeOn>
/** Reads the page as it is now. Once it has changed, it has to be read anew. */
export function cascadeOn(doc: Document) {
  const win = doc.defaultView!
  const every = allOn(doc)
  const [all, others] = [every.filter(({ isElse }) => !isElse), every.filter(({ isElse }) => isElse)]
  const [rules, off] = [all.filter(({ isOff }) => !isOff), all.filter(({ isOff }) => isOff)]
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
  const met = (some: Iterable<PageRule>, dom: Element, state: string) =>
    [...some].flatMap((rule) => {
      const [by] = rule.each.filter((one) => isMet(dom, one, state)).sort((a, b) => b.weight - a.weight)
      return by ? [[rule, by] as [PageRule, Selector]] : []
    })
  const kept = (key: string, dom: Element, find: () => [PageRule, Selector][]) => {
    if (!known.has(key)) known.set(key, new Map())
    if (!known.get(key)!.has(dom)) known.get(key)!.set(dom, find())
    return known.get(key)!.get(dom)!
  }
  /** The rules that are about an element, each with the heaviest of its selectors that is. */
  const about = (dom: Element, state = ""): [PageRule, Selector][] => kept(state, dom, () => (state ? [...about(dom).filter(([rule]) => !lively.has(rule)), ...met(lively, dom, state)] : met(rules, dom, state)))
  const holds = new Map<string, boolean>()
  /** Whether a rule works in a window of some width. */
  const isOnAt = ({ widths }: PageRule, width: number) =>
    widths.every((condition) => {
      const key = `${width} ${condition}`
      if (!holds.has(key)) holds.set(key, isMetAt(win, condition, width))
      return holds.get(key)!
    })
  /** The same with those that are about it in windows of any other width. */
  const aboutAnywhere = (dom: Element, state = "") => [...about(dom, state), ...kept(`off ${state}`, dom, () => met(off, dom, state))]
  /** The widths at which the rules about an element come and go. */
  const turnsOf = (dom: Element, state = "") => aboutAnywhere(dom, state).flatMap(([{ widths }]) => widths.flatMap(turnsIn))
  /** The line that wins about the element itself, also when that only sends on to the one around it. The rules in `but` are not asked, and with `width` it is the one that wins in such a window. */
  const saidOn = (dom: Element, name: string, state = "", but: But = [], width?: number): Said | null => {
    const own = "style" in dom && !but.includes(null) ? saidIn((dom as HTMLElement).style, name, dom) : null
    let best: Said | null = own && { dom, rule: null, by: { text: "", weight: Infinity }, ...own }
    for (const [rule, by] of width === undefined ? about(dom, state) : aboutAnywhere(dom, state).filter(([rule]) => isOnAt(rule, width))) {
      const line = but.includes(rule) ? null : saidIn(rule.style, name, dom)
      const one = line && { dom, rule, by, ...line }
      if (one && (!best || isStronger(one, best))) best = one
    }
    return best
  }
  /** What a theme says that the site turns on by a word around everything, `.dark .card`, and the selector without that word. */
  const themed = rules.flatMap((rule) => rule.each.flatMap((by) => {
    const [when] = by.text.match(THEMED) ?? []
    return when ? [{ rule, by, when, rest: { ...by, text: by.text.slice(when.length) } }] : []
  }))
  /** The lines that win in another theme, on paper, or where something else is not so now that is no matter of the width. */
  const saidElse = (dom: Element, name: string): Said[] => {
    const best = new Map<string, Said>()
    const there = themed.filter(({ by, rest }) => !isMet(dom, by, "") && isMet(dom, rest, ""))
    for (const { rule, by, when } of [...met(others, dom, "").map(([rule, by]) => ({ rule, by, when: rule.at.join() })), ...there]) {
      const line = saidIn(rule.style, name, dom)
      const one = line && { dom, rule, by, ...line }
      if (one && (!best.has(when) || isStronger(one, best.get(when)!))) best.set(when, one)
    }
    return [...best.values()]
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
  return { rules, all, /** With those that have nothing to say as long as it is light, and no paper. */ every, about, saidOn, saidElse, said, trail, isOnAt, turnsOf }
}
