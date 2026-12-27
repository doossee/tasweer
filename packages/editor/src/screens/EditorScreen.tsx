import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, Check, Columns2, Eye, EyeOff, Layers as LayersIcon, Monitor, MousePointer2, PanelRight, Redo2, RotateCw, ScanSearch, Smartphone, SplitSquareHorizontal, Tablet, Undo2, X } from "lucide-react"

import type { Send } from "@/App"
import { ComponentStage, type Look } from "@/components/ComponentStage"
import { DataMenu } from "@/components/DataMenu"
import { DeviceFrame, type Device } from "@/components/DeviceFrame"
import { InsertMenu, PIECES, type Piece } from "@/components/InsertMenu"
import { ComponentInspector, ElementInspector, type Actions } from "@/components/Inspector"
import { ComponentList, Findings, Layers } from "@/components/LeftPanel"
import { QuickBar } from "@/components/QuickBar"
import { ReviewDialog } from "@/components/ReviewDialog"
import { SessionMenu } from "@/components/SessionMenu"
import { requestsOf, TaskDialog, TaskList, VariantNote } from "@/components/TaskPanel"
import { StateMenu, StateNote } from "@/components/StateMenu"
import { ThemeButton } from "@/components/ThemeButton"
import { WidthsDialog } from "@/components/WidthsDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CanvasNote, Panel } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Tooltip } from "@/components/ui/tooltip"
import { SITE, STAGE, type CommitTarget, type EditInput, type ElementInfo, type Model, type Place } from "@/lib/api"
import { bestMatch, samples, type Match, type StageWindow } from "@/lib/match"
import { around, canHold, canMove, isOpen, neighbours, rectOf, shownBy, step, type Tree } from "@/lib/tree"
import { keepState, ORDER, type PageState } from "@/lib/states"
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
/** Longer than this, a key is held rather than pressed. */
const HOLD = 350
const HINT = 12_000
const GAP = 16
/** Width of the properties panel (w-70) with the gap around it. */
const PROPERTIES = 296

