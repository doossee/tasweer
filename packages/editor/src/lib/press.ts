/** Presses what stands at a point of the site, as the mouse would. The site does not learn that ⌥ was held: a link would be saved to the disk instead of being opened. */
export async function pressAt(doc: Document, x: number, y: number) {
  const dom = doc.elementFromPoint(x, y)
  const { MouseEvent, PointerEvent } = doc.defaultView as Window & typeof globalThis
  for (const type of ["pointermove", "pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const about = { bubbles: true, cancelable: true, composed: true, view: doc.defaultView, detail: 1, clientX: x, clientY: y, buttons: type.endsWith("down") ? 1 : 0 }
    dom?.dispatchEvent(type.startsWith("pointer") ? new PointerEvent(type, { ...about, pointerId: 1, pointerType: "mouse", isPrimary: true }) : new MouseEvent(type, about))
    // React does what was asked for before the next one comes.
    await null
  }
}

/** Whether something is there to be pressed. */
export function isPressable(dom: Element | null) {
  return Boolean(dom && (dom.closest("a, button, input, select, summary, label, [tabindex]") || dom.ownerDocument.defaultView!.getComputedStyle(dom).cursor === "pointer"))
}
