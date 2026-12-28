// A picture that is larger than its frame: what the frame shows of it, and what it will show once the picture has been moved.
import { useEffect, useReducer, useRef, useState } from "react"

import type { Say } from "@/App"
import { keptUrl, SITE, type EditInput, type Model, type Slot, type Whole } from "@/lib/api"
import { slotOf } from "@/lib/kinds"
import { trimmed, type Region } from "@/lib/lighter"
import { fileName, isImage, sourceOf, spotOf, type Goal, type Spot } from "@/lib/photos"
import { keep } from "@/lib/pictures"
import { preview } from "@/lib/preview"
import { conditionFor, limitOf, spotAt } from "@/lib/properties"
import { useStyle } from "@/lib/style"
import { isOpen, lookOf, type Rect, type Tree } from "@/lib/tree"

export type Size = { width: number; height: number }
/** Shares of what is cut off, in per cent: those on the left and at the top. */
export type At = { x: number; y: number }
export type Cut = {
  /** What the picture is seen through. */
  frame: Rect
  /** All of it, with what is cut off. */
  whole: Rect
  at: At
}
export const cssOf = ({ x, y }: At) => `${x}% ${y}%`

/** So little of a picture is not missed, and there is no reason to move it. */
const LITTLE = 0.03

const across = (r: Rect) => ({ x: r.right - r.left, y: r.bottom - r.top })
/** A place in the words of a style, "20%" or "12px", as a share of the room for moving. */
const shareOf = (said: string, room: number) => (said.endsWith("%") ? Number.parseFloat(said) : /^-?[\d.]+px$/.test(said) && room ? (Number.parseFloat(said) / room) * 100 : 50)

/** How a picture of this size lies in a frame that it fills, or where it keeps its own size times `zoom`. Null when nothing worth the trouble is cut off. */
export function cutOf(frame: Rect, { width, height }: Size, place: string | At, zoom?: number): Cut | null {
  const box = across(frame)
  const by = zoom ?? Math.max(box.x / width, box.y / height)
  /** Less than nothing on the side where the picture is larger. */
  const room = { x: box.x - width * by, y: box.y - height * by }
  if (room.x > -box.x * LITTLE && room.y > -box.y * LITTLE) return null
  const [x, y = "50%"] = typeof place === "string" ? place.split(" ") : []
  const at = typeof place === "string" ? { x: shareOf(x, room.x), y: shareOf(y, room.y) } : place
  const [left, top] = [frame.left + (room.x * at.x) / 100, frame.top + (room.y * at.y) / 100]
  return { frame, whole: { left, top, right: left + width * by, bottom: top + height * by }, at }
}

/** Where a picture is once it has been pulled so far. Its ends and the middle `hold` it within so many pixels. */
export function pulled({ frame, whole, at }: Cut, dx: number, dy: number, hold = 0): At {
  const [box, all] = [across(frame), across(whole)]
  const go = (room: number, was: number, by: number) => {
    if (Math.abs(room) < 1 || !by) return was
    const next = Math.max(0, Math.min(100, was + (by / room) * 100))
    return [0, 50, 100].find((end) => Math.abs(((next - end) / 100) * room) < hold) ?? next
  }
  return { x: go(box.x - all.x, at.x, dx), y: go(box.y - all.y, at.y, dy) }
}

/** What to keep of a picture so that the frame shows the same as now, while the picture lies in it the way it did `before`. As much as there can be. */
export function regionOf({ frame, whole, at }: Cut, before: At, { width, height }: Size): Region {
  const [box, all] = [across(frame), across(whole)]
  const keep = (box: number, all: number, now: number, then: number) => {
    if (all - box < 1) return [0, all]
    const [hidden, share] = [((all - box) * now) / 100, then / 100]
    const size = Math.min(all, share > 0 ? box + hidden / share : all, share < 1 ? (all - hidden - share * box) / (1 - share) : all)
    return [hidden - share * (size - box), size]
  }
  const [left, wide] = keep(box.x, all.x, at.x, before.x)
  const [top, high] = keep(box.y, all.y, at.y, before.y)
  return { left: (left / all.x) * width, top: (top / all.y) * height, width: (wide / all.x) * width, height: (high / all.y) * height }
}

