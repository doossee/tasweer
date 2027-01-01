// What a visitor notices about the pictures of a page: one that does not open, keeps the page waiting, is blurred or out of shape, and one that says nothing to those who cannot see it.
import { useEffect, useState } from "react"

import { findNamed, weighPictures, type Model, type Weight } from "@/lib/api"
import { isDrawing } from "@/lib/drawings"
import { isFlutter } from "@/lib/flutter"
import { lighter } from "@/lib/lighter"
import { bentTo, fileName, holderOf, hostOf, isImage, isOneOfMany, seenUrl, sourceOf, spotOf, tooWide, widthOn } from "@/lib/photos"
import { fiberOf, type Fiber, type Tree } from "@/lib/tree"

/** In the order in which they matter to a visitor. */
export const FLAWS = ["closed", "heavy", "blurred", "bent", "far", "silent"] as const
export type Flaw = (typeof FLAWS)[number]

type Size = { width: number; height: number }
/** A picture with something wrong about it. `doms` are all the places on the page where it is the same, the first one before others. */
export type Flawed = Omit<Weight, "heavy"> & { key: string; src: string; doms: Element[]; size: Size | null; /** A lighter file can take its place. */ light: boolean; /** What the page makes of it. */ shown: Size | null }
export type Audit = { flaws: Record<Flaw, Flawed[]>; /** How many pictures the page has. */ total: number; /** Some of them are still on their way. */ waits: boolean }

type Page = { doc: Document; tree: Tree }
type Seen = { dom: Element; src: string; /** The block of the code that shows it. */ id: string }
/** The same picture in the same block is asked about once, however many times a list shows it. */
const keyOf = ({ src, id }: Seen) => `${id} ${src}`

/** Pictures of the page that its code shows. Those that are drawn in the code have no file that something could be wrong with. */
const picturesOn = (model: Model, { doc, tree }: Page): Seen[] =>
  [...doc.body.querySelectorAll(":not(svg, svg *)")].flatMap((dom) => {
    const src = isDrawing(dom) ? null : sourceOf(dom)
    const id = src && holderOf(model, tree, dom, null)?.id
    return id && model.elements[id] ? [{ dom, src, id }] : []
  })

