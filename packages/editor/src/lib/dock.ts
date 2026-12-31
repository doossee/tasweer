// The panel on the right, with tabs. Two things are always in it, the others are opened beside them and closed.
export type Tab = "props" | "layers" | "changes" | "skin" | "about" | "check" | "system" | "keys"

export const MAIN: Tab[] = ["props", "layers"]
export const isMain = (tab: Tab) => MAIN.includes(tab)

export type Dock = {
  open: boolean
  active: Tab
  /** Tabs that have been opened beside the two. */
  more?: Tab[]
  /** What a tab gives its place back to. With nothing, the panel closes with it. */
  back: Tab | null
  /** Layers stand over properties instead of taking turns. */
  both: boolean
  width: number
  /** Takes most of the window, for long code. */
  wide: boolean
}

export const CLOSED: Dock = { open: false, active: "props", more: [], back: null, both: false, width: 320, wide: false }
export const MIN = 280

/** A panel that was kept before there were tabs has none of them, but may stand on one. */
export const moreOf = ({ more = [], active }: Dock) => (isMain(active) || more.includes(active) ? more : [...more, active])
export const isBoth = (dock: Dock) => dock.both && isMain(dock.active)
export const inSight = (dock: Dock, tab: Tab) => dock.open && (dock.active === tab || (isBoth(dock) && isMain(tab)))

export function show(dock: Dock, tab: Tab): Dock {
  if (inSight(dock, tab)) return dock
  return { ...dock, open: true, active: tab, more: isMain(tab) || moreOf(dock).includes(tab) ? moreOf(dock) : [...moreOf(dock), tab], back: isMain(tab) || !dock.open ? null : dock.active }
}

/** Something was pressed on the site: whatever else is open gives its place to the properties. */
export const attend = (dock: Dock): Dock => (dock.open && !isMain(dock.active) ? { ...show(dock, "props"), wide: false } : dock)

/** A closed panel opens next time on what is always in it, with its tabs beside. */
export const hide = (dock: Dock): Dock => ({ ...dock, open: false, wide: false, more: moreOf(dock), active: isMain(dock.active) ? dock.active : "props", back: null })

/** Takes a tab away. One that is not in sight leaves the others as they are. */
export function close(dock: Dock, tab: Tab): Dock {
  const more = moreOf(dock).filter((t) => t !== tab)
  const back = dock.back === tab ? null : dock.back
  if (!inSight(dock, tab)) return { ...dock, more, back }
  if (isMain(tab)) return hide(dock)
  return dock.back && (isMain(dock.back) || more.includes(dock.back)) ? { ...dock, more, active: dock.back, back: null } : hide({ ...dock, more, active: "props" })
}

/** The shortcut of a panel: opens it, and pressed again puts it away. */
export const toggle = (dock: Dock, tab: Tab): Dock => (inSight(dock, tab) ? close(dock, tab) : show(dock, tab))
