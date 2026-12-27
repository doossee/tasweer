import type { Edit, ElementInfo, Model, Session } from "@/lib/api"
import { describeKey } from "@/lib/properties"
import { tokens } from "tasweer/classes"

export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10
  const h = n % 100
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`
}
export const places = (n: number) => plural(n, "месте", "местах", "местах")

const TAGS: Record<string, string> = {
  main: "Содержимое", section: "Секция", header: "Шапка", footer: "Подвал", nav: "Навигация", aside: "Боковая панель",
  form: "Форма", ul: "Список", ol: "Список", li: "Пункт списка", img: "Картинка", svg: "Иконка", button: "Кнопка", input: "Поле", a: "Ссылка", Link: "Ссылка",
  h1: "Заголовок 1", h2: "Заголовок 2", h3: "Заголовок 3", p: "Абзац", span: "Текст", label: "Подпись",
}

/** What a person would call this element, instead of its tag. */
export function nameOf(model: Model, el: ElementInfo): string {
  if (el.component) return model.components[el.component].name
  if (el.tag === "div") {
    const classes = tokens(el.className?.classes ?? "")
    if (classes.includes("grid")) return "Сетка"
    if (classes.includes("flex")) return classes.includes("flex-col") ? "Колонка" : "Ряд"
    return "Блок"
  }
  return TAGS[el.tag] ?? el.tag
}

/** Name with its text, for lists where the block itself is out of sight. */
export function labelOf(model: Model, id: string) {
  const el = model.elements[id]
  const text = el.texts[0]?.value
  return nameOf(model, el) + (text ? ` ${quote(text)}` : "")
}

export const isComponent = (model: Model, el: ElementInfo) => Boolean(el.component && model.components[el.component].kind !== "single")

/** In how many places a change of this element shows. */
export const usagesOf = (model: Model, id: string) => model.components[model.elements[id].owner ?? ""]?.usages.length ?? 0

const quote = (s: string) => `«${s.length > 48 ? `${s.slice(0, 48)}…` : s}»`

export function describe(model: Model, e: Edit): string {
  const name = (id: string) => (model.elements[id] ? nameOf(model, model.elements[id]) : "элемент")
  switch (e.type) {
    case "text":
      return `Текст: ${quote(e.value)}`
    case "prop":
      return e.value === null ? `${name(e.id)}: ${e.name} по умолчанию` : `${name(e.id)}: ${e.name} = ${e.value}`
    case "move":
      return `Перенос: ${e.name}`
    case "remove":
      if (e.to) return `Перенос в ${e.to.split("/").at(-1)}: ${e.name}`
      return `Удаление: ${e.name}`
    case "duplicate":
      return `Копия: ${e.name}`
    case "wrap":
      return `${e.name}: в ${e.direction === "row" ? "ряд" : "колонку"}`
    case "insert":
      if (e.from) return `Перенос из ${e.from.split("/").at(-1)}: ${e.name}`
      return `Вставка: ${e.componentKey?.split("#")[1] ?? { heading: "заголовок", text: "абзац", row: "ряд", column: "колонка" }[e.block!]}`
    case "class":
      return Object.entries(e.changes).map(([key, value]) => `${describeKey(key)}: ${value ?? "убрано"}`).join(", ")
    case "replace":
      return `Самописный элемент заменён на ${e.componentKey.split("#")[1]}`
    case "literal":
      return `Текст: ${quote(e.value)}`
    case "locale":
      return `Перевод ${e.locale}: ${quote(e.value)}`
    case "patch":
      if (e.literal) return `Текст: ${quote(e.literal.value)}`
      return `Claude: ${quote(e.name)}`
    case "variant":
      return `Новый вариант ${e.name}`
  }
}

export const STATUS: Record<Session["status"], { label: string; tone: "default" | "component" | "custom" | "success" }> = {
  draft: { label: "В работе", tone: "custom" },
  saved: { label: "В ветке", tone: "component" },
  applied: { label: "Применён", tone: "success" },
  empty: { label: "Без правок", tone: "default" },
}

export function when(iso: string) {
  const date = new Date(iso)
  const time = date.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })
  if (date.toDateString() === new Date().toDateString()) return `сегодня, ${time}`
  return `${date.toLocaleDateString("ru", { day: "numeric", month: "long" })}, ${time}`
}
