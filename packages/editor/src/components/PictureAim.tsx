import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react"

import { findPicture, type Place, type Seam } from "@/lib/api"
import { carry, judge, pullOf } from "@/lib/drag"
import { isRight } from "@/lib/keys"
import { pictureAt, seenOf, spotOf, type Goal, type Spot } from "@/lib/photos"
import type { Pictures } from "@/lib/pictures"
import type { Drop, Rect, Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"

type Point = { x: number; y: number }
type Pointer = { clientX: number; clientY: number }

/** The page in its frame, for what is laid over it. */
export type PageView = {
  doc: Document
  tree: Tree
  /** Pixels of the canvas in one pixel of the page, and how high the page is there. */
  shown: number
  height: number
  /** Where the pointer is on the page. */
  point(e: Pointer): Point
  /** Where a part of the page is on the canvas. */
  place(r: Rect): { left: number; top: number; width: number; height: number }
  /** Where something new can go from there, the likeliest first. */
  dropsAt(at: Point): Drop[]
  /** The nearest place between the pieces of a long text, when the point is in one. */
  seamAt(at: Point): { line: Rect; seam: Seam } | null
  /** Returns whether anything has moved. Where nothing can under the first point, it is what is `behind` that does. */
  scrollAt(at: Point, dx: number, dy: number, behind?: Point): boolean | undefined
  /** Whether a file can take the place of this drawing. */
  draws(svg: Element): boolean
}

/** Where the pictures go if they are let go now. The code may not name the one under them: then only Claude can find out where it comes from. */
type Landing = { line: Rect; goal: Goal; asks?: Spot }

type Props = {
  view: PageView
  pictures: Pictures
  /** Files that were given before their place. Otherwise they are being dragged. */
  files: File[] | null
  /** They are on their way, and until they are there the page keeps showing where. */
  busy: boolean
  onTry(at: { place: Place } | { seam: Seam }): Promise<string | null>
  onPut(files: File[] | Promise<File[]>, goal: Goal): void
  /** Claude is to put them in the place of this one. */
  onAsk(files: File[], over: Spot): void
  onCancel(): void
}

/** So much of a picture at its edges belongs to the places beside it. */
const EDGE = 24
const inMiddle = (r: Rect, { x, y }: Point) => {
  const at = (from: number, to: number, p: number) => Math.min(p - from, to - p) > Math.min(EDGE, (to - from) / 5)
  return at(r.left, r.right, x) && at(r.top, r.bottom, y)
}
/** The word stands in the picture where it has the room, and otherwise under it. */
const ROOM = { width: 88, height: 40 }
/** Whoever brings a file from outside comes over the edge of the page, and only stays there to see what is further. */
const STAY = 350

/** Pictures look for their place on the page: between its blocks, or in the place of another one. */
export function PictureAim({ view, pictures, files, busy, onTry, onPut, onAsk, onCancel }: Props) {
  const { doc, tree, shown, point, place, dropsAt, seamAt, scrollAt, draws } = view
  const [to, setTo] = useState<Landing | null>(null)
  const box = useRef<HTMLDivElement>(null)
  /** The pointer while it is over the page, whether nobody knows yet what fits there, and since when it is at an end of the page. */
  const now = useRef<{ at: Pointer | null; waiting: boolean; since: number }>({ at: null, waiting: false, since: 0 })
  const fits = useRef(judge((place) => onTry({ place })))
  const answers = useRef(new Map<string, boolean | undefined>())
  const several = files ? files.length > 1 : pictures.several

  /** Each thing is asked about once. */
  const know = (about: unknown[], ask: () => Promise<string | null>) => {
    const key = JSON.stringify(about)
    if (!answers.current.has(key)) {
      answers.current.set(key, undefined)
      ask().then((why) => !why, () => false).then((can) => answers.current.set(key, can))
    }
    return answers.current.get(key)
  }
  /** Whether the code names this picture. */
  const canGo = (spot: Spot) => know([spot.ids[0], spot.nth, spot.src, spot.beside], () => findPicture(spot).then(({ why }) => why))
  /** What is likely, and whether it is certain. */
  const find = (at: Point): { landing: Landing | null; sure: boolean } => {
    const dom = several ? null : pictureAt(doc, at.x, at.y, draws)
    const line = dom && seenOf(dom)
    const over = line && inMiddle(line, at) ? spotOf(dom, tree) : null
    if (over) {
      const can = canGo(over)
      return { landing: { line: line!, goal: { over }, ...(can === false && { asks: over }) }, sure: can !== undefined }
    }
    const between = seamAt(at)
    const can = between && know([between.seam], () => onTry({ seam: between.seam }))
    // A text that is not in the files of the project is a block like any other.
    if (between && can !== false) return { landing: { line: between.line, goal: { seam: between.seam, wide: between.line.right - between.line.left } }, sure: can !== undefined }
    const found = dropsAt(at)
    const drop = fits.current(found)
    const likely = drop === undefined ? found[0] : drop
    return { landing: likely?.place ? { line: likely.line, goal: { place: likely.place } } : null, sure: drop !== undefined }
  }
  const aim = (e: Pointer) => {
    now.current.at = { clientX: e.clientX, clientY: e.clientY }
    const { landing, sure } = find(point(e))
    now.current.waiting = !sure
    // Until it is certain, what was shown before stays.
    if (sure) setTo(landing)
    return landing
  }
  const leave = () => {
    now.current.at = null
    setTo(null)
  }

  /** The page moves by itself when a file is held at one of its ends: the wheel does not work meanwhile. */
  const roll = useRef(() => {})
  roll.current = () => {
    const { at, waiting } = now.current
    if (!at || busy) return
    const { top, bottom } = box.current!.getBoundingClientRect()
    const by = files ? 0 : pullOf(at.clientY, top, bottom)
    if (!by) now.current.since = 0
    else now.current.since ||= performance.now()
    const moves = by && performance.now() - now.current.since > STAY
    const near = (y: number) => point({ clientX: at.clientX, clientY: y })
    if ((moves && scrollAt(near(Math.max(top + 1, Math.min(bottom - 1, at.clientY))), 0, by / shown, near((top + bottom) / 2))) || waiting) aim(at)
  }
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  useEffect(() => carry(() => roll.current(), () => cancel.current()), [])

  const letGo = async (coming: File[] | Promise<File[]>, { goal, asks }: Landing) => {
    if (!asks) return onPut(coming, goal)
    const all = await coming
    if (all.length) onAsk(all, asks)
  }
  const press = {
    onPointerMove: (e: PointerEvent) => void aim(e),
    onPointerLeave: leave,
    onPointerDown(e: PointerEvent) {
      e.stopPropagation()
      const landing = !isRight(e) && aim(e)
      if (landing) void letGo(files!, landing)
    },
  }
  const drag = {
    onDragOver(e: DragEvent) {
      const landing = aim(e)
      if (landing || !pictures.moved) pictures.hold(e.nativeEvent, landing && !landing.asks ? "site" : "claude")
    },
    onDragLeave: leave,
    onDrop(e: DragEvent) {
      const landing = aim(e)
      // Where there is no place on the page, the picture is for Claude, as everywhere else.
      if (!landing) return
      setTo(landing)
      void letGo(pictures.take(e.nativeEvent), landing)
    },
  }
  const mark = to && place(to.line)
  const tight = mark && (mark.width < ROOM.width || mark.height < ROOM.height)
  return (
    <div ref={box} data-aim="" className={cn("absolute inset-0", busy ? "pointer-events-none" : "cursor-copy")} {...(busy ? {} : files ? press : drag)}>
      {to && (
        <div className={cn("pointer-events-none absolute min-h-1 min-w-1", isLine(to) ? "rounded-full bg-mark" : to.asks ? "rounded-md border-2 border-mark-component bg-mark-component/20" : "rounded-md border-2 border-mark bg-mark/20", busy && "animate-pulse")} style={mark!}>
          {to.goal.over && (
            <span className={cn("absolute left-1/2 -translate-x-1/2 rounded-md px-2 py-1 text-xs whitespace-nowrap text-mark-foreground", to.asks ? "bg-mark-component" : "bg-mark", tight ? "top-full mt-1" : "top-1/2 -translate-y-1/2")}>
              {to.asks ? "Заменит Claude" : busy ? "Заменяю" : "Заменить"}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

const isLine = ({ goal }: Landing) => !goal.over && (goal.seam !== undefined || !("into" in goal.place))
