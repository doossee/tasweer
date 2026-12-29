// What two sides have made of one thing, in the words of a person who looks at the site and not at its code.
import type { Choice, Dispute, Model, Side, VersionBlock } from "@/lib/api"
import { titleOf as calledSo, whenOf } from "@/lib/changes"
import { widgetName } from "@/lib/flutter"
import { colorWords, propName, valueName } from "@/lib/names"
import { classLabel, colorOf, describeChange, propertyLabel } from "@/lib/properties"
import { blockOf, quote, TAGS } from "@/lib/words"

type One = "base" | "mine" | "theirs"

/** New things of both sides that have come in nobody's place: both may stay. */
export const isHarmless = ({ kind, base }: Dispute) => kind === "added" && !base

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const fileOf = ({ file }: Dispute) => file.slice(file.lastIndexOf("/") + 1)
/** What a block is called, whether it is a tag of the page or a widget. */
const tagName = ({ tag, hasElements }: VersionBlock) => (hasElements === undefined ? (TAGS[tag] ?? tag) : widgetName({ tag, hasElements }))
const nameIn = (block: VersionBlock) => [tagName(block), block.text && quote(block.text)].filter(Boolean).join(" ")

/** The part of a row that the two sides have put in different orders. */
function orderIn(d: Dispute, side: One) {
  const [mine, theirs, own] = [d.mine, d.theirs, d[side]].map((version) => (version?.blocks ?? []).map((block) => block.text || tagName(block)))
  const start = mine.findIndex((name, i) => name !== theirs[i])
  const end = mine.toReversed().findIndex((name, i) => name !== theirs.at(-1 - i))
  return own.slice(Math.max(start, 0), own.length - Math.max(end, 0)).join(", ")
}

/** Classes that one version has, and all properties that any of them sets. */
const setIn = ({ changes }: Dispute, side: One) => Object.entries(changes![side]).filter(([, value]) => value)
const propertiesOf = (d: Dispute) => [...new Set((["base", "mine", "theirs"] as const).flatMap((side) => setIn(d, side).map(([key]) => key)))]

/** A name that a style sheet gives to a value: `--primary: #123;`. */
const tokenIn = (d: Dispute, side: One) => (d.kind === "lines" && d[side]?.code?.match(/^--([\w-]+):\s*([^;]+);?$/)) || null
const tokenOf = (d: Dispute) => {
  const [mine, theirs] = [tokenIn(d, "mine"), tokenIn(d, "theirs")]
  return mine && mine[1] === theirs?.[1] ? mine[1].replace(/^color-/, "") : null
}

/** The colour that a version is about: one of the site by its name, or the value itself. */
export function colorIn(d: Dispute, side: One): { name?: string; value?: string } | null {
  if (d.kind === "class") {
    const [set, ...rest] = setIn(d, side)
    const name = set && !rest.length && colorOf(...(set as [string, string]))
    return name ? { name } : null
  }
  return tokenOf(d) ? { value: tokenIn(d, side)?.[2] } : null
}

/** One version in words. Nothing when only its code can tell. */
export function saidIn(model: Model, d: Dispute, side: One): string | null {
  if (d.kind === "class") {
    const set = setIn(d, side)
    if (!set.length) return side === "base" || !setIn(d, "base").length ? "Не задано" : "Убрано"
    return propertiesOf(d).length === 1 ? upper(classLabel(...set[0], model.theme)) : set.map(([key, value]) => describeChange(key, value, model.theme)).join(", ")
  }
  if (tokenOf(d)) return tokenIn(d, side)?.[2] ?? "Не задано"
  const version = d[side]
  if (!version) return d.kind === "text" ? "Без текста" : "Не задано"
  const { said, blocks } = version
  if (d.kind === "order") return orderIn(d, side)
  if (version.icon) return version.icon.name
  if (d.kind === "tag" && blocks) return tagName(blocks[0])
  if (d.kind === "added" && blocks) return blocks.map(nameIn).join(", ")
  if (typeof said === "boolean") return said ? "Да" : "Нет"
  // A piece of an article that one of them has taken out.
  if (said === "") return side === "base" ? null : "Убрано"
  return said === undefined ? null : d.kind === "value" && !d.phrase ? valueName(said) : String(said)
}

