// Every shortcut of the editor. A key is written by its place on the keyboard, so it works in any layout.
import { createContext, useContext } from "react"

const MAC = /Mac/.test(navigator.platform)

export const GROUPS = ["Области", "Режимы", "Панели", "Правка"] as const
type Command = {
  id: string
  label: string
  group: (typeof GROUPS)[number]
  key: string
  /** Works while the site itself is in use, and from the list of projects. */
  anywhere?: boolean
}

export const COMMANDS = [
  { id: "grow", label: "Расширить область и вернуть", group: "Области", key: "Shift+Escape", anywhere: true },
  { id: "list", label: "Список слева", group: "Области", key: "Mod+KeyB", anywhere: true },
  { id: "panel", label: "Панель справа", group: "Области", key: "Mod+Alt+KeyB", anywhere: true },
  { id: "bare", label: "Только сайт", group: "Области", key: "Mod+Backslash", anywhere: true },
  { id: "go-list", label: "Перейти к списку", group: "Области", key: "Mod+Digit1", anywhere: true },
  { id: "go-site", label: "Перейти к сайту", group: "Области", key: "Mod+Digit2", anywhere: true },
  { id: "go-panel", label: "Перейти к панели", group: "Области", key: "Mod+Digit3", anywhere: true },
  { id: "edit", label: "Правка", group: "Режимы", key: "KeyV", anywhere: true },
  { id: "view", label: "Просмотр", group: "Режимы", key: "KeyP", anywhere: true },
  { id: "state", label: "Состояния страницы по кругу", group: "Режимы", key: "KeyS", anywhere: true },
  { id: "original", label: "Как было до правок", group: "Режимы", key: "KeyB", anywhere: true },
  { id: "closer", label: "Ближе", group: "Режимы", key: "Mod+Equal", anywhere: true },
  { id: "farther", label: "Дальше", group: "Режимы", key: "Mod+Minus", anywhere: true },
  { id: "whole", label: "Обычный размер", group: "Режимы", key: "Mod+Digit0", anywhere: true },
  { id: "closer-selected", label: "Приблизить выбранное", group: "Режимы", key: "KeyZ" },
  { id: "layers", label: "Слои", group: "Панели", key: "KeyL", anywhere: true },
  { id: "props", label: "Свойства", group: "Панели", key: "KeyE" },
  { id: "claude", label: "Чат с Claude", group: "Панели", key: "KeyC", anywhere: true },
  { id: "voice", label: "Сказать Claude голосом", group: "Панели", key: "KeyM", anywhere: true },
  { id: "changes", label: "Изменения", group: "Панели", key: "" },
  { id: "check", label: "Проверка", group: "Панели", key: "KeyX", anywhere: true },
  { id: "system", label: "Компоненты", group: "Панели", key: "" },
  { id: "keys", label: "Клавиши", group: "Панели", key: "Mod+Slash", anywhere: true },
  { id: "insert", label: "Вставить", group: "Правка", key: "KeyI" },
  { id: "duplicate", label: "Сделать копию", group: "Правка", key: "Mod+KeyD" },
  { id: "copy-look", label: "Копировать вид", group: "Правка", key: "Mod+Alt+KeyC" },
  { id: "paste-look", label: "Вставить вид", group: "Правка", key: "Mod+Alt+KeyV" },
  { id: "remove", label: "Удалить", group: "Правка", key: "Delete" },
  { id: "undo", label: "Отменить", group: "Правка", key: "Mod+KeyZ" },
  { id: "redo", label: "Вернуть", group: "Правка", key: "Mod+Shift+KeyZ" },
] as const satisfies readonly Command[]

export type CommandId = (typeof COMMANDS)[number]["id"]
export type Keys = Record<CommandId, string>
/** Only what differs from the usual keys. An empty string is a command without one. */
export type OwnKeys = Partial<Record<string, string>>

/** These move over the page, where they have one meaning each. */
export const FIXED = [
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

/** The keys of a press as they are kept, or nothing while only ⌘, ⌥ or ⇧ is down. */
export function pressOf(e: Pressed): string | null {
  if (!e.code || /^(Meta|Control|Alt|Shift|CapsLock|Fn)/.test(e.code) || (e.metaKey && e.ctrlKey)) return null
  const code = e.code === "Backspace" ? "Delete" : e.code
  return [(e.metaKey || e.ctrlKey) && "Mod", e.altKey && "Alt", e.shiftKey && "Shift", code].filter(Boolean).join("+")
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

export const KeysContext = createContext<Keys>(keysWith({}))
/** Names the keys of a command the way they are printed on the keyboard. */
export function useKeyName() {
  const keys = useContext(KeysContext)
  return (id: CommandId) => nameKeys(keys[id])
}
