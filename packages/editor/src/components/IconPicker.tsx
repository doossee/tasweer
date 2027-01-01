import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import type { IconLook, Model } from "@/lib/api"
import { hasStyles, stylesOf } from "@/lib/glyphs"
import { OUT, stepFrom } from "@/lib/grid"
import { findIcons, iconsAbout } from "@/lib/icon-words"
import { calledIn, lookIn, nameIn, setOn, titlesOf, type Icon, type IconChoice, type IconSet } from "@/lib/icons"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

type Props = {
  model: Model
  /** The page whose sets these are. */
  doc: Document
  /** The one that gives way. Icons about the same as the words beside it come first. */
  icon?: Icon | null
  /** The one that is pointed at, or none. */
  onTry?(one: IconChoice | null): void
  onPick(one: IconChoice): void
  /** What there is to say about the place. */
  children?: ReactNode
  /** What else can be done, beside the last words. */
  foot?: ReactNode
}

/** Icons in a row, and the sides of the box for one. */
const COLUMNS = 7
const CELL = 42
const CAPTION = 24
/** Rows for icons about the same. */
const NEAR = 2
/** So many rows are ready above and below those that are seen. */
const SPARE = 4
/** So many sets stand in one line. */
const FEW = 3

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
export function IconPicker({ model, doc, icon = null, onTry, onPick, children, foot }: Props) {
  const sources = icon?.sources ?? model.icons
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
    void setOn(model, doc, source).then((set) => on && setSet(set))
    return () => void (on = false)
  }, [doc, source])
  const look = useMemo(() => lookIn(model, source, icon), [source])
  const { drawn, ask } = useDrawings(set ?? null, look)

  /** Some sets have each icon in several styles, by names of their own, and one style is shown at a time. */
  const styles = useMemo(() => (set && hasStyles(source) ? stylesOf(set.all) : null), [set])
  const [chosen, setChosen] = useState<string | null>(null)
  const style = chosen ?? (styles && (icon?.source === source ? styles.read(icon.names[0]).style : styles.usualOf(set?.used ?? []))) ?? ""
  const baseOf = (name: string) => styles?.read(name).base ?? name

  const all = useMemo(() => styles?.drawnIn(style) ?? set?.all ?? [], [set, styles, style])
  const near = useMemo(() => (typed.trim() ? [] : iconsAbout(all, icon?.about ?? "", icon?.names[0] && baseOf(icon.names[0]), NEAR * COLUMNS)), [all, icon?.about, typed])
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

  const isNow = (names: string[]) => icon?.source === source && icon.names.some((name) => names.includes(name))
  const choiceOf = (names: string[] | null | undefined) => (names ? { source, name: nameIn(model, source, names, icon) } : null)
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
    const from = at ?? OUT
    const to = stepFrom(from, e.key, cells.length, COLUMNS)
    // The first press of a side arrow belongs to the words that are typed.
    if (to === null || (at === null && /Left|Right/.test(e.key))) return
    e.preventDefault()
    let next = to
    while (cells[next] === null) next += Math.sign(to - from)
    if (next === OUT) return point(null)
    point(next)
    const { top } = placeOf(next)
    const { scrollTop, clientHeight } = box.current!
    if (top < scrollTop || top + CELL > scrollTop + clientHeight) box.current!.scrollTo(0, top < scrollTop ? top : top + CELL - clientHeight)
  }

  const change = (next: string) => next && (setSource(next), setChosen(null), search(""))
  const titles = titlesOf(sources)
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
      {sources.length > 1 && sources.length <= FEW && (
        <Segmented aria-label="Набор иконок" value={source} onValueChange={change}>
          {sources.map((one) => (
            <SegmentedItem key={one} value={one} title={one}>
              {titles.get(one)}
            </SegmentedItem>
          ))}
        </Segmented>
      )}
      {sources.length > FEW && (
        <Select value={source} onValueChange={change}>
          <SelectTrigger aria-label="Набор иконок" />
          <SelectContent>
            {sources.map((one) => (
              <SelectItem key={one} value={one}>
                {titles.get(one)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className="flex gap-1.5">
        <Input autoFocus aria-label="Найти иконку" placeholder="Кошелёк, стрелка, arrow" value={typed} onChange={(e) => search(e.target.value)} onKeyDown={onKeyDown} />
        {styles && (
          <Select value={style} onValueChange={(next) => (setChosen(next), search(typed))}>
            <SelectTrigger aria-label="Вид иконок" className="w-32 shrink-0" />
            <SelectContent>
              {styles.all.map(({ style, title }) => (
                <SelectItem key={style} value={style}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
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
      <div className="flex items-center justify-between gap-3 pl-1.5">
        <PanelNote className="truncate">{called ? calledIn(set!, baseOf(called[0])) : set ? plural(rest.length, "иконка", "иконки", "иконок") : " "}</PanelNote>
        {foot}
      </div>
    </form>
  )
}
