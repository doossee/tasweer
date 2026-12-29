// An app of Flutter paints on one canvas. Its page in Tasweer has an element for each widget of the project, out of sight: in the same place, with the same
// words and look. What keeps them there is packages/tasweer/src/flutter/app/mirror.js.

/** An element that stands for something on the canvas, and the widgets that it is, the outer ones first. */
type Stand = Element & { tasweer?: string[] }

type Mirror = {
  /** Shows another page of the app, as if its address had been written by hand. */
  go(path: string): void
  /** Lays a paragraph over the canvas, for its words to be written there, and the canvas shows each letter at once. What it returns ends that. */
  lift(dom: Element): (isSaved: boolean) => void
  /** Why the page does not show the code as it is, or what has failed in it. */
  problem: string | null
}
export const mirrorOf = (doc: Document | null | undefined) => (doc?.defaultView as { tasweerMirror?: Mirror } | null | undefined)?.tasweerMirror ?? null

/** Where these elements are. */
export const mirrorRoot = (doc: Document) => doc.getElementById('tasweer-mirror')
export const widgetsAt = (dom: Element) => (dom as Stand).tasweer ?? []

/** Whether the page only stands for what is painted on the canvas. */
export const isMirrored = (dom: Element) => Boolean(mirrorRoot(dom.ownerDocument)?.contains(dom))
