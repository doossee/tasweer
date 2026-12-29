import { mirrorOf } from "@/lib/flutter"
import { lookOf } from "@/lib/tree"

type Point = { x: number; y: number }

async function pressOn(dom: Element, { x, y }: Point) {
  const view = dom.ownerDocument.defaultView as Window & typeof globalThis
  for (const type of ["pointermove", "pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const about = { bubbles: true, cancelable: true, composed: true, view, detail: 1, clientX: x, clientY: y, buttons: type.endsWith("down") ? 1 : 0 }
    dom.dispatchEvent(type.startsWith("pointer") ? new view.PointerEvent(type, { ...about, pointerId: 1, pointerType: "mouse", isPrimary: true }) : new view.MouseEvent(type, about))
    // React does what was asked for before the next one comes.
    await null
  }
}

/** Presses what stands at a point of the site, as the mouse would. The site does not learn that ⌥ was held: a link would be saved to the disk instead of being opened. */
export function pressAt(doc: Document, at: Point) {
  const dom = doc.elementFromPoint(at.x, at.y)
  if (dom) void pressOn(dom, at)
}

const DIALOG = "[role=dialog], [role=alertdialog], dialog"
const isWindow = (layer: Element) => Boolean(layer.matches(DIALOG) || layer.querySelector(DIALOG))
/** Whether it lies over the page and can be seen, or holds what does: libraries put their menus and lists at the end of the page, some in a box of their own. */
const floats = (layer: Element) =>
  [layer, ...layer.children].some((dom) => {
    const { width, height } = dom.getBoundingClientRect()
    return width > 1 && height > 1 && /absolute|fixed/.test(lookOf(dom).position) && dom.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  })
/** The layers of a page, from the lowest, and which of them something is in. */
function layersOf(doc: Document) {
  const layers = [...doc.body.children]
  return { layers, indexOf: (dom?: Element | null) => layers.findIndex((layer) => dom && layer.contains(dom)) }
}

/** Whether a menu, a list or a calendar is open over the page. `app` is something that the app itself has drawn, and not what it has opened. */
export function hasMenu(doc: Document, app?: Element) {
  // Flutter draws its menus itself, and they stay open whoever has the keyboard.
  if (mirrorOf(doc)) return false
  const { layers, indexOf } = layersOf(doc)
  return layers.slice(Math.max(0, indexOf(app)) + 1).some((layer) => floats(layer) && !isWindow(layer))
}

/** Whether something is in the list that a field has opened, which may stand in the page itself. */
const isInListOf = (field: Element | null | undefined, dom: Element | null) =>
  Boolean(dom && field?.getAttribute("aria-controls")?.split(" ").some((id) => field.ownerDocument.getElementById(id)?.contains(dom)))

/**
 * A menu or a list that is open on the site closes when someone goes on beside it, as it does there. What they have pointed at does not hear of the press.
 * @param dom what is at the point
 * @param field the one that was in use there
 * @returns whether they have gone on beside it
 */
export async function leaveOpen(doc: Document, at: Point, dom: Element | null, app?: Element, field?: Element | null) {
  const mirror = mirrorOf(doc)
  if (mirror) {
    mirror.leave(dom, at)
    return false
  }
  const { layers, indexOf } = layersOf(doc)
  const page = Math.max(0, indexOf(app))
  const own = indexOf(dom) < 0 ? page : indexOf(dom)
  // A menu stays with the one that it has opened.
  if (own !== page && !isWindow(layers[own])) return false
  if (!layers.slice(own + 1).some(floats)) return !isInListOf(field, dom)
  await pressOn(layers[own], at)
  return true
}

/** Whether something is there to be pressed. */
export function isPressable(dom: Element | null) {
  return Boolean(dom && (dom.closest("a, button, input, select, summary, label, [tabindex]") || lookOf(dom).cursor === "pointer"))
}
