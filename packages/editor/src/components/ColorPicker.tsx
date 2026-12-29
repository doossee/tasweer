import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { Pipette } from "lucide-react"

import { Swatch } from "@/components/ColorField"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { hexOf, hsvOf, rgbFrom, rgbOf, type Hsv, type Rgb } from "@/lib/colors"
import { cn } from "@/lib/utils"

const within = (n: number, most = 1) => Math.max(0, Math.min(most, n))
const KNOB = "pointer-events-none absolute size-4 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
const STAGE = "relative w-full cursor-crosshair touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"

type Way = [across: number, down: number]
const KEYS: Record<string, Way> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
/** Something that is dragged over: tells where the pointer is in it, from 0 to 1, and moves with the arrows by `step`. `isEnd` when it has been let go. */
function usePull(at: Way, step: number, onMove: (at: Way, isEnd: boolean) => void) {
  const last = useRef<Way | null>(null)
  const move = (to: Way) => onMove((last.current = [within(to[0]), within(to[1])]), false)
  const point = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    move([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height])
  }
  const end = () => {
    if (last.current) onMove(last.current, true)
    last.current = null
  }
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button) return
      e.currentTarget.setPointerCapture(e.pointerId)
      point(e)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => void (e.currentTarget.hasPointerCapture(e.pointerId) && point(e)),
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const way = KEYS[e.key]
      if (!way || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      const far = step * (e.shiftKey ? 10 : 1)
      move([at[0] + way[0] * far, at[1] + way[1] * far])
    },
    onKeyUp: end,
    onBlur: end,
  }
}

type SliderProps = { label: string; value: number; most: number; /** What is told of it. */ said?: string; step?: number; className?: string; background?: string; onChange(value: number, isEnd: boolean): void }
/** One value from nothing to the most. */
export function Slider({ label, value, most, said, step = 1, className, background, onChange }: SliderProps) {
  const share = within(value / most)
  const pull = usePull([share, share], step / most, ([across], isEnd) => onChange(Math.round((across * most) / step) * step, isEnd))
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={most}
      aria-valuenow={value}
      aria-valuetext={said}
      className={cn(STAGE, "h-3 cursor-pointer rounded-full bg-input", className)}
      style={{ background }}
      {...pull}
    >
      <i className={cn(KNOB, "top-1/2 bg-foreground", background && "bg-transparent")} style={{ left: `calc(0.5rem + ${share} * (100% - 1rem))` }} />
    </div>
  )
}

const HUES = "linear-gradient(to right in hsl longer hue, hsl(0 100% 50%), hsl(359.9 100% 50%))"
type Dropper = { open(): Promise<{ sRGBHex: string }> }

type Props = { color: Rgb; /** While it is being chosen. */ onTry(color: Rgb): void; onChange(color: Rgb): void }
/** Any colour there is: by its hue, how strong and how light it is, by its numbers, or taken from the screen. */
export function ColorPicker({ color, onTry, onChange }: Props) {
  /** Black and white have no hue, but the one that was chosen before stays. */
  const [now, setNow] = useState<Hsv>(() => hsvOf(color))
  const given = hexOf(color)
  useEffect(() => setNow((was) => (hexOf(rgbFrom(was, color[3])) === given ? was : hsvOf(color))), [given])
  const [typed, setTyped] = useState<string | null>(null)
  const put = (next: Hsv, isEnd: boolean) => {
    setNow(next)
    setTyped(null)
    const rgb = rgbFrom(next, color[3])
    isEnd ? onChange(rgb) : onTry(rgb)
  }
  const shown = rgbFrom(now, color[3])
  const area = usePull([now.strong, 1 - now.light], 0.01, ([strong, dark], isEnd) => put({ ...now, strong, light: 1 - dark }, isEnd))
  const type = () => {
    const text = typed?.trim()
    setTyped(null)
    if (!text) return
    const css = [text, `#${text}`].find((one) => CSS.supports("color", one) && !/^(currentcolor|transparent|inherit)$/i.test(one))
    if (css) onChange(rgbOf(css))
  }
  const Dropper = (window as unknown as { EyeDropper?: new () => Dropper }).EyeDropper
  return (
    <div data-picker="" className="flex flex-col gap-2.5">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Насыщенность и яркость"
        aria-valuenow={Math.round(now.strong * 100)}
        aria-valuetext={`Насыщенность ${Math.round(now.strong * 100)}, яркость ${Math.round(now.light * 100)}`}
        className={cn(STAGE, "h-32")}
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${now.hue} 100% 50%))` }}
        {...area}
      >
        <i className={KNOB} style={{ left: `${now.strong * 100}%`, top: `${(1 - now.light) * 100}%`, background: hexOf(shown) }} />
      </div>
      <Slider label="Оттенок" value={Math.round(now.hue)} most={359} background={HUES} onChange={(hue, isEnd) => put({ ...now, hue }, isEnd)} />
      <div className="flex items-center gap-1.5">
        <Swatch color={hexOf(shown)} className="size-8 rounded-lg" />
        <Input
          aria-label="Цвет числами"
          spellCheck={false}
          value={typed ?? hexOf(shown)}
          onChange={(e) => setTyped(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={type}
          onKeyDown={(e) => {
            if (e.key === "Enter") type()
            if (e.key !== "Escape") return
            e.stopPropagation()
            typed === null ? e.currentTarget.blur() : setTyped(null)
          }}
        />
        {Dropper && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Взять цвет с экрана"
            title="Взять цвет с экрана"
            onClick={() =>
              void new Dropper().open().then(
                ({ sRGBHex }) => onChange(rgbOf(sRGBHex)),
                () => {}
              )
            }
          >
            <Pipette />
          </Button>
        )}
      </div>
    </div>
  )
}
