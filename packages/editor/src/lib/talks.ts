// Talks with Claude in words: what state each one is in, and what can be taken back.
import type { Task } from "@/lib/api"
import { CALLED, capital } from "@/lib/called"

export const isWorking = (t: Task) => t.status === "running" || t.status === "waiting"

/** One line for each request: of several variants only the first. */
export const requestsOf = (tasks: Task[]) => tasks.filter((t, i) => !t.group || tasks.findIndex((o) => o.group === t.group) === i)

type State = { label: string; tone: "default" | "component" | "custom" | "success" | "destructive" }
const PLACES: Record<string, State> = {
  page: { label: capital(CALLED.at), tone: "success" },
  files: { label: "Записано", tone: "success" },
  off: { label: "Убрано", tone: "default" },
}
export function stateOf(task: Task): State {
  switch (task.status) {
    case "waiting":
      return { label: "Ждёт", tone: "default" }
    case "running":
      return { label: "В работе", tone: "component" }
    case "review":
      return { label: "Готово", tone: "custom" }
    case "answered":
      return { label: "Ответ", tone: "custom" }
    case "failed":
      return task.problem.startsWith("Остановлено") ? { label: "Остановлено", tone: "default" } : { label: "Не вышло", tone: "destructive" }
    case "done":
      return PLACES[task.turns.findLast((t) => t.place)?.place ?? "files"]
  }
}

/** The last answer whose changes are on the page. The earlier ones are under it, so only this one can be taken back. */
export const lastShown = (task: Task) => task.turns.findLastIndex((t) => t.place === "page")

/** Changes when there is something new to read in the talk. */
export const newsOf = (t: Task) => `${t.id}/${t.status}/${t.turns.filter((turn) => turn.answer).length}`
/** Claude has finished, one way or another. Variants show themselves. */
export const isOver = (t: Task) => !t.group && ["answered", "done", "failed"].includes(t.status)

/** The first sentence, for a line that has no room for more. */
export function gist(text: string, most = 120) {
  const line = text.replace(/[`*]/g, "").replace(/\s+/g, " ").trim()
  const first = line.match(/^.{12,}?[.!?…](?=\s|$)/)?.[0] ?? line
  return first.length > most ? `${first.slice(0, most - 1).trimEnd()}…` : first
}
