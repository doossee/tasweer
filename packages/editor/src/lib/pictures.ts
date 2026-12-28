// Pictures for Claude: dropped, pasted or picked from a folder.
import { useEffect, useRef, useState } from "react"

import { GIVEN } from "@/lib/desktop"

export type Picture = { id: number; name: string; /** A data: address. */ url: string }

/** Same as in packages/tasweer/src/pictures.js. */
const MOST = 6
/** More than this Claude does not see anyway, and a screenshot of a large display is several times larger. */
const SIDE = 2000
const SMALL = 1 << 20

const urlOf = (blob: Blob) =>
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

export type Pictures = {
  list: Picture[]
  /** A picture is held over the window and can be let go. */
  dragged: boolean
  add(files: Iterable<File>): void
  remove(id: number): void
  /** For a drop or a paste that nobody else has taken. */
  onEvent(e: Event): void
}

/** Wherever in the window a picture is dropped or pasted, it joins the next message to Claude. */
export function usePictures(say: (text: string, bad?: boolean) => void, onAdded: () => void): Pictures {
  const [list, setList] = useState<Picture[]>([])
  const [dragged, setDragged] = useState(false)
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
  const onEvent = (e: Event) => {
    if (e.defaultPrevented) return
    if (e.type === "paste") {
      const files = (e as ClipboardEvent).clipboardData?.files
      // A picture copied from a page comes with its address as text, and the picture is what was meant.
      if (!files?.length || ![...files].some((f) => f.type.startsWith("image/"))) return
      e.preventDefault()
      return void add(files)
    }
    const data = (e as DragEvent).dataTransfer
    if (!data?.types.includes("Files")) return
    e.preventDefault()
    clearTimeout(timer.current)
    if (e.type === "drop") {
      setDragged(false)
      return void add([...data.files])
    }
    data.dropEffect = "copy"
    setDragged([...data.items].some((i) => i.type.startsWith("image/")))
    // While something is held over the window this comes again and again, even when it does not move.
    timer.current = window.setTimeout(() => setDragged(false), 600)
  }
  const latest = useRef(onEvent)
  latest.current = (e) => (e.type === GIVEN ? void add((e as CustomEvent<Parameters<typeof fileOf>[0][]>).detail.map(fileOf)) : onEvent(e))
  useEffect(() => {
    const listener = (e: Event) => latest.current(e)
    const names = ["paste", "dragover", "drop", GIVEN]
    for (const name of names) window.addEventListener(name, listener)
    return () => names.forEach((name) => window.removeEventListener(name, listener))
  }, [])
  return { list, dragged, add, remove: (id) => setList((l) => l.filter((p) => p.id !== id)), onEvent }
}

/** What is sent: the bytes without the words before them. */
export const bytesOf = (list: Picture[]) => list.map((p) => p.url.slice(p.url.indexOf(",") + 1))
