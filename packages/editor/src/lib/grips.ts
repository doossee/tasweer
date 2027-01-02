// What can be pulled with the mouse right on the selected block: the room inside and outside of it, the gaps between its blocks, its corners and its size.
import { changeClasses, isShare } from "tasweer/classes"

import type { Changes, Theme, Units } from "@/lib/api"
import { painted } from "@/lib/corners"
import { widgetsAt } from "@/lib/flutter"
import type { Look } from "@/lib/preview"
import { acting, chainTo, conditionFor, given, PROPERTIES, severalOf, stepBy, stepFor, stepsOf, themeFor, unitIn, type Step } from "@/lib/properties"
import { ALL, sideChanges, type Box, type Side } from "@/lib/sides"
import { lookOf, type Rect } from "@/lib/tree"

export type Point = { x: number; y: number }
type Way = "x" | "y"
/** What the keys ask for while something is pulled: the side across too, all sides, or a size that the design system does not have. */
export type Wish = { both: boolean; all: boolean; exact: boolean }
/** A look that goes on what the block holds, and not on the block itself. */
export type Within = (dom: Element) => Element[]

/** What has come of pulling so far. */
export type Pulled = {
  name: string
  look: Look
  /** Grips that change with this one. */
  kin: string[]
  /** What it does to the classes, whatever they are by then. */
  changes(classes: string): Changes
}

export type Grip = {
  key: string
  kind: "room" | "gap" | "corner" | "edge"
  way: Way | "both"
  label: string
  /** What it is now. */
  name: string
  at: Point
  /** The part of the page that it is about. */
  area: Rect
  /** The other grips that show the same size. */
  kin: string[]
  /** There is no room to see yet, so it comes up only by the pointer. */
  faint: boolean
  within?: Within
  /** The hand has taken it. From then on it is told how far the hand has gone. */
  take(): (by: Point, wish: Wish) => Pulled
}

/** The block, and all that decides what can be done with it. */
export type Subject = {
  dom: HTMLElement
  classes: string
  /** What new sizes are counted in here, when that is not pixels. */
  units?: Units
  theme: Theme
  /** Width of the screen that it is changed on. */
  width: number
  /** Pixels of the canvas in one pixel of the page. */
  shown: number
  /** Sides whose room something in the block keeps by itself. */
  taken?: string[]
  /** The empty boxes that keep its blocks apart, one for each of the gaps that its class says. */
  boxes?: (string | null)[]
  /** Whether a property of this block is changed here at all. */
  can(property: string): boolean
}

const SIDE = { t: "Top", r: "Right", b: "Bottom", l: "Left" } as const
const WAY = { t: "y", r: "x", b: "y", l: "x" } as const
const EDGE = { t: "top", r: "right", b: "bottom", l: "left" } as const
const ACROSS = { t: "b", r: "l", b: "t", l: "r" } as const
/** Away from the middle of the block. */
const OUT = { t: -1, r: 1, b: 1, l: -1 } as const
const MEDIA = /^(img|video|canvas|iframe|svg)$/
/** More blocks than this are not looked at one by one. */
const MANY = 60

const number = (value: string) => Number.parseFloat(value) || 0
const px = (n: number) => `${n}px`
const name = (n: number) => String(Math.round(n))
/** A size of the page in the words of the panel. */
const nameIn = (n: number, { steps, one }: { steps: Theme; one: number }) => (isShare(steps.unit ?? "") ? `${Math.round((n / one) * 10) / 10}%` : name(n / one))
const rectOf = (dom: Element): Rect => {
  const { left, top, right, bottom } = dom.getBoundingClientRect()
  return { left, top, right, bottom }
}
const middle = (r: Rect): Point => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 })
/** The middle of what can be seen of it. */
const middleIn = (r: Rect, page: Rect) => middle({ left: Math.max(r.left, page.left), top: Math.max(r.top, page.top), right: Math.min(r.right, page.right), bottom: Math.min(r.bottom, page.bottom) })
const pageOf = (dom: Element): Rect => ({ left: 0, top: 0, right: dom.ownerDocument.documentElement.clientWidth, bottom: dom.ownerDocument.documentElement.clientHeight })

