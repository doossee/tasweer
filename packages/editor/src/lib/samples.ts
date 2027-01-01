// Samples of a component in all that it can look like, over the page that it stands on. The page makes them itself, so they have its data, its theme and all else that is around the component.
import type * as ReactOf from "react"
import type { Root } from "react-dom/client"

import { SITE, type ComponentInfo, type Shapes } from "@/lib/api"
import { isClear } from "@/lib/colors"
import { madeUpAll } from "@/lib/madeup"
import { reactIn } from "@/lib/marks"
import { loneCell, openingOf, sectionsOf, type Look, type Section } from "@/lib/stage"
import { HOST_TAGS, lookOf, PORTAL, type Fiber } from "@/lib/tree"

type Say = (key: unknown, ...more: unknown[]) => unknown
/** What the site keeps its phrases in. */
type Phrases = { language?: string; store?: { data?: Record<string, object> }; getFixedT(language: null, spaces?: string[]): Say }
/** What a page has to make samples with. */
type Kit = { React: typeof ReactOf; createRoot(at: Element, options?: object): Root; components: Record<string, (() => Promise<unknown>) | undefined>; phrases?(): Promise<Phrases | null> }

const kits = new WeakMap<Document, Promise<Kit | null>>()
/** Null for a page that cannot make any: another framework has built it, or it cannot be asked. */
export function kitOf(doc: Document): Promise<Kit | null> {
  let kit = kits.get(doc)
  if (!kit) {
    kit = new Promise((done) => {
      const script = Object.assign(doc.createElement("script"), { type: "module", src: `${SITE}@id/__x00__virtual:tasweer-samples` })
      script.onload = () => done((doc.defaultView as (Window & { tasweerSamples?: Kit }) | null)?.tasweerSamples ?? null)
      script.onerror = () => done(null)
      doc.head.append(script)
    })
    kits.set(doc, kit)
  }
  return kit
}

/** The words of the page for a phrase. Where they are not to be had, what the code itself has in their place is said. */
export async function sayerOf({ phrases }: Kit): Promise<Say> {
  const all = await phrases?.().catch(() => null)
  if (all) return all.getFixedT(null, Object.keys(all.store?.data?.[all.language ?? ""] ?? {}))
  return (key, ...more) => more.flatMap((one) => (typeof one === "string" ? [one] : ((one as { defaultValue?: string } | null)?.defaultValue ?? [])))[0] ?? String(key).split(/[.:]/).at(-1)
}

const PROVIDER = 10
type Provided = { type: unknown; value: unknown }
/** What stands around something on a page: elements, and what the code gives to all that is in a place, a theme or a language. */
type Surroundings = { dom: Element | null; around: Provided[] }
/** A place where a component stands, with what it is told there. */
export type Copy = Surroundings & { id?: string; type: unknown; props: Record<string, unknown> }

/** The first element that a component has drawn. None for one that shows itself over the page: its samples would all lie in one place. */
function drawnBy(fiber: Fiber): Element | null {
  for (let one = fiber.child; one; one = one.sibling) {
    const dom = one.tag === PORTAL ? null : HOST_TAGS.has(one.tag) ? (one.stateNode as Element) : drawnBy(one)
    if (dom) return dom
  }
  return null
}

/** The outermost elements that are seen of what React has made: in the place where that stands, and over the page, where a window is. */
export function seenOf(first: Fiber | null): { here: Element[]; over: Element[] } {
  const found = { here: [] as Element[], over: [] as Element[] }
  const walk = (first: Fiber | null, isOver: boolean) => {
    for (let fiber = first; fiber; fiber = fiber.sibling) {
      const dom = HOST_TAGS.has(fiber.tag) ? (fiber.stateNode as Element) : null
      const isAbove = isOver || fiber.tag === PORTAL || Boolean(dom && lookOf(dom).position === "fixed")
      const { width = 0, height = 0 } = dom?.getBoundingClientRect() ?? {}
      // What holds a window often has no size itself.
      if (dom && (isAbove ? dom.getClientRects().length : width && height)) found[isAbove ? "over" : "here"].push(dom)
      else walk(fiber.child, isAbove)
    }
  }
  walk(first, false)
  return found
}

