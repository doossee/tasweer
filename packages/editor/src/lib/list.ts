// The list of projects as an area of the window. In a browser it is a part of the editor's page, in the app it belongs to the window.
import { useCallback, useState } from "react"

import { inDesktop, tell, useFrame } from "@/lib/desktop"

export type Area = "list" | "site" | "panel"

export type List = {
  shown: boolean
  /** Takes about half of the window. */
  grown: boolean
  /** The keyboard was last used in it. */
  active: boolean
  toggle(): void
  grow(): void
  shrink(): void
  /** Brings it into sight and makes it the active area. */
  enter(): void
  leave(): void
  /** Panels have taken room from the site, or given it back. */
  room(taken: boolean): void
  /** Nothing but the site is left on screen. */
  bare(on: boolean): void
}

/** Same as in the app's window (packages/desktop/src/main.js). */
const TIGHT = 1560

/** The list steps aside while panels need the room, unless it was asked back. */
function usePageList(): List {
  const [wanted, setWanted] = useState(() => localStorage.getItem("tasweer-sidebar") !== "off")
  const [bare, setBare] = useState(false)
  const [aside, setAside] = useState(false)
  const [grown, setGrown] = useState(false)
  const [active, setActive] = useState(false)
  const shown = wanted && !bare && !aside
  const want = (on: boolean) => {
    setAside(false)
    setWanted(on)
    setActive(on)
    if (!on) setGrown(false)
    localStorage.setItem("tasweer-sidebar", on ? "on" : "off")
  }
  const room = useCallback((taken: boolean) => {
    const tight = taken && window.innerWidth < TIGHT
    setAside(tight)
    if (tight) setGrown(false)
  }, [])
  return {
    shown,
    grown: shown && grown,
    active: shown && active,
    toggle: () => want(!shown),
    grow() {
      want(true)
      setGrown(!(shown && grown))
    },
    shrink: () => setGrown(false),
    enter: () => want(true),
    leave: () => setActive(false),
    room,
    bare: setBare,
  }
}

function useWindowList(): List {
  const { sidebar, grown, list } = useFrame()
  return {
    shown: sidebar,
    grown: sidebar && Boolean(grown),
    active: sidebar && Boolean(list),
    toggle: () => tell("sidebar"),
    grow: () => tell("list/grow"),
    shrink: () => tell("list/shrink"),
    enter: () => tell("list/enter"),
    leave: () => tell("list/leave"),
    room: (taken) => tell(taken ? "room/on" : "room/off"),
    bare: (on) => tell(on ? "bare/on" : "bare/off"),
  }
}

export const useList = inDesktop ? useWindowList : usePageList
