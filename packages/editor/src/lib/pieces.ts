// The parts of a component that no tag of the code shows: a library makes them, and a stylesheet or a theme dresses them. Here each of them is a thing with a name and a look, like any block.
import { changeClasses, colorName, tokens } from "tasweer/classes"

import type { Changes, EditInput, ElementInfo, Slot, Theme, Way, Wish } from "@/lib/api"
import { isTurned, split, type But, type PageRule, type Said } from "@/lib/cascade"
import { gradientIn, hasFrame, hasLine, hexOf, isClear, rgbOf, SIDES } from "@/lib/colors"
import { isAbout, isKept, wornFrom, type Own } from "@/lib/copies"
import type { Look } from "@/lib/preview"
import { alignIn, chainTo, endIn, endsOf, given, isOfLetters, letterStep, PROPERTIES, splitKey, stepBy, stepFor, stepsOf } from "@/lib/properties"
import { codesOf } from "@/lib/sides"
import { lookOf, seenBy, speaks, typeOf, type Tree, type TreeNode } from "@/lib/tree"
import { canGo, isForState, isLike, type Reach, type Want, type Written } from "@/lib/written"

export { hasFrame }

/** Elements that lie one in the other and are one thing for whoever looks at them, from the outside in. */
export type Piece = HTMLElement[]

/** The corners that are seen of an element. What holds a window is often a box without any look, and as large as the one in it that has them. */
export function cornersOf(outer: Element): string {
  const [dom, other] = seenBy(outer)
  if (!dom || other) return "0px"
  const { width, height } = dom.getBoundingClientRect()
  const isAsLarge = (one: Element) => {
    const box = one.getBoundingClientRect()
    return Math.abs(box.width - width) <= 1 && Math.abs(box.height - height) <= 1
  }
  // Before it there may be something small for the keyboard alone, but nothing much.
  for (let at: Element | undefined = dom; at; at = [...at.children].slice(0, 3).find(isAsLarge)) {
    const style = lookOf(at)
    if (style.borderRadius !== "0px" || hasFrame(style)) return style.borderRadius
  }
  return "0px"
}
const roomIn = (style: CSSStyleDeclaration) => SIDES.reduce((sum, side) => sum + (Number.parseFloat(style[`padding${side}`]) || 0), 0)
const isHtml = (dom: Element | null): dom is HTMLElement => dom !== null && "style" in dom
/** A line of words that something else has put into it, and that look the way it says: the name of a tab with a number beside it. */
function carries(dom: Element) {
  const found: Element[] = []
  for (const one of dom.querySelectorAll("*")) if (speaks(one) && found.push(one) > 2) return false
  return found.length > 0 && typeOf(found[0]) === typeOf(dom)
}
const isSeen = (dom: Element) => {
  const { width, height } = dom.getBoundingClientRect()
  const { visibility, opacity } = lookOf(dom)
  return width > 1 && height > 1 && visibility !== "hidden" && opacity !== "0"
}

/** Over what has been chosen from a list lies a field to type in. With nothing in it nobody sees it. */
function isBlank(dom: Element) {
  if (!dom.matches("input, textarea")) return false
  const { type, value, placeholder } = dom as HTMLInputElement
  // An empty field for a date shows how one is written.
  return /^(text|search|textarea)$/.test(type) && !value && !placeholder && !hasFrame(lookOf(dom))
}

/** Blocks that hold many of a kind. None of those is the same thing as the whole. */
const HOLDS = /^(table|thead|tbody|tfoot|tr|ul|ol|dl)$/
/** What is in one of these belongs to it: a press on the words of a button is one on the button. */
const CONTROL = "button, a, label, td, th, li, option, summary, [role=button], [role=tab], [role=option], [role=menuitem], [role=treeitem], [role=switch], [role=checkbox], [role=radio], [role=gridcell], [role=columnheader]"
/** A field or a line of a list is hardly higher. */
const LOW = 64

/** Where the things are looked for: what one block of the code has made. `tops` are the outermost elements of it, and what other blocks have put in there is not a part of it. */
export type Ground = { tops: Element[]; isIn(dom: Element): boolean }
export const groundOf = ({ byDom }: Pick<Tree, "byDom">, node: TreeNode): Ground => ({ tops: node.doms, isIn: (dom) => byDom.get(dom) === node })
const isWithin = (dom: Element | null, { tops }: Ground): dom is Element => dom !== null && tops.some((top) => top.contains(dom))

/** The only thing that an element shows. Null when there are several, or words of its own. */
function onlyIn(dom: Element, { isIn }: Ground): HTMLElement | null {
  if (HOLDS.test(dom.localName) || speaks(dom)) return null
  const all = [...dom.children].filter((one) => isSeen(one) && !/^(absolute|fixed)$/.test(lookOf(one).position))
  const [only] = all
  if (all.length !== 1 || !isHtml(only) || !isIn(only)) return null
  // A box in a box that has a look of its own is another thing.
  const [outer, inner] = [lookOf(dom), lookOf(only)]
  return hasFrame(outer) && hasFrame(inner) && !(isClear(outer.backgroundColor) && !hasLine(outer)) ? null : only
}

/** The whole thing that an element is a part of. */
export function pieceOf(dom: Element, ground: Ground): Piece {
  let first = dom
  while (!ground.tops.includes(first) && isWithin(first.parentElement, ground) && onlyIn(first.parentElement, ground) === first) first = first.parentElement
  const all = isHtml(first) ? [first] : []
  for (let next = all.length ? onlyIn(first, ground) : null; next; next = onlyIn(next, ground)) all.push(next)
  return all
}
/** The things around one, the nearest first. */
export function around(piece: Piece, ground: Ground): Piece[] {
  const found: Piece[] = []
  for (let at = piece[0]; at && !ground.tops.includes(at) && isWithin(at.parentElement, ground); at = found.at(-1)![0]) found.push(pieceOf(at.parentElement!, ground))
  return found
}

/** The things right in one. */
export const inside = (piece: Piece, ground: Ground): Piece[] => [...(piece.at(-1)?.children ?? [])].flatMap((dom) => (ground.isIn(dom) && isSeen(dom) ? [pieceOf(dom, ground)] : [])).filter((one) => one.length)

/** What a press there means: with `deep` the smallest thing, otherwise the button, the field or the cell that it is in. */
export function pieceAt(dom: Element, ground: Ground, deep = false): Piece {
  let from: Element | null = dom
  while (from && isWithin(from, ground) && (!ground.isIn(from) || (isBlank(from) && !ground.tops.includes(from)))) from = from.parentElement
  if (!isWithin(from, ground)) return []
  const at = pieceOf(from, ground)
  if (deep || !at.length) return at
  const control = at[0].closest<HTMLElement>(CONTROL)
  if (isWithin(control, ground)) return pieceOf(control, ground)
  if (at.some((one) => hasFrame(lookOf(one)))) return at
  const [near] = around(at, ground)
  return near && near[0].getBoundingClientRect().height <= LOW && near.some((one) => hasFrame(lookOf(one))) ? near : at
}

