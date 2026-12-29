/** What the site's own tools lay over the page when it does not work. */
export interface Complaint {
  el: HTMLElement
  /** Empty when they only keep a note at hand, and the page is as it was. */
  message: string
  /** The code itself is wrong, whatever the page shows. */
  built: boolean
}

const OPEN = '[data-nextjs-dialog-overlay]:not([data-rendered="false"])'

/** What has to be watched to see them come and go, for nothing changes on the page itself. */
export const COMPLAINING: MutationObserverInit = { childList: true, subtree: true, attributeFilter: ["data-rendered"] }

export function complaintIn(d: Document): Complaint | null {
  const el = d.querySelector<HTMLElement>("vite-error-overlay, nextjs-portal")
  if (!el) return null
  const said = (selector: string) => el.shadowRoot?.querySelector(selector)?.textContent?.trim() ?? ""
  if (el.localName === "vite-error-overlay") return { el, message: said(".message-body"), built: true }
  // It is made in advance, before somebody opens it.
  if (!el.shadowRoot?.querySelector(OPEN)) return { el, message: "", built: false }
  const built = said("#nextjs__container_errors_label").startsWith("Build Error")
  // The place in the code stands beside the words, and in the oldest versions all of it is one text.
  const place = built ? said("[data-nextjs-codeframe] [data-text]") || said("[data-nextjs-terminal]") : ""
  return { el, message: `${said("#nextjs__container_errors_desc")} ${place}`.trim(), built }
}

type Told = Window & { tasweerState?: object; tasweerFault?: string }

/** The page shows no data, an error or a wait because it was asked to, see states.ts. */
export const isPosed = (d: Document) => Boolean((d.defaultView as Told | null)?.tasweerState)

/** An error that React has caught before the editor could listen, see packages/tasweer/src/next/page.js. */
export const FAULT = "tasweer-fault"
export const faultIn = (d: Document) => (d.defaultView as Told | null)?.tasweerFault
