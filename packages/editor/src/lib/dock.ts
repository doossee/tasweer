// The panel on the right. Two things are always at hand in it, the rest comes for a while and goes.
export type Tab = "props" | "layers" | "changes" | "skin" | "about" | "check" | "system" | "keys"

export const MAIN: Tab[] = ["props", "layers"]
const isMain = (tab: Tab) => MAIN.includes(tab)

export type Dock = {
  open: boolean
  active: Tab
  /** What a passing panel gives its place back to. With nothing, the panel closes with it. */
  back: Tab | null
  /** Layers stand over properties instead of taking turns. */
  both: boolean
  width: number
  /** Takes most of the window, for long code. */
  wide: boolean
}

export const CLOSED: Dock = { open: false, active: "props", back: null, both: false, width: 320, wide: false }
export const MIN = 280

export const isBoth = (dock: Dock) => dock.both && isMain(dock.active)
export const inSight = (dock: Dock, tab: Tab) => dock.open && (dock.active === tab || (isBoth(dock) && isMain(tab)))

export function show(dock: Dock, tab: Tab): Dock {
  if (inSight(dock, tab)) return dock
  return { ...dock, open: true, active: tab, back: isMain(tab) || !dock.open ? null : isMain(dock.active) ? dock.active : dock.back }
}

/** Something was pressed on the site: a panel that is open for a while gives its place to the properties. */
export const attend = (dock: Dock): Dock => (dock.open && !isMain(dock.active) ? { ...show(dock, "props"), wide: false } : dock)

/** A closed panel opens next time on what is always in it. */
export const hide = (dock: Dock): Dock => ({ ...dock, open: false, wide: false, active: isMain(dock.active) ? dock.active : "props", back: null })

export const close = (dock: Dock, tab: Tab): Dock => (!inSight(dock, tab) ? dock : dock.back ? { ...dock, active: dock.back, back: null } : hide(dock))

/** The shortcut of a panel: opens it, and pressed again puts it away. */
export const toggle = (dock: Dock, tab: Tab): Dock => (inSight(dock, tab) ? close(dock, tab) : show(dock, tab))
