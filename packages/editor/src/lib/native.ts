// The look of a block in an app on React Native. No stylesheet says it there: the code hands objects to its tags, `style={[styles.card, { margin: 8 }]}`, and the page knows where each of them comes from.
import { aboutOf, cssOf, FAMILIES, isOnPhones } from "tasweer/native"

import type { EditInput, ElementInfo, Model, NativeLooks, Way, Wish } from "@/lib/api"
import { INHERITED, isTurned, type But, type PageRule, type Said } from "@/lib/cascade"
import { isClear } from "@/lib/colors"
import { isLetter } from "@/lib/letters"
import { gathered, linesOn, linesTo, type Given, type Lines } from "@/lib/lines"
import type { Block, DomsOf, Own } from "@/lib/own"
import { hexIn, linesOf, readPiece, type PieceLook } from "@/lib/pieces"
import { chainTo, given, PROPERTIES } from "@/lib/properties"
import { restated, sidesOf } from "@/lib/sides"
import { fiberOf, HOST_TAGS, lookOf, type Fiber } from "@/lib/tree"
import { nameOf, timesSeen } from "@/lib/words"
import type { Written } from "@/lib/written"

type Place = NativeLooks["places"][string]
type Look = Extract<Way, { to: "look" }>
/** One of the objects that a block has its look from. `isInline`: on the web it goes into the tag and wins over those that became classes. */
type Layer = { style: Record<string, unknown>; key: string | undefined; place: Place | undefined; isInline: boolean; /** Stands for it where a rule is asked about. */ rule: PageRule }
/** A name in one of them that says something of a line. Of those that are about the same lines only the last one counts. */
type Entry = { layer: Layer | null; at: number; level: number; key: string; isInline: boolean }

/** Kinds of fibers that are components: functions, classes and what wraps them. */
const COMPONENTS = new Set([0, 1, 11, 14, 15])
/** What React has made, from an element up to the root. Beside each of them it keeps the state before, and the way up may lead into that: only from the root down it is sure which one is shown. */
function chainOf(dom: Element): Fiber[] {
  const up: Fiber[] = []
  for (let at: Fiber | null | undefined = fiberOf(dom); at; at = at.return) up.push(at)
  const shown = [(up.at(-1)?.stateNode as { current?: Fiber } | null)?.current]
  for (const one of up.slice(0, -1).reverse()) {
    let next = shown.at(-1)?.child
    while (next && next !== one && next !== one.alternate) next = next.sibling
    if (!next) return up
    shown.push(next)
  }
  return (shown as Fiber[]).reverse()
}
/** The components that have made it, from the nearest one up to the element around it. */
function makersOf(dom: Element): Fiber[] {
  const [, ...chain] = chainOf(dom)
  const end = chain.findIndex(({ tag }) => HOST_TAGS.has(tag))
  return chain.slice(0, end < 0 ? undefined : end).filter(({ tag }) => COMPONENTS.has(tag))
}
const idOf = ({ memoizedProps }: Fiber) => memoizedProps?.["data-tsv"] as string | undefined
/** Which of those that have made an element is this block: the farthest one with its id. Where its component hands all that it is told on to it, it has the id of that copy, and then it is known by who has put it there. */
function makerIn(makers: Fiber[], model: Model, { id, owner }: ElementInfo): number {
  const at = makers.findLastIndex((maker) => idOf(maker) === id)
  if (at >= 0 || !owner) return at
  const { hands, passes } = model.components[owner]
  if (hands !== id && !passes?.includes(id)) return -1
  return makers.findLastIndex((maker) => { const by = maker._debugOwner ? idOf(maker._debugOwner as Fiber) : undefined; return by !== undefined && by === idOf(maker) && model.elements[by]?.component === owner })
}
/** The place in the tag of an icon that says how it looks: `size={24} color="black"`. */
const tagOf = (id: string) => `${id}/tag/0`
/** What it says there, as a style would. */
const toldBy = ({ told = {} }: Place, props: Record<string, unknown> | null | undefined) =>
  Object.fromEntries(Object.entries(told).flatMap(([line, setting]) => { const value = props?.[setting]; return value === undefined || value === null ? [] : [[line, typeof value === "string" && /^[\d.]+$/.test(value) ? Number(value) : value]] }))
/** What makes a letter of an icon puts its size and its colour before all styles. */
const isStart = (style: Record<string, unknown> | undefined) => Object.keys(style ?? {}).sort().join() === "color,fontSize"

/** All objects of a style, which may be a list with lists in it. */
export const objectsIn = (style: unknown): Record<string, unknown>[] => (Array.isArray(style) ? style.flatMap(objectsIn) : style && typeof style === "object" ? [style as Record<string, unknown>] : [])
/** Whether one of them says the same as another. What makes things move may keep to itself how they do that. */
const isCopy = (one: Record<string, unknown>, of: Record<string, unknown>) => { const keys = Object.keys(one); return keys.length > 0 && keys.every((key) => one[key] === of[key]) && Object.keys(of).every((key) => key in one || /^(animation|transition)/.test(key)) }

const isOver = (one: Entry, other: Entry, isWeb: boolean) => (isWeb && one.isInline !== other.isInline ? one.isInline : one.level !== other.level ? one.level > other.level : one.at > other.at)
const topOf = (all: Entry[], isWeb: boolean) => all.reduce<Entry | null>((best, one) => (!best || isOver(one, best, isWeb) ? one : best), null)
/** How narrow a name may be that a line is said by: with others together, or alone. */
const levelsFor = (line: string) => (FAMILIES.some(({ lines }) => lines.includes(line)) ? [1, 2, 4] : [4])
/** And how narrow the one is that says just these lines. */
const levelOf = (names: string[]) => (FAMILIES.some(({ lines }) => lines.every((line: string) => names.includes(line))) ? 1 : names.length === 2 && levelsFor(names[0]).length > 1 ? 2 : 4)

/** What a block is without any style, where that is not what the browser starts with. */
const USUAL: [RegExp, string][] = [
  [/^(padding|margin|border-.*-(width|radius))/, "0px"], [/^border-.*-style$/, "solid"], [/^background-color$/, "rgba(0, 0, 0, 0)"], [/^(background-image|box-shadow|text-transform|text-decoration-line)$/, "none"],
  [/^opacity$/, "1"], [/^(row|column)-gap$/, "normal"], [/^font-size$/, "14px"], [/^font-weight$/, "400"], [/^(font-style|letter-spacing|line-height)$/, "normal"], [/^color$/, "rgb(0, 0, 0)"],
  [/^flex-direction$/, "column"], [/^align-items$/, "stretch"], [/^justify-content$/, "flex-start"], [/^flex-wrap$/, "nowrap"],
]

