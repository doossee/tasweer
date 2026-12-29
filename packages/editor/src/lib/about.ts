// The icon of a site and the picture of a link to it are shown by other programs and not by a page. Makes files that all of them take.
import { useEffect, useState } from "react"

import { keptUrl } from "@/lib/api"
import { keep } from "@/lib/pictures"

/** Enough for every screen, and what a phone wants among its apps. */
const [ICON, TOUCH] = [512, 180]
/** How wide a message shows the picture of a link, and what no messenger gives up on. */
const LINK = { width: 1200, most: 1600, bytes: 300 << 10 }
/** The shape that most of them cut it to. */
export const SHAPE = 1.91

type Region = { left: number; top: number; width: number; height: number }
const isDrawing = ({ type }: Blob) => type === "image/svg+xml"

async function imageOf(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    // One from a phone opens only after the server has turned it into another kind, and what no one can open it says itself.
    image.src = keptUrl((await keep(file)).kept)
    await image.decode()
  } finally {
    URL.revokeObjectURL(url)
  }
  return image
}

/** A drawing may have no size of its own, and is sharp in any. */
const sizeOf = ({ naturalWidth: width, naturalHeight: height }: HTMLImageElement) => ({ width: width || 300, height: height || 150 })

/** A picture that is more than so many times wider than it is high leaves next to nothing of itself in a tab. */
const WIDE = 1.6

/** Whether a picture goes up to all of its edges, but for round corners: a photo, or a sign on a ground of its own. */
function fills(image: HTMLImageElement) {
  const page = new OffscreenCanvas(ICON, ICON).getContext("2d")!
  page.drawImage(image, 0, 0, ICON, ICON)
  const [last, middle] = [ICON - 3, ICON / 2]
  return [[middle, 2], [middle, last], [2, middle], [last, middle]].every(([x, y]) => page.getImageData(x, y, 1, 1).data[3] > 200)
}

/** The picture in the middle of a square, as large as it gets there. One that has its own ground may lose something of it at the sides, and stands on none. */
function squared(image: HTMLImageElement, side: number, ground?: string, share = 1) {
  const canvas = new OffscreenCanvas(side, side)
  const page = canvas.getContext("2d")!
  page.imageSmoothingQuality = "high"
  if (ground) {
    page.fillStyle = ground
    page.fillRect(0, 0, side, side)
  }
  const { width, height } = sizeOf(image)
  const [least, most] = [Math.min(width, height), Math.max(width, height)]
  const by = fills(image) && most <= least * WIDE ? side / least : (side * share) / most
  page.drawImage(image, (side - width * by) / 2, (side - height * by) / 2, width * by, height * by)
  return canvas
}

/** What is wrong with an icon in a tab, before others see it: it is too wide, or it is lost on a dark or a light one. */
export type Flaw = "wide" | "dark" | "light"
export function flawOf(image: HTMLImageElement): Flaw | null {
  const { width, height } = sizeOf(image)
  if (width > height * WIDE) return "wide"
  try {
    const points = squared(image, 32).getContext("2d")!.getImageData(0, 0, 32, 32).data
    const lights: number[] = []
    for (let i = 0; i < points.length; i += 4) if (points[i + 3] > 100) lights.push((points[i] * 0.3 + points[i + 1] * 0.59 + points[i + 2] * 0.11) / 255)
    const isAll = (like: (light: number) => boolean) => lights.length > 0 && lights.filter(like).length > lights.length * 0.95
    return isAll((l) => l < 0.3) ? "dark" : isAll((l) => l > 0.85) ? "light" : null
  } catch {
    return null // One of another site is not to be looked into.
  }
}

const named = async (canvas: OffscreenCanvas, name: string, type: "image/png" | "image/jpeg") => {
  const blob = await canvas.convertToBlob({ type, quality: 0.86 })
  return new File([blob], name.replace(/\.[^.]*$/, "") + (type === "image/png" ? ".png" : ".jpg"), { type })
}

/** The icon of a tab out of any picture: a square, and no larger than it is ever seen. A drawing stays what it is. */
export async function iconOf(file: File): Promise<File> {
  if (isDrawing(file)) return file
  const image = await imageOf(file)
  const { width, height } = sizeOf(image)
  if (width === height && width <= ICON && file.type === "image/png") return file
  return named(squared(image, Math.min(ICON, Math.max(width, height))), file.name, "image/png")
}

/** The same one for a phone, which knows no drawings and shows black where nothing is painted. */
export async function touchOf(file: File): Promise<File> {
  return named(squared(await imageOf(file), TOUCH, "#fff", 0.76), file.name, "image/png")
}

/** The picture of a link: no drawing and none of the new kinds, because many programs show nothing then. `part` is what is taken of it. */
export async function linkOf(file: File, part?: Region): Promise<File> {
  const image = await imageOf(file)
  const all = part ?? { left: 0, top: 0, ...sizeOf(image) }
  if (!part && /^image\/(png|jpeg)$/.test(file.type) && all.width <= LINK.most && file.size <= LINK.bytes) return file
  const width = isDrawing(file) ? LINK.width : Math.min(LINK.width, all.width)
  const canvas = new OffscreenCanvas(Math.round(width), Math.round((width * all.height) / all.width))
  const page = canvas.getContext("2d")!
  page.imageSmoothingQuality = "high"
  page.fillStyle = "#fff"
  page.fillRect(0, 0, canvas.width, canvas.height)
  page.drawImage(image, all.left, all.top, all.width, all.height, 0, 0, canvas.width, canvas.height)
  return named(canvas, file.name, isDrawing(file) ? "image/png" : "image/jpeg")
}

/** The top of a shot in the shape that a link shows. */
export async function topOf(shot: File): Promise<File> {
  const { width, height } = sizeOf(await imageOf(shot))
  const by = Math.min(width, height * SHAPE)
  return linkOf(shot, { left: (width - by) / 2, top: 0, width: by, height: by / SHAPE })
}

/** What a page says of itself now. Its code may put other words there than index.html has. */
export function useSaid(doc: Document | undefined) {
  const [said, setSaid] = useState<{ title: string; lang: string } | null>(null)
  useEffect(() => {
    if (!doc?.head) return setSaid(null)
    const look = () => setSaid({ title: doc.title, lang: doc.documentElement.lang })
    look()
    const watch = new MutationObserver(look)
    watch.observe(doc.head, { childList: true, subtree: true, characterData: true })
    watch.observe(doc.documentElement, { attributeFilter: ["lang"] })
    return () => watch.disconnect()
  }, [doc])
  return said
}

/** `https://example.uz/shop`, the way a message shows it. */
export const hostOf = (site: string) => site.replace(/^https?:\/\/(www\.)?/, "")
