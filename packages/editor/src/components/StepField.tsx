import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { ChevronDown, SwatchBook, type LucideIcon } from "lucide-react"

import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { codeName } from "@/lib/names"
import { goOn, isSame, stepsWith, toCome, type Step } from "@/lib/properties"
import { cn } from "@/lib/utils"

/** A row of quick presses is one edit. */
const SETTLE = 250
/** So many pixels of the hand are one step. */
const PULL = 7
/** The code has what was chosen after so long, or it never will: an edit may be refused. */
const LATE = 4000

type Props = {
  label: string
  /** When it applies, for the hint. */
  title?: string
  /** What is set in the code. */
  step: Step | null
  steps: Step[]
  /** What the page has while nothing is set. */
  shown?: string
  /** Something may be typed. Otherwise there is only the list. */
  find?(typed: string): Step | null
  /** It cannot be left without a value here. */
  kept?: boolean
  icon?: LucideIcon
  /** Takes the keyboard as soon as it appears. */
  focus?: boolean
  /** The list is open from the start. */
  fresh?: boolean
  className?: string
  /** The last line of its list. */
  foot?: ReactNode
  onPreview?(step: Step | null): void
  onChange(util: string | null): void
}

/** The next step of a size in one direction. */
function next(steps: Step[], from: number, way: number) {
  const sized = steps.filter((s) => s.px !== undefined)
  return way > 0 ? sized.find((s) => s.px! > from + 0.01) : sized.findLast((s) => s.px! < from - 0.01)
}

