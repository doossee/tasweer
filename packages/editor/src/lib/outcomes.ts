// Settings that the code chooses for a block by what the data says, `variant={TONE[status]}`: what the copy on the page has got, and where in the code
// another one can be written for such a case.
import { findOutcomes, type ComponentInfo, type EditInput, type ElementInfo, type Model, type Outcome } from "@/lib/api"
import { lookHome } from "@/lib/design"
import { askedOnce } from "@/lib/found"
import { propName, valueName } from "@/lib/names"
import { toldFrom, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** A setting of the block `id`. `now` is what the copy has. It comes `from` one place, or from several that nothing tells apart. `within` is the component that the block is a part of. */
export type Chosen = { id: string; name: string; values: string[]; now: string; from: Outcome[]; within?: string }

/** So far around a copy its data is looked for, and so deep in it: a table hands a line on as one thing. */
const FAR = 40
const dataIn = (props: Record<string, unknown>) =>
  Object.values(props).flatMap((value) => (value && typeof value === "object" && !Array.isArray(value) && !("$$typeof" in value) ? Object.values(value) : [value])).filter((value) => ["string", "number", "boolean"].includes(typeof value)).map(String)

/** The one of several places that a copy has its value from, by the case that its data names. */
function meantBy(places: Outcome[], around: Iterable<Record<string, unknown>>): Outcome[] {
  if (places.length < 2) return places
  let n = 0
  for (const props of around) {
    const data = new Set(dataIn(props))
    const fits = places.filter(({ at }) => at.some((name) => data.has(name)))
    if (fits.length === 1) return fits
    if (n++ > FAR) break
  }
  // What is written for all other cases names none.
  const others = places.filter(({ at }) => !at.length)
  return others.length === 1 ? others : places
}

/** Settings that a copy has got by its data. `around` is what it is told, and then what all that it stands in is told. */
export function chosenBy(names: [string, string[]][], outcomes: Record<string, Outcome[]> | undefined, [own, ...around]: Record<string, unknown>[]): Omit<Chosen, "id">[] {
  return names.flatMap(([name, values]) => {
    const now = own?.[name]
    if (now === undefined || now === null) return []
    const places = (outcomes?.[name] ?? []).filter((one) => one.value === String(now))
    return [{ name, values, now: String(now), from: meantBy(places, around) }]
  })
}

/** Settings of a component that are chosen from a few, and that the code decides here. */
const namesIn = (component: ComponentInfo, el: ElementInfo) => {
  const values = { ...Object.fromEntries(component.props.filter((p) => p.kind === "choice").map((p) => [p.name, p.values!.map(String)])), ...Object.fromEntries(Object.entries(component.cva?.groups ?? {}).map(([name, all]) => [name, Object.keys(all)])) }
  return Object.entries(values).filter(([name]) => el.dynamic.includes(name))
}

const useFound = askedOnce((model, id) => findOutcomes({ id, names: namesIn(model.components[model.elements[id].component!], model.elements[id]).map(([name]) => name) }))

/** Those of a copy on the page. */
function useChosen(model: Model, copy: TreeNode | null): Chosen[] {
  const id = copy?.id
  const el = id ? model.elements[id] : undefined
  const names = el && isComponent(model, el) ? namesIn(model.components[el.component!], el) : []
  const found = useFound(model, id && names.length ? id : null)
  const dom = copy?.doms[0]
  if (!id || !names.length || !dom?.isConnected) return []
  const around = [...toldFrom(dom)]
  const own = around.findIndex((props) => props["data-tsv"] === id)
  return own < 0 ? [] : chosenBy(names, found?.outcomes, around.slice(own)).map((one) => ({ ...one, id }))
}

/** Those of the selected copy, and of the one in it that it has all of its look from: a badge of an order is only a badge in the colour of its status. */
export function useOutcomes(model: Model, copy: TreeNode | null): Chosen[] {
  const inner = copy && isComponent(model, model.elements[copy.id]) ? lookHome(model, copy.id).node : null
  const [own, theirs] = [useChosen(model, copy), useChosen(model, inner === copy ? null : inner)]
  const within = copy && model.components[model.elements[copy.id]?.component ?? ""]?.name
  return [...own, ...theirs.filter(({ from }) => from.length).map((one) => ({ ...one, within: within! }))]
}

/** Another value in the place that the copy has its own from. */
export function outcomeEdit({ id, name, from }: Chosen, value: string): EditInput {
  const [{ file, id: of, way, was, at }, ...also] = from
  return { type: "paint", name, by: id, file, ...(of && { id: of }), way, was, at, text: value, ...(also.length && { also: also.map(({ file, id, way, was }) => ({ file, ...(id && { id }), way, was })) }) }
}

/** What else gets another look together with this copy. */
export function reachOf({ name, now, from, within }: Omit<Chosen, "id">): string {
  const cases = from.flatMap(({ at }) => at).map((one) => `«${one}»`)
  const whose = from.length > 1 ? `Сменится везде, где код ставит «${valueName(now)}»${cases.length ? `: ${cases.join(", ")}` : ""}.` : cases.length ? `Сменится для ${cases.join(", ")}, у остальных останется как есть.` : "Сменится тот, что сейчас на экране."
  const others = within ? ` Так станет везде, где стоит ${within}.` : from.some((one) => one.shared || one.uses) ? " Так станет и в других местах, где код берёт это отсюда." : ""
  return `${propName(name)} здесь зависит от данных. ${whose}${others}`
}
