// The look of a block in lines of CSS, for sites where no classes stand for it: read from one block, and what another one lacks to look the same.
import { INHERITED, saysItself, split, variablesIn, type Cascade, type Said } from "@/lib/cascade"
import { isClear } from "@/lib/colors"
import { hexIn, linesOf, WHENS } from "@/lib/pieces"
import { lookOf } from "@/lib/tree"
import { isForState, SENDS } from "@/lib/written"

/** `value` is what the code says there. Where it says nothing of the block itself, that is about what is around it, or how the line comes out. With `isUsual` the browser has such a line for this tag. `paint` is the name that an app has for the colour. */
type Line = { isSaid: boolean; value: string; seen: string; isUsual?: true; paint?: string }
export type Lines = {
  /** How it lays out what is in it. */
  box: string | null
  /** Whether it has letters, or only their colour as a drawing does, or nothing of them as a picture. */
  letters: "all" | "colour" | "none"
  rest: Record<string, Line>
  /** What is said for a state, by the name of that and of the line. */
  states: Record<string, Record<string, string>>
  /** What the variables stand for that all of this goes by. */
  vars: Record<string, string>
}
/** One thing to say of a block. `isGone` where it is the same once nothing is said of it. `paint` is the name of a colour that can be said there. */
export type Given = { state: string; name: string; value: string; isGone: boolean; paint?: string }

/** The words for how a block lays out what is in it, which classes would have. */
export const LAID: Record<string, string> = { flex: "flex", "inline-flex": "flex", grid: "grid", "inline-grid": "grid" }
/** How a picture or a gradient lies behind it. */
const BACK = ["background-image", "background-size", "background-position", "background-repeat", "background-clip"]
/** Lines that go with a property, and that it has no words for. */
const ALONG: Record<string, string[]> = { font: ["font-family"], color: ["-webkit-text-fill-color"], bg: BACK, shadow: ["text-shadow"], opacity: ["filter", "backdrop-filter"] }
/** Those that are told side by side, as few of them as it takes. Where the block stands is no part of its look, nor how large it is. */
const EVEN = ["p", "px", "py", "pt", "pr", "pb", "pl", "borderWidth", "borderT", "borderR", "borderB", "borderL", "gap", "gapY", "gapX"]
/** How the blocks in it stand. It only suits a box of the same kind. */
const WITHIN = ["direction", "wrap", "items", "justify", "cols", "gap", "gapY", "gapX"]
const TEXT = ["font", "fontSize", "weight", "italic", "leading", "tracking", "align", "letters", "line"]
const LOOK = [...TEXT, "color", "bg", "borderStyle", "borderColor", "radius", "shadow", "opacity", "overflow", "fit"]
const namesOf = (property: string) => [...linesOf(property).map(([, name]) => name), ...(ALONG[property] ?? [])]
const INSIDE = [...new Set(WITHIN.flatMap(namesOf))]
const [LETTERS, COLOUR] = [new Set(TEXT.flatMap(namesOf)), new Set(namesOf("color"))]
const NAMES = [...new Set([...EVEN, ...LOOK].flatMap(namesOf))].filter((name) => !INSIDE.includes(name))

/** What a line is after `border: 1px solid` or `background: none`, which say nothing of it by its name. */
const START: Record<string, string> = { "background-color": "transparent", "background-image": "none" }
const COLOURED = /^border-\w+-color$|^-webkit-text-fill-color$/
const isAlike = (one: string, other: string) => one === other || (isClear(one) && isClear(other))

/** A line that a block has from what is around it. The variables in it are those of the place that says it, and here they may stand for something else. */
export function isMeantHere(line: Said, dom: Element): boolean {
  if (line.dom === dom) return true
  const [there, here] = [lookOf(line.dom), lookOf(dom)]
  return variablesIn(line.value).every((name) => there.getPropertyValue(name).trim() === here.getPropertyValue(name).trim())
}

