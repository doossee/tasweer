import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react"
import { ClipboardPaste, ImageUp } from "lucide-react"

import type { Say } from "@/App"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { ownUrl, type OwnPicture } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { menuRoom } from "@/lib/desktop"
import { learn, type Size } from "@/lib/framing"
import { OUT, stepFrom } from "@/lib/grid"
import { nameKeys } from "@/lib/keys"
import { askClipboard, canAsk, takesPasted } from "@/lib/pasted"
import { isSeen, onScreens, seenOf, tryPicture, type Choice } from "@/lib/photos"
import { fits } from "@/lib/search"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { weightOf } from "@/lib/words"

const COLUMNS = 3
/** A list that is longer than what is seen of it is looked through by typing. */
const LONG = 12
/** Nobody looks through more than this, and the window would become slow. */
const MOST = 240
/** A photo fills its place in the list. What may be a logo by its shape is shown whole, and so is a small picture. */
const FILLS = { shape: 2.2, side: 160 }

const nameOf = ({ file }: OwnPicture) => file.split("/").at(-1)!
const isDrawing = ({ file }: OwnPicture) => /\.svg$/i.test(file)
const isPhoto = ({ file }: OwnPicture) => /\.jpe?g$/i.test(file)

/** So much the panel takes with the room around it. */
const SPACE = { width: 336, height: 440 }
/** Beside the picture there is the most to see of it. One that takes the whole window has the panel over its end. */
function besides(dom: Element): { side: "right" | "left" | "bottom" | "top"; at: DOMRect } {
  const frame = dom.ownerDocument.defaultView!.frameElement as HTMLIFrameElement
  const [page, box] = [frame.getBoundingClientRect(), frame.parentElement!.getBoundingClientRect()]
  const by = page.width / frame.offsetWidth
  const seen = seenOf(dom)
  const [left, top] = [Math.max(box.left, page.left + seen.left * by), Math.max(box.top, page.top + seen.top * by)]
  const [right, bottom] = [Math.min(box.right, page.left + seen.right * by), Math.min(box.bottom, page.top + seen.bottom * by)]
  const at = new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
  const room = menuRoom()
  if (innerWidth - right > SPACE.width) return { side: "right", at }
  if (left - room.left > SPACE.width) return { side: "left", at }
  if (innerHeight - bottom > SPACE.height) return { side: "bottom", at }
  if (top > SPACE.height) return { side: "top", at }
  return { side: "left", at: new DOMRect(right, top, 0, at.height) }
}

type Props = {
  choice: Choice
  /** The pages of all screens that are shown. */
  trees: Tree[]
  /** The button for new blocks, by which a new picture is chosen. */
  plus: RefObject<HTMLButtonElement | null>
  /** What becomes of a new one. */
  note: string
  say: Say
}

