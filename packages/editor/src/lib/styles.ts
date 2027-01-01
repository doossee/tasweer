// The styles of text of a whole app: what each of them is now, as its code says it or as Flutter has it, and the places that a change of it goes to.
import { classKey, tokens } from "tasweer/classes"

import type { Model, SkinPlace, SkinStyle, StyleValue, Theme } from "@/lib/api"
import { shownNow } from "@/lib/properties"
import type { Tree } from "@/lib/tree"

/** What a style says that is the same wherever it stands. Its colour is one of those of the app, and is changed there. */
export const OF_STYLE = ["fontSize", "weight", "leading", "tracking", "italic"]

/** What the code says of a style for one property, as a class. */
export const utilOf = ({ classes }: Pick<StyleValue, "classes">, property: string) => (tokens(classes) as string[]).find((cls) => classKey(cls) === `/${property}`) ?? ""
/** The style that another one is made of: `AppText.title.copyWith(…)`. */
const baseOf = ({ classes }: Pick<StyleValue, "classes">) => classes.match(/(?:^|\s)textstyle-(\S+)/)?.[1]

const said = (doc: Document | undefined, kind: "type" | "tracking", name: string) => doc?.documentElement.style.getPropertyValue(`--${kind}-${name.replaceAll(".", "-")}`).trim() ?? ""
export type Told = Pick<CSSStyleDeclaration, "fontSize" | "fontWeight" | "lineHeight" | "letterSpacing" | "fontStyle" | "fontFamily">
/** What the page of an app tells of a style, with all that it has from Flutter: `500 22px/1.27 "Roboto"`. Nothing of those that only the code has a name for. */
export function toldOn(doc: Document | undefined, name: string): Told | null {
  const [, slant, fontWeight, fontSize, lineHeight, fontFamily] = said(doc, "type", name).match(/^(italic )?(\d+) (-?[\d.]+px)\/(\S+) ?(.*)/) ?? []
  return fontSize ? { fontSize, fontWeight, lineHeight, letterSpacing: said(doc, "tracking", name), fontStyle: slant ? "italic" : "normal", fontFamily } : null
}
/** The same for one property, in the words of its field. */
export const shownBy = (property: string, told: Told | null, theme: Theme) => shownNow(property, told as CSSStyleDeclaration | null, theme)

/**
 * Which of the styles are on the page of an app. The looks of its texts name some, and others are only seen there: a bar has one for its title, and a button for its words.
 * @param fonts all that the words on the page have
 */
export function stylesOn({ doc, tree }: { doc: Document; tree: Tree }, { elements }: Pick<Model, "elements">, styles: SkinStyle[], theme: string, fonts: string[]): Set<string> {
  const all = [...tree.byId.keys()].flatMap((id) => elements[id] ?? [])
  const named = new Set(all.flatMap(({ className }) => baseOf({ classes: className?.classes ?? "" }) ?? []))
  // Two that look the same cannot be told from each other there, and then it is the one that a look names. With Flutter the words of a button are like those of a tab.
  const taken = new Set([...named].map((name) => said(doc, "type", name)))
  if (said(doc, "type", TAB) === said(doc, "type", BUTTON) && !all.some(({ tag }) => tag === "TabBar")) taken.add(TAB)
  const seen = new Set(fonts.filter((font) => !taken.has(font)))
  return new Set(styles.flatMap(({ name, values }) => (named.has(name) || named.has(values[theme]?.of ?? "") || (seen.has(said(doc, "type", name)) && !taken.has(name)) ? [name] : [])))
}
const [TAB, BUTTON] = ["titleSmall", "labelLarge"]

type Spot = Pick<SkinPlace, "file" | "way">
const isSame = (one: Spot, other: Spot) => one.file === other.file && String(one.way) === String(other.way)
/** Whether all themes have a style from the same place. */
export const isShared = ({ values }: SkinStyle) => Object.values(values).every(({ at }, _, [first]) => isSame(at[0], first.at[0]))
/**
 * Where a change of a style goes to. For a person it is one style, so what is the same in the light theme and in the dark one stays the same.
 * @param theme the one that is looked at
 */
export function placesOf({ values }: SkinStyle, theme: string, property: string): { spots: Spot[]; /** Only this theme gets it. */ isAlone?: boolean } {
  const own = values[theme]
  const [other] = Object.entries(values).flatMap(([id, value]) => (id === theme ? [] : [value]))
  const [here, there] = [own, other].map((value) => value?.at[0])
  if (!other || isSame(here, there)) return { spots: [here] }
  const [mine, theirs] = [own, other].map((value) => utilOf(value, property))
  // One that is made of the other has from there all that it does not say itself.
  if (!mine && other.of && baseOf(own) === other.of) return { spots: [there] }
  if (!theirs && own.of && baseOf(other) === own.of) return { spots: [here] }
  return mine === theirs && other.can.includes(property) ? { spots: [here, there] } : { spots: [here], isAlone: true }
}