/** Sizes of pictures by their address: the page does not tell those of the ones behind its blocks. */
const sizes = new Map<string, Size>()
export async function learn(src: string): Promise<Size> {
  const image = new Image()
  image.src = src
  await image.decode()
  const size = { width: image.naturalWidth, height: image.naturalHeight }
  sizes.set(src, size)
  return size
}
export function sizeOf(dom: Element): Size | null {
  if (!isImage(dom)) return sizes.get(sourceOf(dom) ?? "") ?? null
  const { naturalWidth: width, naturalHeight: height } = dom as HTMLImageElement
  return width && height ? { width, height } : null
}

/** An element of a page that has been loaded anew still stands in the old one, which nobody sees any more. */
const isSeen = (dom: Element) => dom.isConnected && Boolean(dom.ownerDocument.defaultView)

/** What the frame of a picture on the page shows of it, now or if it lay another way. Null when it shows all of it. */
export function cutOn(dom: Element, at?: At | null, size = sizeOf(dom)): Cut | null {
  if (!size || !isSeen(dom)) return null
  const style = lookOf(dom)
  const own = isImage(dom)
  const rect = dom.getBoundingClientRect()
  const zoom = rect.width / (dom as HTMLElement).offsetWidth || 1
  const inset = (side: "Left" | "Top" | "Right" | "Bottom") => (Number.parseFloat(style[`border${side}Width`]) + (own ? Number.parseFloat(style[`padding${side}`]) : 0)) * zoom
  const frame = { left: rect.left + inset("Left"), top: rect.top + inset("Top"), right: rect.right - inset("Right"), bottom: rect.bottom - inset("Bottom") }
  if (frame.right <= frame.left || frame.bottom <= frame.top) return null
  if (own) return /^(cover|none)$/.test(style.objectFit) ? cutOf(frame, size, at ?? style.objectPosition, style.objectFit === "none" ? zoom : undefined) : null
  // Of several pictures one over another the last is the one that is seen, and the others are veils.
  const last = (all: string) => all.split(", ").at(-1)!
  return last(style.backgroundSize) === "cover" && last(style.backgroundAttachment) !== "fixed" ? cutOf(frame, size, at ?? last(style.backgroundPosition)) : null
}

const CORNERS = [["Top", "Left"], ["Top", "Right"], ["Bottom", "Right"], ["Bottom", "Left"]] as const
/** How round the corners are of what is seen of a picture: its own, or those of a box around it that cuts it there. In the order of CSS. */
export function roundOf(dom: Element, seen: Rect): number[] {
  const boxes = [dom]
  for (let box = dom.parentElement; box && box !== dom.ownerDocument.body; box = box.parentElement) if (lookOf(box).overflow !== "visible") boxes.push(box)
  const { x, y } = across(seen)
  return CORNERS.map(([v, h]) => {
    const [side, end] = [v.toLowerCase() as "top" | "bottom", h.toLowerCase() as "left" | "right"]
    const all = boxes.map((box) => {
      const rect = box.getBoundingClientRect()
      const [given] = lookOf(box)[`border${v}${h}Radius`].split(" ")
      return Math.abs(rect[side] - seen[side]) < 1 && Math.abs(rect[end] - seen[end]) < 1 ? Number.parseFloat(given) * (given.endsWith("%") ? rect.width / 100 : 1) : 0
    })
    return Math.min(Math.max(...all), x / 2, y / 2)
  })
}

/** Whether an address of the page is that of a file of the project. */
const isAt = (src: string, file: string) => encodeURI(`/${file}`).endsWith(src.split("?")[0].slice(SITE.length - 1))
/** What a picture of the page has been cut from, until that is in the files. */
const wholeOf = (model: Model, src: string | null): Whole | null => (src && model.edits.find((e) => e.picture?.whole && isAt(src, e.picture.file!))?.picture!.whole) || null