/** Small habits of this developer, kept between visits. */
function useKept<T>(name: string, initial: T) {
  const key = `tasweer-${name}`
  const [value, setValue] = useState<T>(() => JSON.parse(localStorage.getItem(key) ?? "null") ?? initial)
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

type Props = { model: Model; busy: boolean; start: string | null; send: Send; say(text: string, bad?: boolean): void; onHome(): void }

export function EditorScreen({ model, busy, start, send, say, onHome }: Props) {
  const [path, setPath] = useState(start?.startsWith(SITE) && !start.startsWith("//") ? start : SITE)
  const [kept, setKept] = useKept<keyof typeof VIEWS>("view", "desktop")
  const [probe, setProbe] = useState<number | null>(null)
  const view: View = probe ?? kept
  const [tool, setTool] = useState<Tool>(start ? "select" : "view")
  const [tab, setTab] = useState<Tab>("layers")
  const [panels, setPanels] = useState(true)
  /** The column with layers takes room from the site, so it is there only while it is wanted. */
  const [left, setLeft] = useKept("left", false)
  /** Properties float over the site, or stand beside it when pinned. */
  const [pinned, setPinned] = useKept("pinned", false)
  /** The bar by the element is enough for most edits, so the whole list opens only when asked for. */
  const [full, setFull] = useState(false)
  /** The screen that was pressed last: the bar stands there. */
  const [active, setActive] = useState<string | null>(null)
  const [pageState, setPageState] = useState<PageState>(() => {
    keepState("usual")
    return "usual"
  })
  const [greeted, setGreeted] = useKept("greeted", false)
  /** The hint gives way to the site after a while, and comes back next time until something is selected. */
  const [hinting, setHinting] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setHinting(false), HINT)
    return () => clearTimeout(timer)
  }, [tool])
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
  // Alone on a large display, the computer's screen takes all the room there is.
  const wide = Math.max(DESKTOP.width, Math.floor(size.width))
  const devices = useMemo<Device[]>(() => (typeof view === "number" ? [{ name: "Ширина", width: view }] : view === "desktop" ? [{ ...DESKTOP, width: wide }] : VIEWS[view]), [view, wide])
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
  const open = requestsOf(model.tasks).filter((t) => t.status !== "done")
  /** The request whose variants are being tried on. A new one shows itself, an old one is opened from the list. */
  const [choosing, setChoosing] = useState<string | null>(null)
  const groups = [...new Set(model.tasks.flatMap((t) => t.group ?? []))]
  const known = useRef(groups)
  useEffect(() => {
    const added = groups.find((g) => !known.current.includes(g))
    known.current = groups
    if (added) setChoosing(added)
  }, [groups.join()])
  const choice = choosing && groups.includes(choosing) ? choosing : null
  /** Outlines would only be in the way of comparing. */
  const sendVariant: Send = (name, body) => {
    setSelected(null)
    return send(name, body)
  }
  const tryVariant = (n: number) => {
    const wanted = model.tasks.find((t) => t.group === choice && t.variant === n)
    if (!busy && (n === 0 || wanted?.status === "review")) sendVariant("variant-try", { group: choice, id: wanted?.id ?? null })
  }
  const scale = Math.min(1, Math.max(1, size.width - GAP * (devices.length - 1)) / devices.reduce((sum, d) => sum + d.width, 0))
  const findings = new Set([...model.custom, ...model.strays].map((c) => c.id)).size

  const leave = () => {
    setEntered(null)
    setSelected(null)
  }
  const pickTool = (next: Tool) => {
    setTool(next)
    if (next === "check") {
      setTab("check")
      setLeft(true)
    } else if (tab === "check") setTab("layers")
    if (next === "view") {
      leave()
      setCarried(null)
    }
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
    swap(id, match) {
      const target = model.components[model.custom.find((c) => c.id === id)!.component]
      const props = Object.fromEntries(Object.entries(match?.props ?? {}).map(([k, v]) => [k, v === target.cva?.defaults[k] && !target.cva?.required?.includes(k) ? null : v]))
      actions.stage({ type: "replace", id, componentKey: target.key, props })
    },
    resolveColor(token) {
      const doc = Object.values(frames)[0]?.doc
      const style = doc?.defaultView?.getComputedStyle(doc.documentElement)
      let value = model.colorValues[token] ?? ""
      for (let i = 0; i < 4 && value.includes("var("); i++) value = value.replace(/var\((--[\w-]+)[^()]*\)/g, (_, name) => style?.getPropertyValue(name).trim() ?? "")
      return value.replace(/^\d+ \d+ \d+$/, "rgb($&)")
    },
  }
  /** A piece picked before its place: the next block that is pressed says where. */
  const [carried, setCarried] = useState<Piece | null>(null)
  const placeBy = (el: ElementInfo): Place | null => (canHold(el) ? { into: el.id } : el.list ? { after: el.id } : null)
  const select = (id: string | null, options?: { open?: boolean }) => {
    if (id && carried) {
      const place = placeBy(model.elements[id])
      if (!place) return say("Рядом с этим блоком вставить нельзя, выберите другой")
      setCarried(null)
      setSelected(id)
      return void actions.stage({ type: "insert", place, ...carried } as EditInput)
    }
    if (!id || !options?.open) return setSelected(id)
    const el = model.elements[id]
    actions.open(el.component!, Object.fromEntries(Object.entries(el.props).map(([k, v]) => [k, String(v)])))
  }
  /** Pointing at something in a list means working on it, not using the site. */
  const work = () => setTool((t) => (t === "view" ? "select" : t))
  /** Hand-written markup may sit inside a reused component: enter it first. */
  const reveal = (id: string) => {
    work()
    const { owner } = model.elements[id]
    setEntered(owner && !isOpen(model, owner, null) ? owner : null)
    setSelected(id)
  }

  /** New blocks go into a selected box, or right after any other selected block. */
  const target = current ? model.elements[current] : null
  const place = target && placeBy(target)
  const insert = (piece: Piece) => (place ? actions.stage({ type: "insert", place, ...piece } as EditInput) : setCarried(piece))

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
    setProbe(p.width)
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

  /** One press of B leaves the page as it was before the edits, another brings them back. Held down, it shows the old page only until it is let go. */
  const pressed = useRef(0)
  const compare = (on: boolean) => {
    if (on === model.showOriginal || (on && !model.edits.length)) return
    send("original", { on })
  }
  const onCompareKey = (e: KeyboardEvent) => {
    if (e.type === "keyup") {
      if (pressed.current && Date.now() - pressed.current > HOLD) send("original", { on: false })
      pressed.current = 0
    } else if (!e.repeat) {
      pressed.current = model.showOriginal ? 0 : Date.now()
      compare(!model.showOriginal)
    }
  }

  /** Keys that walk over the page and change the order of its blocks. Returns whether the key was one of them. */
  const onWalk = (e: KeyboardEvent) => {
    // A focused button or list has its own use for these keys.
    if (!target || staged || tool === "view" || (document.activeElement && document.activeElement !== document.body)) return false
    const way = e.code === "Enter" ? (e.shiftKey ? "out" : "in") : e.code === "Tab" ? (e.shiftKey ? "previous" : "next") : null
    if (way) {
      const next = chosen && step(model, frame.tree, chosen, entered, way)
      if (next) setSelected(next.id)
      return true
    }
    const back = e.code === "ArrowUp" || e.code === "ArrowLeft"
    if (!back && e.code !== "ArrowDown" && e.code !== "ArrowRight") return false
    if (!canMove(target)) return true
    const row = neighbours(model, target)
    const other = back ? row.findLast((o) => o.unit < target.unit) : row.find((o) => o.unit > target.unit)
    if (other && !busy) actions.stage({ type: "move", id: target.id, name: labelOf(model, target.id), place: back ? { before: other.id } : { after: other.id } })
    return true
  }

  /** While the site is in use the keyboard is its own, except for the few keys that lead back to the tools. */
  const onSiteKey = (e: KeyboardEvent) => {
    if (e.type === "keyup") return void (e.code === "KeyB" && onCompareKey(e))
    if (e.defaultPrevented || e.altKey || tool !== "view") return
    const at = (e.composedPath()[0] ?? e.target) as HTMLElement
    if (at.isContentEditable || at.closest?.("input, textarea, select, iframe, [role=textbox], [role=menu], [role=listbox], [role=combobox]")) return
    if (e.metaKey || e.ctrlKey) {
      if (e.code !== "Backslash") return
      setPanels((on) => !on)
    } else if (e.code === "KeyV") pickTool("select")
    else if (e.code === "KeyX") pickTool("check")
    else if (e.code === "KeyL") setLeft((on) => !on)
    else if (e.code === "KeyS") nextState()
    else if (choice && /^Digit[0-3]$/.test(e.code)) tryVariant(Number(e.code.at(-1)))
    else if (e.code === "KeyB" && model.edits.length) onCompareKey(e)
    else return
    e.preventDefault()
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
      if (onWalk(e)) return e.preventDefault()
      if (key === "KeyL") setLeft((on) => !on)
      if (key === "KeyB") onCompareKey(e)
      if (choice && /^Digit[0-3]$/.test(key)) tryVariant(Number(key.at(-1)))
      if (key === "KeyS" && !e.repeat && !staged) nextState()
      if (key === "Escape" && carried) return setCarried(null)
      if (key === "Escape" && model.showOriginal) return compare(false)
      if (key === "Escape") selected ? setSelected(null) : setEntered(null)
      if ((key === "Delete" || key === "Backspace") && target) {
        e.preventDefault()
        actions.stage({ type: "remove", id: target.id, name: labelOf(model, target.id) })
      }
      if (key === "KeyI" && !staged && tool !== "view") {
        e.preventDefault()
        setInserting(true)
      }
      if (key === "KeyE" && target && !staged) {
        pinned || full ? closeFull() : setFull(true)
        setPanels(true)
      }
      if (key === "KeyC" && target) {
        e.preventDefault()
        setAsking((n) => n + 1)
      }
      if (key === "KeyV") pickTool("select")
      if (key === "KeyP") pickTool("view")
      if (key === "KeyX") pickTool("check")
    }
    const onUp = (e: KeyboardEvent) => e.code === "KeyB" && onCompareKey(e)
    window.addEventListener("keydown", onKey)
    window.addEventListener("keyup", onUp)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("keyup", onUp)
    }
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
  // It is one more copy of the project, so it loads only when there is something to compare.
  const comparing = labCells.length > 0 && (labReady || tool === "check" || model.custom.some((c) => c.id === current))
  useEffect(() => {
    if (!comparing || labReady) return
    const timer = setInterval(() => {
      if ((lab.current?.contentWindow as StageWindow | null)?.tasweerStage?.ready) setLabReady(true)
    }, 100)
    return () => clearInterval(timer)
  }, [comparing, labReady])
  useEffect(() => {
    if (labReady && lab.current && labCells.length) (lab.current.contentWindow as StageWindow).tasweerStage!.render({ sections: [{ title: "", cells: labCells }] })
  }, [labReady, labKey])
  useEffect(() => {
    const frame = Object.values(frames)[0]
    if (!labReady || !frame || !lab.current) return
    // Wait for styles of the latest draft and for colour transitions to settle.
    const timer = setTimeout(() => {
      const found: Record<string, Match> = {}
      for (const c of model.custom) {
        const dom = frame.tree.byId.get(c.id)?.[0]?.doms[0]
        const match = dom?.isConnected && lab.current && bestMatch(dom, model.components[c.component], lab.current.contentDocument!)
        if (match) found[c.id] = match
      }
      setMatches((old) => ({ ...old, ...found }))
    }, 350)
    return () => clearTimeout(timer)
  }, [labReady, labKey, model, frames])

  const frame = Object.values(frames)[0]
  const chosen = current && frame?.tree.byId.get(current)?.find((n) => n.doms[0]?.isConnected)
  const shown = chosen ? shownBy(frame.tree, chosen) : []

  /** The panel stands on the right, and moves over when it would cover what was just selected. */
  const onLeft = useMemo(() => {
    const rect = chosen && rectOf([chosen])
    return Boolean(rect && rect.right * scale > size.width - PROPERTIES && rect.left * scale > PROPERTIES)
  }, [current])
  useEffect(() => {
    if (current) setGreeted(true)
  }, [current])

  /** Components that are opened on a stage of their own, not on the page. */
  const systems = useRef(new Set<string>())
  const pickLayer = useCallback((id: string) => {
    work()
    setEntered((key) => (key && systems.current.has(key) ? null : key))
    setSelected(id)
  }, [])
  systems.current = useMemo(() => new Set(Object.values(model.components).filter((c) => c.system).map((c) => c.key)), [model.components])

  const onReady = useCallback((device: string, doc: Document, tree: Tree, texts: boolean) => setFrames((f) => (!texts && f[device]?.tree === tree && f[device].doc === doc ? f : { ...f, [device]: { doc, tree } })), [])
  const reload = () => {
    for (const { doc } of Object.values(frames)) doc.defaultView?.location.reload()
  }
  const pickState = (next: PageState) => {
    keepState(next)
    setPageState(next)
    reload()
  }
  /** S goes through all the states and back to the usual page. */
  const nextState = () => pickState(ORDER[(ORDER.indexOf(pageState) + 1) % ORDER.length])

  /** Selecting shows properties, using the site does not. */
  const inspected = panels && tool !== "view" && Boolean(staged || (current && (pinned || full && !model.showOriginal)))
  const beside = pinned || Boolean(staged)
  const closeFull = () => {
    setFull(false)
    setPinned(false)
  }
  const barOn = devices.find((d) => d.name === active)?.name ?? devices[0].name
  const properties = inspected && (
    <Panel data-properties="" className={cn("w-70 shrink-0", beside && "relative", !beside && "absolute top-2 z-20 max-h-[calc(100%-1rem)] shadow-lg", !beside && (onLeft ? "left-2" : "right-2"))}>
      <div className="absolute top-3.5 right-2.5 z-10 flex">
        {!staged && (
          <Tooltip label={pinned ? "Показывать поверх сайта" : "Закрепить сбоку"}>
            <Button variant="ghost" size="icon-sm" aria-label="Закрепить сбоку" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
              <PanelRight />
            </Button>
          </Tooltip>
        )}
        <Tooltip label="Закрыть" keys={staged ? "Esc" : "E"}>
          <Button variant="ghost" size="icon-sm" aria-label="Закрыть свойства" onClick={staged ? leave : closeFull}>
            <X />
          </Button>
        </Tooltip>
      </div>
      <div data-inspector="" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {staged ? (
          <ComponentInspector model={model} component={staged} look={look} actions={actions} />
        ) : (
          <ElementInspector key={current} model={model} id={current!} match={matches[current!] ?? null} shown={shown} asking={asking} actions={actions} send={send} />
        )}
      </div>
    </Panel>
  )

  return (
    <div className="flex h-full flex-col gap-2 p-2">
      {panels ? (
        <Panel className="h-11 shrink-0 flex-row items-center gap-1 rounded-full px-1.5">
          <Tooltip label="Слои, компоненты и задачи" keys="L">
            <Button variant="ghost" size={open.length ? "default" : "icon"} className={open.length ? "px-2.5" : undefined} aria-label="Слои" aria-pressed={left} onClick={() => setLeft(!left)}>
              <LayersIcon />
              {open.length > 0 && <span className="text-xs text-component tabular-nums">{open.length}</span>}
            </Button>
          </Tooltip>
          <SessionMenu model={model} send={send} onHome={onHome} onSwitch={leave} />
          <Separator />
          <ToolButton label="Правка" keys="V" on={tool === "select"} onClick={() => pickTool("select")}>
            <MousePointer2 />
          </ToolButton>
          <ToolButton label="Просмотр" keys="P" on={tool === "view"} onClick={() => pickTool("view")}>
            <Eye />
          </ToolButton>
          <ToolButton label="Проверка" keys="X" on={tool === "check"} onClick={() => pickTool("check")}>
            <ScanSearch />
          </ToolButton>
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
          <Separator />
          {component ? (
            <>
              <Button variant="component" size="sm" onClick={leave}>
                <ArrowLeft />
                На сайт
              </Button>
              <span className="min-w-0 flex-1 truncate px-2" title={`Правки изменят ${component.name} в ${places(component.usages.length)}`}>
                {component.name}
                <span className="text-muted-foreground"> · правки изменят его в {places(component.usages.length)}</span>
              </span>
            </>
          ) : (
            <>
              <Tooltip label="Обновить страницу">
                <Button variant="ghost" size="icon" aria-label="Обновить страницу" className="max-lg:hidden" onClick={reload}>
                  <RotateCw />
                </Button>
              </Tooltip>
              <AddressInput path={path} onGo={setPath} />
              <StateMenu state={pageState} onPick={pickState} />
              <DataMenu model={model} send={send} />
            </>
          )}
          {!staged && (
            <Segmented aria-label="Экраны" value={String(view)} onValueChange={(v) => {
                setProbe(null)
                setKept(v as keyof typeof VIEWS)
              }}>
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
          <Separator />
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
          <Tooltip label={model.showOriginal ? "Показать с правками" : "Показать, как было до правок"} keys="B">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Показать без правок"
              className="max-lg:hidden"
              aria-pressed={model.showOriginal}
              disabled={!model.edits.length}
              onClick={() => compare(!model.showOriginal)}
            >
              <SplitSquareHorizontal />
            </Button>
          </Tooltip>
          <Tooltip label="Скрыть всё, кроме сайта" keys="⌘\">
            <Button variant="ghost" size="icon" aria-label="Скрыть панели" className="max-lg:hidden" onClick={() => setPanels(false)}>
              <EyeOff />
            </Button>
          </Tooltip>
          <ThemeButton />
          <Button variant="secondary" size="sm" disabled={!model.edits.length && !model.written.length} onClick={() => setReview(true)}>
            Изменения
            {model.edits.length > 0 && <Badge variant="component">{model.edits.length}</Badge>}
          </Button>
          <Button size="sm" disabled={!model.edits.some((e) => !e.stale) || busy || checking} onClick={tryApply}>
            <Check />
            {checking ? "Проверяю" : "Применить"}
          </Button>
        </Panel>
      ) : (
        <Tooltip label="Показать панели" keys="⌘\">
          <Button variant="secondary" size="icon" aria-label="Показать панели" className="fixed top-3 right-3 z-30 shadow-lg" onClick={() => setPanels(true)}>
            <Eye />
          </Button>
        </Tooltip>
      )}

      <div className="flex min-h-0 flex-1 gap-2">
        {panels && left && (
          <Panel className="w-66 shrink-0">
            <Segmented aria-label="Список" className="m-2" value={tab} onValueChange={(v) => pickTab(v as Tab)}>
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
                  onSelect={pickLayer}
                />
              )}
              {tab === "components" && <ComponentList model={model} entered={entered} onOpen={(key) => actions.open(key)} />}
              {tab === "tasks" && (
                <TaskList
                  model={model}
                  onOpen={(t) => {
                    t.group ? setChoosing(t.group) : setOpened(t.id)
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
          </Panel>
        )}
        <div className="relative min-h-0 min-w-0 flex-1">
          <div ref={canvas} data-canvas="" className={cn("flex h-full justify-center gap-4", staged && "invisible")}>
            {size.width > 0 &&
              devices.map((device) => (
                <DeviceFrame
                  key={device.name}
                  device={device}
                  path={path}
                  model={model}
                  entered={entered}
                  selected={model.showOriginal ? null : current}
                  pins={tool === "view" ? [] : open.map((t) => t.element)}
                  marks={tool === "check" && !entered}
                  interactive={tool === "view"}
                  height={Math.max(100, size.height - (devices.length > 1 ? CAPTION : 0))}
                  caption={devices.length > 1}
                  scale={scale}
                  bar={
                    current && !pinned && !staged && !model.showOriginal && device.name === barOn && (
                      <QuickBar key={current} model={model} id={current} width={device.width} match={matches[current] ?? null} asking={full ? 0 : asking} full={full} actions={actions} send={send} outside={chosen ? around(model, chosen, entered).slice(0, 8).map((n) => n.id) : []} onSelect={setSelected} onFull={() => (full ? closeFull() : (setFull(true), setPanels(true)))} />
                    )
                  }
                  onSelect={(id, options) => {
                    setActive(device.name)
                    select(id, options)
                  }}
                  onStage={actions.stage}
                  onNavigate={(next) => {
                    setPath(next)
                    setSelected(null)
                  }}
                  onReady={onReady}
                  onLocked={say}
                  onKey={onSiteKey}
                />
              ))}
          </div>
          {staged && <ComponentStage key={staged.key} component={staged} look={look} onPick={setLook} />}
          {comparing && (
            <iframe ref={lab} src={STAGE} data-lab="" tabIndex={-1} aria-hidden="true" title="Образцы для сравнения" className="pointer-events-none invisible absolute top-0 -left-full h-screen w-7xl border-0" />
          )}
          {!beside && properties}
          {model.showOriginal && !checking && (
            <CanvasNote data-before="">
              <span>Так было до правок</span>
              <Button size="sm" variant="secondary" onClick={() => compare(false)}>
                Вернуть правки <kbd className="text-muted-foreground">B</kbd>
              </Button>
            </CanvasNote>
          )}
          {carried && !staged && (
            <CanvasNote data-carried="">
              <span>Нажмите на блок, рядом с которым вставить «{"componentKey" in carried ? model.components[carried.componentKey]?.name : PIECES[carried.block]}»</span>
              <Button size="sm" variant="secondary" onClick={() => setCarried(null)}>
                Отмена
              </Button>
            </CanvasNote>
          )}
          {choice && !carried && !model.showOriginal && !staged && <VariantNote model={model} group={choice} busy={busy} send={sendVariant} onCode={(t) => setOpened(t.id)} onClose={() => setChoosing(null)} />}
          {pageState !== "usual" && !choice && !carried && !model.showOriginal && !staged && <StateNote state={pageState} doc={frame?.doc} onBack={() => pickState("usual")} />}
          {panels && hinting && !greeted && !choice && !carried && pageState === "usual" && !model.showOriginal && !staged && frame && (
            <CanvasNote>
              <span>{tool === "view" ? "Это просмотр: сайт работает как обычно. Клавиша V включает правку." : "Нажмите на любой элемент, чтобы изменить его. Двойное нажатие правит текст."}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Понятно" onClick={() => setGreeted(true)}>
                <X />
              </Button>
            </CanvasNote>
          )}
        </div>
        {beside && properties}
      </div>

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

const Separator = () => <span className="mx-1 h-4 w-px shrink-0 bg-border" />

function ToolButton({ label, keys, on, onClick, children }: { label: string; keys: string; on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <Tooltip label={label} keys={keys}>
      <Button variant="ghost" size={on ? "default" : "icon"} className={on ? "px-2.5" : undefined} aria-label={label} aria-pressed={on} onClick={onClick}>
        {children}
        {on && <span className="max-lg:hidden">{label}</span>}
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
      className="mx-1 flex min-w-24 flex-1 items-center"
      onSubmit={(e) => {
        e.preventDefault()
        onGo(SITE + draft.replace(/^\/+/, ""))
      }}
    >
      <Input aria-label="Адрес" className="rounded-full px-3 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => setDraft(shown)} />
    </form>
  )
}
