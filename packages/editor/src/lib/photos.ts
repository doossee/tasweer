// Pictures of the site itself: which one is meant on the page, and how a file of the person gets there.
import { useState } from "react"

import type { Say } from "@/App"
import { addressOf, findPicture, fitDrawing, keptUrl, listPictures, pictureFiles, type EditInput, type Model, type OwnPicture, type Photo, type PhotoPlace, type Place, type PlaceLook, type Seam, type Shown, type Whole } from "@/lib/api"
import { drawnFrom, isDrawing, linesOf, saidBy, standingOf, waysTo } from "@/lib/drawings"
import { fileUrl, isApp, isMirrored } from "@/lib/flutter"
import { drawingAround, sideBeside, tryIcon } from "@/lib/icons"
import { isLetter } from "@/lib/letters"
import { lighter, recast } from "@/lib/lighter"
import { fileFrom, keep, ownFile } from "@/lib/pictures"
import { preview, without, type Look } from "@/lib/preview"
import { seenAt } from "@/lib/seen"
import { besides, blockOf, chainOf, lookOf, meant, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { plural, weightOf } from "@/lib/words"

/** A picture on the page. */
export type Spot = Shown & { dom: Element }

const ADDRESS = /url\("((?:[^"\\]|\\.)*)"\)/
/** The picture behind what a box holds. */
const behind = (dom: Element) => lookOf(dom).backgroundImage.match(ADDRESS)?.[1].replace(/\\(.)/g, "$1") ?? null
/** React Native draws a picture behind a box of its own, and lays the same one over it, unseen, for the menu of the browser. */
const isShadow = (dom: HTMLImageElement) => lookOf(dom).opacity === "0" && dom.previousElementSibling !== null && behind(dom.previousElementSibling) === dom.src
export const isImage = (dom: Element) => dom.localName === "img" && !isShadow(dom as HTMLImageElement)
/** That box of its own. */
const isDrawnBy = (dom: Element) => dom.nextElementSibling?.localName === "img" && isShadow(dom.nextElementSibling as HTMLImageElement)
/** Whether a picture is what its block shows, and not only what lies behind something else there. */
export const isShown = (model: Model, { dom, ids }: Spot) => isImage(dom) || Boolean(model.elements[ids[0]]?.picture)
/** Whoever points at words, or at a field, does not mean the picture behind them. */
const speaks = (dom: Element) => dom.matches("input, textarea, select") || (!isLetter(dom) && [...dom.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim()))
/** Words that are seen. A drawing may have its name in it for those who cannot see it. */
const hasWords = (dom: Element) => {
  const long = (one: Element) => one.textContent!.replace(/\s+/g, "").length
  return long(dom) > [...(isDrawing(dom) ? [dom] : dom.querySelectorAll("svg:not(svg svg)"))].reduce((sum, svg) => sum + long(svg), 0)
}
/** Nothing is seen through it. A colour that lets something through is written with its share. */
const covers = (dom: Element) => !/^transparent$|^rgba|\//.test(lookOf(dom).backgroundColor)
const isEmpty = (dom: Element) => !dom.textContent!.trim() && !dom.querySelector("img, svg, video, canvas, input, button")

/** Tells which drawings of the code are pictures: those that a file can take the place of. */
type Draws = (svg: Element) => boolean
const none: Draws = () => false

/** The picture under a point of the page, also through a veil that lies over it. A box with nothing in it but a picture behind is one too, and with `any` so is every other box that has one. */
export function pictureAt(doc: Document, x: number, y: number, draws = none, any = false): Element | null {
  const seen = seenAt(doc, x, y)
  for (const dom of [...(seen?.matches("img, svg") ? [seen] : []), ...doc.elementsFromPoint(x, y)]) {
    const svg = drawingAround(dom)
    if (svg && draws(svg)) return svg
    if (isImage(dom) || (behind(dom) && (any || isEmpty(dom)))) return dom
    if (speaks(dom) || covers(dom)) return null
  }
  return null
}

/** So many elements a frame of a picture may be made of. */
const FRAME = 12
/** The picture that a block is, or only frames: a link around it, or an avatar. */
export function pictureIn({ doms }: TreeNode, draws = none): Element | null {
  if (doms.some(hasWords)) return null
  // However many lines a drawing has, it is one thing.
  const all = doms.flatMap((dom) => (isDrawing(dom) ? [dom] : [dom, ...dom.querySelectorAll(":not(svg *)")]))
  const found = all.length > FRAME ? [] : all.filter((dom) => (isDrawing(dom) ? draws(dom) : isImage(dom) || (behind(dom) && isEmpty(dom))))
  return found.length === 1 ? found[0] : null
}