/** The step of the design system that is the closest to a size, or that very size when it is asked for. */
export function stepAt(property: string, size: number, theme: Theme, exact = false): Step {
  const own = stepsOf(property, theme).flatMap((s) => s.px ?? [])
  // A hair is for lines, and nobody means it by hand.
  const list = property === "radius" || property === "maxW" || isShare(theme.unit ?? "") ? own : Object.values(theme.spacing).filter((n): n is number => typeof n === "number" && n !== 1)
  const near = exact || !list.length ? Math.round(size) : list.reduce((best, n) => (Math.abs(n - size) < Math.abs(best - size) ? n : best))
  return stepFor(property, String(Math.max(0, near)), theme)!
}

/** Far from its steps a design system counts in rows of this, and what is larger than BIG is never meant closer than that. */
const ROW = 8
const BIG = 256
/** A width or a height: the steps end where blocks only begin. */
export function sizeAt(property: string, size: number, theme: Theme, exact = false): Step {
  const row = theme.any && size < BIG ? Number(theme.spacing["1"]) : ROW
  const most = Math.max(0, ...Object.values(theme.spacing).filter((n) => typeof n === "number"))
  if (property === "maxW" || isShare(theme.unit ?? "") || exact || (!theme.any && size < most)) return stepAt(property, size, theme, exact)
  return stepFor(property, String(Math.max(0, Math.round(size / row) * row)), theme)!
}

const NUDGE = 10
/** What changes on the page when some blocks look another way. It is measured, and never seen. */
function tried<T>(doms: Element[], look: Look, read: () => T): T {
  const all = doms.filter((dom): dom is HTMLElement => "style" in dom)
  const was = all.map((dom) => dom.getAttribute("style"))
  for (const dom of all) Object.assign(dom.style, look, { transition: "none" })
  const seen = read()
  // On its way back it would move for as long as its transition takes.
  all.forEach((dom, i) => dom.setAttribute("style", `${was[i] ?? ""};transition:none`))
  read()
  all.forEach((dom, i) => (was[i] === null ? dom.removeAttribute("style") : dom.setAttribute("style", was[i])))
  return seen
}
/** Which way the hand makes a strip wider: the way that the middle of the strip goes by itself. A middle that stays says nothing. */
function signOf(doms: Element[], look: Look, read: () => number, usual: 1 | -1) {
  const along = tried(doms, look, read) - read()
  return Math.abs(along) < NUDGE * 0.45 ? usual : Math.sign(along)
}

/** The steps that a property of this block goes by, and how many pixels of the page one of its sizes is. */
function countedBy({ dom, classes, units, theme, width }: Subject, property: string, chain = chainTo(property)) {
  const own = themeFor(theme, property, acting(classes, chain, width, theme)?.util, { units, classes })
  return { steps: own, one: unitIn(own, lookOf(dom)) }
}

/** Writes one step for a property, for the screens that the change is meant for. */
const written = (classes: string, property: string, chain: string[], util: string, { theme, width }: Subject): Changes => {
  const condition = conditionFor(classes, chain, width, theme)
  return { [`${condition}/${property}`]: condition ? `${condition}:${util}` : util }
}

const nameOfSide = (box: Box, side: Side) => `${box === "p" ? "padding" : "margin"}${SIDE[side]}`
/** The room along one side of a block: inside of its border, or outside of it all. */
function stripOf(dom: Element, box: Box, side: Side): Rect {
  const style = lookOf(dom)
  const rect = rectOf(dom)
  const inner = rect[EDGE[side]] - (box === "p" ? OUT[side] * number(style[`border${SIDE[side]}Width`]) : 0)
  const far = inner + (box === "p" ? -1 : 1) * OUT[side] * number(style[nameOfSide(box, side) as "color"])
  return { ...rect, ...(WAY[side] === "x" ? { left: Math.min(inner, far), right: Math.max(inner, far) } : { top: Math.min(inner, far), bottom: Math.max(inner, far) }) }
}

