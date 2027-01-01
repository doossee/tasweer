// Every shortcut of the editor. A key is written by its place on the keyboard, so it works in any layout.
import { createContext, useContext } from "react"

import { CALLED } from "@/lib/called"
import { IN_SKIN } from "@/lib/skin"

const MAC = /Mac/.test(navigator.platform)

export const GROUPS = ["Области", "Режимы", "Панели", "Правка"] as const
type Command = {
  id: string
  label: string
  group: (typeof GROUPS)[number]
  key: string
  /** Works while the site itself is in use, and from the list of projects. */
  anywhere?: boolean
  /** Other words it is looked for by. */
  words?: string
}

export const COMMANDS = [
  { id: "search", label: "Найти", group: "Области", key: "Mod+KeyK", anywhere: true },
  { id: "grow", label: "Расширить область и вернуть", group: "Области", key: "Shift+Escape", anywhere: true, words: "развернуть на весь экран уменьшить" },
  { id: "list", label: "Список слева", group: "Области", key: "Mod+KeyB", anywhere: true, words: "проекты сайдбар боковая" },
  { id: "panel", label: "Панель справа", group: "Области", key: "Mod+Alt+KeyB", anywhere: true, words: "сайдбар боковая" },
  { id: "bare", label: `Только ${CALLED.it}`, group: "Области", key: "Mod+Backslash", anywhere: true, words: "скрыть панели полный экран" },
  { id: "go-list", label: "Перейти к списку", group: "Области", key: "Mod+Digit1", anywhere: true },
  { id: "go-site", label: `Перейти к ${CALLED.for}`, group: "Области", key: "Mod+Digit2", anywhere: true },
  { id: "go-panel", label: "Перейти к панели", group: "Области", key: "Mod+Digit3", anywhere: true },
  { id: "edit", label: "Правка", group: "Режимы", key: "KeyV", anywhere: true, words: "редактировать менять выделять" },
  { id: "view", label: "Просмотр", group: "Режимы", key: "KeyP", anywhere: true, words: `посмотреть пользоваться ${CALLED.by}` },
  { id: "state", label: "Состояния страницы по кругу", group: "Режимы", key: "KeyS", anywhere: true, words: "пусто ошибка загрузка" },
  { id: "original", label: "Как было до правок", group: "Режимы", key: "KeyB", anywhere: true, words: "сравнить до и после" },
  { id: "closer", label: "Ближе", group: "Режимы", key: "Mod+Equal", anywhere: true, words: "увеличить масштаб zoom" },
  { id: "farther", label: "Дальше", group: "Режимы", key: "Mod+Minus", anywhere: true, words: "уменьшить масштаб zoom" },
  { id: "whole", label: "Обычный размер", group: "Режимы", key: "Mod+Digit0", anywhere: true, words: "масштаб 100 zoom" },
  { id: "closer-selected", label: "Приблизить выбранное", group: "Режимы", key: "KeyZ", words: "увеличить масштаб zoom" },
  { id: "layers", label: "Слои", group: "Панели", key: "KeyL", anywhere: true, words: "структура дерево блоки" },
  { id: "props", label: "Свойства", group: "Панели", key: "KeyE", words: "настройки стили цвет отступы размер" },
  { id: "claude", label: "Чат с Claude", group: "Панели", key: "KeyC", anywhere: true, words: "спросить поручить" },
  { id: "voice", label: "Сказать Claude голосом", group: "Панели", key: "KeyM", anywhere: true, words: "микрофон записать надиктовать" },
  { id: "changes", label: "Изменения", group: "Панели", key: "", words: "правки код файлы коммит diff" },
  { id: "skin", label: `${IN_SKIN} ${CALLED.of}`, group: "Панели", key: "", words: "шрифт текст размер тема палитра скругление углы оформление стиль бренд дизайн-система токены" },
  { id: "about", label: "Название и значок", group: "Панели", key: "", words: "сайт вкладка браузер заголовок описание иконка фавикон favicon title ссылка превью картинка telegram телеграм поделиться og seo поиск google" },
  { id: "check", label: "Проверка", group: "Панели", key: "KeyX", anywhere: true, words: "самописное цвета токены ошибки" },
  { id: "system", label: "Компоненты", group: "Панели", key: "", words: "дизайн-система кнопки" },
  { id: "keys", label: "Клавиши", group: "Панели", key: "Mod+Slash", anywhere: true, words: "горячие сочетания шорткаты" },
  { id: "insert", label: "Вставить", group: "Правка", key: "KeyI", words: "добавить блок элемент компонент" },
  { id: "duplicate", label: "Сделать копию", group: "Правка", key: "Mod+KeyD", words: "дублировать повторить" },
  { id: "copy-look", label: "Копировать вид", group: "Правка", key: "Mod+Alt+KeyC", words: "стиль оформление" },
  { id: "paste-look", label: "Вставить вид", group: "Правка", key: "Mod+Alt+KeyV", words: "стиль оформление" },
  { id: "remove", label: "Удалить", group: "Правка", key: "Delete", words: "убрать стереть" },
  { id: "undo", label: "Отменить", group: "Правка", key: "Mod+KeyZ", words: "назад шаг" },
  { id: "redo", label: "Вернуть", group: "Правка", key: "Mod+Shift+KeyZ", words: "вперёд шаг повторить" },
] as const satisfies readonly Command[]

export type CommandId = (typeof COMMANDS)[number]["id"]
export type Keys = Record<CommandId, string>
/** Only what differs from the usual keys. An empty string is a command without one. */
export type OwnKeys = Partial<Record<string, string>>