/** What can be moved in a frame: the picture that is there, or the larger one that it was cut from. */
export function cutIn(dom: Element, model: Model): Cut | null {
  const whole = wholeOf(model, sourceOf(dom))
  return whole ? cutOn(dom, whole.at, whole) : cutOn(dom)
}

/** The same while the page changes. */
export function useCut(dom: Element | null | undefined, model: Model): Cut | null {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const style = useStyle(dom ?? undefined, model)
  const src = dom && !isImage(dom) ? sourceOf(dom) : null
  useEffect(() => {
    if (src && !sizes.has(src)) learn(src).then(again, () => {})
    if (!dom || !isImage(dom)) return
    dom.addEventListener("load", again)
    return () => dom.removeEventListener("load", again)
  }, [dom, src])
  return dom && style ? cutIn(dom, model) : null
}

/** A picture that is being moved. Its place goes to the classes of its element, or, where they are not only about this picture, to a file that is cut for it. */
export type Framing = {
  dom: Element
  /** Everywhere that the page shows it on the move. A screen that lays it in a way of its own stays as it is. */
  doms: Element[]
  /** What was selected then: it is over once something else is. */
  by: string | null
  /** The page itself has no more of it than what was cut out before. */
  drawn: boolean
  /** It is one file for all screens, while a look that is changed on this one would be for such screens only. */
  forAll: boolean
} & ({ slot: Slot; whole: null } | { slot: null; whole: Uncut; over: Spot; index: number; /** How the code lays any picture there. */ laid: At })
/** All of a picture, from which a part is going to be cut. `at` is what was seen of it, unless the page tells that. */
export type Uncut = Size & { file: File; src: string; kept?: string; at?: At }

/** What a file with several pictures in it says at its start, by its kind. */
const FRAMES: Record<string, string> = { "image/png": "acTL", "image/webp": "ANIM", "image/avif": "avis" }
/** A drawing is made by its code, and one that moves would stop. */
async function isWhole(file: Blob) {
  const start = new TextDecoder("latin1").decode(await file.slice(0, 1 << 16).arrayBuffer())
  return /svg|gif/.test(file.type) || (file.type in FRAMES && start.includes(FRAMES[file.type]))
}

const cssNameOf = (dom: Element) => (isImage(dom) ? "objectPosition" : "backgroundPosition")

const PROBE = "tasweer-probe"
/** Whether a class has a say in where the picture lies: the site may have settled that in a stronger way. */
function yields(dom: Element, layered: boolean): boolean {
  const css = cssNameOf(dom)
  if ((dom as HTMLElement).style[css]) return false
  const style = dom.ownerDocument.createElement("style")
  const rule = `.${PROBE} { object-position: 1% 1%; background-position: 1% 1%; transition: none !important }`
  style.textContent = layered ? `@layer utilities { ${rule} }` : rule
  dom.ownerDocument.head.append(style)
  dom.classList.add(PROBE)
  const yes = lookOf(dom)[css] === "1% 1%"
  dom.classList.remove(PROBE)
  style.remove()
  return yes
}

const PATIENCE = 3000
/** The page has another picture there, and has loaded it. */
async function arrived(dom: Element, was: string | null) {
  for (const until = Date.now() + PATIENCE; isSeen(dom) && Date.now() < until; await new Promise(requestAnimationFrame)) {
    const src = sourceOf(dom)
    if (src && src !== was && (!isImage(dom) || (dom as HTMLImageElement).complete)) return
  }
}

type Options = {
  model: Model
  /** The page on the screen that is worked with, and the width of that screen. */
  tree: Tree | undefined
  width: number
  entered: string | null
  /** What is selected. */
  current: string | null
  say: Say
  stage(edit: EditInput): Promise<Model | null>
  photos: { locate(over: Spot, instead: (why: string) => void): Promise<number | null>; put(files: File[], goal: Goal): Promise<unknown> }
  /** All copies of an element, on the screens that a change made on this one is for. */
  everywhere(id: string): Element[]
  /** Claude is asked for what cannot be done by hand. */
  ask(text: string): void
}

