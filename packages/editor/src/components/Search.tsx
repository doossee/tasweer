import { useContext, useEffect, useId, useMemo, useRef, useState } from "react"
import { LoaderCircle, Search as Glass } from "lucide-react"
import { Dialog as Primitive } from "radix-ui"

import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { CALLED } from "@/lib/called"
import { commandOf, KeysContext } from "@/lib/keys"
import type { Group } from "@/lib/search"

/** `best` tells how good its first item is: better groups come first. */
export type Ranked = Group & { best: number }

type Props = {
  /** What stands in the field at first. It counts as typed only when it is changed. */
  start: string
  /** Where the middle of it is, in pixels of the window. */
  middle: number
  /** What is there at once. With nothing typed it is everything. */
  look(typed: string): Ranked[]
  /** What takes a while. */
  lookFurther(typed: string): Promise<Ranked[]>
  onClose(): void
}

/** The typing has stopped for a moment. */
const PAUSE = 180

/** One field for everything: pages, actions, components, words of the site. */
export function Search({ start, middle, look, lookFurther, onClose }: Props) {
  const keys = useContext(KeysContext)
  const list = useId()
  const [text, setText] = useState(start)
  const typed = text === start ? "" : text.trim()
  const [further, setFurther] = useState<{ typed: string; groups: Ranked[] }>({ typed: "", groups: [] })
  const [waiting, setWaiting] = useState(false)
  const latest = useRef(lookFurther)
  latest.current = lookFurther
  useEffect(() => {
    if (typed.length < 2) return setWaiting(false)
    let gone = false
    setWaiting(true)
    const timer = setTimeout(async () => {
      const groups = await latest.current(typed).catch(() => [])
      if (gone) return
      setFurther({ typed, groups })
      setWaiting(false)
    }, PAUSE)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [typed])
  // What was found for the words before stays until there is news: the list does not jump with each letter.
  const groups = useMemo(() => {
    const now = look(typed)
    return typed ? [...now, ...(typed.startsWith(further.typed) && further.typed ? further.groups : [])].sort((a, b) => b.best - a.best) : now
  }, [typed, further, look])
  const items = groups.flatMap((g) => g.items)
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => setPicked(null), [typed])
  // Before anything is typed it stands on what is open, so that Enter does not lead away from there.
  const on = items.find((i) => i.id === picked) ?? (typed ? undefined : items.find((i) => i.on)) ?? items[0]
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void box.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" }), [])
  const move = (by: number) => {
    const next = items[(items.indexOf(on) + by + items.length) % items.length]
    if (!next) return
    setPicked(next.id)
    box.current?.querySelector(`[data-item="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: "nearest" })
  }
  const run = (item = on) => {
    if (!item) return
    onClose()
    // The keyboard is free by then, and the action can give it to a field of its own.
    setTimeout(item.run)
  }
  return (
    <Primitive.Root open onOpenChange={(open) => open || onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40" />
        <Primitive.Content
          data-slot="dialog-content"
          data-search=""
          aria-describedby={undefined}
          className="fixed top-1.5 z-50 flex max-h-[min(34rem,calc(100%-3rem))] w-xl max-w-[calc(100%-1rem)] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lg outline-none"
          style={{ left: middle }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (commandOf(e.nativeEvent, keys)?.id === "search") {
              e.preventDefault()
              return onClose()
            }
            if (e.nativeEvent.isComposing || !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return
            e.preventDefault()
            if (e.key === "Enter") run()
            else move(e.key === "ArrowDown" ? 1 : -1)
          }}
        >
          <Primitive.Title className="sr-only">Поиск</Primitive.Title>
          <div className="flex h-11 shrink-0 items-center gap-2.5 px-3.5">
            {waiting ? <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" /> : <Glass className="size-4 shrink-0 text-muted-foreground" />}
            <input
              role="combobox"
              aria-label="Что найти"
              aria-expanded
              aria-controls={list}
              aria-activedescendant={on && `${list}-${on.id}`}
              placeholder={`Страница, действие или текст ${CALLED.at}`}
              className="h-full min-w-0 flex-1 bg-transparent text-row outline-none placeholder:text-muted-foreground"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </div>
          <div ref={box} id={list} role="listbox" aria-label="Найдено" className="min-h-0 flex-1 overflow-y-auto border-t p-1.5">
            {groups.map(({ name, items }) => (
              <section key={name} role="group" aria-label={name} className="pb-1.5 last:pb-0">
                <PanelNote aria-hidden className="px-2 py-1.5">
                  {name}
                </PanelNote>
                {items.map((item) => (
                  <RowButton key={item.id} id={`${list}-${item.id}`} data-item={item.id} role="option" tabIndex={-1} aria-selected={item === on} className="gap-2.5" onMouseMove={() => item === on || setPicked(item.id)} onClick={() => run(item)}>
                    <item.icon className="opacity-70" />
                    <span className="truncate text-foreground">{item.label}</span>
                    {item.note && <span className="min-w-16 flex-1 truncate text-muted-foreground">{item.note}</span>}
                    {item.on && <span className="ml-auto shrink-0 text-xs text-muted-foreground">открыто</span>}
                    {item.keys && <kbd className="ml-auto shrink-0 font-sans text-xs text-muted-foreground">{item.keys}</kbd>}
                  </RowButton>
                ))}
              </section>
            ))}
            {!items.length && <PanelNote className="p-3">{waiting ? `Ищу ${CALLED.at}` : "Ничего не нашлось"}</PanelNote>}
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
