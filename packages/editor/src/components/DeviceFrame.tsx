import * as React from "react"
import type { ReactNode } from "react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { MessageSquare } from "lucide-react"

import { contentIn, Floating, STEP } from "@/components/QuickBar"
import { Badge } from "@/components/ui/badge"
import { Panel, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { findLiterals, findPhrases, type EditInput, type Literal, type Model } from "@/lib/api"
import { canMove, chainOf, findDrop, isOpen, reachable, readTree, rectOf, sameTree, type Drop, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { isComponent, labelOf, nameOf } from "@/lib/words"
import { dropFrame, keepFrame, onZoomWheel, showIn, useZoom } from "@/lib/zoom"

export type Device = { name: string; width: number }

type Props = {
  device: Device
  path: string
  model: Model
  entered: string | null
  selected: string | null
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
  onSelect(id: string | null, options?: { open?: boolean }): void
  onStage(edit: EditInput): void
  onNavigate(path: string): void
  /** `texts`: words on the page have changed too. */
  onReady(device: string, doc: Document, tree: Tree, texts: boolean): void
  onLocked(message: string): void
  /** Keys pressed while the site itself has the keyboard. */
  onKey(e: KeyboardEvent): void
  /** The site has been pressed while it is in use. */
  onTouch(): void
  /** Something is dropped or pasted on the site, and the site has left it alone. */
  onHanded(e: Event): void
  /** The site is the active area of the window. */
  on: boolean
}

const QUIET = "tasweer-quiet"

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
  const { device, path, model, entered, selected, marks, pins, interactive, height, caption, scale } = props
  const zoom = useZoom(device.name)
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
  const [choice, setChoice] = useState<{ found: Literal[]; rect: Rect; write(at: Literal): void } | null>(null)
  const [overflow, setOverflow] = useState(false)
  const [, redraw] = useState(0)
  const drag = useRef<{ node: TreeNode; x: number; y: number; active: boolean } | null>(null)

  /** Whether anything is drawn over the page that has to follow it. */
  const outlined = useRef(false)
  const read = useRef<Tree | null>(null)
  const typing = useRef(false)

  /** Set while the frame loads an address we gave it: until then it still reports the old one. */
  const moving = useRef(false)

  const doc = () => iframe.current?.contentDocument ?? null

  const onLoad = useCallback(() => {
    moving.current = false
    const d = doc()
    if (!d?.defaultView) return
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
          latest.current.onReady(latest.current.device.name, d, tree, texts)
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
    keepKeys()
    d.fonts.ready.then(refresh)
    refresh()
  }, [])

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

  // Show the selection in the other frame too, if it is scrolled out of sight there.
  useEffect(() => {
    const d = doc()
    const nodes = tree?.byId.get(selected ?? '') ?? []
    const rect = rectOf(nodes.slice(0, 1))
    if (d && rect && (rect.bottom < 0 || rect.top > d.documentElement.clientHeight)) nodes[0].doms[0].scrollIntoView({ block: 'center' })
    const now = rectOf(nodes.slice(0, 1))
    if (now) showIn(device.name, atScale(now))
  }, [selected])

  /** At usual size, as the closer look counts it. */
  const atScale = (r: Rect): Rect => ({ left: r.left * scale, top: r.top * scale, right: r.right * scale, bottom: r.bottom * scale })
  useLayoutEffect(() =>
    keepFrame(device.name, {
      width: device.width * scale,
      height,
      target() {
        const at = tree?.byId.get(selected ?? '') ?? []
        const rect = rectOf([at[copy.current] ?? at[0]].filter(Boolean))
        return rect && atScale(rect)
      },
    })
  )
  useEffect(() => () => dropFrame(device.name), [device.name])

  /** Which of the copies of a repeated element was pressed. */
  const copy = useRef(0)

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

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    setChoice(null)
    const node = reachable(model, nodeAt(e), entered)
    props.onSelect(node?.id ?? null)
    copy.current = node ? Math.max(0, tree!.byId.get(node.id)!.indexOf(node)) : 0
    if (node) {
      drag.current = { node, ...point(e), active: false }
      overlay.current!.setPointerCapture(e.pointerId)
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return setHover(reachable(model, nodeAt(e), entered))
    const { x, y } = point(e)
    if (!d.active) {
      if (Math.hypot(x - d.x, y - d.y) * shown < 5) return
      const el = model.elements[d.node.id]
      if (!canMove(el)) {
        drag.current = null
        props.onLocked(el.loop ? 'Этот блок повторяется из списка данных: порядок задают данные.' : el.list ? 'Этот блок показывается по условию в коде, перенести его нельзя.' : 'Это корень компонента, отдельно его не перенести.')
        return
      }
      d.active = true
    }
    setDrop(findDrop(model, tree!, entered, d.node, nodeAt(e), x, y))
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.active && drop?.place) props.onStage({ type: 'move', id: d.node.id, place: drop.place, name: labelOf(model, d.node.id) })
    setDrop(null)
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    const hit = nodeAt(e)
    const picked = reachable(model, hit, entered)
    if (!picked) return
    const { x, y } = point(e)
    const node = doc()!.caretRangeFromPoint(x, y)?.startContainer
    if (node?.nodeType === 3 && editText(node as Text, hit)) return
    const source = chainOf(hit).find((n) => {
      const el = model.elements[n.id]
      return el && isOpen(model, el.owner, entered) && (el.dynamicText || el.phrases.length)
    })
    const phrases = source && model.elements[source.id].phrases.length > 0
    if (node?.nodeType === 3 && phrases) return void editPhrase(node as Text, source)
    const component = model.elements[picked.id].component
    const open = component && model.components[component].kind !== 'single' ? () => props.onSelect(picked.id, { open: true }) : null
    // Words under the pointer are what a double click is about. The component opens where there are none, or none to change.
    if (node?.nodeType === 3 && over(node as Text, x, y)) return void editLiteral(node as Text, open ?? (() => source && editPhrase(node as Text, source)))
    open?.()
  }

  /** Type right on the page. The DOM goes back to what React rendered before the draft arrives. */
  const editText = (text: Text, hit: TreeNode | null) => {
    const value = (text.nodeValue ?? '').trim()
    const owner = chainOf(hit).find((n) => {
      const el = model.elements[n.id]
      return el && isOpen(model, el.owner, entered) && el.texts.some((t) => t.value === value)
    })
    if (!owner) return false
    const index = model.elements[owner.id].texts.find((t) => t.value === value)!.index
    typeOver(text, value, (next) => latest.current.onStage({ type: 'text', id: owner.id, index, value: next }))
    return true
  }

  /** The browser finds the nearest text, even when it is far from the pointer. */
  const over = (text: Text, x: number, y: number) => {
    const range = text.ownerDocument.createRange()
    range.selectNodeContents(text)
    return [...range.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
  }

  /** Words that the code keeps apart from the markup, in a list of menu items for one. */
  const editLiteral = async (text: Text, otherwise: () => void) => {
    const value = (text.nodeValue ?? '').replace(/\s+/g, ' ').trim()
    const found = await findLiterals(value).catch(() => [])
    if (!text.isConnected) return
    const write = (at: Literal) => {
      setChoice(null)
      typeOver(text, value, (next) => latest.current.onStage({ type: 'literal', file: at.file, index: at.index, was: value, value: next }))
    }
    if (!found.length) return otherwise()
    if (found.length === 1) return write(found[0])
    const range = text.ownerDocument.createRange()
    range.selectNodeContents(text)
    setChoice({ found, rect: range.getBoundingClientRect(), write })
  }

  /** The same for a phrase from the translation files: the language on screen changes. */
  const editPhrase = async (text: Text, node: TreeNode) => {
    const value = (text.nodeValue ?? '').replace(/\s+/g, ' ').trim()
    const { phrases } = await findPhrases({ keys: model.elements[node.id].phrases, texts: [value] })
    const same = phrases.filter((p) => Object.values(p.values).includes(value))
    if (same.length === 1 && text.isConnected) {
      const locales = Object.keys(same[0].values).filter((l) => same[0].values[l] === value)
      const locale = locales.find((l) => l === text.ownerDocument.documentElement.lang) ?? locales[0]
      typeOver(text, value, (next) => latest.current.onStage({ type: 'locale', space: same[0].space, path: same[0].path, locale, value: next }))
    } else if (phrases.length) props.onLocked('Фраза стоит в нескольких местах или собирается из частей. Измените её в панели справа.')
    else props.onLocked('Этот текст приходит из данных. Измените его там, где он задан.')
  }

  const typeOver = (text: Text, value: string, onSave: (next: string) => void) => {
    const d = text.ownerDocument
    const box = d.createElement('span')
    box.contentEditable = 'plaintext-only'
    box.style.cssText = 'outline:none;cursor:text;white-space:pre-wrap;min-width:1ch;user-select:text'
    text.replaceWith(box)
    box.textContent = value
    box.focus()
    d.getSelection()?.selectAllChildren(box)
    setEditing(true)
    typing.current = true
    let done = false
    const finish = (save: boolean) => {
      if (done) return
      done = true
      typing.current = false
      const next = (box.textContent ?? '').replace(/\s+/g, ' ').trim()
      box.replaceWith(text)
      setEditing(false)
      // Otherwise the keyboard stays with the site, and ⌘Z right after typing does nothing.
      if (document.activeElement === iframe.current) iframe.current!.blur()
      window.focus()
      if (save && next && next !== value) onSave(next)
    }
    box.addEventListener('blur', () => finish(true))
    box.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') finish(true)
      if (e.key === 'Escape') finish(false)
    })
    // A button would otherwise swallow the space key and submit its form.
    box.addEventListener('keyup', (e) => e.key === ' ' && e.preventDefault())
    box.addEventListener('click', (e) => e.preventDefault())
  }

  // The question goes away together with the selection it was about.
  useEffect(() => setChoice(null), [selected, interactive, path])

  const wheel = useRef({ x: 0, y: 0, waiting: false })
  const onWheel = (e: WheelEvent) => {
    setChoice(null)
    const box = overlay.current!.getBoundingClientRect()
    const own = { x: e.clientX - box.left, y: e.clientY - box.top }
    const { dx, dy } = onZoomWheel(device.name, e, own)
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
    const { dx, dy } = onZoomWheel(device.name, e, { x: e.clientX * shown + zoom.x, y: e.clientY * shown + zoom.y })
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
    outlined.current = !interactive && Boolean(marks || entered || hover || selected || pins.length)
  })

  const copies = tree?.byId.get(selected ?? '') ?? []
  const anchor = props.bar && !editing && !drop && !choice ? rectOf([copies[copy.current] ?? copies[0]].filter(Boolean)) : null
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
        <div data-on={props.on || undefined} className="relative overflow-clip rounded-xl bg-mark-foreground" style={{ width: device.width * scale, height }}>
          <iframe
            ref={iframe}
            src={path}
            title={device.name}
            data-device={device.width}
            onLoad={onLoad}
            className="origin-top-left border-0"
            style={{ width: device.width, height: height / scale, transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${shown})` }}
          />
          {!caption && overflow && (
            <Badge variant="destructive" className="absolute top-2 left-2 z-10">
              Шире экрана
            </Badge>
          )}
          {!interactive && (
            <div
              ref={overlay}
              data-overlay={device.width}
              className={cn("absolute inset-0 touch-none select-none", editing && "pointer-events-none", drop && "cursor-grabbing")}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => setHover(null)}
              onDoubleClick={onDoubleClick}
            >
              {marks && [...model.custom, ...model.strays].filter((c) => c.id !== selected).map((c) => outline(c.id, "mark"))}
              {entered && model.components[entered]?.usages.map((id) => outline(id, "scope"))}
              {!editing && !drop && known(hover?.id) && hover.id !== selected && outline(hover.id, "hover")}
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
          )}
        </div>
        {choice && !interactive && (
          <Floating rect={onCanvas(choice.rect)} height={height}>
            <Panel data-choice="" className="w-80 gap-0.5 p-1.5 shadow-lg">
              <PanelNote className="px-2 py-1.5">Этот текст есть в коде в нескольких местах. Какое изменить?</PanelNote>
              <div className="max-h-60 overflow-y-auto">
                {choice.found.map((at) => (
                  <RowButton key={`${at.file}${at.index}`} size="lg" onClick={() => choice.write(at)}>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-foreground">{at.file.split('/').at(-1)}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        строка {at.line}
                        {at.name && `, ${at.name}`}
                      </span>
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
      </div>
    </figure>
  )
}
