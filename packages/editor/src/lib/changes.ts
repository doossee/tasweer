// What others have done on the server, for a person who thinks of the site and not of commits.

/** The title of a change without what the rules of a project put around it: `feat(orders): add filters (#12)`. `where` is the part of the project that it names. */
export function titleOf(title: string): { text: string; where?: string } {
  const [, where, rest] = title.match(/^(?:build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(?:\(([^)]*)\))?!?:\s*(.+)$/i) ?? [undefined, undefined, title]
  const text = rest.replace(/\s*\([#!]\d+\)$/, "")
  return { text: text.charAt(0).toUpperCase() + text.slice(1), ...(where && { where }) }
}

const dayOf = (time: Date) => Math.floor((time.getTime() - time.getTimezoneOffset() * 60_000) / 86_400_000)

/** When it was: the closer, the more exact. */
export function whenOf(at: string, now = new Date()): string {
  const time = new Date(at)
  const ago = dayOf(now) - dayOf(time)
  if (ago === 0 || ago === 1) return `${ago ? "вчера" : "сегодня"} в ${time.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })}`
  return time.toLocaleDateString("ru", { day: "numeric", month: "long", ...(time.getFullYear() !== now.getFullYear() && { year: "numeric" }) })
}