/** Goes through all that React has made on a page, and is told by `take` when that is enough. */
function visit(doc: Document, take: (fiber: Fiber, around: Provided[]) => boolean | void) {
  const walk = (first: Fiber | null, around: Provided[]): boolean => {
    for (let fiber = first; fiber; fiber = fiber.sibling) {
      if (take(fiber, around)) return true
      if (walk(fiber.child, fiber.tag === PROVIDER ? [...around, { type: fiber.type, value: fiber.memoizedProps?.value }] : around)) return true
    }
    return false
  }
  for (const at of [doc, ...doc.querySelectorAll("body, body > *")]) if (walk(reactIn(at), [])) return
}

const isSeen = (dom: Element | null) => Boolean(dom?.isConnected && dom.getClientRects().length)
const isUnder = (fiber: Fiber, top: Fiber): boolean => Boolean(fiber.return && (fiber.return === top || fiber.return === top.alternate || isUnder(fiber.return, top)))
/** Where a component stands on the page: the copy that `near` is a part of, or that has been taken before, or the first one that is seen. */
export function copyOn(doc: Document, isCopy: (id: string) => boolean, near: Element | null, before?: string): Copy | null {
  const found: Copy[] = []
  let last: Fiber | null = null
  visit(doc, (fiber, around) => {
    const id = fiber.memoizedProps?.["data-tsv"]
    if (typeof id !== "string" || HOST_TAGS.has(fiber.tag) || !isCopy(id)) return
    // It may hand all that it is told on to a part of it, and that is no other copy.
    if (last?.memoizedProps?.["data-tsv"] === id && isUnder(fiber, last)) return
    last = fiber
    const dom = drawnBy(fiber)
    if (isSeen(dom)) found.push({ id, type: fiber.elementType, props: fiber.memoizedProps!, around, dom })
  })
  return found.find(({ dom }) => near && (dom!.contains(near) || near.contains(dom))) ?? found.find(({ id }) => id === before) ?? found[0] ?? null
}
/** What stands around the pages of the site. A component that is not on this one gets its theme and its language from there. */
function amid(doc: Document): Surroundings {
  const main = doc.querySelector("main, [role=main]")
  let place: Surroundings = { dom: null, around: [] }
  visit(doc, (fiber, around) => {
    if (!HOST_TAGS.has(fiber.tag) || (place.dom && fiber.stateNode !== main)) return
    place = { dom: fiber.stateNode as Element, around }
    return !main || place.dom === main
  })
  return place
}

const nothing = () => {}
const NOTHING = {}
/** What a sample is told: the same as the copy, without what is only about that one, and nothing that it does reaches the page. */
export const toldLike = (props: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(props).flatMap(([name, value]) => (/^(ref|id|autoFocus|className|style|data-tsv)$/.test(name) ? [] : [[name, typeof value === "function" && /^on[A-Z]/.test(name) ? nothing : value]])))

/** They do more than hold what is in them, and are repeated as boxes that do not. */
const LIVELY = /^(details|dialog|form|label|a|button|select|iframe|object|video|audio|canvas|picture)$|-/
/** It takes no part in the layout. What it says of that would still be read by whoever looks for the boxes around something. */
const BOXLESS = "display:contents!important;position:static!important;overflow:visible!important;transform:none!important"
/** All that is around an element on its page, the outermost first. */
export function outerOf(dom: Element | null): Element[] {
  const outer: Element[] = []
  for (let one = dom?.parentElement; one && !/^(body|html)$/.test(one.localName); one = one.parentElement) outer.unshift(one)
  return outer
}
/** The tag of an element that can stand for this one and does nothing. */
export const quietTag = ({ localName, namespaceURI, ownerDocument }: Element) => (LIVELY.test(localName) || namespaceURI !== ownerDocument.body.namespaceURI ? "div" : localName)
/** Makes an element go by the names of another one, for the rules that name what is around a component. */
export function liken(dom: HTMLElement, to: Element) {
  const names = [...to.attributes].filter(({ name }) => /^(class|id|dir|lang|data-(?!tsv|samples|cell|look).+)$/.test(name))
  for (const { name } of [...dom.attributes]) if (name !== "style" && !names.some((one) => one.name === name)) dom.removeAttribute(name)
  for (const { name, value } of names) if (dom.getAttribute(name) !== value) dom.setAttribute(name, value)
  const style = `${to.getAttribute("style") ?? ""};${BOXLESS}`
  if (dom.getAttribute("style") !== style) dom.setAttribute("style", style)
}
/** The colour that something stands on. */
export function paperUnder(dom: Element | null, doc: Document): string {
  for (let at = dom?.parentElement ?? doc.body; at; at = at.parentElement!) {
    const { backgroundColor } = lookOf(at)
    if (!isClear(backgroundColor)) return backgroundColor
  }
  return "#fff"
}
/** Over all that is on the page now, and under what will be opened: a list of a sample can still be seen. */
const above = (doc: Document) => [...doc.body.querySelectorAll("*")].reduce((most, dom) => Math.max(most, Number(lookOf(dom).zIndex) || 0), 0) + 1

