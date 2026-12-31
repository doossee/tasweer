import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react"
import { cva, type VariantProps } from "class-variance-authority"

import type { PageView } from "@/components/PictureAim"
import type { Changes, Slot, Theme } from "@/lib/api"
import { isCut, seenPart } from "@/lib/cuts"
import { carry } from "@/lib/drag"
import { edgesOf, gripsOf, type Edges, type Grip, type Point, type Pulled, type Subject, type Wish, type Within } from "@/lib/grips"
import { isDeep, isRight, PULLED } from "@/lib/keys"
import type { Look } from "@/lib/preview"
import { changedBy } from "@/lib/properties"
import { decidesOn } from "@/lib/sides"
import type { Rect } from "@/lib/tree"
import { cn } from "@/lib/utils"

export type GripView = PageView & {
  /** The block that is selected. */
  dom: HTMLElement
  tone: Tone
  /** The part of the page that it can be seen in. Null for all of it. */
  opening: Rect | null
  /** A press on a grip that has not become more than a press is one on the page. */
  onTap(e: PointerEvent): void
  onPull(on: boolean): void
}

type Props = {
  view: GripView
  /** Where the classes of the block are. */
  slot: Slot
  theme: Theme
  /** Width of the screen that it is changed on. */
  width: number
  /** The properties that this place decides about. Null for all of them. */
  only: string[] | null
  onPreview(look: Look | null, within?: Within): void
  onChange(changes: Changes): void
}

/** So far a hand moves when it only presses. */
const STILL = 3
/** The block is meant while the pointer is so close to it. */
const REACH = 10
/** And a place for room that is not there yet, when the pointer is so close to that. */
const NEAR = 20

const CURSORS = { x: "cursor-ew-resize", y: "cursor-ns-resize", tl: "cursor-nwse-resize", br: "cursor-nwse-resize", rb: "cursor-nwse-resize", tr: "cursor-nesw-resize", bl: "cursor-nesw-resize" }
const cursorOf = ({ key, way }: Grip) => CURSORS[way === "both" ? (key.replace("edge-", "") as "tl") : way]

const tones = cva("", { variants: { tone: { plain: "bg-mark", component: "bg-mark-component", custom: "bg-mark-custom" }, part: { bar: "", area: "opacity-15" } } })
type Tone = NonNullable<VariantProps<typeof tones>["tone"]>

const wishOf = (e: Pick<globalThis.MouseEvent, "altKey" | "shiftKey" | "metaKey" | "ctrlKey">): Wish => ({ both: e.altKey, all: e.shiftKey, exact: isDeep(e) })

