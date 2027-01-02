import * as React from "react"
import type { ReactNode } from "react"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle, MessageSquare } from "lucide-react"

import { Distances } from "@/components/Distances"
import type { GripView } from "@/components/Handles"
import type { PageView } from "@/components/PictureAim"
import { contentIn, controlsIn, Floating, STEP } from "@/components/QuickBar"
import { Badge } from "@/components/ui/badge"
import { Menu, MenuContent, MenuItem, MenuLine, MenuTrigger } from "@/components/ui/menu"
import { Panel, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { addressOf, findWords, type EditInput, type Git, type Model, type Place } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { isClear } from "@/lib/colors"
import { COMPLAINING, complaintIn, FAULT, faultIn, isPosed } from "@/lib/complaints"
import { openingAt, partOf, seenPart, type Seen } from "@/lib/cuts"
import { groundIn, isMade, lineOf, ownAt, standsOut, wears, type Design } from "@/lib/design"
import { distances } from "@/lib/distances"
import { type Condition, comingOf, isApp, isPiece, isUnnamed, mirrorOf, type Wait } from "@/lib/flutter"
import { canReplace, isDrawing } from "@/lib/drawings"
import { addressIn, pageOf, useReturn } from "@/lib/frame"
import { useCut } from "@/lib/framing"
import { lift, type Ghost } from "@/lib/ghost"
import { useWindow } from "@/lib/heard"
import { drawingAround, iconIn } from "@/lib/icons"
import { isDeep, isRight, PRESS } from "@/lib/keys"
import { isStaged } from "@/lib/kinds"
import { propName } from "@/lib/names"
import { holderOf, isImage, pictureAt, seenOf, sourceOf, spotOf, type Question, type Spot } from "@/lib/photos"
import { hear } from "@/lib/pictures"
import { cornersOf, hasFrame, pathTo, pieceAt, pieceBy, type Piece } from "@/lib/pieces"
import { usePointed } from "@/lib/pointed"
import { hasMenu, isPressable, leaveOpen, pressAt } from "@/lib/press"
import { GUARD, ONE } from "@/lib/samples"
import { seamAt, textAround } from "@/lib/seams"
import { seenAt } from "@/lib/seen"
import { ASK, besides, blockOf, chainOf, findDropsFrom, FROM_DATA, homeOf, isAsleep, isOpen, isProse, line, linesIn, linesOf, lookOf, meant, partAt, pulledBy, readTree, rectOf, sameTree, sentFrom, textsOf, whyFixed, wholeOf, wordsOn, type Drop, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { carry, judge, pullOf } from "@/lib/drag"
import { areaOf, gapAmong, isAt, isAtOthers, itemOf, nameOfThing, placeAt, rectOfThing, type Among, type Thing, type ThingDoing } from "@/lib/things"
import { isOn, partsOf, rangeOf, saidBy, typeOver, wordsAt, type Part, type Words } from "@/lib/typing"
import { cn } from "@/lib/utils"
import { isComponent, labelOf, nameOf, spreadSaid } from "@/lib/words"
import { dropFrame, keepFrame, onZoomWheel, showIn, useZoom } from "@/lib/zoom"

/** The first screen is always the same frame: another width does not load the site anew. */
export type Device = { id: "main" | "side"; name: string; width: number }

export type Picking = {
  open?: boolean
  /** What is meant inside of it. */
  part?: TreeNode | null
  copy?: number
  add?: boolean
  /** The site has only been used: the component that is open stays open. */
  stay?: boolean
  /** What was pressed: it may be one thing of a list that the element shows. */
  at?: Element | null
  /** In a component that is open: the way to the part of the block that is meant, or null for all of it. */
  way?: number[] | null
}
type Selecting = Picking & { /** The very thing that was pressed is meant, and not what it is a part of. */ deep?: boolean }

type Props = {
  device: Device
  path: string
  model: Model
  entered: string | null
  /** The component that is open is worked with here, part by part, and the rest of the page steps back. */
  design: Design
  /** What looks like the selected block and changes together with it. */
  alike: HTMLElement[]
  selected: string | null
  /** The part of the selected block that is meant there. */
  way: number[] | null
  /** Which of the copies of a repeated element is meant. */
  copy: number
  /** What is selected together with it. */
  more: string[]
  /** The thing of a list that is selected, a part of the element like a column of a table, or all of it, or that the element stands in. */
  thing: Thing | null
  onThing: ThingDoing
  /** Whether there is one under the last press is not known yet. */
  isAsking(): boolean
  marks: boolean
  /** Elements with an open task. */
  pins: string[]
  interactive: boolean
  height: number
  /** Several screens side by side are named. */
  caption: boolean
  scale: number
  /** Tools that stand by the selected element. */
  bar?: ReactNode
  /** What the selected element is pulled by. */
  handles?(view: GripView): ReactNode
  /** What the right button offers for the selected element. */
  menu?: ReactNode
  /** What the sides of the site are pulled by. */
  edges?: ReactNode
  /** `add`: together with what is selected already, or without it. */
  onSelect(id: string | null, options?: Picking): void
  onStage(edit: EditInput): void
  /** Something new that looks for its place: it goes with the pointer until a press puts it down, or nothing does. */
  carried: object | null
  /** The button is held down for what is carried: it goes where that is let go. */
  pulled: boolean
  onPut(place: Place | null): void
  /** What is carried would be on all pages there. */
  onWide(spread: string | null): void
  /** Why a block, a copy of it, or what is carried cannot go to a place, or null. */
  onTry(id: string | null, place: Place, copies?: boolean): Promise<string | null>
  onCopy(id: string, place: Place): void
  /** A new element: its words are written as soon as it is on the page. */
  writing: string | null
  onWriting(): void
  onNavigate(path: string): void
  /** What the page has stumbled over, or null while it is all right. It is `posed` when it was asked to show itself without its data, and has no view for that. An app tells of itself too. */
  onHealth(problem: string | null, posed: boolean, app?: Condition | null): void
  /** `texts`: words on the page have changed too. */
  onReady(device: string, doc: Document, tree: Tree, texts: boolean): void
  /** `open`: the component that it is about can be opened. */
  /** Something cannot be done here. `ask` is how a request about it to Claude begins. */
  onLocked(message: string, ask: string): void
  /** What was asked for can be done in the properties of this element. */
  onFields(id: string, message: string): void
  /** Words were double-clicked while the site is in use. After `write` they are written as soon as the site is edited. */
  onWish(write: () => void): void
  /** Keys pressed while the site itself has the keyboard. With `first` it has not had the press yet. */
  onKey(e: KeyboardEvent, first: boolean): void
  /** The site has been pressed while it is in use. */
  onTouch(): void
  /** Something is dropped or pasted on the site, and the site has left it alone. */
  onHanded(e: Event): void
  /** Pictures from outside look for their place, over everything else on the page. */
  aim?(view: PageView): ReactNode
  /** One was asked for in the place of another. `open`: the component that it is in can be opened instead. */
  onSwap(over: Spot, open?: (() => void) | null): void
  /** One that its frame cuts is to be moved there. */
  onMovePicture(dom: Element): void
  /** One in the text of an article: no tag of the code shows it. */
  onRemovePicture(photo: Spot): void
  /** Another icon was asked for in the place of this one. */
  onIcon(svg: Element, tree: Tree): void
  /** Which place of the code a picture is meant by. */
  question: Question | null
  /** The site is the active area of the window. */
  on: boolean
}

type Pointer = { clientX: number; clientY: number }

/** What is on its way to another place. Something new is no block of the page yet. */
type Held = {
  node: TreeNode | null
  /** With all that goes with it. */
  whole: TreeNode | null
  /** What the press is about when nothing is moved. */
  pressed: TreeNode | null
  /** One of several that are selected, or in something that is: what is selected changes only when nothing is moved, and `how` says to what. */
  kept: boolean
  how?: Selecting
  /** With ⌥ the block stays and a copy of it goes, and a press without a pull is one on the site itself. */
  copies: boolean
  presses: boolean
  /** Why the block cannot be taken from its place. */
  why: string | null
  x: number
  y: number
  /** The very element that was pressed, and whether it is in the thing that was selected before. */
  on: Element | null
  again: boolean
  active: boolean
  /** A thing of a list goes to another place in it, and the block stays. A part of it takes it along only `over` others. */
  thing: Thing | null
  over: Thing | null
  /** Other lists that it may go to. */
  beside: Among[]
  /** What the code has once for all of them is in every line already: its own one, and the others. */
  lines: Element[]
  /** The thing that goes if it is let go now, and whether that is only for data to say. */
  goes: Thing | null
  stuck: boolean
  /** The pointer, while it is over the site. */
  at: Pointer | null
  fits: ReturnType<typeof judge>
  fitsCopy: ReturnType<typeof judge>
  /** Where it goes if it is let go now. */
  to: Drop | null
  gap: { to: Among; gap: number } | null
  waiting: boolean
  /** When it was let go, before it could go anywhere. */
  late?: number
  /** What is seen of it under the pointer. */
  ghost?: Ghost
  free?(): void
}

/** One of the places in the code that hold the same words, or the same picture. */
type Source = { title: string; note: string; file: string; write(): void }

const QUIET = "tasweer-quiet"
/** So much of the height of the site at most a box takes that is a thing on it. */
const GROUND = 0.9
/** How long a block that was let go at once waits for what the code says of it. */
const PATIENCE = 1500
/** So often a page that still waits for its app is looked at again. It takes about a minute, and any change on the page begins it anew. */
const TRIES = 20
/** So much of a text is said again in a request about it. */
const SAID = 40

/** Marks of git in the code tell nothing to whoever looks at the site, and what to do about them is said over the page. A page that stumbles because it was asked to has nothing wrong with it. */
const hush = (d: Document, { stuck }: Git) => {
  const complaint = complaintIn(d)
  if (complaint) complaint.el.style.display = stuck?.here || !complaint.message || (isPosed(d) && !complaint.built) ? "none" : ""
  return complaint
}

/** The background of a page, which is white when it has none. */
const paperOf = (d: Document) => [d.documentElement, d.body].map((el) => lookOf(el).backgroundColor).find((color) => !isClear(color)) ?? "#fff"
/** Something that the app has drawn itself. What it opens stands beside it. */
const appIn = (tree?: Tree | null) => tree?.roots[0]?.doms[0]

const outlineVariants = cva("pointer-events-none absolute", {
  variants: {
    tone: { plain: "border-mark outline-mark", component: "border-mark-component outline-mark-component", custom: "border-mark-custom outline-mark-custom" },
    kind: {
      hover: "border",
      // On the very edge: all of it inside would hide a part of the first and the last letter of words.
      selected: "outline-2 -outline-offset-1",
      // The other copies of what is selected: the same code, so they change with it.
      twin: "border opacity-60",
      scope: "border border-dashed border-mark-component",
      mark: "border-2 border-dashed border-mark-custom bg-mark-custom/10",
    },
  },
})
const labelVariants = cva("absolute left-0 rounded-sm px-1.5 text-xs whitespace-nowrap text-mark-foreground", {
  variants: {
    tone: { plain: "bg-mark", component: "bg-mark-component", custom: "bg-mark-custom" },
    inside: { true: "top-0.5", false: "bottom-full mb-1" },
  },
})
type Tone = NonNullable<VariantProps<typeof outlineVariants>["tone"]>
type OutlineKind = NonNullable<VariantProps<typeof outlineVariants>["kind"]>

/** A large project may take seconds to give a page, and up to a minute when its packages are put together for the first time. An empty sheet would look like a broken one. */
function Coming({ what }: { what: Wait }) {
  const [isLong, setLong] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-opacity delay-500 duration-200 starting:opacity-0">
      <Panel className="mx-6 flex-row items-center gap-2 py-2 pr-3.5 pl-3 text-sm shadow-lg">
        <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" />
        {!isApp ? "Страница загружается" : what === "builds" ? "Приложение собирается, это может занять минуту" : "Приложение запускается"}
        {isLong && what !== "builds" && ". В первый раз это может занять минуту"}
      </Panel>
    </div>
  )
}

function Outline({ kind, tone, label, inside, style }: { kind: OutlineKind; tone: Tone; label?: string; inside: boolean; style: React.CSSProperties }) {
  return (
    <div className={outlineVariants({ kind, tone })} style={style}>
      {label && <span className={labelVariants({ tone, inside })}>{label}</span>}
    </div>
  )
}

type Hole = { left: number; top: number; width: number; height: number; radius?: string }
/** Lies over all of the page but the copies of the component that is open. */
function Veil({ holes, paper }: { holes: Hole[]; paper: string }) {
  const id = React.useId()
  if (!holes.length) return null
  return (
    <svg aria-hidden data-veil="" className="pointer-events-none absolute inset-0 size-full opacity-70">
      <mask id={id}>
        <rect width="100%" height="100%" fill="white" />
        {holes.map(({ left, top, width, height, radius }, i) => (
          // A radius of 9999 px would round the longer sides more than the shorter ones here.
          <rect key={i} x={left} y={top} width={Math.max(0, width)} height={Math.max(0, height)} rx={Math.max(0, Math.min(Number.parseFloat(radius ?? "") || 0, width / 2, height / 2))} fill="black" />
        ))}
      </mask>
      <rect width="100%" height="100%" fill={paper} mask={`url(#${id})`} />
    </svg>
  )
}

/** The room that a note needs over what it is about. */
const NOTE = 28

const toneOf = (model: Model, id: string): Tone =>
  model.custom.some((c) => c.id === id) ? "custom" : isComponent(model, model.elements[id]) ? "component" : "plain"

export function DeviceFrame(props: Props) {
  const { device, path, model, entered, design, selected, copy, more, marks, pins, interactive, height, caption, scale } = props
  const zoom = useZoom(device.id)
  const pointed = usePointed()
  /** Pixels of the canvas in one pixel of the page. */
  const shown = scale * zoom.by
  const iframe = useRef<HTMLIFrameElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const [tree, setTree] = useState<Tree | null>(null)
  const [hover, setHover] = useState<TreeNode | null>(null)
  /** The part of it that is under the pointer, in a component that is open. */
  const [over, setOver] = useState<Piece | null>(null)
  /** Words or a picture under the pointer that no block of the project holds. */
  const [loose, setLoose] = useState<Element | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [editing, setEditing] = useState(false)
  /** A side, a gap or a corner of the selected element is in the hand. */
  const [pulling, setPulling] = useState(false)
  /** With ⌥ down the page tells how far the block under the pointer is from the selected one. */
  const [measuring, setMeasuring] = useState(false)
  /** The words under the pointer stand in several places of the code. */
  const [choice, setChoice] = useState<{ found: Source[]; rect: Rect; ask?: string; /** It has gone away, with an answer or without one. */ onEnd?(): void } | null>(null)
  const [overflow, setOverflow] = useState(false)
  /** The colour of the page goes under it too: any other would shine through at the round corners. */
  const [paper, setPaper] = useState("transparent")
  const [, redraw] = useState(0)
  const drag = useRef<Held | null>(null)

  /** Whether anything is drawn over the page that has to follow it. */
  const outlined = useRef(false)
  const read = useRef<Tree | null>(null)
  const typing = useRef(false)
  /** The keyboard is on its way back from the site. */
  const returning = useRef(false)
  const takeKeys = () => {
    const was = returning.current
    returning.current = true
    if (document.activeElement === iframe.current) iframe.current!.blur()
    window.focus()
    returning.current = was
  }
  /** A field of the site that has lost the keyboard and does not know it yet. */
  const left = useRef<HTMLElement | null>(null)
  const tellLeft = () => {
    const field = left.current
    left.current = null
    if (!field?.isConnected) return
    if (field === doc()!.activeElement) return field.blur()
    const { FocusEvent } = doc()!.defaultView as Window & typeof globalThis
    for (const type of ['blur', 'focusout']) field.dispatchEvent(new FocusEvent(type, { bubbles: type === 'focusout', composed: true }))
  }
  /** Words to write once the site is not in use any more. */
  const wished = useRef<Words | null>(null)

  /** The last error of the page. One that React has caught breaks a part of the page, any other only counts when nothing is left of it. */
  const fault = useRef<{ message: string; at: number; caught: boolean } | null>(null)

  /** Set while the frame loads an address we gave it: until then it still reports the old one. */
  const moving = useRef(false)

  /** The old page has gone and the new one has not come yet. */
  const [coming, setComing] = useState<Wait | null>('comes')

  const doc = () => iframe.current?.contentDocument ?? null
  /** The page that has come. One that a server sends in pieces says so before the last of them is there, and the browser says it once more. */
  const here = useRef<Document | null>(null)

  const onLoad = useCallback(() => {
    moving.current = false
    const d = doc()
    // The page of an app is there long before the app has something to show on it.
    const now = () => comingOf(mirrorOf(d))
    setComing(now())
    if (!d?.defaultView || here.current === d) return
    here.current = d
    d.defaultView.addEventListener('pagehide', () => setComing('comes'))
    fault.current = null
    left.current = null
    const health = (tree: Tree) => {
      const complaint = hush(d, latest.current.model.git)
      if (complaint?.el.shadowRoot) watcher.observe(complaint.el.shadowRoot, COMPLAINING)
      // A click puts it away, and the page is as empty as before.
      if (complaint?.message && !fault.current?.caught) fault.current = { message: complaint.message, at: performance.now(), caught: false }
      const { message = null, caught = false } = fault.current ?? {}
      const empty = !tree.roots.length && !tree.samples
      if (isPosed(d) && !complaint?.built) return latest.current.onHealth(!caught && (complaint?.message || empty) ? message : null, true)
      const mirror = mirrorOf(d)
      setComing(now())
      latest.current.onHealth(complaint?.message || mirror?.problem || (caught || empty ? message : null), false, mirror && { unbuilt: mirror.unbuilt, behind: mirror.behind, start: now() === 'comes' ? null : mirror.start })
    }
    const failed = (message: unknown, caught: boolean) => {
      fault.current = { message: String(message || 'неизвестная ошибка'), at: performance.now(), caught }
      refresh()
    }
    const measure = () => setOverflow(d.documentElement.scrollWidth > d.documentElement.clientWidth + 1)
    let queued = false
    let texts = false
    /** The page is not read again before this moment, however often it changes. */
    let rest = 0
    let waking = 0
    let patience = 100
    let tries = 0
    const refresh = () => {
      if (queued) return
      queued = true
      const run = () =>
        requestAnimationFrame(() => {
          queued = false
          if (doc() !== d) return
          const start = performance.now()
          const next = readTree(d, latest.current.model)
          const tree = read.current && sameTree(read.current, next) ? read.current : next
          read.current = tree
          setTree(tree)
          measure()
          setPaper(paperOf(d))
          latest.current.onReady(latest.current.device.id, d, tree, texts)
          health(tree)
          texts = false
          follow()
          const now = performance.now()
          rest = now + Math.max(200, (now - start) * 10)
          // An app that takes over a page of the server changes nothing on it, so nothing tells of that.
          clearTimeout(waking)
          // Blocks that the site has put on the page as ready markup stay unknown to its app for good.
          if (tries++ < TRIES && isAsleep(d, tree)) waking = window.setTimeout(refresh, (patience = Math.min(patience * 1.5, 5000)))
        })
      const wait = rest - performance.now()
      if (wait > 0) setTimeout(run, wait)
      else run()
    }
    let moved = false
    /** Only the outlines go after an element that has moved. */
    const follow = () => {
      if (moved || !outlined.current) return
      moved = true
      requestAnimationFrame(() => {
        moved = false
        redraw((n) => n + 1)
      })
    }
    // Animations write to "style" on every frame. That moves blocks, but never makes new ones.
    const changed = (records: MutationRecord[]) => {
      // While someone types, the page is not what it will be. The end of typing counts as a change.
      if (typing.current || records.every((r) => r.attributeName === 'style')) return follow()
      texts ||= records.some((r) => r.type === 'characterData' || r.type === 'childList')
      patience = 100
      tries = 0
      refresh()
    }
    const watcher = new MutationObserver(changed)
    watcher.observe(d, {
      // An island of Astro says by "ssr" that its component has not come to life yet.
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-tsv', 'style', 'ssr'],
    })
    d.addEventListener('scroll', follow, { capture: true, passive: true })
    d.addEventListener('transitionend', follow)
    // A picture takes its room only when it has come.
    d.addEventListener('load', follow, { capture: true })
    // Panels come and go beside the site, and it takes another width.
    d.defaultView.addEventListener('resize', () => {
      measure()
      follow()
    })
    // A page that focuses a field of its own would take the editor's shortcuts away. A window of the site that holds the keyboard would take it back at once, without end, so it comes a moment later.
    const keepKeys = () => void setTimeout(() => {
      const field = d.activeElement as HTMLElement | null
      if (latest.current.interactive || !field || field === d.body || field.isContentEditable) return
      takeKeys()
    })
    d.addEventListener('focusin', keepKeys)
    // The site goes first: a key that it uses is not a shortcut.
    for (const type of ['keydown', 'keyup'] as const) d.defaultView.addEventListener(type, (e) => latest.current.onKey(e, false))
    d.defaultView.addEventListener('keydown', (e) => latest.current.onKey(e, true), true)
    // While a menu or a list is open, it does not learn that someone has gone to the tools beside it: what they are about to change would close.
    for (const type of ['blur', 'focusout'] as const) {
      d.defaultView.addEventListener(type, (e) => {
        const field = e.target === d.defaultView ? null : (e.target as HTMLElement)
        if (!returning.current || typing.current || (field?.ariaExpanded !== 'true' && !hasMenu(d, appIn(read.current)))) return
        e.stopImmediatePropagation()
        left.current = field ?? left.current
      }, true)
    }
    d.defaultView.addEventListener('wheel', (e) => wheels.current.onSiteWheel(e), { passive: false })
    d.addEventListener('pointerdown', () => latest.current.onTouch(), { capture: true })
    // The site stays in its frame: a link to another one would open it here, or in place of the whole editor.
    d.defaultView.addEventListener('click', (e) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]')
      // One with a window of its own opens it by itself.
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !/^(_self|_parent|_top)?$/i.test(a.target)) return
      const own = a.origin === location.origin
      if (own ? !/^_(parent|top)$/i.test(a.target) : !a.protocol.startsWith('http')) return
      e.preventDefault()
      own ? d.defaultView!.location.assign(a.href) : window.open(a.href, '_blank', 'noopener')
    })
    d.addEventListener('dblclick', ({ clientX: x, clientY: y }) => {
      const said = latest.current.interactive && wordsAt(d, x, y)
      if (said && said.nodeType === 3 && isOn(said, x, y)) latest.current.onWish(() => (wished.current = said))
    })
    hear(d.defaultView, (e) => latest.current.onHanded(e))
    d.defaultView.addEventListener('error', (e) => failed(e.error?.message ?? e.message, false))
    // React tells of the errors that a boundary has caught only here.
    const { console: log } = d.defaultView as unknown as { console: Console }
    const { error } = log
    log.error = (...said: unknown[]) => {
      if (said.some((part) => typeof part === 'string' && part.includes('The above error occurred in')) && !said.some((part) => String(part).includes(GUARD))) failed((said.find((part) => (part as Error | null)?.message) as Error | undefined)?.message, true)
      error.apply(log, said)
    }
    const heard = () => {
      if (faultIn(d) !== undefined) return failed(faultIn(d), true)
      // The part that was broken is made anew.
      fault.current = null
      refresh()
    }
    d.defaultView.addEventListener(FAULT, heard)
    if (faultIn(d) !== undefined) heard()
    keepKeys()
    d.fonts.ready.then(refresh)
    refresh()
  }, [])

  // Git may be asked only after the page has stumbled.
  useEffect(() => {
    if (iframe.current?.contentDocument) hush(iframe.current.contentDocument, model.git)
  }, [model.git.stuck])
  // Another set of edits is another page. The error may have come a moment before the news of what has caused it.
  useEffect(() => {
    if (!fault.current || performance.now() - fault.current.at < 1500) return
    fault.current = null
    latest.current.onHealth(null, false)
  }, [model.edits, path])

  // Follow links clicked in "use the site" mode, so both frames stay on one page.
  useEffect(() => {
    const timer = setInterval(() => {
      const now = addressIn(iframe.current!)
      if (!moving.current && now && now !== pageOf(latest.current.path)) latest.current.onNavigate(now)
    }, 400)
    return () => clearInterval(timer)
  }, [])
  useReturn(iframe, () => latest.current.path)
  /** The frame is made with this address. It learns the later ones here, unless the site has gone there by itself: a new "src" would load the page once more. */
  const [first] = useState(path)
  const given = useRef(path)
  useEffect(() => {
    if (given.current === path) return
    given.current = path
    const now = addressIn(iframe.current!)
    if (now === path) return
    // An app of Flutter goes to its pages by itself, and would be loaded anew from the beginning.
    const app = mirrorOf(doc())
    if (app) return app.go(path)
    // Another place on the same page loads nothing.
    moving.current = now !== pageOf(path)
    iframe.current!.contentWindow!.location.replace(path)
  }, [path])

  // Disabled controls ignore the pointer, and so does the whole page beside a menu that is open; while editing they must still be selectable.
  useLayoutEffect(() => {
    const d = doc()
    if (!d) return
    const present = d.getElementById(QUIET)
    if (interactive) return present?.remove()
    // Adding it again on every change would itself be a change, and loop.
    if (present) return
    const style = d.createElement('style')
    style.id = QUIET
    style.textContent = 'body,:disabled,[aria-disabled=true],[data-disabled]{pointer-events:auto!important}'
    d.head?.append(style)
  }, [interactive, tree])

  // A press on the tools takes the keyboard from the site right after it, before anything else happens.
  useEffect(() => {
    const onPress = () => {
      returning.current = true
      setTimeout(() => (returning.current = false))
    }
    window.addEventListener('mousedown', onPress, true)
    return () => window.removeEventListener('mousedown', onPress, true)
  }, [])

  // The keyboard comes back from the site together with the tools. What was carried stays where it was.
  useEffect(() => {
    if (interactive) {
      // The site goes on from where it was left.
      if (left.current?.isConnected) left.current.focus({ preventScroll: true })
      left.current = null
      return letGo()
    }
    takeKeys()
    const [place] = wished.current ? rangeOf(wished.current).getClientRects() : []
    wished.current = null
    if (!place) return
    const at = { x: place.left + place.width / 2, y: place.top + place.height / 2 }
    pick(aimedAt(nodeOn(at)))
    dive(at)
  }, [interactive])

  /** The copy of the selected element that is worked on, or nothing while it is not on the page. */
  const copies = tree?.byId.get(selected ?? '') ?? []
  const chosen = copies.length ? [copies[copy] ?? copies[0]] : []

  // Show the selection in the other frame too, if it is scrolled out of sight there. A new block gets to the page a little later than it is selected.
  useEffect(() => {
    const d = doc()
    const rect = rectOf(chosen)
    const isAway = rect && (rect.bottom < 0 || rect.top > d!.documentElement.clientHeight || !partOf(chosen))
    if (isAway) chosen[0].doms[0].scrollIntoView({ block: 'center' })
    const now = rectOf(chosen)
    if (now) showIn(device.id, atScale(now))
  }, [selected, copy, chosen.length > 0])

  /** At usual size, as the closer look counts it. */
  const atScale = (r: Rect): Rect => ({ left: r.left * scale, top: r.top * scale, right: r.right * scale, bottom: r.bottom * scale })
  useLayoutEffect(() =>
    keepFrame(device.id, {
      width: device.width * scale,
      height,
      target() {
        const rect = rectOf(chosen)
        return rect && atScale(rect)
      },
    })
  )
  useEffect(() => () => dropFrame(device.id), [device.id])

  const point = (e: Pointer) => {
    const box = overlay.current!.getBoundingClientRect()
    return { x: (e.clientX - box.left - zoom.x) / shown, y: (e.clientY - box.top - zoom.y) / shown }
  }
  const nodeAt = (e: Pointer) => nodeOn(point(e))
  const nodeOn = ({ x, y }: { x: number; y: number }) => nodeOf(doc() && seenAt(doc()!, x, y))
  const nodeOf = (dom: Node | null) => blockOf(tree ?? undefined, dom)
  /** A theme from a package may make the whole page. The words and the pictures in it can still be those of an article of the project. */
  const looseAt = (at: { x: number; y: number }): Element | null => {
    const d = doc()
    if (!d || nodeOn(at)) return null
    const picture = pictureAt(d, at.x, at.y)
    const words = wordsAt(d, at.x, at.y)
    return picture && isImage(picture) ? picture : words?.nodeType === 3 && isOn(words, at.x, at.y) ? words.parentElement : null
  }

  const isTaken = (node: TreeNode | null | undefined) => Boolean(tree && node && design.holds(tree, node))
  const inside = props.way && isTaken(chosen[0]) ? (pieceBy(props.way, groundIn(model, tree!, chosen[0], design.open)) ?? null) : null
  /** The part of the selected element that is meant. A block that has just been put there is selected before the page has it. */
  /** The thing whose name has been pressed: then all of it is meant. */
  const named = props.thing?.outer ? props.thing : null
  const seen = inside?.[0] ?? ((props.thing?.inner || named) && chosen.length ? itemOf(props.thing) : null)
  // The heading of a column stands for all of it on the page, and only for itself in the component that the table is.
  const part = seen?.ownerDocument === doc() ? seenPart((inside ? areaOf : rectOfThing)(seen!), openingAt(seen!)) : null

  const draws = (svg: Element) => canReplace(model, tree!, svg, entered)
  /** The lines of a drawing are not picked one by one: it is the whole that is meant. In a large one they are, once one of them is picked already. */
  const wholeDrawing = (hit: TreeNode | null) => {
    const svg = hit?.doms[0] && drawingAround(hit.doms[0])
    if (!svg || svg === hit.doms[0]) return hit
    const isInside = chosen[0]?.doms.some((dom) => dom !== svg && svg.contains(dom))
    return ((iconIn([svg]) || (!isInside && draws(svg))) && nodeOf(svg)) || hit
  }
  const aimedAt = (hit: TreeNode | null) => {
    const own = design.isOpen ? ownAt(model, hit, design.open) : null
    // What lies beside all that is open is a part of the page like any other.
    const isApart = design.mark || (design.isOpen && standsOut(model, hit, design.open))
    return lineOf(model, own ?? meant(model, tree!, wholeDrawing(hit), isApart ? null : entered, chosen[0]), hit, own !== null)
  }
  /** What a press there would select. */
  const under = (e: Pointer & Pick<MouseEvent, "metaKey" | "ctrlKey">) => {
    const hit = nodeAt(e)
    if (!isDeep(e) || (design.isOpen && ownAt(model, hit, design.open))) return aimedAt(hit)
    // Only in a drawing that is picked already a press goes on to its lines.
    const drawing = wholeDrawing(hit)
    return drawing && !chosen.includes(drawing) ? drawing : hit
  }

  /** The part of a block that something of it on the page is. With `deep` it is the smallest one. */
  const pieceOn = (node: TreeNode | null, dom: Element | null | undefined, deep = false) => (node && dom && isTaken(node) ? pieceAt(dom, groundIn(model, tree!, node, design.open), deep) : [])
  /** The same as the way to it. Undefined where a press is about the block of the code itself. */
  const wayTo = (node: TreeNode | null, dom: Element | null | undefined, deep = false) => {
    if (!node || !design.isOpen) return undefined
    if (!isTaken(node)) return !design.mark && !standsOut(model, node, design.open) && model.elements[node.id]?.component === entered && entered !== null ? null : undefined
    const piece = pieceOn(node, dom, deep)
    return (piece.length > 0 && pathTo(piece, groundIn(model, tree!, node, design.open))) || [0]
  }

  /** Where the pointer is over the site, and where in the window it was pressed last. */
  const pointer = useRef<Pointer | null>(null)
  const pressed = useRef<{ x: number; y: number } | null>(null)
  /** Over something that the selected block is pulled by. There ⌥ has another meaning. */
  const onGrip = useRef(false)
  // What a press would select is another thing from the moment the key is down, and the pointer does not have to move for that.
  const onKey = (e: KeyboardEvent) => {
    if (interactive) return
    setMeasuring(e.altKey && !onGrip.current && !drag.current)
    if (drag.current?.active && e.key === "Alt") {
      e.preventDefault()
      turn(e.altKey)
    }
    if (pointer.current && !drag.current && /^(Meta|Control)/.test(e.code)) lookAt({ clientX: pointer.current.clientX, clientY: pointer.current.clientY, metaKey: e.metaKey, ctrlKey: e.ctrlKey })
  }
  const lookAt = (e: Pointer & Pick<MouseEvent, "metaKey" | "ctrlKey">) => {
    const node = under(e)
    const { x, y } = point(e)
    setHover(node)
    const piece = isTaken(node) ? pieceOn(node, seenAt(doc()!, x, y), isDeep(e)) : []
    setOver((was) => (was?.[0] === piece[0] ? was : piece.length ? piece : null))
  }
  // The key may come up in another window.
  useWindow({ keydown: onKey, keyup: onKey, blur: () => setMeasuring(false) })

  const isPicked = (id: string) => id === selected || more.includes(id)
  /** The button or the row that is selected already, for a press on its words. */
  const pickedAround = (node: TreeNode | null) => {
    const held = node && pulledBy(model, node)
    return held !== node && isPicked(held!.id) ? held : null
  }
  /** The box that is selected, for a press on what is in it: it goes by any of its parts, as long as it is seen as one thing. What fills the site is only the ground of what is there. */
  const boxAround = (node: TreeNode) => {
    const box = more.length ? undefined : chainOf(node.parent).find((n) => n.id === selected)
    const [dom] = box?.doms ?? []
    if (!dom || !hasFrame(lookOf(dom)) || dom.clientHeight > doc()!.documentElement.clientHeight * GROUND) return null
    return whyFixed([model.elements[wholeOf(model, tree!, box!.id, homeOf(model, box!.id, entered))]]) ? null : box!
  }
  const pick = (node: TreeNode | null, { deep, ...options }: Selecting = {}) => props.onSelect(node?.id ?? null, { copy: node ? tree!.byId.get(node.id)!.indexOf(node) : 0, way: wayTo(node, options.at ?? node?.doms[0], deep), ...options })

  /** The site is used without leaving the mode: a window opens, and what is in it can be edited. */
  const press = (at: { x: number; y: number }) => {
    setHover(null)
    props.onSelect(null, { stay: true })
    pressAt(doc()!, at)
  }

  /** Leaves what is carried where the pointer is. */
  const putDown = (e: React.PointerEvent) => {
    drag.current!.at = e.nativeEvent
    aim()
    const { to } = drag.current!
    if (to?.place) props.onPut(to.place)
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (isRight(e)) return
    setChoice(null)
    // Words that are selected in the chat would be what ⌘C is about.
    getSelection()?.removeAllRanges()
    if (props.carried) return e.altKey ? press(point(e)) : putDown(e)
    const node = under(e)
    pressed.current = { x: e.clientX, y: e.clientY }
    const at = point(e)
    const on = seenAt(doc()!, at.x, at.y)
    if (!e.altKey) void leaveOpen(doc()!, at, on, appIn(tree), left.current).then((isBeside) => isBeside && tellLeft())
    if (e.shiftKey) return void (node && pick(pickedAround(node) ?? node, { add: true }))
    // Several blocks stay together until it is clear that they are not being moved, and so does a button that is taken by its words.
    const several = Boolean(node && more.length && isPicked(node.id))
    const box = node && boxAround(node)
    const kept = several || Boolean(pickedAround(node) || box)
    const how = { at: on, deep: isDeep(e) }
    if (!kept && !e.altKey) pick(node, how)
    // The parts of a component stay where its code has them.
    if (node && (box || wayTo(node, on) === undefined)) {
      // The words of a second line, say, go by themselves once they are selected.
      const taken = box ?? (several || node.id === selected ? node : pulledBy(model, node))
      drag.current = { ...hold(taken), pressed: node, kept, ...((box || e.altKey) && { how }), copies: e.altKey, presses: e.altKey, ...at, on, again: Boolean(part && node.id === selected && at.x > part.left && at.x < part.right && at.y > part.top && at.y < part.bottom) }
      overlay.current!.setPointerCapture(e.pointerId)
    } else if (e.altKey) press(at)
  }
  const hold = (node: TreeNode | null): Held => ({ node, whole: node, pressed: node, kept: false, x: 0, y: 0, on: null, again: false, active: !node, thing: null, over: null, beside: [], lines: [], goes: null, stuck: false, at: null, fits: judge((place) => latest.current.onTry(node?.id ?? null, place)), fitsCopy: judge((place) => latest.current.onTry(node?.id ?? null, place, true)), copies: false, presses: false, why: null, to: null, gap: null, waiting: false })
  // What has no place yet goes with the pointer, and no button is held down.
  useEffect(() => {
    if (!props.carried) return
    setHover(null)
    drag.current = hold(null)
    drag.current.free = carry(() => roll.current(), () => latest.current.onPut(null))
    return letGo
  }, [props.carried])
  const onPointerLeave = () => {
    pointer.current = null
    setHover(null)
    setLoose(null)
    if (!props.carried) return
    drag.current!.at = null
    setDrop(null)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    pointer.current = e.nativeEvent
    onGrip.current = Boolean((e.target as Element).closest("[data-grip], [data-grips]"))
    setMeasuring(e.altKey && !onGrip.current && !d)
    setLoose(d || onGrip.current ? null : looseAt(point(e)))
    // What is pulled lies over the page, and nothing under it is meant.
    if (!d) return onGrip.current ? setHover(null) : lookAt(e)
    if (d.late) return
    if (d.active || (isPulled(d, e) && start(d, e))) go(d, e)
  }
  const isPulled = (d: Held, e: Pointer) => Math.hypot(point(e).x - d.x, point(e).y - d.y) * shown >= 5
  const go = (d: Held, e: React.PointerEvent) => {
    d.at = e.nativeEvent
    turn(e.altKey)
  }
  /** Takes the block from its place, as soon as it is known what list it is of. Returns whether it is on its way. */
  const start = (d: Held, e: React.PointerEvent) => {
    // With ⌥ it is selected only now, when it is no press on the site.
    if (d.presses) {
      d.presses = false
      if (!d.kept) flushSync(() => pick(d.pressed, d.how))
      return false
    }
    if (props.isAsking()) return false
    // A column is taken by its head, and by its cells only when it is selected already: they are what the whole table is taken by.
    const { thing } = props
    const item = itemOf(thing)
    const goes = item && thing!.list.ordered && !d.kept && (d.again || item.contains(d.on)) ? thing : null
    const whole = wholeOf(model, tree!, d.node!.id, homeOf(model, d.node!.id, entered))
    const why = whyFixed([model.elements[whole]])
    if (why && !goes && !e.altKey) {
      drag.current = null
      props.onLocked(why, ASK.move)
      return false
    }
    d.why = why
    d.thing = why || goes?.own ? goes : null
    d.over = goes
    if (goes) void props.onThing.beside().then((beside) => void (d.beside = beside))
    d.lines = d.kept ? [] : linesOf(d.node!).flatMap((n) => n.doms[0] ?? [])
    d.whole = chainOf(d.node).find((n) => n.id === whole)!
    d.active = true
    const together = more.length && isPicked(d.node!.id) ? [selected!, ...more].flatMap((id) => tree!.byId.get(id)?.[0].doms ?? []) : d.whole.doms
    const lifted = [(d.thing && itemOf(d.thing)) || together].flat()
    if (lifted.length) d.ghost = lift(lifted, d)
    d.free = carry(() => roll.current(), letGo)
    return true
  }
  /** Between moving the block and leaving a copy of it somewhere, at any moment on the way. */
  const turn = (copies: boolean) => {
    const d = drag.current!
    d.copies = copies && Boolean(d.node)
    d.ghost?.stay(d.copies)
    if (overlay.current) overlay.current.style.cursor = d.copies ? "copy" : ""
    if (d.at) aim()
  }
  /** Where a block can go from there. Something new has no home yet: it finds one where the pointer is. */
  const dropsAt = (at: { x: number; y: number }, whole: TreeNode | null = null) => {
    const over = nodeOn(at)
    const near = whole ?? aimedAt(over)
    return findDropsFrom(model, tree!, entered, near ? homeOf(model, near.id, entered) : entered, whole, over, at.x, at.y, props.carried)
  }
  const aim = () => {
    const d = drag.current!
    const at = point(d.at!)
    d.ghost?.go(at.x, at.y)
    const isOver = d.over && (isAtOthers([itemOf(d.over)!, ...d.over.items], at) || d.beside.some(({ items }) => isAt(items, at)))
    d.goes = d.thing ?? (isOver ? d.over : null)
    d.stuck = !d.goes && !d.copies && d.lines.length > 0 && isAtOthers(d.lines, at)
    if (d.goes || d.stuck) {
      const found = d.goes && gapAmong([d.goes, ...d.beside], at)
      d.gap = found
      d.to = null
      return setDrop(found && { line: found.line, place: null, into: false })
    }
    const found = dropsAt(at, d.whole)
    const next = (d.copies ? d.fitsCopy : d.fits)(found)
    d.waiting = next === undefined
    // One that takes nothing is not shown, but whoever lets go there hears why.
    d.to = next ?? found[0] ?? null
    if (next !== undefined) setDrop(next)
  }
  /** A block goes also to a place that is out of sight: at the ends of the site the page moves by itself. */
  const roll = useRef(() => {})
  roll.current = () => {
    const { node, at, waiting } = drag.current!
    if (!at) return
    const { top, bottom } = overlay.current!.getBoundingClientRect()
    // Something new comes from the edge of the site.
    const by = node && pullOf(at.clientY, top, bottom)
    const near = (y: number) => point({ clientX: at.clientX, clientY: y })
    // A bar at that end does not move, but the page behind it does.
    if ((by && scrollAt(near(Math.max(top + 1, Math.min(bottom - 1, at.clientY))), 0, by / shown, near((top + bottom) / 2))) || waiting) aim()
  }
  useEffect(() => () => drag.current?.free?.(), [])
  /** Ends the dragging. What has been carried is where it was. */
  const letGo = () => {
    drag.current?.free?.()
    drag.current?.ghost?.leave()
    drag.current = null
    if (overlay.current) overlay.current.style.cursor = ""
    setDrop(null)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (d && !d.node && props.pulled) return putDown(e)
    if (!d?.node) return
    if (!d.active && !d.presses && isPulled(d, e)) {
      // Whoever is quick lets go before it is known what list the block is of.
      d.late ??= Date.now()
      if (props.isAsking() && Date.now() - d.late < PATIENCE) return void requestAnimationFrame(() => drag.current === d && finish.current(e))
      if (start(d, e)) go(d, e)
      if (!drag.current) return
    }
    // A copy that is let go where the block itself stands comes right after it.
    const place = d.to?.place ?? (d.copies && d.to?.own ? { after: d.whole!.id } : null)
    if (d.active && place && d.copies) props.onCopy(d.node.id, place)
    else if (d.active && place && d.why) props.onLocked(d.why, ASK.move)
    else if (d.active && place) props.onStage({ type: 'move', id: d.node.id, place, name: labelOf(model, d.node.id) })
    if (d.active && d.stuck) props.onLocked(FROM_DATA, ASK.move)
    if (d.active && d.goes) {
      const { index } = d.goes
      const isOwn = d.gap?.to === d.goes
      const to = d.gap && placeAt(d.gap.to.list, isOwn && !d.copies ? index : null, d.gap.gap)
      const name = nameOfThing(d.goes, index)
      const { items, list } = d.goes
      const isStranger = items.some((item, i) => list.items[i] < 0 && isAt([item], point(e)))
      if (to === null) props.onLocked(isStranger ? `${name} и это место стоят в коде в разных списках. Перенести сюда может Claude` : `${name} встаёт только рядом с такими же. В другое место его перенесёт Claude`, ASK.move)
      else if (!isOwn || to !== index || d.copies) {
        if (!d.goes.own) props.onThing.take()
        props.onThing[d.copies ? "copy" : "move"](index, to, isOwn ? undefined : d.gap!.to)
      }
    }
    if (d.presses && !d.active) press(d)
    else if (d.kept && !d.active) pick(d.pressed, d.how)
    letGo()
  }

  const finish = useRef(onPointerUp)
  finish.current = onPointerUp

  /** The words that the menu was opened on, if they can be changed, the place, if something can be pressed there, and the picture. */
  const [words, setWords] = useState<{ said: Words; hit: TreeNode | null } | null>(null)
  const [button, setButton] = useState<{ x: number; y: number } | null>(null)
  const [photo, setPhoto] = useState<Spot | null>(null)
  const cut = useCut(photo?.dom, model)
  const [icon, setIcon] = useState<Element | null>(null)
  const onContextMenu = (e: React.MouseEvent) => {
    setChoice(null)
    const hit = nodeAt(e)
    const aimed = aimedAt(hit)
    const node = pickedAround(aimed) ?? aimed
    const { x, y } = point(e)
    if (!node || !isPicked(node.id) || more.length === 0) pick(node, { at: seenAt(doc()!, x, y) })
    const said = wordsAt(doc()!, x, y)
    const found = said && isOn(said, x, y) ? said : node && more.length === 0 ? ownText(node) : null
    setWords(found && (hit || looseAt({ x, y })) ? { said: found, hit: nodeOf(found) ?? hit } : null)
    const icon = iconAt({ x, y })
    const picture = pictureAt(doc()!, x, y, draws, true)
    setPhoto(picture && picture !== icon ? spotOf(picture, tree!) : null)
    setIcon(icon)
    setButton(isPressable(doc()!.elementFromPoint(x, y)) ? { x, y } : null)
  }
  const ownText = ({ doms }: TreeNode) => {
    const wordsIn = (dom: Element): Text | null => {
      const nodes = [...dom.childNodes]
      const said = nodes.find((n) => n.nodeType === 3 && n.nodeValue!.trim())
      return (said as Text | undefined) ?? (nodes.length === 1 && nodes[0].nodeType === 1 && isUnnamed(nodes[0] as Element) ? wordsIn(nodes[0] as Element) : null)
    }
    return doms.map(wordsIn).find(Boolean) ?? null
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    if (!e.shiftKey && !e.altKey) dive(point(e))
  }
  /** The icon at a point, when the project has a set to take another one from. */
  const iconAt = ({ x, y }: { x: number; y: number }) => {
    const svg = model.icons.length ? seenAt(doc()!, x, y)?.closest("svg") : null
    return svg ? iconIn([svg]) : null
  }
  /** What a double click is for: to write the words at a point, to take another picture or icon, or to open the component there. */
  const dive = ({ x, y }: { x: number; y: number }) => {
    const hit = nodeOn({ x, y })
    const picked = aimedAt(hit)
    if (!picked) {
      const dom = looseAt({ x, y })
      const spot = dom && tree && isImage(dom) ? spotOf(dom, tree) : null
      return spot ? props.onSwap(spot) : void (dom && editWords(wordsAt(doc()!, x, y)!, null))
    }
    const icon = iconAt({ x, y })
    if (icon) return props.onIcon(icon, tree!)
    const picture = pictureAt(doc()!, x, y, draws)
    const words = wordsAt(doc()!, x, y)
    const isAimed = words && isOn(words, x, y)
    // The words of a drawing are words of the page too.
    const spot = picture && !(isAimed && isDrawing(picture) && picture.contains(words)) ? spotOf(picture, tree!) : null
    const said = spot ? null : words
    // Something see-through may lie over the words, and then the press has got to another block.
    const from = isAimed ? nodeOf(said) : hit
    if (said && editText(said, from)) return
    const { component } = model.elements[picked.id]
    const own = component ? model.components[component] : null
    const part = partAt(model, picked, hit)
    const at = seenAt(doc()!, x, y)
    const isInside = wayTo(picked, at) !== undefined
    // The look of the design system, and of what a library has made, is one for the whole site: they are opened for that. The parts of any other component are worked with right away.
    const isOpened = !isInside && (own ? own.kind !== 'single' && (!part || isStaged(model, own.key)) : isMade(model, tree!, picked, design.written))
    const open = isOpened ? () => props.onSelect(picked.id, { open: true, part, at }) : null
    const deeper = () => (open ? open() : isInside ? pick(picked, { at, deep: true }) : part && pick(part))
    if (spot) {
      pick(holderOf(model, tree!, spot.dom, entered))
      return props.onSwap(spot, open)
    }
    // Words under the pointer are what a double click is about, and so is the whole of what holds only them, like a cell of a table.
    // It goes into the component where there are none, or none to change.
    if (said && (isAimed || said.parentElement === doc()!.elementFromPoint(x, y) || (!open && !part && !isInside && hit?.doms.some((dom) => dom.contains(said))))) return void editWords(said, from, open || isInside ? deeper : null, part)
    deeper()
  }

  /** The keyboard stays with the page until the words are ready. */
  const type = (said: Words, parts: Part[], onSave: (next: string) => void) => {
    setChoice(null)
    setEditing(true)
    typing.current = true
    typeOver(said, parts, (next, press) => {
      typing.current = false
      setEditing(false)
      // Otherwise the keyboard stays with the site, and ⌘Z right after typing does nothing.
      takeKeys()
      if (next !== null) onSave(next)
      if (press) pick(aimedAt(nodeOn(press)))
    })
  }

  /** The blocks that words come through on their way to the page, the nearest first. */
  const wayOf = (said: Words, hit: TreeNode | null) => [...sentFrom(said), ...chainOf(hit).map((n) => n.id)]

  /** Words that the markup itself holds, that of a closed component too: like its phrases, they change right where they are read. */
  const editText = (said: Words, hit: TreeNode | null) => {
    const value = saidBy(said)
    for (const id of wayOf(said, hit)) {
      const el = model.elements[id]
      const text = said.nodeType === 3 && el?.texts.find((t) => line(t.value) === value)
      if (!text && (said.nodeType === 3 || el?.props.placeholder !== value)) continue
      type(said, [value], (next) => latest.current.onStage(text ? { type: 'text', id, index: text.index, value: next } : { type: 'prop', id, name: 'placeholder', value: next }))
      return true
    }
    return false
  }

  // A new block is called something only until the person has given it words.
  useEffect(() => {
    const node = props.writing && tree?.byId.get(props.writing)?.find(({ doms }) => doms.length)
    if (!node) return
    props.onWriting()
    const [first] = model.elements[node.id].texts
    const said = first && [...textsOf(node)].find((text) => saidBy(text) === line(first.value))
    if (said) editText(said, node)
  }, [props.writing, tree])

  /** Words that the code keeps apart from the markup: a phrase of a translation file, or a string of a list. */
  const editWords = async (said: Words, hit: TreeNode | null, open: (() => void) | null = null, part: TreeNode | null = null) => {
    const value = saidBy(said)
    const chain = wayOf(said, hit).flatMap((id) => model.elements[id] ?? [])
    // Closed components, and the block that hands the words to them.
    const near = chain.slice(0, chain.findIndex((el) => isOpen(model, el.owner, null)) + 1)
    const asked = { text: value, keys: near.flatMap((el) => el.phrases), files: [...new Set(chain.map((el) => el.file))], page: wordsOn(said.ownerDocument), prose: isProse(model, tree!, said), ...besides(said) }
    const { activeElement } = document
    const { locale, phrases, literals, joined } = await findWords(asked).catch(() => ({ locale: null, phrases: [], literals: [], joined: false }))
    // By now the person may be busy with something else, and the keyboard is theirs.
    if (!said.isConnected || latest.current.interactive || latest.current.selected !== selected || document.activeElement !== activeElement) return
    const stage = (edit: EditInput) => latest.current.onStage(edit)
    const found: Source[] = []
    for (const p of phrases) {
      const saying = (isTurned: boolean) => Object.keys(p.values).filter((l) => partsOf(p.values[l], value, isTurned))
      // The code may put the words into large letters on their way to the page.
      const isTurned = !saying(false).length
      const own = saying(isTurned)
      if (!own.length) continue
      // A phrase that this language does not have yet was borrowed from another one.
      const to = locale && p.at[locale] && (own.includes(locale) || !p.values[locale]) ? locale : own[0]
      found.push({
        title: 'Фраза из переводов',
        note: p.key,
        file: p.at[to].file,
        write: () => type(said, partsOf(p.values[own.includes(to) ? to : own[0]], value, isTurned)!, (next) => stage({ type: 'locale', ...p.at[to], locale: to, value: next, ids: near.map((el) => el.id) })),
      })
    }
    for (const at of literals)
      found.push({
        title: at.name ? propName(at.name) : /\.(md|mdx|markdown)$/i.test(at.file) ? 'Текст страницы' : 'Текст в коде',
        note: `${at.file.split('/').at(-1)}, строка ${at.line}`,
        file: at.file,
        write: () => type(said, [at.was ?? value], (next) => stage({ type: 'literal', file: at.file, index: at.index, was: at.was ?? value, value: next, id: near.at(-1)?.id })),
      })
    if (found.length === 1) return found[0].write()
    if (found.length) return setChoice({ found, rect: rangeOf(said).getBoundingClientRect() })
    const parts = joined && near.find((el) => el.phrases.length && el.dynamicText)
    if (parts) return props.onFields(parts.id, 'Этот текст собирается из частей, все они в панели справа')
    // What the words look like can be changed all the same.
    open ? open() : part && pick(part)
    props.onLocked('Этих слов нет в коде: они приходят из данных. А их вид меняется как обычно.', `${ASK.text} «${value.length > SAID ? `${value.slice(0, SAID).trimEnd()}…` : value}»: `)
  }

  // The question goes away together with the selection it was about.
  useEffect(() => setChoice(null), [selected, interactive, path])
  // The same about a picture comes from outside, where it may have been asked for in other ways, and has to hear when nobody answers.
  useEffect(() => {
    const { question } = props
    if (!question) return
    const found = question.places.map(({ file, line, name, about }, i) => ({
      title: about ?? (name ? propName(name) : 'Картинка в коде'),
      note: `${file.split('/').at(-1)}, строка ${line}`,
      file,
      write: () => (question.answer(i), setChoice(null)),
    }))
    setChoice({ found, rect: seenOf(question.over.dom), ask: 'Эта картинка есть в коде в нескольких местах. Какую заменить?', onEnd: () => question.answer(null) })
  }, [props.question])
  useEffect(() => () => choice?.onEnd?.(), [choice])

  const wheel = useRef({ x: 0, y: 0, waiting: false })
  const onWheel = (e: WheelEvent) => {
    setChoice(null)
    const box = overlay.current!.getBoundingClientRect()
    const own = { x: e.clientX - box.left, y: e.clientY - box.top }
    const { dx, dy } = onZoomWheel(device.id, e, own)
    if (!dx && !dy) return
    const sum = wheel.current
    sum.x += dx / shown
    sum.y += dy / shown
    if (sum.waiting) return
    sum.waiting = true
    // A trackpad sends several of these in one frame.
    requestAnimationFrame(() => {
      scrollAt({ x: (own.x - zoom.x) / shown, y: (own.y - zoom.y) / shown }, sum.x, sum.y)
      wheel.current = { x: 0, y: 0, waiting: false }
      if (drag.current?.active && drag.current.at) aim()
    })
  }
  /** While the site is in use it gets the wheel itself, after what the closer look has taken. */
  const onSiteWheel = (e: WheelEvent) => {
    if (e.defaultPrevented) return
    const { dx, dy } = onZoomWheel(device.id, e, { x: e.clientX * shown + zoom.x, y: e.clientY * shown + zoom.y })
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) e.preventDefault()
  }
  const wheels = useRef({ onWheel, onSiteWheel })
  wheels.current = { onWheel, onSiteWheel }
  // React listens without the right to stop the browser's own zoom.
  useEffect(() => {
    const at = overlay.current
    const listener = (e: WheelEvent) => wheels.current.onWheel(e)
    at?.addEventListener('wheel', listener, { passive: false })
    return () => at?.removeEventListener('wheel', listener)
  }, [interactive])
  /** Scrolls what is under a point, or where nothing there can be scrolled, what is at another one. */
  const scrollAt = (at: { x: number; y: number }, dx: number, dy: number, behind = at) => {
    const win = doc()?.defaultView
    if (!win) return
    const isLong = (box: Element) => box.scrollHeight > box.clientHeight
    const boxAt = ({ x, y }: { x: number; y: number }) => {
      let dom = doc()!.elementFromPoint(x, y)
      while (dom && dom !== doc()!.documentElement && !(/(auto|scroll)/.test(win.getComputedStyle(dom).overflowY) && isLong(dom))) dom = dom.parentElement
      return dom ?? doc()!.scrollingElement!
    }
    const there = boxAt(at)
    const box = isLong(there) ? there : boxAt(behind)
    const was = box.scrollTop + box.scrollLeft
    box.scrollBy({ left: dx, top: dy, behavior: 'instant' })
    return box.scrollTop + box.scrollLeft !== was
  }

  const onCanvas = (r: Rect): Rect => ({ left: r.left * shown + zoom.x, top: r.top * shown + zoom.y, right: r.right * shown + zoom.x, bottom: r.bottom * shown + zoom.y })
  /** Its place is in the frame of the site, and not on this page. */
  const goal = drop?.place && !entered ? tree?.byId.get(addressOf(drop.place))?.[0] : null
  const spread = useMemo(() => (goal ? spreadSaid(model, tree!, goal) : null), [goal, tree, model])
  useEffect(() => props.onWide(props.carried ? spread : null), [spread, props.carried])
  const place = (r: Rect) => {
    const { left, top, right, bottom } = onCanvas(r)
    return { left, top, width: right - left, height: bottom - top }
  }
  /** A square frame would hide how round the block is. */
  const roundOf = (dom: Element) => cornersOf(dom).replace(/[\d.e+]+(?=px)/g, (n) => String(Number(n) * shown))
  const round = ({ doms }: TreeNode) => (doms.length === 1 ? roundOf(doms[0]) : undefined)
  const known = (id: string | undefined | null): id is string => Boolean(id && model.elements[id])
  /** The blocks that show the component that is pointed at. */
  const called = pointed && model.components[pointed] ? [...new Set(tree?.all.flatMap((n) => (!n.of && n.doms.length && model.elements[n.id]?.component === pointed ? n.id : [])))] : []
  /** What a list has scrolled away lies behind other things, and nothing is drawn over them. */
  const openings: Seen = new Map()
  /** All copies of an element, of which one may be meant. */
  const outline = (id: string, kind: OutlineKind, label?: string, one?: TreeNode) =>
    tree?.byId.get(id)?.map((n, i) => {
        // The block and the part of it that has the same id are one thing. The samples of a component are not: each of them looks different.
        if (n !== one && (n.of || n === one?.of || (one && tree.samples))) return null
        // One around all lines of a piece of a text would hold its neighbours too.
        const lines = known(id) && isPiece(model, model.elements[id]) ? n.doms.flatMap((dom) => linesIn(dom).map((line) => seenPart(line, openingAt(dom, openings)))) : [partOf([n], openings)]
        return lines.map((r, j) => r && <Outline key={`${kind}${id}${i}-${j}`} kind={one && one !== n ? "twin" : kind} tone={toneOf(model, id)} style={{ ...place(r), borderRadius: round(n) }} label={!j && (one ? one === n : i === 0) ? label : undefined} inside={onCanvas(r).top < 20} />)
      })

  /** The outline of a part that no block of the code stands for. */
  const piece = (dom: Element, kind: OutlineKind, key: string | number, label?: string) => {
    const r = dom.isConnected && dom.ownerDocument === doc() ? seenPart(areaOf(dom), openingAt(dom, openings)) : null
    return r && <Outline key={`${kind}${key}`} kind={kind} tone="component" style={{ ...place(r), borderRadius: roundOf(dom) }} label={label} inside={onCanvas(r).top < 20} />
  }
  /** The copies of what is open. All that is beside them steps back. */
  const scopes = design.isOpen && tree ? tree.all.filter((n) => !n.of && n.doms.length > 0 && (design.open.block !== null ? n.id === design.open.block : model.elements[n.id]?.component === entered) && wears(n, design.mark)) : []

  useLayoutEffect(() => {
    outlined.current = !interactive && Boolean(marks || entered || design.isOpen || hover || loose || pointed || selected || pins.length)
  })

  const page = doc()
  const view: PageView | null = tree && page && { doc: page, tree, shown, height, point, place, dropsAt, seamAt: (at) => seamAt(model, tree, page, at, sourceOf), scrollAt, draws }
  const aimed = view && props.aim?.(view)
  const [held] = chosen[0]?.doms.length === 1 ? chosen[0].doms : []
  const handles = view && held && "style" in held && !editing && !drop && !aimed && !choice && props.handles?.({ ...view, dom: held as HTMLElement, tone: toneOf(model, selected!), opening: openingAt(held, openings), onTap: (e) => (onPointerDown(e), onPointerUp(e)), onPull: setPulling })
  const anchor = props.bar && !editing && !drop && !aimed && !choice ? (part ?? partOf(chosen, openings)) : null
  const near = anchor && onCanvas(anchor)
  /** The block that is measured to: the one under the pointer, or the nearest one around that leaves any room. */
  const other = measuring && !pulling && pointer.current && anchor
    ? hover && !isPicked(hover.id) ? rectOf([hover]) : chainOf(chosen[0]).slice(1).map((n) => rectOf([n])).find((r) => r && distances(anchor, r).length > 0)
    : null
  const dialog = near && chosen[0].doms[0].closest("[role=dialog], [role=alertdialog], dialog")
  /** The copy that is worked in. Its other parts are what is pressed next. */
  const copyOpen = near && design.isOpen ? [chosen[0].doms[0].closest(ONE) ?? scopes.find((n) => n.doms.some((d) => d.contains(chosen[0].doms[0])))?.doms ?? []].flat() : []

  return (
    <figure className="flex min-w-0 flex-col gap-2">
      {caption && (
        <figcaption className="flex h-5 items-center gap-2 px-1 text-xs whitespace-nowrap text-muted-foreground">
          <span className="text-subtle">{device.name}</span>
          {device.width}
          {overflow && <Badge variant="destructive">Шире экрана</Badge>}
        </figcaption>
      )}
      <div className="relative">
        <div data-on={props.on || undefined} className="relative overflow-clip" style={{ width: device.width * scale, height, background: paper }}>
          <iframe
            ref={iframe}
            src={first}
            title={device.name}
            data-device={device.width}
            onLoad={onLoad}
            // Without a scheme of its own a page in a dark window would get a white sheet under it.
            className="origin-top-left border-0 scheme-normal"
            // A little more than is seen: parts of a pixel would leave a line of the background below.
            style={{ width: device.width, height: Math.ceil(height / scale) + 1, transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${shown})` }}
          />
          {coming && <Coming what={coming} />}
          {!caption && overflow && (
            <Badge variant="destructive" className="absolute top-2 left-2 z-10">
              Шире экрана
            </Badge>
          )}
          {!interactive && (
            <Menu>
              <MenuTrigger asChild>
                <div
                  ref={overlay}
                  data-overlay={device.width}
                  data-measuring={other ? "" : undefined}
                  className={cn("absolute inset-0 touch-none select-none", editing && "pointer-events-none", props.carried ? "cursor-copy" : drop && "cursor-grabbing")}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => drag.current?.node && letGo()}
                  onPointerLeave={onPointerLeave}
                  onDoubleClick={onDoubleClick}
                  onContextMenu={onContextMenu}
                >
                  {marks && [...model.custom, ...model.strays].filter((c) => c.id !== selected).map((c) => outline(c.id, "mark"))}
                  {design.isOpen ? !tree?.samples && <Veil holes={scopes.flatMap((n) => { const r = partOf([n], openings); return r ? { ...place(r), radius: round(n) } : [] })} paper={paper} /> : entered && !design.open.stage && model.components[entered]?.usages.map((id) => outline(id, "scope"))}
                  {!editing && [...design.alike, ...props.alike].map((dom, i) => piece(dom, "twin", i))}
                  {!editing && !drop && !aimed && known(hover?.id) && (over && isTaken(hover) ? over[0] !== inside?.[0] && piece(over[0], "hover", "over", design.nameOf(over)) : (tree?.samples ? hover !== chosen[0] : !isPicked(hover.id)) && outline(hover.id, "hover", undefined, tree?.samples ? hover : undefined))}
                  {loose?.isConnected && !editing && !drop && !aimed && <Outline kind="hover" tone="plain" style={place(loose.getBoundingClientRect())} inside={false} />}
                  {known(pointed) && !isPicked(pointed) && outline(pointed, "hover", nameOf(model, model.elements[pointed]))}
                  {called.map((id, i) => outline(id, "hover", i ? undefined : model.components[pointed!].name))}
                  {!editing && !aimed && more.filter(known).map((id) => outline(id, "selected"))}
                  {!editing && !aimed && known(selected) && !inside && outline(selected, part ? "twin" : "selected", near || named ? undefined : nameOf(model, model.elements[selected]), chosen[0])}
                  {!editing && !aimed && part && (inside ? piece(inside[0], "selected", "inside", near ? undefined : design.nameOf(inside)) : <Outline kind="selected" tone="plain" style={place(part)} label={near || !named ? undefined : nameOfThing(named, named.index)} inside={false} />)}
                  {!editing && !drop && pins.map((id) => tree?.byId.get(id)?.map((n, i) => {
                    const r = n.of ? null : rectOf([n])
                    return r && (
                      <span key={`${id}${i}`} data-pin="" className="pointer-events-none absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-mark-component text-mark-foreground" style={{ left: onCanvas(r).right, top: onCanvas(r).top }}>
                        <MessageSquare className="size-3" />
                      </span>
                    )
                  }))}
                  {!editing && !drop && !aimed && handles}
                  {other && anchor && <Distances one={anchor} other={other} place={place} />}
                  {aimed}
                  {drop && (
                    <div className={cn("pointer-events-none absolute min-h-1 min-w-1", drop.into ? "rounded-md border-2 border-mark bg-mark/20" : "rounded-full bg-mark")} style={place(drop.line)}>
                      {spread && !props.carried && (
                        <Badge variant="component" className={cn("absolute shadow-lg", onCanvas(drop.line).top < NOTE ? "top-full mt-1" : "bottom-full mb-1", onCanvas(drop.line).left > (device.width * scale) / 2 ? "right-0" : "left-0")}>
                          {spread}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </MenuTrigger>
              <MenuContent>
                {words && (
                  <MenuItem keys="двойной щелчок" onSelect={() => editText(words.said, words.hit) || editWords(words.said, words.hit)}>
                    Изменить текст
                  </MenuItem>
                )}
                {photo && (
                  <MenuItem keys={words ? undefined : "двойной щелчок"} onSelect={() => props.onSwap(photo)}>
                    {isImage(photo.dom) ? "Заменить картинку…" : isDrawing(photo.dom) ? "Заменить рисунок…" : "Заменить фон…"}
                  </MenuItem>
                )}
                {photo && cut && <MenuItem onSelect={() => props.onMovePicture(photo.dom)}>{isImage(photo.dom) ? "Сдвинуть картинку" : "Сдвинуть фон"}</MenuItem>}
                {photo?.beside && textAround(model, tree!, photo.dom) && <MenuItem onSelect={() => props.onRemovePicture(photo)}>Убрать картинку</MenuItem>}
                {icon && <MenuItem keys="двойной щелчок" onSelect={() => props.onIcon(icon, tree!)}>Сменить иконку…</MenuItem>}
                {button && (
                  <MenuItem keys={PRESS} onSelect={() => press(button)}>
                    Нажать {CALLED.at}
                  </MenuItem>
                )}
                {(words || photo || button) && <MenuLine />}
                {props.menu}
              </MenuContent>
            </Menu>
          )}
        </div>
        {/* Under the bars: a button that has come over an edge is what is pressed there. */}
        {props.edges}
        {choice && !interactive && (
          <Floating rect={onCanvas(choice.rect)} height={height}>
            <Panel data-choice="" className="w-80 gap-0.5 p-1.5 shadow-lg">
              <PanelNote className="px-2 py-1.5">{choice.ask ?? "Этот текст есть в коде в нескольких местах. Какое изменить?"}</PanelNote>
              <div className="max-h-60 overflow-y-auto">
                {choice.found.map((at) => (
                  <RowButton key={at.file + at.note} size="lg" title={at.file} onClick={at.write}>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-foreground">{at.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{at.note}</span>
                    </span>
                  </RowButton>
                ))}
              </div>
            </Panel>
          </Floating>
        )}
        {near && near.bottom > 0 && near.top < height && near.right > 0 && near.left < device.width * scale && (
          <Floating
            key={`${selected} ${inside ? props.way!.join() : part ? props.thing!.index : ""}`}
            rect={near}
            around={dialog && onCanvas(dialog.getBoundingClientRect())}
            height={height}
            press={pressed.current}
            hides={(b) => {
              const page = doc()
              if (!page) return 0
              const box = { left: (b.left - zoom.x) / shown, top: (b.top - zoom.y) / shown, right: (b.right - zoom.x) / shown, bottom: (b.bottom - zoom.y) / shown }
              // Its own buttons, and those of the window around it, are what the person looks at.
              return contentIn(page, box, STEP / shown, copyOpen) + 1000 * controlsIn(dialog ? [dialog] : chosen[0].doms, box)
            }}
          >
            {/* It would be in the way of the hand, and it has to be where it was after that. */}
            <div className={cn((pulling || other) && "invisible")}>{props.bar}</div>
          </Floating>
        )}
      </div>
    </figure>
  )
}
