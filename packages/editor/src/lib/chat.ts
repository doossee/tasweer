// Where the talk with Claude stands, and how much room it takes.
import { CALLED } from "@/lib/called"
import { readKept, useKept } from "@/lib/kept"

export const PLACES = [
  { id: "line", label: `Строкой под ${CALLED.by}` },
  { id: "bottom", label: "Внизу во всю ширину" },
  { id: "left", label: `Слева от ${CALLED.of}` },
] as const
export type ChatPlace = (typeof PLACES)[number]["id"]

/** Which Claude does the work. The names are the ones Claude Code knows. */
export const MODELS = [
  { id: "", label: "Как в Claude Code", about: "" },
  { id: "opus", label: "Opus", about: "вдумчивее" },
  { id: "sonnet", label: "Sonnet", about: "быстрее" },
  { id: "haiku", label: "Haiku", about: "самая быстрая" },
] as const

const MODEL = "claude-model"
export const useModel = () => useKept<string>(MODEL, "")
/** The one that has been chosen in the chat, for requests that are made elsewhere. */
export const chosenModel = () => readKept<string>(MODEL, "")

export type Chat = {
  /** It stands in sight unless it was sent away. */
  hidden: boolean
  place: ChatPlace
  height: number
  width: number
  /** Takes about half of the window. */
  wide: boolean
}

export const CHAT: Chat = { hidden: false, place: "line", height: 240, width: 340, wide: false }
export const MIN_HEIGHT = 180
export const MIN_WIDTH = 300
