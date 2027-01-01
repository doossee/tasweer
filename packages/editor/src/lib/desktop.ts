// The bridge to the Mac app: packages/desktop/src/preload.cjs.
import { useEffect, useState } from "react"

import type { Session } from "@/lib/api"
import type { OwnKeys } from "@/lib/keys"

export type DesktopProject = {
  root: string
  name: string
  url: string | null
  status: "stopped" | "starting" | "installing" | "running" | "failed"
  /** What a start that takes long is at. */
  step: string
  error: string
  /** What has to be put right before it can start. */
  needs: "install" | "upgrade" | "generate" | "node" | "flutter" | null
  log: string
  sessions: Session[]
  /** The session that is open in it. */
  session: string | null
  /** Started by the app, and so can be stopped by it. */
  own: boolean
}

export type DesktopState = {
  /** The Mac's window buttons stand in the corner. In full screen they do not. */
  lights: boolean
  version: string
  /** The list of projects is in sight. */
  sidebar: boolean
  /** The keyboard was last used in the list, not in the editor. */
  list: boolean
  /** Shortcuts the person has changed. */
  keys: OwnKeys
  light: boolean
  active: string | null
  projects: DesktopProject[]
  choice: { folder: string; apps: string[] } | null
  notice: string | null
  /** A newer version: ready to start, or waiting for the person to do something. */
  update: { status: "loading" | "ready" | "move" | "manual" | "failed"; version: string; percent?: number } | null
  claude: { installed: boolean; signedIn: boolean; busy: boolean } | null
}

export type Desktop = {
  state(): Promise<DesktopState>
  /** A menu answers with what was chosen in it. */
  call(name: string, body?: object): Promise<unknown>
  /** A folder to open, or pictures for Claude. */
  drop(...files: File[]): Promise<void>
  onState(listener: (state: DesktopState) => void): () => void
}

/** Inside the app the list of projects and the theme button belong to the window, not to the editor. */
export const inDesktop = navigator.userAgent.includes("Tasweer/")

/** What the app's window tells the editor in it: is the list of projects in sight, and do the Mac's window buttons stand over the corner. */
export type Frame = { sidebar: boolean; lights: boolean; /** The list has the keyboard. */ list?: boolean; /** No room for the list and a panel together. */ tight?: boolean; /** A newer version that waits for a press. */ update?: DesktopState["update"] }
const frame = () => (window as { tasweerFrame?: Frame }).tasweerFrame ?? { sidebar: true, lights: false }

/** The window's answer to a request for a picture of the page. */
export const CAPTURING = "tasweer-shot"
/** Pictures that were let go over the list of projects. */
export const GIVEN = "tasweer-pictures"
/** The person has come back to the window from another app, to whichever part of it. */
export const BACK = "tasweer-back"

/** Where menus may open: in the app the list lies over the left of the page, and would cover them. */
export const menuRoom = () => ({ top: 8, right: 8, bottom: 8, left: inDesktop && frame().sidebar ? 264 : 8 })

export function useFrame() {
  const [value, setValue] = useState(frame)
  useEffect(() => {
    const onFrame = () => setValue(frame())
    onFrame()
    window.addEventListener("tasweer-frame", onFrame)
    return () => window.removeEventListener("tasweer-frame", onFrame)
  }, [])
  return value
}

/**
 * The editor shares its page's origin with the site, so it gets no bridge to the app: only these few
 * harmless words, which the window takes from an address that never opens.
 */
export const tell = (word: "sidebar" | "list/enter" | "list/leave" | "room/on" | "room/off" | "bare/on" | "bare/off" | "install" | "update" | "claude" | "ready" | "front") => void (inDesktop && window.open(`tasweer://${word}`))

/** Lets the app's window be opened, and edited in Tasweer, as an ordinary page. */
function sample(): Desktop {
  const session = (id: string, name: string, status: Session["status"]): Session => ({ id, name, status, branch: `tasweer/${id}`, updated: new Date().toISOString(), edits: 0, tasks: 0, working: false, commit: null, sent: null })
  let state: DesktopState = {
    lights: true, version: "1.4.0", sidebar: true, list: true, keys: {}, light: false, active: null, choice: null, notice: null, update: { status: "ready", version: "1.5.0" },
    claude: { installed: true, signedIn: false, busy: false },
    projects: [
      { root: "/projects/shop", name: "shop", url: null, status: "stopped", error: "", needs: null, step: "", log: "", own: true, session: "shapka", sessions: [session("shapka", "Новая шапка", "draft"), session("ceny", "Цены", "applied")] },
      { root: "/projects/cabinet", name: "cabinet", url: null, status: "failed", error: "Зависимости не установлены.", needs: "install", step: "", log: "", own: true, session: null, sessions: [] },
    ],
  }
  const listeners = new Set<(state: DesktopState) => void>()
  return {
    state: async () => state,
    async call(name, body) {
      if (name === "open") state = { ...state, active: (body as { root: string }).root }
      if (name === "sidebar") state = { ...state, sidebar: !state.sidebar }
      if (name === "renameSet" || name === "removeSet") {
        const { root, id, name } = body as { root: string; id: string; name?: string }
        state = { ...state, projects: state.projects.map((p) => (p.root === root ? { ...p, sessions: p.sessions.flatMap((s) => (s.id !== id ? s : name ? { ...s, name } : [])) } : p)) }
      }
      listeners.forEach((l) => l(state))
    },
    drop: async () => {},
    onState(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const desktop: Desktop = (window as { desktop?: Desktop }).desktop ?? sample()
