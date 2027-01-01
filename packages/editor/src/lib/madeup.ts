// What a component cannot do without, made up for its samples: its types tell what a thing is, and the name of a thing what it is about.
import type { Shape, Shapes } from "@/lib/api"
import { reads } from "@/lib/asis"
import { thingWords } from "@/lib/names"

/**
 * What only the page can give: `win` has its own kinds of things, `icon` is one to show and `Icon` what draws one, and `say` has the words for a phrase.
 * With `isFull` things have all that they may have.
 */
export type Means = { win: Pick<typeof globalThis, "Date" | "Map" | "Set">; now: number; icon: unknown; Icon: unknown; say: unknown; isFull?: boolean }

/** One page of one, or a list of one thing, may be nothing to show. */
export const SOME = 3
const DAY = 24 * 60 * 60 * 1000
const PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='100%25' height='100%25' fill='%23c4c4c4'/%3E%3C/svg%3E"

/** `createdAt`, `created_at` and `dateFrom` are moments. What is still to come is after now. */
const IS_MOMENT = /(^|_)(at|on|date|time|today|day|since|until|from|to|deadline|expires|created|updated|started|ended)$|[a-z](At|On|Date|Time|Since|Until|From|To|Deadline)$|^date[A-Z_]/
const IS_AHEAD = /expir|until|deadline|next|end|due|(^|_)to$|To$/i
const momentOf = (name: string, now: number) => now + (IS_AHEAD.test(name) ? SOME : -1) * DAY

type At = { name: string; /** Which one of a list it is in, or is. */ nth: number | null }
const TEXTS: [RegExp, (at: At, now: number) => string][] = [
  // Nothing has gone wrong.
  [/^err(or)?(_?message)?$/i, () => ""],
  [/(^|_)tz$|time_?zone$/i, () => "UTC"],
  [/currency$/i, () => "USD"],
  [/(locale|language|lang)$/i, () => "ru"],
  [IS_MOMENT, ({ name }, now) => new Date(momentOf(name, now)).toISOString()],
  [/e?mail$/i, () => "mail@example.com"],
  [/phone$/i, () => "+1 555 010 99 88"],
  [/(image|photo|picture|avatar|logo|cover|poster|thumbnail|src)(_?url)?$/i, () => PICTURE],
  [/(url|href|link)$/i, () => "#"],
  [/colou?r$/i, () => "#8b8b8b"],
  [/(^|_)(id|uuid|guid)$|[a-z](Id|ID|Uuid)$/, ({ nth }) => `${(nth ?? 0) + 1}f2b6c1e-8a4d-4c39-9b57-3d0e6a7c5f10`],
  [/(code|key|slug|number|plate|serial)$/i, ({ nth }) => `A-10${(nth ?? 0) + 1}`],
  [/(status|state)$/i, () => "active"],
]
const NUMBERS: [RegExp, (at: At, now: number) => number][] = [
  [/(percent|progress)/i, () => 60],
  [/(ratio|share|opacity)$/i, () => 0.6],
  [/year$/i, (_, now) => new Date(now).getFullYear()],
  [/^month$/i, () => 1],
  [/^now$|_ms$|[a-z]Ms$/, (_, now) => now],
  [/(^|_)(at|date|time|timestamp)$|[a-z](At|Date|Time|Timestamp)$/, ({ name }, now) => momentOf(name, now)],
  // Money is often counted in its smallest coins.
  [/(amount|price|total|sum|cost|balance|revenue|fee|paid|due|minor|cents|tiyn)$/i, () => 120000],
]
const byName = <T>(list: [RegExp, (at: At, now: number) => T][], at: At, now: number) => list.find(([name]) => name.test(at.name))?.[1](at, now)

/** What is said in the place of words that only a page has: what they are about. Those of a list are told from each other. */
function wordsFor({ name, nth }: At): string {
  const parts = name.replace(/_+([a-zA-Z0-9])/g, (_, c) => c.toUpperCase()).split(/(?=[A-Z][a-z])/).map((part) => part.charAt(0).toLowerCase() + part.slice(1))
  // `labelFor` gives a label.
  const about = parts.length > 1 && /^(for|of|by)$/.test(parts.at(-1)!) ? parts.at(-2)! : parts.at(-1)!
  // One header is that of a page, and many are those of columns.
  const words = about === "header" && nth !== null ? "Колонка" : (thingWords(about) ?? "Текст")
  return nth === null ? words : `${words} ${nth + 1}`
}
/** What a component may do is what there is to see of it. */
const IS_ALLOWED = /^(can|may|has|allow|enable|show|with)([A-Z_]|$)|^(is[A-Z]?)?(on|enabled|allowed|visible|editable)$/i
const OWN = /^(children|className|style|ref|key)$/
/** Names for what only those who use a component have names for: a tab among tabs, or what is in the columns of a table. */
const NAMES = ["first", "second", "third"]
const isAction = (name: string) => /^(on|set|handle)[A-Z]/.test(name)

