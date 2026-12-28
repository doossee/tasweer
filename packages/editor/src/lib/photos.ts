// Pictures of the site itself: which one is meant on the page, and how a file of the person gets there.
import { useState } from "react"

import type { Say } from "@/App"
import { addressOf, findPicture, keptUrl, listPictures, type EditInput, type Model, type OwnPicture, type Photo, type PhotoPlace, type Place, type Shown, type Whole } from "@/lib/api"
import { lighter } from "@/lib/lighter"
import { keep, ownFile } from "@/lib/pictures"
import { preview, without, type Look } from "@/lib/preview"
import { chainOf, lookOf, meant, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { weightOf } from "@/lib/words"

/** A picture on the page. */
export type Spot = Shown & { dom: Element }

const ADDRESS = /url\("((?:[^"\\]|\\.)*)"\)/
/** The picture behind what a box holds. */
const behind = (dom: Element) => lookOf(dom).backgroundImage.match(ADDRESS)?.[1].replace(/\\(.)/g, "$1") ?? null
export const isImage = (dom: Element) => dom.localName === "img"
/** Whoever points at words, or at a field, does not mean the picture behind them. */
const speaks = (dom: Element) => dom.matches("input, textarea, select") || [...dom.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim())
/** Nothing is seen through it. A colour that lets something through is written with its share. */
const covers = (dom: Element) => !/^transparent$|^rgba|\//.test(lookOf(dom).backgroundColor)
const isEmpty = (dom: Element) => !dom.textContent!.trim() && !dom.querySelector("img, svg, video, canvas, input, button")

/** The picture under a point of the page, also through a veil that lies over it. A box with nothing in it but a picture behind is one too, and with `any` so is every other box that has one. */
export function pictureAt(doc: Document, x: number, y: number, any = false): Element | null {
  for (const dom of doc.elementsFromPoint(x, y)) {
    if (isImage(dom) || (behind(dom) && (any || isEmpty(dom)))) return dom
    if (speaks(dom) || covers(dom)) return null
  }
  return null
}

/** So many elements a frame of a picture may be made of. */
const FRAME = 12
/** The picture that a block is, or only frames: a link around it, or an avatar. */
export function pictureIn({ doms }: TreeNode): Element | null {
  if (doms.some((dom) => dom.textContent!.trim())) return null
  const all = doms.flatMap((dom) => [dom, ...dom.querySelectorAll("*")])
  const found = all.length > FRAME ? [] : all.filter((dom) => isImage(dom) || (behind(dom) && isEmpty(dom)))
  return found.length === 1 ? found[0] : null
}

/** How the site itself calls the picture. One that only lives in the memory of the page has no address. */
export function sourceOf(dom: Element): string | null {
  const given = isImage(dom) ? dom.getAttribute("src") || (dom as HTMLImageElement).currentSrc : behind(dom)
  if (!given || given.startsWith("data:")) return given || null
  const url = URL.parse(given, dom.ownerDocument.baseURI)
  if (!url || url.protocol === "blob:") return null
  return url.origin === location.origin ? url.pathname + url.search : url.href
}

