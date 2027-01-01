import { useEffect, useMemo, useState } from "react"
import { Component } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import { pullOut } from "@/lib/drag"
import type { Match } from "@/lib/match"
import { paintName } from "@/lib/names"
import { plainIn, useLooks } from "@/lib/nativeskin"
import { canOffer } from "@/lib/offers"
import { point } from "@/lib/pointed"
import { describeChange } from "@/lib/properties"
import { fits } from "@/lib/search"
import { misnamed } from "@/lib/tongues"
import type { Tree } from "@/lib/tree"
import { calledOf, nameOf, nounOf } from "@/lib/words"
import { classKey } from "tasweer/classes"

/** More than that are looked for by their names. */
const LONG = 12

/** Building blocks of the project, those of the open page first. `tree` is that page, also while the samples of a component lie over it. */
export function ComponentList({ model, tree, entered, onOpen, onPull }: { model: Model; tree?: Tree; entered: string | null; onOpen(key: string): void; /** One more of it is on its way to the page. */ onPull(key: string): void }) {
  const [typed, setTyped] = useState("")
  const all = useMemo(() => {
    const owners = new Set(Object.values(model.elements).map((el) => el.owner))
    // One that only lets others through, like a guard of pages, has nothing to look at and nothing to change.
    return Object.values(model.components)
      .filter((c) => c.kind !== "single" && c.exported && (c.system || owners.has(c.key)))
      .sort((a, b) => Number(b.system) - Number(a.system) || b.usages.length - a.usages.length)
  }, [model])
  const seen = useMemo(() => {
    const seen = new Map<string, number>()
    for (const n of tree?.all ?? []) {
      const key = !n.of && n.doms.length ? model.elements[n.id]?.component : null
      if (key) seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    return seen
  }, [model, tree])
  // The page is told what is pointed at, and may not have it for long.
  useEffect(() => () => point(null), [])
  const fitting = all.filter((c) => fits(c.name, `${calledOf(c.name)} ${nounOf(c.name) ?? ""}`, typed))
  const rest = fitting.filter((c) => !seen.has(c.key))
  const groups = [
    { title: "На этой странице", list: fitting.filter((c) => seen.has(c.key)) },
    { title: "Дизайн-система", list: rest.filter((c) => c.system) },
    { title: "Собраны в проекте", list: rest.filter((c) => !c.system) },
  ].filter((g) => g.list.length)
  return (
    <>
      {all.length > LONG && (
        <form
          className="sticky -top-1.5 z-1 -mx-1.5 -mt-1.5 bg-background p-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.trim() && groups.length) onOpen(groups[0].list[0].key)
          }}
        >
          <Input data-find-component="" aria-label="Найти компонент" placeholder="Найти: кнопка, таблица, Card" value={typed} onChange={(e) => (point(null), setTyped(e.target.value))} />
        </form>
      )}
      {!groups.length && <PanelNote className="px-2 py-1.5">Такого компонента в проекте нет.</PanelNote>}
      {groups.map((g) => (
        <section key={g.title} data-group={g.title} className="mb-3">
          <PanelNote className="px-2 py-1.5">{g.title}</PanelNote>
          {g.list.map((c) => (
            <RowButton
              key={c.key}
              data-component={c.name}
              variant="component"
              aria-selected={entered === c.key}
              title={seen.has(c.key) ? `На этой странице: ${seen.get(c.key)}` : `В проекте: ${c.usages.length}`}
              onPointerEnter={() => seen.has(c.key) && point(c.key)}
              onPointerLeave={() => point(null)}
              onPointerDown={(e) => canOffer(model, c) && pullOut(e, () => onPull(c.key))}
              onClick={() => onOpen(c.key)}
            >
              <Component />
              <span className="truncate">{c.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{nounOf(c.name)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{seen.get(c.key) ?? c.usages.length}</span>
            </RowButton>
          ))}
        </section>
      ))}
    </>
  )
}

type Found = { model: Model; /** The page that is open. */ doc?: Document; matches: Record<string, Match>; selected: string | null; onReveal(id: string): void; /** To the name and the icon of the site. */ onAbout(): void }

export function Findings({ model, doc, matches, selected, onReveal, onAbout }: Found) {
  const custom = model.custom
  const looks = useLooks(model)
  const strays = [
    ...model.strays.map(({ id, classes }) => ({ id, said: classes.map((cls) => (classKey(cls) ? describeChange(classKey(cls)!, cls, model.theme) : cls)).join(", "), code: classes.join(" ") })),
    ...(looks ? plainIn(model, looks) : []).map(({ id, colors }) => ({ id, said: colors.map(([name, value]) => `${paintName(name)}: ${value}`).join(", "), code: colors.map((one) => one.join(": ")).join(", ") })),
  ].filter((s) => !custom.some((c) => c.id === s.id))
  const where = (id: string) => model.components[model.elements[id].owner ?? ""]?.name
  const title = (id: string) => {
    const el = model.elements[id]
    return el.texts[0]?.value ?? String(el.props.placeholder ?? nameOf(model, el))
  }
  const { about } = model
  const spare = !about ? [] : [
    ...(about.spare.includes("title") ? [[about.title, "Название сайта"]] : []),
    ...(about.spare.includes("icon") ? [["Значок", "Во вкладке браузера"]] : []),
    ...(misnamed(doc, about) ? [[about.lang ? "Английский" : "Не указан", "Язык сайта в коде"]] : []),
  ]
  if (model.theme.native && !looks) return null
  if (!custom.length && !strays.length && !spare.length) return <PanelNote className="p-3">{!model.theme.mute ? "Всё собрано из компонентов и цветов дизайн-системы." : looks && model.colors.length ? "Все цвета блоков взяты из цветов приложения." : "Самописного вместо компонентов не нашлось."}</PanelNote>
  return (
    <>
      {custom.length > 0 && <PanelNote className="px-2 py-1.5">Самописное вместо компонента</PanelNote>}
      {custom.map((c) => (
        <RowButton key={c.id} data-finding="" size="lg" className="px-2" aria-selected={selected === c.id} onClick={() => onReveal(c.id)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title(c.id)}</span>
            <span className="truncate text-xs text-muted-foreground">{where(c.id)}</span>
          </span>
          <Badge variant="custom">
            {model.components[c.component].name}
            {matches[c.id] && ` ${Math.round(matches[c.id].score * 100)}%`}
          </Badge>
        </RowButton>
      ))}
      {strays.length > 0 && <PanelNote className="px-2 pt-4 pb-1.5">Цвета не из дизайн-системы</PanelNote>}
      {strays.map((s) => (
        <RowButton key={s.id} size="lg" className="px-2" aria-selected={selected === s.id} onClick={() => onReveal(s.id)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title(s.id)}</span>
            <span className="truncate text-xs text-muted-foreground" title={s.code}>{s.said}</span>
          </span>
        </RowButton>
      ))}
      {spare.length > 0 && <PanelNote className="px-2 pt-4 pb-1.5">Осталось из заготовки проекта</PanelNote>}
      {spare.map(([title, what]) => (
        <RowButton key={what} data-spare={what} size="lg" className="px-2" onClick={onAbout}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title}</span>
            <span className="truncate text-xs text-muted-foreground">{what}</span>
          </span>
        </RowButton>
      ))}
    </>
  )
}
