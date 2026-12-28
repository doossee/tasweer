// Pictures that come from outside: dropped, pasted or picked from a folder. Those for Claude are kept here, and what becomes of the others lib/photos.ts knows.
import { useEffect, useRef, useState } from "react"

import { GIVEN } from "@/lib/desktop"

export type Picture = { id: number; name: string; /** A data: address. */ url: string }

/** Same as in packages/tasweer/src/pictures.js. */
const MOST = 6
/** More than this Claude does not see anyway, and a screenshot of a large display is several times larger. */
const SIDE = 2000
const SMALL = 1 << 20

export const urlOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/** From what the app's window has read or taken itself. */
export const fileOf = ({ name, type, data }: { name: string; type: string; /** In base64. */ data: string }) => new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type })

async function read(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const by = Math.min(1, SIDE / Math.max(image.width, image.height))
  if (by === 1 && file.size <= SMALL && /^image\/(png|jpeg|gif|webp)$/.test(file.type)) return urlOf(file)
  const canvas = new OffscreenCanvas(Math.round(image.width * by), Math.round(image.height * by))
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return urlOf(await canvas.convertToBlob({ type: "image/webp", quality: 0.92 }))
}

let count = 0

/** What becomes of a picture: Claude looks at it, or it goes on the site itself. */
export type Use = "claude" | "site"

export type Pictures = {
  list: Picture[]
  /** Pictures are held over the window, and this becomes of them if they are let go now. */
  held: Use | null
  /** There is more than one of them. */
  several: boolean
  add(files: Iterable<File>): void
  remove(id: number): void
  /** They are held over a part of the window that has its own use for them. */
  hold(e: DragEvent, use: Use): void
  /** They have been let go there. */
  take(e: DragEvent): File[]
  /** For a drop or a paste that nobody else has taken. */
  onEvent(e: Event): void
}

/** Wherever in the window a picture is dropped or pasted, it joins the next message to Claude, unless what is there takes it for itself. */
export function usePictures(say: (text: string, bad?: boolean) => void, onAdded: () => void): Pictures {
  const [list, setList] = useState<Picture[]>([])
  const [held, setHeld] = useState<Use | null>(null)
  const [several, setSeveral] = useState(false)
  const timer = useRef(0)

  const add = async (files: Iterable<File>) => {
    const all = [...files]
    const images = all.filter((f) => f.type.startsWith("image/"))
    if (!images.length) return void (all.length && say("Claude смотрит только картинки: PNG, JPEG, GIF и WebP", true))
    const opened = await Promise.all(images.map((f) => read(f).then((url) => ({ id: ++count, name: f.name, url }), () => null)))
    const found = opened.filter((p) => p !== null)
    if (found.length < images.length) say("Эту картинку не получилось открыть", true)
    if (!found.length) return
    if (list.length + found.length > MOST) say(`Можно приложить не больше ${MOST} картинок`, true)
    setList((l) => [...l, ...found].slice(0, MOST))
    onAdded()
  }
  const hold = (e: DragEvent, use: Use) => {
    const { dataTransfer: data } = e
    if (!data?.types.includes("Files")) return
    e.preventDefault()
    data.dropEffect = "copy"
    const images = [...data.items].filter((i) => i.type.startsWith("image/")).length
    setHeld(images ? use : null)
    setSeveral(images > 1)
    // While something is held over the window this comes again and again, even when it does not move.
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setHeld(null), 600)
  }
  const take = (e: DragEvent) => {
    e.preventDefault()
    clearTimeout(timer.current)
    setHeld(null)
    return [...e.dataTransfer!.files]
  }
  const onEvent = (e: Event) => {
    if (e.defaultPrevented) return
    if (e.type === "paste") {
      const files = (e as ClipboardEvent).clipboardData?.files
      // A picture copied from a page comes with its address as text, and the picture is what was meant.
      if (!files?.length || ![...files].some((f) => f.type.startsWith("image/"))) return
      e.preventDefault()
      return void add(files)
    }
    if (e.type === "dragover") return hold(e as DragEvent, "claude")
    if ((e as DragEvent).dataTransfer?.types.includes("Files")) add(take(e as DragEvent))
  }
  const latest = useRef(onEvent)
  latest.current = (e) => (e.type === GIVEN ? void add((e as CustomEvent<Parameters<typeof fileOf>[0][]>).detail.map(fileOf)) : onEvent(e))
  useEffect(() => {
    const listener = (e: Event) => latest.current(e)
    const names = ["paste", "dragover", "drop", GIVEN]
    for (const name of names) window.addEventListener(name, listener)
    return () => names.forEach((name) => window.removeEventListener(name, listener))
  }, [])
  return { list, held, several, add, remove: (id) => setList((l) => l.filter((p) => p.id !== id)), hold, take, onEvent }
}

/** What is sent: the bytes without the words before them. */
export const bytesOf = (url: string) => url.slice(url.indexOf(",") + 1)