/** The look of a block as it stands on the page. */
export function linesOn({ said, saidOn }: Pick<Cascade, "said" | "saidOn">, dom: Element): Lines {
  const style = lookOf(dom)
  const box = LAID[style.display] ?? null
  const vars: Lines["vars"] = {}
  const note = (value: string) => {
    for (const name of variablesIn(value)) vars[name] = style.getPropertyValue(name).trim()
    return value
  }
  const lineOn = (name: string, state = "") => {
    const line = saidOn(dom, name, state) ?? (BACK.includes(name) ? saidOn(dom, "background", state) : null)
    return line && !SENDS.test(line.value) && (!state || isForState(line, state)) ? line : null
  }
  /** What one name of several says that stand behind one word, `background: var(--glow)` or `font: 18px/1.4 var(--sans)`. Null where the browser alone can tell. */
  const partOf = (name: string, { name: by, value }: { name: string; value: string }) => {
    if (value === "initial") return START[name] ?? (COLOURED.test(name) ? "currentcolor" : null)
    if (by === "font") return name === "font-family" ? (value.match(/(?:^|\s)[\d.]+(?:[a-z]+|%)(?:\/\S+)?\s+(.+)$/)?.[1] ?? null) : null
    if (by !== "background" || !variablesIn(value).length) return value
    // One variable may stand for a colour or for a picture.
    const [plain] = /^var\([^()]+\)$/.test(value) ? variablesIn(value).map((one) => style.getPropertyValue(one).trim()) : [value]
    const isPicture = /^([\w-]+-gradient|url)\(/.test(plain)
    return split(value, " ").length === 1 && name === (isPicture ? "background-image" : "background-color") ? value : null
  }
  const names = [...NAMES, ...(box ? INSIDE : [])]
  const rest = Object.fromEntries(
    names.map((name): [string, Line] => {
      const own = lineOn(name)
      const from = own ?? said(dom, name)
      const text = from && isMeantHere(from, dom) ? partOf(name, from) : null
      // The browser has turned the columns into pixels.
      const seen = name === "grid-template-columns" ? (text ?? "none") : style.getPropertyValue(name)
      return [name, { isSaid: own !== null, value: text ? note(text) : COLOURED.test(name) ? "currentcolor" : seen, seen, ...(saysItself(dom, name) && { isUsual: true }) }]
    })
  )
  const states = WHENS.map((state) => {
    const lines = names.flatMap((name): [string, string][] => {
      const line = lineOn(name, state)
      const text = line && partOf(name, line)
      return text ? [[name, note(text)]] : []
    })
    return [state, Object.fromEntries(lines)] as const
  })
  const letters = /^(img|video|canvas|iframe|picture|object|embed)$/.test(dom.localName) ? "none" : dom.localName === "svg" ? "colour" : "all"
  return { box, letters, rest, states: Object.fromEntries(states), vars }
}

const sizeOf = ({ rest }: Lines) => Number.parseFloat(rest["font-size"].seen)
const isNear = (one: number, other: number) => Math.abs(one - other) < 0.01
type There = {
  /** Whether a variable stands for this at the block that gets the look. */
  stands(name: string, value: string): boolean
  /** Others get the same lines with it, and their letters may be of another size. */
  isShared: boolean
  /** Only what is about this block alone says it: without that nothing is said of it. */
  isAlone(name: string, state: string): boolean
  /** Whether lines come out like this once nothing is said of them. The browser has some of its own for a button or a list. */
  comesAs(lines: Record<string, string>): boolean
  /** The colours that it can have by their names. One that looks the same now may be another one in the next theme. */
  paints?: Set<string>
}
/** All that has to be said of a block for it to look like the one that a look was taken from. */
export function linesTo(from: Lines, to: Lines, { stands, isShared, isAlone, comesAs, paints }: There): Given[] {
  /** What letters look like is nothing to do with a picture, whichever of the two that is. */
  const isOfLetters = (name: string) => (LETTERS.has(name) && (from.letters !== "all" || to.letters !== "all")) || (COLOUR.has(name) && (from.letters === "none" || to.letters === "none"))
  const isAsked = (name: string) => !isOfLetters(name) && (from.rest[name].isSaid || to.rest[name].isSaid)
  // Once it has the same look, its letters are as large as there, unless that comes from what is around them.
  const isAsLarge = isAsked("font-size") || isNear(sizeOf(from), sizeOf(to))
  const size = isAsLarge ? sizeOf(from) : sizeOf(to)
  const isCurrent = ({ value }: Line) => /^currentcolor$/i.test(value)
  const comesTo = (line: Line, name: string, of: Lines) => {
    // An edge that names no colour has that of the letters, and those may get another one with this.
    if (isCurrent(line)) return (isAsked("color") ? from : of).rest.color.seen
    const { value, seen } = line
    const [, count, unit] = value.match(/^(-?[\d.]+)(em)?$/) ?? []
    // Where the letters are of another size, those lines of the first one are said in pixels.
    const isBySize = count !== undefined && (unit ? of === to && name !== "font-size" : name === "line-height")
    return isBySize ? Number(count) * size : /^-?[\d.]+px$/.test(seen) ? Number.parseFloat(seen) : seen
  }
  const isEqual = (one: number | string, other: number | string) => (typeof one === "number" && typeof other === "number" ? isNear(one, other) : one === other)
  /** What goes by the colour of the letters in the same words may still come out in another colour, and is no other look. */
  const isSame = (his: Line, its: Line, name: string) => (isCurrent(his) && isCurrent(its)) || (his.value === its.value && /\bcurrentcolor\b/i.test(his.value)) || isEqual(comesTo(his, name, from), comesTo(its, name, to))
  /** Whether the words mean the same at the other block. */
  const isThere = (value: string, name: string) => {
    if (variablesIn(value).some((one) => !from.vars[one] || !stands(one, from.vars[one]))) return false
    if (/\bcurrentcolor\b/i.test(value) && isOfLetters("color")) return false
    const plain = value.replace(/var\(\s*(--[\w-]+)[^()]*\)/g, (_, one) => from.vars[one])
    if (/\d(ch|ex|ic|cap|lh|cq\w+)\b/.test(plain)) return false
    if (/(^|[^\w.])-?[\d.]+em\b/.test(plain)) return name !== "font-size" && isAsLarge && !isShared
    return !/%/.test(plain) || !/^(font-size|padding)/.test(name)
  }
  const told = ({ value, seen }: Line, name: string) => (value !== seen && isThere(value, name) ? value : isClear(seen) ? "transparent" : (hexIn(seen) ?? seen))

  const [hisBack, itsBack] = [from, to].map(({ rest }) => rest["background-image"].seen)
  const hasEdge = ({ rest }: Lines, side: string) => Number.parseFloat(rest[`border-${side}-width`].seen) > 0
  /** A photo is no look that others could have, and stays where it is. The colour of an edge is nothing without the edge. */
  const isLeft = (name: string) => {
    if (BACK.includes(name)) return /url\(/.test(hisBack + itsBack) || (hisBack === "none" && !/image|clip/.test(name))
    const [, side] = name.match(/^border-(top|right|bottom|left)-(style|color)$/) ?? []
    return side !== undefined && !hasEdge(from, side)
  }
  /** An edge goes with all that is said of it, or it is as good as none: a style alone draws one, too. */
  const withoutEdge = (side: string): Given[] => {
    const all = Object.entries({ width: "0px", style: "none", color: "currentcolor" }).map(([what, value]) => ({ state: "", name: `border-${side}-${what}`, value }))
    const said = all.filter(({ name }) => to.rest[name].isSaid)
    return said.every(({ name }) => isAlone(name, "")) && comesAs({ [`border-${side}-style`]: "none" }) ? said.map((one) => ({ ...one, isGone: true })) : [{ ...all[0], isGone: false }]
  }
  /** It is enough to say nothing any more. What letters have from around them is left to that, unless one of the two tags has its own. */
  const isLeftOut = (his: Line, its: Line, name: string) => !his.isSaid && isAlone(name, "") && ((INHERITED.has(name) && !his.isUsual && !its.isUsual) || comesAs({ [name]: his.seen }))
  const names = Object.keys(from.rest).filter((name) => name in to.rest && !isLeft(name) && !isOfLetters(name) && (!INSIDE.includes(name) || from.box === to.box))
  const rest = names.flatMap((name): Given[] => {
    const [his, its] = [from.rest[name], to.rest[name]]
    const paint = his.paint !== undefined && paints?.has(his.paint) ? his.paint : undefined
    if (!isAsked(name) || (isSame(his, its, name) && (paint === undefined || paint === its.paint))) return []
    const [, side] = name.match(/^border-(top|right|bottom|left)-width$/) ?? []
    if (side && !hasEdge(from, side)) return withoutEdge(side)
    return [{ state: "", name, value: told(his, name), isGone: isLeftOut(his, its, name), ...(paint !== undefined && { paint }) }]
  })
  const states = WHENS.flatMap((state) =>
    names.flatMap((name): Given[] => {
      const [his, its] = [from.states[state][name], to.states[state][name]]
      /** Said once more, it is no other look. */
      const isAsAtRest = (text: string) => [from.rest[name].value, from.rest[name].seen].some((one) => isAlike(one, text))
      if (his !== undefined && !isAsAtRest(his)) return his !== its && isThere(his, name) ? [{ state, name, value: hexIn(his) ?? his, isGone: false }] : []
      // What only this one does under the mouse is not to happen any more.
      return its === undefined || isAsAtRest(its) ? [] : [{ state, name, value: told(from.rest[name], name), isGone: isAlone(name, state) }]
    })
  )
  return [...rest, ...states]
}

/** Lines by the property that they belong to, `hover/px`, the way that people would say it. */
export function gathered(given: Given[]): { state: string; property: string; lines: Given[] }[] {
  return ["", ...WHENS].flatMap((state) => {
    const left = new Map(given.flatMap((one) => (one.state === state ? [[one.name, one] as const] : [])))
    return [...EVEN, ...WITHIN, ...LOOK].flatMap((property) => {
      const names = namesOf(property)
      const lines = names.flatMap((name) => left.get(name) ?? [])
      const isOne = lines.length === names.length && new Set(lines.map(({ value, isGone }) => `${isGone} ${value}`)).size === 1
      if (!lines.length || (EVEN.includes(property) && !isOne)) return []
      for (const { name } of lines) left.delete(name)
      return [{ state, property, lines }]
    })
  })
}
