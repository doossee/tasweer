import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { Check, LoaderCircle } from "lucide-react"

import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { findFonts, type FontFound, type FontKind } from "@/lib/api"
import { fontsLike, KINDS, lackOf, useSamples } from "@/lib/fonts"
import { OUT, stepFrom } from "@/lib/grid"
import { cn } from "@/lib/utils"
import { lowered, plural } from "@/lib/words"

type Props = {
  /** The font that gives way, and is ticked. Null for the letters of the phone. */
  now: string | null
  /** The one that is on its way to the page. */
  coming: string | null
  onPick(name: string): void
}
type Row = FontFound & { isOwn: boolean }

const ROW = 34
const HEAD = 28
/** So many rows are ready above and below those that are seen. */
const SPARE = 4
const ANY = "any"

/** All fonts that an app can have, each written in its own letters, and found by typing. The list stays as it is while one after another is tried on. */
export function FontList({ now, coming, onPick }: Props) {
  const [found, setFound] = useState<Row[] | null>(null)
  const [typed, setTyped] = useState("")
  const [kind, setKind] = useState<FontKind | null>(null)
  /** The one that the keys have come to, or the pointer. */
  const [at, setAt] = useState<number | null>(null)
  const [top, setTop] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let on = true
    const ofAll = ({ own, google }: { own: FontFound[]; google: FontFound[] }) => [...own.map((one) => ({ ...one, isOwn: true })), ...google.map((one) => ({ ...one, isOwn: false }))]
    findFonts({ of: now }).then((all) => on && setFound(ofAll(all)), () => on && setFound([]))
    return () => void (on = false)
  }, [])

  const rows = useMemo(() => {
    const [own, others] = [true, false].map((isOwn) => fontsLike((found ?? []).filter((one) => one.isOwn === isOwn), typed, kind))
    return { own: own.length, all: [...own, ...others] }
  }, [found, typed, kind])
  const { own, all } = rows
  /** With fonts of both kinds each of them has a title. */
  const hasHeads = own > 0 && own < all.length
  const topOf = (i: number) => i * ROW + (hasHeads ? (i < own ? 1 : 2) * HEAD : 0)
  const first = Math.max(0, Math.floor(top / ROW) - SPARE)
  const seen = all.slice(first, first + Math.ceil((box.current?.clientHeight ?? 0) / ROW) + 2 * SPARE)
  const lettersOf = useSamples(seen)

  const show = (i: number, isMiddle = false) => {
    const { scrollTop, clientHeight } = box.current!
    const top = topOf(i)
    if (isMiddle) box.current!.scrollTo(0, top - clientHeight / 2)
    else if (top < scrollTop || top + ROW > scrollTop + clientHeight) box.current!.scrollTo(0, top < scrollTop ? top - (hasHeads && (i === 0 || i === own) ? HEAD : 0) : top + ROW - clientHeight)
  }
  // The list opens at the font that the app has now.
  useEffect(() => {
    const i = all.findIndex(({ name }) => name === now)
    if (found && topOf(i) + ROW > box.current!.clientHeight) show(i, true)
  }, [found])
  const search = (typed: string, ofKind = kind) => {
    setTyped(typed)
    setKind(ofKind)
    setAt(null)
    box.current?.scrollTo(0, 0)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const to = /^Arrow(Up|Down)$/.test(e.key) ? stepFrom(at ?? OUT, e.key, all.length, 1) : null
    if (to === null) return
    e.preventDefault()
    setAt(to === OUT ? null : to)
    if (to !== OUT) show(to)
  }

  const called = at === null ? null : all[at]
  return (
    <form
      data-font-list=""
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        const chosen = all[at ?? 0]
        if (chosen && (at !== null || typed.trim())) onPick(chosen.name)
      }}
    >
      <div className="flex gap-1.5">
        <Input autoFocus aria-label="Найти шрифт" placeholder="Найти шрифт" value={typed} onChange={(e) => search(e.target.value)} onKeyDown={onKeyDown} />
        <Select value={kind ?? ANY} onValueChange={(next) => search(typed, next === ANY ? null : (next as FontKind))}>
          <SelectTrigger aria-label="Вид шрифта" className="w-36 shrink-0" />
          <SelectContent>
            {[[ANY, "Любой вид"], ...Object.entries(KINDS)].map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {/* With a press on a font the keyboard stays where the next one is looked for. */}
      <div ref={box} role="listbox" aria-label="Шрифты" className="-mr-1.5 h-80 overflow-y-auto" onMouseDown={(e) => e.preventDefault()} onScroll={(e) => setTop(e.currentTarget.scrollTop)} onPointerLeave={() => setAt(null)}>
        {found && !all.length && <PanelNote className="px-2 py-1">{kind && typed.trim() ? "Среди шрифтов этого вида такого нет." : "Такого шрифта нет. Попробуйте другое название."}</PanelNote>}
        <div className="relative" style={{ height: all.length ? topOf(all.length - 1) + ROW : 0 }}>
          {hasHeads && [["В проекте", 0], ["Google Fonts", topOf(own) - HEAD]].map(([name, top]) => (
            <span key={name} className="absolute left-2 text-xs leading-7 text-muted-foreground" style={{ top }}>
              {name}
            </span>
          ))}
          {seen.map((one, i) => {
            const isNow = one.name === now
            return (
              <button
                key={`${one.isOwn} ${one.name}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isNow}
                data-at={at === first + i || undefined}
                className="absolute right-1.5 left-0 flex items-center gap-2 rounded-lg px-2 text-left text-subtle outline-none aria-selected:text-foreground data-at:bg-accent data-at:text-foreground"
                style={{ top: topOf(first + i), height: ROW }}
                onPointerMove={() => at !== first + i && setAt(first + i)}
                onClick={() => onPick(one.name)}
              >
                <span className="min-w-0 flex-1 truncate text-base leading-none" style={{ fontFamily: lettersOf(one) }}>
                  {one.name}
                </span>
                {one.lacks.length > 0 && <span className="shrink-0 text-xs text-muted-foreground">{lackOf(one)}</span>}
                {one.name === coming ? <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" /> : isNow && !coming && <Check className="size-3.5 shrink-0" />}
              </button>
            )
          })}
        </div>
      </div>
      <PanelNote className={cn("truncate pl-2", !all.length && "invisible")}>{called ? [called.name, called.kind && lowered(KINDS[called.kind]), lackOf(called)].filter(Boolean).join(" · ") : plural(all.length, "шрифт", "шрифта", "шрифтов")}</PanelNote>
    </form>
  )
}