/** What the file behind an address is called. */
export function fileName(src: string): string {
  const name = src.startsWith("data:") ? "" : src.split(/[?#]/)[0].split("/").at(-1)!
  try {
    return decodeURIComponent(name)
  } catch {
    return name // It has a sign of its own in it: `100%.jpg`.
  }
}

/** What is selected with a picture: the block that only frames it, and otherwise the picture alone. */
export function holderOf(model: Model, tree: Tree, dom: Element, entered: string | null): TreeNode | null {
  const node = nodeOf(dom, tree)
  const block = meant(model, tree, node, entered)
  return node && model.elements[node.id] && !(block && pictureIn(block) === dom) ? node : block
}

/** The block that an element belongs to: one from a library has none of its own. */
function nodeOf(dom: Element, tree: Tree): TreeNode | null {
  let at: Element | null = dom
  while (at && !tree.byDom.has(at)) at = at.parentElement
  return at && tree.byDom.get(at)!
}

/** Words that stand with a picture of a list, enough to find it there. */
const MOST_WORDS = 1000

/** What the server is asked about: the picture with all that it comes through on its way to the page. */
export function spotOf(dom: Element, tree: Tree): Spot | null {
  const src = sourceOf(dom)
  const chain = chainOf(nodeOf(dom, tree))
  if (!src || !chain.length) return null
  const rows = chain.flatMap((node) => {
    const same = (node.parent?.children ?? tree.roots).filter((n) => n.id === node.id)
    return same.length > 1 ? [{ node, at: same.indexOf(node), of: same.length }] : []
  })
  return {
    dom, src,
    ids: chain.map((n) => n.id),
    ...(!isImage(dom) && !(dom as HTMLElement).style.backgroundImage && { sheet: true }),
    ...(rows.length && { nth: rows.map(({ at, of }): [number, number] => [at, of]), words: rows[0].node.doms.map((d) => d.textContent).join(" ").slice(0, MOST_WORDS) }),
  }
}

/** The same picture on every screen that shows it. */
export function onScreens({ src, ids, nth }: Spot, trees: Tree[]): Element[] {
  const isIt = (dom: Element, tree: Tree) => {
    const spot = sourceOf(dom) === src && spotOf(dom, tree)
    return spot && String([spot.ids, spot.nth]) === String([ids, nth])
  }
  return trees.flatMap((tree) => (tree.byId.get(ids[0]) ?? []).flatMap((node) => node.doms).flatMap((dom) => [dom, ...dom.querySelectorAll("*")]).filter((dom) => isIt(dom, tree)))
}
/** What the picture would look like with another file in it. What lies over it stays. */
export const lookWith = (dom: Element, url: string): Look => (isImage(dom) ? { content: `url("${url}")` } : { backgroundImage: lookOf(dom).backgroundImage.replace(ADDRESS, `url("${url}")`) })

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

/** How wide the whole picture is on the page, with the parts that its frame cuts off. */
export function widthOn(dom: Element, { width, height }: { width: number; height: number }): number {
  const box = dom.getBoundingClientRect()
  return Math.max(box.width, (box.height * width) / height)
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

/** What the page does to a picture that is put at a place. */
export function lookAt(tree: Tree, place: Place, photos: Photo[]) {
  const box = boxAt(tree, place)
  if (!box) return undefined
  const probe = box.ownerDocument.createElement("img")
  box.append(probe)
  const fluid = lookOf(probe).maxWidth !== "none"
  probe.remove()
  const { display, alignItems, flexDirection } = lookOf(box)
  const room = roomIn(box)
  const stretches = display.includes("flex") && /^(normal|stretch)$/.test(alignItems)
  // One that is wider than the column anyway takes all of it.
  return { fluid, stretch: stretches && (flexDirection.startsWith("row") || photos.some((p) => p.width < room)) }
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

/** Where pictures go: between the blocks, or in the place of another one. `index` is known when the code has been asked about that one, and `whole` is what the new one was cut from. */
export type Goal = { place: Place; over?: undefined } | { over: Spot; index?: number; whole?: Whole }
/** The code names a picture in several places, and only the person knows which one is meant. Nothing is an answer too. */
export type Question = { over: Spot; places: PhotoPlace[]; answer(index: number | null): void }
/** The project has pictures of its own. The answer is one of them, or `file` for one from the computer. `over` is the one that it takes the place of. */
export type Choice = { own: OwnPicture[]; over: Spot | null; answer(picture: OwnPicture | "file" | null): void }

type Options = {
  tree: Tree | undefined
  say: Say
  stage(edit: EditInput): Promise<Model | null>
  /** Puts lighter files in the place of pictures of the site. */
  onLighten(pictures: { src: string; kept: string }[]): Promise<Model | null>
  /** Pictures that do not know their place yet. */
  onCarry(files: File[]): void
  /** This picture cannot be changed by hand. `files` are those that were to take its place, if they have been chosen already. */
  onStuck(why: string, over: Spot, files: File[]): void
}

/** Puts pictures of the person on the site. */
export function usePhotos({ tree, say, stage, onLighten, onCarry, onStuck }: Options) {
  /** They are on their way. */
  const [busy, setBusy] = useState(false)
  const [question, setQuestion] = useState<Question | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const fail = (error: Error) => void say(error.message, true)

  /** Which of the places in the code is meant, and out of how many. Null when there is none, or when the person has thought better of it. */
  const locate = async (over: Spot, files: File[], instead?: ((why: string) => void) | null): Promise<{ index: number; of: number } | null> => {
    const { why, places } = await findPicture(over)
    if (why) return (instead ?? (() => onStuck(why, over, files)))(why), null
    const of = places.length
    const index = of === 1 ? 0 : await new Promise<number | null>((answer) => setQuestion({ over, places, answer })).finally(() => setQuestion(null))
    return index === null ? null : { index, of }
  }
  /** The files that the person takes. When the project has nothing to offer they are asked for right away. */
  const choose = async (over: Spot | null): Promise<File[]> => {
    const { pictures: own } = await listPictures(over?.src).catch(() => ({ pictures: [] }))
    const chosen = own.every((one) => one.now) ? "file" : await new Promise<OwnPicture | "file" | null>((answer) => setChoice({ own, over, answer })).finally(() => setChoice(null))
    return chosen === "file" ? pickFiles(!over) : chosen ? [await ownFile(chosen)] : []
  }
  const editOf = async (goal: Goal, photos: Photo[], files: File[]): Promise<EditInput | null> => {
    if (!goal.over) return { type: "insert", place: goal.place, pictures: photos, look: tree && lookAt(tree, goal.place, photos) }
    const { dom: _, ...shown } = goal.over
    const index = goal.index ?? (await locate(goal.over, files))?.index
    return index === undefined ? null : { type: "picture", ...shown, ...photos[0], index, whole: goal.whole }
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
  /** Says that pictures which have just been put on the page are too heavy for it, if there are lighter ones. */
  const offer = async (heavy: { photo: Photo; shown: number }[], { edits }: Model) => {
    // Two files may be the same picture, and then it stands in the project once.
    const places = new Map(heavy.map((one) => [edits.findLast((e) => e.type === "asset" && e.kept === one.photo.kept)?.file ?? one.photo.file, one]))
    const found = await Promise.all([...places].map(async ([at, { photo, shown }]) => {
      const file = at ? await lighter({ ...photo, url: keptUrl(photo.kept) }, shown).catch(() => null) : null
      return file && { src: `/${at}`, file, was: photo.bytes }
    }))
    const all = found.filter((one) => one !== null)
    if (!all.length) return
    const [was, now] = [all.reduce((sum, one) => sum + one.was, 0), all.reduce((sum, { file }) => sum + file.size, 0)]
    say(`${all.length > 1 ? "Картинки весят" : "Картинка весит"} ${weightOf(was)}, страница будет открываться дольше`, false, { label: `Уменьшить до ${weightOf(now)}`, run: () => void lighten(all) })
  }
  /** Without a place they wait for one. Returns what came of it, and whether there is still something to say about them. */
  const put = async (files: File[], goal: Goal | null) => {
    setBusy(true)
    try {
      const photos = await Promise.all(files.map(keep))
      if (!goal) return onCarry(files), null
      const box = !goal.over && tree ? boxAt(tree, goal.place) : null
      const heavy = photos.filter((p) => p.heavy).map((photo) => ({ photo, shown: goal.over ? widthOn(goal.over.dom, photo) : box ? roomIn(box) : photo.width }))
      const edit = await editOf(goal, photos, files)
      const model = edit && (await stage(edit))
      if (model && heavy.length) void offer(heavy, model)
      return model && { model, heavy: heavy.length > 0 }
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
    /** The same for a picture that is only going to be moved. */
    locate: (over: Spot, instead: (why: string) => void) => locate(over, [], instead).then((at) => at && at.index, (error) => (fail(error), null)),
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
        const made = file && (await put([file], { over, index: at!.index }))
        // Out of several places it may have been the one of another picture on the page, and then this one stays as it was.
        if (made && at!.of === 1) await arrived(over.dom, over.src)
      } catch (error) {
        fail(error as Error)
      } finally {
        // It may have been tried on the page before that.
        preview([], null)
      }
    },
  }
}
