// A block that is dragged goes along under the pointer: a copy of it, made small enough to see the page behind it.
import { isClear } from "@/lib/colors"
import { liken, outerOf, paperUnder, quietTag } from "@/lib/samples"
import { lookOf } from "@/lib/tree"

export type Ghost = { go(x: number, y: number): void; /** Whether the block itself stays, and only a copy of it goes. */ stay(on: boolean): void; leave(): void }

/** More of it is not copied, and it is carried as it stands: pale. */
const MOST = 1500
/** The largest copy, in pixels of the site. */
const [WIDE, HIGH] = [360, 220]
const SOON = 160
const PALE = 0.35
const LIFTED = "0 6px 20px rgb(0 0 0 / 0.2)"
/** They would do something once more, or do it to the page. */
const DOING = "script, iframe, object, embed, audio, video, dialog"

function copyOf(dom: Element): HTMLElement | null {
  const all = [dom, ...dom.querySelectorAll("*")]
  if (all.length > MOST || dom.matches(DOING) || all.some(({ localName, ownerDocument }) => localName.includes("-") && ownerDocument.defaultView!.customElements.get(localName))) return null
  const copy = dom.cloneNode(true) as HTMLElement
  const [drawn, blank] = [dom, copy].map((one) => [...one.querySelectorAll("canvas")])
  blank.forEach((canvas, i) => canvas.width && canvas.height && canvas.getContext("2d")?.drawImage(drawn[i], 0, 0))
  for (const one of [copy, ...copy.querySelectorAll("*")]) {
    // Another radio button of the same name would take the choice away from the one on the page.
    for (const name of ["data-tsv", "name", "autofocus"]) one.removeAttribute(name)
    if (one !== copy && one.matches(DOING)) one.remove()
  }
  const { left, top, width, height } = dom.getBoundingClientRect()
  const { display, backgroundColor, backgroundImage, borderRadius } = lookOf(dom)
  const isRow = display === "table-row"
  const look: Record<string, string> = { position: "absolute", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, "min-width": "0", "max-width": "none", "max-height": "none", margin: "0", "box-sizing": "border-box", "box-shadow": LIFTED, ...(isRow && { display: "flex" }) }
  // Words alone would be read together with those that they are carried over.
  if (isClear(backgroundColor) && backgroundImage === "none") Object.assign(look, { "background-color": paperUnder(dom, dom.ownerDocument), "border-radius": borderRadius === "0px" ? "6px" : borderRadius })
  for (const [name, value] of Object.entries(look)) copy.style.setProperty(name, value, "important")
  // The cells of a row are as wide as its table makes them.
  if (isRow) [...copy.children].forEach((cell, i) => (cell as HTMLElement).style.setProperty("flex", `0 0 ${dom.children[i].getBoundingClientRect().width}px`))
  return copy
}

/** Lifts a block off its page at the point where it is held. It stays pale in its place until it is let go. */
export function lift(doms: Element[], held: { x: number; y: number }): Ghost {
  const doc = doms[0].ownerDocument
  let pale: Animation[] = []
  let stays: boolean | null = null
  const stay = (on: boolean) => {
    if (on === stays) return
    stays = on
    pale.forEach((one) => one.cancel())
    pale = on ? [] : doms.map((dom) => dom.animate({ opacity: [PALE, PALE] }, { duration: 1, fill: "forwards" }))
  }
  stay(false)
  const holder = doc.createElement("tasweer-carried")
  const style = doc.createElement("style")
  // What appears by itself would begin to appear once more.
  style.textContent = "tasweer-carried * { animation: none !important; transition: none !important }"
  Object.assign(holder.style, { position: "fixed", inset: "0", display: "block", zIndex: "2147483647", pointerEvents: "none", transformOrigin: `${held.x}px ${held.y}px` })
  let inner: HTMLElement = holder
  for (const one of outerOf(doms[0])) {
    const wrap = doc.createElement(quietTag(one))
    liken(wrap, one)
    inner.append(wrap)
    inner = wrap
  }
  const copies = doms.flatMap((dom) => copyOf(dom) ?? [])
  inner.append(...copies)
  holder.append(style)
  if (copies.length) doc.body.append(holder)
  const rects = doms.map((dom) => dom.getBoundingClientRect())
  const [width, height] = [Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left)), Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top))]
  const small = Math.min(1, WIDE / width, HIGH / height)
  holder.animate({ scale: [1, small], opacity: [1, 0.85] }, { duration: SOON, easing: "ease-out", fill: "forwards" })
  // Moved by an animation, it does not count as a change of the page.
  const flight = holder.animate({ translate: ["0 0", "0 0"] }, { duration: 1, fill: "forwards" })
  return {
    go: (x, y) => (flight.effect as KeyframeEffect).setKeyframes({ translate: Array(2).fill(`${x - held.x}px ${y - held.y}px`) }),
    stay,
    leave() {
      stay(true)
      if (!holder.isConnected) return
      holder.animate({ opacity: [0.85, 0] }, { duration: SOON, fill: "forwards" }).onfinish = () => holder.remove()
    },
  }
}