/** The tag that a component starts with, where it stands on the page. */
function startOf(model: Model, { component }: ElementInfo, dom: Element | undefined): ElementInfo | undefined {
  const starts = Object.values(model.elements).filter((one) => one.owner === component && !one.parent)
  if (starts.length < 2) return starts[0]
  const there = new Set(dom ? makersOf(dom).map(idOf) : [])
  return starts.find(({ id }) => there.has(id))
}

/**
 * The block whose tag is given another look: a component that takes a style gets it where it stands, and one that stands in a single place is changed in what it starts with. Null for what takes none.
 * One that would lose all of its look with the first style that it is given gets none: `<Text style={styles.title} {...rest}>`.
 * `<Link asChild>` gives its place to what is in it, and has a look of its own only as far as the other one leaves it that.
 */
export function nativeWearer(model: Model, looks: NativeLooks, el: ElementInfo, dom: Element | undefined, seen = new Set<string>()): ElementInfo | null {
  const { tags, takes, places } = looks
  if (places[tagOf(el.id)]) return el
  const styleOf = ({ id }: ElementInfo) => tags[id]?.style
  if (styleOf(el)?.isLost) { const around = model.elements[el.parent!]; return styleOf(around) ? around : null }
  const heir = el.props.asChild && !seen.has(el.id) ? Object.values(model.elements).find(({ parent }) => parent === el.id) : undefined
  if (heir && !styleOf(heir)?.isLost) {
    const its = nativeWearer(model, looks, heir, dom, new Set([...seen, el.id]))
    if (!its || styleOf(its)?.own.length || !styleOf(el)?.own.length) return its
  }
  const component = el.component ? model.components[el.component] : null
  if (!component || seen.has(el.id)) return tags[el.id] ? el : null
  const its = takes[component.key]
  if (its && ((component.kind !== "single" && !its.isSwapped) || styleOf(el)?.own.length)) return el
  const start = component.kind === "single" ? startOf(model, el, dom) : null
  return start ? nativeWearer(model, looks, start, dom, new Set([...seen, el.id])) : null
}
/** What a copy of a component looks like that gets no look of its own where it stands: like the block that its component starts with. */
export function nativeMade(model: Model, looks: NativeLooks, el: ElementInfo, dom: Element | undefined, seen = new Set<string>()): ElementInfo | null {
  const start = el.component && !seen.has(el.id) ? startOf(model, el, dom) : null
  return start ? (nativeWearer(model, looks, start, dom) ?? nativeMade(model, looks, start, dom, new Set([...seen, el.id]))) : null
}

/** Phones count how high a line is and the room between letters in pixels, whatever the letters are. */
function inPixels(edit: EditInput | null, { whose }: PieceLook): EditInput | null {
  if (edit?.type !== "piece") return edit
  const next = Object.values(edit.changes).flatMap(({ css }) => css["font-size"] ?? [])[0]
  const size = Number.parseFloat(next ?? lookOf(whose("fontSize")).fontSize)
  const counted = (name: string, value: string | null) => {
    const [, count, unit] = value?.match(/^(-?[\d.]+)(em)?$/) ?? []
    if (!count || !(name === "line-height" || (name === "letter-spacing" && unit))) return value
    return `${name === "line-height" ? Math.round(Number(count) * size) : Math.round(Number(count) * size * 100) / 100}px`
  }
  return { ...edit, changes: Object.fromEntries(Object.entries(edit.changes).map(([key, wish]) => [key, { ...wish, css: Object.fromEntries(Object.entries(wish.css).map(([name, value]) => [name, counted(name, value)])) }])) }
}

/**
 * Which styles of the code a block has for itself and which others have as well, and where another look of it is written. The same as `ownOn` tells of a site with stylesheets.
 */