/** What presses the site itself while it is edited. */
export const PRESS = `${MAC ? "⌥" : "Alt"} и щелчок`
/** What picks the smallest thing under the pointer, whatever it is a part of. */
export const DEEP = `${MAC ? "⌘" : "Ctrl"} и щелчок`
/** What the keys do while a side, a gap or a corner is pulled on the page. */
const EXACT = `${MAC ? "⌘" : "Ctrl"}: точный размер`
export const PULLED = { room: `${MAC ? "⌥" : "Alt"}: обе стороны, ⇧: все, ${EXACT}`, gap: EXACT, corner: EXACT, edge: EXACT }
export const isDeep = (e: Pick<MouseEvent, "metaKey" | "ctrlKey">) => (MAC ? e.metaKey : e.ctrlKey)
/** On a Mac a press with ⌃ is the right button. */
export const isRight = (e: Pick<MouseEvent, "button" | "ctrlKey">) => e.button !== 0 || (MAC && e.ctrlKey)

/** These move over the page, where they have one meaning each. */
export const FIXED = [
  [DEEP, "Выбрать самое мелкое под курсором"],
  [PRESS, `Нажать ${CALLED.at}`],
  ["Держать ⌥", "Расстояния от выбранного блока до того, что под курсором"],
  ["⌥ и перетащить", "Поставить копию блока в другое место"],
  ["⌥, ⇧ и ⌘, пока тянете", "С двух сторон, со всех, точный размер"],
  ["⇧ и щелчок", "Выбрать несколько"],
  ["⌘A", "Выбрать всех соседей"],
  ["⌘C, ⌘X и ⌘V", "Копировать, вырезать и вставить"],
  ["Enter и ⇧Enter", "Блок внутри и снаружи"],
  ["Tab и ⇧Tab", "Соседний блок"],
  ["Стрелки", "Переставить блок"],
  ["Esc", "Снять выделение"],
  ["1, 2, 3 и 0", "Примерить варианты"],
  ["Щипок или ⌘ и прокрутка", "Приблизить и отдалить"],
] as const
const WALK = ["Enter", "Shift+Enter", "Tab", "Shift+Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape", "Space", "Digit0", "Digit1", "Digit2", "Digit3"]
const SYSTEM = [..."OQWNRHMCXVA"].map((c) => `Mod+Key${c}`).concat("Mod+Alt+KeyI", "Mod+Alt+KeyH", "Mod+Tab", "Mod+Space")

export const keysWith = (own: OwnKeys): Keys => Object.fromEntries(COMMANDS.map(({ id, key }) => [id, own[id] ?? key])) as Keys

type Pressed = Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">

/** The keys of a press as they are kept, or nothing while only ⌘, ⌥ or ⇧ is down. On a Mac ⌃ is not ⌘: it moves the caret in a text. */
export function pressOf(e: Pressed): string | null {
  if (!e.code || /^(Meta|Control|Alt|Shift|CapsLock|Fn)/.test(e.code) || (MAC ? e.ctrlKey : e.metaKey)) return null
  const code = e.code === "Backspace" ? "Delete" : e.code
  return [(MAC ? e.metaKey : e.ctrlKey) && "Mod", e.altKey && "Alt", e.shiftKey && "Shift", code].filter(Boolean).join("+")
}

export function commandOf(e: Pressed, keys: Keys) {
  const press = pressOf(e)
  return (press && COMMANDS.find((c) => keys[c.id] === press)) || null
}

/** Why these keys cannot be given to a command at all. */
export function refusal(press: string): string | null {
  if (WALK.includes(press)) return "эта клавиша нужна для движения по странице"
  if (SYSTEM.includes(press)) return "это сочетание занято самим приложением"
  return null
}

const NAMES: Record<string, string> = {
  Escape: "Esc", Backslash: "\\", Slash: "/", Comma: ",", Period: ".", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Minus: "-", Equal: "=", Backquote: "`",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
}

export function nameKeys(press: string): string {
  if (!press) return ""
  const parts = press.split("+")
  const code = parts.pop()!
  const key = NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, "")
  if (!MAC) return [...parts.map((p) => (p === "Mod" ? "Ctrl" : p)), key].join("+")
  return (parts.includes("Alt") ? "⌥" : "") + (parts.includes("Shift") ? "⇧" : "") + (parts.includes("Mod") ? "⌘" : "") + key
}

const FIELDS = "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]"
/** Whether a press belongs to the text that is being typed. Only keys that type nothing get past it. */
export function isTyping(e: KeyboardEvent, press: string | null) {
  const at = (e.composedPath()[0] ?? e.target) as HTMLElement
  if (!at.closest?.(FIELDS)) return false
  return !press || !/^(Mod\+|Shift\+Escape$|F\d+$)/.test(press)
}

/** Fields that nobody writes in. */
const TICKS = /^(checkbox|radio|button|submit|reset|range|color|file|image)$/
/** What a press of a letter is for on the site: for a text that is being typed, for the rows of a list that are looked for by it, or for nothing. */
export function lettersFor(e: KeyboardEvent): "text" | "rows" | null {
  const at = (e.composedPath()[0] ?? e.target) as HTMLElement
  const field = at.closest?.<HTMLInputElement>("input, textarea")
  if (at.isContentEditable || at.closest?.("iframe, [role=textbox]") || (field && !field.readOnly && !TICKS.test(field.type))) return "text"
  return at.closest?.("select, [role=menu], [role=listbox], [role=combobox]") ? "rows" : null
}

export const KeysContext = createContext<Keys>(keysWith({}))
/** Names the keys of a command the way they are printed on the keyboard. */
export function useKeyName() {
  const keys = useContext(KeysContext)
  return (id: CommandId) => nameKeys(keys[id])
}