const same = (a: Record<string, unknown>, b: Record<string, unknown>) => a === b || (Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((name) => a[name] === b[name]))
const isAlike = (a: Copy, b: Copy) => a.type === b.type && same(a.props, b.props) && a.around.length === b.around.length && a.around.every((one, i) => same(one, b.around[i]))

/** The name of what catches the errors of the samples: they are nothing that the site does wrong. */
export const GUARD = "TasweerGuard"
/** The element that one of the samples stands in, without its caption. */
export const ONE = "tasweer-one"
type Make = (type: unknown, props: object | null, ...children: unknown[]) => ReactOf.ReactElement
type Guarded = { instead: ReactOf.ReactNode; turn: number; children?: ReactOf.ReactNode }
/** Shows something `instead` of what fails. Another sample, or other data, is another `turn`. */
const guardIn = (React: typeof ReactOf) => ({ [GUARD]: class extends React.Component<Guarded, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  componentDidUpdate(was: Guarded) {
    if (this.state.failed && was.turn !== this.props.turn) this.setState({ failed: false })
  }
  render() {
    return this.state.failed ? this.props.instead : this.props.children
  }
} })[GUARD]
const LACK = "Не показать без данных"
const CAPTION = { display: "block", font: "12px/16px system-ui", letterSpacing: 0, textTransform: "none", textAlign: "start", opacity: 0.65 }
/** So much of the room around it a component takes that is as wide as its place. */
const WIDE = 0.9

/** What a component is told until something is seen of it: what it cannot do without, all that it can be told, and to be open. */
type Way = { isFull?: boolean; isOpen?: boolean }
const WAYS: Way[] = [{}, { isFull: true }, { isOpen: true }, { isFull: true, isOpen: true }]

