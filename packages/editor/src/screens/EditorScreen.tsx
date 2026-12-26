import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, Check, Columns2, Eye, GitBranch, Monitor, MousePointer2, PanelLeft, Redo2, RotateCw, ScanSearch, Smartphone, SplitSquareHorizontal, Tablet, Undo2 } from "lucide-react"

import type { Send } from "@/App"
import { ComponentStage, type Look } from "@/components/ComponentStage"
import { DataMenu } from "@/components/DataMenu"
import { DeviceFrame, type Device } from "@/components/DeviceFrame"
import { InsertMenu, type Piece } from "@/components/InsertMenu"
import { ComponentInspector, ElementInspector, EmptyInspector, type Actions } from "@/components/Inspector"
import { ComponentList, Findings, Layers } from "@/components/LeftPanel"
import { ReviewDialog } from "@/components/ReviewDialog"
import { SessionMenu } from "@/components/SessionMenu"
import { TaskDialog, TaskList } from "@/components/TaskPanel"
import { ThemeButton } from "@/components/ThemeButton"
import { WidthsDialog } from "@/components/WidthsDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Panel } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Tooltip } from "@/components/ui/tooltip"
import { SITE, STAGE, type CommitTarget, type EditInput, type Model, type Place } from "@/lib/api"
import { bestMatch, samples, type Match, type StageWindow } from "@/lib/match"
import { canHold, canMove, isOpen, shownBy, type Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { checkWidths, problemKey, type Problem } from "@/lib/widths"
import { labelOf, places, plural } from "@/lib/words"

const DESKTOP: Device = { name: "Компьютер", width: 1280 }
const PHONE: Device = { name: "Телефон", width: 390 }
const TABLET: Device = { name: "Планшет", width: 768 }
const VIEWS = { both: [DESKTOP, PHONE], desktop: [DESKTOP], tablet: [TABLET], phone: [PHONE] }
/** A number is a width that a check has pointed at. */
type View = keyof typeof VIEWS | number
type Tool = "select" | "view" | "check"
type Tab = "layers" | "components" | "tasks" | "check"

const CAPTION = 28
const GAP = 16

type Props = { model: Model; busy: boolean; start: string | null; send: Send; say(text: string, bad?: boolean): void; onHome(): void }

export function EditorScreen({ model, busy, start, send, say, onHome }: Props) {
  const [path, setPath] = useState(start?.startsWith(SITE) && !start.startsWith("//") ? start : SITE)
  const [view, setView] = useState<View>("both")
  const [tool, setTool] = useState<Tool>("select")
  const [tab, setTab] = useState<Tab>("layers")
  const [panels, setPanels] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const [entered, setEntered] = useState<string | null>(null)
  const [look, setLook] = useState<Look>({})
  const [review, setReview] = useState(false)
  const [inserting, setInserting] = useState(false)
  const [asking, setAsking] = useState(0)
  const [opened, setOpened] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [problems, setProblems] = useState<Problem[] | null>(null)
  /** Problems the developer has seen and let through. */
  const accepted = useRef(new Set<string>())
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [allFrames, setFrames] = useState<Record<string, { doc: Document; tree: Tree }>>({})
  const devices = useMemo<Device[]>(() => (typeof view === "number" ? [{ name: "Ширина", width: view }] : VIEWS[view]), [view])
  /** A device that left the screen leaves an empty document behind. */
  const frames = useMemo(() => Object.fromEntries(Object.entries(allFrames).filter(([name]) => devices.some((d) => d.name === name))), [allFrames, devices])
  const [matches, setMatches] = useState<Record<string, Match>>({})
  const [labReady, setLabReady] = useState(false)
  const canvas = useRef<HTMLDivElement>(null)
  const lab = useRef<HTMLIFrameElement>(null)

  const component = entered ? (model.components[entered] ?? null) : null
  const staged = component?.system ? component : null
  const current = selected && model.elements[selected] ? selected : null
  const task = model.tasks.find((t) => t.id === opened)
  const open = model.tasks.filter((t) => t.status !== "done")
  const scale = Math.min(1, Math.max(1, size.width - GAP * (devices.length - 1)) / devices.reduce((sum, d) => sum + d.width, 0))
  const findings = new Set([...model.custom, ...model.strays].map((c) => c.id)).size

  const leave = () => {
    setEntered(null)
    setSelected(null)
  }
  const pickTool = (next: Tool) => {
    setTool(next)
    if (next === "check") setTab("check")
    else if (tab === "check") setTab("layers")
    if (next === "view") leave()
  }
  const pickTab = (next: Tab) => {
    setTab(next)
    if (next === "check") setTool("check")
    else if (tool === "check") setTool("select")
  }

  const actions: Actions = {
    async stage(edit) {
      const holder = selected && model.elements[selected]?.parent
      const next = await send("edit", { edit })
      if (!next) return false
      // What appeared becomes selected; after a removal, the box it was in.
      if (next.select) setSelected(next.select)
      else if (selected && !next.elements[selected]) setSelected(holder && next.elements[holder] ? holder : null)
      return true
    },
    open(key, cell = {}) {
      setEntered(key)
      setLook({ ...model.components[key].cva?.defaults, ...cell })
      setSelected(null)
      if (tool === "view") setTool("select")
    },
    resolveColor(token) {
      const doc = Object.values(frames)[0]?.doc
      const style = doc?.defaultView?.getComputedStyle(doc.documentElement)
      let value = model.colorValues[token] ?? ""
      for (let i = 0; i < 4 && value.includes("var("); i++) value = value.replace(/var\((--[\w-]+)[^()]*\)/g, (_, name) => style?.getPropertyValue(name).trim() ?? "")
      return value.replace(/^\d+ \d+ \d+$/, "rgb($&)")
    },
  }
  const select = (id: string | null, options?: { open?: boolean }) => {
    if (!id || !options?.open) return setSelected(id)
    const el = model.elements[id]
    actions.open(el.component!, Object.fromEntries(Object.entries(el.props).map(([k, v]) => [k, String(v)])))
  }
  /** Hand-written markup may sit inside a reused component: enter it first. */
  const reveal = (id: string) => {
    const { owner } = model.elements[id]
    setEntered(owner && !isOpen(model, owner, null) ? owner : null)
    setSelected(id)
  }

  /** New blocks go into a selected box, or right after any other selected block. */
  const target = current ? model.elements[current] : null
  const place: Place | null = target && (canHold(target) ? { into: target.id } : target.list ? { after: target.id } : null)
  const insert = (piece: Piece) => place && actions.stage({ type: "insert", place, ...piece } as EditInput)

  const finish = (text: string, bad = false) => {
    setSelected(null)
    setReview(false)
    say(text, bad)
  }
  /** Before the files change, the page is tried at every common width. */
  const check = () => checkWidths(path).catch(() => [])
  const tryApply = async () => {
    setChecking(true)
    let found = (await check()).filter((p) => !accepted.current.has(problemKey(p)))
    // The page may have been broken before: only what these edits have caused is worth a stop.
    if (found.length && !model.showOriginal && (await send("original", { on: true }))) {
      const before = new Set((await check()).map(problemKey))
      await send("original", { on: false })
      found = found.filter((p) => !before.has(problemKey(p)))
    }
    setChecking(false)
    if (!found.length) return apply()
    setReview(false)
    setProblems(found)
  }
  const show = (p: Problem) => {
    setProblems(null)
    setEntered(null)
    setView(p.width)
    if (p.id && model.elements[p.id]) reveal(p.id)
  }
  const apply = async () => {
    const next = await send("apply")
    if (next) finish(`Записано: ${plural(next.applied!.length, "файл", "файла", "файлов")}`)
  }
  const commit = async (message: string, target: CommitTarget) => {
    const next = await send("commit", { message, target })
    if (!next) return
    if (next.commitError) finish(`Файлы записаны, но коммит не создан. ${next.commitError}`, true)
    else finish(next.branch ? `Коммит ${next.commit} в ветке ${next.branch}. Ваши файлы не менялись.` : `Коммит ${next.commit} создан`)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (review || problems || task || (e.target as HTMLElement).closest("input, textarea, [role=listbox], [data-slot=popover-content], [data-slot=dialog-content]")) return
      const key = e.code
      if (e.metaKey || e.ctrlKey) {
        if (key === "KeyZ") {
          e.preventDefault()
          send(e.shiftKey ? "redo" : "undo")
        } else if (key === "Backslash") {
          e.preventDefault()
          setPanels((on) => !on)
        } else if (key === "KeyD" && target) {
          e.preventDefault()
          if (canMove(target)) actions.stage({ type: "duplicate", id: target.id, name: labelOf(model, target.id) })
        }
        return
      }
      if (key === "Escape") selected ? setSelected(null) : setEntered(null)
      if ((key === "Delete" || key === "Backspace") && target) {
        e.preventDefault()
        actions.stage({ type: "remove", id: target.id, name: labelOf(model, target.id) })
      }
      if (key === "KeyI" && !staged && tool !== "view") {
        e.preventDefault()
        setInserting(true)
      }
      if (key === "KeyC" && target) {
        e.preventDefault()
        setPanels(true)
        setAsking((n) => n + 1)
      }
      if (key === "KeyV") pickTool("select")
      if (key === "KeyP") pickTool("view")
      if (key === "KeyX") pickTool("check")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])

  // The lab is an unseen frame with every look of the system components, used for comparing.
  const lookalikes = [...new Set(model.custom.map((c) => c.component))]
  const labCells = lookalikes.flatMap((key) => samples(model.components[key]))
  const labKey = labCells.map((c) => c.id).join()
  useEffect(() => {
    const timer = setInterval(() => {
      if ((lab.current?.contentWindow as StageWindow | null)?.tasweerStage?.ready) setLabReady(true)
    }, 100)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (labReady && labCells.length) (lab.current!.contentWindow as StageWindow).tasweerStage!.render({ sections: [{ title: "", cells: labCells }] })
  }, [labReady, labKey])
  useEffect(() => {
    const frame = Object.values(frames)[0]
    if (!labReady || !frame) return
    // Wait for styles of the latest draft and for colour transitions to settle.
    const timer = setTimeout(() => {
      const found: Record<string, Match> = {}
      for (const c of model.custom) {
        const dom = frame.tree.all.find((n) => n.id === c.id)?.doms[0]
        const match = dom?.isConnected && bestMatch(dom, model.components[c.component], lab.current!.contentDocument!)
        if (match) found[c.id] = match
      }
      setMatches((old) => ({ ...old, ...found }))
    }, 350)
    return () => clearTimeout(timer)
  }, [labReady, labKey, model, frames])

  const frame = Object.values(frames)[0]
  const chosen = current && frame?.tree.all.find((n) => n.id === current && n.doms[0]?.isConnected)
  const shown = chosen ? shownBy(frame.tree, chosen) : []

  const onReady = useCallback((device: string, doc: Document, tree: Tree) => setFrames((f) => ({ ...f, [device]: { doc, tree } })), [])
  const reload = () => {
    for (const { doc } of Object.values(frames)) doc.defaultView?.location.reload()
  }

  return (
    <div className="flex h-full gap-2 p-2">
      {panels && (
        <Panel className="w-72 shrink-0">
          <div className="p-1.5">
            <SessionMenu model={model} onHome={onHome} onOpen={(id) => send("session-open", { id })} onCreate={(name) => send("session-new", { name })} />
          </div>
          <Segmented aria-label="Список" className="mx-2 mb-2" value={tab} onValueChange={(v) => pickTab(v as Tab)}>
            <SegmentedItem value="layers">Слои</SegmentedItem>
            <SegmentedItem value="components" title="Компоненты">
              Система
            </SegmentedItem>
            <SegmentedItem value="tasks">
              Задачи
              {open.length > 0 && <span className="text-component tabular-nums">{open.length}</span>}
            </SegmentedItem>
            <SegmentedItem value="check">
              Проверка
              {findings > 0 && <span className="text-custom tabular-nums">{findings}</span>}
            </SegmentedItem>
          </Segmented>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
            {tab === "layers" && (
              <Layers
                model={model}
                tree={Object.values(frames)[0]?.tree}
                entered={staged ? null : entered}
                selected={current}
                onSelect={(id) => {
                  if (staged) setEntered(null)
                  setSelected(id)
                }}
              />
            )}
            {tab === "components" && <ComponentList model={model} entered={entered} onOpen={(key) => actions.open(key)} />}
            {tab === "tasks" && (
              <TaskList
                model={model}
                onOpen={(t) => {
                  setOpened(t.id)
                  if (model.elements[t.element]) reveal(t.element)
                }}
              />
            )}
            {tab === "check" && (
              <Button
                variant="secondary"
                size="sm"
                className="mb-2 w-full"
                disabled={checking}
                onClick={async () => {
                  setChecking(true)
                  const found = await check()
                  setChecking(false)
                  if (found.length) setProblems(found)
                  else say("Страница держится на всех ширинах: от 320 до 1536")
                }}
              >
                {checking ? "Проверяю ширины" : "Проверить на всех ширинах"}
              </Button>
            )}
            {tab === "check" && <Findings model={model} matches={matches} selected={current} onReveal={reveal} />}
          </div>
          <div className="flex h-10 items-center gap-2 border-t pr-1 pl-3 text-xs text-muted-foreground">
            <GitBranch className="size-3.5" />
            <span className="flex-1 truncate">{model.git.branch || "без git"}</span>
            <ThemeButton />
          </div>
        </Panel>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Panel className="h-11 shrink-0 flex-row items-center gap-1 rounded-full px-1.5">
          {component ? (
            <>
              <Button variant="component" size="sm" onClick={leave}>
                <ArrowLeft />
                На сайт
              </Button>
              <span className="truncate px-2">
                {component.name}
                <span className="text-muted-foreground"> · правки изменят его в {places(component.usages.length)}</span>
              </span>
              <span className="flex-1" />
            </>
          ) : (
            <>
              <Tooltip label="Боковые панели" keys="⌘\">
                <Button variant="ghost" size="icon" aria-label="Боковые панели" aria-pressed={!panels} onClick={() => setPanels(!panels)}>
                  <PanelLeft />
                </Button>
              </Tooltip>
              <Tooltip label="Обновить страницу">
                <Button variant="ghost" size="icon" aria-label="Обновить страницу" onClick={reload}>
                  <RotateCw />
                </Button>
              </Tooltip>
              <AddressInput path={path} onGo={setPath} />
              <DataMenu model={model} send={send} />
            </>
          )}
          {!staged && (
            <Segmented aria-label="Экраны" value={String(view)} onValueChange={(v) => setView(v as View)}>
              <SegmentedItem value="both" aria-label="Оба экрана" title="Оба экрана">
                <Columns2 />
              </SegmentedItem>
              <SegmentedItem value="desktop" aria-label="Компьютер" title="Компьютер">
                <Monitor />
              </SegmentedItem>
              <SegmentedItem value="tablet" aria-label="Планшет" title="Планшет">
                <Tablet />
              </SegmentedItem>
              <SegmentedItem value="phone" aria-label="Телефон" title="Телефон">
                <Smartphone />
              </SegmentedItem>
            </Segmented>
          )}
        </Panel>

        <div className="relative min-h-0 flex-1">
          <div ref={canvas} className={cn("flex h-full justify-center gap-4", staged && "invisible")}>
            {size.width > 0 &&
              devices.map((device) => (
                <DeviceFrame
                  key={device.name}
                  device={device}
                  path={path}
                  model={model}
                  entered={entered}
                  selected={current}
                  pins={tool === "view" ? [] : open.map((t) => t.element)}
                  marks={tool === "check" && !entered}
                  interactive={tool === "view"}
                  height={Math.max(100, size.height - CAPTION)}
                  scale={scale}
                  onSelect={select}
                  onStage={actions.stage}
                  onNavigate={(next) => {
                    setPath(next)
                    setSelected(null)
                  }}
                  onReady={onReady}
                  onLocked={say}
                />
              ))}
          </div>
          {staged && <ComponentStage key={staged.key} component={staged} look={look} onPick={setLook} />}
          <iframe ref={lab} src={STAGE} data-lab="" tabIndex={-1} aria-hidden="true" title="Образцы для сравнения" className="pointer-events-none invisible absolute top-0 -left-full h-screen w-7xl border-0" />
        </div>

        <div className="flex shrink-0 justify-center">
          <Panel className="flex-row items-center gap-1 rounded-full p-1">
            <ToolButton label="Правка" keys="V" on={tool === "select"} onClick={() => pickTool("select")}>
              <MousePointer2 />
            </ToolButton>
            <ToolButton label="Просмотр" keys="P" on={tool === "view"} onClick={() => pickTool("view")}>
              <Eye />
            </ToolButton>
            <ToolButton label="Проверка" keys="X" on={tool === "check"} onClick={() => pickTool("check")}>
              <ScanSearch />
            </ToolButton>
            <span className="mx-1 h-4 w-px bg-border" />
            {!staged && tool !== "view" && (
              <InsertMenu
                model={model}
                owner={target?.owner ?? null}
                where={place && target ? ("into" in place ? `Внутрь: ${labelOf(model, target.id)}` : `После: ${labelOf(model, target.id)}`) : null}
                open={inserting}
                onOpenChange={setInserting}
                onInsert={insert}
              />
            )}
            <Tooltip label="Отменить" keys="⌘Z">
              <Button variant="ghost" size="icon" aria-label="Отменить" disabled={!model.canUndo || busy} onClick={() => send("undo")}>
                <Undo2 />
              </Button>
            </Tooltip>
            <Tooltip label="Вернуть" keys="⇧⌘Z">
              <Button variant="ghost" size="icon" aria-label="Вернуть" disabled={!model.canRedo || busy} onClick={() => send("redo")}>
                <Redo2 />
              </Button>
            </Tooltip>
            <Tooltip label={model.showOriginal ? "Показать с правками" : "Показать без правок"}>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Показать без правок"
                aria-pressed={model.showOriginal}
                disabled={!model.edits.length}
                onClick={() => send("original", { on: !model.showOriginal })}
              >
                <SplitSquareHorizontal />
              </Button>
            </Tooltip>
          </Panel>
        </div>
      </div>

      {panels && (
        <Panel className="w-70 shrink-0">
          <div className="flex h-14 shrink-0 items-center gap-2 border-b px-2.5">
            <Button variant="secondary" className="flex-1" disabled={!model.edits.length && !model.written.length} onClick={() => setReview(true)}>
              Изменения
              {model.edits.length > 0 && <Badge variant="component">{model.edits.length}</Badge>}
            </Button>
            <Button disabled={!model.edits.some((e) => !e.stale) || busy || checking} onClick={tryApply}>
              <Check />
              {checking ? "Проверяю" : "Применить"}
            </Button>
          </div>
          <div data-inspector="" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {staged ? (
              <ComponentInspector model={model} component={staged} look={look} actions={actions} />
            ) : current ? (
              <ElementInspector key={current} model={model} id={current} match={matches[current] ?? null} shown={shown} asking={asking} actions={actions} send={send} />
            ) : (
              <EmptyInspector />
            )}
          </div>
        </Panel>
      )}

      {review && (
        <ReviewDialog
          model={model}
          busy={busy}
          onClose={() => setReview(false)}
          onDrop={(uid) => send("unstage", { uid })}
          onClear={() => send("clear")}
          onApply={tryApply}
          onCommit={commit}
        />
      )}
      {task && <TaskDialog task={task} busy={busy} send={send} onClose={() => setOpened(null)} />}
      {problems && (
        <WidthsDialog
          problems={problems}
          onClose={() => setProblems(null)}
          onShow={show}
          onApply={() => {
            for (const p of problems) accepted.current.add(problemKey(p))
            setProblems(null)
            apply()
          }}
        />
      )}
    </div>
  )
}

function ToolButton({ label, keys, on, onClick, children }: { label: string; keys: string; on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <Tooltip label={label} keys={keys}>
      <Button variant="ghost" aria-label={label} aria-pressed={on} onClick={onClick}>
        {children}
        {on && label}
      </Button>
    </Tooltip>
  )
}

/** The site's own address: there is no separate list of pages. */
function AddressInput({ path, onGo }: { path: string; onGo(path: string): void }) {
  const shown = "/" + path.slice(SITE.length)
  const [draft, setDraft] = useState(shown)
  useEffect(() => setDraft(shown), [shown])
  return (
    <form
      className="mx-1 flex min-w-0 flex-1 items-center"
      onSubmit={(e) => {
        e.preventDefault()
        onGo(SITE + draft.replace(/^\/+/, ""))
      }}
    >
      <Input aria-label="Адрес" className="rounded-full px-3 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => setDraft(shown)} />
    </form>
  )
}
