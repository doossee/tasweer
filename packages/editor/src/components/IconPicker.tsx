import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import type { IconLook } from "@/lib/api"
import { findIcons, iconsAbout } from "@/lib/icon-words"
import { nameLike, setOn, spaced, type IconChoice, type IconSet } from "@/lib/icons"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

type Props = {
  /** The page whose sets these are. */
  doc: Document
  sources: string[]
  /** The names of the one that is there now. */
  now?: string[]
  /** How the icons of a set are drawn. */
  lookIn(source: string): IconLook
  /** Words that stand beside the place: icons about the same come first. */
  about?: string
  /** The one that is pointed at, or none. */
  onTry?(one: IconChoice | null): void
  onPick(one: IconChoice): void
  /** What there is to say about the place. */
  children?: ReactNode
}

/** Icons in a row, and the sides of the box for one. */
const COLUMNS = 7
const CELL = 42
const CAPTION = 24
/** Rows for icons about the same. */
const NEAR = 2
/** So many rows are ready above and below those that are seen. */
const SPARE = 4

/** A set may have thousands of icons, so each is drawn when it is about to be seen. Nothing for what turns out to be no icon. */
function useDrawings(set: IconSet | null, look: IconLook) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const key = JSON.stringify(look)
  const drawn = useMemo(() => new Map<string, string | null>(), [set, key])
  const asked = useMemo(() => new Set<string>(), [drawn])
  return {
    drawn,
    ask(names: string[]) {
      const missing = [...new Set(names)].filter((name) => !asked.has(name))
      if (!set || !missing.length) return
      for (const name of missing) asked.add(name)
      void set.draw(missing, look).then((all) => {
        missing.forEach((name, i) => drawn.set(name, all[i]))
        again()
      })
    },
  }
}

