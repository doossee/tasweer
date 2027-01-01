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
import { timesSeen } from "@/lib/words"
import type { Written } from "@/lib/written"

type Place = NativeLooks["places"][string]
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
const idOf = ({ memoizedProps }: Fiber) => memoizedProps?.["data-tsv"]
/** All objects of a style, which may be a list with lists in it. */
const objectsIn = (style: unknown): Record<string, unknown>[] => (Array.isArray(style) ? style.flatMap(objectsIn) : style && typeof style === "object" ? [style as Record<string, unknown>] : [])

const isOver = (one: Entry, other: Entry, isWeb: boolean) => (isWeb && one.isInline !== other.isInline ? one.isInline : one.level !== other.level ? one.level > other.level : one.at > other.at)
const topOf = (all: Entry[], isWeb: boolean) => all.reduce<Entry | null>((best, one) => (!best || isOver(one, best, isWeb) ? one : best), null)
/** How narrow a name may be that a line is said by: with others together, or alone. */
const levelsFor = (line: string) => (FAMILIES.some(({ lines }) => lines.includes(line)) ? [1, 2, 4] : [4])

/** What a block is without any style, where that is not what the browser starts with. */
const USUAL: [RegExp, string][] = [
  [/^(padding|margin|border-.*-(width|radius))/, "0px"], [/^border-.*-style$/, "solid"], [/^background-color$/, "rgba(0, 0, 0, 0)"], [/^(background-image|box-shadow|text-transform|text-decoration-line)$/, "none"],
  [/^opacity$/, "1"], [/^(row|column)-gap$/, "normal"], [/^font-size$/, "14px"], [/^font-weight$/, "400"], [/^(font-style|letter-spacing|line-height)$/, "normal"], [/^color$/, "rgb(0, 0, 0)"],
  [/^flex-direction$/, "column"], [/^align-items$/, "stretch"], [/^justify-content$/, "flex-start"], [/^flex-wrap$/, "nowrap"],
]

