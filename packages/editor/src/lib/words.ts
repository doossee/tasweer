import type { Changes, Edit, ElementInfo, Model, Session, SkinPlace } from "@/lib/api"
import { roundOf, windowsIn } from "@/lib/cascade"
import { chartName, settingsOfPart } from "@/lib/charts"
import { isFlutter, mean, readyName, widgetName } from "@/lib/flutter"
import { isLarge } from "@/lib/icons"
import { colorWords, cornerName, paintName, propName, rawName, shapeWords, typeWords, valueName, valueOf } from "@/lib/names"
import { DISPLAY, wordForTag } from "@/lib/pieces"
import { changedBy, describeChange, propertyLabel, stepBy } from "@/lib/properties"
import { TONGUES } from "@/lib/tongues"
import { blockOf as blockAt, chainOf, firstWords, homesOf, isInFrame, spreadOf, type Tree, type TreeNode } from "@/lib/tree"
import { called } from "tasweer/called"
import { tokens } from "tasweer/classes"

export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10
  const h = n % 100
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`
}
export const places = (n: number) => plural(n, "месте", "местах", "местах")
/** How heavy a file is. */
export const weightOf = (bytes: number) => (bytes < 1 << 20 ? `${Math.max(1, Math.round(bytes / 1024))} КБ` : `${(bytes / (1 << 20)).toFixed(1).replace(".", ",")} МБ`)

export const TAGS: Record<string, string> = {
  main: "Содержимое", section: "Секция", header: "Шапка", footer: "Подвал", nav: "Навигация", aside: "Боковая панель",
  form: "Форма", ul: "Список", ol: "Список", li: "Пункт списка", img: "Картинка", svg: "Иконка", button: "Кнопка", input: "Поле", a: "Ссылка", Link: "Ссылка", NavLink: "Ссылка",
  article: "Статья", fieldset: "Группа полей", legend: "Подпись", select: "Список выбора", textarea: "Поле", option: "Вариант", dialog: "Окно", details: "Раскрывающийся блок", summary: "Подпись", figure: "Картинка с подписью", figcaption: "Подпись", picture: "Картинка", video: "Видео", iframe: "Вставка", canvas: "Рисунок",
  h1: "Заголовок 1", h2: "Заголовок 2", h3: "Заголовок 3", h4: "Заголовок 4", h5: "Заголовок 5", h6: "Заголовок 6", p: "Абзац", span: "Текст", label: "Подпись", blockquote: "Цитата", hr: "Линия", pre: "Код", code: "Код", kbd: "Клавиша",
  strong: "Текст", b: "Текст", em: "Текст", i: "Текст", u: "Текст", s: "Текст", small: "Текст", mark: "Текст", time: "Текст", abbr: "Текст", sub: "Текст", sup: "Текст", cite: "Текст", address: "Адрес",
  table: "Таблица", caption: "Подпись", thead: "Шапка таблицы", tbody: "Строки таблицы", tfoot: "Итоги таблицы", tr: "Строка", th: "Заголовок колонки", td: "Ячейка", dl: "Список", dt: "Название", dd: "Значение",
  g: "Группа", path: "Контур", line: "Линия", polyline: "Линия", polygon: "Фигура", rect: "Прямоугольник", circle: "Круг", ellipse: "Овал",
}

/** What a person would call this element, instead of its tag. */
export function nameOf(model: Model, el: ElementInfo): string {
  if (el.component) return model.components[el.component].name
  // `Primitive.Content` is all that is seen of a `DialogContent`.
  const home = model.components[el.owner ?? ""]
  if (home?.face === el.id) return home.name
  if (el.chart) return chartName(model, el)
  if (isFlutter(model)) return widgetName(el)
  if (el.icon) return TAGS.svg
  // `motion.div` is a block like any other.
  const tag = el.tag.replace(/^[a-z]\w*\./, "")
  if (tag === "div") {
    const classes = tokens(el.className?.classes ?? "")
    if (classes.includes("grid")) return "Сетка"
    if (classes.includes("flex")) return classes.includes("flex-col") ? "Колонка" : "Ряд"
    return "Блок"
  }
  // `item.icon`: which one it is, only the data knows, and that it is one at all, the page. So it is with what a library calls `PopoverTrigger`, and what is a button there.
  const [dom, ...more] = page?.byId.get(el.id)?.[0]?.doms ?? []
  if (tag === "svg") return dom && isLarge(dom) ? "Рисунок" : TAGS.svg
  if (/icon$/i.test(tag) || dom?.localName === "svg") return TAGS[tag] ?? TAGS.svg
  const made = more.length || dom?.localName === "span" ? "" : (dom?.localName ?? "")
  return TAGS[tag] ?? TAGS[made] ?? wordForTag(tag) ?? el.tag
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
/** What a component is, by how its name ends. */
const KINDS: Record<string, string> = {
  Button: "Кнопка", IconButton: "Кнопка с иконкой", Actions: "Кнопки", Link: "Ссылка", Links: "Ссылки", Badge: "Метка", Badges: "Метки", Tag: "Метка", Tags: "Метки", Chip: "Метка", Chips: "Метки", Pill: "Метка", Dot: "Точка", Icon: "Иконка", Icons: "Иконки", Logo: "Логотип", Avatar: "Фото", Image: "Картинка", Picture: "Картинка", Gallery: "Картинки",
  Alert: "Сообщение", Banner: "Сообщение", Notice: "Сообщение", Toast: "Сообщение", Note: "Примечание", Hint: "Подсказка", Tip: "Подсказка", Tooltip: "Подсказка", Empty: "Пустой список", Spinner: "Загрузка", Loader: "Загрузка", Skeleton: "Загрузка", Progress: "Прогресс", ProgressBar: "Прогресс",
  Modal: "Окно", Dialog: "Окно", Confirm: "Окно с вопросом", ConfirmModal: "Окно с вопросом", ConfirmDialog: "Окно с вопросом", Drawer: "Боковое окно", Sheet: "Боковое окно", Popover: "Всплывающее окно", Dropdown: "Меню", Menu: "Меню", ActionMenu: "Меню действий", Nav: "Меню", Navigation: "Меню", Navbar: "Меню", Sidebar: "Боковое меню", Breadcrumb: "Путь", Breadcrumbs: "Путь",
  Input: "Поле", InputField: "Поле", Field: "Поле", Fields: "Поля", Textarea: "Поле", Select: "Поле со списком", SelectField: "Поле со списком", SelectDrawer: "Поле со списком", Combobox: "Поле со списком", Picker: "Выбор", DatePicker: "Выбор даты", RangePicker: "Выбор дат", Search: "Поиск", SearchRow: "Поиск", SearchField: "Поиск", Filter: "Фильтр", Filters: "Фильтры", FilterPanel: "Фильтры", FilterBar: "Фильтры", FilterRow: "Фильтры", Form: "Форма", Checkbox: "Галочка", Radio: "Выбор одного", Switch: "Переключатель", Switcher: "Переключатель", Toggle: "Переключатель", Slider: "Ползунок", Option: "Вариант", Upload: "Загрузка файла",
  Table: "Таблица", Row: "Строка", Rows: "Строки", Cell: "Ячейка", List: "Список", Item: "Пункт", Items: "Пункты", Card: "Карточка", Cards: "Карточки", Tile: "Карточка", Stat: "Показатель", Chart: "График", Map: "Карта", Calendar: "Календарь", Pagination: "Номера страниц", Tabs: "Вкладки", Tab: "Вкладка", Steps: "Шаги", Stepper: "Шаги", Accordion: "Раскрывающийся блок", Collapse: "Раскрывающийся блок",
  Heading: "Заголовок", Title: "Заголовок", Label: "Подпись", Text: "Текст", Header: "Шапка", Head: "Шапка", Footer: "Нижняя часть", Toolbar: "Ряд кнопок", Divider: "Линия", Separator: "Линия", Section: "Раздел", Panel: "Панель", Layout: "Вид страницы", Shell: "Рамка страницы", Editor: "Редактор",
}
export function nounOf(name: string): string | null {
  const parts = name.split(/(?=[A-Z])/)
  for (let i = 0; i < parts.length; i++) {
    const end = parts.slice(i).join("")
    if (Object.hasOwn(KINDS, end)) return KINDS[end]
  }
  return null
}

let page: Tree | undefined
/** A block as it stands on the page, the copy that is picked before others. */
export const nodeOn = (id: string): TreeNode | undefined => meant.find((n) => n.id === id) ?? page?.byId.get(id)?.[0]
export const domOf = (id: string): Element | undefined => nodeOn(id)?.doms[0]
let meant: TreeNode[] = []
let pressed: Element | null = null
/** The block that was pressed when the one that is picked was meant by that. */
export const pressedOn = (): TreeNode | null => blockAt(page, pressed)
/** The page that is open, the blocks that are picked there, and what of them was pressed. A block whose words come from somewhere else is told from others by what it shows there, and each of its copies shows its own. */
export function knowPage(tree: Tree | undefined, picked: TreeNode[], at: Element | null = null) {
  ;[page, meant, pressed] = [tree, picked, at]
  mean(picked.map((n) => n.id))
}

/** The first words of a block, as they stand in the code or on the page. Those of a chart are numbers along its sides, which name nothing. */
export function wordsOf(model: Model, id: string) {
  if (model.elements[id].chart) return ""
  const node = chainOf(meant[0] ?? null).find((n) => n.id === id) ?? page?.byId.get(id)?.[0]
  return model.elements[id].texts[0]?.value ?? (node ? firstWords(node) : "")
}
/** Name with its text, for lists where the block itself is out of sight. */
export function labelOf(model: Model, id: string) {
  const text = wordsOf(model, id)
  return nameOf(model, model.elements[id]) + (text ? ` ${quote(text)}` : "")
}

/** What a person calls a block out of sight. Inside of a component the words differ from copy to copy, and next to words that are told anyway they are not said twice. */
export function blockOf(model: Model, id: string, plain = false) {
  const el = model.elements[id]
  const home = model.components[el.owner ?? ""]
  if (home && home.kind !== "single") return `${home.name}: ${nameOf(model, el)}`
  return plain ? nameOf(model, el) : labelOf(model, id)
}

export const isComponent = (model: Model, el: ElementInfo) => Boolean(el.component && model.components[el.component].kind !== "single")

/** One block by its name, several by their number. */
export const labelAll = (model: Model, ids: string[]) => (ids.length === 1 ? labelOf(model, ids[0]) : plural(ids.length, "блок", "блока", "блоков"))

/** Says that a block repeats: in the code it is one. */
export const timesOf = (copies: number) => (copies > 1 ? `×${copies}` : "")
export const REPEATS = "Повторяется на странице. В коде это один блок"

const counted = new WeakMap<Model["components"], Map<string, number>>()
/** In how many places the inside of a component is seen: one that stands in another is seen as often as that one. */
export function timesSeen(model: Model, key: string | null): number {
  const home = model.components[key ?? ""]
  if (!home?.usages.length || home.page) return 1
  const { usages } = home
  if (!counted.has(model.components)) counted.set(model.components, new Map())
  const known = counted.get(model.components)!
  if (!known.has(key!)) {
    // One that stands in itself is counted once.
    known.set(key!, 0)
    known.set(key!, Math.max(1, usages.reduce((sum, id) => sum + timesSeen(model, model.elements[id]?.owner ?? null), 0)))
  }
  return known.get(key!)!
}

const SPREAD = { all: "на всех страницах", some: "и на других страницах" }
/** On which other pages a block is seen, or one that is put beside it. */
export function spreadSaid(model: Model, tree: Tree, node: TreeNode): string | null {
  const spread = spreadOf(model, tree, node)
  return spread && SPREAD[spread]
}
/** The component that a block belongs to, where it stands on this page, and where else a change of the block is seen. */
export type Part = { name: string; place: TreeNode; reach: string }
export function partOf(model: Model, tree: Tree, node: TreeNode): Part | null {
  const homes = homesOf(model, node, null)
  if (!homes.length) return null
  const [{ home, place }] = homes
  const times = timesSeen(model, home)
  const reach = isInFrame(model, tree, node) ? SPREAD.all : times > 1 ? `в ${places(times)}` : null
  return reach ? { name: model.components[home].name, place, reach } : null
}

/** The value of a setting: a word of the design system or what was typed. */
const toldOf = (value: string | number | boolean | null, of?: string) => {
  if (value === null) return "по умолчанию"
  if (typeof value !== "string") return value === true ? "да" : value === false ? "нет" : String(value)
  return valueOf(value, of) === value ? quote(value) : lowered(valueOf(value, of))
}
export const lowered = (s: string) => s && s[0].toLowerCase() + s.slice(1)
/** A name in the middle of a sentence. One in Latin letters comes from the code, and stays as it is there. */
export const midway = (name: string) => (/^[А-ЯЁ]/.test(name) ? lowered(name) : name)
export const quote = (s: string) => `«${s.length > 48 ? `${s.slice(0, 48)}…` : s}»`

/** A side that gives way to other sides of the same edit needs no words of its own: "Отступ внутри по бокам: 12" says it all. */
const changesOf = (changes: Changes) => {
  const box = (key: string) => key.match(/^(.*\/[pm])[xytrbl]?$/)?.[1]
  const set = new Set(Object.keys(changes).filter((key) => changes[key]).map(box))
  return Object.entries(changes).filter(([key, value]) => value || !box(key) || !set.has(box(key)))
}

/** What lines of CSS say that no class stands for. Null when they are only taken away. */
function linesLabel(css: Record<string, string | null> = {}): string | null {
  const [first, ...others] = Object.entries(css).flatMap(([name, value]) => (value === null ? [] : [{ name, value }]))
  if (!first) return null
  if ([first, ...others].some(({ value }) => /gradient\(/.test(value))) return "градиент"
  const [value] = first.name === "font-family" ? first.value.split(",").map((one) => one.trim().replace(/^["']|["']$/g, "")) : [first.value]
  return value.length > 32 ? `${value.slice(0, 32)}…` : value
}

/** The edits as the person sees them: one phrase in several languages is one, and what the server has added to another is none. */
export function madeIn(model: Model): Edit[][] {
  const made = new Map<string, Edit[]>()
  for (const e of model.edits) {
    if (e.quiet) continue
    const key = e.type === "locale" ? [e.space, ...e.path].join() : e.uid
    // What was translated from other words stands after them.
    made.set(key, e.from === undefined ? [e, ...(made.get(key) ?? [])] : [...(made.get(key) ?? []), e])
  }
  return [...made.values()]
}

/** It waits only because its file cannot be read now: somebody has left it half-written. */
export const isHeldUp = (model: Model, { file }: Edit) => model.broken.some((b) => b.file === file)

/** Languages that some of these edits have not reached. */
export const leftIn = (edits: Edit[]) => [...new Set(edits.flatMap((e) => e.left ?? []))]

/** Where an edit can be seen: its block, or the component whose look it changes. */
export function seenAt(model: Model, e: Edit): { id?: string; key?: string; look?: Record<string, string> } {
  const target = e.type === "class" ? e.target : ""
  if (e.type === "variant" || target.includes("#"))
    return Object.values(model.components).flatMap(({ key, cva }) => {
      if (!cva) return []
      if (e.type === "variant") return cva.id === e.cva ? { key, look: { [e.group]: e.name } } : []
      const at = Object.entries(cva.groups).flatMap(([group, values]) => Object.keys(values).flatMap((name) => (values[name]?.target === target ? { key, look: { [group]: name } } : [])))
      return cva.base?.target === target ? { key } : at
    })[0] ?? {}
  // A block that the edit has made, or the one that it was made on.
  const ids = [`${e.file}:+${e.uid}:0`, target, "by" in e ? e.by : null, "id" in e ? e.id : null, model.tasks.find((t) => t.id === e.pair?.split("/")[0])?.element]
  return { id: ids.find((id) => id && model.elements[id]) ?? undefined }
}

/** Another look that no class of the code says. */
type RuleEdit = Extract<Edit, { type: "rule" | "library" | "inline" }>
const isRuleEdit = (e: Edit): e is RuleEdit => e.type === "rule" || e.type === "library" || e.type === "inline"
/** One for a part that no tag of the code shows: it is known by its name in the component that holds it. */
export type PieceEdit = RuleEdit & { piece: string }
export const isPieceEdit = (e: Edit): e is PieceEdit => isRuleEdit(e) && e.piece !== ""
/** What a block was called when its look was changed: the rule is still there when the block is not. */
export const calledIn = (e: Edit) => (isRuleEdit(e) && !e.piece ? e.name : "")
/** The component that it is a part of. Null for a block of a library that stands on a page by itself. */
export const homeOfPiece = (model: Model, { id, name }: PieceEdit): string | null => {
  const el = model.elements[id ?? ""]
  const isIt = (key: string | null | undefined) => Boolean(key && model.components[key]?.name === name)
  return [el?.component, el?.owner].find(isIt) ?? (el ? null : (Object.keys(model.components).find(isIt) ?? null))
}

/** What an edit has done, thing by thing. `back` takes only this one back, and `mark` is the language of words. */
export function linesOf(model: Model, e: Edit): { text: string; back?: Changes; mark?: string }[] {
  // Written anew for the code of others, it is still the edit that the person has made.
  if (e.type === "patch" && e.like) return linesOf(model, e.like).map(({ text, mark }) => ({ text, mark }))
  if (e.type === "locale") return [{ text: describe(model, e), mark: e.locale }]
  if (e.type !== "class" || e.was === undefined) return [{ text: describe(model, e) }]
  const all = changedBy(e.was, e.changes, model.theme)
  return all.length ? all.map(({ key, value, back }) => ({ text: describeChange(key, value, model.theme), back })) : [{ text: describe(model, e) }]
}

/** For which windows a rule is, where its conditions say nothing but that. */
function windowsLabel(at: string[] = []): string {
  const all = at.flatMap((one) => windowsIn(one) ?? [])
  if (!all.length || all.length < at.length) return ""
  const [from, to] = [Math.max(...all.map(({ from }) => from ?? 0)), Math.min(...all.map(({ to }) => to ?? Infinity))]
  return ` (экраны ${[from && `от ${from}`, to < Infinity && `до ${roundOf({ to, from: Math.floor(to) + 1 })}`].filter(Boolean).join(" ")} px)`
}

/** Plain blocks, the way they stand in a sentence. */
const BLOCKS: Record<string, string> = { heading: "заголовок", text: "абзац", row: "ряд", column: "колонка" }

function describe(model: Model, e: Edit): string {
  const name = (id: string) => (model.elements[id] ? nameOf(model, model.elements[id]) : "элемент")
  const part = (key?: string) => (key ? (model.components[key]?.name ?? key.split("#")[1]) : null)
  const [shown, ...others] = [e.picture?.file ?? e.picture?.files ?? e.picture?.name ?? []].flat().map((file) => file.split("/").at(-1)!)
  const added = others.length ? `Новые картинки: ${others.length + 1}` : `Новая картинка: ${shown}`
  const far = (way: string, file: string) => {
    const home = Object.values(model.components).find((c) => c.file === file && c.exported)
    return home ? ` ${way} ${home.name}` : ""
  }
  switch (e.type) {
    case "text":
      return `Текст: ${quote(e.value)}`
    case "prop": {
      const el = model.elements[e.id]
      const { as = e.name, label = propName(as), words } = (el?.chart ? settingsOfPart(el) : el?.settings)?.find((p) => p.name === e.name) ?? {}
      const word = words?.[String(e.value)]
      return `${label}: ${word ? lowered(word) : toldOf(e.value)}`
    }
    case "move":
      return `Перенос: ${e.name}`
    case "remove":
      if (e.to) return `Перенос${far("в", e.to)}: ${e.name}`
      return `Удаление: ${e.name}`
    case "duplicate":
      return `Копия: ${e.name}`
    case "list":
      if (e.act === "set") return `${e.name}, ${lowered(propName(e.key!))}: ${toldOf(e.value!, e.key)}`
      return `${{ move: "Перенос", copy: "Копия", remove: "Удаление" }[e.act]}: ${e.name}`
    case "share":
      return `Общее для всех файлов: ${e.name}`
    case "twin":
      return `Свой ${e.name} для одного места: ${e.as}`
    case "swap":
      return `${e.component} вместо ${e.name}`
    case "wear":
      return `Свой вид ${e.component} в одном месте`
    case "lend":
      return `${e.name} берёт вид от своего места`
    case "wrap":
      return `${e.name}: в ${{ row: "ряд", column: "колонку", box: "блок" }[e.direction]}`
    case "insert":
      if (e.from) return `${e.of ? "Копия" : "Перенос"}${far("из", e.from)}: ${e.name}`
      if (shown) return added
      if ("icon" in e) return `Новая иконка: ${e.icon.name}`
      return `Вставка: ${part(e.componentKey) ?? BLOCKS[e.block!] ?? readyName(e.block!).toLowerCase()}`
    case "class":
      return changesOf(e.changes).map(([key, value]) => describeChange(key, value, model.theme)).join(", ")
    case "replace":
      return `Самописный элемент заменён на ${part(e.componentKey)}`
    case "literal":
      return `Текст: ${quote(e.value)}`
    case "paint":
      if (e.at) return `${propName(e.name)}${e.at.length ? ` для «${e.at.join(", ")}»` : ""}: ${valueName(e.text!)}`
      return `${paintName(e.name)}: ${e.said ? lowered(colorWords(e.said)) : e.text}`
    case "locale":
      return `Текст: ${quote(e.value)}`
    case "phrase":
      return `${name(e.id)}: своя фраза`
    case "icon":
      return `Другая иконка: ${e.name}`
    case "picture":
      return `${e.picture?.moved ? "Картинка сдвинута" : "Другая картинка"}: ${shown}`
    case "patch":
      if (e.picture?.files) return added
      if (e.picture?.gone) return `Картинка убрана: ${shown}`
      if (shown) return `${e.picture!.light ? "Картинка легче" : e.picture!.moved ? "Картинка сдвинута" : "Другая картинка"}: ${shown}`
      if (e.literal) return `Текст: ${quote(e.literal.value)}`
      if (e.joint) return "Соединено с правками коллег"
      return `Claude: ${quote(e.name)}`
    case "asset":
      if (shown) return `${e.picture!.light ? "Картинка легче" : "Другая картинка"}: ${shown}`
      return `Claude: ${quote(e.name ?? "")}`
    case "piece":
      return `Вид ${e.name}`
    case "pieces":
      return `Вид: ${plural(e.of.length, "блок", "блока", "блоков")}`
    case "dub":
      return `Свой вид: ${name(e.id)}`
    case "rule":
    case "inline":
      return changesOf(Object.fromEntries(Object.entries(e.changes).map(([key, { util, css }]) => [key, util ?? linesLabel(css)])))
        // A part is only hidden and shown again, and a block may be laid out in another way.
        .map(([key, value]) => (key === DISPLAY && value === "hidden" ? "Скрыто" : key === DISPLAY && e.piece ? "Снова видно" : e.changes[key].util || !value ? describeChange(key, value, model.theme) : `${propertyLabel(key, model.theme)}: ${value}`))
        .join(", ") + (e.type === "rule" ? windowsLabel(e.at) : "")
    case "library":
      return describeChange(e.key, e.util, model.theme)
    case "variant":
      return `Новый вариант ${e.name}`
    case "head":
      if (e.name === "icon") return "Значок сайта"
      if (e.name === "image") return "value" in e && e.value ? (e.value === e.was ? "Адрес сайта в ссылке" : "Картинка для ссылки") : "Ссылка без картинки"
      if (e.name === "lang") return `Язык сайта: ${TONGUES[e.value] ?? e.value}`
      return `${{ title: "Название сайта", description: "Описание сайта", linkTitle: "Название в ссылке", linkDescription: "Описание в ссылке" }[e.name]}: ${e.value ? quote(e.value) : "убрано"}`
    case "font":
      return e.was === e.value ? `Файлы шрифта ${e.value}` : `Шрифт: ${e.value} вместо ${e.was ?? "системного"}`
    case "style":
      if (e.changes["/radius"]) return `Скругление «${shapeWords(e.name)}»${e.theme ? `, тема «${e.theme}»` : ""}: ${stepBy("radius", e.changes["/radius"], model.theme)?.name}`
      return [`Стиль «${typeWords(e.name)}»${e.theme ? `, тема «${e.theme}»` : ""}`, ...changesOf(e.changes).map(([key, value]) => lowered(describeChange(key, value, model.theme)))].join(", ")
    case "token": {
      const isIt = (place: SkinPlace) => place.file === e.file && String(place.way) === String(e.way)
      if (model.skin.corners.some(isIt)) return `Скругление углов${model.skin.corners.length > 1 ? ` «${cornerName(e.name)}»` : ""} на всём сайте`
      const [name, theme] = [`«${colorWords(rawName(e.name))}»`, e.theme ? `, тема «${e.theme}»` : ""]
      if (isFlutter(model) && !e.value) return `Цвет ${name} снова выбирает Flutter${theme}`
      return `${model.skin.raw.some(isIt) ? "Цвет палитры" : `Цвет ${called(model.platform).of}`} ${name}${theme}`
    }
  }
}

export const STATUS: Record<Session["status"], { label: string; tone: "default" | "component" | "custom" | "success" }> = {
  draft: { label: "В работе", tone: "custom" },
  saved: { label: "В ветке", tone: "component" },
  applied: { label: "Применён", tone: "success" },
  empty: { label: "Без правок", tone: "default" },
  sent: { label: "На проверке", tone: "component" },
  merged: { label: "Принято", tone: "success" },
}