/** Moves pictures in their frames. */
export function useFraming({ model, tree, width, entered, current, say, stage, photos, everywhere, ask }: Options) {
  const [now, setNow] = useState<Framing | null>(null)
  const framing = now && now.by === current && isSeen(now.dom) ? now : null
  const selected = useRef(current)
  selected.current = current

  /** The classes of an element that is only this picture, in one place of the page. */
  const slotFor = (dom: Element): Slot | null => {
    const node = tree?.byDom.get(dom)
    const el = node && model.elements[node.id]
    return el && !el.component && node.doms.includes(dom) && tree!.byId.get(el.id)!.length === 1 && isOpen(model, el.owner, entered) ? slotOf(model, el) : null
  }
  const stuck = (why: string) => say(why, false, { label: "Поручить Claude", run: () => ask("Сдвинь эту картинку в рамке, чтобы было видно ") })

  return {
    now: framing,
    async start(dom: Element) {
      const src = sourceOf(dom)
      const size = src && (sizeOf(dom) ?? (await learn(src).catch(() => null)))
      if (!size) return
      const slot = model.theme.on && slotFor(dom)
      if (slot && yields(dom, model.theme.any)) {
        const place = (one: Element) => lookOf(one)[cssNameOf(dom)]
        const doms = everywhere(tree!.byDom.get(dom)!.id).filter((one) => place(one) === place(dom))
        return setNow({ dom, doms, by: current, slot, whole: null, drawn: false, forAll: false })
      }
      const over = tree && spotOf(dom, tree)
      if (!over) return
      if (!src.startsWith("/")) return stuck("Эта картинка лежит на другом сайте, здесь её не сдвинуть")
      const from = wholeOf(model, src)
      const at = from ? keptUrl(from.kept) : src
      const blob = await fetch(at).then((r) => (r.ok ? r.blob() : null), () => null)
      if (!blob) return say("Файл этой картинки не открывается", true)
      if (await isWhole(blob)) return stuck("Рисунки SVG и анимацию здесь не сдвинуть")
      const index = await photos.locate(over, stuck)
      if (index === null || selected.current !== current) return
      const file = new File([blob], from?.name ?? fileName(src), { type: blob.type })
      const whole = { ...(from ?? size), file, src: at }
      setNow({ dom, doms: [dom], by: current, slot: null, whole, over, index, laid: cutOn(dom, null, whole)?.at ?? { x: 50, y: 50 }, drawn: Boolean(from), forAll: Boolean(limitOf(width, model.theme)) })
    },
    /** Shows it on the page in another place, or puts it back. */
    show(css: string | null) {
      if (!framing || framing.drawn) return
      const { dom, doms } = framing
      preview(doms, css ? { [cssNameOf(dom)]: css } : null)
    },
    /** Resolves when the page has it. */
    async put(cut: Cut) {
      if (!framing) return
      const { dom, slot, whole } = framing
      if (slot) {
        const property = isImage(dom) ? "fitAt" : "bgAt"
        const condition = conditionFor(slot.classes, [property], width, model.theme)
        const { util } = spotAt(property, cut.at.x, cut.at.y)
        return stage({ type: "class", target: slot.target, changes: { [`${condition}/${property}`]: condition ? `${condition}:${util}` : util } })
      }
      const { over, index, laid } = framing
      const { file, width: wide, height: high } = whole
      const was = sourceOf(dom)
      const part = regionOf(cut, laid, whole)
      const isAll = part.width > wide - 1 && part.height > high - 1
      try {
        const [trim, kept] = isAll ? [file] : await Promise.all([trimmed(file, part, (across(cut.whole).x * part.width) / wide), whole.kept ?? keep(file).then((p) => p.kept)])
        const from = kept && { kept, name: file.name, width: wide, height: high, at: cut.at }
        if (await photos.put([trim], { over, index, ...(from && { whole: from }) })) await arrived(dom, was)
      } catch (error) {
        say((error as Error).message, true)
      } finally {
        preview([], null)
      }
    },
    end: () => setNow(null),
  }
}
