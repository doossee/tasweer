// Pictures that come from outside: dropped, pasted or picked from a folder. Those for Claude are kept here, and what becomes of the others lib/photos.ts knows.
import { useEffect, useRef, useState } from "react"

import { fetchPicture, keepPicture, keptUrl, ownUrl, type OwnPicture, type Photo } from "@/lib/api"
import { TYPE } from "@/lib/clip"
import { GIVEN, tell } from "@/lib/desktop"
import { awayIn, type Away } from "@/lib/dragged"
import { isApp } from "@/lib/flutter"
import { recast } from "@/lib/lighter"
import { FROM_FIGMA, isOfFigma, isWritten, picturesIn, SVG } from "@/lib/pasted"

/** `url` is what Claude looks at, a data: address, and `photo` the file itself: the person may ask to put it on the site, or do that without Claude. */
export type Picture = { id: number; name: string; url: string; photo: Photo | null; file: File }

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

const imageAt = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Эту картинку не получилось открыть. Сохраните её ещё раз как PNG или JPEG."))
    image.src = url
  })

/** Where the files lie that the project itself has given. */
const homes = new WeakMap<File, string>()
/** A picture that the project has. From here on it goes the way of all the others. */
export async function ownFile(picture: OwnPicture): Promise<File> {
  const got = await fetch(ownUrl(picture))
  if (!got.ok) throw new Error("Этой картинки в проекте уже нет")
  const blob = await got.blob()
  const file = new File([blob], picture.file.split("/").at(-1)!, { type: blob.type })
  homes.set(file, picture.file)
  return file
}