const givenBy = (dom: Element) => (isImage(dom) ? dom.getAttribute("src") || (dom as HTMLImageElement).currentSrc : behind(dom))
/** The address of a picture of the site. Null for one that is written out in the code, and for one that only lives in the memory of the page. */
function addressIn(dom: Element): URL | null {
  const given = givenBy(dom)
  const url = given ? URL.parse(given, dom.ownerDocument.baseURI) : null
  return url && /^(data|blob):$/.test(url.protocol) ? null : url
}
/** Next and Nuxt make a picture as large as the page wants it, and tell in its address which one it is: `/_next/image?url=%2Fphoto.png&w=640`, `/_ipx/w_640/photo.png`. */
function made({ origin, pathname, searchParams }: URL): string | null {
  if (origin !== location.origin) return null
  const [, base, ours] = pathname.match(/^(.*)\/_ipx\/[^/]+\/(.+)$/) ?? []
  if (ours) return /^https?:/.test(ours) ? ours : `${base}/${ours}`
  return /\/_next\/image\/?$/.test(pathname) ? searchParams.get("url") : null
}

/** How the site itself calls the picture. One that only lives in the memory of the page has no address, and a drawing of the code is known by what it says. */
export function sourceOf(dom: Element): string | null {
  if (isDrawing(dom)) return saidBy(dom)
  const url = addressIn(dom)
  if (url) return made(url) ?? (url.origin === location.origin ? url.pathname + url.search : url.href)
  const given = givenBy(dom)
  return given?.startsWith("data:") ? given : null
}

/** The other site that a picture comes from. */
export const hostOf = (src: string | null) => (src && /^https?:/i.test(src) ? new URL(src).host : null)

