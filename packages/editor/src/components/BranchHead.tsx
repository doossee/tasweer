import { useEffect, useState, type ReactNode } from "react"
import { ArrowDown, ArrowRight, ChevronDown, ChevronRight, GitBranch, LoaderCircle, Undo2 } from "lucide-react"

import type { Say, Send } from "@/App"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { getNews, lookAtGit, type Branch, type Change, type Git, type Model } from "@/lib/api"
import { CALLED, capital } from "@/lib/called"
import { titleOf, whenOf } from "@/lib/changes"
import { inDesktop, tell } from "@/lib/desktop"
import { cn } from "@/lib/utils"
import { isHeldUp, madeIn, plural } from "@/lib/words"

type Props = {
  model: Model
  send: Send
  say: Say
  /** Both sides have changed the same things, or edits wait: the changes tell about it. */
  onChanges(): void
  /** Files that only a person can join, where there is no place for `ClashNote`. */
  onClash?(files: string[]): void
}

const MANY = 8

function news({ fresh, ahead, upstream, branch, base, failed, stuck }: Git) {
  if (stuck) return stuck.here ? "Обновление не закончено" : "Не закончено слияние или перенос коммитов"
  if (!branch) return "Открыт отдельный коммит, а не ветка"
  if (fresh) return plural(fresh, "новое изменение", "новых изменения", "новых изменений")
  if (failed) return "Не получилось узнать, есть ли новое"
  if (base?.over) return `Всё из неё уже в ${base.name}`
  if (!upstream) return "Есть только на этом компьютере"
  return ahead ? "Новее, чем на сервере" : "Самая свежая версия"
}

/** Where the folder goes: to another `branch`, or nowhere, and it gets what is new in the branch `from` which its own one is for. With neither of them it gets the newest version of its branch. */
export type To = { branch?: string; from?: string }
type Clash = { files: string[]; branch?: string }

/** What an update has come to. */
export const updated = ({ branch }: Git, from?: string | null) => (from ? `Новое из ${from} теперь и в вашей ветке` : `Ветка ${branch} обновлена`)

/** What comes of an update that was begun past Tasweer. */
export const LEFT = "Где вы и коллеги поменяли одно и то же, вы выберете, что оставить, а остальное соединится само."

/** Moving the folder to other commits. */
export function useBranch({ model, send, say, onChanges, onClash }: Props) {
  const [moving, setMoving] = useState<To | null>(null)
  const [clash, setClash] = useState<Clash | null>(null)
  /** Whether the folder is there now. */
  const move = async (to: To = {}) => {
    const { branch, from } = to
    setMoving(to)
    setClash(null)
    const next = await send(branch ? "git-switch" : "git-update", to)
    setMoving(null)
    if (!next) return false
    if (next.clash?.length) {
      setClash({ files: next.clash, branch })
      onClash?.(next.clash)
      return false
    }
    // Nothing has changed yet: the person has to choose first.
    if (next.choice) {
      onChanges()
      return false
    }
    const waitIn = (at: Model) => madeIn(at).filter(([e]) => e.stale && !e.present)
    const waiting = waitIn(next).length - waitIn(model).length
    const why = waitIn(next).every(([e]) => isHeldUp(next, e)) ? "в файле ошибка" : `код на ${waiting > 1 ? "их местах" : "её месте"} здесь другой`
    const done = branch ? `Открыта ветка ${branch}` : updated(next.git, from)
    if (waiting > 0) say(`${done}. ${plural(waiting, "правка ждёт", "правки ждут", "правок ждут")}: ${why}`, false, { label: "Посмотреть", run: onChanges })
    else say(done, false, next.git.back ? { label: "Вернуть как было", run: () => void back() } : undefined)
    return true
  }
  const back = async () => (await send("git-back")) && say("Всё как до обновления")
  return { moving, clash, move, back }
}