/** The closest that a bar comes to the edge of its block, on the canvas. */
const ASIDE = 6
/** On a block that is smaller than this there is no place to look for room that it does not have. */
const ROOMY = 64
function rooms(subject: Subject, box: Box): Grip[] {
  const { dom, classes, theme, width, shown, can } = subject
  const style = lookOf(dom)
  if (!can(box) || (box === "p" && MEDIA.test(dom.localName))) return []
  const holds = dom.children.length > 0 || painted(style) || number(style.borderTopWidth) > 0
  const { width: x, height: y } = dom.getBoundingClientRect()
  const size = { x, y }
  return ALL.flatMap((side): Grip[] => {
    const property = box + side
    const way = WAY[side]
    const now = number(style[nameOfSide(box, side) as "color"])
    const { steps, one } = countedBy(subject, property)
    const at = acting(classes, chainTo(property), width, theme)
    // What is around a block may be the doing of another one, or all that is left there.
    if (box === "m" ? now <= 0 || !at || at.util.endsWith("-auto") : !now && (!holds || size[way] * shown < ROOMY)) return []
    if (!can(property) || subject.taken?.includes(property) || (style.display === "inline" && (way === "y" || !now))) return []
    const area = stripOf(dom, box, side)
    const spot = middleIn(area, pageOf(dom))
    if (box === "p" && now * shown < ASIDE * 2) spot[way] = area[EDGE[side]] - (OUT[side] * ASIDE) / shown
    return [
      {
        key: property, kind: "room", way, label: PROPERTIES[property].label, name: nameIn(now, { steps, one }), at: spot, area, kin: [property], faint: !now,
        take() {
          const sign = signOf([dom], { [nameOfSide(box, side)]: px(now + NUDGE) }, () => middle(stripOf(dom, box, side))[way], OUT[side])
          return (by, wish) => {
            const codes = (wish.all ? [...ALL] : wish.both ? [side, ACROSS[side]] : [side]).filter((code) => can(box + code))
            const step = stepAt(property, (now + sign * by[way]) / one, steps, wish.exact)
            return {
              name: step.name,
              look: Object.fromEntries(codes.map((code) => [nameOfSide(box, code), step.css!])),
              kin: codes.map((code) => box + code),
              changes: (classes) => sideChanges({ box, codes }, classes, conditionFor(classes, [...new Set(codes.flatMap((code) => chainTo(box + code)))], width, theme), step.util),
            }
          }
        },
      },
    ]
  })
}

/** An empty box of an app that only keeps others apart. */
const isApart = (dom: Element) => dom.hasAttribute("data-tasweer-gap")
/** The blocks that take turns in a row or a column. What lies over the others is not one of them. */
const blocksIn = (dom: Element) =>
  [...dom.children].slice(0, MANY).filter((kid) => {
    const { position, display } = lookOf(kid)
    const { width, height } = kid.getBoundingClientRect()
    return width > 0 && height > 0 && !isApart(kid) && display !== "contents" && position !== "absolute" && position !== "fixed"
  })
const around = (rects: Rect[]): Rect => ({ left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)) })
/** The strips between the blocks, along a row or from one row to the next. */
function stripsIn(dom: Element, way: Way): Rect[] {
  const rows: Rect[][] = []
  for (const rect of blocksIn(dom).map(rectOf).sort((a, b) => a.top - b.top)) {
    const row = rows.at(-1)
    if (row && rect.top < around(row).bottom - 1) row.push(rect)
    else rows.push([rect])
  }
  if (way === "x")
    return rows.flatMap((row) => {
      const { top, bottom } = around(row)
      return row.sort((a, b) => a.left - b.left).slice(1).map((next, i) => ({ left: row[i].right, right: next.left, top, bottom }))
    })
  const all = rows.map(around)
  return all.slice(1).map((next, i) => ({ left: Math.min(all[i].left, next.left), right: Math.max(all[i].right, next.right), top: all[i].bottom, bottom: next.top }))
}

