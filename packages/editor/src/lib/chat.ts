// Where the talk with Claude stands, and how much room it takes.
export const PLACES = [
  { id: "line", label: "Строкой под сайтом" },
  { id: "bottom", label: "Внизу во всю ширину" },
  { id: "left", label: "Слева от сайта" },
] as const
export type ChatPlace = (typeof PLACES)[number]["id"]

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