/** Why nothing is seen of a component by itself: it cannot do without data, or it shows itself over the page. */
export type Lack = "data" | "place" | null
export type Samples = ReturnType<typeof samplesOver>
export function samplesOver(doc: Document, { React, createRoot }: Kit, say: Say = String) {
  const h = React.createElement as unknown as Make
  const Guard = guardIn(React)
  const icon = ({ size, ...props }: { size?: unknown }) => h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, ...props, ...(size !== undefined && { width: size, height: size }) }, h("path", { d: "M12 5v14M5 12h14" }))
  const plus = icon({})
  const Icon = (props: object) => icon({ size: 16, ...props })
  const means = { win: doc.defaultView as unknown as typeof globalThis, now: Date.now(), icon: icon({ size: 16 }), Icon, say }

  const holder = doc.createElement("tasweer-over")
  Object.assign(holder.style, { position: "fixed", inset: "0", overflow: "auto", display: "block", zIndex: String(above(doc)) })
  const at = doc.createElement("tasweer-samples")
  at.dataset.samples = ""
  at.style.display = "contents"
  const root = createRoot(at, { onCaughtError: nothing })
  /** What the samples show, without what stands around them, and without what is said in their place. */
  const seenNow = () => {
    const found = { here: [] as Element[], over: [] as Element[] }
    const walk = (first: Fiber | null) => {
      for (let fiber = first; fiber; fiber = fiber.sibling) {
        if (!HOST_TAGS.has(fiber.tag) || (fiber.stateNode as Element).localName !== ONE) walk(fiber.child)
        else for (const [where, doms] of Object.entries(seenOf(fiber.child))) found[where as "here"].push(...doms.filter((dom) => !dom.hasAttribute("data-lack")))
      }
    }
    walk(reactIn(at))
    return found
  }
  /** What shows itself over the page is seen there, as it is when it opens, and nothing of what the samples lie in. */
  const lieOver = (isAlone: boolean) => Object.assign(holder.style, isAlone ? { background: "none", visibility: "hidden", pointerEvents: "none" } : { background: holder.dataset.paper ?? "", visibility: "", pointerEvents: "" })
  type Draw = (isAll: boolean, way: Way) => ReactOf.ReactNode
  /** One sample comes first. It stays alone where it shows itself over the page, since all others would lie in the same place, and where nothing is seen of it, it is told more. */
  const Samples = ({ draw }: { draw: Draw }) => {
    const [isAll, setAll] = React.useState(false)
    const [way, setWay] = React.useState(0)
    // Before anything of it is painted.
    React.useLayoutEffect(() => {
      const { here, over } = seenNow()
      const isAlone = !isAll && !here.length && over.length > 0
      lieOver(isAlone)
      if (isAlone) return over.forEach((dom) => dom.hasAttribute("data-samples") || dom.setAttribute("data-samples", ""))
      if (isAll) return
      if (!here.length && way + 1 < WAYS.length) return setWay(way + 1)
      setAll(true)
      if (!here.length) setWay(0)
    })
    return draw(isAll, WAYS[way])
  }
  let wraps: HTMLElement[] = []
  /** Puts the samples among the same elements as the copy. */
  const settle = (dom: Element | null) => {
    const outer = outerOf(dom)
    const names = outer.map(quietTag)
    if (!holder.isConnected || names.join() !== wraps.map((one) => one.localName).join()) {
      wraps = names.map((name) => doc.createElement(name))
      ;[holder, ...wraps, at].reduce((outer, inner) => (outer.replaceChildren(inner), inner))
      if (!holder.isConnected) doc.body.append(holder)
    }
    wraps.forEach((one, i) => liken(one, outer[i]))
    const paper = paperUnder(dom, doc)
    if (holder.dataset.paper === paper) return
    holder.dataset.paper = paper
    if (holder.style.background !== "none") holder.style.background = paper
  }

  let shown: { copy: Copy; spec: string } | null = null
  let made: { of: object; ways: Record<string, unknown>[] } | null = null
  let turn = 0
  return {
    holder,
    /** @param plain what the component is, where no copy of it stands on the page; `id` is what the samples go by there, if it stands anywhere in the code, and `shapes` what it can be told */
    show(component: ComponentInfo, look: Look, copy: Copy | null, { type, id, shapes = NOTHING }: { type: unknown; id?: string; shapes?: Shapes }) {
      const now: Copy = copy ?? { type, id, ...amid(doc), props: {} }
      // The same things each time, or whatever holds on to them would start anew.
      if (made?.of !== shapes) made = { of: shapes, ways: [false, true].map((isFull) => madeUpAll(shapes, { ...means, isFull })) }
      const [needed, full] = made.ways
      const sections = sectionsOf(component, look)
      const spec = JSON.stringify([component.name, sections])
      settle(now.dom)
      if (shown?.spec === spec && isAlike(shown.copy, now)) return
      shown = { copy: now, spec }
      turn++
      const live = copy && toldLike(copy.props)
      const hasIcon = String(copy?.props.size ?? component.cva?.defaults.size ?? "").startsWith("icon")
      const room = copy?.dom?.parentElement?.clientWidth ?? 0
      const { width = 0 } = copy?.dom?.getBoundingClientRect() ?? {}
      const wide = room > 0 && width > room * WIDE ? Math.round(width) : null
      const guarded = (instead: ReactOf.ReactNode, sample: ReactOf.ReactNode) => h(Guard, { instead, turn }, h(React.Suspense, { fallback: null }, sample))
      const lack = h("tasweer-note", { "data-lack": "", style: CAPTION }, LACK)
      // One sample alone needs no words that tell it from others.
      const isLone = sections.length === 1 && sections[0].cells.length === 1
      const drawn = (sections: Section[], { isFull, isOpen }: Way) => sections.map(({ title, cells }) =>
        h("tasweer-row", { key: title, style: { display: "block" } },
          !isLone && h("tasweer-note", { style: { ...CAPTION, fontWeight: 600, padding: "0 12px 4px" } }, title),
          h("tasweer-cells", { style: { display: "flex", flexWrap: "wrap", alignItems: "end", gap: 4 } },
            cells.map(({ id, label, look, props: told, more, icon, children }) => {
              const props = { ...told, ...(isOpen && openingOf(component)) }
              const made = isFull ? full : needed
              const { placeholder: _, ...own } = props as Record<string, unknown>
              const inside = icon ? plus : children
              const make = (told: object, inside: ReactOf.ReactNode) => h(now.type, { ...told, "data-tsv": now.id }, ...(inside === null ? [] : [inside]))
              const tries = [
                ...(live ? [make({ ...live, ...own }, icon === hasIcon ? null : inside)] : []),
                ...[...(Object.keys(made).length ? [{ ...more, ...made }] : []), more, {}].flatMap((more) => [...new Set([inside, null])].map((inside) => make({ ...more, ...props }, inside))),
              ]
              return h("tasweer-cell", { key: id, "data-cell": id, "data-look": JSON.stringify(look), style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", justifyItems: "start", gap: 8, padding: 12, boxSizing: "border-box", maxWidth: "100%", width: wide ? wide + 24 : undefined } },
                // A line of a list has its dot from the list that it stands in.
                h(ONE, { style: { display: "block", maxWidth: "100%", width: wide ? "100%" : undefined, visibility: "visible", pointerEvents: "auto", listStyle: copy ? undefined : "none" } },
                  tries.reduceRight<ReactOf.ReactNode>(guarded, lack)),
                !isLone && h("tasweer-note", { style: CAPTION }, label))
            }))))
      const draw: Draw = (isAll, way) =>
        h("tasweer-rows", { style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 32, padding: 32, boxSizing: "border-box", width: "100%" } },
          ...drawn(isAll ? sections : [{ title: sections[0].title, cells: [loneCell(component, look)] }], way))
      root.render(now.around.reduceRight((inside, { type, value }) => h(type, { value }, inside), h(Samples, { draw })))
    },
    lack(): Lack {
      const cells = [...at.querySelectorAll(ONE)]
      if (!cells.length) return null
      if (cells.every((cell) => cell.querySelector("[data-lack]"))) return "data"
      const { here, over } = seenNow()
      return here.length || over.length ? null : "place"
    },
    stop() {
      holder.remove()
      // React may be drawing right now.
      setTimeout(() => root.unmount())
    },
  }
}