const GAPS = { x: { property: "gapX", css: "columnGap", spaced: "spaceX", edges: ["marginLeft", "marginRight"] }, y: { property: "gapY", css: "rowGap", spaced: "spaceY", edges: ["marginTop", "marginBottom"] } } as const
function gaps(subject: Subject, way: Way): Grip[] {
  const { dom, classes, theme, width, can } = subject
  const style = lookOf(dom)
  const { property: axis, css, spaced, edges } = GAPS[way]
  const lines = /flex|grid/.test(style.display)
  const apart = acting(classes, [spaced], width, theme)
  if (!(can("gap") || can(axis)) || (!lines && !apart)) return []
  const own = theme.plain && acting(classes, ["gap"], width, theme)
  if (own && stepBy("gap", own.util, theme)?.each) return ownGaps(subject, way)
  // Tailwind 3 gives the room to the later of two blocks, and Tailwind 4 to the one before it.
  const [first, second] = apart ? blocksIn(dom).map(lookOf) : []
  const late = Boolean(second) && number(second[edges[0]]) > 0
  // An app shows a gap that is tried on a moment later, and until then its blocks stand as they were.
  const drawn = style.getPropertyValue(`--tasweer-${way === "x" ? "column" : "row"}-gap`)
  const now = !apart ? number(drawn || style[css]) : second ? number(late ? second[edges[0]] : first[edges[1]]) : 0
  // The same strip may be as wide as it is for another reason: blocks that are pushed to the ends, or have margins of their own.
  const strips = stripsIn(dom, way).filter((r) => Math.abs((way === "x" ? r.right - r.left : r.bottom - r.top) - now) <= 1)
  if (!strips.length) return []

  // Some rows have no room between lines, and some have one that is told apart in any case.
  const usual = can("gap") ? "gap" : axis
  const property = apart ? spaced : (acting(classes, chainTo(axis), width, theme)?.property ?? usual)
  const other = GAPS[way === "x" ? "y" : "x"]
  const names: string[] = property !== "gap" ? [css] : [css, ...((acting(classes, chainTo(other.property), width, theme)?.property ?? "gap") === "gap" ? [other.css] : [])]
  const within: Within | undefined = apart ? (at) => (late ? blocksIn(at).slice(1) : blocksIn(at).slice(0, -1)) : undefined
  const lookAs = (size: string): Look => Object.fromEntries((apart ? [edges[late ? 0 : 1]] : names).map((name) => [name, size]))
  const page = pageOf(dom)
  const kin = strips.map((_, i) => `${axis}${i}`)
  const { steps, one } = countedBy(subject, property)
  return strips.map((area, i) => ({
    key: kin[i], kind: "gap", way, label: PROPERTIES[property].label, name: nameIn(now, { steps, one }), at: middleIn(area, page), area, kin, faint: now < 1, within,
    take() {
      const sign = signOf(within ? within(dom) : [dom], lookAs(px(now + NUDGE)), () => {
        const next = stripsIn(dom, way)
        return next[i] ? middle(next[i])[way] : 0
      }, 1)
      return (by, wish) => {
        const step = stepAt(property, (now + sign * by[way]) / one, steps, wish.exact)
        return { name: step.name, look: lookAs(step.css!), kin, changes: (classes) => written(classes, property, apart ? [spaced] : chainTo(property === "gap" ? "gap" : axis), step.util, subject) }
      }
    },
  }))
}

