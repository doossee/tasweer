import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react"

import { findPicture, type Model, type Place } from "@/lib/api"
import { carry, judge, pullOf } from "@/lib/drag"
import { pictureAt, seenOf, spotOf, type Goal, type Spot } from "@/lib/photos"
import type { Pictures } from "@/lib/pictures"
import { findDrops, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { cn } from "@/lib/utils"

type Point = { x: number; y: number }
type Pointer = { clientX: number; clientY: number }

/** The page in its frame, for what is laid over it. */
export type PageView = {
  doc: Document
  tree: Tree
  /** Pixels of the canvas in one pixel of the page. */
  shown: number
  /** Where the pointer is on the page. */
  point(e: Pointer): Point
  /** Where a part of the page is on the canvas. */
  place(r: Rect): { left: number; top: number; width: number; height: number }
  nodeOn(at: Point): TreeNode | null
  /** Returns whether anything has moved. */
  scrollAt(at: Point, dx: number, dy: number): boolean | undefined
}

/** Where the pictures go if they are let go now. */
type Landing = { line: Rect; goal: Goal }

type Props = {
  view: PageView
  model: Model
  entered: string | null
  pictures: Pictures
  /** Files that were given before their place. Otherwise they are being dragged. */
  files: File[] | null
  /** They are on their way, and until they are there the page keeps showing where. */
  busy: boolean
  onTry(place: Place): Promise<string | null>
  onPut(files: File[], goal: Goal): void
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
export function PictureAim({ view, model, entered, pictures, files, busy, onTry, onPut, onCancel }: Props) {
  const { doc, tree, shown, point, place, nodeOn, scrollAt } = view
  const [to, setTo] = useState<Landing | null>(null)
  const box = useRef<HTMLDivElement>(null)
  /** The pointer while it is over the page, whether nobody knows yet what fits there, and since when it is at an end of the page. */
  const now = useRef<{ at: Pointer | null; waiting: boolean; since: number }>({ at: null, waiting: false, since: 0 })
  const fits = useRef(judge(onTry))
  const answers = useRef(new Map<string, boolean | undefined>())
  const several = files ? files.length > 1 : pictures.several

  /** Whether the code names this picture. Each is asked about once. */
  const canGo = (spot: Spot) => {
    const key = JSON.stringify([spot.ids[0], spot.nth, spot.src])
    if (!answers.current.has(key)) {
      answers.current.set(key, undefined)
      findPicture(spot).then(({ why }) => !why, () => false).then((can) => answers.current.set(key, can))
    }
    return answers.current.get(key)
  }
  /** What is likely, and whether it is certain. */
  const find = (at: Point): { landing: Landing | null; sure: boolean } => {
    const dom = several ? null : pictureAt(doc, at.x, at.y)
    const line = dom && seenOf(dom)
    const over = line && inMiddle(line, at) ? spotOf(dom, tree) : null
    const can = over ? canGo(over) : false
    if (over && can !== false) return { landing: { line: line!, goal: { over } }, sure: can === true }
    const found = findDrops(model, tree, entered, null, nodeOn(at), at.x, at.y)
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
    if ((moves && scrollAt(point({ clientX: at.clientX, clientY: Math.max(top + 1, Math.min(bottom - 1, at.clientY)) }), 0, by / shown)) || waiting) aim(at)
  }
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  useEffect(() => carry(() => roll.current(), () => cancel.current()), [])

  const press = {
    onPointerMove: (e: PointerEvent) => void aim(e),
    onPointerLeave: leave,
    onPointerDown(e: PointerEvent) {
      e.stopPropagation()
      const landing = e.button === 0 && !e.ctrlKey && aim(e)
      if (landing) onPut(files!, landing.goal)
    },
  }
  const drag = {
    onDragOver(e: DragEvent) {
      pictures.hold(e.nativeEvent, aim(e) ? "site" : "claude")
    },
    onDragLeave: leave,
    onDrop(e: DragEvent) {
      const landing = aim(e)
      // Where there is no place on the page, the picture is for Claude, as everywhere else.
      if (!landing) return
      setTo(landing)
      onPut(pictures.take(e.nativeEvent), landing.goal)
    },
  }
  const mark = to && place(to.line)
  const tight = mark && (mark.width < ROOM.width || mark.height < ROOM.height)
  return (
    <div ref={box} data-aim="" className={cn("absolute inset-0", busy ? "pointer-events-none" : "cursor-copy")} {...(busy ? {} : files ? press : drag)}>
      {to && (
        <div className={cn("pointer-events-none absolute min-h-1 min-w-1", isLine(to) ? "rounded-full bg-mark" : "rounded-md border-2 border-mark bg-mark/20", busy && "animate-pulse")} style={mark!}>
          {to.goal.over && <span className={cn("absolute left-1/2 -translate-x-1/2 rounded-md bg-mark px-2 py-1 text-xs whitespace-nowrap text-mark-foreground", tight ? "top-full mt-1" : "top-1/2 -translate-y-1/2")}>{busy ? "Заменяю" : "Заменить"}</span>}
        </div>
      )}
    </div>
  )
}

const isLine = ({ goal }: Landing) => !goal.over && !("into" in goal.place)