/** The block whose tag is given another look: a component that takes a style gets it where it stands, and one that stands in a single place is changed in what it starts with. Null for what takes none. */
export function nativeWearer(model: Model, { tags, takes }: NativeLooks, el: ElementInfo, dom: Element | undefined, seen = new Set<string>()): ElementInfo | null {
  const component = el.component ? model.components[el.component] : null
  if (!component || seen.has(el.id)) return tags[el.id] ? el : null
  if (takes.includes(component.key) && (component.kind !== "single" || tags[el.id]?.style?.own.length)) return el
  if (component.kind !== "single") return null
  const starts = Object.values(model.elements).filter((one) => one.owner === component.key && !one.parent)
  const there = new Set(dom && starts.length > 1 ? makersOf(dom).map(idOf) : [])
  const start = starts.length > 1 ? starts.find(({ id }) => there.has(id)) : starts[0]
  return start ? nativeWearer(model, { tags, takes } as NativeLooks, start, dom, seen.add(el.id)) : null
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
  /** What scrolls holds the rest in a box of its own, and the room around that is said of this one. */
  const content = told.contentContainerStyle && dom.childElementCount === 1 ? (dom.firstElementChild as HTMLElement) : null
  const piece = content ? [dom, content] : [dom]
  const propOf = (one: Element) => (one === content ? "contentContainerStyle" : "style")
  const ownIn = (prop: string): NonNullable<NativeLooks["tags"][string][string]> => told[prop] ?? { own: [] }
  const isNamed = (key: string | undefined, prop: string) => { const { own, of } = ownIn(prop); return key !== undefined && (own.includes(key) || Boolean(of?.some((table) => key.startsWith(`${table}.`)))) }
  const isMine = ({ by }: Place) => by.every((id) => ids.has(id))

  const keyOf = (style: object) => win.__tasweerLook?.of(style)
  const layerOf = (style: Record<string, unknown>): Layer => {
    const key = keyOf(style)
    const place = key === undefined ? undefined : places[key]
    return { style, key, place, isInline: place ? !place.isMade : !Object.isFrozen(style), rule: {} as PageRule }
  }
  const known = new Map<Element, { layers: Layer[]; given: But; told: But }>()
  /** All that an element has its look from, in the order that it is put on. `told` is what its tag says, and `given` what whoever uses the component has said of it. */
  const readOn = (one: Element) => {
    const makers = makersOf(one)
    // Some of them only tell others something, and have no look: a provider of a language.
    const all = objectsIn(makers.find((maker) => "style" in (maker.memoizedProps ?? {}) || idOf(maker))?.memoizedProps?.style)
    const outers = makersOf(dom)
    const mine = outers.findLastIndex((maker) => idOf(maker) === el.id)
    const isIt = one === dom || one === content
    const { own: keys, maybe = [], isSafe } = ownIn(propOf(one))
    const told = isIt ? objectsIn(outers[mine]?.memoizedProps?.[propOf(one)]) : []
    const own = told.filter(keyOf)
    // Some make one object of all that they are told, and then it is not known any more. Where that comes before the block itself, the code has to say what it is told.
    const lost = (own.length || !isIt ? own : keys.flatMap((key): Record<string, unknown>[] => { const made = maybe.includes(key) ? undefined : win.__tasweerLook?.by(key); return made ? [made] : [] })).filter((style) => !all.includes(style))
    if (isSafe && isIt && all.length > 1 && !keyOf(all.at(-1)!) && Object.keys(all.at(-1)!).every((key) => /^(padding|margin)(Top|Right|Bottom|Left)$/.test(key))) all.pop()
    const sum: Record<string, unknown> = Object.assign({}, ...lost)
    const at = lost.length ? all.findIndex((style) => !keyOf(style) && Object.keys(sum).some((key) => style[key] === sum[key])) : -1
    const styles = at < 0 ? all : [...all.slice(0, at), ...lost, Object.fromEntries(Object.entries(all[at]).filter(([key, value]) => sum[key] !== value)), ...all.slice(at + 1)]
    const layers = styles.map((style) => ({ ...layerOf(style), ...(lost.includes(style) && { isInline: true }) }))
    const outer = new Set(one === dom && ownIn("style").isGiven ? outers.slice(mine + 1).flatMap(({ memoizedProps }) => objectsIn(memoizedProps?.style)) : [])
    const isGiven = ({ style, key }: Layer) => outer.has(style) && !isNamed(key, "style")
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
  const waysTo = (isAll: boolean, { dom: one, names, state, want }: Pick<Parameters<Written["waysTo"]>[0], "dom" | "names" | "state" | "want">): Way[] => {
    if (state) return []
    const but: But = [...stateOf(one).given, ...(isAll ? stateOf(one).layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : [])]
    const tops = names.map((name) => saidOn(one, name, "", but))
    const now = entryBy(tops.find((line) => line !== null) ?? null)?.layer ?? null
    const isNow = now !== null && isNamed(now.key, propOf(one)) && isIts(now.place, isAll) && isPlain(now.place, names)
    if (want && "gone" in want) return isNow ? [{ to: "look", ...addressOf(now.place!) }] : []
    const way = (spot: Spot): Way[] => {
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
    const fresh = [false, true].flatMap((isLast) => [false, true].flatMap((isInTag): Way[] => {
      const exact = exactly(one, names, behind(isLast), isInTag, null, but)
      return exact ? [{ to: "look", id: el.id, prop: propOf(one), ...(isLast && { isLast }), ...(isInTag && { isInTag }), ...(exact.length && { exact }) }] : []
    }))
    return [...ways, ...fresh.slice(0, 2)]
  }

  const isOnly = (one: Element, line: Said | null, isAll: boolean) => { const layer = line && line.dom === one ? layerBy(one, line.rule) : null; return Boolean(layer && isNamed(layer.key, propOf(one)) && isIts(layer.place, isAll) && isPlain(layer.place, [line!.name])) }
  const butFor = (isAll: boolean): But => piece.flatMap((one) => { const { layers, given } = stateOf(one); return [...given, ...(isAll ? layers.flatMap(({ place, rule }) => (place && isMine(place) ? [rule] : [])) : [])] })
  /** Words have letters there, and nothing else has: what stands around them does not pass any on. */
  const isText = /\bcss-text/.test(dom.getAttribute("class") ?? "")
  const site = { isText, theme: model.theme, colorValues: model.colorValues, reach: { tops: doms, isOwn: () => true }, isBlock: true, ...(content && { room: content }) }
  const without: Written["without"] = (one, names, but) => names.map((name) => saidOn(one, name, "", but)?.value ?? USUAL.find(([test]) => test.test(name))?.[1] ?? "")
  const read = (isAll: boolean): PieceLook => {
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "", but) => { const line = saidOn(one, name, state, but); return isOnly(one, line, isAll) ? { line: line!, source: null, theme: null } : null }
    // What is said there by one name can be taken back line by line.
    const sourceOf: Written["sourceOf"] = (rule) => { const layer = piece.flatMap((one) => layerBy(one, rule ?? null) ?? [])[0]; return layer ? ({ says: Object.keys(layer.style).flatMap((key) => aboutOf(key).lines.map((line: string): [string, string] => [line, ""])) } as ReturnType<Written["sourceOf"]>) : null }
    const its: Written = { ...written, cascade, saidBy, sourceOf, without, unitFor: () => "px", waysTo: (goal) => waysTo(isAll, goal), isCommon: () => isAll }
    const alikeBy = () => [...new Set([...doms, ...(isAll && main ? main.by.flatMap(domsOf) : [])])] as HTMLElement[]
    const look = readPiece(piece, its, { ...site, but: butFor(isAll), ...(piece.length < 2 && { alikeBy }), isShared: together.length > 1 })
    return { ...look, editOf: (changes, about) => inPixels(look.editOf(changes, about), look) }
  }
  /** Everything that it looks like, whoever says that or nobody does, in the words of classes. */
  const words = () => {
    const saidBy: Written["saidBy"] = (one, name, _tops, state = "") =>
      state ? null : { line: said(one, name) ?? { dom: one, rule: null, by: { text: "", weight: 0 }, name, value: lookOf(one).getPropertyValue(name), important: false }, source: null, theme: null }
    return readPiece(piece, { ...written, cascade, saidBy, unitFor: () => "px" }, site).slot.classes
  }
  const linesAt = (): Lines => ({ ...linesOn(cascade, dom), ...(!isText && { letters: "none" as const }) })
  /** What it takes for the block to look like another one, line by line, each with the places for that. */
  const takeOn: Own["takeOn"] = (lines: Lines, words: string) => {
    const isAlone = (name: string) => { const line = saidOn(dom, name); return isOnly(dom, line, false) && !saidOn(dom, name, "", [line!.rule]) }
    const comesAs = (lines: Record<string, string>) => Object.entries(lines).every(([name, value]) => USUAL.some(([test, usual]) => test.test(name) && usual === value))
    const changes: Record<string, Wish> = {}
    const missed: { state: string; property: string }[] = []
    const all = linesTo(lines, linesAt(), { stands: () => false, isShared: together.length > 1, isAlone, comesAs }).filter(({ state, name, value, isGone }) => !state && (isGone || isOnPhones(name, value)))
    for (const { property, lines } of gathered(all)) {
      const names = lines.map(({ name }) => name)
      const css = Object.fromEntries(lines.map(({ name, value, isGone }) => [name, isGone ? null : value]))
      const isGone = Object.values(css).every((value) => value === null)
      const ways = waysTo(false, { dom, names, state: "", want: isGone ? { gone: true } : null })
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
    doms, read, words, takeOn, width: win.innerWidth, limit: null, isBare: false,
    theme: { ...model.theme, rem: 16 },
    lines: () => linesAt(),
    isBound: (name, state) => { const layer = state ? null : entryBy(saidOn(dom, name))?.layer; return Boolean(layer?.place && !isPlain(layer.place, [name])) },
    alike: () => (main ? [...new Set(main.by.flatMap(domsOf))].filter((one) => !copies.has(one)) as HTMLElement[] : []),
    places: main ? Math.max(2, timesOf(main.by)) : 0,
    timesFor: () => (main ? timesOf(main.by) : 1),
    hasOwn: mine.length > 0,
  }
}