/** Files that both sides have changed. The folder is as it was. */
export const ClashNote = ({ clash }: { clash: Clash }) => (
  <div role="alert" className="mx-0.5 mb-1 rounded-lg bg-custom-muted px-3 py-2 text-xs text-custom">
    <p>{clash.branch ? `Ничего не изменилось. В ветке ${clash.branch} эти файлы другие, а у вас в них есть незакоммиченное:` : "Ничего не изменилось. В этих файлах вы и коллеги поменяли одно и то же место:"}</p>
    <ul className="max-h-24 overflow-y-auto py-1.5 font-mono wrap-anywhere">
      {clash.files.map((f) => (
        <li key={f}>{f}</li>
      ))}
    </ul>
    <p>{clash.branch ? "Сделайте коммит или уберите эти изменения и попробуйте снова." : "Соедините их в редакторе кода, потом ветка обновится и здесь."}</p>
  </div>
)

/** How many changes there are, and a press tells which. */
const Count = ({ open, className, children, onToggle }: { open: boolean; className?: string; children: ReactNode; onToggle(): void }) => (
  <button type="button" aria-expanded={open} className={cn("flex items-center gap-0.5 rounded-sm text-xs whitespace-nowrap text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", className)} onClick={onToggle}>
    {children}
    <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
  </button>
)

/** What an update would bring, change by change. */
function News({ from, count }: { from?: string; count: number }) {
  const [changes, setChanges] = useState<Change[] | "failed" | null>(null)
  // There may be more by now.
  useEffect(() => {
    getNews(from).then((r) => setChanges(r.changes), () => setChanges("failed"))
  }, [from, count])
  if (!changes) return <LoaderCircle className="mx-auto my-2 size-4 animate-spin text-muted-foreground" />
  if (changes === "failed" || !changes.length) return <PanelNote className="py-1.5 pr-2 pl-8">{changes.length ? "Не получилось узнать, что нового." : `${capital(CALLED.it)} от этого не изменится: на сервере только соединили ветки.`}</PanelNote>
  return (
    <ul data-news="" className="max-h-52 overflow-y-auto pb-1">
      {changes.map(({ id, title, name, at }) => {
        const { text, where } = titleOf(title)
        return (
          <li key={id} className="py-1 pr-2 pl-8">
            <p className="wrap-break-word">
              {text}
              {where && <span className="ml-1.5 text-xs text-muted-foreground">{where}</span>}
            </p>
            <PanelNote>
              {name ?? "Вы"}, {whenOf(at)}
            </PanelNote>
          </li>
        )
      })}
    </ul>
  )
}