const HAIR = 0.1
/** The gaps of a row that has an empty box for each, and not all of them are alike: the hand changes the one that it has taken. */
function ownGaps(subject: Subject, way: Way): Grip[] {
  const { dom, classes, theme, width, boxes = [] } = subject
  if (lookOf(dom).flexDirection.startsWith("row") !== (way === "x")) return []
  const [start, end, side] = way === "x" ? (["left", "right", "width"] as const) : (["top", "bottom", "height"] as const)
  // Each of them may be counted in a way of its own.
  const sizes = stepBy("gap", acting(classes, ["gap"], width, theme)!.util, theme)!.each!.map((step) => ({ step, ...countedBy({ ...subject, classes: changeClasses(classes, { "/gap": step.util }) }, "gap") }))
  const sizeOf = (box: HTMLElement) => rectOf(box)[end] - rectOf(box)[start]

  const all = [...dom.children].filter((kid): kid is HTMLElement => isApart(kid))
  // One that is tried on may reach over the next block until the app has made room for it.
  const strips = stripsIn(dom, way).map((strip) => ({ strip, held: all.filter((box) => rectOf(box)[start] > strip[start] - HAIR && rectOf(box)[start] < strip[end] + HAIR) }))
  // What is tried on there now has another size than the code.
  const isAsTold = strips.length === sizes.length && strips.every(({ held: [box] }, i) => {
    const { step, one } = sizes[i]
    return box ? Boolean(box.style[side]) || Math.abs(sizeOf(box) - (step.px ?? 0) * one) <= 1 : !step.px
  })
  /** Which of the sizes a box has. A list that says something only at times shows fewer of them than its code has. */
  const nthOf = (box: Element, i: number) => {
    if (isAsTold) return i
    const found = boxes.flatMap((id, nth) => (id !== null && widgetsAt(box).includes(id) ? [nth] : []))
    return found.length === 1 ? found[0] : -1
  }
  return strips.flatMap(({ strip, held }, i): Grip[] => {
    const [box] = held
    const nth = held.length === 1 ? nthOf(box, i) : -1
    if (nth < 0) return []
    const now = sizeOf(box)
    const { step: told, steps, one } = sizes[nth]
    const area = { ...strip, [start]: rectOf(box)[start], [end]: rectOf(box)[end] }
    const at = all.indexOf(box)
    const key = `${GAPS[way].property}${i}`
    return [{
      key, kind: "gap", way, label: PROPERTIES.gap.label, name: box.style[side] ? nameIn(now, { steps, one }) : told.name, at: middleIn(area, pageOf(dom)), area, kin: [key], faint: now < 1,
      within: (row) => [...row.children].filter(isApart).slice(at, at + 1),
      take: () => (by, wish) => {
        const step = stepAt("gap", (now + by[way]) / one, steps, wish.exact)
        return { name: step.name, look: { [side]: step.css! }, kin: [key], changes: (classes) => written(classes, "gap", chainTo("gap"), severalOf(sizes.map(({ step: told }, i) => (i === nth ? step : told))).util, subject) }
      },
    }]
  })
}

/** The dots stay clear of the corner itself, on the canvas. */
const INSIDE = 12
/** On a smaller block they would be all there is to see. */
const LEAST = 44
const CORNERS = [["tl", 1, 1], ["tr", -1, 1], ["br", -1, -1], ["bl", 1, -1]] as const
function corners(subject: Subject): Grip[] {
  const { dom, theme, shown, can } = subject
  const style = lookOf(dom)
  const area = rectOf(dom)
  const [w, h] = [area.right - area.left, area.bottom - area.top]
  const shows = /^(img|video|canvas|iframe)$/.test(dom.localName) || painted(style) || number(style.borderTopWidth) > 0 || style.boxShadow !== "none" || style.overflow !== "visible"
  if (!can("radius") || !shows || dom.localName === "svg" || /^(inline|contents|table-)/.test(style.display.replace("inline-", "")) || Math.min(w, h) * shown < LEAST) return []
  const most = Math.min(w, h) / 2
  const round = style.borderTopLeftRadius
  const now = Math.min(most, round.endsWith("%") ? (number(round) / 100) * Math.min(w, h) : number(round))
  const deep = Math.min(most, Math.max(now, INSIDE / shown))
  const kin = CORNERS.map(([key]) => key)
  const { steps, one } = countedBy(subject, "radius")
  return CORNERS.map(([key, x, y]) => ({
    key, kind: "corner", way: "both", label: PROPERTIES.radius.label, name: now === most ? "полное" : nameIn(now, { steps, one }), at: { x: (x > 0 ? area.left : area.right) + x * deep, y: (y > 0 ? area.top : area.bottom) + y * deep }, area, kin, faint: false,
    take: () => (by, wish) => {
      const size = now + (by.x * x + by.y * y) / 2
      const full = !wish.exact && size >= most && stepsOf("radius", theme).find((s) => s.util === "rounded-full")
      const step = full || stepAt("radius", size / one, steps, wish.exact)
      return { name: step.name, look: { borderRadius: step.css! }, kin, changes: (classes) => written(classes, "radius", ["radius"], step.util, subject) }
    },
  }))
}

