// The look of a block in an app on React Native. No stylesheet says it there: the code hands objects to its tags, `style={[styles.card, { margin: 8 }]}`, and the page knows where each of them comes from.
import { aboutOf, cssOf, FAMILIES, isOnPhones } from "tasweer/native"

import type { EditInput, ElementInfo, Model, NativeLooks, Way, Wish } from "@/lib/api"
import { INHERITED, isTurned, type But, type PageRule, type Said } from "@/lib/cascade"
import { gathered, linesOn, linesTo, type Lines } from "@/lib/lines"
import type { Block, DomsOf, Own } from "@/lib/own"
import { readPiece, type PieceLook } from "@/lib/pieces"
import { chainTo, given } from "@/lib/properties"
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
/** All objects of a style, which may be a list with lists in it. */
const objectsIn = (style: unknown): Record<string, unknown>[] => (Array.isArray(style) ? style.flatMap(objectsIn) : style && typeof style === "object" ? [style as Record<string, unknown>] : [])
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

/**
 * The block whose tag is given another look: a component that takes a style gets it where it stands, and one that stands in a single place is changed in what it starts with. Null for what takes none.
 * `<Link asChild>` gives its place to what is in it, and has a look of its own only as far as the other one leaves it that.
 */
export function nativeWearer(model: Model, looks: NativeLooks, el: ElementInfo, dom: Element | undefined, seen = new Set<string>()): ElementInfo | null {
  const { tags, takes } = looks
  const styleOf = ({ id }: ElementInfo) => tags[id]?.style
  if (styleOf(el)?.isLost) { const around = model.elements[el.parent!]; return styleOf(around) ? around : null }
  const heir = el.props.asChild && !seen.has(el.id) ? Object.values(model.elements).find(({ parent }) => parent === el.id) : undefined
  if (heir && !styleOf(heir)?.isLost) {
    const its = nativeWearer(model, looks, heir, dom, new Set([...seen, el.id]))
    if (!its || styleOf(its)?.own.length || !styleOf(el)?.own.length) return its
  }
  const component = el.component ? model.components[el.component] : null
  if (!component || seen.has(el.id)) return tags[el.id] ? el : null
  if (takes.includes(component.key) && (component.kind !== "single" || styleOf(el)?.own.length)) return el
  if (component.kind !== "single") return null
  const starts = Object.values(model.elements).filter((one) => one.owner === component.key && !one.parent)
  const there = new Set(dom && starts.length > 1 ? makersOf(dom).map(idOf) : [])
  const start = starts.length > 1 ? starts.find(({ id }) => there.has(id)) : starts[0]
  return start ? nativeWearer(model, looks, start, dom, new Set([...seen, el.id])) : null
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
  const { places, tags } = written.native!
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
  const isNamed = (key: string | undefined, prop: string, id = el.id) => { const { own, of } = ownIn(prop, id); return key !== undefined && (own.includes(key) || Boolean(of?.some((table) => key.startsWith(`${table}.`)))) }
  const isMine = ({ by }: Place) => by.every((id) => ids.has(id))

  const keyOf = (style: object) => win.__tasweerLook?.of(style)
  const layerOf = (style: Record<string, unknown>): Layer => {
    const key = keyOf(style)
    const place = key === undefined ? undefined : places[key]
    return { style, key, place, isInline: place ? !place.isMade : !Object.isFrozen(style), rule: {} as PageRule }
  }
  type State = { layers: Layer[]; given: But; told: But }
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
    const { own: keys, maybe = [], isSafe, isOver, isGiven: takes } = ownIn(prop, id)
    const told = seat ? objectsIn(outers[mine]?.memoizedProps?.[prop]) : []
    const own = told.filter(keyOf)
    // Some hand on a copy of each one that they are told.
    const copied: typeof own = []
    const all = shown.map((style) => { const one = keyOf(style) ? undefined : own.find((one) => !shown.includes(one) && !copied.includes(one) && isCopy(style, one)); if (one) copied.push(one); return one ?? style })
    const given = one === host && takes ? outers.slice(mine + 1).flatMap(({ memoizedProps }) => objectsIn(memoizedProps?.style)) : []
    // Some make one object of all that they are told, and then it is not known any more. Where that comes before the block itself, the code has to say what it is told.
    const isMerged = (style: Record<string, unknown>) => { const keys = Object.keys(style); return keys.length > 0 && all.some((whole) => !keyOf(whole) && keys.every((key) => whole[key] === style[key])) }
    const lost = [...(own.length || !seat ? own : keys.flatMap((key): Record<string, unknown>[] => { const made = maybe.includes(key) ? undefined : win.__tasweerLook?.by(key); return made ? [made] : [] })), ...given.filter(isMerged)].filter((style) => !all.includes(style))
    if (isSafe && seat && all.length > 1 && !keyOf(all.at(-1)!) && Object.keys(all.at(-1)!).every((key) => /^(padding|margin)(Top|Right|Bottom|Left)$/.test(key))) all.pop()
    const sum: Record<string, unknown> = Object.assign({}, ...lost)
    const at = lost.length ? all.findIndex((style) => !keyOf(style) && Object.keys(sum).some((key) => style[key] === sum[key])) : -1
    const rest = Object.fromEntries(Object.entries(all[at] ?? {}).filter(([key, value]) => sum[key] !== value))
    const styles = at < 0 ? all : [...all.slice(0, at), ...(isOver ? [rest, ...lost] : [...lost, rest]), ...all.slice(at + 1)]
    const layers = styles.map((style) => ({ ...layerOf(style), ...((lost.includes(style) || copied.includes(style)) && { isInline: true }) }))
    const outer = new Set(given)
    const isGiven = ({ style, key }: Layer) => outer.has(style) && !isNamed(key, "style", id)
    const rules = (some: Layer[]) => some.map(({ rule }) => rule)
    return { layers, given: rules(layers.filter(isGiven)), told: rules(layers.filter((layer) => (told.includes(layer.style) || lost.includes(layer.style)) && !isGiven(layer))) }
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
  const entryBy = (line: Said | null) => (line ? topOf(entriesOn(line.dom, line.name).filter(({ layer }) => layer!.rule === line.rule), true) : null)
  const cascade = { ...written.cascade, said, saidOn }

  /** The styles of the code that an attribute names, each with where it stands now. One that the page does not have may come yet, or it is put on in a way that cannot be seen. */
  type Spot = { key: string; place: Place; at: number; isMaybe: boolean }
  const spotsOn = (one: Element): Spot[] => {
    const prop = propOf(one)
    const { own, maybe = [] } = ownIn(prop)
    const { layers } = stateOf(one)
    const there = layers.flatMap(({ key, place }, at) => (place && isNamed(key, prop) ? [{ key: key!, place, at, isMaybe: !own.includes(key!) || maybe.includes(key!) }] : []))
    return [...there, ...own.flatMap((key) => (places[key] && !maybe.includes(key) && !there.some((spot) => spot.key === key) ? [{ key, place: places[key], at: layers.length, isMaybe: false }] : []))]
  }
  const spots = piece.flatMap(spotsOn)
  const mine = spots.filter(({ place }) => isMine(place))
  const long = ({ place }: Spot) => Object.keys(place.says).length
  const shared = spots.filter(({ place }) => !isMine(place)).toSorted((a, b) => Number(a.isMaybe) - Number(b.isMaybe) || long(b) - long(a))
  const main = shared[0]?.place ?? null
  /** What another look goes to: styles of this block alone, or some that all who share the main one have. */
  const isIts = (place: Place | undefined, isAll: boolean): place is Place => Boolean(place) && isMine(place!) === !isAll && (!isAll || place!.by.every((id) => main!.by.includes(id) || ids.has(id)))
  /** Whether the code says it in words there, and does not work it out. */
  const isPlain = ({ says }: Place, names: string[]) => Object.keys(says).every((key) => says[key] === 1 || !aboutOf(key).lines.some((line: string) => names.includes(line)))

  /** Whether a line counts once it is said there by a name of this level, in the browser as well as on a phone. `its` is what the same style has said before. */
  const wins = (one: Element, name: string, at: number, isInline: boolean, level: number, its: Layer | null, but: But) => {
    const line: Entry = { layer: null, at, level, key: "", isInline }
    const others = entriesOn(one, name, but).filter(({ layer }) => layer !== its)
    return others.every((other) => (other.level === level && at > other.at) || [true, false].every((isWeb) => isOver(line, other, isWeb)))
  }
  /** The lines that have to be said by names of their own for that. Null where that is not enough. */
  const exactly = (one: Element, names: string[], at: number, isInline: boolean, its: Layer | null, but: But): string[] | null => {
    const fits = (name: string, level: number) => wins(one, name, at, isInline, level, its, but)
    if (!names.every((name) => fits(name, 4))) return null
    return names.filter((name) => !levelsFor(name).every((level) => fits(name, level)))
  }
  const addressOf = ({ file, of, id, prop, nth }: Place) => (of === undefined ? { id, prop, nth } : { file, of })

  /** The places for another look, the best one first. With `isAll` it is one of all that share a style, and otherwise of this block alone. */
  const waysTo = (isAll: boolean, { dom: one, names, state, want }: Pick<Parameters<Written["waysTo"]>[0], "dom" | "names" | "state" | "want">): Look[] => {
    if (state) return []
    const but: But = [...stateOf(one).given, ...(isAll ? stateOf(one).layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : [])]
    // Several lines may be said in different places. The one that goes before the others has them all from now on.
    const now = topOf(names.flatMap((name) => topOf(entriesOn(one, name, but), true) ?? []), true)?.layer ?? null
    const isNow = now !== null && isNamed(now.key, propOf(one)) && isIts(now.place, isAll) && isPlain(now.place, names)
    if (want && "gone" in want) return isNow ? [{ to: "look", ...addressOf(now.place!) }] : []
    const way = (spot: Spot): Look[] => {
      const { layers } = stateOf(one)
      const exact = exactly(one, names, spot.at, !spot.place.isMade, layers[spot.at] ?? null, but)
      return exact && isPlain(spot.place, names) ? [{ to: "look", ...addressOf(spot.place), ...(exact.length && { exact }) }] : []
    }
    const all = spotsOn(one).filter(({ place }) => isIts(place, isAll))
    const isHere = (spot: Spot) => isNow && spot.key === now.key
    // What is there all the time goes before what the code puts on for a while, and a style with a name before one in the tag.
    const others = all.filter((spot) => !isHere(spot) && !spot.isMaybe).toSorted((a, b) => Number(Boolean(b.place.isMade)) - Number(Boolean(a.place.isMade)) || b.at - a.at)
    const ways = [...all.filter(isHere), ...others].flatMap(way)
    if (isAll) return ways
    // A new one comes behind what the tag says already, and before what whoever uses the component says.
    const { layers, given: outer, told: own } = stateOf(one)
    const spots = spotsOn(one)
    const after = spots.filter(({ at }) => at === layers.length).length
    const end = outer.length ? layers.findIndex(({ rule }) => outer.includes(rule)) - 0.5 : layers.length
    const isLater = (layer: Layer) => spots.some(({ key, isMaybe }) => isMaybe && key === layer.key)
    const behind = (isLast: boolean) => {
      const at = after ? layers.length : layers.findLastIndex((layer) => own.includes(layer.rule) && (isLast || !isLater(layer)))
      return at >= 0 ? at + 0.5 : Math.min(end, ...layers.flatMap(({ rule }, i) => (own.includes(rule) ? [i - 0.5] : [])))
    }
    const fresh = [false, true].flatMap((isLast) => [false, true].flatMap((isInTag): Look[] => {
      const exact = exactly(one, names, behind(isLast), isInTag, null, but)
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
    const spot = way && spotsOn(one).find(({ place }) => { const at: Partial<Look> = addressOf(place); return (["id", "prop", "nth", "file", "of"] as const).every((part) => at[part] === way[part]) })
    const isIn = ({ layers }: State, at: number, other: Element) => names.some((name) => wins(other, name, at, !spot!.place.isMade, way.exact?.includes(name) ? 4 : levelOf(names), layers[at], []))
    const all = spot ? wearing(spot.key, [...new Set([el.id, ...spot.place.by])]).filter((other) => isIn(stateOf(other), stateOf(other).layers.findIndex(({ key }) => key === spot.key), other))
      : doms.flatMap((host) => {
        const other = dressedBy(host, propOf(one))
        if (!other) return []
        if (!seats.has(other)) seats.set(other, { id: el.id, host, prop: propOf(one) })
        const isGiven = (name: string) => { const top = topOf(entriesOn(other, name), true); return Boolean(top && top.level >= levelOf(names) && stateOf(other).given.includes(top.layer!.rule)) }
        return names.every(isGiven) ? [] : [other]
      })
    return [...new Set([one, ...all])]
  }

  const isOnly = (one: Element, line: Said | null, isAll: boolean) => { const layer = line && line.dom === one ? layerBy(one, line.rule) : null; return Boolean(layer && isNamed(layer.key, propOf(one)) && isIts(layer.place, isAll) && isPlain(layer.place, [line!.name])) }
  const butFor = (isAll: boolean): But => piece.flatMap((one) => { const { layers, given } = stateOf(one); return [...given, ...(isAll ? layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : [])] })
  /** Words have letters there, and nothing else has: what stands around them does not pass any on. */
  const isText = /\bcss-text/.test(dom.getAttribute("class") ?? "")
  const site = { isText, isPicture: el.picture, theme: model.theme, colorValues: model.colorValues, reach: { tops: doms, isOwn: () => true }, isBlock: true, ...(content && { room: content }) }
  const without: Written["without"] = (one, names, but) => names.map((name) => saidOn(one, name, "", but)?.value ?? USUAL.find(([test]) => test.test(name))?.[1] ?? "")
  const read = (isAll: boolean): PieceLook => {
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "", but) => { const line = saidOn(one, name, state, but); return isOnly(one, line, isAll) ? { line: line!, source: null, theme: null } : null }
    // What is said there by one name can be taken back line by line.
    const sourceOf: Written["sourceOf"] = (rule) => { const layer = piece.flatMap((one) => layerBy(one, rule ?? null) ?? [])[0]; return layer ? ({ says: Object.keys(layer.style).flatMap((key) => aboutOf(key).lines.map((line: string): [string, string] => [line, ""])) } as ReturnType<Written["sourceOf"]>) : null }
    const its: Written = { ...written, cascade, saidBy, sourceOf, without, unitFor: () => "px", waysTo: (goal) => waysTo(isAll, goal), isCommon: () => isAll }
    const look = readPiece(piece, its, { ...site, but: butFor(isAll), alikeBy: (names, one) => seenAt(isAll, names, one), isShared: together.length > 1 })
    // A line is as high as the code says, whatever the letters are: with larger ones it would be too low for them.
    const words = look.whose("fontSize")
    const { fontSize, lineHeight } = lookOf(words)
    const isHigh = saidOn(words, "line-height") !== null && Number.parseFloat(lineHeight) > 0
    const highFor = (size: string | null | undefined) => (isHigh && size && Number.parseFloat(size) ? `${Math.round((Number.parseFloat(lineHeight) / Number.parseFloat(fontSize)) * Number.parseFloat(size))}px` : null)
    const editOf: PieceLook["editOf"] = (changes, about) => {
      const edit = inPixels(look.editOf(changes, about), look)
      const high = edit?.type === "piece" && !edit.changes["/leading"] ? highFor(edit.changes["/fontSize"]?.css["font-size"]) : null
      const ways = high ? waysTo(isAll, { dom: words, names: ["line-height"], state: "", want: null }) : []
      return edit?.type === "piece" && ways.length ? { ...edit, changes: { ...edit.changes, "/leading": { css: { "line-height": high }, util: `leading-[${high}]`, ways } } } : edit
    }
    const tryOn: PieceLook["tryOn"] = (given, copies) => { const high = given.lineHeight ? null : highFor(given.fontSize); return look.tryOn(high ? { ...given, lineHeight: high } : given, copies) }
    return { ...look, editOf, tryOn }
  }
  /** Who says what an element is given, by each property: the block itself, or the tag that puts it there as a copy. */
  const sayerOf = (look: PieceLook, property: string): string | null => {
    const one = look.whose(property)
    const layer = layerBy(one, saidOn(one, look.nameOf(property))?.rule ?? null)
    if (!layer || !stateOf(one).given.includes(layer.rule)) return layer && el.id
    return makersOf(seats.get(one)!.host).map(idOf).find((id) => id !== undefined && id !== el.id && isNamed(layer.key, "style", id)) ?? null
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
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "") =>
      state ? null : { line: said(one, name) ?? { dom: one, rule: null, by: { text: "", weight: 0 }, name, value: lookOf(one).getPropertyValue(name), important: false }, source: null, theme: null }
    return readPiece(piece, { ...written, cascade, saidBy, unitFor: () => "px" }, site).slot.classes
  }
  /** What scrolls lays out its content in the inner box, and would not take it at all that the outer one does. */
  const INSIDE = /^(align-items|justify-content|flex-(direction|wrap)|(row|column)-gap)$/
  const isRoomy = Boolean(content) && ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].some((side) => Number.parseFloat(lookOf(dom)[side as "paddingTop"]) > 0 && !(Number.parseFloat(lookOf(content!)[side as "paddingTop"]) > 0))
  const wearer = (name: string) => (content && (INSIDE.test(name) || (!isRoomy && name.startsWith("padding-"))) ? content : dom)
  const linesAt = (): Lines => {
    const [lines, within] = [linesOn(cascade, dom), content && linesOn(cascade, content)]
    const rest = within ? Object.fromEntries(Object.entries(lines.rest).map(([name, line]) => [name, wearer(name) === content ? within.rest[name] : line])) : lines.rest
    return { ...lines, rest, ...(!isText && { letters: "none" as const }) }
  }
  /** What it takes for the block to look like another one, line by line, each with the places for that. */
  const takeOn: Own["takeOn"] = (lines: Lines, words: string) => {
    const isAlone = (name: string) => { const one = wearer(name); const line = saidOn(one, name); return isOnly(one, line, false) && !saidOn(one, name, "", [line!.rule]) }
    const comesAs = (lines: Record<string, string>) => Object.entries(lines).every(([name, value]) => USUAL.some(([test, usual]) => test.test(name) && usual === value))
    const changes: Record<string, Wish> = {}
    const missed: { state: string; property: string }[] = []
    const all = linesTo(lines, linesAt(), { stands: () => false, isShared: together.length > 1, isAlone, comesAs }).filter(({ state }) => !state)
    for (const { property, lines } of gathered(all)) {
      const names = lines.map(({ name }) => name)
      const css = Object.fromEntries(lines.map(({ name, value, isGone }) => [name, isGone ? null : value]))
      const isGone = Object.values(css).every((value) => value === null)
      // Where nobody says how high a line is, a phone has no word for that.
      const isKnown = lines.every(({ name, value, isGone }) => isGone || isOnPhones(name, value))
      const ways = isKnown ? waysTo(false, { dom: wearer(names[0]), names, state: "", want: isGone ? { gone: true } : null }) : []
      if (!ways.length) {
        missed.push({ state: "", property })
        continue
      }
      const word = isGone ? undefined : given(words, chainTo(property), "")?.util
      changes[`/${property}`] = { css, util: (word && (sidesOf(property) ? restated(property, word) : word)) ?? null, ...(isTurned(dom, names) && { isTurned: true }), ways }
    }
    return { changes, missed }
  }
  const timesOf = (whom: string[]) => [...new Set([...whom, el.id])].reduce((sum, id) => sum + timesSeen(model, model.elements[id]?.owner ?? null), 0)
  return {
    doms, read, words, takeOn, isGiven, likeOthers, width: win.innerWidth, limit: null, isBare: false,
    theme: { ...model.theme, rem: 16 },
    lines: () => linesAt(),
    isBound: (name, state) => { const layer = state ? null : entryBy(saidOn(dom, name))?.layer; return Boolean(layer?.place && !isPlain(layer.place, [name])) },
    alike: () => (main ? [...new Set(wearing(shared[0].key, main.by))].filter((one) => !copies.has(one)) : []),
    places: main ? Math.max(2, timesOf(main.by)) : 0,
    timesFor: () => (main ? timesOf(main.by) : 1),
    hasOwn: mine.length > 0,
  }
}