/** One thing of this shape. A list has several, and those in the things of a list fewer. */
export function madeUp(shape: Shape | null, at: At, means: Means): unknown {
  if (!shape) return undefined
  const { name } = at
  const deeper = (one: Shape | null, nth = at.nth) => madeUp(one, { name, nth }, means)
  switch (shape.is) {
    case "text":
      return byName(TEXTS, at, means.now) ?? wordsFor(at)
    case "number":
      return byName(NUMBERS, at, means.now) ?? SOME
    case "flag":
      return IS_ALLOWED.test(name)
    case "one":
      return shape.value
    case "date":
      return new means.win.Date(momentOf(name, means.now))
    case "words":
      return means.say
    case "block":
      return /icon$/i.test(name) ? means.icon : wordsFor(at)
    case "drawing":
      return means.Icon
    case "other":
      return undefined
    case "pick":
      return NAMES[at.nth ?? 0]
    case "record":
      return { id: String((at.nth ?? 0) + 1), ...fieldsOf(shape.of, means, at.nth ?? 0), ...Object.fromEntries(NAMES.map((name, i) => [name, `${wordsFor({ name: "value", nth: at.nth ?? 0 })}.${i + 1}`])) }
    case "map":
      return new means.win.Map()
    case "set":
      return new means.win.Set([deeper(shape.of, 0)].filter((one) => one !== undefined))
    case "list":
      return shape.of ? Array.from({ length: at.nth === null ? SOME : 1 }, (_, i) => deeper(shape.of, i)) : []
    case "row":
      return shape.of.map((one) => deeper(one))
    case "thing":
      return fieldsOf(shape.of, means, at.nth)
    case "call": {
      if (isAction(name)) return () => {}
      // Of the columns each shows its own, and what is about the whole row knows it from the others.
      if (shape.reads) return reads(at.nth === null ? "id" : NAMES[at.nth])
      if (/^(t|tr|translate)$/.test(name)) return means.say
      const given = deeper(shape.of)
      // What puts something into words says that itself.
      return (one: unknown) => (shape.of?.is === "text" && ["string", "number"].includes(typeof one) ? String(one) : given)
    }
  }
}
/** What a thing has, by name. */
const fieldsOf = (shapes: Shapes, means: Means, nth: number | null): Record<string, unknown> =>
  Object.fromEntries(Object.entries(shapes).flatMap(([name, shape]) => (shape.optional && !means.isFull ? [] : [[name, madeUp(shape, { name, nth }, means)]])))
const ownOnly = (shapes: Shapes) => Object.fromEntries(Object.entries(shapes).filter(([name]) => !OWN.test(name)))
/** What a component is told. What stands between its tags, and what is only about one copy of it, is told in another way. */
export const madeUpAll = (shapes: Shapes, means: Means) => fieldsOf(ownOnly(shapes), means, null)

/** So many things are made up at most for a block that goes into the code. */
const MOST = 16
/** Whether all that a component cannot do without can be made up and written into the code. */
export function canWrite(shapes: Shapes): boolean {
  let left = MOST
  const all = (shapes: Shapes) => Object.entries(shapes).every(([name, one]) => one.optional || can(one, name))
  const can = (shape: Shape | null, name: string): boolean => {
    switch (shape?.is) {
      case "text":
      case "number":
      case "flag":
      case "one":
      case "date":
      case "pick":
        return left-- > 0
      case "record":
        return left-- > 0 && all(shape.of)
      case "block":
        return !/icon$/i.test(name) && left-- > 0
      case "call":
        return isAction(name) || Boolean(shape.reads)
      case "list":
        return can(shape.of, name)
      case "row":
        return shape.of.every((one) => can(one, name))
      case "thing":
        return all(shape.of)
      default:
        return false
    }
  }
  return all(ownOnly(shapes))
}
