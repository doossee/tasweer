import { useContext, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react"

import type { PageView } from "@/components/PictureAim"
import { Floating } from "@/components/QuickBar"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { cssOf, cutOn, pulled, roundOf, type At, type Cut, type Framing } from "@/lib/framing"
import { commandOf, isRight, isTyping, KeysContext, pressOf } from "@/lib/keys"
import { isImage, seenOf, sourceOf } from "@/lib/photos"
import { cn } from "@/lib/utils"

type Props = {
  view: PageView
  framing: Framing
  /** Shows it on the page in another place, or where it was. */
  onPreview(css: string | null): void
  /** Resolves when the page has it. */
  onPut(cut: Cut): Promise<unknown>
  onEnd(): void
}

/** The ends and the middle of a picture hold it within so many pixels of the hand. */
const HOLD = 6
/** So far it goes with an arrow, and with Shift too. */
const [STEP, LEAP] = [4, 40]
const WAYS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
/** Those that go to other blocks or take the selected one away. */
const BLOCKS = /^((Shift\+)?Tab|Shift\+Enter|Mod\+Key[XV])$/

type Box = ReturnType<PageView["place"]>
const outline = ({ left, top, width, height }: Box, [a, b, c, d]: number[]) => {
  const [right, bottom] = [left + width, top + height]
  return `M${left + a} ${top}H${right - b}A${b} ${b} 0 0 1 ${right} ${top + b}V${bottom - c}A${c} ${c} 0 0 1 ${right - c} ${bottom}H${left + d}A${d} ${d} 0 0 1 ${left} ${bottom - d}V${top + a}A${a} ${a} 0 0 1 ${left + a} ${top}Z`
}

/** A picture is moved in its frame right on the page. For that time all of it is there, and what the frame cuts off is dim. */
export function PictureFraming({ view, framing, onPreview, onPut, onEnd }: Props) {
  const { shown, height, point, place } = view
  const { dom, whole, drawn, forAll } = framing
  /** Where it has been moved to. */
  const [at, setAt] = useState<At | null>(null)
  /** It is on its way to the page. */
  const [done, setDone] = useState(false)
  const hand = useRef<{ x: number; y: number; from: Cut } | null>(null)
  const src = whole?.src ?? sourceOf(dom)
  const cut = cutOn(dom, at ?? whole?.at, whole ?? undefined)

  const move = (next: At) => {
    setAt(next)
    onPreview(cssOf(next))
  }
  const cancel = () => {
    if (at) onPreview(null)
    latest.current.at = null
    onEnd()
  }
  const finish = async () => {
    const [x, y] = at ? [at.x, at.y].map(Math.round) : []
    if (!at || !cut || done) return onEnd()
    latest.current.at = null
    setDone(true)
    await onPut({ ...cut, at: { x, y } })
    onEnd()
  }
  // Whoever leaves it for something else keeps what has been done.
  const latest = useRef({ at, finish })
  latest.current = { at: done ? null : at, finish }
  useEffect(() => () => void (latest.current.at && latest.current.finish()), [])
  const lost = !cut || !src
  useEffect(() => void (lost && onEnd()), [lost])

  const onPointerDown = (e: PointerEvent) => {
    e.stopPropagation()
    if (!cut || done || isRight(e)) return
    const { x, y } = point(e)
    const { left, top, right, bottom } = cut.whole
    if (x < left || x > right || y < top || y > bottom) return void finish()
    hand.current = { x, y, from: cut }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent) => {
    e.stopPropagation()
    if (!hand.current) return
    const { x, y, from } = hand.current
    const to = point(e)
    move(pulled(from, to.x - x, to.y - y, HOLD / shown))
  }
  const letGo = () => void (hand.current = null)

  const keys = useContext(KeysContext)
  const onKey = (e: KeyboardEvent) => {
    const press = pressOf(e)
    if (!cut || !press || isTyping(e, press)) return
    const way = /^(Shift\+)?Arrow/.test(press) && WAYS[e.code]
    const far = (e.shiftKey ? LEAP : STEP) / shown
    const command = commandOf(e, keys)
    const back = command?.id === "undo"
    if (way) done || move(pulled(cut, way[0] * far, way[1] * far))
    else if (press === "Enter") void finish()
    else if (press === "Escape" || (back && at)) cancel()
    // Now the keys are for the picture. Nothing may happen to the block that is selected, which is not even outlined.
    else if (back || command?.id === "redo" || !(command?.group === "Правка" || BLOCKS.test(press))) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const latestKey = useRef(onKey)
  latestKey.current = onKey
  useEffect(() => {
    const listener = (e: KeyboardEvent) => latestKey.current(e)
    window.addEventListener("keydown", listener, true)
    return () => window.removeEventListener("keydown", listener, true)
  }, [])

  if (!cut || !src) return null
  const seen = seenOf(dom, cut.frame)
  const [frame, all] = [place(seen), place(cut.whole)]
  const round = roundOf(dom, seen).map((r) => r * shown)
  const corners = round.map((r) => `${r}px`).join(" ")
  const alone = { onDoubleClick: (e: MouseEvent) => e.stopPropagation(), onContextMenu: (e: MouseEvent) => (e.preventDefault(), e.stopPropagation()) }
  return (
    <div data-framing="" className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={letGo} onPointerCancel={letGo} {...alone}>
      {!done && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-mark-veil" style={{ clipPath: `path(evenodd, "M-9999 -9999H19999V19999H-9999Z${outline(frame, round)}")` }}>
          <img src={src} alt="" className="absolute max-w-none opacity-50" style={all} />
        </div>
      )}
      {(drawn || (done && whole && isImage(dom))) && (
        <div className="pointer-events-none absolute overflow-hidden" style={{ ...frame, borderRadius: corners }}>
          <img src={src} alt="" className="absolute max-w-none" style={{ ...all, left: all.left - frame.left, top: all.top - frame.top }} />
        </div>
      )}
      <div className="pointer-events-none absolute border-2 border-mark" style={{ ...frame, borderRadius: corners }} />
      {!done && (
        <Floating rect={{ left: frame.left, top: frame.top, right: frame.left + frame.width, bottom: frame.top + frame.height }} height={height} within>
          <Panel data-quick="" className="cursor-default flex-row items-center gap-2 rounded-xl py-1 pr-1 pl-3 shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
            <span className={cn("text-xs text-muted-foreground", forAll ? "max-w-44 min-w-32 text-balance" : "whitespace-nowrap")}>Потяните картинку{forAll && ", она сдвинется на всех экранах"}</span>
            <Button variant="secondary" size="sm" onClick={() => void finish()}>
              Готово
            </Button>
          </Panel>
        </Floating>
      )}
    </div>
  )
}