/** Which of the children to go to, from the outermost element on: the page may be drawn anew, and the thing is found again. */
export function pathTo(piece: Piece, { tops }: Ground): number[] | null {
  const path: number[] = []
  for (let at: Element = piece[0]; at; at = at.parentElement!) {
    const top = tops.indexOf(at)
    if (top >= 0) return [top, ...path]
    if (!at.parentElement) return null
    path.unshift([...at.parentElement.children].indexOf(at))
  }
  return null
}
export function pieceBy(path: number[], ground: Ground): Piece | null {
  const [top, ...rest] = path
  const dom = rest.reduce<Element | undefined>((at, i) => at?.children[i], ground.tops[top])
  return dom?.isConnected && ground.isIn(dom) ? pieceOf(dom, ground) : null
}

/** What the parts of components are called, by their classes: "item" of a row of tabs is `segmented-item`. */
const NAMES: Record<string, string> = {
  btn: "Кнопка", button: "Кнопка", segmented: "Ряд вкладок", "segmented-item": "Вкладка", tabs: "Вкладки", "tabs-nav": "Ряд вкладок", "tabs-tab": "Вкладка", tab: "Вкладка", "tabs-ink-bar": "Черта под вкладкой", "tabs-content": "Содержимое",
  table: "Таблица", "table-thead": "Шапка таблицы", "table-tbody": "Строки таблицы", "table-row": "Строка", "table-cell": "Ячейка", "table-column-title": "Название столбца", "table-column-sorter": "Стрелки сортировки", "table-placeholder": "Пустая таблица",
  pagination: "Номера страниц", "pagination-item": "Номер страницы", "pagination-prev": "Стрелка назад", "pagination-next": "Стрелка вперёд", "pagination-total-text": "Сколько всего",
  input: "Поле", "input-affix-wrapper": "Поле", textarea: "Поле", "input-number": "Поле", "input-search": "Поле поиска", select: "Поле со списком", "select-content": "Выбранное значение", "select-dropdown": "Открытый список", "select-item": "Пункт списка", "select-suffix": "Стрелка списка", "select-arrow": "Стрелка списка",
  picker: "Поле даты", "picker-panel": "Календарь", "picker-cell": "День", "picker-dropdown": "Открытый календарь", tag: "Метка", chip: "Метка", badge: "Метка", card: "Карточка", "card-head": "Шапка карточки", "card-head-title": "Заголовок карточки", "card-body": "Содержимое карточки", "card-extra": "Справа в шапке", "card-actions": "Кнопки карточки",
  modal: "Окно", "modal-header": "Шапка окна", "modal-title": "Заголовок окна", "modal-body": "Содержимое окна", "modal-footer": "Низ окна", "modal-close": "Крестик", "modal-mask": "Затемнение", "modal-wrap": "Место вокруг окна", drawer: "Боковое окно", dialog: "Окно",
  "form-item": "Поле с подписью", "form-item-label": "Подпись поля", "form-item-explain": "Пояснение под полем", "form-item-extra": "Пояснение под полем", checkbox: "Галочка", "checkbox-wrapper": "Галочка с подписью", radio: "Кружок выбора", "radio-wrapper": "Кружок с подписью", switch: "Переключатель", "switch-handle": "Бегунок", "switch-inner": "Надпись в переключателе",
  descriptions: "Список сведений", "descriptions-item": "Строка сведений", "descriptions-item-label": "Название", "descriptions-item-content": "Значение", "dropdown-menu": "Меню", "dropdown-menu-item": "Пункт меню", menu: "Меню", "menu-item": "Пункт меню", tooltip: "Подсказка", popover: "Всплывающее окно", alert: "Сообщение", avatar: "Фото", divider: "Линия", empty: "Пустой список", spin: "Загрузка", progress: "Полоса прогресса", steps: "Шаги", "steps-item": "Шаг", collapse: "Раскрывающийся блок", "collapse-header": "Шапка блока", breadcrumb: "Путь", statistic: "Показатель", upload: "Загрузка файла", tree: "Дерево", "tree-node": "Пункт дерева", notification: "Уведомление", message: "Сообщение", list: "Список", "list-item": "Пункт списка", skeleton: "Заглушка", rate: "Оценка", slider: "Ползунок",
  "icon-button": "Кнопка", fab: "Кнопка", "mini-fab": "Кнопка", "button-toggle": "Кнопка", "button-toggle-group": "Ряд кнопок", toolbar: "Панель", "app-bar": "Панель", sidenav: "Боковое меню", "nav-list": "Меню", "list-item-title": "Название пункта", "tab-group": "Вкладки", "tab-header": "Ряд вкладок", "tab-body": "Содержимое",
  "card-title": "Заголовок карточки", "card-subtitle": "Подзаголовок карточки", "card-header": "Шапка карточки", "card-content": "Содержимое карточки", "card-footer": "Низ карточки", "card-image": "Картинка карточки", "card-media": "Картинка карточки", "card-avatar": "Фото",
  "dialog-container": "Окно", "dialog-title": "Заголовок окна", "dialog-content": "Содержимое окна", "dialog-actions": "Кнопки окна", "chip-set": "Ряд меток", "chip-cell": "Метка", "chip-action": "Метка", "chip-text-label": "Метка", "header-cell": "Заголовок столбца", "header-row": "Шапка таблицы", "footer-row": "Итоги таблицы", paginator: "Номера страниц",
  hint: "Пояснение под полем", "form-field": "Поле", "form-field-hint": "Пояснение под полем", "form-field-error": "Пояснение под полем", datepicker: "Поле даты", "slide-toggle": "Переключатель", "radio-button": "Кружок с подписью", "progress-bar": "Полоса прогресса", "progress-spinner": "Загрузка", "snack-bar": "Сообщение", snackbar: "Сообщение", "expansion-panel": "Раскрывающийся блок", "expansion-panel-header": "Шапка блока",
}
/** The same by the last word alone, for components that are not known. */
const ENDS: Record<string, string> = {
  item: "Пункт", label: "Подпись", title: "Заголовок", heading: "Заголовок", header: "Шапка", head: "Шапка", body: "Содержимое", content: "Содержимое", footer: "Низ", icon: "Значок", arrow: "Стрелка", close: "Крестик", clear: "Крестик", prefix: "Слева в поле", suffix: "Справа в поле", description: "Описание", text: "Текст", cell: "Ячейка", row: "Строка", input: "Поле", placeholder: "Подсказка в поле", extra: "Дополнение", actions: "Кнопки", mask: "Затемнение", backdrop: "Затемнение", handle: "Бегунок", thumb: "Бегунок", track: "Дорожка", rail: "Дорожка", dot: "Точка", option: "Пункт списка", trigger: "Кнопка", overlay: "Затемнение",
}
const ROLES: Record<string, string> = { button: "Кнопка", tab: "Вкладка", tablist: "Ряд вкладок", option: "Пункт списка", listbox: "Список", menu: "Меню", menuitem: "Пункт меню", dialog: "Окно", switch: "Переключатель", checkbox: "Галочка", radio: "Кружок выбора", textbox: "Поле", combobox: "Поле со списком", tooltip: "Подсказка", alert: "Сообщение", img: "Картинка", progressbar: "Полоса прогресса", separator: "Линия" }
const TAGS: Record<string, string> = { button: "Кнопка", a: "Ссылка", input: "Поле", textarea: "Поле", select: "Поле со списком", th: "Заголовок столбца", td: "Ячейка", tr: "Строка", table: "Таблица", thead: "Шапка таблицы", tbody: "Строки таблицы", img: "Картинка", svg: "Значок", h1: "Заголовок", h2: "Заголовок", h3: "Заголовок", h4: "Заголовок", h5: "Заголовок", h6: "Заголовок", p: "Текст", li: "Пункт", ul: "Список", ol: "Список", label: "Подпись", hr: "Линия" }
/** A noun decides how what is said of it ends. */
const ENDINGS: [RegExp, string][] = [[/^\S*[ая](\s|$)/, "ая"], [/^\S*[ое](\s|$)/, "ое"], [/^\S*[ыи](\s|$)/, "ые"], [/./, "ый"]]
const STATES: Record<string, string> = { selected: "выбранн", active: "выбранн", checked: "отмеченн", disabled: "недоступн", open: "открыт", expanded: "раскрыт", error: "с ошибкой", loading: "с загрузкой" }