/** What is seen by itself, without words. */
const PICTURED = "svg, img, picture, canvas, video, iframe, input, textarea, select, button, hr"
/** It has its look, its effects and its first data by then. */
const DRAWN = 60
/** Nothing has come of it by then. */
const PATIENCE = 300
/** What a component may be told, and what stands between its tags. */
export type Trial = { told: Record<string, unknown>; inside?: string }
/**
 * Tries a component of the site where its pages have their content, but apart from them, so nobody sees it.
 * @returns the first trial that has something to look at, or else the first that has drawn anything. Null when none has, and undefined when the page cannot try it.
 */
export async function firstSeen<T extends Trial>(doc: Document, key: string, trials: T[]): Promise<T | null | undefined> {
  const kit = await kitOf(doc)
  const type = await kit?.components[key]?.().catch(() => null)
  if (!kit || !type) return undefined
  const { React, createRoot } = kit
  const h = React.createElement as unknown as Make
  const Guard = guardIn(React)
  const at = doc.createElement("div")
  const root = createRoot(at, { onCaughtError: nothing })
  const { around } = amid(doc)
  let turn = 0
  const draw = ({ told, inside }: Trial) => new Promise<boolean>((done) => {
    const isDrawn = () => at.childNodes.length > 0
    const Ends = ({ after, children }: { after: number; children?: ReactOf.ReactNode }) => {
      React.useEffect(() => void setTimeout(() => (isDrawn() || !children) && done(isDrawn()), after), [])
      return children
    }
    setTimeout(() => done(isDrawn()), PATIENCE)
    const sample = h(Guard, { instead: h(Ends, { after: 0 }), turn }, h(React.Suspense, { fallback: null }, h(type, told, ...(inside === undefined ? [] : [inside]))))
    root.render(around.reduceRight((inside, { type, value }) => h(type, { value }, inside), h(Ends, { key: turn++, after: DRAWN }, sample)))
  })
  let first: T | null = null
  for (const trial of trials) {
    if (!(await draw(trial))) continue
    if (at.textContent!.trim() || at.querySelector(PICTURED)) return end(trial)
    first ??= trial
  }
  return end(first)

  function end(found: T | null) {
    root.unmount()
    return found
  }
}