/** Pictures that the project has, to put one of them on the page. While one of them is pointed at, the page shows it. */
export function PicturePicker({ choice: { own, over, near, answer }, trees, plus, note, say }: Props) {
  const [typed, setTyped] = useState("")
  const [pointed, setPointed] = useState<OwnPicture | null>(null)
  const [size, setSize] = useState<Size | null>(null)
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const other = useRef<HTMLButtonElement>(null)
  const isLong = own.length > LONG
  // The page changes under the panel while pictures are tried on it, and the panel stays where it is.
  const { side, at } = useMemo(() => {
    // The page may have been loaded anew while the server was asked, and then the picture is not there any more.
    if (over && isSeen(over.dom)) return besides(over.dom)
    if (near) return { side: "left" as const, at: near.getBoundingClientRect() }
    return { side: undefined, at: (!over && plus.current?.getBoundingClientRect()) || new DOMRect(innerWidth / 2, innerHeight / 2) }
  }, [])
  const anchor = useRef({ getBoundingClientRect: () => at })
  const doms = useMemo(() => (over ? onScreens(over, trees) : []), [])

  const found = useMemo(() => own.filter((one) => fits(nameOf(one), one.file, typed)), [own, typed])
  const shown = found.slice(0, MOST)
  const on = shown.find((one) => one === pointed) ?? (typed.trim() ? shown[0] : undefined)
  const active = on && `${id}-${shown.indexOf(on)}`

  useEffect(() => {
    setSize(null)
    if (!on || on.now) tryPicture([], null)
    if (!on) return
    let gone = false
    // The page would be blank there while the picture is on its way.
    const url = ownUrl(on)
    learn(url).then((size) => {
      if (gone) return
      if (!isDrawing(on)) setSize(size)
      if (over && !on.now) tryPicture(doms, { url, size })
    }, () => {})
    return () => void (gone = true)
  }, [on])

  const take = (one: OwnPicture) => answer(one.now ? null : one)
  const paste = () => askClipboard().then((file) => (file ? answer(file) : say("В буфере нет картинки. Скопируйте её и нажмите ещё раз")), (error) => say(error.message, true))
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Enter" && on && !(e.target as Element).closest("[data-slot=row-button]")) {
      e.preventDefault()
      return take(on)
    }
    const to = stepFrom(on ? shown.indexOf(on) : OUT, e.key, shown.length, COLUMNS)
    const { selectionStart = 0, selectionEnd = 0, value = "" } = e.target as HTMLInputElement
    // Words that are being typed are gone through first.
    const isTyped = !pointed && (e.key === "ArrowLeft" ? selectionEnd! > 0 : e.key === "ArrowRight" && selectionStart! < value.length)
    if (to === null || isTyped) return
    e.preventDefault()
    setPointed(shown[to] ?? null)
    list.current!.children[to]?.scrollIntoView({ block: "nearest" })
    if (!isLong) (to === OUT ? other : list).current!.focus({ preventScroll: true })
  }
  return (
    <Popover open onOpenChange={(open) => open || answer(null)}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        data-pictures=""
        aria-label="Картинки"
        side={side}
        className="flex w-80 flex-col"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          if (!isLong) list.current!.focus()
        }}
        onKeyDown={onKeyDown}
        onPaste={takesPasted(answer)}
      >
        {isLong && (
          <Input
            autoFocus
            role="combobox"
            aria-label="Найти картинку"
            aria-expanded
            aria-controls={id}
            aria-activedescendant={active}
            placeholder="Название файла или папки"
            className="mb-1.5"
            value={typed}
            onChange={(e) => (setTyped(e.target.value), setPointed(null))}
          />
        )}
        <RowButton ref={other} onClick={() => answer("file")}>
          <ImageUp />С компьютера…
        </RowButton>
        {canAsk() && (
          <RowButton onClick={paste}>
            <ClipboardPaste />
            <span className="flex-1">Из буфера обмена</span>
            <kbd className="font-sans text-xs text-muted-foreground">{nameKeys("Mod+KeyV")}</kbd>
          </RowButton>
        )}
        <div ref={list} id={id} role="listbox" tabIndex={0} aria-label="Картинки проекта" aria-activedescendant={active} className="mt-1.5 grid max-h-80 grid-cols-3 gap-1.5 overflow-y-auto outline-none" onPointerLeave={() => setPointed(null)}>
          {shown.map((one, i) => (
            <button
              key={one.file}
              id={`${id}-${i}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={one === on}
              aria-label={nameOf(one)}
              className={cn("see-through flex aspect-4/3 items-center justify-center overflow-hidden rounded-lg p-2 -outline-offset-2 outline-foreground has-data-fills:p-0", one.now && "outline-2 outline-ring", one === on && "outline-2")}
              onPointerMove={() => one === on || setPointed(one)}
              onClick={() => take(one)}
            >
              <img
                src={ownUrl(one)}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                className="max-h-full max-w-full data-fills:size-full data-fills:object-cover"
                data-fills={isPhoto(one) ? "" : undefined}
                onLoad={({ currentTarget: image }) => {
                  const { naturalWidth: w, naturalHeight: h } = image
                  if (!isPhoto(one)) image.toggleAttribute("data-fills", !isDrawing(one) && Math.min(w, h) > FILLS.side && Math.max(w / h, h / w) < FILLS.shape)
                }}
              />
            </button>
          ))}
        </div>
        {!found.length && <PanelNote className="px-2 py-1.5">Такой картинки в проекте нет.</PanelNote>}
        <PanelNote className="flex justify-between gap-3 px-2 pt-2 pb-0.5">
          {on ? (
            <>
              <span className="truncate" title={on.file}>
                {nameOf(on)}
              </span>
              <span className="shrink-0 tabular-nums">{on.now ? `сейчас ${CALLED.at}` : [size && `${size.width} × ${size.height}`, weightOf(on.bytes)].filter(Boolean).join(" · ")}</span>
            </>
          ) : (
            <span className="truncate">{found.length > MOST ? `Показаны первые ${MOST} из ${found.length}` : note}</span>
          )}
        </PanelNote>
      </PopoverContent>
    </Popover>
  )
}