/** `to` leads somewhere only when it is an address: hours are open to something too. */
const isWay = (d: Dispute) => [d.mine, d.theirs].some((version) => /^([/#.?]|\w+:)/.test(String(version?.said ?? "")) && !/^\d+:/.test(String(version?.said)))

/** What the choice is about. `mark` is the language of words. */
export function titleOf(model: Model, d: Dispute): { text: string; mark?: string } {
  const name = d.way?.at(-1)
  const code = `Код в ${fileOf(d)}`
  const isIcon = Boolean(d.mine?.icon ?? d.theirs?.icon)
  // An icon is told from others by what it stands in.
  const id = [d.kind === "tag" ? model.elements[d.id ?? ""]?.parent : d.id, d.near].find((id) => id && model.elements[id])
  const thing = d.thing ?? (isIcon && name && !/icon/i.test(name) ? name : null)
  const block = id ? blockOf(model, id, d.kind === "text") : thing && quote(thing)
  // The text of a text is said once.
  const of = (what: string) => (block && block !== what ? `${block}: ${lower(what)}` : what)
  if (d.phrase) return { text: "Текст", mark: d.phrase.locale }
  switch (d.kind) {
    case "file":
      return { text: `${d.picture ? "Картинка" : "Файл"} ${fileOf(d)}` }
    case "lines":
      if (tokenOf(d)) return { text: `${/^(#|(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\()/.test(saidIn(model, d, "mine")!) ? `Цвет ${quote(colorWords(tokenOf(d)!))}` : quote(tokenOf(d)!)} на всём сайте` }
      if (d.mine?.said !== undefined) return { text: thing ? of("Текст") : `Текст в ${fileOf(d)}` }
      return { text: d.line ? `${fileOf(d)}, строка ${d.line}` : fileOf(d) }
    case "added":
      return { text: d.base?.blocks ? upper(d.base.blocks.map(nameIn).join(", ")) : "Новое в одном месте" }
    case "order":
      return { text: id ? of("Порядок") : "Порядок в списке" }
    case "gone": {
      const block = (d.base ?? d.mine ?? d.theirs)?.blocks?.[0]
      return { text: block ? nameIn(block) : name ? propName(name) : code }
    }
    case "text":
      return { text: of("Текст") }
    case "tag": {
      if (isIcon) return { text: of("Иконка") }
      const words = d.base?.blocks?.[0]?.text
      return { text: `Вид блока${words ? ` ${quote(words)}` : ""}` }
    }
    case "class": {
      const [first, ...rest] = propertiesOf(d)
      return { text: of(rest.length ? "Вид" : propertyLabel(first, model.theme)) }
    }
    case "value":
      // A thing of a list is called by its name, and that of a component may be only for the code.
      return { text: isIcon ? of("Иконка") : name ? of(name === "to" && !isWay(d) ? "Значение" : name === "name" && d.thing ? "Название" : propName(name)) : code }
    case "code":
      return { text: id ? of("Код") : code }
  }
}

/** Whose the other version is. The person may have made it too, on another computer. A first name will do where nobody else has the same. */
function theirs({ about, from, disputes }: Choice, { who }: Dispute): string {
  if (about === "edits") return "сейчас в коде"
  if (!who) return "от коллег"
  if (!who.name) return from ? `из ${from}` : "с сервера"
  const [first] = who.name.split(" ")
  return disputes.some((d) => d.who?.name && d.who.name !== who.name && d.who.name.split(" ")[0] === first) ? who.name : first
}
const onServer = (from: string | null) => (from ? `в ${from}` : "на сервере")
/** The same after "а" and "и у вас, и". */
const there = ({ about, from }: Choice, { who }: Dispute) => (about === "edits" ? "в коде" : who && !who.name ? onServer(from) : "у коллег")

/** What has happened, where the versions themselves do not tell. */
export function storyOf(choice: Choice, d: Dispute): string | null {
  const at = there(choice, d)
  if (d.kind === "added") return `${d.base ? "Вместо этого теперь другое" : "Здесь новое"} и у вас, и ${at}.`
  if (!d.by) return null
  if (d.picture) return d.by === "mine" ? `Вы убрали эту картинку, а ${at} она изменилась.` : `Вы меняли эту картинку, а ${at} её уже нет.`
  const what = d.kind === "file" ? "этот файл" : (d.base ?? d.mine ?? d.theirs)?.blocks?.[0].tag ? "этот блок" : null
  if (d.by === "mine") return what ? `Вы убрали ${what}, а ${at} он изменился.` : `Вы это убрали, а ${at} оно изменилось.`
  return what ? `Вы меняли ${what}, а ${at} его уже нет.` : `Вы это меняли, а ${at} этого уже нет.`
}

/** What there is to choose from. `text` is null for a version that only its code or its picture can tell about. */
export function optionsOf(model: Model, choice: Choice, d: Dispute): { side: Side; text: string | null; whose: string }[] {
  const texts =
    d.kind === "added" ? [saidIn(model, d, "mine"), saidIn(model, d, "theirs")]
    : d.by ? (d.by === "mine" ? ["Убрать", "Оставить"] : ["Оставить", "Убрать"])
    : d.kind === "file" ? (d.picture ? [null, null] : ["Ваш файл", "Новый файл"])
    : [saidIn(model, d, "mine"), saidIn(model, d, "theirs")]
  const both = d.kind === "added" ? [{ side: "both" as const, text: "Оставить всё", whose: "" }] : []
  const one = [{ side: "mine" as const, text: texts[0], whose: "ваше" }, { side: "theirs" as const, text: texts[1], whose: theirs(choice, d) }]
  return isHarmless(d) ? [...both, ...one] : [...one, ...both]
}

/** Who has made what the person's version argues with. */
export function headOf({ about, from, disputes }: Choice): string {
  if (about === "edits") return "Правки ждут вашего решения"
  const names = new Set(disputes.map((d) => (d.who ? d.who.name : "")))
  const [name] = names
  if (names.size === 1 && name === null) return `Одно и то же изменилось здесь и ${onServer(from)}`
  return `Вы и ${names.size === 1 && name ? name : "коллеги"} меняли одно и то же`
}

/** What the others were doing when they changed it, in their own words. */
export const aimOf = ({ who }: Dispute): string | null => (who?.title ? `«${calledSo(who.title).text}»` : null)
/** The same for all of the disputes, when it was one change that has brought them, and when that was. */
export function sharedAim({ disputes }: Choice, now?: Date): string | null {
  const [first] = disputes
  return first.who?.title && disputes.every(({ who }) => who?.title === first.who!.title && who.at === first.who!.at) ? `${aimOf(first)}, ${whenOf(first.who.at, now)}` : null
}

/** All that the others have made, in two words. */
export const allTheirs = ({ about, from, disputes }: Choice) => (about === "edits" ? "Везде как в коде" : disputes.every((d) => d.who && !d.who.name) ? (from ? `Везде из ${from}` : "Везде с сервера") : "Везде от коллег")

/** So much of a text has to be as it was for the rest of it to be worth looking for. */
const ALIKE = 0.4
const LONG = 400
/** A text cut where it is as before and where it is new. One part when nearly all of it is new, or when it is short. */
export function compared(now: string, was: string): { text: string; same: boolean }[] {
  const [a, b] = [was, now].map((text) => text.match(/\S+\s*/g) ?? [])
  if (b.length < 4 || Math.max(a.length, b.length) > LONG) return [{ text: now, same: false }]
  const like = (i: number, j: number) => a[i].trim() === b[j].trim()
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = like(i, j) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  if (best[0][0] < Math.max(a.length, b.length) * ALIKE) return [{ text: now, same: false }]
  const parts: { text: string; same: boolean }[] = []
  const add = (text: string, same: boolean) => (parts.at(-1)?.same === same ? (parts.at(-1)!.text += text) : parts.push({ text, same }))
  for (let [i, j] = [0, 0]; j < b.length; ) {
    if (i < a.length && like(i, j)) add(b[(i++, j++)], true)
    else if (i < a.length && best[i + 1][j] >= best[i][j + 1]) i++
    else add(b[j++], false)
  }
  return parts
}
