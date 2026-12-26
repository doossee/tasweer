// The bridge to the Mac app: packages/desktop/src/preload.cjs.
import type { Session } from "@/lib/api"

export type DesktopProject = {
  root: string
  name: string
  url: string | null
  status: "stopped" | "starting" | "installing" | "running" | "failed"
  error: string
  /** What has to be put right before it can start. */
  needs: "install" | "node" | null
  log: string
  sessions: Session[]
  /** The session that is open in it. */
  session: string | null
  /** Started by the app, and so can be stopped by it. */
  own: boolean
}

export type DesktopState = {
  mac: boolean
  version: string
  /** The list of projects is shown, not the open one. */
  home: boolean
  light: boolean
  active: string | null
  projects: DesktopProject[]
  choice: { folder: string; apps: string[] } | null
  notice: string | null
  /** A newer version: ready to start, or waiting for the person to do something. */
  update: { status: "ready" | "move" | "manual" | "failed"; version: string } | null
  claude: { installed: boolean; signedIn: boolean; busy: boolean } | null
}

export type Desktop = {
  state(): Promise<DesktopState>
  call(name: string, body?: object): Promise<void>
  drop(folder: File): Promise<void>
  onState(listener: (state: DesktopState) => void): () => void
}

/** Inside the app there is one list of projects and one theme button, both outside the editor. */
export const inDesktop = navigator.userAgent.includes("Tasweer/")

/** Lets the app's window be opened, and edited in Tasweer, as an ordinary page. */
function sample(): Desktop {
  const session = (id: string, name: string, status: Session["status"]): Session => ({ id, name, status, branch: `tasweer/${id}`, updated: new Date().toISOString(), edits: 0, tasks: 0, working: false, commit: null })
  let state: DesktopState = {
    mac: true, version: "1.4.0", home: true, light: false, active: null, choice: null, notice: null, update: { status: "ready", version: "1.5.0" },
    claude: { installed: true, signedIn: false, busy: false },
    projects: [
      { root: "/projects/shop", name: "shop", url: null, status: "stopped", error: "", needs: null, log: "", own: true, session: "shapka", sessions: [session("shapka", "Новая шапка", "draft"), session("ceny", "Цены", "applied")] },
      { root: "/projects/cabinet", name: "cabinet", url: null, status: "failed", error: "Зависимости не установлены.", needs: "install", log: "", own: true, session: null, sessions: [] },
    ],
  }
  const listeners = new Set<(state: DesktopState) => void>()
  return {
    state: async () => state,
    async call(name, body) {
      if (name === "open") state = { ...state, home: false, active: (body as { root: string }).root }
      if (name === "home") state = { ...state, home: !state.home || !state.active }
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