/** One size or word: typed, picked from the steps of the design system, or pulled by the icon. Arrows go through the steps. */
export function StepField({ label, title, step, steps, shown = "", find, kept, icon: Icon, focus, fresh = false, className, foot, onPreview, onChange }: Props) {
  const [open, setOpen] = useState(fresh)
  const [typed, setTyped] = useState<string | null>(null)
  /** What is chosen already, while the code does not have it yet. Null is a choice too: nothing. */
  const [ahead, setAhead] = useState<Step | null>()
  /** What of that is on its way to the code, one after another. */
  const sent = useRef<(Step | null)[]>([])
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const waiting = useRef<Step | null>(null)
  const pull = useRef<{ x: number; from: Step | null } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const now = ahead === undefined ? step : ahead
  useEffect(() => {
    sent.current = toCome(sent.current, step)
    if (!sent.current.length && !waiting.current) setAhead(undefined)
  }, [step?.util])
  useEffect(() => {
    if (ahead === undefined) return
    const late = setTimeout(() => {
      sent.current = []
      setAhead(undefined)
    }, LATE)
    return () => clearTimeout(late)
  }, [ahead])

  const commit = (chosen: Step | null) => {
    clearTimeout(timer.current)
    waiting.current = null
    setTyped(null)
    const same = isSame(chosen, sent.current.length ? sent.current.at(-1)! : step)
    setAhead(same && !sent.current.length ? undefined : chosen)
    // What was typed has not been on the page yet.
    onPreview?.(same ? null : chosen)
    if (same) return
    sent.current.push(chosen)
    onChange(chosen?.util ?? null)
  }
  // Left in the middle of it, the field still keeps what was chosen.
  const last = useRef(commit)
  last.current = commit
  useEffect(() => () => void (waiting.current && last.current(waiting.current)), [])

  const go = (to: Step | undefined) => {
    if (!to) return
    setTyped(null)
    setAhead(to)
    onPreview?.(to)
    waiting.current = to
    clearTimeout(timer.current)
    timer.current = setTimeout(() => last.current(to), SETTLE)
  }
  /** What the page has while nothing is chosen. */
  const usual = Number.parseFloat(shown) || 0

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault()
      go(goOn(now, usual, (from) => next(steps, from, e.key === "ArrowUp" ? 1 : -1)))
    } else if (e.key === "Enter") {
      e.preventDefault()
      save()
      input.current?.select()
    } else if (e.key === "Escape") typed === null ? e.currentTarget.blur() : setTyped(null)
  }
  const save = () => {
    if (typed === null) return
    if (!typed.trim()) return kept ? setTyped(null) : commit(null)
    const found = find!(typed)
    if (found) commit(found)
    else setTyped(null)
  }

  const onPull = (e: PointerEvent) => {
    if (e.type === "pointerdown") {
      e.currentTarget.setPointerCapture(e.pointerId)
      pull.current = { x: e.clientX, from: now }
    } else if (e.type === "pointermove" && pull.current) {
      const { x, from } = pull.current
      const sized = steps.filter((s) => s.px !== undefined)
      const by = Math.round((e.clientX - x) / PULL)
      const to = goOn(from, usual, (size) => sized[Math.max(0, Math.min(sized.length - 1, sized.findLastIndex((s) => s.px! <= size + 0.01) + by))])
      if (to && to.util !== now?.util) go(to)
    } else pull.current = null
  }

  const value = typed ?? now?.name ?? ""
  const hint = [title ?? label, now && (now.of ? `${now.name} ${now.of}` : codeName(now.util))].filter(Boolean).join(": ")
  return (
    <Popover
      open={open}
      onOpenChange={(on) => {
        setOpen(on)
        if (!on) onPreview?.(null)
      }}
    >
      <div data-step-field={label} title={hint} className={cn("group flex h-8 min-w-0 items-center rounded-lg border bg-input focus-within:border-ring hover:bg-accent", className)}>
        {Icon && (
          <span className={cn("flex h-full shrink-0 items-center pl-2 text-muted-foreground", find && "cursor-ew-resize touch-none")} {...(find && { onPointerDown: onPull, onPointerMove: onPull, onPointerUp: onPull, onPointerCancel: onPull })}>
            <Icon className="size-3.5" />
          </span>
        )}
        {find ? (
          <input
            ref={input}
            autoFocus={focus}
            aria-label={label}
            data-given={typed === null || undefined}
            autoComplete="off"
            className={cn("h-full w-full min-w-0 bg-transparent pr-1 text-sm outline-none placeholder:text-muted-foreground", Icon ? "pl-1.5" : "pl-2.5")}
            value={value}
            placeholder={shown || "—"}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={save}
          />
        ) : null}
        <PopoverTrigger asChild>
          {find ? (
            <button type="button" aria-label={`${label}: выбрать`} className="flex h-full shrink-0 items-center rounded-r-lg px-1.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <ChevronDown className="size-3.5" />
            </button>
          ) : (
            <button type="button" aria-label={label} className="flex h-full w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className={cn("min-w-0 flex-1 truncate", !now && "text-muted-foreground")}>{value || shown || "—"}</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          )}
        </PopoverTrigger>
      </div>
      <StepList
        steps={stepsWith(steps, now)}
        now={now}
        near={now?.px ?? usual}
        kept={kept}
        foot={foot}
        onPreview={onPreview}
        onPick={(chosen) => {
          setOpen(false)
          commit(chosen)
        }}
      />
    </Popover>
  )
}

/** What is chosen now, or comes closest to what the page has. */
const HERE = "[aria-selected=true], [data-near]"
/** A list where each line may show itself on the page while the pointer or the keyboard is on it. */
export function PickList({ className, ...props }: ComponentProps<typeof PopoverContent>) {
  return (
    <PopoverContent
      className={cn("max-h-80 overflow-y-auto", className)}
      onOpenAutoFocus={(e) => {
        // The list opens at what is chosen now, and nothing changes on the page yet.
        e.preventDefault()
        const list = e.currentTarget as HTMLElement
        const at = list.querySelector<HTMLElement>(HERE) ?? list.querySelector("button")
        at?.scrollIntoView({ block: "center" })
        list.focus()
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
        e.preventDefault()
        const rows = [...e.currentTarget.querySelectorAll("button")]
        const at = rows.indexOf(document.activeElement as HTMLButtonElement)
        const from = at < 0 ? rows.findIndex((r) => r.matches(HERE)) : at
        rows[Math.max(0, Math.min(rows.length - 1, from + (e.key === "ArrowDown" ? 1 : -1)))]?.focus()
      }}
      {...props}
    />
  )
}

type StepListProps = {
  steps: Step[]
  now: Step | null
  /** What the page has in pixels while nothing is chosen: the list opens there. */
  near?: number
  kept?: boolean
  foot?: ReactNode
  align?: "start" | "end"
  onPreview?(step: Step | null): void
  onPick(step: Step | null): void
}

/** The steps in a list. */
export function StepList({ steps, now, near, kept, foot, align = "end", onPreview, onPick }: StepListProps) {
  const off = (s: Step) => (s.px === undefined ? Infinity : Math.abs(s.px - near!))
  const closest = now || !near ? null : steps.reduce<Step | null>((best, s) => (best && off(best) <= off(s) ? best : s), null)
  return (
    <PickList align={align} className={foot ? "w-64" : "w-52"} onPointerLeave={() => onPreview?.(null)}>
      {steps.map((s) => (
        <RowButton key={s.util} data-step={s.util} data-near={s === closest || undefined} aria-selected={isSame(s, now)} title={s.of ? `${s.name} ${s.of}` : codeName(s.util)} onPointerEnter={() => onPreview?.(s)} onFocus={() => onPreview?.(s)} onClick={() => onPick(s)}>
          <span className="flex-1 truncate">{s.name}</span>
          {(s.of ?? s.code ?? s.name) !== s.name && <span className="text-xs text-muted-foreground">{s.of ?? codeName(s.code!)}</span>}
        </RowButton>
      ))}
      {now && !kept && (
        <RowButton className="mt-1 border-t text-muted-foreground" onClick={() => onPick(null)}>
          Убрать
        </RowButton>
      )}
      {foot}
    </PickList>
  )
}

/** The last line of a list, which stays in sight: what is picked there can look different in the whole app. */
export function ListFoot({ title, isLast = true, onClick, onLook, children }: { title?: string; /** The list is done with it. */ isLast?: boolean; onClick(): void; /** Nothing of the list is tried on the page any more. */ onLook?(): void; children: ReactNode }) {
  const row = (
    <RowButton title={title} onFocus={onLook} onClick={onClick}>
      <SwatchBook className="text-muted-foreground" />
      {children}
    </RowButton>
  )
  return (
    <div className="sticky -bottom-1.5 -mx-1.5 mt-1 -mb-1.5 border-t bg-popover p-1.5" onPointerEnter={onLook}>
      {isLast ? <PopoverClose asChild>{row}</PopoverClose> : row}
    </div>
  )
}
