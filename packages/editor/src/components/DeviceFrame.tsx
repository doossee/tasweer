import * as React from "react"
import type { ReactNode } from "react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { MessageSquare } from "lucide-react"

import { contentIn, Floating, STEP } from "@/components/QuickBar"
import { Badge } from "@/components/ui/badge"
import { Menu, MenuContent, MenuItem, MenuLine, MenuTrigger } from "@/components/ui/menu"
import { Panel, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { findWords, type EditInput, type Model } from "@/lib/api"
import { usePointed } from "@/lib/pointed"
import { canMove, chainOf, findDrop, isOpen, line, reachable, readTree, rectOf, sameTree, whyFixed, wholeOf, wordsOn, type Drop, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { partsOf, typeOver, type Part } from "@/lib/typing"
import { cn } from "@/lib/utils"
import { isComponent, labelOf, nameOf } from "@/lib/words"
import { dropFrame, keepFrame, onZoomWheel, showIn, useZoom } from "@/lib/zoom"

/** The first screen is always the same frame: another width does not load the site anew. */
export type Device = { id: "main" | "side"; name: string; width: number }

type Props = {
  device: Device
  path: string
  model: Model
  entered: string | null
  selected: string | null
  /** Which of the copies of a repeated element is meant. */
  copy: number
  /** What is selected together with it. */
  more: string[]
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
  /** What the right button offers for the selected element. */
  menu?: ReactNode
  /** What the sides of the site are pulled by. */
  edges?: ReactNode
  /** `add`: together with what is selected already, or without it. */
  onSelect(id: string | null, options?: { open?: boolean; copy?: number; add?: boolean }): void
  onStage(edit: EditInput): void
  onNavigate(path: string): void
  /** What the page has stumbled over, or null while it is all right. */
  onHealth(problem: string | null): void
  /** `texts`: words on the page have changed too. */
  onReady(device: string, doc: Document, tree: Tree, texts: boolean): void
  onLocked(message: string): void
  /** What was asked for can be done in the properties of this element. */
  onFields(id: string, message: string): void
  /** Keys pressed while the site itself has the keyboard. */
  onKey(e: KeyboardEvent): void
  /** The site has been pressed while it is in use. */
  onTouch(): void
  /** Something is dropped or pasted on the site, and the site has left it alone. */
  onHanded(e: Event): void
  /** The site is the active area of the window. */
  on: boolean
}

/** One of the places in the code that hold the same words. */
type Source = { title: string; note: string; write(): void }

const QUIET = "tasweer-quiet"

/** The background of a page, which is white when it has none. */
const paperOf = (d: Document) => [d.documentElement, d.body].map((el) => d.defaultView!.getComputedStyle(el).backgroundColor).find((color) => !/^transparent$|, 0\)$/.test(color)) ?? "#fff"

const outlineVariants = cva("pointer-events-none absolute", {
  variants: {
    tone: { plain: "border-mark", component: "border-mark-component", custom: "border-mark-custom" },
    kind: {
      hover: "border",
      selected: "border-2",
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

function Outline({ kind, tone, label, inside, style }: { kind: OutlineKind; tone: Tone; label?: string; inside: boolean; style: React.CSSProperties }) {
  return (
    <div className={outlineVariants({ kind, tone })} style={style}>
      {label && <span className={labelVariants({ tone, inside })}>{label}</span>}
    </div>
  )
}

const toneOf = (model: Model, id: string): Tone =>
  model.custom.some((c) => c.id === id) ? "custom" : isComponent(model, model.elements[id]) ? "component" : "plain"

export function DeviceFrame(props: Props) {
  const { device, path, model, entered, selected, copy, more, marks, pins, interactive, height, caption, scale } = props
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
  const [drop, setDrop] = useState<Drop | null>(null)
  const [editing, setEditing] = useState(false)
  /** The words under the pointer stand in several places of the code. */
  const [choice, setChoice] = useState<{ found: Source[]; rect: Rect } | null>(null)
  const [overflow, setOverflow] = useState(false)
  /** The colour of the page goes under it too: any other would shine through at the round corners. */
  const [paper, setPaper] = useState("transparent")
  const [, redraw] = useState(0)
  /** `kept`: one of several that are selected. */
  const drag = useRef<{ node: TreeNode; /** With all that goes with it. */ whole: TreeNode; kept: boolean; x: number; y: number; active: boolean } | null>(null)

  /** Whether anything is drawn over the page that has to follow it. */
  const outlined = useRef(false)
  const read = useRef<Tree | null>(null)
  const typing = useRef(false)

  /** The last error of the page. One that React has caught breaks a part of the page, any other only counts when nothing is left of it. */
  const fault = useRef<{ message: string; at: number; caught: boolean } | null>(null)

  /** Set while the frame loads an address we gave it: until then it still reports the old one. */
  const moving = useRef(false)

  const doc = () => iframe.current?.contentDocument ?? null

  const onLoad = useCallback(() => {
    moving.current = false
    const d = doc()
    if (!d?.defaultView) return
    fault.current = null
    const health = (tree: Tree) => {
      const overlay = d.querySelector('vite-error-overlay')?.shadowRoot?.querySelector('.message-body')?.textContent
      latest.current.onHealth(overlay || (fault.current && (fault.current.caught || !tree.roots.length) ? fault.current.message : null))
    }
    const failed = (message: unknown, caught: boolean) => {
      fault.current = { message: String(message || 'неизвестная ошибка'), at: performance.now(), caught }
      refresh()
    }
    let queued = false
    let texts = false
    /** The page is not read again before this moment, however often it changes. */
    let rest = 0
    const refresh = () => {
      if (queued) return
      queued = true
      const run = () =>
        requestAnimationFrame(() => {
          queued = false
          if (doc() !== d) return
          const start = performance.now()
          const next = readTree(d)
          const tree = read.current && sameTree(read.current, next) ? read.current : next
          read.current = tree
          setTree(tree)
          setOverflow(d.documentElement.scrollWidth > d.documentElement.clientWidth + 1)
          setPaper(paperOf(d))
          latest.current.onReady(latest.current.device.id, d, tree, texts)
          health(tree)
          texts = false
          follow()
          const now = performance.now()
          rest = now + Math.max(200, (now - start) * 10)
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
      refresh()
    }
    new MutationObserver(changed).observe(d, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-tsv', 'style'],
    })
    d.addEventListener('scroll', follow, { capture: true, passive: true })
    d.addEventListener('transitionend', follow)
    // Panels come and go beside the site, and it takes another width.
    d.defaultView.addEventListener('resize', follow)
    // A page that focuses a field of its own would take the editor's shortcuts away.
    const keepKeys = () => {
      const field = d.activeElement as HTMLElement | null
      if (latest.current.interactive || !field || field === d.body || field.isContentEditable) return
      field.blur()
      window.focus()
    }
    d.addEventListener('focusin', keepKeys)
    // The site goes first: a key that it uses is not a shortcut.
    for (const type of ['keydown', 'keyup'] as const) d.defaultView.addEventListener(type, (e) => latest.current.onKey(e))
    d.defaultView.addEventListener('wheel', (e) => wheels.current.onSiteWheel(e), { passive: false })
    d.addEventListener('pointerdown', () => latest.current.onTouch(), { capture: true })
    for (const type of ['paste', 'dragover', 'drop']) d.defaultView.addEventListener(type, (e) => latest.current.onHanded(e))
    d.defaultView.addEventListener('error', (e) => failed(e.error?.message ?? e.message, false))
    // React tells of the errors that a boundary has caught only here.
    const { console: log } = d.defaultView as unknown as { console: Console }
    const { error } = log
    log.error = (...said: unknown[]) => {
      if (said.some((part) => typeof part === 'string' && part.includes('The above error occurred in'))) failed((said.find((part) => (part as Error | null)?.message) as Error | undefined)?.message, true)
      error.apply(log, said)
    }
    keepKeys()
    d.fonts.ready.then(refresh)
    refresh()
  }, [])

  // Another set of edits is another page. The error may have come a moment before the news of the edit that caused it.
  useEffect(() => {
    if (!fault.current || performance.now() - fault.current.at < 1500) return
    fault.current = null
    latest.current.onHealth(null)
  }, [model.edits])

  // Follow links clicked in "use the site" mode, so both frames stay on one page.
  useEffect(() => {
    const timer = setInterval(() => {
      const location = iframe.current?.contentWindow?.location
      if (moving.current || !location || location.href === 'about:blank') return
      const now = location.pathname + location.search
      if (now !== latest.current.path) latest.current.onNavigate(now)
    }, 400)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const win = iframe.current?.contentWindow
    if (win && win.location.href !== 'about:blank' && win.location.pathname + win.location.search !== path) {
      moving.current = true
      win.location.replace(path)
    }
  }, [path])

  // Disabled controls ignore the pointer; while editing they must still be selectable.
  useLayoutEffect(() => {
    const d = doc()
    if (!d) return
    const present = d.getElementById(QUIET)
    if (interactive) return present?.remove()
    // Adding it again on every change would itself be a change, and loop.
    if (present) return
    const style = d.createElement('style')
    style.id = QUIET
    style.textContent = ':disabled,[aria-disabled=true],[data-disabled]{pointer-events:auto!important}'
    d.head?.append(style)
  }, [interactive, tree])

  // The keyboard comes back from the site together with the tools.
  useEffect(() => {
    if (interactive) return
    ;(doc()?.activeElement as HTMLElement | null)?.blur()
    if (document.activeElement === iframe.current) iframe.current!.blur()
    window.focus()
  }, [interactive])

  /** The copy of the selected element that is worked on, or nothing while it is not on the page. */
  const copies = tree?.byId.get(selected ?? '') ?? []
  const chosen = copies.length ? [copies[copy] ?? copies[0]] : []

  // Show the selection in the other frame too, if it is scrolled out of sight there. A new block gets to the page a little later than it is selected.
  useEffect(() => {
    const d = doc()
    const rect = rectOf(chosen)
    if (d && rect && (rect.bottom < 0 || rect.top > d.documentElement.clientHeight)) chosen[0].doms[0].scrollIntoView({ block: 'center' })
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

  const point = (e: React.MouseEvent) => {
    const box = overlay.current!.getBoundingClientRect()
    return { x: (e.clientX - box.left - zoom.x) / shown, y: (e.clientY - box.top - zoom.y) / shown }
  }
  const nodeAt = (e: React.MouseEvent): TreeNode | null => {
    const { x, y } = point(e)
    let dom: Element | null = doc()?.elementFromPoint(x, y) ?? null
    while (dom && !tree?.byDom.has(dom)) dom = dom.parentElement
    return dom ? tree!.byDom.get(dom)! : null
  }

  const isPicked = (id: string) => id === selected || more.includes(id)
  const pick = (node: TreeNode | null) => props.onSelect(node?.id ?? null, { copy: node ? tree!.byId.get(node.id)!.indexOf(node) : 0 })

  const onPointerDown = (e: React.PointerEvent) => {
    // On a Mac a press with ⌃ is the right button.
    if (e.button !== 0 || e.ctrlKey) return
    setChoice(null)
    // Words that are selected in the chat would be what ⌘C is about.
    getSelection()?.removeAllRanges()
    const node = reachable(model, nodeAt(e), entered)
    if (e.shiftKey) return void (node && props.onSelect(node.id, { add: true }))
    // Several blocks stay together until it is clear that they are not being moved.
    const kept = Boolean(node && more.length && isPicked(node.id))
    if (!kept) pick(node)
    if (node) {
      drag.current = { node, whole: node, kept, ...point(e), active: false }
      overlay.current!.setPointerCapture(e.pointerId)
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return setHover(reachable(model, nodeAt(e), entered))
    const { x, y } = point(e)
    if (!d.active) {
      if (Math.hypot(x - d.x, y - d.y) * shown < 5) return
      const whole = wholeOf(model, tree!, d.node.id, entered)
      const el = model.elements[whole]
      if (!canMove(el)) {
        drag.current = null
        props.onLocked(whyFixed(el))
        return
      }
      d.whole = chainOf(d.node).find((n) => n.id === whole)!
      d.active = true
    }
    setDrop(findDrop(model, tree!, entered, d.whole, nodeAt(e), x, y))
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.active && drop?.place) props.onStage({ type: 'move', id: d.node.id, place: drop.place, name: labelOf(model, d.node.id) })
    if (d?.kept && !d.active) pick(d.node)
    setDrop(null)
  }
  const onPointerCancel = () => {
    drag.current = null
    setDrop(null)
  }

  /** The words that the menu was opened on, if they can be changed. */
  const [words, setWords] = useState<{ text: Text; hit: TreeNode } | null>(null)
  const onContextMenu = (e: React.MouseEvent) => {
    setChoice(null)
    const hit = nodeAt(e)
    const node = reachable(model, hit, entered)
    if (!node || !isPicked(node.id)) pick(node)
    const { x, y } = point(e)
    const text = textAt(x, y)
    const found = text && over(text, x, y) ? text : node && more.length === 0 ? ownText(node) : null
    setWords(found && hit ? { text: found, hit } : null)
  }
  const textAt = (x: number, y: number) => {
    const found = doc()!.caretRangeFromPoint(x, y)?.startContainer
    return found?.nodeType === 3 ? (found as Text) : null
  }
  const ownText = ({ doms }: TreeNode) => (doms.flatMap((dom) => [...dom.childNodes]).find((n) => n.nodeType === 3 && n.nodeValue!.trim()) as Text | undefined) ?? null

  const onDoubleClick = (e: React.MouseEvent) => {
    const hit = nodeAt(e)
    const picked = reachable(model, hit, entered)
    if (!picked || e.shiftKey) return
    const { x, y } = point(e)
    const text = textAt(x, y)
    if (text && editText(text, hit)) return
    const component = model.elements[picked.id].component
    const open = component && model.components[component].kind !== 'single' ? () => props.onSelect(picked.id, { open: true }) : null
    // Words under the pointer are what a double click is about. The component opens where there are none, or none to change.
    if (text && (over(text, x, y) || (!open && hit?.doms.some((dom) => dom.contains(text))))) return void editWords(text, hit, open)
    open?.()
  }

  /** The keyboard stays with the page until the words are ready. */
  const type = (text: Text, parts: Part[], onSave: (next: string) => void) => {
    setChoice(null)
    setEditing(true)
    typing.current = true
    typeOver(text, parts, (next) => {
      typing.current = false
      setEditing(false)
      // Otherwise the keyboard stays with the site, and ⌘Z right after typing does nothing.
      if (document.activeElement === iframe.current) iframe.current!.blur()
      window.focus()
      if (next) onSave(next)
    })
  }

  /** Words that the markup itself holds, that of a closed component too: like its phrases, they change right where they are read. */
  const editText = (text: Text, hit: TreeNode | null) => {
    const value = (text.nodeValue ?? '').trim()
    const owner = chainOf(hit).find((n) => model.elements[n.id]?.texts.some((t) => t.value === value))
    if (!owner) return false
    const index = model.elements[owner.id].texts.find((t) => t.value === value)!.index
    type(text, [value], (next) => latest.current.onStage({ type: 'text', id: owner.id, index, value: next }))
    return true
  }

  /** The browser finds the nearest text, even when it is far from the pointer. */
  const over = (text: Text, x: number, y: number) => {
    const range = text.ownerDocument.createRange()
    range.selectNodeContents(text)
    return [...range.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
  }

  /** Words that the code keeps apart from the markup: a phrase of a translation file, or a string of a list. */
  const editWords = async (text: Text, hit: TreeNode | null, open: (() => void) | null) => {
    const value = line(text.nodeValue)
    const chain = chainOf(hit).flatMap((n) => model.elements[n.id] ?? [])
    // What the words come through on their way to the page: closed components, and the block that hands the words to them.
    const near = chain.slice(0, chain.findIndex((el) => isOpen(model, el.owner, entered)) + 1)
    const asked = { text: value, keys: near.flatMap((el) => el.phrases), files: [...new Set(chain.map((el) => el.file))], page: wordsOn(text.ownerDocument) }
    const { locale, phrases, literals } = await findWords(asked).catch(() => ({ locale: null, phrases: [], literals: [] }))
    if (!text.isConnected) return
    const stage = (edit: EditInput) => latest.current.onStage(edit)
    const found: Source[] = []
    for (const p of phrases) {
      const own = Object.keys(p.values).filter((l) => partsOf(p.values[l], value))
      if (!own.length) continue
      // A phrase that this language does not have yet was borrowed from another one.
      const to = locale && p.at[locale] && (own.includes(locale) || !p.values[locale]) ? locale : own[0]
      found.push({
        title: p.key,
        note: p.at[to].file.split('/').at(-1)!,
        write: () => type(text, partsOf(p.values[own.includes(to) ? to : own[0]], value)!, (next) => stage({ type: 'locale', ...p.at[to], locale: to, value: next })),
      })
    }
    for (const at of literals)
      found.push({
        title: at.file.split('/').at(-1)!,
        note: `строка ${at.line}${at.name ? `, ${at.name}` : ''}`,
        write: () => type(text, [value], (next) => stage({ type: 'literal', file: at.file, index: at.index, was: value, value: next })),
      })
    if (found.length === 1) return found[0].write()
    if (found.length) {
      const range = text.ownerDocument.createRange()
      range.selectNodeContents(text)
      return setChoice({ found, rect: range.getBoundingClientRect() })
    }
    const joined = near.find((el) => el.phrases.length && el.dynamicText)
    if (joined) props.onFields(joined.id, 'Этот текст собирается из частей, все они в панели справа')
    else if (open) open()
    else props.onLocked('Этот текст приходит из данных. Измените его там, где он задан.')
  }

  // The question goes away together with the selection it was about.
  useEffect(() => setChoice(null), [selected, interactive, path])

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
  const scrollAt = ({ x, y }: { x: number; y: number }, dx: number, dy: number) => {
    if (!iframe.current) return
    const win = iframe.current.contentWindow!
    let dom = doc()?.elementFromPoint(x, y) ?? null
    while (dom && dom !== doc()!.documentElement) {
      const s = win.getComputedStyle(dom)
      if (/(auto|scroll)/.test(s.overflowY) && dom.scrollHeight > dom.clientHeight) break
      dom = dom.parentElement
    }
    ;(dom ?? win).scrollBy(dx, dy)
  }

  const onCanvas = (r: Rect): Rect => ({ left: r.left * shown + zoom.x, top: r.top * shown + zoom.y, right: r.right * shown + zoom.x, bottom: r.bottom * shown + zoom.y })
  const place = (r: Rect) => {
    const { left, top, right, bottom } = onCanvas(r)
    return { left, top, width: right - left, height: bottom - top }
  }
  const known = (id: string | undefined | null): id is string => Boolean(id && model.elements[id])
  const outline = (id: string, kind: OutlineKind, label?: string) =>
    tree?.byId.get(id)?.map((n, i) => {
        const r = rectOf([n])
        return r && <Outline key={`${kind}${id}${i}`} kind={kind} tone={toneOf(model, id)} style={place(r)} label={i === 0 ? label : undefined} inside={onCanvas(r).top < 20} />
      })

  useLayoutEffect(() => {
    outlined.current = !interactive && Boolean(marks || entered || hover || pointed || selected || pins.length)
  })

  const anchor = props.bar && !editing && !drop && !choice ? rectOf(chosen) : null
  const near = anchor && onCanvas(anchor)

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
        <div data-on={props.on || undefined} className="relative overflow-clip rounded-xl" style={{ width: device.width * scale, height, background: paper }}>
          <iframe
            ref={iframe}
            src={path}
            title={device.name}
            data-device={device.width}
            onLoad={onLoad}
            // Without a scheme of its own a page in a dark window would get a white sheet under it.
            className="origin-top-left border-0 scheme-normal"
            // A little more than is seen: parts of a pixel would leave a line of the background below.
            style={{ width: device.width, height: Math.ceil(height / scale) + 1, transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${shown})` }}
          />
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
                  className={cn("absolute inset-0 touch-none select-none", editing && "pointer-events-none", drop && "cursor-grabbing")}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerCancel}
                  onPointerLeave={() => setHover(null)}
                  onDoubleClick={onDoubleClick}
                  onContextMenu={onContextMenu}
                >
                  {marks && [...model.custom, ...model.strays].filter((c) => c.id !== selected).map((c) => outline(c.id, "mark"))}
                  {entered && model.components[entered]?.usages.map((id) => outline(id, "scope"))}
                  {!editing && !drop && known(hover?.id) && !isPicked(hover.id) && outline(hover.id, "hover")}
                  {known(pointed) && !isPicked(pointed) && outline(pointed, "hover", nameOf(model, model.elements[pointed]))}
                  {!editing && more.filter(known).map((id) => outline(id, "selected"))}
                  {!editing && known(selected) && outline(selected, "selected", near ? undefined : nameOf(model, model.elements[selected]))}
                  {!editing && !drop && pins.map((id) => tree?.byId.get(id)?.map((n, i) => {
                    const r = rectOf([n])
                    return r && (
                      <span key={`${id}${i}`} data-pin="" className="pointer-events-none absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-mark-component text-mark-foreground" style={{ left: onCanvas(r).right, top: onCanvas(r).top }}>
                        <MessageSquare className="size-3" />
                      </span>
                    )
                  }))}
                  {drop && <div className={cn("pointer-events-none absolute min-h-1 min-w-1", drop.into ? "rounded-md border-2 border-mark bg-mark/20" : "rounded-full bg-mark")} style={place(drop.line)} />}
                </div>
              </MenuTrigger>
              <MenuContent>
                {words && (
                  <>
                    <MenuItem keys="двойной щелчок" onSelect={() => editText(words.text, words.hit) || editWords(words.text, words.hit, null)}>
                      Изменить текст
                    </MenuItem>
                    <MenuLine />
                  </>
                )}
                {props.menu}
              </MenuContent>
            </Menu>
          )}
        </div>
        {choice && !interactive && (
          <Floating rect={onCanvas(choice.rect)} height={height}>
            <Panel data-choice="" className="w-80 gap-0.5 p-1.5 shadow-lg">
              <PanelNote className="px-2 py-1.5">Этот текст есть в коде в нескольких местах. Какое изменить?</PanelNote>
              <div className="max-h-60 overflow-y-auto">
                {choice.found.map((at) => (
                  <RowButton key={at.title + at.note} size="lg" onClick={at.write}>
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
            key={selected}
            rect={near}
            height={height}
            hides={(b) => {
              const page = doc()
              return page ? contentIn(page, { left: (b.left - zoom.x) / shown, top: (b.top - zoom.y) / shown, right: (b.right - zoom.x) / shown, bottom: (b.bottom - zoom.y) / shown }, STEP / shown) : 0
            }}
          >
            {props.bar}
          </Floating>
        )}
        {props.edges}
      </div>
    </figure>
  )
}