/** What the selected block is pulled by, right on the page. It comes with the pointer, and stays out of the way of everything else. */
export function Handles({ view, slot: { classes, units, taken = [], own = {}, boxes }, theme, width, only, onPreview, onChange }: Props) {
  const { dom, tone, opening, shown, tree, point, place } = view
  const can = (property: string) => decidesOn(only, property)
  // What this copy of a component says itself is not changed in the component.
  const subject: Subject = { dom, classes, units, theme, width, shown, taken: [...taken, ...Object.keys(own)], boxes, can }
  const root = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const [near, setNear] = useState<string | null>(null)
  const [hot, setHot] = useState<string | null>(null)
  const [edges, setEdges] = useState<Edges>({})
  const [pulled, setPulled] = useState<{ grip: Grip; at: Point; to: Pulled } | null>(null)
  const held = useRef<{ grip: Grip; x: number; y: number; from: Point; at: { clientX: number; clientY: number }; wish: Wish; go: ReturnType<Grip["take"]> | null; to: Pulled | null; look: string; free?(): void } | null>(null)

  const grips = over || pulled ? gripsOf(subject, edges) : []
  const latest = useRef({ subject, grips, point, onPreview })
  latest.current = { subject, grips, point, onPreview }

  // Which sides go after the hand is found out on the page, and it is another matter once the page is another.
  useEffect(() => {
    if (over && !held.current?.go) setEdges(edgesOf(latest.current.subject))
  }, [over, dom, classes, tree])

  useEffect(() => {
    const overlay = root.current!.parentElement!
    const onMove = (e: globalThis.PointerEvent) => {
      const { subject, grips, point } = latest.current
      const { x, y } = point(e)
      const by = REACH / subject.shown
      const box = subject.dom.getBoundingClientRect()
      const style = getComputedStyle(subject.dom)
      const [top, right, bottom, left] = [style.marginTop, style.marginRight, style.marginBottom, style.marginLeft].map((size) => Math.max(0, Math.min(100, Number.parseFloat(size) || 0)))
      setOver(x > box.left - left - by && x < box.right + right + by && y > box.top - top - by && y < box.bottom + bottom + by)
      setNear(grips.find((g) => g.faint && Math.hypot(g.at.x - x, g.at.y - y) * subject.shown < NEAR)?.key ?? null)
    }
    const onLeave = () => {
      setOver(false)
      setNear(null)
    }
    overlay.addEventListener("pointermove", onMove)
    overlay.addEventListener("pointerleave", onLeave)
    return () => {
      overlay.removeEventListener("pointermove", onMove)
      overlay.removeEventListener("pointerleave", onLeave)
    }
  }, [])

  const end = () => {
    const h = held.current
    held.current = null
    h?.free?.()
    setPulled(null)
    setHot(null)
    if (h?.go) view.onPull(false)
  }
  const putBack = () => {
    if (held.current?.go) latest.current.onPreview(null)
    end()
  }
  const step = useRef(() => {})
  step.current = () => {
    const h = held.current
    if (!h?.go) return
    const at = point(h.at)
    const to = h.go({ x: at.x - h.from.x, y: at.y - h.from.y }, h.wish)
    const look = JSON.stringify(to.look)
    // The page has to be where the hand is, and not on its way there.
    if (look !== h.look) onPreview({ ...to.look, transition: "none" }, h.grip.within)
    h.look = look
    h.to = to
    setPulled((was) => (was && was.at.x === at.x && was.at.y === at.y && JSON.stringify(was.to.look) === look ? was : { grip: h.grip, at, to }))
  }

  const onDown = (e: PointerEvent, grip: Grip) => {
    if (isRight(e)) return
    e.stopPropagation()
    root.current!.setPointerCapture(e.pointerId)
    held.current = { grip, x: e.clientX, y: e.clientY, from: point(e), at: e.nativeEvent, wish: wishOf(e), go: null, to: null, look: "" }
  }
  const onMove = (e: PointerEvent) => {
    const h = held.current
    if (!h) return
    h.at = e.nativeEvent
    h.wish = wishOf(e)
    if (h.go || Math.hypot(e.clientX - h.x, e.clientY - h.y) < STILL) return
    h.go = h.grip.take()
    h.free = carry(() => step.current(), putBack)
    view.onPull(true)
  }
  const onUp = (e: PointerEvent) => {
    const h = held.current
    if (!h) return
    e.stopPropagation()
    step.current()
    end()
    if (!h.go) return view.onTap(e)
    const changes = h.to!.changes(classes)
    // Two steps may be of one size, and then nothing has changed.
    if (!changedBy(classes, changes, theme).length) onPreview(null)
    else onChange(changes)
  }
  const isPulled = pulled !== null
  // A key may be pressed while the hand is still.
  useEffect(() => {
    if (!isPulled) return
    const onKey = (e: KeyboardEvent) => {
      if (held.current) held.current.wish = wishOf(e)
      if (e.key === "Alt") e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("keyup", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("keyup", onKey)
    }
  }, [isPulled])
  // The block is gone, or another one is selected.
  const leave = useRef(putBack)
  leave.current = putBack
  useLayoutEffect(() => () => void (held.current && leave.current()), [])

  // Once something is in the hand, the rest is not needed.
  const seen = grips.filter((g) => (pulled ? g.key === pulled.grip.key || pulled.to.kin.includes(g.key) : !g.faint || g.key === near || g.key === hot))
  const now = pulled ? grips.find((g) => g.key === pulled.grip.key) : grips.find((g) => g.key === hot)
  const kin = pulled ? pulled.to.kin : (now?.kin ?? [])
  const on = (r: Point) => place({ left: r.x, top: r.y, right: r.x, bottom: r.y })
  const label = pulled ? { ...on(pulled.at), name: pulled.to.name } : now && { ...on(now.at), name: now.name }

  /** What a list has scrolled away lies behind other things, and is not taken through them. What is in the hand goes on. */
  const seenIn = () => {
    const box = dom.getBoundingClientRect()
    const part = seenPart(box, opening)
    if (!part) return "inset(50%)"
    const { left, top, width, height } = place(part)
    const cut = isCut(box, part)
    return `rect(${cut.top ? `${top}px` : "auto"} ${cut.right ? `${left + width}px` : "auto"} ${cut.bottom ? `${top + height}px` : "auto"} ${cut.left ? `${left}px` : "auto"})`
  }

  return (
    <div ref={root} data-grips="" aria-hidden="true" style={{ clipPath: opening && !pulled ? seenIn() : undefined }} className={cn("absolute inset-0 in-data-measuring:opacity-0", pulled ? cursorOf(pulled.grip) : "pointer-events-none")} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={putBack}>
      {now?.kind !== "corner" && grips.filter((g) => g.kind !== "edge" && kin.includes(g.key)).map((g) => <div key={g.key} data-area={g.key} className={cn("absolute", tones({ tone, part: "area" }))} style={place(g.area)} />)}
      {seen.map((g) => (
        <GripSpot key={g.key} grip={g} view={view} tone={tone} on={(pulled?.grip.key ?? hot) === g.key} still={isPulled} onPointerDown={(e) => onDown(e, g)} onHover={(is) => !held.current && setHot(is ? g.key : null)} />
      ))}
      {label && now && (
        <span className={cn("absolute rounded-sm px-1.5 text-xs whitespace-nowrap text-mark-foreground tabular-nums", tones({ tone }))} style={{ left: label.left + 14, top: label.top + 10 }}>
          {label.name}
        </span>
      )}
    </div>
  )
}

type SpotProps = {
  grip: Grip
  view: GripView
  tone: Tone
  on: boolean
  /** Something is pulled already, and the others wait. */
  still: boolean
  onPointerDown(e: PointerEvent): void
  onHover(is: boolean, e: MouseEvent): void
}

/** How long the place is that a bar is taken by, and how wide. */
const LONG = 28
const WIDE = 12
const SIDE = 8

function GripSpot({ grip, view, tone, on, still, onPointerDown, onHover }: SpotProps) {
  const { kind, way, at, area, label, key } = grip
  const spot = view.place({ left: at.x, top: at.y, right: at.x, bottom: at.y })
  const box = view.place(area)
  const upright = way === "x"
  const long = Math.min(LONG, upright ? box.height : box.width)
  const size =
    kind === "edge" && way !== "both"
      ? upright ? { width: SIDE, height: box.height } : { width: box.width, height: SIDE }
      : way === "both" ? { width: WIDE, height: WIDE } : upright ? { width: WIDE, height: long } : { width: long, height: WIDE }
  const left = kind === "edge" && way === "y" ? box.left + box.width / 2 : spot.left
  const top = kind === "edge" && way === "x" ? box.top + box.height / 2 : spot.top
  return (
    <div
      data-grip={key}
      title={`${label}. ${PULLED[kind]}`}
      className={cn("absolute flex -translate-1/2 items-center justify-center transition-opacity duration-150 starting:opacity-0", cursorOf(grip), still ? "pointer-events-none" : "pointer-events-auto")}
      style={{ left, top, ...size }}
      onPointerDown={onPointerDown}
      onPointerEnter={(e) => onHover(true, e)}
      onPointerLeave={(e) => onHover(false, e)}
    >
      {kind === "corner" ? (
        <span className={cn("size-2 rounded-full bg-mark-foreground ring-[1.5px]", RINGS[tone], on && "size-2.5")} />
      ) : way === "both" ? (
        <span className={cn("size-2 rounded-xs bg-mark-foreground ring-[1.5px]", RINGS[tone])} />
      ) : kind === "edge" ? (
        <span className={cn("rounded-full", tones({ tone }), upright ? "h-full w-1" : "h-1 w-full", !on && "opacity-0")} />
      ) : (
        <span className={cn("rounded-full ring-1 ring-mark-foreground", tones({ tone }), upright ? cn("w-[3px]", on ? "h-5" : "h-3.5") : cn("h-[3px]", on ? "w-5" : "w-3.5"))} style={upright ? { maxHeight: "70%" } : { maxWidth: "70%" }} />
      )}
    </div>
  )
}
const RINGS = { plain: "ring-mark", component: "ring-mark-component", custom: "ring-mark-custom" }