/** The branch the project's folder is on: is there anything new in it, and what other ones there are. */
export function BranchHead({ model, send, say, onChanges }: Props) {
  const { git } = model
  const [branches, setBranches] = useState<Branch[] | null>(null)
  /** One list at a time: the menu has to stay in the window. */
  const [list, setList] = useState<"news" | "base" | "branches" | null>(null)
  const toggle = (name: typeof list) => setList((now) => (now === name ? null : name))
  const [query, setQuery] = useState("")
  const { moving, clash, move, back } = useBranch({ model, send, say, onChanges })
  useEffect(() => {
    lookAtGit().then((r) => setBranches(r.branches), () => setBranches([]))
  }, [])

  const others = (branches ?? []).filter((b) => b.name !== git.branch)
  const found = others.filter((b) => b.name.toLowerCase().includes(query.trim().toLowerCase()))
  const { base, stuck } = git
  /** The usual update, or the one that has been begun elsewhere. */
  const from = stuck?.from ?? undefined
  return (
    <div data-branch="" className="mb-1.5 border-b pb-1.5">
      <div className="flex items-center gap-2 px-2 py-1.5">
        <GitBranch className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={git.branch ?? undefined}>
            {git.branch || "Без ветки"}
          </p>
          {git.fresh > 0 && !stuck ? (
            <Count open={list === "news"} onToggle={() => toggle("news")}>
              {news(git)}
            </Count>
          ) : (
            <PanelNote title={git.failed?.said ?? (git.ahead ? `На сервере ещё нет ${plural(git.ahead, "коммита", "коммитов", "коммитов")} этой ветки` : undefined)}>{news(git)}</PanelNote>
          )}
        </div>
        {(stuck ? stuck.here : git.behind > 0 || (moving && !moving.from)) && (
          <Button size="sm" disabled={Boolean(moving)} onClick={() => move({ from })}>
            {moving && moving.from === from && <LoaderCircle className="animate-spin" />}
            {stuck ? "Закончить" : model.choice?.about === "update" && !model.choice.from ? "Выбрать" : "Обновить"}
          </Button>
        )}
      </div>
      {git.fresh > 0 && !stuck && list === "news" && <News count={git.fresh} />}
      {stuck ? (
        <PanelNote className="px-2 pb-1.5 text-pretty">{stuck.here ? `Его начали не в Tasweer. ${LEFT}` : "Это начали не в Tasweer. Закончите там же, где начали, и ветка снова будет обновляться здесь."}</PanelNote>
      ) : (
        git.behind > 0 && !clash && <PanelNote className="px-2 pb-1.5">Ваши правки и незаконченные файлы останутся.</PanelNote>
      )}
      {git.failed && !git.fresh && !stuck && <PanelNote className="px-2 pb-1.5 text-pretty wrap-break-word" title={git.failed.said}>{git.failed.why}</PanelNote>}
      {clash && <ClashNote clash={clash} />}
      {git.dependencies && (
        <div className="mx-0.5 mb-1 flex items-center gap-2 rounded-lg bg-component-muted px-3 py-2 text-xs text-component">
          <p className="flex-1">{inDesktop ? "Новой версии нужны другие зависимости." : "Новой версии нужны другие зависимости. Установите их и перезапустите проект."}</p>
          {inDesktop && (
            <Button size="sm" variant="component" onClick={() => tell("install")}>
              Установить
            </Button>
          )}
        </div>
      )}
      {git.back && (
        <RowButton disabled={Boolean(moving)} title="Ветка, файлы и правки станут такими, какими были до обновления" onClick={back}>
          <Undo2 />
          Вернуть как было до обновления
        </RowButton>
      )}
      {base && !stuck && (base.fresh > 0 || base.over) && (
        <>
          <div className="flex items-center">
            {base.over ? (
              <RowButton data-over={base.name} disabled={Boolean(moving)} title={`Откроется свежая версия ветки ${base.name}. Ваши правки и незаконченные файлы останутся.`} onClick={() => move({ branch: base.name })}>
                {moving?.branch ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
                <span className="flex-1 truncate">Открыть {base.name}</span>
              </RowButton>
            ) : (
              <RowButton data-from={base.name} disabled={Boolean(moving)} title={`Ваша ветка получит свежий код из ${base.name}. Ваши правки и незаконченные файлы останутся.`} onClick={() => move({ from: base.name })}>
                {moving?.from ? <LoaderCircle className="animate-spin" /> : <ArrowDown />}
                <span className="flex-1 truncate">Взять новое из {base.name}</span>
              </RowButton>
            )}
            {base.fresh > 0 && (
              <Count open={list === "base"} className="px-2" onToggle={() => toggle("base")}>
                {plural(base.fresh, "изменение", "изменения", "изменений")}
              </Count>
            )}
          </div>
          {base.fresh > 0 && list === "base" && <News from={base.name} count={base.fresh} />}
        </>
      )}
      <RowButton aria-expanded={list === "branches"} disabled={!others.length} className="disabled:opacity-40" onClick={() => toggle("branches")}>
        <span className="flex-1">Работать с другой веткой</span>
        {!branches ? <LoaderCircle className="animate-spin" /> : list === "branches" ? <ChevronDown /> : <ChevronRight />}
      </RowButton>
      {list === "branches" && (
        <>
          {others.length > MANY && <Input autoFocus className="my-1" aria-label="Найти ветку" placeholder="Найти ветку" value={query} onChange={(e) => setQuery(e.target.value)} />}
          <div className="max-h-52 overflow-y-auto">
            {found.map((b) => (
              <RowButton key={b.name} data-to={b.name} disabled={Boolean(moving)} title={b.remote ? `${b.name}: пока только на сервере` : b.name} onClick={async () => (await move({ branch: b.name })) && setList(null)}>
                <span className="flex-1 truncate pl-6">{b.name}</span>
                {b.remote && <span className="text-xs text-muted-foreground">с сервера</span>}
              </RowButton>
            ))}
            {!found.length && <PanelNote className="px-2 py-1.5">Такой ветки нет</PanelNote>}
          </div>
        </>
      )}
    </div>
  )
}