const parted = (name: string, prefix: string | null) => {
  const bare = prefix && name.startsWith(`${prefix}-`) ? name.slice(prefix.length + 1) : name.replace(/^(Mui|mantine-|chakra-|p-|v-|el-|bp\d-|rs-|mat-mdc-|mdc-evolution-|mdc-|mat-|cdk-)/, "")
  return bare.replace(/([a-z\d])([A-Z])/g, "$1-$2").toLowerCase().split(/[-_]+/).filter((word) => word && word !== "root")
}
const wordFor = (words: string[]) => {
  for (let n = words.length; n; n--) if (NAMES[words.slice(0, n).join("-")] && (n === words.length || !ENDS[words.at(-1)!])) return NAMES[words.slice(0, n).join("-")]
  return ENDS[words.at(-1) ?? ""] ?? null
}
/** What nothing tells the kind of. */
export const NAMELESS = "Часть"
/** The same for a tag that a library has thought of: `mat-card-title`. Null for one that nobody knows here. */
export const wordForTag = (tag: string) => (tag.includes("-") ? wordFor(parted(tag, null)) : null)
/** All that it holds is one drawing. */
const isDrawing = (dom: Element | undefined) => dom?.querySelectorAll("svg").length === 1 && !dom.textContent!.trim()
/** What a person calls it: "Вкладка", and with its state "Вкладка, выбранная". */
export function nameOf(piece: Piece, written: Pick<Written, "prefix" | "nameOf" | "theirName">): { name: string; state: string } {
  const by = (dom: HTMLElement) => {
    // A cell of the head and one of a row have the same class.
    if (/^(th|td)$/.test(dom.localName)) return TAGS[dom.localName]
    // The project may call it by a word of its own, and the library then still by one that is known.
    const word = [written.nameOf(dom), written.theirName(dom)].flatMap((cls) => (cls && wordFor(parted(cls, written.prefix))) || [])[0]
    return word ?? ROLES[dom.getAttribute("role") ?? ""] ?? TAGS[dom.localName] ?? null
  }
  // What only holds a window in its place is not what is seen of it.
  const seen = piece.length > 1 ? piece.filter((dom) => hasFrame(lookOf(dom))) : []
  const name = [...seen, ...piece].map(by).find((one) => one !== null) ?? (piece.some(speaks) ? "Текст" : isDrawing(piece.at(-1)) ? "Значок" : NAMELESS)
  const classes = piece.flatMap((dom) => [...dom.classList].flatMap((cls) => parted(cls, written.prefix).at(-1) ?? []))
  const said = Object.keys(STATES).find((state) => classes.includes(state) || piece.some((dom) => dom.getAttribute(`aria-${state}`) === "true" || dom.dataset.state === state))
  const state = !said ? "" : / /.test(STATES[said]) ? STATES[said] : STATES[said] + ENDINGS.find(([end]) => end.test(name))![1]
  return { name, state }
}
export const fullName = ({ name, state }: { name: string; state: string }) => (state ? `${name}, ${state}` : name)

/** So many elements are looked through at most: a table may have thousands of the same. */
const MANY = 600
/** Every kind of thing that a component is made of, one of each, in the order that they stand in. */
export function kindsIn(ground: Ground, written: Written, most = 14): Piece[] {
  const found = new Map<string, Piece>()
  let left = MANY
  const visit = (dom: Element) => {
    if (found.size >= most || left-- < 0 || !isHtml(dom) || !ground.isIn(dom) || (isBlank(dom) && !ground.tops.includes(dom))) return
    if (!isSeen(dom)) {
      // What holds a window has no size itself, and all that is in it lies over the page.
      if (ground.tops.includes(dom) && lookOf(dom).overflow === "visible") for (const child of dom.children) visit(child)
      return
    }
    const piece = pieceOf(dom, ground)
    const called = nameOf(piece, written)
    if (!found.has(fullName(called)) && called.name !== NAMELESS) found.set(fullName(called), piece)
    for (const child of (piece.at(-1) ?? dom).children) visit(child)
  }
  ground.tops.forEach(visit)
  return [...found.values()]
}

/** Every kind of thing there that the project has taken off the page, each by its outermost element. */
export function hiddenIn(ground: Ground, written: Written, most = 14): HTMLElement[] {
  const kindOf = (dom: Element) => [dom, dom.parentElement].map((one) => one?.getAttribute("class")).join()
  const met = new Map<string, boolean>()
  const isGone = (dom: Element | null): boolean => dom !== null && (met.get(kindOf(dom)) || isGone(dom.parentElement))
  const found: HTMLElement[] = []
  for (const dom of written.hidden()) {
    if (found.length >= most) break
    const kind = kindOf(dom)
    if (met.has(kind) || !isWithin(dom, ground) || !ground.isIn(dom) || isGone(dom.parentElement)) continue
    met.set(kind, written.hiderOf(dom) !== null)
    if (met.get(kind)) found.push(dom)
  }
  return found.filter((dom) => !found.some((other) => other !== dom && other.contains(dom)))
}
/** What lies over the page behind a window, and has nothing in it. */
const isMask = (dom: Element) => !dom.childElementCount && !speaks(dom) && lookOf(dom).position === "fixed"
/** The boxes that hold all that is seen of some elements, from the outside in. Whoever takes one of them takes the whole. */
export function allIn(doms: Element[]): Element[] {
  // The box of a window has no height of its own, as all in it floats.
  const seen = (some: Element[]): Element[] => some.flatMap((dom) => (isMask(dom) || lookOf(dom).display === "none" ? [] : isSeen(dom) ? [dom] : seen([...dom.children])))
  const all: Element[] = []
  for (let some = seen(doms); some.length === 1; some = speaks(some[0]) || some[0].matches("svg") ? [] : seen([...some[0].children])) all.push(some[0])
  return all.length ? all : doms
}
/** A box without any size cuts off all that is in it. A table measures its columns in such ones. */
const isCutOff = ({ parentElement: box }: Element): boolean => {
  if (!box) return false
  const { width, height } = box.getBoundingClientRect()
  return ((width < 1 || height < 1) && /hidden|clip/.test(lookOf(box).overflow)) || isCutOff(box)
}
/** Those of a kind that can be seen, each of them once. */
export const seenOf = (doms: HTMLElement[]) => doms.filter((dom) => isSeen(dom) && !isCutOff(dom) && !doms.some((other) => other !== dom && other.contains(dom)))

