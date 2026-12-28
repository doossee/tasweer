import type { Changes, Edit, ElementInfo, Model, Session, Told } from "@/lib/api"
import { describeChange } from "@/lib/properties"
import { chainOf, firstWords, type Tree, type TreeNode } from "@/lib/tree"
import { tokens } from "tasweer/classes"

export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10
  const h = n % 100
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`
}
export const places = (n: number) => plural(n, "месте", "местах", "местах")

const TAGS: Record<string, string> = {
  main: "Содержимое", section: "Секция", header: "Шапка", footer: "Подвал", nav: "Навигация", aside: "Боковая панель",
  form: "Форма", ul: "Список", ol: "Список", li: "Пункт списка", img: "Картинка", svg: "Иконка", button: "Кнопка", input: "Поле", a: "Ссылка", Link: "Ссылка", NavLink: "Ссылка",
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
  // `item.icon`: which one it is, only the data knows.
  return TAGS[el.tag] ?? (/icon$/i.test(el.tag) ? TAGS.svg : el.tag)
}

/** What the parts of a design system are called by those who do not write code: they are looked for by these words too. */
const CALLED: Record<string, string> = {
  accordion: "аккордеон", alert: "сообщение", avatar: "аватар", badge: "метка бейдж", banner: "баннер", breadcrumb: "крошки", button: "кнопка", calendar: "календарь дата", card: "карточка",
  chart: "график", checkbox: "флажок галочка", combobox: "выбор", date: "дата", dialog: "окно диалог", drawer: "панель", dropdown: "меню список", empty: "пусто", field: "поле", footer: "подвал", form: "форма",
  header: "шапка", icon: "иконка", image: "картинка", input: "поле ввод", label: "подпись", link: "ссылка", list: "список", loader: "загрузка", menu: "меню", modal: "окно", nav: "меню навигация", page: "страница",
  pagination: "страницы", popover: "окошко", progress: "прогресс", radio: "переключатель", search: "поиск", select: "выбор список", separator: "линия разделитель", sheet: "панель", sidebar: "меню слева",
  skeleton: "загрузка", slider: "ползунок", spinner: "загрузка", stat: "показатель", status: "состояние", switch: "переключатель", table: "таблица", tabs: "вкладки", tag: "метка", textarea: "поле текст", toast: "сообщение", tooltip: "подсказка",
}
export const calledOf = (name: string) => name.split(/(?=[A-Z])/).flatMap((part) => CALLED[part.toLowerCase()] ?? []).join(" ")

let page: Tree | undefined
let meant: TreeNode | null = null
/** The page that is open, and the block that is picked there. A block whose words come from somewhere else is told from others by what it shows there, and each of its copies shows its own. */
export const knowPage = (tree: Tree | undefined, picked: TreeNode | null) => void ([page, meant] = [tree, picked])

/** The first words of a block, as they stand in the code or on the page. */
export function wordsOf(model: Model, id: string) {
  const node = chainOf(meant).find((n) => n.id === id) ?? page?.byId.get(id)?.[0]
  return model.elements[id].texts[0]?.value ?? (node ? firstWords(node) : "")
}
/** Name with its text, for lists where the block itself is out of sight. */
export function labelOf(model: Model, id: string) {
  const text = wordsOf(model, id)
  return nameOf(model, model.elements[id]) + (text ? ` ${quote(text)}` : "")
}

export const isComponent = (model: Model, el: ElementInfo) => Boolean(el.component && model.components[el.component].kind !== "single")

/** One block by its name, several by their number. */
export const labelAll = (model: Model, ids: string[]) => (ids.length === 1 ? labelOf(model, ids[0]) : plural(ids.length, "блок", "блока", "блоков"))

/** Says that a block repeats: in the code it is one. */
export const timesOf = (copies: number) => (copies > 1 ? `×${copies}` : "")
export const REPEATS = "Повторяется на странице. В коде это один блок"

/** In how many places a change of this element shows. */
export const usagesOf = (model: Model, id: string) => model.components[model.elements[id].owner ?? ""]?.usages.length ?? 0

const quote = (s: string) => `«${s.length > 48 ? `${s.slice(0, 48)}…` : s}»`

/** A side that gives way to other sides of the same edit needs no words of its own: "Отступ внутри по бокам: 12" says it all. */
const changesOf = (changes: Changes) => {
  const box = (key: string) => key.match(/^(.*\/[pm])[xytrbl]?$/)?.[1]
  const set = new Set(Object.keys(changes).filter((key) => changes[key]).map(box))
  return Object.entries(changes).filter(([key, value]) => value || !box(key) || !set.has(box(key)))
}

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
      if (e.from) return `${e.pair ? "Перенос" : "Копия"} из ${e.from.split("/").at(-1)}: ${e.name}`
      return `Вставка: ${e.componentKey?.split("#")[1] ?? { heading: "заголовок", text: "абзац", row: "ряд", column: "колонка" }[e.block!]}`
    case "class":
      return changesOf(e.changes).map(([key, value]) => describeChange(key, value, model.theme)).join(", ")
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

/** The edits in words, for the time when they are in the files and their blocks are called otherwise. */
export const retell = (model: Model): Record<string, Told> =>
  Object.fromEntries(
    model.edits.map((e) => {
      const id = e.type === "class" ? e.target : "id" in e ? e.id : ""
      return [e.uid, { text: describe(model, e), about: model.elements[id] ? labelOf(model, id) : e.file }]
    })
  )

export const STATUS: Record<Session["status"], { label: string; tone: "default" | "component" | "custom" | "success" }> = {
  draft: { label: "В работе", tone: "custom" },
  saved: { label: "В ветке", tone: "component" },
  applied: { label: "Применён", tone: "success" },
  empty: { label: "Без правок", tone: "default" },
  sent: { label: "На проверке", tone: "component" },
  merged: { label: "Принято", tone: "success" },
}
