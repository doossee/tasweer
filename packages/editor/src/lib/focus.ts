// After a press with the mouse a button gives the keyboard back to the page: the shortcuts and the
// arrows go on working, and no ring is left on the button. Whoever walks with Tab keeps the place.
const OWN = "[data-slot=popover-content], [data-slot=dialog-content], [role=listbox], [role=menu], [data-keep]"

export function freeKeyboard() {
  let walking = false
  const onKey = (e: KeyboardEvent) => {
    // Over the page Tab goes to the next block, and that is not a walk over the buttons.
    if (e.key === "Tab") setTimeout(() => (walking ||= !e.defaultPrevented))
  }
  const onPointer = () => void (walking = false)
  const onFocus = (e: FocusEvent) => {
    const at = e.target as HTMLElement
    if (walking || !at.matches?.("button") || at.closest(OWN)) return
    setTimeout(() => document.activeElement === at && !walking && at.blur())
  }
  const events = [["keydown", onKey], ["pointerdown", onPointer], ["focusin", onFocus]] as [string, EventListener][]
  for (const [name, listener] of events) window.addEventListener(name, listener, true)
  return () => {
    for (const [name, listener] of events) window.removeEventListener(name, listener, true)
  }
}