export function nativeOn(written: Written, model: Model, block: Block, domsOf: DomsOf, together: Block[] = [block]): Own {
  const { el, dom, doms } = block
  const { places, tags, takes, homes, themes: themesBy = {} } = written.native!
  /** A file without a table of styles gets a new one right in the tag. */
  const isBare = !homes.includes(el.file)
  const win = dom.ownerDocument.defaultView as Window & { __tasweerLook?: { of(style: object): string | undefined; by(key: string): Record<string, unknown> | undefined } }
  const told = tags[el.id] ?? {}
  const ids = new Set(together.map(({ el }) => el.id))
  const copies = new Set(together.flatMap(({ doms }) => doms))
  const ROOM = "contentContainerStyle"
  /** The element that an attribute of a tag dresses. What scrolls holds the rest in a box of its own, and the room around that is said of this one. */
  const dressedBy = (one: Element, prop: string) => (prop === "style" ? one : prop === ROOM && one.childElementCount === 1 ? one.firstElementChild : null) as HTMLElement | null
  const content = told[ROOM] ? dressedBy(dom, ROOM) : null
  const piece = content ? [dom, content] : [dom]
  /** Which attribute of which tag dresses an element, and the element that this tag stands for. */
  const seats = new Map<Element, { id: string; host: Element; prop: string }>(piece.map((one) => [one, { id: el.id, host: dom, prop: one === dom ? "style" : ROOM }]))
  const propOf = (one: Element) => seats.get(one)?.prop ?? "style"
  const ownIn = (prop: string, id = el.id): NonNullable<NativeLooks["tags"][string][string]> => tags[id]?.[prop] ?? { own: [] }
  const isNamed = (key: string | undefined, prop: string, id = el.id) => { const { own, of } = ownIn(prop, id); return key !== undefined && (own.includes(key) || (prop === "style" && key === tagOf(id)) || Boolean(of?.some((table) => key.startsWith(`${table}.`)))) }
  const isMine = ({ by }: Place) => by.every((id) => ids.has(id))
  /** This copy has a style, and with that nothing of what the component says itself: `<View style={styles.card} {...rest}>`. */
  const isApart = Boolean(el.component && takes[model.components[el.component]?.key]?.isSwapped && ownIn("style").own.length)

  const isScroll = Boolean(told.style?.isScroll || (el.component && takes[model.components[el.component]?.key]?.isScroll))

  const keyOf = (style: object) => win.__tasweerLook?.of(style)
  const madeBy = (keys: string[]) => keys.flatMap((key): Record<string, unknown>[] => { const made = win.__tasweerLook?.by(key); return made ? [made] : [] })
  const layerOf = (style: Record<string, unknown>): Layer => {
    const key = keyOf(style)
    const place = key === undefined ? undefined : places[key]
    return { style, key, place, isInline: place ? !place.isMade : !Object.isFrozen(style), rule: {} as PageRule }
  }
  /** `over` are those that go over a style which this place gives, `isFlat` tells that all of it comes to the page as objects without a name, and with `isSwapped` what comes from outside has taken the place of all that the tag says. */
  type State = { layers: Layer[]; given: But; told: But; over: But; isFlat: boolean; isSwapped: boolean }
  const known = new Map<Element, State>()
  /** All that an element has its look from, in the order that it is put on. `told` is what its tag says, and `given` what whoever uses the component has said of it. */
  const readOn = (one: Element): State => {
    const makers = makersOf(one)
    // Some of them only tell others something, and have no look: a provider of a language.
    const shown = objectsIn(makers.find((maker) => "style" in (maker.memoizedProps ?? {}) || idOf(maker))?.memoizedProps?.style)
    const seat = seats.get(one)
    const { id, host, prop } = seat ?? { id: "", host: one, prop: "style" }
    const outers = makersOf(host)
    const mine = seat ? makerIn(outers, model, model.elements[id]) : -1
    const { own: keys, maybe = [], isSafe, isOver, from = [], ...its } = ownIn(prop, id)
    const component = seat && prop === "style" ? model.elements[id]?.component : null
    /** What the component does with a style that it is given here. */
    const within = (component && takes[model.components[component]?.key]) || {}
    const said = outers[mine]?.memoizedProps?.[prop]
    const settings = seat && prop === "style" ? places[tagOf(id)] : undefined
    const sign: Layer | null = settings ? { style: toldBy(settings, outers[mine]?.memoizedProps), key: tagOf(id), place: settings, isInline: isLetter(one), rule: {} as PageRule } : null
    const isSign = sign !== null && isLetter(one) && isStart(shown[0])
    if (isSign) shown[0] = Object.fromEntries(Object.entries(shown[0]).filter(([line]) => !(line in sign.style)))
    // With the first style that this copy is given the component's own are gone.
    if (within.isSwapped && !keys.length && one === host) return { layers: sign ? [sign] : [], given: [], told: sign ? [sign.rule] : [], over: [], isFlat: false, isSwapped: false }
    const isSwapped = one === host && Boolean(its.isSwapped) && outers.slice(mine + 1).some(({ memoizedProps }) => memoizedProps && "style" in memoizedProps && memoizedProps.style === said)
    const told = seat ? objectsIn(said) : []
    const own = told.filter(keyOf)
    // Some hand on a copy of each one that they are told, in that order. Where one of them has none, all have become one object, and that may say the same as another of them.
    const copies = new Map<Record<string, unknown>, Record<string, unknown>>()
    let next = 0
    for (const style of shown) {
      const at = own.findIndex((one, i) => i >= next && (one === style || (!keyOf(style) && isCopy(style, one))))
      if (at < 0) continue
      if (own[at] !== style) copies.set(style, own[at])
      next = at + 1
    }
    const copied = own.every((one) => shown.includes(one) || [...copies.values()].includes(one)) ? [...copies.values()] : []
    const all = copied.length ? shown.map((style) => copies.get(style) ?? style) : [...shown]
    const given = outers.slice(mine + 1).flatMap(({ memoizedProps }) => (isSwapped ? ["style"] : from).flatMap((name) => objectsIn(memoizedProps?.[name])))
    // Some make one object of all that they are told, and then it is not known any more. Where that comes before the block itself, the code has to say what it is told.
    /** What lies beneath: the look of the link around it, or the component's own. */
    const under = isOver && seat ? objectsIn(outers.slice(mine + 1).find((maker) => idOf(maker) === model.elements[id].parent)?.memoizedProps?.style) : madeBy(within.under ?? [])
    if (isSafe && seat && all.length > 1 && !keyOf(all.at(-1)!) && Object.keys(all.at(-1)!).every((key) => /^(padding|margin)(Top|Right|Bottom|Left)$/.test(key))) all.pop()
    /** All that it may have been told, in its order. The code puts some on only for a while, and a component may keep what it is given for something else. */
    type Asked = { style: Record<string, unknown>; isSure: boolean }
    const isLater = ({ style }: Asked) => Boolean(its.over?.includes(keyOf(style) ?? ""))
    const made: Asked[] = own.length || !seat ? own.map((style) => ({ style, isSure: true })) : keys.flatMap((key) => madeBy([key]).map((style) => ({ style, isSure: !maybe.includes(key) })))
    const more = given.flatMap((style) => (own.includes(style) ? [] : [{ style, isSure: false }]))
    const asked = [...made.filter((one) => !isLater(one)), ...more, ...made.filter(isLater)].filter(({ style }) => !all.includes(style))
    // Some make one object of all that they are told, and then it is not known any more. What is said again above counts only there. Where that comes before the block itself, the code has to say what it is told.
    const partsOf = (whole: Record<string, unknown>) => {
      const said = new Set<string>()
      let isIt = false
      const parts = asked.toReversed().filter(({ style, isSure }) => {
        const left = Object.keys(style).filter((key) => !said.has(key))
        const seen = left.filter((key) => whole[key] === style[key])
        if (!isSure && !(seen.length && seen.length === left.length)) return false
        for (const key of left) said.add(key)
        isIt ||= seen.length > 0
        return true
      })
      return isIt ? parts.reverse().map(({ style }) => style) : []
    }
    const at = all.findIndex((style) => !keyOf(style) && partsOf(style).length)
    const lost = at < 0 ? [] : partsOf(all[at])
    const sum: Record<string, unknown> = Object.assign({}, ...lost)
    const rest = Object.fromEntries(Object.entries(all[at] ?? {}).filter(([key, value]) => sum[key] !== value))
    // In one object nothing is seen of a name that is said again above it. It comes to the fore once it is not.
    const hidden = lost.length ? under.map((style) => Object.fromEntries(Object.entries(style).filter(([key]) => key in sum))) : []
    const styles = at < 0 ? all : [...all.slice(0, at), ...hidden, ...(isOver || within.isLast ? [rest, ...lost] : [...lost, rest]), ...all.slice(at + 1)]
    const layers = styles.map((style) => ({ ...layerOf(style), ...((lost.includes(style) || copied.includes(style)) && { isInline: true }) }))
    if (sign) layers.splice(isSign ? 1 : 0, 0, sign)
    const outer = new Set(given.filter((style) => !under.includes(style)))
    const isGiven = ({ style, key }: Layer) => outer.has(style) && (isSwapped || !isNamed(key, prop, id))
    // What a function gives back, `({ pressed }) => styles.button`, is known by its name alone.
    const isTold = (layer: Layer) => layer === sign || told.includes(layer.style) || lost.includes(layer.style) || (typeof said === "function" && keys.includes(layer.key ?? ""))
    const rules = (some: Layer[]) => some.map(({ rule }) => rule)
    return { layers, isSwapped, isFlat: at >= 0 || copied.length > 0, over: rules(layers.filter(({ key }) => within.over?.includes(key ?? ""))), given: rules(layers.filter(isGiven)), told: rules(layers.filter((layer) => isTold(layer) && !isGiven(layer))) }
  }
  const stateOf = (one: Element) => { if (!known.has(one)) known.set(one, readOn(one)); return known.get(one)! }
  const layerBy = (one: Element, rule: PageRule | null) => stateOf(one).layers.find((layer) => layer.rule === rule) ?? null

  /** All that is said of a line, by names that are each about something else. */
  const entriesOn = (one: Element, line: string, but: But = []): Entry[] => {
    const all = new Map<string, Entry>()
    stateOf(one).layers.forEach((layer, at) => {
      if (but.includes(layer.rule)) return
      for (const key of Object.keys(layer.style)) {
        const { lines, level } = aboutOf(key)
        if (lines.includes(line) && layer.style[key] !== undefined && layer.style[key] !== null) all.set(`${level} ${lines}`, { layer, at, level, key, isInline: layer.isInline })
      }
    })
    return [...all.values()]
  }
  const saidOn = (one: Element, name: string, state = "", but: But = []): Said | null => {
    const top = state ? null : topOf(entriesOn(one, name, but), true)
    return top && { dom: one, rule: top.layer!.rule, by: { text: "*", weight: 1 }, name, value: cssOf(top.key, top.layer!.style[top.key], name) ?? lookOf(one).getPropertyValue(name), important: false }
  }
  /** Words that stand among others have their look from those. Nothing else goes on from one block to another. */
  const said = (one: Element, name: string, state = "", but: But = []): Said | null =>
    saidOn(one, name, state, but) ?? (INHERITED.has(name) && one.parentElement && lookOf(one).display === "inline" ? said(one.parentElement, name, state) : null)
  /** The style behind a line, which another one may go over by the same name. */
  const entryBy = (line: Said | null) => (line ? topOf(entriesOn(line.dom, line.name, stateOf(line.dom).layers.flatMap(({ rule }) => (rule === line.rule ? [] : [rule]))), true) : null)
  const cascade = { ...written.cascade, said, saidOn }

  /** The styles of the code that an attribute names, each with where it stands now. One that the page does not have may come yet, or it is put on in a way that cannot be seen. */
  type Spot = { key: string; place: Place; at: number; isMaybe: boolean }
  const spotsOn = (one: Element): Spot[] => {
    const prop = propOf(one)
    const { own, maybe = [] } = ownIn(prop)
    const { layers } = stateOf(one)
    // One that is put on twice counts where it comes last.
    const there = layers.flatMap(({ key, place }, at) => (place && isNamed(key, prop) && layers.findLastIndex((one) => one.key === key) === at ? [{ key: key!, place, at, isMaybe: !place.told && (!own.includes(key!) || maybe.includes(key!)) }] : []))
    return [...there, ...own.flatMap((key) => (places[key] && !maybe.includes(key) && !there.some((spot) => spot.key === key) ? [{ key, place: places[key], at: layers.length, isMaybe: false }] : []))]
  }
  const spots = piece.flatMap(spotsOn)
  const mine = spots.filter(({ place }) => isMine(place))
  const long = ({ place }: Spot) => Object.keys(place.says).length
  const shared = spots.filter(({ place }) => !isMine(place)).toSorted((a, b) => Number(a.isMaybe) - Number(b.isMaybe) || long(b) - long(a))
  const main = shared[0]?.place ?? null
  /** What another look goes to: styles of this block alone, or some that all who share the main one have. */
  const isIts = (place: Place | undefined, isAll: boolean): place is Place => Boolean(place) && isMine(place!) === !isAll && (!isAll || place!.by.every((id) => main!.by.includes(id) || ids.has(id)))
  /** What the settings of an icon say, in lines of CSS. */
  const linesIn = ({ told = {} }: Place): string[] => Object.keys(told).flatMap((key) => aboutOf(key).lines)
  /** Whether the code says it in words there, and does not work it out. */
  const isPlain = ({ says }: Place, names: string[]) => Object.keys(says).every((key) => says[key] === 1 || !aboutOf(key).lines.some((line: string) => names.includes(line)))

  /** What is said of a line without one of the styles, and without what is not asked about. */
  const leftOf = (one: Element, name: string, its: Layer | null, but: But) => entriesOn(one, name, its ? [...but, ...stateOf(one).layers.flatMap(({ key, rule }) => (key === its.key ? [rule] : []))] : but)
  /** Whether a line counts once it is said there by a name of this level, in the browser as well as on a phone. `its` is what the same style has said before. The same name counts only where it comes last, in a tag or not. */
  const wins = (one: Element, name: string, at: number, isInline: boolean, level: number, its: Layer | null, butAt: (name: string, isWeb: boolean) => But) =>
    [true, false].every((isWeb) => leftOf(one, name, its, butAt(name, isWeb)).every((other) => (other.level === level ? at > other.at : isOver({ layer: null, at, level, key: "", isInline }, other, isWeb))))
  /** The lines that have to be said by names of their own for that. Null where that is not enough. */
  const exactly = (one: Element, names: string[], at: number, isInline: boolean, its: Layer | null, butAt: (name: string, isWeb: boolean) => But): string[] | null => {
    const fits = (name: string, level: number) => wins(one, name, at, isInline, level, its, butAt)
    if (!names.every((name) => fits(name, 4))) return null
    return names.filter((name) => !levelsFor(name).every((level) => fits(name, level)))
  }
  /** Whether anything else is seen of a line once it is said there. Without what the same style has said before, others may come to the fore. */
  const isOther = (one: Element, name: string, at: number, isInline: boolean, level: number, its: Layer | null, names: string[]) => {
    const all = entriesOn(one, name)
    const was = topOf(all, true)
    // Of what it has said, a name that is about other lines as well stays for those.
    const kept = all.filter((entry) => its && entry.layer!.key === its.key && entry.level !== level && !aboutOf(entry.key).lines.every((line: string) => names.includes(line)))
    const left = [...leftOf(one, name, its, []), ...kept]
    const line: Entry = { layer: null, at, level, key: "", isInline }
    const same = left.find((other) => other.level === level)
    const now = topOf(same && same.at > at ? left : [...left.filter((other) => other !== same), line], true)
    return now?.layer !== was?.layer || now?.key !== was?.key
  }
  /** Whether a style that the code has somewhere goes into the tag there. It does wherever several are made into one on the way. */
  const isInlineAt = (one: Element, { place, at }: Pick<Spot, "place" | "at">) => stateOf(one).layers[at]?.isInline ?? !place.isMade
  /** Where a new style of a tag comes: behind what it says already, and before what whoever uses the component says. With `isLast` also behind what the code puts on for a while. */
  const behind = (one: Element, isLast: boolean): number => {
    const { layers, given: outer, told: own, over } = stateOf(one)
    const spots = spotsOn(one)
    const isLater = (layer: Layer) => spots.some(({ key, isMaybe }) => isMaybe && key === layer.key)
    const at = spots.some(({ at }) => at === layers.length) ? layers.length : layers.findLastIndex((layer) => own.includes(layer.rule) && (isLast || !isLater(layer)))
    const end = layers.findIndex(({ rule }) => outer.includes(rule) || over.includes(rule))
    return at >= 0 ? at + 0.5 : Math.min(end < 0 ? layers.length : end - 0.5, ...layers.flatMap(({ rule }, i) => (own.includes(rule) ? [i - 0.5] : [])))
  }
  const addressOf = ({ file, of, id, prop, nth }: Place) => (of === undefined ? { id, prop, nth } : { file, of })
  const isAt = (way: Look, place: Place) => { const at: Partial<Look> = addressOf(place); return (["id", "prop", "nth", "file", "of"] as const).every((part) => at[part] === way[part]) }

  /** What a style says of other sides by a name that is about these as well, where another style goes before it: a narrower name would bring that to the fore. */
  const hiddenBy = (one: Element, { place, key }: Pick<Spot, "place" | "key">, names: string[]): string[] => {
    const beside = Object.keys(place.says).map((name): string[] => aboutOf(name).lines).filter((lines) => lines.some((line) => names.includes(line))).flat()
    return [...new Set(beside)].filter((line) => !names.includes(line) && [true, false].some((isWeb) => topOf(entriesOn(one, line), isWeb)?.layer!.key !== key))
  }

  /** The places for another look, the best one first. With `isAll` it is one of all that share a style, and otherwise of this block alone. */
  const waysTo = (isAll: boolean, { dom: one, names, state, want }: Pick<Parameters<Written["waysTo"]>[0], "dom" | "names" | "state" | "want">): Look[] => {
    if (state) return []
    /** What scrolls throws an error when its own style lays out the content. */
    const isLaying = names.some((name) => /^(align-items|justify-content)$/.test(name))
    // What comes from outside does not count where it has a line now: this copy looks other than the rest then. Where the block goes over it, it has to do that afterwards as well.
    const apart = isAll ? stateOf(one).layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : []
    const butAt = (name: string, isWeb: boolean): But => { const { given } = stateOf(one); const top = topOf(entriesOn(one, name), isWeb)?.layer; return top && given.includes(top.rule) ? [...given, ...apart] : apart }
    // Several lines may be said in different places. The one that goes before the others has them all from now on.
    const now = topOf(names.flatMap((name) => topOf(entriesOn(one, name, butAt(name, true)), true) ?? []), true)?.layer ?? null
    const isNow = now !== null && isNamed(now.key, propOf(one)) && isIts(now.place, isAll) && isPlain(now.place, names)
    const hiddenIn = (place: Place, key: string) => { const hidden = hiddenBy(one, { place, key }, names); return hidden.length ? { hidden } : {} }
    if (want && "gone" in want) {
      if (!isNow) return []
      // What the style takes from another one, `...base`, goes only when it says here that this is nothing. A name that is about other lines too stays for those.
      const { says, told } = now.place!
      const taken = told ? [] : Object.keys(now.style).filter((key) => now.style[key] !== undefined && !(key in says) && aboutOf(key).lines.some((line: string) => names.includes(line)))
      return taken.every((key) => aboutOf(key).lines.every((line: string) => names.includes(line))) ? [{ to: "look", ...addressOf(now.place!), ...hiddenIn(now.place!, now.key!), ...(taken.length && { taken }) }] : []
    }
    const way = (spot: Spot): Look[] => {
      // The settings of an icon are about nothing else.
      if ((spot.place.told && !names.every((name) => linesIn(spot.place).includes(name))) || (isLaying && spot.place.isScroll)) return []
      const { layers } = stateOf(one)
      const exact = exactly(one, names, spot.at, isInlineAt(one, spot), layers[spot.at] ?? null, butAt)
      return exact && isPlain(spot.place, names) ? [{ to: "look", ...addressOf(spot.place), ...(exact.length && { exact }), ...hiddenIn(spot.place, spot.key) }] : []
    }
    const all = spotsOn(one).filter(({ place }) => isIts(place, isAll))
    const isHere = (spot: Spot) => isNow && spot.key === now.key
    // What is there all the time goes before what the code puts on for a while, and a style with a name before one in the tag.
    const others = all.filter((spot) => !isHere(spot) && !spot.isMaybe).toSorted((a, b) => Number(Boolean(b.place.isMade)) - Number(Boolean(a.place.isMade)) || b.at - a.at)
    const ways = [...all.filter(isHere), ...others].flatMap(way)
    // A drawing has its colour from nowhere else.
    if (isAll || ownIn(propOf(one)).isFull || (icon?.size === "size" && names.includes("color")) || (isLaying && propOf(one) === "style" && isScroll)) return ways
    const fresh = [false, true].flatMap((isLast) => [false, true].flatMap((isInTag): Look[] => {
      const exact = exactly(one, names, behind(one, isLast), isInTag || isBare || stateOf(one).isFlat, null, butAt)
      return exact ? [{ to: "look", id: el.id, prop: propOf(one), ...(isLast && { isLast }), ...(isInTag && { isInTag }), ...(exact.length && { exact }) }] : []
    }))
    return [...ways, ...fresh.slice(0, 2)]
  }

  /** All on the page that have a style, each with the tag that puts it on. */
  const wearing = (key: string, whom: string[]): HTMLElement[] => whom.flatMap((id) => Object.keys(tags[id] ?? {}).filter((prop) => isNamed(key, prop, id)).flatMap((prop) => domsOf(id).flatMap((host) => {
    const one = host.isConnected ? dressedBy(host, prop) : null
    if (one && !seats.has(one)) seats.set(one, { id, host, prop })
    return one && stateOf(one).layers.some((layer) => layer.key === key) ? [one] : []
  })))
  /** All on the page that another look of a line is seen at. Of several copies some may not have the style that it will be written into, and others say more of it. */
  const seenAt = (isAll: boolean, names: string[], one: HTMLElement): HTMLElement[] => {
    const [way] = waysTo(isAll, { dom: one, names, state: "", want: null })
    const spot = way && spotsOn(one).find(({ place }) => isAt(way, place))
    if (!way) return [one]
    const isIn = (other: Element, at: number, isInline: boolean, its: Layer | null) => names.some((name) => isOther(other, name, at, isInline, way.exact?.includes(name) ? 4 : levelOf(names), its, names))
    const all = spot ? wearing(spot.key, [...new Set([el.id, ...spot.place.by])]).filter((other) => { const { layers } = stateOf(other); const at = layers.findLastIndex(({ key }) => key === spot.key); return isIn(other, at, isInlineAt(other, { place: spot.place, at }), layers[at]) })
      : doms.flatMap((host) => {
        const other = dressedBy(host, propOf(one))
        if (!other) return []
        if (!seats.has(other)) seats.set(other, { id: el.id, host, prop: propOf(one) })
        const { isSwapped, isFlat } = stateOf(other)
        return !isSwapped && isIn(other, behind(other, Boolean(way.isLast)), Boolean(way.isInTag) || isBare || isFlat, null) ? [other] : []
      })
    return [...new Set([one, ...all])]
  }

  const isOnly = (one: Element, line: Said | null, isAll: boolean) => { const layer = line && line.dom === one ? layerBy(one, line.rule) : null; return Boolean(layer && isNamed(layer.key, propOf(one)) && isIts(layer.place, isAll) && isPlain(layer.place, [line!.name])) }
  const butFor = (isAll: boolean): But => piece.flatMap((one) => { const { layers, given } = stateOf(one); return [...given, ...(isAll ? layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : [])] })
  /** Words have letters there, and nothing else has: what stands around them does not pass any on. An icon may be a letter as well, and has its size from there. */
  const isText = /\bcss-text/.test(dom.getAttribute("class") ?? "")
  const settings = places[tagOf(el.id)]
  const icon = isLetter(dom) ? { size: "fontSize" } : dom.localName === "svg" && settings ? { size: "size" } : null
  /** What can be said of one that takes no style, but only its settings. */
  const only = icon && settings && ownIn("style").isFull ? [icon.size, "color"].filter((property) => linesOf(property).every(([, name]) => linesIn(settings).includes(name))) : null
  /** The colour of a drawing, which its lines have each for itself. */
  const inkOn = (one: Element) => { const color = stateOf(one).layers.find(({ place }) => place?.told)?.style.color; return typeof color === "string" ? color : null }
  // The code says whether a colour goes by a name. One that only looks the same does not.
  const site = { isText, isPicture: el.picture, theme: model.theme, colorValues: {}, reach: { tops: doms, isOwn: () => true }, isBlock: true, ...(content && { room: content }), ...(icon && { icon: { ...icon, ink: icon.size === "size" ? inkOn(dom) : null, ...(only && { only }) } }) }
  const without: Written["without"] = (one, names, but) => names.map((name) => saidOn(one, name, "", but)?.value ?? USUAL.find(([test]) => test.test(name))?.[1] ?? "")
  /** What the app calls the colour that is said there. */
  const paintOf = (line: Said) => { const entry = entryBy(line); const color = entry?.layer!.place?.paints?.[entry.key]; return color ? { component: "", token: color, text: color, color } : null }
  const read = (isAll: boolean): PieceLook => {
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "", but) => { const line = saidOn(one, name, state, but); return isOnly(one, line, isAll) ? { line: line!, source: null, theme: paintOf(line!) } : null }
    // What is said there by one name can be taken back line by line.
    const sourceOf: Written["sourceOf"] = (rule) => { const layer = piece.flatMap((one) => layerBy(one, rule ?? null) ?? [])[0]; return layer ? ({ says: Object.keys(layer.style).flatMap((key) => aboutOf(key).lines.map((line: string): [string, string] => [line, ""])) } as ReturnType<Written["sourceOf"]>) : null }
    const its: Written = { ...written, cascade, saidBy, sourceOf, without, unitFor: () => "px", waysTo: (goal) => waysTo(isAll, goal), isCommon: () => isAll }
    const look = readPiece(piece, its, { ...site, but: butFor(isAll), alikeBy: (names, one) => seenAt(isAll, names, one), isShared: together.length > 1 })
    // A line is as high as the code says, whatever the letters are: with larger ones it would be too low for them.
    const words = look.whose("fontSize")
    const { fontSize, lineHeight } = lookOf(words)
    const isHigh = saidOn(words, "line-height") !== null && Number.parseFloat(lineHeight) > 0
    const highFor = (size: string | null | undefined) => (isHigh && size && Number.parseFloat(size) ? `${Math.round((Number.parseFloat(lineHeight) / Number.parseFloat(fontSize)) * Number.parseFloat(size))}px` : null)
    /** The picture behind such a tag is a box of its own, and its corners stay as they are until the tag cuts them off. */
    const isCut = (sizes: (string | null | undefined)[]) => sizes.some((size) => size && Number.parseFloat(size)) && /(^|\.)ImageBackground$/.test(el.tag) && !/hidden|clip|scroll|auto/.test(lookOf(look.whose("radius")).overflow)
    const editOf: PieceLook["editOf"] = (changes, about) => {
      const edit = inPixels(look.editOf(changes, about), look)
      if (edit?.type !== "piece") return edit
      const also = (key: string, property: string, name: string, value: string | null, utilFor: (value: string) => string) => {
        const ways = value && !edit.changes[key] ? waysTo(isAll, { dom: look.whose(property), names: [name], state: "", want: null }) : []
        return ways.length ? { [key]: { css: { [name]: value }, util: utilFor(value!), ways } } : {}
      }
      const high = highFor(edit.changes["/fontSize"]?.css["font-size"])
      const cut = isCut(Object.values(edit.changes["/radius"]?.css ?? {})) ? "hidden" : null
      return { ...edit, changes: { ...edit.changes, ...also("/leading", "fontSize", "line-height", high, (value) => `leading-[${value}]`), ...also("/overflow", "radius", "overflow", cut, (value) => `overflow-${value}`) } }
    }
    const tryOn: PieceLook["tryOn"] = (given, copies) => {
      const high = given.lineHeight || icon ? null : highFor(given.fontSize)
      const isRound = isCut([given.borderTopLeftRadius, given.borderTopRightRadius, given.borderBottomLeftRadius, given.borderBottomRightRadius])
      const tried = look.tryOn({ ...given, ...(high && { lineHeight: high }), ...(isRound && { overflow: "hidden" }) }, copies)
      const { color } = tried.look
      if (icon?.size !== "size" || !color) return tried
      const inks = new Map(tried.doms.flatMap((svg) => [svg, ...svg.querySelectorAll<HTMLElement>("*")].map((line) => [line, (inkOn(svg) ?? "currentColor").toLowerCase()] as const)))
      return { doms: [...inks.keys()], look: { ...tried.look, stroke: color, fill: color }, keeps: (one, name) => (/^(stroke|fill)$/.test(name) ? one.getAttribute(name)?.toLowerCase() !== inks.get(one as HTMLElement) : !tried.doms.includes(one as HTMLElement) || tried.keeps(one, name)) }
    }
    /** What could only be said where it must not be is not there to change. */
    const isOpen = (property: string) => !/^(items|justify)$/.test(property) || waysTo(isAll, { dom: look.whose(property), names: linesOf(property).map(([, name]) => name), state: "", want: null }).length > 0
    const alikeBy: PieceLook["alikeBy"] = (property, copies) => [...new Set([property, ...(property === "fontSize" && isHigh ? ["leading"] : [])].flatMap((one) => look.alikeBy(one, copies)))]
    return { ...look, only: look.only.filter(isOpen), editOf, tryOn, alikeBy }
  }
  /** Who says what an element is given, by each property: the block itself, or the tag that puts it there as a copy. That tag as soon as it says any line of it. */
  const sayerOf = (look: PieceLook, property: string): string | null => {
    const one = look.whose(property)
    const { given, isSwapped } = stateOf(one)
    const all = linesOf(property).map(([, name]) => {
      const layer = layerBy(one, saidOn(one, name)?.rule ?? null)
      if (!isSwapped && !(layer && given.includes(layer.rule))) return layer && el.id
      return makersOf(seats.get(one)!.host).map(idOf).find((id) => id !== undefined && id !== el.id && (!layer || isNamed(layer.key, "style", id))) ?? null
    })
    return all.find((id) => id !== null && id !== el.id) ?? all.find(Boolean) ?? null
  }
  const isGiven = (properties: string[]) => { const look = read(false); return properties.length > 0 && properties.every((property) => { const by = sayerOf(look, property); return by !== null && by !== el.id }) }
  const likeOthers: Own["likeOthers"] = (properties) => {
    const look = read(false)
    const by = new Map(properties.map((property) => [property, sayerOf(look, property)]))
    return [...new Set(by.values())].flatMap((id) => {
      const its = id === null ? null : model.elements[id]
      if (!its) return []
      const said = its.id === el.id ? look : nativeOn(written, model, { el: its, dom, doms: domsOf(its.id) }, domsOf).read(false)
      const edit = said.editOf(Object.fromEntries(properties.flatMap((property) => (by.get(property) === id ? [[`/${property}`, null]] : []))), { name: nameOf(model, its), piece: "", id: its.id })
      return edit?.type === "piece" ? [edit] : []
    })
  }
  /** Everything that it looks like, whoever says that or nobody does, in the words of classes. */
  const words = () => {
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "") => {
      const line = said(one, name)
      return state ? null : { line: line ?? { dom: one, rule: null, by: { text: "", weight: 0 }, name, value: lookOf(one).getPropertyValue(name), important: false }, source: null, theme: line && paintOf(line) }
    }
    return readPiece(piece, { ...written, cascade, saidBy, unitFor: () => "px" }, site).slot.classes
  }
  /** What scrolls lays out its content in the inner box, and would not take it at all that the outer one does. */
  const INSIDE = /^(align-items|justify-content|flex-(direction|wrap)|(row|column)-gap)$/
  const isRoomy = Boolean(content) && ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].some((side) => Number.parseFloat(lookOf(dom)[side as "paddingTop"]) > 0 && !(Number.parseFloat(lookOf(content!)[side as "paddingTop"]) > 0))
  const wearer = (name: string) => (content && (INSIDE.test(name) || (!isRoomy && name.startsWith("padding-"))) ? content : dom)
  const linesAt = (): Lines => {
    const [lines, within] = [linesOn(cascade, dom), content && linesOn(cascade, content)]
    const paintAt = (name: string) => { const line = /color$/.test(name) ? said(wearer(name), name) : null; return line && paintOf(line)?.color }
    const rest = Object.fromEntries(Object.entries(lines.rest).map(([name, line]) => { const paint = paintAt(name); return [name, { ...(within && wearer(name) === content ? within.rest[name] : line), ...(paint && { paint }) }] }))
    const ink = icon?.size === "size" ? inkOn(dom) : null
    if (ink) rest.color = { ...rest.color, value: ink, seen: ink }
    return { ...lines, rest, ...(icon ? { letters: "colour" as const } : !isText && { letters: "none" as const }) }
  }
  /** Those of the theme change with it, and only a component knows which one there is now. */
  const themed = new Set(model.skin.colors.flatMap(({ name, isConst }) => (isConst ? [] : [name])))
  const colorsFor = (isAll: boolean): string[] => {
    const ways = piece.flatMap((one) => waysTo(isAll, { dom: one, names: [icon ? "color" : "background-color"], state: "", want: null }))
    const themes = ways.flatMap(({ file, of, id }) => (of === undefined ? themesBy[model.elements[id!]?.owner ?? el.file] : places[`${file}#${of}`]?.themes) ?? [])
    return model.colors.filter((name) => !themed.has(name) || themes.some((theme) => name.startsWith(`${theme}.`)))
  }
  /** What is seen of a line once the one that the block has for itself goes. Null where it has none, or a phone would show something else then than the browser. */
  const beneath = (name: string) => {
    const one = wearer(name)
    const line = saidOn(one, name)
    if (!isOnly(one, line, false)) return null
    const [web, phone] = [true, false].map((isWeb) => topOf(leftOf(one, name, entryBy(line)!.layer, []), isWeb))
    return web?.layer === phone?.layer && web?.key === phone?.key ? { value: web && (cssOf(web.key, web.layer!.style[web.key], name) ?? ""), by: web?.layer!.key, paint: web?.layer!.place?.paints?.[web.key] } : null
  }
  /** The places for lines that are to be said of the block, or to go. */
  const put = (all: Given[], words: string): ReturnType<Own["takeOn"]> => {
    const changes: Record<string, Wish> = {}
    const missed: { state: string; property: string }[] = []
    for (const { property, lines } of gathered(all)) {
      const names = lines.map(({ name }) => name)
      const one = wearer(names[0])
      // What several styles say of it does not go all at once: the one that goes before the others says it then. Another one has to say all of it.
      const top = topOf(names.flatMap((name) => topOf(entriesOn(one, name), true) ?? []), true)?.layer
      const isTop = (way: Look) => Boolean(top?.place && isAt(way, top.place))
      const isGone = lines.every(({ name, isGone }) => isGone && entryBy(saidOn(one, name))?.layer!.key === top?.key)
      const ways = waysTo(false, { dom: one, names, state: "", want: isGone ? { gone: true } : null })
      const css = Object.fromEntries(lines.map(({ name, value, ...line }) => [name, isGone || (line.isGone && isTop(ways[0]) && entryBy(saidOn(one, name))?.layer!.key === top!.key) ? null : value === "normal" && name.endsWith("-gap") ? "0px" : value]))
      // Where nobody says how high a line is, a phone has no word for that.
      if (Object.entries(css).some(([name, value]) => value !== null && !isOnPhones(name, value))) ways.length = 0
      if (!ways.length) {
        missed.push({ state: "", property })
        continue
      }
      // A colour comes with its name, where that can be said. What it is then is up to the code.
      const [{ paint }] = lines
      const isNamed = paint !== undefined && lines.every((line) => line.paint === paint) && Object.values(css).every((value) => value !== null)
      if (isNamed) for (const name of names) css[name] = ""
      const word = isGone ? undefined : isNamed ? `${PROPERTIES[property].color}-${paint}` : given(words, chainTo(property), "")?.util
      changes[`/${property}`] = { css, util: (word && (sidesOf(property) ? restated(property, word) : word)) ?? null, ...(isNamed && { color: paint }), ...(isTurned(dom, names) && { isTurned: true }), ways }
    }
    return { changes, missed }
  }
  /** What it takes for the block to look like another one, line by line, each with the places for that. */
  const takeOn: Own["takeOn"] = (lines: Lines, words: string) => {
    const isAlone = (name: string) => beneath(name)?.value === null
    const comesAs = (lines: Record<string, string>) => Object.entries(lines).every(([name, value]) => USUAL.some(([test, usual]) => test.test(name) && usual === value))
    const isBeneath = ({ name, value, paint }: Given) => { const next = beneath(name); return next?.value === value && (paint === undefined || next.paint === paint) }
    const all = linesTo(lines, linesAt(), { stands: () => false, isShared: together.length > 1, isAlone, comesAs, paints: new Set(colorsFor(false)) }).filter(({ state }) => !state).map((one) => (isBeneath(one) ? { ...one, isGone: true } : one))
    const gone = all.filter(({ isGone }) => isGone)
    // Once it has no style at all, the component puts on its own again.
    const [kept] = isApart && all.length === gone.length && isBareWithout(gone.map(({ name }) => name)) ? gathered(gone) : []
    return put(all.map((one) => (kept?.lines.includes(one) ? { ...one, isGone: false } : one)), words)
  }
  const plain = (seen: string) => (isClear(seen) ? "transparent" : (hexIn(seen) ?? seen))
  /** Whether nothing is left of the styles in its tag without these lines. */
  const isBareWithout = (names: string[]) => { const { isCode, isGiven, of } = ownIn("style"); return !isCode && !isGiven && !of && spotsOn(dom).every(({ place }) => isMine(place) && Object.keys(place.says).every((key) => aboutOf(key).lines.every((line: string) => names.includes(line)))) }
  /** What the tag says itself, whoever else has the same styles. A copy of a component is told that next to what the component says. */
  const toldHere: Own["toldHere"] = () => ({
    lines: Object.fromEntries(Object.entries(linesAt().rest).flatMap(([name, { seen }]) => { const one = wearer(name); return isNamed(layerBy(one, saidOn(one, name)?.rule ?? null)?.key, propOf(one)) ? [[name, plain(seen)]] : [] })),
    isApart,
  })
  /** What it takes for a copy of a component to look like another one, whose tag says all that is `told`. With other settings the component says other things itself, and nobody knows yet what: then the tag is told the same. */
  const likeCopy: Own["likeCopy"] = (other, lines, words, isOther) => {
    const [told, now] = [other.lines, toldHere!().lines]
    // Without any style it has all of the component's own look again, and with the first one it loses that, as the other has.
    const isSame = isApart ? !other.isApart && isBareWithout(Object.keys(now)) : other.isApart
    if (!isOther && !isSame) return takeOn(lines, words)
    const [paints, its] = [new Set(colorsFor(false)), linesAt().rest]
    return put([...new Set([...Object.keys(told), ...Object.keys(now)])].flatMap((name): Given[] => {
      const named = lines.rest[name]?.paint
      const paint = named !== undefined && paints.has(named) ? named : undefined
      if (told[name] === now[name] && (paint === undefined || paint === its[name]?.paint)) return []
      // Another style of this tag may say it once this one does not.
      const next = name in told ? null : beneath(name)
      return [{ state: "", name, value: told[name] ?? plain(lines.rest[name]?.seen ?? ""), isGone: next !== null && !isNamed(next.by, propOf(wearer(name))), ...(paint !== undefined && { paint }) }]
    }), words)
  }
  const timesOf = (whom: string[]) => [...new Set([...whom, el.id])].reduce((sum, id) => sum + timesSeen(model, model.elements[id]?.owner ?? null), 0)
  return {
    doms, read, words, takeOn, toldHere, likeCopy, isGiven, likeOthers, colorsFor, width: win.innerWidth, limit: null, isBare: false,
    theme: { ...model.theme, rem: 16 },
    lines: () => linesAt(),
    isBound: (name, state) => { const layer = state ? null : entryBy(saidOn(dom, name))?.layer; return Boolean(layer?.place && !isPlain(layer.place, [name])) },
    alike: () => (main ? [...new Set(wearing(shared[0].key, main.by))].filter((one) => !copies.has(one)) : []),
    places: main ? Math.max(2, timesOf(main.by)) : 0,
    timesFor: () => (main ? timesOf(main.by) : 1),
    hasOwn: mine.length > 0,
  }
}
