import { useEffect, useMemo, useState } from "react"
import { AppWindow, Component, FileDiff, MessageSquare, MoveHorizontal, Type } from "lucide-react"

import { Search, type Ranked } from "@/components/Search"
import { getPages, searchSite, type Model, type Task } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { asShown, excerpt, holding, isAmong, learnRoutes, likeness, pageName, pageOf, pagesOf, pickFrom, retyped, saidOn, type Group, type Item, type Said } from "@/lib/search"
import { gist, requestsOf } from "@/lib/talks"
import type { Tree } from "@/lib/tree"
import { readWidth } from "@/lib/widths"
import { calledOf, nameOf, places, plural, STATUS } from "@/lib/words"

type Props = {
  model: Model
  /** An address when it was pressed, otherwise nothing. */
  start: string
  middle: number
  frame: { doc: Document; tree: Tree } | undefined
  /** The page that is open. */
  path: string
  /** Words from all over it: they tell its language. */
  words: string[]
  /** What can be done now. */
  actions: Item[]
  onWidth(width: number): void
  onPage(path: string): void
  onComponent(key: string): void
  onSession(id: string): void
  onTalk(task: Task): void
  onSaid(said: Said): void
  /** Words that are not seen now, and the pages where they should be. */
  onSeek(pages: string[], text: string, ids: string[]): void
  onAsk(text: string): void
  onClose(): void
}

const FEW = 6
/** How good words on the page are among other things that fit. The rest of the site comes after them. */
const HERE = 3.5
const FAR = 2.5

export function SiteSearch({ model, start, middle, frame, path, words, actions, onWidth, onPage, onComponent, onSession, onTalk, onSaid, onSeek, onAsk, onClose }: Props) {
  const [routes, setRoutes] = useState<string[]>([])
  useEffect(() => {
    getPages().then(({ all }) => {
      learnRoutes(all)
      setRoutes(all)
    }, () => {})
  }, [])
  const page = path.replace(/[?#].*$/, "")
  const toPage = (to: string): Item => ({ id: `page ${to}`, label: pageName(to) ?? to, note: pageName(to) && to, words: to, icon: AppWindow, on: to === page, run: () => onPage(to) })

  const groups = useMemo<Group[]>(() => [
    { name: "Страницы", items: pagesOf(routes, page).map(toPage) },
    { name: "Действия", items: actions },
    {
      name: "Компоненты",
      items: Object.values(model.components).filter((c) => c.kind !== "single" && c.exported).sort((a, b) => b.usages.length - a.usages.length)
        .map((c) => ({ id: `component ${c.key}`, label: c.name, note: c.usages.length ? `в ${places(c.usages.length)}` : "", words: calledOf(c.name), icon: Component, run: () => onComponent(c.key) })),
    },
    { name: "Наборы правок", items: model.sessions.filter((s) => s.id !== model.session).map((s) => ({ id: `session ${s.id}`, label: s.name, note: s.edits ? plural(s.edits, "правка", "правки", "правок") : STATUS[s.status].label, icon: FileDiff, run: () => onSession(s.id) })) },
    { name: "Разговоры с Claude", items: requestsOf(model.tasks).map((t) => ({ id: `talk ${t.id}`, label: gist(t.text), note: t.label, icon: MessageSquare, run: () => onTalk(t) })) },
  ], [routes, page, model, actions])

  const said = (typed: string) => (frame && typed.length > 1 ? saidOn(model, frame, holding(typed), FEW) : [])
  const look = (typed: string): Ranked[] => {
    // With nothing typed it is a list of all that can be opened and done.
    if (!typed) return groups.slice(0, 2).filter((g) => g.items.length).map((g) => ({ ...g, best: 0 }))
    const here = said(typed).map((s, i): Item => ({ id: `here ${i} ${s.node.id}`, label: excerpt(s.text, typed), note: nameOf(model, model.elements[s.node.id]), icon: Type, run: () => onSaid(s) }))
    const address = typed.startsWith("/") && !groups[0].items.some((i) => i.id === `page ${typed}`)
    const width = /^\d{3,4}$/.test(typed) && readWidth(typed)
    return [
      ...(address ? [{ name: "Адрес", items: [{ ...toPage(typed), label: `Открыть ${typed}`, note: undefined }], best: 4.5 }] : []),
      ...(width ? [{ name: "Экран", items: [{ id: "width", label: `Ширина ${CALLED.of} ${width}`, icon: MoveHorizontal, run: () => onWidth(width) }], best: 5 }] : []),
      ...pickFrom(groups, typed),
      ...(here.length ? [{ name: "На этой странице", items: here, best: HERE }] : []),
      { name: "Claude", items: [{ id: "ask", label: `Поручить: «${typed}»`, icon: MessageSquare, run: () => onAsk(typed) }], best: 0 },
    ]
  }
  const lookFurther = async (typed: string): Promise<Ranked[]> => {
    let { found } = await searchSite({ text: typed, page: words })
    if (!found.length) ({ found } = await searchSite({ text: retyped(typed), page: words }))
    const here = said(typed).map((s) => s.text)
    const items = found.flatMap((hit, i): Item[] => {
      if (here.some(likeness(hit.text)) || !hit.pages.length) return []
      const to = pageOf(hit.pages, page)
      return [{ id: `far ${i} ${hit.text}`, label: excerpt(asShown(hit.text), typed), note: isAmong(hit.pages, page) ? "эта страница, сейчас не видно" : (pageName(to) ?? to), icon: Type, run: () => onSeek(hit.pages, hit.text, hit.ids) }]
    })
    return items.length ? [{ name: `Ещё ${CALLED.at}`, items: items.slice(0, FEW), best: FAR }] : []
  }
  return <Search start={start} middle={middle} look={look} lookFurther={lookFurther} onClose={onClose} />
}