/** By what the list of changes knows that a part was hidden, or shown again. */
export const DISPLAY = "/display"

const TEXT = ["fontSize", "weight", "color", "align", "leading", "tracking", "italic", "line", "letters"]
const FRAME = ["bg", "radius", "borderWidth", "borderT", "borderR", "borderB", "borderL", "borderColor", "borderStyle", "shadow"]
const INSIDE = ["direction", "gap", "gapX", "gapY", "items", "justify", "wrap"]
/** All that can be said of a part in one line of CSS. */
const CAN = [...TEXT, ...FRAME, ...INSIDE, ...codesOf("p"), ...codesOf("m"), "opacity", "w", "h", "minW", "minH", "maxW", "maxH"]
/** And of a block of the code besides that: how it holds what is in it, and how it stands among the others. */
const MORE = ["display", "cols", "stretch", "grow", "shrink", "span", "aspect", "overflow", "fit", "self", "position", "top", "right", "bottom", "left", "z"]
/** Stylesheets and themes are written for any screen, so the widest is what a part is changed on. */
export const WIDE = 100_000
/** States that a part can have another look in, wherever it is said. */
export const WHENS = ["hover", "active", "focus-visible", "disabled"]

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"].map((corner) => `border-${corner}-radius`)
const EDGE = { t: "top", r: "right", b: "bottom", l: "left" }
const edges = (what: string) => Object.entries(EDGE).map(([code, side]) => [`border${code.toUpperCase()}`, `border-${side}-${what}`] as Line)
/** One line of CSS, and the property that is about nothing but it: "pl" for `padding-left`. */
type Line = [code: string, name: string]
/** The lines that a property is about. */
export function linesOf(property: string): Line[] {
  const [, box, code] = property.match(/^([pm])([xytrbl]?)$/) ?? []
  if (box) return (code === "x" ? ["l", "r"] : code === "y" ? ["t", "b"] : code ? [code] : ["t", "r", "b", "l"]).map((side) => [box + side, `${box === "p" ? "padding" : "margin"}-${EDGE[side as "t"]}`])
  if (property === "gap") return [["gapY", "row-gap"], ["gapX", "column-gap"]]
  if (property === "radius") return CORNERS.map((name) => ["radius", name])
  if (property === "borderWidth") return edges("width")
  if (property === "borderColor") return edges("color").map(([, name]) => ["borderColor", name])
  if (property === "borderStyle") return edges("style").map(([, name]) => ["borderStyle", name])
  return (PROPERTIES[property].css ?? []).map((name) => [property, kebab(name)])
}