/** What the size of a block does not count: the room in it and its frame come on top of that, unless the site says `box-sizing: border-box`. */
function beyond(dom: Element, way: Way): number {
  const style = lookOf(dom)
  if (style.boxSizing !== "content-box") return 0
  return (way === "x" ? [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth] : [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth]).reduce((sum, one) => sum + number(one), 0)
}
/** What the sides of a block are pulled by: the property that decides, and how much of it is one pixel of the hand. */
export type Edges = Partial<Record<Side, { property: string; by: number }>>
/** An icon is as wide as it is high, and an old Tailwind has two classes for that. */
const PAIR = "w+h"
/** The property that a size of the block hangs on. */
function sizedBy({ dom, classes, theme, width, can }: Subject, way: Way): string {
  const style = lookOf(dom)
  const at = acting(classes, chainTo(way === "x" ? "w" : "h"), width, theme)
  if (at?.property === "size") return "size"
  const isAuto = (one: ReturnType<typeof acting>) => !one || one.util.endsWith("-auto")
  const high = acting(classes, chainTo("h"), width, theme)
  if (dom.localName === "svg" && style.width === style.height) return theme.pair && !at ? "size" : PAIR
  // A picture that is given only its height gets its width from that.
  if (way === "x" && MEDIA.test(dom.localName) && isAuto(at) && !isAuto(high)) return "h"
  const most = acting(classes, ["maxW"], width, theme)
  const wide = most && Math.abs(number(style.maxWidth) + beyond(dom, "x") - dom.getBoundingClientRect().width) <= 1 ? "maxW" : "w"
  // A picture keeps its shape, so it gets higher when it gets wider.
  if (way === "x" || (!at && (/^(img|video)$/.test(dom.localName) || style.aspectRatio !== "auto"))) return wide
  // What holds something has to have room for it.
  return at || !dom.hasChildNodes() || /^(textarea|input|select|svg)$/.test(dom.localName) || !can("minH") ? "h" : "minH"
}
const isTall = (property: string) => property === "h" || property === "minH"
const oneOf = (property: string) => PROPERTIES[property === PAIR ? "size" : property]
const sized = (property: string, size: string): Look => Object.fromEntries(oneOf(property).css!.map((name) => [name, size]))

/** How wide or high a block is the way that its size counts it. */
const sizeOf = (dom: Element, rect: Rect, way: Way) => (way === "x" ? rect.right - rect.left : rect.bottom - rect.top) - beyond(dom, way)