/** Icons of the project's sets to choose from, found by typing. */
export function IconPicker({ doc, sources, now, lookIn, about = "", onTry, onPick, children }: Props) {
  const [source, setSource] = useState(sources[0])
  const [set, setSet] = useState<IconSet | null | undefined>()
  const [typed, setTyped] = useState("")
  /** The one that the keys have come to, or the pointer. */
  const [at, setAt] = useState<number | null>(null)
  const [top, setTop] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let on = true
    setSet(undefined)
    void setOn(doc, source).then((set) => on && setSet(set))
    return () => void (on = false)
  }, [doc, source])
  const look = useMemo(() => lookIn(source), [source])
  const { drawn, ask } = useDrawings(set ?? null, look)

  const all = set?.all ?? []
  const near = useMemo(() => (typed.trim() ? [] : iconsAbout(all, about, now?.[0], NEAR * COLUMNS)), [all, about, typed])
  const rest = useMemo(() => (typed.trim() ? findIcons(all, typed) : all), [all, typed]).filter(([name]) => drawn.get(name) !== null)
  // The nearest ones have lines of their own, however many there are.
  const lines = Math.ceil(near.length / COLUMNS)
  const cells: (string[] | null)[] = [...near, ...Array<null>(lines * COLUMNS - near.length).fill(null), ...rest]
  const placeOf = (i: number) => {
    const row = Math.floor(i / COLUMNS)
    return { left: (i % COLUMNS) * CELL, top: row * CELL + (lines ? (row < lines ? 1 : 2) * CAPTION : 0) }
  }
  const height = cells.length ? placeOf(cells.length - 1).top + CELL : 0
  const first = Math.max(0, Math.floor(top / CELL) - SPARE) * COLUMNS
  const last = first + (Math.ceil((box.current?.clientHeight ?? 0) / CELL) + 2 * SPARE) * COLUMNS
  const seen = cells.slice(first, last)
  useEffect(() => ask(seen.flatMap((names) => names?.[0] ?? [])))

  const isNow = (names: string[]) => Boolean(now?.some((name) => names.includes(name)))
  const choiceOf = (names: string[] | null | undefined) => (names ? { source, name: nameLike(names, now?.[0]) } : null)
  const point = (i: number | null) => {
    setAt(i)
    onTry?.(i === null ? null : choiceOf(cells[i]))
  }
  const search = (typed: string) => {
    setTyped(typed)
    point(null)
    box.current?.scrollTo(0, 0)
  }
  const pick = (names: string[] | null | undefined) => {
    const choice = choiceOf(names)
    if (choice) onPick(choice)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: COLUMNS, ArrowUp: -COLUMNS, ArrowRight: 1, ArrowLeft: -1 }[e.key]
    // The first press of a side arrow belongs to the words that are typed.
    if (!step || (at === null && Math.abs(step) === 1)) return
    e.preventDefault()
    let next = at === null ? 0 : at + step
    while (cells[next] === null) next += Math.sign(step)
    if (at === null ? !cells.length : next < 0 || next >= cells.length) return
    point(next)
    const { top } = placeOf(next)
    const { scrollTop, clientHeight } = box.current!
    if (top < scrollTop || top + CELL > scrollTop + clientHeight) box.current!.scrollTo(0, top < scrollTop ? top : top + CELL - clientHeight)
  }

  const called = at === null ? null : cells[at]
  return (
    <form
      data-icons=""
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (at !== null || typed.trim()) pick(cells[at ?? 0])
      }}
    >
      {sources.length > 1 && (
        <Segmented aria-label="Набор иконок" value={source} onValueChange={(next: string) => next && (setSource(next), search(""))}>
          {sources.map((one) => (
            <SegmentedItem key={one} value={one} title={one}>
              {titleOf(one)}
            </SegmentedItem>
          ))}
        </Segmented>
      )}
      <Input autoFocus aria-label="Найти иконку" placeholder="Кошелёк, стрелка, arrow" value={typed} onChange={(e) => search(e.target.value)} onKeyDown={onKeyDown} />
      {children}
      <div ref={box} role="listbox" aria-label="Иконки" className="-mr-1.5 h-72 overflow-y-auto" onScroll={(e) => setTop(e.currentTarget.scrollTop)} onPointerLeave={() => point(null)}>
        {set === null && <PanelNote className="px-1.5 py-1">Набор иконок на этой странице не открывается.</PanelNote>}
        {set && !cells.length && <PanelNote className="px-1.5 py-1">Такой иконки в наборе нет. Попробуйте другое слово, можно по-английски.</PanelNote>}
        <div className="relative" style={{ height }}>
          {lines > 0 && [["По смыслу", 0], ["Весь набор", lines * CELL + CAPTION]].map(([name, top]) => (
            <span key={name} className="absolute left-1.5 text-xs leading-6 text-muted-foreground" style={{ top }}>
              {name}
            </span>
          ))}
          {seen.map((names, i) => names && (
            <button
              key={`${first + i} ${names[0]}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-label={names[0]}
              aria-selected={isNow(names)}
              data-at={at === first + i || undefined}
              className={cn("absolute grid place-items-center rounded-lg text-subtle outline-none data-at:bg-accent data-at:text-foreground [&_svg]:size-5", isNow(names) && "bg-secondary text-foreground ring-1 ring-ring ring-inset")}
              style={{ ...placeOf(first + i), width: CELL - 2, height: CELL - 2 }}
              onPointerMove={() => at !== first + i && point(first + i)}
              onClick={() => pick(names)}
              dangerouslySetInnerHTML={{ __html: drawn.get(names[0]) ?? "" }}
            />
          ))}
        </div>
      </div>
      <PanelNote className="truncate px-1.5">{called ? spaced(nameLike(called, now?.[0])) : set ? plural(rest.length, "иконка", "иконки", "иконок") : " "}</PanelNote>
    </form>
  )
}

/** What a set is called: "Lucide" for `lucide-react`. */
function titleOf(source: string) {
  const name = source.replace(/^@/, "").split("/").filter((part) => !/^(react|icons-react)$/.test(part)).join(" ").replace(/-(react(js)?|icons)\b/g, "").replace(/^react-icons /, "")
  return name[0].toUpperCase() + name.slice(1)
}