const isFar = (url: string) => /^https?:/i.test(url)
/** A picture of another page. The code of the page may have it whole, and otherwise the server fetches it: a browser would not let the editor do that. */
export async function fileFrom({ urls, alt }: Away): Promise<File> {
  const far = urls.filter(isFar)
  if (far.length) return fileOf(await fetchPicture({ urls: far, alt }))
  const [url] = urls.filter((url) => /^data:image\//i.test(url))
  if (!url) throw new Error("Эту картинку её сайт показывает только у себя. Сохраните её на компьютер и перетащите файл")
  const blob = await (await fetch(url)).blob()
  return new File([blob], `${alt || "картинка"}.${blob.type.slice(6).replace("+xml", "").replace("jpeg", "jpg")}`, { type: blob.type })
}

const known = new WeakMap<File, Promise<Photo>>()
/** The server keeps the file, and the page tells its size. */
export function keep(file: File): Promise<Photo> {
  const kept = known.get(file) ?? bring(file)
  known.set(file, kept)
  kept.catch(() => known.delete(file))
  return kept
}
/** A place of this width gets all that a picture may be worth. */
const WIDE = 1280
/** Many sites give AVIF, which not every phone shows in an app. There the same picture is of another kind. */
async function bring(file: File): Promise<Photo> {
  const shown = isApp && file.type === "image/avif" ? await recast(file, file.name.replace(/(\.[^.]*)?$/, ".webp"), WIDE) : null
  const about = await keepPicture(bytesOf(await urlOf(shown ?? file)))
  const { naturalWidth, naturalHeight } = await imageAt(keptUrl(about.kept))
  return { ...about, name: file.name, width: naturalWidth, height: naturalHeight, file: homes.get(file), written: isWritten(file) }
}

/** A drawing may be as small as an icon, and Claude has to see what is in it. */
const DRAWING = 1000

/** What Claude looks at. A drawing the browser opens only as a picture of a page, and one from a phone only after the server has turned it into another kind. */
async function read(file: File, photo: Promise<Photo | null>): Promise<string> {
  const image = await createImageBitmap(file).catch(async (error) => {
    const kept = await photo
    if (!kept) throw error
    return imageAt(keptUrl(kept.kept))
  })
  const [width, height] = image instanceof ImageBitmap ? [image.width, image.height] : [image.naturalWidth, image.naturalHeight]
  const isDrawing = file.type === SVG
  const by = isDrawing ? DRAWING / Math.max(width, height) : Math.min(1, SIDE / Math.max(width, height))
  if (by === 1 && file.size <= SMALL && /^image\/(png|jpeg|gif|webp)$/.test(file.type)) return urlOf(file)
  const canvas = new OffscreenCanvas(Math.round(width * by), Math.round(height * by))
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return urlOf(await canvas.convertToBlob({ type: "image/webp", quality: 0.92 }))
}

let count = 0

/** What becomes of a picture: Claude looks at it, or it goes on the site itself, or to what others show of the site. */
export type Use = "claude" | "site" | "about"

export type Pictures = {
  list: Picture[]
  /** Pictures are held over the window, and this becomes of them if they are let go now. */
  held: Use | null
  /** There is more than one of them. */
  several: boolean
  /** One of the list is being dragged out of the chat. There it is already, so only the site has a use for it. */
  moved: Picture | null
  move(picture: Picture | null): void
  /** Shots of the page itself are only to be looked at. */
  add(files: Iterable<File> | Promise<File[]>, shots?: boolean): void
  remove(id: number): void
  /** They are held over a part of the window that has its own use for them. */
  hold(e: DragEvent, use: Use): void
  /** They have been let go there. One of another page has to be fetched, and when that fails the person knows why and there is none. */
  take(e: DragEvent): Promise<File[]>
  /** For a drop or a paste that nobody else has taken. */
  onEvent(e: Event): void
}

/** Listens for what is dropped or pasted on a page, after the page itself has had it. That something of its own is dragged it need not let through. */
export function hear(page: Window, listener: (e: Event) => void) {
  const names = ["paste", "dragover", "drop", "drag"]
  for (const name of names) page.addEventListener(name, listener, name === "drag")
  return () => names.forEach((name) => page.removeEventListener(name, listener, name === "drag"))
}
const awayOf = ({ dataTransfer: data }: DragEvent) => data && awayIn(data.getData("text/html"), data.getData("text/uri-list"))
/** The field of a message, and any field where text is only text. */
const [MESSAGE, FIELD] = ["[data-message]", "input, textarea, [contenteditable]"]
const fieldOf = (e: Event) => (e.target as Element).closest?.(FIELD) ?? null
/** While something is dragged its page is told of that all the time. After so many milliseconds of silence it is not from here. */
const SILENCE = 700

type Options = {
  say(text: string, bad?: boolean): void
  onAdded(): void
  /** They have been pasted, and not into a field. Returns whether something else than showing them to Claude has come of that. */
  onPaste(files: File[]): boolean
}

/** Wherever in the window a picture is dropped or pasted, it joins the next message to Claude, unless what is there takes it for itself. */
export function usePictures({ say, onAdded, onPaste }: Options): Pictures {
  const [list, setList] = useState<Picture[]>([])
  const [held, setHeld] = useState<Use | null>(null)
  const [several, setSeveral] = useState(false)
  const [moved, setMoved] = useState<Picture | null>(null)
  const timer = useRef(0)
  /** When a link or a picture of the site itself was last on its way. */
  const own = useRef(-SILENCE)

  const add = async (files: Iterable<File> | Promise<File[]>, shots = false) => {
    const all = [...(await files)]
    const images = all.filter((f) => f.type.startsWith("image/"))
    if (!images.length) return void (all.length && say("Claude смотрит только картинки: PNG, JPEG, GIF и WebP", true))
    const opened = await Promise.all(images.map(async (f) => {
      const photo = shots ? Promise.resolve(null) : keep(f).catch(() => null)
      const url = await read(f, photo).catch(() => null)
      return url ? { id: ++count, name: f.name, url, photo: await photo, file: f } : null
    }))
    const found = opened.filter((p) => p !== null)
    if (found.length < images.length) say("Эту картинку не получилось открыть", true)
    if (!found.length) return
    if (list.length + found.length > MOST) say(`Можно приложить не больше ${MOST} картинок`, true)
    setList((l) => [...l, ...found].slice(0, MOST))
    onAdded()
  }
  /** It comes from another page. Whether it is a picture or a link shows only when it is let go. A field takes either as text. */
  const isAway = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("text/uri-list")) && performance.now() - own.current > SILENCE && !fieldOf(e)
  const hold = (e: DragEvent, use: Use) => {
    const { dataTransfer: data } = e
    const isFile = data?.types.includes("Files")
    if (!moved && !isFile && !isAway(e)) return
    e.preventDefault()
    data!.dropEffect = "copy"
    if (moved) return
    // A browser that gives the file as well does not say of what kind it is.
    const images = isFile && !isAway(e) ? [...data!.items].filter((i) => i.type.startsWith("image/")).length : 1
    setHeld(images ? use : null)
    setSeveral(images > 1)
    // While something is held over the window this comes again and again, even when it does not move.
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setHeld(null), 600)
  }
  const take = async (e: DragEvent) => {
    e.preventDefault()
    clearTimeout(timer.current)
    setHeld(null)
    setMoved(null)
    if (moved) return [moved.file]
    // They come out of another window, and that one still has the keyboard.
    tell("front")
    const { files, types } = e.dataTransfer!
    const given = [...files]
    const away = awayOf(e)
    const far = away?.urls.some(isFar)
    // Some browsers give the file too, but the one that is right for their page, and that may be a small one.
    if (types.includes("Files") && !far) return given
    if (!away) return say("Это ссылка на страницу, а не картинка. Перетащите саму картинку", true), []
    if (far) say("Скачиваю картинку")
    return fileFrom(away).then((file) => [file], (error) => (given.length ? given : (say(error.message, true), [])))
  }
  const onEvent = (e: Event) => {
    if (e.type === "drag") return void (own.current = performance.now())
    if (e.defaultPrevented || moved) return
    const inField = fieldOf(e)
    const inMessage = inField?.matches(MESSAGE)
    if (e.type === "paste") {
      const { clipboardData: data } = e as ClipboardEvent
      // Blocks of the site have their own way back to it.
      if (!data || (!inMessage && data.types.includes(TYPE))) return
      const files = picturesIn(data)
      // In another field a drawing is the text that it is.
      if (files.length && !(inField && !inMessage && isWritten(files[0]))) {
        e.preventDefault()
        if (inField || !onPaste(files)) add(files)
        return
      }
      if (inField || !isOfFigma(data.getData("text/html"))) return
      e.preventDefault()
      return say(FROM_FIGMA)
    }
    if (e.type === "dragover") return hold(e as DragEvent, "claude")
    const drop = e as DragEvent
    if (drop.dataTransfer?.types.includes("Files") || isAway(drop) || (inMessage && awayOf(drop))) add(take(drop))
  }
  const latest = useRef(onEvent)
  latest.current = (e) => (e.type === GIVEN ? void add((e as CustomEvent<Parameters<typeof fileOf>[0][]>).detail.map(fileOf)) : onEvent(e))
  useEffect(() => {
    const listener = (e: Event) => latest.current(e)
    window.addEventListener(GIVEN, listener)
    const deaf = hear(window, listener)
    return () => (window.removeEventListener(GIVEN, listener), deaf())
  }, [])
  return { list, held: moved ? "site" : held, several: several && !moved, moved, move: setMoved, add, remove: (id) => setList((l) => l.filter((p) => p.id !== id)), hold, take, onEvent }
}

/** What is sent: the bytes without the words before them. */
export const bytesOf = (url: string) => url.slice(url.indexOf(",") + 1)
/** A picture as it goes with a message. */
export const sentOf = ({ url, photo }: Picture) => ({ data: bytesOf(url), ...photo })