/** A side that hardly moves cannot be led by the hand. */
const DEAD = 0.3
/** So much of a nudge is all of it, but for what the browser rounds. */
const ALL_OF_IT = 0.95
/** Finds the sides that go after the hand. A block that is as wide as its place lets it be has none. */
export function edgesOf(subject: Subject): Edges {
  const { dom, shown, can } = subject
  const { display } = lookOf(dom)
  if (/^(table|contents|none)/.test(display) || (display === "inline" && !MEDIA.test(dom.localName))) return {}
  const rect = rectOf(dom)
  const page = pageOf(dom)
  const edges: Edges = {}
  const moves = (property: string) => {
    const way = isTall(property) ? "y" : "x"
    const now = sizeOf(dom, rect, way)
    let found: { by: Rect; far: number } | null = null
    // Close to the least or the most that it may have a block goes only a part of the way, and then the other way tells more.
    for (const nudge of [-NUDGE, NUDGE]) {
      const next = tried([dom], sized(property, px(Math.max(0, now + nudge))), () => rectOf(dom))
      const by = Object.fromEntries((Object.keys(next) as (keyof Rect)[]).map((side) => [side, (next[side] - rect[side]) / nudge])) as Rect
      const far = Math.abs((sizeOf(dom, next, way) - now) / nudge)
      if (Object.values(by).some((n) => Math.abs(n) > DEAD) && far > (found?.far ?? -1)) found = { by, far }
      if (found && found.far > ALL_OF_IT) break
    }
    return found?.by ?? null
  }
  const [wide, tall] = [sizedBy(subject, "x"), sizedBy(subject, "y")]
  // Words are as high as they are, and more room under them is a padding.
  const flat = tall === "minH" && !dom.children.length && !/flex|grid/.test(display)
  const known = new Map([...new Set(flat ? [wide] : [wide, tall])].filter((property) => can(property === PAIR ? "w" : property) || (property === "size" && can("w"))).map((property) => [property, moves(property)]))
  for (const side of ALL) {
    const property = WAY[side] === "x" ? wide : tall
    const by = (WAY[side] === "y" && flat ? null : known.get(property))?.[EDGE[side]] ?? 0
    // At the end of the page there is nothing to pull: it is the page that ends.
    if (Math.abs(by) < DEAD || (WAY[side] === "x" && Math.abs(rect[EDGE[side]] - page[EDGE[side]]) * shown < ASIDE)) continue
    edges[side] = { property, by: 1 / by }
  }
  return edges
}

/** How wide the place for a block is, when the block stands in the flow of the one around it. */
function placeOf(dom: Element): number | null {
  const out = dom.parentElement
  if (!out || /absolute|fixed/.test(lookOf(dom).position)) return null
  const { paddingLeft, paddingRight } = lookOf(out)
  return out.clientWidth - number(paddingLeft) - number(paddingRight)
}
/** How high the blocks in one of an app are together, with the room around them. */
function heldIn(dom: Element): number {
  const style = lookOf(dom)
  const sum = (all: Element[]) => all.reduce((high, kid) => high + kid.getBoundingClientRect().height, 0)
  const kids = blocksIn(dom)
  const apart = [...dom.children].filter(isApart)
  const high = style.flexDirection === "column" && /flex/.test(style.display) ? sum(kids) + (apart.length ? sum(apart) : Math.max(0, kids.length - 1) * number(style.rowGap)) : Math.max(0, ...kids.map((kid) => sum([kid])))
  return high + [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth].reduce((all, one) => all + number(one), 0) - beyond(dom, "y")
}
/** So close to a part of the place, a half or a third of it, that part is meant. */
const NEAR = 6

