// Pictures of the site itself: which one is meant on the page, and how a file of the person gets there.
import { useState } from "react"

import type { Say } from "@/App"
import { addressOf, findPicture, keptUrl, type EditInput, type Model, type Photo, type PhotoPlace, type Place, type Shown, type Whole } from "@/lib/api"
import { lighter } from "@/lib/lighter"
import { keep } from "@/lib/pictures"
import { chainOf, meant, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { weightOf } from "@/lib/words"

/** A picture on the page. */
export type Spot = Shown & { dom: Element }

/** A page that is being loaded anew has left its window, and in this one nothing of it has any look. */
export const lookOf = (dom: Element) => (dom.ownerDocument.defaultView ?? window).getComputedStyle(dom)
/** The picture behind what a box holds. */
const behind = (dom: Element) => lookOf(dom).backgroundImage.match(/url\("((?:[^"\\]|\\.)*)"\)/)?.[1].replace(/\\(.)/g, "$1") ?? null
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
export const pickFiles = (several = false) =>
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
  const fail = (error: Error) => void say(error.message, true)

  /** Which of the places in the code is meant. Null when there is none, or when the person has thought better of it. */
  const locate = async (over: Spot, files: File[], instead?: ((why: string) => void) | null): Promise<number | null> => {
    const { why, places } = await findPicture(over)
    if (why) return (instead ?? (() => onStuck(why, over, files)))(why), null
    if (places.length === 1) return 0
    return new Promise<number | null>((answer) => setQuestion({ over, places, answer })).finally(() => setQuestion(null))
  }
  const editOf = async (goal: Goal, photos: Photo[], files: File[]): Promise<EditInput | null> => {
    if (!goal.over) return { type: "insert", place: goal.place, pictures: photos, look: tree && lookAt(tree, goal.place, photos) }
    const { dom: _, ...shown } = goal.over
    const index = goal.index ?? (await locate(goal.over, files))
    return index === null ? null : { type: "picture", ...shown, ...photos[0], index, whole: goal.whole }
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
    const places = new Map(heavy.map((one) => [edits.findLast((e) => e.type === "asset" && e.kept === one.photo.kept)?.file, one]))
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
    put,
    lighten,
    /** The same for a picture that is only going to be moved. */
    locate: (over: Spot, instead: (why: string) => void) => locate(over, [], instead).catch((error) => (fail(error), null)),
    /** Asks for new ones. */
    async pick(place: Place | null) {
      const files = await pickFiles(true)
      if (files.length) await put(files, place && { place })
    },
    /** Asks for another one in the place of this, once it is clear that it can be used. When it cannot, there may be something else to do. */
    async swap(over: Spot, instead?: (() => void) | null) {
      const index = await locate(over, [], instead).catch((error) => (fail(error), null))
      const [file] = index === null ? [] : await pickFiles()
      if (file) await put([file], { over, index: index! })
    },
  }
}