/** Sizes by the address and the weight: another file may come to be under the same address. Null for one that does not open. */
const sizes = new Map<string, Size | null>()
const coming = new Set<string>()
/** The size, when it is known already. Otherwise it is found out, and `then` is told. */
function sizeOf(key: string, src: string, then: () => void): Size | null | undefined {
  if (!sizes.has(key) && !coming.has(key)) {
    const image = new Image()
    const done = (size: Size | null) => {
      sizes.set(key, size)
      coming.delete(key)
      then()
    }
    image.onload = () => done({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => done(null)
    coming.add(key)
    image.src = src
  }
  return sizes.get(key)
}

/** Whoever cannot see it hears nothing of it. An empty description is one too: it says that the picture is only there for its looks. */
const isSilent = (dom: Element) => isImage(dom) && !dom.matches("[alt], [aria-label], [aria-labelledby], [title], [role=none], [role=presentation], [aria-hidden=true], [aria-hidden=true] *")
/** Words for a picture of an app on React Native. */
const WORDS = ["alt", "accessibilityLabel", "aria-label", "accessibilityLabelledBy", "aria-labelledby"]
/** Such an app says with one of these that a picture has nothing to tell. */
const UNTOLD: Record<string, unknown[]> = { accessible: [false], "aria-hidden": [true], accessibilityElementsHidden: [true], importantForAccessibility: ["no", "no-hide-descendants"], role: ["none", "presentation"], accessibilityRole: ["none"] }
/** Its page has an empty description for every picture without one, and only its code knows better. What other things stand on is there for its looks. */
function isMute(dom: Element): boolean {
  let id: unknown
  const told: Record<string, unknown>[] = []
  // A tag hands on to others what it was told, the sign of its place in the code too.
  for (let fiber: Fiber | null | undefined = fiberOf(dom); fiber; fiber = fiber.return) {
    const props = fiber.memoizedProps
    if (!props?.["data-tsv"]) continue
    if (props["data-tsv"] !== (id ??= props["data-tsv"])) break
    if (props.source != null) told.push(props)
  }
  const isTold = (props: Record<string, unknown>) => props.children != null || WORDS.some((name) => props[name] != null) || Object.entries(UNTOLD).some(([name, values]) => values.includes(props[name]))
  return told.length > 0 && !told.some(isTold) && !dom.closest("[aria-hidden=true]")
}

/** From here on a picture holds the page back. Same as in packages/tasweer/src/assets.js. */
const HEAVY = 1 << 20

export async function audit(model: Model, page: Page, again: () => void): Promise<Audit> {
  const seen = picturesOn(model, page)
  const own = [...new Set(seen.map(({ src }) => src).filter((src) => src.startsWith("/")))]
  const away = [...new Map(seen.filter(({ src }) => hostOf(src)).map((one) => [keyOf(one), one.dom]))].flatMap(([key, dom]) => {
    const spot = spotOf(dom, page.tree)
    return spot ? [{ key, spot }] : []
  })
  const [weighed, named] = await Promise.all([own.length ? weighPictures(own) : [], away.length ? findNamed(away.map(({ spot }) => spot)) : []])
  const weights = new Map(weighed.map((weight, i) => [own[i], weight]))
  /** What a server sends has its place there, and only what the code itself takes from another site can come from the project. */
  const strange = new Set(away.flatMap(({ key }, i) => (named[i] ? key : [])))
  const found = Object.fromEntries(FLAWS.map((flaw) => [flaw, new Map<string, Flawed>()])) as Record<Flaw, Map<string, Flawed>>
  let waits = false
  for (const one of seen) {
    const { dom, src, id } = one
    const { bytes = null, heavy: light = false, itself, moves } = weights.get(src) ?? {}
    /** `key` is what makes two of them the same to the person: the picture itself, or its place in the code. */
    const add = (flaw: Flaw, key: string, size: Size | null = null, shown: Size | null = null) => {
      const same = found[flaw].get(key)
      if (same) same.doms.push(dom)
      else found[flaw].set(key, { key, src, doms: [dom], size, bytes, itself, moves, light, shown })
    }
    // What an app says to those who cannot see it is not on its page.
    if (!isFlutter(model) && (model.theme.native ? isMute(dom) : isSilent(dom))) add("silent", id)
    // The page has taken one of several files, and it alone knows which one and what has come of that.
    if (isOneOfMany(dom)) {
      const { complete, naturalWidth } = dom as HTMLImageElement
      if (complete && !naturalWidth) add("closed", src)
      continue
    }
    const url = seenUrl(model, src)
    const size = sizeOf(`${url} ${bytes}`, url, again)
    waits ||= size === undefined
    if (bytes !== null && bytes >= HEAVY) add("heavy", src, size)
    if (size === null) add("closed", src)
    if (size && strange.has(keyOf(one))) add("far", src, size)
    if (!size?.width || !size.height) continue
    const wide = tooWide(dom, src, size)
    if (wide) add("blurred", src, size, { width: wide, height: Math.round((wide * size.height) / size.width) })
    const shown = bentTo(dom, src, size)
    if (shown) add("bent", id, size, shown)
  }
  const flaws = Object.fromEntries(FLAWS.map((flaw) => [flaw, [...found[flaw].values()]])) as Audit["flaws"]
  flaws.heavy.sort((a, b) => b.bytes! - a.bytes!)
  return { flaws, total: seen.length, waits }
}

/** The page has taken an edit by then. */
const LANDED = 900
/** A page that changes all the time is not looked at more often than this, and a large one less often: that takes a moment. */
const [PAUSE, REST] = [400, 10]

/** What is wrong with the pictures of the page that is open, for as long as somebody looks at that. */
export function useAudit(model: Model, page: Page | undefined): Audit | null {
  const [found, setFound] = useState<Audit | null>(null)
  const { doc, tree } = page ?? {}
  useEffect(() => setFound(null), [doc])
  useEffect(() => {
    if (!doc?.body || !tree) return
    let [gone, busy, timer, pause] = [false, false, 0, PAUSE]
    const look = async () => {
      busy = true
      const start = performance.now()
      const next = await audit(model, { doc, tree }, soon).catch(() => null)
      pause = Math.max(PAUSE, (performance.now() - start) * REST)
      busy = false
      if (!gone && next) setFound(next)
    }
    const soon = () => {
      if (!gone) timer ||= window.setTimeout(() => ((timer = 0), busy ? soon() : void look()), pause)
    }
    void look()
    const later = setTimeout(soon, LANDED)
    const watch = new MutationObserver(soon)
    watch.observe(doc, { subtree: true, childList: true, attributeFilter: ["src", "srcset", "alt", "class"] })
    return () => {
      gone = true
      clearTimeout(timer)
      clearTimeout(later)
      watch.disconnect()
    }
  }, [doc, tree, model])
  return found
}

export type Light = { src: string; file: File; was: number }
/** Lighter files for those that need them, each for the widest of its places. One after another: a photo takes a lot of room while it is open. */
export async function lightenAll(heavy: Flawed[]): Promise<Light[]> {
  const all: Light[] = []
  for (const { src, bytes, itself, size, doms, light } of heavy) {
    if (!light || !size) continue
    const file = await lighter({ url: src, name: fileName(src), bytes: bytes!, itself }, Math.max(...doms.map((dom) => widthOn(dom, size)))).catch(() => null)
    if (file) all.push({ src, file, was: bytes! })
  }
  return all
}