/** Names of shadows mean these where the site does not say anything else. */
const SHADOWS: Record<string, string> = {
  "shadow-none": "none", "shadow-xs": "0 1px 2px 0 rgb(0 0 0 / 0.05)", "shadow-sm": "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)", "shadow-md": "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
  "shadow-lg": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)", "shadow-xl": "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)", "shadow-2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)",
}
/** The same shadows in the same words, whoever has written them: `rgba(0, 0, 0, 0.1) 0px 1px 3px 0px` is `0 1px 3px rgb(0 0 0 / 0.1)`. */
const shadowIn = (value: string) =>
  split(value).map((one) => {
    const parts = split(one, " ")
    const [sizes, others] = [parts.filter((part) => /^-?[\d.]+(px)?$/.test(part)).map(Number.parseFloat), parts.filter((part) => !/^-?[\d.]+(px)?$/.test(part) && part !== "inset")]
    return [...[0, 1, 2, 3].map((i) => sizes[i] ?? 0), ...others.map((color) => (/^rgba?\(/.test(color) ? (color.match(/[\d.]+/g) ?? []).map(Number).join() : color)), parts.includes("inset")].join(" ")
  }).join()
/** What a class says in CSS. A colour is only named here: the code has its own words for it. */
function cssOf(property: string, util: string, theme: Theme): string | null {
  const icon = PROPERTIES[property]?.icons?.[util]
  if (icon) return icon[2]
  if (property === "shadow") return (theme.shadow[util.slice(7)] ? String(theme.shadow[util.slice(7)]) : null) ?? SHADOWS[util] ?? null
  return stepBy(property, util, theme)?.css ?? null
}

const ROUND = 999
/** How the classes of some properties begin, where that is another word. */
const WORDS: Record<string, string> = { minW: "min-w", maxW: "max-w", minH: "min-h", maxH: "max-h", weight: "font", stretch: "flex", cols: "grid-cols", radius: "rounded" }
/** One line may be said in several ways, and the browser has one more for some of them. */
const ALIKE: Record<string, Record<string, string>> = {
  stretch: { "0 0 auto": "none", "1 1 0px": "1 1 0%", "1 1 0": "1 1 0%" }, aspect: { "1 / 1": "1" }, weight: { bold: "700", normal: "400" },
}
/** Those that say where in a row something stands. */
const PLACED = /^(items|justify|self)$/
/** A class for what no step says, `opacity-[0.55]`. Null for a value that nobody would know again. */
function utilFor(property: string, said: string): string | null {
  const [, side] = property.match(/^border([TRBL])$/) ?? []
  if (side) return /^[\d.]+px$/.test(said) ? `border-${side.toLowerCase()}-${Number.parseFloat(said)}` : null
  if (property === "stretch" && /^[\d.]+ 1 0(%|px)?$/.test(said)) return `flex-[${Number.parseFloat(said)}]`
  if (property === "shadow") {
    // The colour stands in front where the browser says it, and behind in every other place.
    return split(said).map((one) => split(one, " ").toSorted((a, b) => Number(/^[^-\d]/.test(a)) - Number(/^[^-\d]/.test(b))).join(" ")).join()
      .replace(/^(.+)$/, (all) => (/^-?[\d.]/.test(all) ? `shadow-[${inBrackets(all)}]` : "")) || null
  }
  const isKnown = { weight: /^\d+$/, opacity: /^[\d.]+$/, z: /^-?\d+$/, aspect: /^[\d.]+( \/ [\d.]+)?$/, stretch: /^[\d.]+ [\d.]+ \S+$/, cols: /^(?!none|subgrid)/, radius: /^[\d.]+%$/ }[property]?.test(said)
  return isKnown ? `${WORDS[property] ?? property}-[${inBrackets(said)}]` : null
}
const inBrackets = (css: string) => css.replaceAll("_", "\\_").replace(/\s*([/,])\s*/g, "$1").replace(/\s+/g, "_")
/** So many columns of the same width, `repeat(3, 1fr)`. */
const columnsIn = (value: string): number | null => {
  const isEven = (one: string) => /^(minmax\(0(px)?, ?1fr\)|1fr)$/.test(one)
  const [, count, one] = value.match(/^repeat\((\d+), ?(.+)\)$/) ?? []
  if (count) return isEven(one) ? Number(count) : null
  const all = split(value, " ")
  return all.every(isEven) ? all.length : null
}
/** A part of the room around, the way that people write it: `50%`. */
const shareOf = (css: string | undefined) => {
  const [, part, whole] = css?.match(/^calc\(100% \* (\d+)\/(\d+)\)$/) ?? []
  return part ? `${Math.round((Number(part) / Number(whole)) * 1e6) / 1e4}%` : null
}

/** A colour without what Tailwind adds to every one of them. */
const plainColor = (value: string) => value.replace(/\s*\/\s*(var\(--tw-[\w-]+(,\s*[\d.]+)?\)|<alpha-value>|1|100%)\s*(?=\))/, "").replace(/\s+/g, " ").trim()
export const hexIn = (color: string) => {
  const [, r, g, b, a = "1"] = color.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/) ?? []
  return r === undefined ? null : hexOf([Number(r), Number(g), Number(b), Number(a)])
}
/** The same for a colour in any words, `oklch(0.6 0.2 250)`. Null for what is none by itself. */
function hexFor(color: string): string | null {
  const plain = hexIn(color)
  if (plain || /\bcurrentcolor\b|var\(/i.test(color) || !/^(#[\da-f]+|[a-z]+|[a-z-]+\(.+\))$/i.test(color)) return plain
  const rgb = rgbOf(color)
  // Nothing is painted where the words are no colour.
  return rgb[3] ? hexOf(rgb) : null
}
/** What a line says once every variable in it is what it stands for there, and its sizes are in pixels. */
const meant = ({ dom, value }: Said) =>
  value.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (all, name: string) => lookOf(dom).getPropertyValue(name).trim() || all)
    .replace(/^(-?[\d.]+)rem$/, (_, n) => `${Number(n) * Number.parseFloat(lookOf(dom.ownerDocument.documentElement).fontSize)}px`)
/** The name that the site has for a colour of its code, `primary/50` with some of it see-through. */
function colorIn(value: string, values: Record<string, string>): string | null {
  const said = plainColor(value)
  // Some that make the sheets of a page have shorter words for it.
  if (/^(transparent|rgba\(0, 0, 0, 0\)|#0{4}(0{4})?)$/.test(said)) return "transparent"
  const [, prop] = said.match(/^var\(--color-([\w-]+)\)$/) ?? []
  if (prop && prop in values) return prop
  const names = Object.keys(values)
  const [, near] = said.match(/^var\((--[\w-]+),/) ?? []
  const whole = names.find((name) => plainColor(values[name]) === (near ? `var(${near})` : said))
  if (whole) return whole
  const [, mixed, part] = said.match(/^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/) ?? []
  if (mixed) return colorIn(mixed, values)?.concat(`/${part}`) ?? null
  const [, base, share] = said.match(/^(.+?)\s*\/\s*([\d.]+%?)\)$/) ?? []
  const name = base && names.find((name) => plainColor(values[name]) === `${base})`)
  return name ? `${name}/${share.endsWith("%") ? share.slice(0, -1) : Math.round(Number(share) * 100)}` : null
}

/** What stands behind the name of a side: "-4" of `pl-4`, and with the sign before it for `-ml-4`. */
const behind = (util: string) => util.replace(/^(-?)(?:[pm][xytrbl]?|gap(?:-[xy])?|border(?:-[trbl])?)(?=-|$)/, "$1|")

export type PieceLook = ReturnType<typeof readPiece>
type Site = {
  theme: Theme
  colorValues: Record<string, string>
  /** What is open, and where that is seen. */
  reach: Reach
  /** The copy that this stands in, `<Button className="!px-0">`. */
  copy?: ElementInfo | null
  /** Rules that only this one goes by, where the look of all others like it is meant. */
  but?: But
  /** What on the page has a line of CSS from the same place. */
  alikeBy?(names: string[], dom: HTMLElement): HTMLElement[]
  /** It is a tag of the code, and all that is said of such a one can be said of it. */
  isBlock?: boolean
  /** Others get the same line with it, and their letters may be of another size. */
  isShared?: boolean
  /** The element that the room inside is given to where none has any. */
  room?: HTMLElement
  /** On a phone words are blocks of their own: only those have letters, and they put nothing into rows. */
  isText?: boolean
  /** It shows nothing but a picture, which leaves no room around it and has nothing to lay out. */
  isPicture?: boolean
  /** It is an icon, and has little else than a size, which is that of a letter or both sides of a drawing. `ink` is the colour of one that the browser does not tell. */
  icon?: { size: string; ink: string | null; /** It takes nothing else. */ only?: string[] }
  /** On a narrow screen: the condition for such ones, and whether what is said of some lines there is for them alone. */
  narrow?: { name: string; isOnly(names: string[]): boolean } | null
}
/** What the browser says of a drawing, but for its colour. */
const inked = (style: CSSStyleDeclaration, ink: string) =>
  new Proxy(style, { get: (whole, name: string) => (name === "color" ? ink : name === "getPropertyValue" ? (prop: string) => (prop === "color" ? ink : whole.getPropertyValue(prop)) : whole[name as "width"]) })
/** The look of a part, in the same words as that of any block, and how to write another one. */
export function readPiece(piece: Piece, written: Written, site: Site) {
  const { theme, colorValues, reach, copy = null, but: apart = [], isBlock = false, isShared = false, isText, isPicture, icon, room, narrow = null } = site
  const can = icon ? (icon.only ?? [icon.size, "color", "opacity", ...codesOf("m")]) : (isBlock ? [...CAN, ...MORE] : CAN).filter((property) => (PROPERTIES[property].isIn?.(theme) ?? true) && (isText === undefined || !(isText ? INSIDE : TEXT).includes(property)) && !(isPicture && (INSIDE.includes(property) || codesOf("p").includes(property))))
  const looks = new Map(piece.map((dom) => [dom, icon?.ink ? inked(lookOf(dom), icon.ink) : lookOf(dom)]))
  const styleOf = (dom: HTMLElement) => looks.get(dom)!
  const [outer, inner] = [piece[0], piece.at(-1)!]
  const box = piece.find((dom) => hasFrame(styleOf(dom))) ?? piece.find((dom) => Number.parseFloat(styleOf(dom).borderTopLeftRadius) > 0) ?? outer
  const roomy = piece.reduce((best, dom) => (roomIn(styleOf(dom)) > roomIn(styleOf(best)) ? dom : best), room ?? box)
  const row = piece.findLast((dom) => /flex|grid/.test(styleOf(dom).display)) ?? null
  /** What is high because it is told so, at least so much. */
  const tall = piece.find((dom) => ["height", "min-height"].some((name) => { const line = written.cascade.said(dom, name); return line && !/^(auto|0|0px|100%|none|initial)$/.test(line.value) })) ?? outer
  const isAtLeast = /^(auto|100%|)$/.test(written.cascade.said(tall, "height")?.value ?? "") && (written.cascade.said(tall, "min-height")?.value ?? "0px") !== "0px"
  const tellers = new Map<string, HTMLElement>()
  /** Words look the way that the thing around them is told to, and a selected tab may tell it in another way than the rest. */
  const tellerOf = (property: string) => {
    if (!tellers.has(property)) {
      const by = written.cascade.said(inner, kebab(PROPERTIES[property].css![0]))?.dom
      tellers.set(property, piece.find((dom) => dom === by) ?? inner)
    }
    return tellers.get(property)!
  }
  /** Which of the elements a property is about. */
  const whose = (property: string): HTMLElement =>
    TEXT.includes(property) ? tellerOf(property) : FRAME.includes(property) ? box : INSIDE.includes(property) ? (row ?? inner) : /^p[xytrbl]?$/.test(property) ? roomy : property === "h" ? tall : outer
  /** The colour of a line is asked about where there is one. In an app on React Native all sides have the same kind of it. */
  const drawn = Object.values(EDGE).filter((side) => Number.parseFloat(styleOf(box).getPropertyValue(`border-${side}-width`)) > 0)
  /** A colour takes the place of a gradient, and does not lie beneath it. */
  const isGradient = (state: string): boolean => {
    const line = state ? written.cascade.saidOn(box, "background-image", state) : null
    return line && isForState(line, state) ? /gradient\(/.test(line.value) : gradientIn(styleOf(box)) !== null
  }
  const lines = (property: string, state = ""): Line[] =>
    property === "bg" && isGradient(state) ? [["bg", "background-image"], ["bg", "background-color"]] : property === "h" && isAtLeast ? [["h", "min-height"]] : /^border(Color|Style)$/.test(property) && drawn.length && !(theme.native && property === "borderStyle") ? linesOf(property).filter(([, name]) => drawn.some((side) => name.includes(side))) : linesOf(property)

  /** The classes that decide a property, line by line. Null when something else says one of them. */
  const utilitiesOf = (property: string) => {
    const rules = lines(property).map(([, name]) => written.cascade.said(whose(property), name)?.rule)
    return rules.every((rule) => rule && written.isUtility(rule)) ? (rules as PageRule[]) : null
  }
  /** What its copy says itself by classes that win over all that a stylesheet says of the part. */
  const own: Own = {}
  const but: But = [...apart]
  for (const property of copy ? CAN : []) {
    const keys = wornFrom(copy, whose(property), theme)[property]
    const rules = keys && utilitiesOf(property)
    if (rules) (own[property] = keys), but.push(...rules)
  }
  const isApart = (property: string) => lines(property).every(([, name]) => apart.includes(written.cascade.saidOn(whose(property), name)?.rule as PageRule | null))
  for (const property of apart.length ? can : []) if (endsOf(property)[0] === property && isApart(property)) own[property] = [`/${property}`]

  /** The class that says the same as the project does. Nothing where the project says nothing itself. */
  const utilOf = (property: string, state: string): string | null => {
    const dom = whose(property)
    const names = lines(property, state).map(([, name]) => name)
    const all = names.map((name) => written.saidBy(dom, name, reach.tops, state, but))
    const [first] = all
    if (first && names[0] === "background-image") return `bg-[${(state ? first.line.value : styleOf(dom).backgroundImage).replace(/\s+/g, "_")}]`
    if (!first || all.some((one) => !one)) return null
    const now = !state && isKept(own, property) ? written.without(dom, names, but) : names.map((name) => styleOf(dom).getPropertyValue(name))
    if (!state && now.some((value) => value !== now[0])) return null
    const def = PROPERTIES[property]
    // How large it comes out is up to the room around it: `100%` and `auto` are what the code says.
    const isLaid = /^(m[trbl]|[wh]|(min|max)[WH]|top|right|bottom|left)$/.test(property) && !/^(-?[\d.]+(px|rem|em)|0)$|var\(|calc\(|clamp\(/.test(first.line.value)
    const said = state ? meant(first.line) : isLaid && first.theme === null ? first.line.value : now[0]
    if (def.color) {
      const name = first.theme?.color ?? colorIn(first.line.value, colorValues) ?? (!state && isClear(now[0]) ? "transparent" : null)
      const hex = name ? null : hexFor(said)
      return name || hex ? `${def.color}-${name ?? `[${hex}]`}` : null
    }
    if (property === "h" && isAtLeast && first.theme === null && first.line.name !== "min-height") return null
    if (isOfLetters(property) && first.theme === null) {
      // A share of other letters comes here in pixels.
      const isItself = first.line.dom === dom || !/(em|%)$/.test(first.line.value)
      return ((isItself ? letterStep(property, state ? said : first.line.value, theme) : null) ?? (state ? null : letterStep(property, now[0], theme)))?.util ?? null
    }
    const size = first.theme?.px !== undefined && state ? `${first.theme.px}px` : said
    // Nobody means the number, but corners that are as round as they can be.
    if (property === "radius" && Number.parseFloat(size) >= ROUND) return "rounded-full"
    if (/^-?[\d.]+px$/.test(size) && def.sized) return stepFor(property, String(Math.round(Number.parseFloat(size) * 100) / 100), theme)?.util ?? null
    if (property === "cols") return PROPERTIES.cols.steps!(theme).find(({ name }) => Number(name) === columnsIn(first.line.value))?.util ?? utilFor(property, first.line.value)
    const plain = PLACED.test(property) ? endIn(said) : property === "align" ? alignIn(said, lookOf(dom).direction) : (ALIKE[property]?.[said] ?? said)
    if (def.icons) return Object.entries(def.icons).find(([, [, , css]]) => css === plain)?.[0] ?? null
    const step = stepsOf(property, theme).find((step) => step.css === plain || (property === "shadow" && shadowIn(SHADOWS[step.util] ?? "") === shadowIn(plain)) || shareOf(step.css) === plain)
    return step?.util ?? (isLaid && /^[\d.]+(%|[a-z]+)$/.test(said) ? `${WORDS[property] ?? property}-[${said}]` : utilFor(property, said))
  }
  /** The same for any condition: what narrow screens alone have is told apart there. */
  const utilAt = (property: string, condition: string): string | null => {
    if (!narrow || WHENS.includes(condition)) return utilOf(property, condition)
    return narrow.isOnly(lines(property, condition).map(([, name]) => name)) === (condition === narrow.name) ? utilOf(property, "") : null
  }
  const classes: string[] = []
  const put = (util: string | null, state: string) => util && classes.push(state ? `${state}:${util}` : util)
  for (const state of ["", ...(narrow ? [narrow.name] : []), ...WHENS]) {
    for (const property of icon ? [icon.size, "color", "opacity"] : [...TEXT, "bg", "radius", "borderColor", "borderStyle", "shadow", ...(row || isBlock ? ["direction", "items", "justify", "wrap"] : []), "opacity", "w", "h", "minW", "maxW", ...(isBlock ? ["minH", "maxH", ...MORE] : [])]) {
      // One line says all three of them: how it grows, how it gives way, and from what size. And how high a block is at least is told by that name.
      if ((!/^(grow|shrink)$/.test(property) || !utilAt("stretch", state)) && !(property === "h" && isBlock && isAtLeast)) put(utilAt(property, state), state)
    }
    // Sides that are the same are said together, as anyone would say it.
    for (const whole of icon ? ["m"] : ["p", "m", "borderWidth", ...(row ? ["gap"] : [])]) {
      const parts = whole === "borderWidth" ? ["borderT", "borderR", "borderB", "borderL"] : whole === "gap" ? ["gapY", "gapX"] : ["t", "r", "b", "l"].map((side) => whole + side)
      const utils = parts.map((part) => utilAt(part, state))
      const values = utils.map((util) => util && behind(util))
      const said = (name: string, value: string | null) => value !== null && put(value.replace("|", name), state)
      const word = whole === "borderWidth" ? "border" : whole
      if (values.every((value) => value !== null && value === values[0])) said(word, values[0])
      else if (parts.length < 4 || whole === "borderWidth") utils.forEach((util) => put(util, state))
      else {
        values[1] === values[3] ? said(`${whole}x`, values[1]) : [utils[1], utils[3]].forEach((util) => put(util, state))
        values[0] === values[2] ? said(`${whole}y`, values[0]) : [utils[0], utils[2]].forEach((util) => put(util, state))
      }
    }
  }
  const slot: Slot = { target: "", classes: classes.join(" "), ...(Object.keys(own).length > 0 && { own }) }

  /** Each thing as the element has it that it is about. */
  const owners = new Map([...can.flatMap((property) => (PROPERTIES[property].css ?? []).map((name) => [name, whose(property)] as const)).reverse(), ...[...["Image", "Size", "Repeat", "Clip"].map((what) => `background${what}`), ...SIDES.flatMap((side) => [`border${side}Width`, `border${side}Color`])].map((name) => [name, box] as const)])
  const style = new Proxy(styleOf(outer), {
    get: (whole, name: string) => (name === "getPropertyValue" ? (prop: string) => whole.getPropertyValue(prop) : name === "height" && isAtLeast ? styleOf(tall).height : (owners.has(name) ? styleOf(owners.get(name)!) : whole)[name as "color"]),
  })
  const hasWords = piece.some(speaks) || inner.matches("input, textarea") || carries(inner)
  const isDrawing = !hasWords && Boolean(inner.closest("svg") ?? inner.querySelector("svg"))
  const usual = icon ? [icon.size, "color"].filter((property) => can.includes(property)) : [...(hasWords ? ["fontSize", "weight", "color"] : isDrawing ? ["color"] : []), "bg", "radius", ...(hasLine(styleOf(box)) ? ["borderWidth", "borderColor"] : []), ...(row && row.children.length > 1 ? ["gap"] : [])]
  const cell = /^(td|th|tr)$/.test(outer.localName)
  const only = can.filter((property) => (row || isBlock || !INSIDE.includes(property)) && !(cell && (/^m/.test(property) || property === "radius")))
  const quick = icon ? usual : fewOf({ hasWords, isDrawing, isCell: cell, isFramed: hasFrame(styleOf(box)), hasRoom: roomIn(styleOf(roomy)) > 0 }).filter((property) => !isKept(own, property))

  /** What each line is to be after a change, by the property that decides it then. */
  const wanted = (changes: Changes) => {
    const after: string = changeClasses(slot.classes, changes)
    const wishes: Record<string, { property: string; state: string; names: string[]; util: string | null }> = {}
    const all = Object.keys(changes).flatMap((key) => {
      const { condition: state, property } = splitKey(key)
      return lines(property, state).map(([code, name]) => {
        const [was, by] = [slot.classes, after].map((classes) => given(classes, chainTo(code), state))
        return { property, state, name, by, isKept: Boolean(was && by) && behind(was!.util) === behind(by!.util) }
      })
    })
    // All sides are said anew when one of them is, and the others stay what the code says: `6vw`, `auto` or `var(--room)`, and not so many pixels as that comes to now.
    for (const { property, state, name, by, isKept } of all) {
      if (isKept && all.some((one) => !one.isKept)) continue
      const at = `${state}/${by?.property ?? property}`
      const wish = (wishes[at] ??= { property: by?.property ?? property, state, names: [], util: by?.util ?? null })
      if (!wish.names.includes(name)) wish.names.push(name)
    }
    return wishes
  }
  /** A size in the unit that the code has here now, as long as it comes out even there. */
  const inUnits = (dom: HTMLElement, name: string, state: string, css: string): string => {
    const px = Number(css.match(/^(-?[\d.]+)px$/)?.[1] ?? 0)
    const unit = written.unitFor(name, written.cascade.saidOn(dom, name, state, but)?.value)
    if (!px || unit === "px" || (unit === "em" && isShared)) return css
    const by = unit === "rem" ? dom.ownerDocument.documentElement : name === "font-size" ? dom.parentElement! : dom
    const size = Number.parseFloat(lookOf(by).fontSize)
    // Sixteenths need as many places: 19px are 1.1875rem.
    const many = Math.round((px / size) * 1e4) / 1e4
    return Math.abs(many * size - px) < 1e-4 ? `${many}${unit}` : css
  }
  const wantOf = (property: string, css: string | null): Want => (PROPERTIES[property].color ? { color: true } : css === null ? null : /^-?[\d.]+px$/.test(css) ? { px: Number.parseFloat(css) } : { text: css })
  /** The edit for a change that was made in these words. Null when a line of it has no place in the code. */
  const editOf = (changes: Changes, about: { name: string; piece: string; id?: string }): EditInput | null => {
    const wishes = Object.entries(wanted(changes)).map(([key, { property, state: condition, names, util }]): [string, Wish] => {
      const isNarrow = condition === narrow?.name
      const state = isNarrow ? "" : condition
      const color = util && PROPERTIES[property].color ? util.slice(PROPERTIES[property].color.length + 1) : undefined
      const css = util && color === undefined ? cssOf(property, util, theme) : null
      const dom = whose(property)
      const ways: Way[] = written.waysTo({ ...reach, dom, names, state, want: util === null ? { gone: true } : wantOf(property, css), but, ...(narrow && !isNarrow && { isWide: true }) })
      // A line around of no kind is not there, however wide it is. Only the sides that this is about get one.
      const bare = util && /^border(Width|[TRBL])$/.test(property) && css !== "0px" ? names.map((name) => name.replace("width", "style")).filter((name) => styleOf(box).getPropertyValue(name) === "none") : []
      const line = bare.length === 4 ? { "border-style": "solid" } : Object.fromEntries(bare.map((name) => [name, "solid"]))
      const inWords = (name: string) => (name === "background-image" ? "none" : css === null ? "" : (shareOf(css) ?? inUnits(dom, name, state, css)))
      /** A line that the code has no words for by itself is said to be as if nobody spoke of it. */
      const without = (name: string) => {
        const line = written.cascade.saidOn(dom, name, state, but)
        const said = line && (line.rule ? written.sourceOf(line.rule)?.says.map(([one]) => one) : dom.getAttribute("style")?.split(";").map((one) => one.split(":")[0].trim()))
        return said && !canGo(said, name) ? "revert" : null
      }
      return [`${state}/${splitKey(key).property}`, { css: { ...Object.fromEntries(names.map((name) => [name, util === null ? without(name) : inWords(name)])), ...line }, util: util && (state ? `${state}:${util}` : util), ...(color !== undefined && { color }), ...(isTurned(dom, names) && { isTurned: true }), ways }]
    })
    // What nobody says does not have to go.
    const real = wishes.filter(([, { util, ways }]) => util !== null || ways.length)
    return !real.length || real.some(([, { ways }]) => !ways.length) ? null : { type: "piece", ...about, changes: Object.fromEntries(real) }
  }

  /** What is changed in all parts of its kind on the site, wherever they stand. All the rest is changed only in what is open. */
  const common = new Set(only.filter((property) => ["", ...WHENS].some((state) => written.isCommon({ ...reach, dom: whose(property), names: lines(property).map(([, name]) => name), state, but }))))
  /** The elements of the page that a line is about, wherever the same part stands. `copies` are those of what is open. */
  const alikeBy = (property: string, copies: Element[] | null): HTMLElement[] => {
    if (site.alikeBy) {
      // One way or one side that is said by itself stays as it is.
      const names = lines(property).map(([, name]) => name)
      const its = /^(gap|borderWidth)$/.test(property) ? lines(property).flatMap(([code, name]) => (given(slot.classes, chainTo(code), "")?.property === code ? [] : [name])) : names
      return site.alikeBy(its.length ? its : names, whose(property))
    }
    const dom = whose(property)
    const within = common.has(property) ? null : copies
    const [[, name]] = lines(property)
    const line = written.cascade.said(dom, name, "", but)
    const isOwn = line?.dom === dom
    const by = line?.rule && isOwn ? [line.by.text, ...written.cascade.trail(line).flatMap(({ said }) => (said?.dom === dom && said.rule ? said.by.text : []))] : []
    const words = written.wordsFor(dom, by)
    const all = words ? [...dom.ownerDocument.querySelectorAll<HTMLElement>(words)] : reach.only !== undefined ? [...dom.ownerDocument.querySelectorAll<HTMLElement>(dom.localName)].filter((one) => isLike(one, dom)) : [dom]
    // A tab that is selected is one of the tabs, but another line gives it its colour. Those that stand alike have theirs from the same one.
    const kinds = new Map<string, boolean>()
    const isAlike = (one: HTMLElement) => {
      const kind = [one, one.parentElement].map((at) => at && [at.className, at.matches(":first-child"), at.matches(":last-child"), at.getAttribute("style")]).join()
      if (!kinds.has(kind)) {
        const its = written.cascade.said(one, name)
        kinds.set(kind, its?.rule === line?.rule && (its?.dom === one) === isOwn)
      }
      return kinds.get(kind)!
    }
    return all.filter((one) => one === dom || ((!within || within.some((top) => top.contains(one))) && isAlike(one)))
  }
  /** A look to try on the page: each line of it with the element that it is for. */
  const tryOn = (given: Look, copies: Element[] | null) => {
    const look: Look = "backgroundColor" in given && isGradient("") ? { ...given, backgroundImage: "none" } : given
    const propertyBy = (name: string) => name === "backgroundImage" ? "bg" : can.find((property) => PROPERTIES[property].css?.includes(name)) ?? "opacity"
    const lines = Object.keys(look).map((name) => ({ name: name === "height" && isAtLeast ? "minHeight" : name, value: look[name], doms: new Set(alikeBy(name === "height" ? "h" : propertyBy(name), copies)) }))
    const shown = Object.fromEntries(lines.map(({ name, value }) => [name, value]))
    // The page is asked about the first of them, and that is the one that was pressed.
    return { doms: [...new Set([...piece, ...lines.flatMap(({ doms }) => [...doms])])], look: shown, keeps: (dom: Element, name: string) => !lines.some((line) => line.name === name && line.doms.has(dom as HTMLElement)) || (piece.includes(dom as HTMLElement) && isAbout(Object.keys(own), name)) }
  }

  const OFF = { dom: outer, names: ["display"], state: "", but }
  /** Takes the part off the page, or with null brings it back, and tells what on the page goes with it. With `isAlone` the others that go by the same name stay. Null when the code has no place for it. */
  const turn = (display: string | null, about: { name: string; piece: string; id?: string }, isAlone = false): { edit: EditInput; doms: HTMLElement[]; /** It is so on all of the site. */ isCommon: boolean } | null => {
    const ways = written.waysTo({ ...reach, ...OFF, want: display === null ? { gone: true } : { text: display }, isBeside: display === "none", isAlone })
    return ways.length ? { edit: { type: "piece", ...about, changes: { [DISPLAY]: { css: { display }, util: display === "none" ? "hidden" : display, ways } } }, doms: written.meantBy(ways[0]), isCommon: written.isCommon({ ...reach, ...OFF }) } : null
  }

  return { piece, box, slot, style, usual, only, quick, common, isIcon: Boolean(icon), editOf, turn, tryOn, whose, alikeBy, /** The line of CSS that a property goes by. */ nameOf: (property: string) => lines(property)[0][1], isEmpty: !tokens(slot.classes).length }
}

/** Things that are changed together, and what such a one is called among others. */
const CALLS: [RegExp, string][] = [
  [/^p[xytrbl]?$/, "отступы внутри"], [/^m[xytrbl]?$/, "отступы снаружи"], [/^border/, "рамка"], [/^(direction|gap.?|items|justify|wrap)$/, "расположение внутри"],
  [/^(w|minW|maxW)$/, "ширина"], [/^(h|minH|maxH)$/, "высота"], [/^fontSize$/, "размер текста"], [/^tracking$/, "расстояние между буквами"],
]
/** So many of them are told by name. */
const TOLD = 4
/** What of a look is changed on all of the site, in words: "фон и рамка меняются". Those that people change most often are told first. */
export function commonIn({ common, usual }: Pick<PieceLook, "common" | "usual">): string {
  const isText = TEXT.every((property) => common.has(property))
  const all = [...usual, ...common].filter((property) => common.has(property))
  const names = [...new Set(all.map((property) => (isText && TEXT.includes(property) ? "вид текста" : (CALLS.find(([test]) => test.test(property))?.[1] ?? PROPERTIES[property].label.toLowerCase()))))]
  const told = names.length > TOLD ? [...names.slice(0, TOLD - 1), "другое"] : names
  return `${[told.slice(0, -1).join(", "), told.at(-1)].filter(Boolean).join(" и ")} ${told.length > 1 || /^(отступы|буквы)/.test(told[0] ?? "") ? "меняются" : "меняется"}`
}

/** What is changed most often in a thing of this kind: the few that stand in the bar beside it. */
function fewOf({ hasWords, isDrawing, isCell, isFramed, hasRoom }: Record<"hasWords" | "isDrawing" | "isCell" | "isFramed" | "hasRoom", boolean>): string[] {
  const ground = isFramed ? ["bg"] : []
  const corners = isCell ? [] : ["radius"]
  const sides = hasRoom ? ["px", "py"] : []
  if (hasWords) return [...ground, "color", "fontSize", ...(isFramed && !isCell ? corners : ["weight"]), ...(isCell ? sides : [])]
  return isDrawing ? [...ground, "color", ...(isFramed ? corners : [])] : ["bg", ...corners, ...sides]
}
/** The same for one element of the page. */
export function fewFor(dom: Element): string[] {
  const style = lookOf(dom)
  const hasWords = speaks(dom) || dom.matches("input, textarea") || carries(dom)
  return fewOf({ hasWords, isDrawing: !hasWords && Boolean(dom.closest("svg") ?? dom.querySelector(":scope > svg")), isCell: /^(td|th|tr)$/.test(dom.localName), isFramed: hasFrame(style), hasRoom: roomIn(style) > 0 })
}

/** Whether a colour of the look is one of the site. */
export const isOfSite = (util: string, colors: string[]) => colors.includes(colorName(util))
