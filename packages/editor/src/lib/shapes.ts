// How round the corners of a whole app are: of its cards, buttons and fields, and of what its code has a name for. What each of them is now, and the places that a change of it goes to.
import { classKey, tokens } from "tasweer/classes"

import type { Edit, Model, ShapeValue, SkinShape, Theme } from "@/lib/api"
import { stepBy } from "@/lib/properties"
import type { Tree } from "@/lib/tree"

const PROPERTY = "/radius"
const PREFIX = "rounded-"
/** Two of one kind may be as round as each of them likes. */
const MIXED = "разное"

/** What the code says of the corners, as a class. */
export const roundOf = ({ classes }: Pick<ShapeValue, "classes">) => (tokens(classes) as string[]).find((cls) => classKey(cls) === PROPERTY) ?? ""
/** What stands in the field while the code says nothing, or several things: how round Flutter makes them. */
export const usualOf = ({ isMixed, usual }: ShapeValue, theme: Theme) => (isMixed ? MIXED : usual ? (stepBy("radius", PREFIX + usual, theme)?.name ?? usual) : "")

/** The size that a look names for its corners: `rounded-AppRadius.card`. */
const nameIn = (classes: string) => roundOf({ classes }).match(/^rounded-([A-Za-z_]\w*\.\w+)$/)?.[1]
/** Which corners of the whole app a block has, when it says none of its own or names a size that the whole app goes by. */
export function shapeOf(shapes: SkinShape[] = [], { tag }: { tag: string }, classes: string): string | null {
  const name = roundOf({ classes }) ? nameIn(classes) : shapes.find(({ tags }) => tags?.includes(tag))?.name
  return shapes.some((one) => one.name === name) ? name! : null
}

/** Which of them something on the page of an app has. */
export function shapesOn({ byId }: Pick<Tree, "byId">, { elements }: Pick<Model, "elements">, shapes: SkinShape[], theme: string): Set<string> {
  const all = [...byId.keys()].flatMap((id) => elements[id] ?? [])
  const tags = new Set(all.map(({ tag }) => tag))
  const named = new Set(all.flatMap(({ className }) => nameIn(className?.classes ?? "") ?? []))
  return new Set(shapes.flatMap((one) => (one.tags?.some((tag) => tags.has(tag)) || named.has(one.name) || named.has(one.values[theme]?.of ?? "") ? [one.name] : [])))
}

/** How many blocks of such a kind the code has, and how many of them have corners of their own: those stay as they are. */
export function ownAmong({ elements }: Pick<Model, "elements">, { tags = [] }: SkinShape): { all: number; own: number } {
  const all = Object.values(elements).filter(({ tag }) => tags.includes(tag))
  return { all: all.length, own: all.filter(({ className }) => className && (roundOf(className) || className.busy?.includes("radius"))).length }
}

type Spot = Pick<ShapeValue["at"][number], "file" | "way">
const keyOf = ({ file, way }: Spot) => `${file} ${way}`
const unique = (spots: Spot[]): Spot[] => [...new Map(spots.map(({ file, way }) => [keyOf({ file, way }), { file, way }])).values()]
/** What a person sees of one: two that are as round are the same, whoever has said so. */
const gist = ({ classes, usual, isMixed }: ShapeValue) => (isMixed ? MIXED : classes || PREFIX + usual)
/**
 * Where a change of corners goes to: all the places that say it, and those of the other theme too where that has the same. Of several kinds each goes its own way.
 * @param theme the one that is looked at
 */
export function spotsOf({ values, parts }: SkinShape, theme: string): { spots: Spot[]; /** Only this theme gets it. */ isAlone?: boolean } {
  const own = values[theme]
  if (parts) {
    const each = parts.filter((part) => part.values[theme]).map((part) => spotsOf(part, theme))
    return { spots: unique([...own.at, ...each.flatMap(({ spots }) => spots)]), ...(each.every(({ isAlone }) => isAlone) && { isAlone: true }) }
  }
  const others = Object.entries(values).flatMap(([id, value]) => (id === theme ? [] : [value]))
  const alike = others.filter((other) => !other.busy.length && gist(other) === gist(own))
  const spots = unique([own, ...alike].flatMap(({ at }) => at))
  const mine = new Set(own.at.map(keyOf))
  const isAlone = others.length > 0 && !alike.length && !others.some(({ at }) => at.some((one) => mine.has(keyOf(one))))
  return { spots, ...(isAlone && { isAlone }) }
}

/** The edits that corners can take back by themselves. Where several kinds were changed together that is only for all of them. */
export function editsOn({ edits }: Pick<Model, "edits">, { values }: SkinShape, theme: string): Edit[] {
  const placesOf = (all: ShapeValue[]) => new Set(all.flatMap(({ at }) => at.map(keyOf)))
  const [mine, all] = [placesOf([values[theme]]), placesOf(Object.values(values))]
  const isIn = (edit: Edit, places: Set<string>) => edit.type === "style" && places.has(keyOf(edit))
  return edits.filter((edit) => isIn(edit, mine) && edits.every((other) => !edit.pair || other.pair !== edit.pair || isIn(other, all)))
}

/** Numbers without the names that the code has for some. Where a name gets another size no other one is offered: it might lead back to that. */
export function numbersOf(theme: Theme): Theme {
  return { ...theme, radius: Object.fromEntries(Object.entries(theme.radius).map(([code, size]) => [typeof size === "number" ? String(size) : code, size])) }
}