function pulling(subject: Subject, side: Side, { property, by }: { property: string; by: number }) {
  const { dom, theme, width, shown } = subject
  const rect = rectOf(dom)
  const now = sizeOf(dom, rect, isTall(property) ? "y" : "x")
  const place = property === "w" ? placeOf(dom) : null
  const parts = place ? stepsOf("w", theme).flatMap((step) => {
    const [, one = "1", all = "1"] = step.util.match(/^w-(?:(\d)\/(\d)|full)$/) ?? []
    return /^w-(\d\/\d|full)$/.test(step.util) ? [{ step, size: (place * Number(one)) / Number(all) }] : []
  }) : []
  const { steps, one } = countedBy(subject, property === PAIR ? "w" : property)
  /** Nothing gets lower than what is in it. An app tells of each block how high it is, and not why. */
  const least = property !== "minH" ? 0 : theme.plain ? heldIn(dom) : tried([dom], { minHeight: "0px" }, () => dom.getBoundingClientRect().height - beyond(dom, "y"))
  return (hand: Point, wish: Wish): Pulled => {
    const size = now + hand[WAY[side]] * by
    const part = !wish.exact && parts.map((p) => ({ ...p, far: Math.abs(p.size - size) * shown })).filter((p) => p.far < NEAR).sort((a, b) => a.far - b.far)[0]
    if (part) return { name: `${part.step.name} · ${name(part.size)}`, look: { width: part.step.css! }, kin: [], changes: (classes) => written(classes, "w", chainTo("w"), part.step.util, subject) }
    const step = sizeAt(property === PAIR ? "w" : property, size / one, steps, wish.exact)
    if (property === "minH" && step.px! * one <= least) return { name: "по содержимому", look: { minHeight: "0px" }, kin: [], changes: (classes) => {
      const at = acting(classes, ["minH"], width, theme)
      const condition = conditionFor(classes, ["minH"], width, theme)
      return !at ? {} : given(classes, ["minH"], condition) ? { [`${condition}/minH`]: null } : written(classes, "minH", ["minH"], "min-h-0", subject)
    } }
    return {
      name: step.name, look: sized(property, step.css!), kin: [],
      changes: (classes) => (property === PAIR ? { ...written(classes, "w", ["w"], step.util, subject), ...written(classes, "h", ["h"], step.util.replace(/^w/, "h"), subject) } : written(classes, property, chainTo(property), step.util, subject)),
    }
  }
}

/** A block that is smaller than this is seen better without a mark for its size. Its sides are there all the same. */
const SMALL = 28
function sides(subject: Subject, edges: Edges): Grip[] {
  const { dom, shown } = subject
  const rect = rectOf(dom)
  const [w, h] = [rect.right - rect.left, rect.bottom - rect.top]
  const grip = (key: string, way: Grip["way"], label: string, at: Point, name: string, take: Grip["take"]): Grip => ({ key, kind: "edge", way, label, name, at, area: rect, kin: [], faint: false, take })
  /** A size in what the block counts in. */
  const said = (property: string, way: Way) => nameIn(sizeOf(dom, rect, way), countedBy(subject, property === PAIR ? "w" : property))
  const all = (Object.entries(edges) as [Side, { property: string; by: number }][]).map(([side, edge]) => {
    const x = side === "l" ? rect.left : side === "r" ? rect.right : (rect.left + rect.right) / 2
    const y = side === "t" ? rect.top : side === "b" ? rect.bottom : (rect.top + rect.bottom) / 2
    return grip(`edge-${side}`, WAY[side], oneOf(edge.property).label, { x, y }, said(edge.property, WAY[side]), () => pulling(subject, side, edge))
  })
  const { r, b } = edges
  if (!r || !b || Math.min(w, h) * shown < SMALL) return all
  return [
    ...all,
    grip("edge-rb", "both", "Размер", { x: rect.right, y: rect.bottom }, `${said(r.property, "x")} × ${said(b.property, "y")}`, () => {
      const wide = pulling(subject, "r", r)
      if (r.property === b.property) return wide
      const tall = pulling(subject, "b", b)
      return (by, wish) => {
        const [one, two] = [wide(by, wish), tall(by, wish)]
        return { name: `${one.name} × ${two.name}`, look: { ...one.look, ...two.look }, kin: [], changes: (classes) => ({ ...one.changes(classes), ...two.changes(classes) }) }
      }
    }),
  ]
}

/** All that the block can be pulled by now. What is later lies over what is before it. */
export const gripsOf = (subject: Subject, edges: Edges): Grip[] => [...sides(subject, edges), ...gaps(subject, "x"), ...gaps(subject, "y"), ...rooms(subject, "m"), ...rooms(subject, "p"), ...corners(subject)]
