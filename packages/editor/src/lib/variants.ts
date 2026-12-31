// Variants of a component: `variant`, `size`. The editor knows them by their names, and the code may mean something else by such a name.
import type { ComponentInfo, Cva, EditInput, ElementInfo } from "@/lib/api"
import { propName } from "@/lib/names"

/** `wide={true}` and `columns={2}` are no words. */
const valueIn = ({ typed, numbers }: Cva, group: string, name: string) => (typed ? name : numbers?.includes(group) ? Number(name) : /^(true|false)$/.test(name) ? name === "true" : name)

/** What a component is given to look like that. */
export const given = (cva: Cva | null, look: Record<string, string>) => Object.fromEntries(Object.entries(look).map(([group, name]) => [group, cva && group in cva.groups ? valueIn(cva, group, name) : name]))

/** The same for one that stands in the code. The usual variant needs no words there, unless nobody knows which it is. */
export const written = (cva: Cva | null, look: Record<string, string>) =>
  Object.fromEntries(Object.entries(given(cva, look)).map(([group, value]) => [group, String(value) === cva?.defaults[group] && !cva.required?.includes(group) ? null : value]))

/** Words that most of a component is there for. */
const MAIN = /^(label|title|heading|text)$/
/** One page of one, or a list of one thing, may be nothing to show. */
const SOME = 3
/** What a sample is told in the place of what a page would give it: words, numbers, and lists with nothing in them. */
export const fillOf = ({ stubs, props }: ComponentInfo): Record<string, unknown> => ({
  ...stubs,
  ...Object.fromEntries(props.flatMap(({ name, kind, optional }): [string, unknown][] => (kind === "number" && !optional ? [[name, SOME]] : kind === "text" && (!optional || MAIN.test(name)) ? [[name, propName(name)]] : []))),
})

export const variantEdit = (cva: Cva, id: string, group: string, name: string): EditInput => ({ type: "prop", id, name: group, value: written(cva, { [group]: name })[group] })

/** What a copy can be another one of: the groups of variants of its component, or the kinds that a ready widget comes in. */
type Choice = { name: string; values: string[]; now: string; edit(value: string): EditInput }
export const choicesOf = (el: ElementInfo, component: ComponentInfo | null): Choice[] =>
  component
    ? Object.entries(component.cva?.groups ?? {}).map(([name, values]) => ({ name, values: Object.keys(values), now: String(el.props[name] ?? component.cva!.defaults[name]), edit: (value) => variantEdit(component.cva!, el.id, name, value) }))
    : (el.settings ?? []).filter((p) => p.name === "variant").map(({ name, values }) => ({ name, values: values!.map(String), now: String(el.props[name]), edit: (value) => ({ type: "prop", id: el.id, name, value }) }))

/** So many looks are enough to compare something with. A component with five groups has thousands. */
const MOST = 120
/** What it can look like, without those that only hold an icon. Where there are too many of them, some of its groups only change by themselves. */
export function everyLook({ cva }: ComponentInfo): Record<string, string>[] {
  let all: Record<string, string>[] = [{}]
  const alone: Record<string, string>[] = []
  // A colour and a size tell most.
  const groups = Object.entries(cva?.groups ?? {}).sort(([a], [b]) => Number(/^(variant|size)$/.test(b)) - Number(/^(variant|size)$/.test(a)))
  for (const [group, values] of groups) {
    const names = Object.keys(values).filter((name) => !name.startsWith("icon"))
    if (all.length * names.length <= MOST) all = all.flatMap((look) => names.map((name) => ({ ...look, [group]: name })))
    else alone.push(...names.filter((name) => name !== cva!.defaults[group]).map((name) => ({ [group]: name })))
  }
  return [...all, ...alone].slice(0, 2 * MOST)
}
