// The panels on the right: which are open as tabs, which is in sight, which stands under it.
export type Tab = "layers" | "props" | "claude" | "changes" | "check" | "system" | "keys"

export type Dock = {
  open: boolean
  tabs: Tab[]
  active: Tab
  /** A second panel under the first: layers over properties, for one. */
  below: Tab | null
  width: number
  /** Takes most of the window, for long code. */
  wide: boolean
}

export const CLOSED: Dock = { open: false, tabs: ["props"], active: "props", below: null, width: 320, wide: false }
export const MIN = 280

export const inSight = (dock: Dock, tab: Tab) => dock.open && (dock.active === tab || dock.below === tab)

export function show(dock: Dock, tab: Tab): Dock {
  if (inSight(dock, tab)) return dock
  // A panel left under a closed one comes back alone.
  const below = dock.open && dock.below !== tab ? dock.below : null
  return { ...dock, open: true, tabs: dock.tabs.includes(tab) ? dock.tabs : [...dock.tabs, tab], active: tab, below }
}

export function close(dock: Dock, tab: Tab): Dock {
  if (dock.below === tab) return { ...dock, below: null }
  const tabs = dock.tabs.filter((t) => t !== tab)
  if (tabs.length) return { ...dock, tabs, active: dock.active === tab ? tabs[Math.max(0, dock.tabs.indexOf(tab) - 1)] : dock.active }
  return dock.below ? { ...dock, tabs: [dock.below], active: dock.below, below: null } : { ...dock, open: false, wide: false }
}

/** The button of a panel: opens it, and pressed again puts it away. */
export function toggle(dock: Dock, tab: Tab): Dock {
  if (!inSight(dock, tab)) return show(dock, tab)
  return dock.below === tab ? { ...dock, below: null, tabs: [...dock.tabs, tab] } : dock.below ? { ...dock, tabs: [...dock.tabs.filter((t) => t !== tab), dock.below], active: dock.below, below: null } : { ...dock, open: false, wide: false }
}

/** Puts the tab in sight under the others. */
export function lower(dock: Dock): Dock {
  const rest = dock.tabs.filter((t) => t !== dock.active)
  const partner = dock.active === "props" ? "layers" : "props"
  const tabs = dock.below ? [...rest, dock.below] : rest.length ? rest : [partner as Tab]
  return { ...dock, tabs, active: tabs.at(-1)!, below: dock.active }
}

/** Takes the lower panel back among the tabs. */
export const raise = (dock: Dock): Dock => (dock.below ? { ...dock, tabs: [...dock.tabs, dock.below], active: dock.below, below: null } : dock)