/** What the file behind an address is called. */
export function fileName(src: string): string {
  const name = pictureFiles.get(src)?.split("/").at(-1) ?? (src.startsWith("data:") ? "" : src.split(/[?#]/)[0].split("/").at(-1)!)
  try {
    return decodeURIComponent(name)
  } catch {
    return name // It has a sign of its own in it: `100%.jpg`.
  }
}

/** What is selected with a picture: the block that only frames it, and otherwise the picture alone. */
export function holderOf(model: Model, tree: Tree, dom: Element, entered: string | null): TreeNode | null {
  const node = blockOf(tree, dom)
  const block = meant(model, tree, node, entered)
  return node && model.elements[node.id] && !(block && pictureIn(block, (svg) => svg === dom) === dom) ? node : block
}

/** Words that stand with a picture of a list, enough to find it there. */
const MOST_WORDS = 1000

/** What the server is asked about: the picture with all that it comes through on its way to the page. */
export function spotOf(dom: Element, tree: Tree): Spot | null {
  const src = sourceOf(dom)
  if (isDrawing(dom)) {
    const ids = waysTo(tree, dom)
    return ids.length ? { dom, src: src!, ids, lines: linesOf(dom) } : null
  }
  const chain = chainOf(blockOf(tree, dom))
  if (!src) return null
  // A package may make the whole page, and still show a picture of the project in an article of it.
  if (!chain.length) return isImage(dom) ? { dom, src, ids: [], beside: besides(dom) } : null
  const rows = chain.flatMap((node) => {
    const same = (node.parent?.children ?? tree.roots).filter((n) => n.id === node.id)
    return same.length > 1 ? [{ node, at: same.indexOf(node), of: same.length }] : []
  })
  return {
    dom, src,
    ids: chain.map((n) => n.id),
    ...(!isImage(dom) && !(dom as HTMLElement).style.backgroundImage && { sheet: true }),
    ...(isImage(dom) && !chain[0].doms.includes(dom) && { beside: besides(dom) }),
    ...(rows.length && { nth: rows.map(({ at, of }): [number, number] => [at, of]), words: rows[0].node.doms.map((d) => d.textContent).join(" ").slice(0, MOST_WORDS) }),
  }
}

/** The same picture on every screen that shows it. */
export function onScreens({ dom, src, ids, nth }: Spot, trees: Tree[]): Element[] {
  if (!ids.length) return [dom]
  const isIt = (dom: Element, tree: Tree) => {
    const spot = sourceOf(dom) === src && spotOf(dom, tree)
    return spot && String([spot.ids, spot.nth]) === String([ids, nth])
  }
  return trees.flatMap((tree) => (tree.byId.get(ids[0]) ?? []).flatMap((node) => node.doms).flatMap((dom) => [dom, ...dom.querySelectorAll("*")]).filter((dom) => isIt(dom, tree)))
}
/** What the picture would look like with another file in it. What lies over it stays. */
const lookWith = (dom: Element, url: string): Look => (isImage(dom) ? { content: `url("${url}")` } : { backgroundImage: lookOf(dom).backgroundImage.replace(ADDRESS, `url("${url}")`) })
/** Shows another file in the place of a picture on these screens, or takes it back. Nothing goes into the code. */
export function tryPicture(doms: Element[], file: { url: string; size: { width: number; height: number } } | null) {
  const [first] = doms
  const isDrawn = Boolean(first && isDrawing(first))
  tryIcon(isDrawn ? doms : null, file && isDrawn ? drawnFrom(file.url, file.size) : null)
  preview(isDrawn ? [] : doms, file && first && !isDrawn ? lookWith(first, file.url) : null)
}

/** An element of a page that has been loaded anew still stands in the old one, which nobody sees any more. */
export const isSeen = (dom: Element) => dom.isConnected && Boolean(dom.ownerDocument.defaultView)
const PATIENCE = 3000
/** The page has another picture there than it had, and has loaded it. */
export async function arrived(dom: Element, was: string | null) {
  const read = () => sourceOf(dom)
  for (const until = Date.now() + PATIENCE; isSeen(dom) && Date.now() < until; await new Promise(requestAnimationFrame)) {
    // Behind a block it may still be the one that is only tried there.
    const src = isImage(dom) ? read() : without(read)
    if (!src || src === was) continue
    if (isDrawing(dom)) return
    if (!isImage(dom)) return Object.assign(new Image(), { src }).decode().catch(() => {})
    if ((dom as HTMLImageElement).complete) return
  }
}

/** The part of a picture, or of another place in it, that is seen: what frames it may cut it. */
export function seenOf(dom: Element, all: Rect = dom.getBoundingClientRect()): Rect {
  let { left, top, right, bottom } = all
  for (let box = dom.parentElement; box && box !== dom.ownerDocument.body; box = box.parentElement) {
    if (lookOf(box).overflow === "visible") continue
    const r = box.getBoundingClientRect()
    ;[left, top, right, bottom] = [Math.max(left, r.left), Math.max(top, r.top), Math.min(right, r.right), Math.min(bottom, r.bottom)]
  }
  return { left, top, right, bottom }
}

type Size = { width: number; height: number }
/** How wide the whole picture is on the page, with the parts that its frame cuts off. */
export function widthOn(dom: Element, { width, height }: Size): number {
  const box = dom.getBoundingClientRect()
  const [across, down] = [box.width, (box.height * width) / height]
  const { objectFit, backgroundSize } = lookOf(dom)
  const fit = isImage(dom) || isDrawing(dom) ? objectFit : backgroundSize
  const shown = /^(contain|scale-down)/.test(fit) ? Math.min(across, down) : Math.max(across, down)
  return /^(none|scale-down|auto)/.test(fit) ? Math.min(width, shown) : shown
}

/** A drawing of lines, which is sharp in any size. */
const isVector = (file: string) => /^data:image\/svg|\.svg([?#]|$)/i.test(file)
/** A picture that is drawn so many times larger than it is looks blurred. */
const BLURRED = 1.2
/** How wide the page draws a picture that has too few pixels for that. Null for one that is sharp, as a drawing always is. */
export function tooWide(dom: Element, file: string, size: Size): number | null {
  const shown = widthOn(dom, size)
  return shown > size.width * BLURRED && !isVector(file) ? Math.round(shown) : null
}

/** So much is only a matter of rounding, in shares and in pixels. */
const [ROUGHLY, PIXELS] = [0.04, 2]
/** The box of the page that a picture is pulled to, when it has another shape than the picture. A drawing keeps its shape in any box. */
export function bentTo(dom: Element, file: string, { width, height }: Size): Size | null {
  const isPulled = isImage(dom) ? lookOf(dom).objectFit === "fill" : isDrawnBy(dom) && lookOf(dom).backgroundSize === "100% 100%"
  if (!isPulled || isVector(file)) return null
  const { offsetWidth, offsetHeight } = dom as HTMLElement
  const box = isImage(dom) ? { width: (dom as HTMLImageElement).width, height: (dom as HTMLImageElement).height } : { width: offsetWidth, height: offsetHeight }
  const off = Math.abs(box.width - (box.height * width) / height)
  return box.width && box.height && off > Math.max(PIXELS, box.width * ROUGHLY) ? box : null
}

/** The setting of a tag of React Native that pulls its picture out of shape, told to fill the frame instead. Null where its code says that in another way. */
export function unbentIn(model: Model, tree: Tree, dom: Element): EditInput | null {
  const el = model.elements[holderOf(model, tree, dom, null)?.id ?? ""]
  const name = el && ["resizeMode", "contentFit"].find((name) => ["stretch", "fill"].includes(String(el.props[name])))
  return name ? { type: "prop", id: el.id, name, value: "cover" } : null
}

/** The page takes one of several files for its screen, so the one that is seen says little of the others. Those that the site makes itself all come from one. One that is drawn into its address only keeps the place until the others come. */
export function isOneOfMany(dom: Element) {
  if (dom.parentElement?.localName === "picture") return true
  if (!dom.hasAttribute("srcset")) return false
  const url = addressIn(dom)
  return !url || made(url) === null
}

/** The block that something put at a place is going to be in. */
const boxAt = (tree: Tree, place: Place) => {
  const dom = tree.byId.get(addressOf(place))?.[0]?.doms[0]
  return ("into" in place ? dom : dom?.parentElement) ?? null
}
const roomIn = (box: Element) => {
  const { paddingLeft, paddingRight } = lookOf(box)
  return box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
}

/** So little height says nothing of a row: one that is empty has none. */
const LOW = 16
/** In a row a picture takes no more than a part of it. */
const PART = 0.5
/** What a picture gets of a row: a part of how wide it is, and no more than it is high already. */
const inRow = (box: Element): PlaceLook => {
  const { height } = box.getBoundingClientRect()
  return { room: Math.round(roomIn(box) * PART), ...(height > LOW && { side: Math.round(height) }) }
}
/** The same for an app, which keeps a picture within its place, but in a row knows no end to that. */
function standsAt(box: Element, photos: Photo[]): PlaceLook | undefined {
  const { display, flexDirection, alignItems } = lookOf(box)
  if (display.includes("grid")) return { fills: true }
  if (!display.includes("flex")) return undefined
  if (flexDirection.startsWith("row")) return inRow(box)
  const room = Math.round(roomIn(box))
  return /^(normal|stretch)$/.test(alignItems) && photos.some((p) => p.width < room) ? { stretch: true, room } : undefined
}

/** What the page does to a picture that is put at a place. An app on React Native (`isNative`) is told how large each of them is. */
export function lookAt(tree: Tree, place: Place, photos: Photo[], isNative = false): PlaceLook | undefined {
  const box = boxAt(tree, place)
  if (!box) return undefined
  if (isMirrored(box)) return standsAt(box, photos)
  if (isNative) return lookOf(box).flexDirection.startsWith("row") ? inRow(box) : undefined
  const probe = box.ownerDocument.createElement("img")
  box.append(probe)
  const fluid = lookOf(probe).maxWidth !== "none"
  probe.remove()
  const { display, alignItems, flexDirection } = lookOf(box)
  const room = roomIn(box)
  const stretches = display.includes("flex") && /^(normal|stretch)$/.test(alignItems)
  // An icon that goes before the words of a button is as large as they are.
  const isIcon = "into" in place && place.first && photos.every((p) => p.icon)
  // One that is wider than the column anyway takes all of it.
  return { fluid, stretch: stretches && (flexDirection.startsWith("row") || photos.some((p) => p.width < room)), ...(isIcon && { side: sideBeside(box) }) }
}

/** The dialog would have nobody to answer to if the field were gone by then. */
let asked: HTMLInputElement
/** Pictures from the computer, or none when the person has changed their mind. */
const pickFiles = (several = false) =>
  new Promise<File[]>((resolve) => {
    asked = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", multiple: several })
    asked.addEventListener("change", () => resolve([...asked.files!]))
    asked.addEventListener("cancel", () => resolve([]))
    asked.click()
  })

/** Which of the places in the code is meant, or the file that gets another picture under its own name. */
type Found = { index: number; itself?: string }
/** Where pictures go: between the blocks, between the pieces of a long text that is so `wide`, or in the place of another one. `index` is known when the code has been asked about that one, and `whole` is what the new one was cut from. */
export type Goal = { place: Place; over?: undefined; seam?: undefined } | { seam: Seam; wide: number; over?: undefined } | ({ over: Spot; whole?: Whole; seam?: undefined } & Partial<Found>)
/** The code names a picture in several places, and only the person knows which one is meant. Nothing is an answer too. */
export type Question = { over: Spot; places: PhotoPlace[]; answer(index: number | null): void }
/** The project has pictures of its own. The answer is one of them, one from the clipboard, or `file` for one from the computer. `over` is the one that it takes the place of, and `near` the button that asks for one that is not for the page. */
export type Choice = { own: OwnPicture[]; over: Spot | null; near?: Element; answer(picture: OwnPicture | File | "file" | null): void }

/** `src` is the address of the one that is there now, and with `drawn` a drawing is what suits best. */
type Aside = { near: Element; src?: string; drawn?: boolean }

type Options = {
  tree: Tree | undefined
  isNative: boolean
  say: Say
  stage(edit: EditInput): Promise<Model | null>
  /** Puts lighter files in the place of pictures of the site. */
  onLighten(pictures: { src: string; kept: string }[]): Promise<Model | null>
  /** Puts files in the places of pictures that the page has from other sites. */
  onTake(pictures: (Shown & Photo)[]): Promise<Model | null>
  /** Pictures that do not know their place yet. */
  onCarry(files: File[]): void
  /** Gives a picture that the page has pulled out of shape its own one back. */
  onUnbend(dom: Element): void
  /** This picture cannot be changed by hand. `files` are those that were to take its place, if they have been chosen already. */
  onStuck(why: string, over: Spot, files: File[]): void
}

const endOf = (name: string) => name.split(".").at(-1)!.toLowerCase().replace("jpeg", "jpg")
/** The same picture for a file that keeps its name: of the kind that the name says, and no heavier than the page needs. Null when there can be none. */
async function under(name: string, photo: Photo, dom: Element): Promise<Photo | null> {
  const isAlike = endOf(name) === endOf(photo.kept)
  if (isAlike && !photo.heavy) return photo
  const from = await (await fetch(keptUrl(photo.kept))).blob()
  const file = await recast(from, name.split("/").at(-1)!, widthOn(dom, photo))
  return file ? keep(file) : isAlike ? photo : null
}

/** Pictures that have got others in their files since the editor was opened, by their addresses. */
const renewed = new Map<string, { kept: string | undefined; times: number }>()
/** Where the editor finds a picture of the page. By the address alone the browser would go on with the one that it has seen there before. */
export function seenUrl({ edits }: Model, src: string): string {
  const kept = edits.flatMap((e) => (e.type === "asset" && e.picture?.src === src ? e.kept : [])).at(-1)
  const last = renewed.get(src)
  if (kept !== last?.kept) renewed.set(src, { kept, times: (last?.times ?? 0) + 1 })
  if (kept) return keptUrl(kept)
  return last ? `${src}${src.includes("?") ? "&" : "?"}v=${renewed.get(src)!.times}` : src
}

/** So many pictures are fetched from other sites at a time. */
const AT_ONCE = 4

/** Puts pictures of the person on the site. */
export function usePhotos({ tree, isNative, say, stage, onLighten, onTake, onCarry, onUnbend, onStuck }: Options) {
  /** They are on their way. */
  const [busy, setBusy] = useState(false)
  const [question, setQuestion] = useState<Question | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const fail = (error: Error) => void say(error.message, true)

  /** Which of the places in the code is meant, and out of how many. Null when there is none, or when the person has thought better of it. */
  const locate = async (over: Spot, files: File[], instead?: ((why: string) => void) | null): Promise<(Found & { of: number }) | null> => {
    const { why, places } = await findPicture(over)
    if (why) return (instead ?? (() => onStuck(why, over, files)))(why), null
    const of = places.length
    const index = of === 1 ? 0 : await new Promise<number | null>((answer) => setQuestion({ over, places, answer })).finally(() => setQuestion(null))
    return index === null ? null : { index, of, ...(places[0].itself && { itself: places[0].file }) }
  }
  /** The files that the person takes. When the project has nothing to offer they are asked for right away. */
  const choose = async (over: Spot | null, aside?: Aside): Promise<File[]> => {
    const { pictures: own } = await listPictures(aside ?? over).catch(() => ({ pictures: [] }))
    const chosen = own.every((one) => one.now) ? "file" : await new Promise<Parameters<Choice["answer"]>[0]>((answer) => setChoice({ own, over, near: aside?.near, answer })).finally(() => setChoice(null))
    if (chosen === "file") return pickFiles(!over && !aside)
    return chosen instanceof File ? [chosen] : chosen ? [await ownFile(chosen)] : []
  }
  const editOf = async (goal: Goal, photos: Photo[], files: File[]): Promise<EditInput | null> => {
    if (goal.seam) return { type: "insert", seam: goal.seam, pictures: photos }
    if (!goal.over) return { type: "insert", place: goal.place, pictures: photos, look: tree && lookAt(tree, goal.place, photos, isNative) }
    if (goal.over.lines !== undefined) {
      const { dom, ids, lines } = goal.over
      const edit = { type: "picture" as const, ids, lines, ...photos[0], drawn: standingOf(dom) }
      const { why } = await fitDrawing(edit)
      return why ? (onStuck(why, goal.over, files), null) : edit
    }
    const { dom, ...shown } = goal.over
    const at = goal.index === undefined ? await locate(goal.over, files) : { index: goal.index, itself: goal.itself }
    if (!at) return null
    const photo = at.itself ? await under(at.itself, photos[0], dom) : photos[0]
    if (!photo) return onStuck(`Код ждёт здесь файл .${endOf(at.itself!)}, а из этой картинки его не сделать`, goal.over, files), null
    return { type: "picture", ...shown, ...photo, index: at.index, whole: goal.whole, itself: at.itself }
  }
  /** The same pictures in lighter files. */
  const lighten = async (all: { src: string; file: File }[]) => {
    setBusy(true)
    try {
      const photos = await Promise.all(all.map(({ file }) => keep(file)))
      const made = await onLighten(all.map(({ src }, i) => ({ src, kept: photos[i].kept })))
      if (made) say(`${all.length > 1 ? "Картинки стали легче" : "Картинка стала легче"}: ${weightOf(photos.reduce((sum, p) => sum + p.bytes, 0))}`)
    } catch (error) {
      fail(error as Error)
    } finally {
      setBusy(false)
    }
  }
  /** Makes pictures of other sites files of the project. `onStep` is told how many are still to come. */
  const take = async (doms: Element[], onStep?: (left: number) => void) => {
    const spots = tree ? doms.flatMap((dom) => spotOf(dom, tree) ?? []) : []
    const line = [...new Map(spots.map((spot) => [spot.src, spot.dom.getAttribute("alt") ?? ""]))]
    const photos = new Map<string, Photo>()
    const lost: Error[] = []
    let left = line.length
    const fetchNext = async (): Promise<void> => {
      const [src, alt] = line.shift() ?? []
      if (!src) return
      onStep?.(left)
      await fileFrom({ urls: [src], alt: alt! }).then(keep).then((photo) => photos.set(src, photo), (error) => lost.push(error))
      left--
      return fetchNext()
    }
    setBusy(true)
    try {
      await Promise.all(Array.from({ length: AT_ONCE }, fetchNext))
      if (!photos.size) return void (lost.length && fail(lost[0]))
      const made = await onTake(spots.flatMap(({ dom: _, ...shown }) => (photos.has(shown.src) ? { ...shown, ...photos.get(shown.src)! } : [])))
      const taken = photos.size > 1 ? `${plural(photos.size, "картинка", "картинки", "картинок")} теперь в проекте` : "Картинка теперь в проекте"
      if (made) say(taken + (lost.length ? `, а ${plural(lost.length, "картинку", "картинки", "картинок")} другой сайт не отдал` : ""))
    } catch (error) {
      fail(error as Error)
    } finally {
      setBusy(false)
    }
  }
  /** Says that pictures which have just been put on the page are too heavy for it, if there are lighter ones. */
  const offer = async (heavy: { photo: Photo; shown: number }[], { edits }: Model) => {
    // Two files may be the same picture, and then it stands in the project once.
    const places = new Map(heavy.map((one) => [edits.findLast((e) => e.type === "asset" && e.kept === one.photo.kept)?.file ?? one.photo.file, one]))
    const found = await Promise.all([...places].map(async ([at, { photo, shown }]) => {
      const file = at ? await lighter({ ...photo, url: keptUrl(photo.kept) }, shown).catch(() => null) : null
      return file && { src: fileUrl(at!), file, was: photo.bytes }
    }))
    const all = found.filter((one) => one !== null)
    if (!all.length) return
    const [was, now] = [all.reduce((sum, one) => sum + one.was, 0), all.reduce((sum, { file }) => sum + file.size, 0)]
    say(`${all.length > 1 ? "Картинки весят" : "Картинка весит"} ${weightOf(was)}, ${isApp ? "и приложение станет тяжелее" : "страница будет открываться дольше"}`, false, { label: `Уменьшить до ${weightOf(now)}`, run: () => void lighten(all) })
  }
  /** Without a place they wait for one. Returns what came of it, and whether the person is told more about them. Some are still on their way here, and may not come. */
  const put = async (coming: File[] | Promise<File[]>, goal: Goal | null) => {
    setBusy(true)
    try {
      const files = await coming
      if (!files.length) return null
      const photos = await Promise.all(files.map(keep))
      if (!goal) return onCarry(files), null
      const box = !goal.over && !goal.seam && tree ? boxAt(tree, goal.place) : null
      const heavy = photos.filter((p) => p.heavy).map((photo) => ({ photo, shown: goal.over ? widthOn(goal.over.dom, photo) : goal.seam ? goal.wide : box ? roomIn(box) : photo.width }))
      const edit = await editOf(goal, photos, files)
      if (edit?.type === "picture" && !edit.drawn && edit.itself) {
        const made = await stage(edit)
        if (made) say(`Файл ${fileName(edit.itself)} заменён. Новая картинка будет везде, где стояла прежняя`)
        return made && { model: made, files, told: true }
      }
      // Whether it is blurred or out of shape shows only when the page has it: its place may follow the size of the picture.
      const [first] = photos
      const isBent = (dom: Element) => bentTo(dom, first.kept, first) !== null
      const dom = goal.over && (first.width < goal.over.dom.getBoundingClientRect().width || isBent(goal.over.dom)) ? goal.over.dom : null
      const model = edit && (await stage(edit))
      if (!model) return null
      if (dom) await arrived(dom, goal.over!.src)
      const bent = dom && isSeen(dom) && isBent(dom)
      const wide = dom && isSeen(dom) && tooWide(dom, first.kept, first)
      if (bent) say("Место здесь другой формы, и картинка исказилась", false, { label: "Вернуть пропорции", run: () => onUnbend(dom) })
      else if (heavy.length) void offer(heavy, model)
      else if (wide) say(`Картинка мала для этого места и выглядит размыто: ${first.width} в ширину вместо ${wide}`)
      return { model, files, told: heavy.length > 0 || Boolean(bent || wide) }
    } catch (error) {
      return fail(error as Error), null
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    question,
    choice,
    put,
    lighten,
    take,
    /** The same for a picture that is only going to be moved. */
    locate: (over: Spot, instead: (why: string) => void) =>
      locate(over, [], instead).then((at) => (at?.itself ? (instead("Код не называет эту картинку по имени, и здесь её не сдвинуть"), null) : (at?.index ?? null)), (error) => (fail(error), null)),
    /** Takes a picture out of the text of an article. */
    async remove(over: Spot) {
      try {
        const at = await locate(over, [], (why) => say(why, true))
        const { dom: _, ...shown } = over
        if (at) await stage({ type: "picture", ...shown, gone: true, index: at.index })
      } catch (error) {
        fail(error as Error)
      }
    },
    /** Asks for one that is not for the page. */
    one: (aside: Aside) => choose(null, aside).then(([file]) => file ?? null, (error) => (fail(error), null)),
    /** Asks for new ones. */
    async pick(place: Place | null) {
      const files = await choose(null).catch((error) => (fail(error), []))
      if (files.length) await put(files, place && { place })
    },
    /** Asks for another one in the place of this, once it is clear that it can be used. When it cannot, there may be something else to do. */
    async swap(over: Spot, instead?: (() => void) | null) {
      try {
        const at = await locate(over, [], instead)
        const [file] = at ? await choose(over) : []
        const made = file && (await put([file], { over, index: at!.index, itself: at!.itself }))
        // Out of several places it may have been the one of another picture on the page, and then this one stays as it was.
        if (made && at!.of === 1) await arrived(over.dom, over.src)
      } catch (error) {
        fail(error as Error)
      } finally {
        // It may have been tried on the page before that.
        tryPicture([], null)
      }
    },
  }
}
