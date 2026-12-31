// The list of projects as an area of the window. In a browser it is a part of the editor's page, in the app it belongs to the window.
import { useCallback, useEffect, useRef, useState } from "react"

import { inDesktop, tell, useFrame } from "@/lib/desktop"
import { keyOf } from "@/lib/kept"

export type Area = "list" | "site" | "panel" | "chat"

export type List = {
  shown: boolean
  /** The keyboard was last used in it. */
  active: boolean
  toggle(): void
  /** Brings it into sight and makes it the active area. */
  enter(): void
  leave(): void
  /** Panels have taken room from the site, or given it back. */
  room(taken: boolean): void
  /** Nothing but the site is left on screen. */
  bare(on: boolean): void
  /** The window has no room for the list and a panel together. */
  tight: boolean
}

/** Same as in the app's window (packages/desktop/src/main.js). */
const TIGHT = 1240

/** The list steps aside while panels need the room, unless it was asked back. */
function usePageList(): List {
  const [wanted, setWanted] = useState(() => localStorage.getItem(keyOf("sidebar")) !== "off")
  const [bare, setBare] = useState(false)
  const [aside, setAside] = useState(false)
  const [active, setActive] = useState(false)
  const shown = wanted && !bare && !aside
  const want = (on: boolean) => {
    setAside(false)
    setWanted(on)
    setActive(on)
    localStorage.setItem(keyOf("sidebar"), on ? "on" : "off")
  }
  const [tight, setTight] = useState(() => window.innerWidth < TIGHT)
  const crowded = useRef(false)
  const room = useCallback((taken: boolean) => {
    crowded.current = taken
    setAside(taken && window.innerWidth < TIGHT)
  }, [])
  useEffect(() => {
    let was = window.innerWidth < TIGHT
    const onResize = () => {
      const is = window.innerWidth < TIGHT
      if (is === was) return
      was = is
      setTight(is)
      setAside(is && crowded.current)
    }
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  return {
    shown,
    active: shown && active,
    toggle: () => want(!shown),
    enter: () => want(true),
    leave: () => setActive(false),
    room,
    bare: setBare,
    tight,
  }
}

function useWindowList(): List {
  const { sidebar, list, tight } = useFrame()
  return {
    shown: sidebar,
    active: sidebar && Boolean(list),
    toggle: () => tell("sidebar"),
    enter: () => tell("list/enter"),
    leave: () => tell("list/leave"),
    room: (taken) => tell(taken ? "room/on" : "room/off"),
    bare: (on) => tell(on ? "bare/on" : "bare/off"),
    tight: Boolean(tight),
  }
}

export const useList = inDesktop ? useWindowList : usePageList
