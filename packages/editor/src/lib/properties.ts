import { ArrowDown, ArrowRight, AlignCenter, AlignEndHorizontal, AlignLeft, AlignRight, AlignStartHorizontal, AlignCenterHorizontal, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignHorizontalSpaceBetween, StretchHorizontal, type LucideIcon } from "lucide-react"

const SPACE = ["0", "1", "2", "3", "4", "5", "6", "8", "10", "12", "16", "20", "24"]
const range = (prefix: string, values: string[]) => values.map((v) => `${prefix}-${v}`)

export type Property = {
  label: string
  options?: string[]
  /** Offer colour tokens with this class prefix. */
  color?: "bg" | "text" | "border"
  /** Show as icon buttons: option -> icon and name. */
  icons?: Record<string, [LucideIcon, string]>
}

/** Every property offers design-system steps only: there is no way to type a pixel value. */
export const PROPERTIES: Record<string, Property> = {
  bg: { label: "Фон", color: "bg" },
  color: { label: "Цвет текста", color: "text" },
  borderColor: { label: "Цвет рамки", color: "border" },
  fontSize: { label: "Размер", options: range("text", ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl"]) },
  weight: { label: "Жирность", options: range("font", ["normal", "medium", "semibold", "bold"]) },
  align: { label: "Выравнивание", icons: { "text-left": [AlignLeft, "Слева"], "text-center": [AlignCenter, "По центру"], "text-right": [AlignRight, "Справа"] } },
  radius: { label: "Скругление", options: range("rounded", ["none", "sm", "md", "lg", "xl", "2xl", "3xl", "full"]) },
  overflow: { label: "Что выходит за край", options: range("overflow", ["visible", "hidden", "auto"]) },
  borderWidth: { label: "Рамка", options: ["border-0", "border", "border-2"] },
  shadow: { label: "Тень", options: range("shadow", ["none", "xs", "sm", "md", "lg", "xl"]) },
  p: { label: "Поля", options: range("p", SPACE) },
  px: { label: "Поля по бокам", options: range("px", SPACE) },
  py: { label: "Поля по высоте", options: range("py", SPACE) },
  gap: { label: "Промежуток", options: range("gap", SPACE) },
  mt: { label: "Отступ сверху", options: range("mt", SPACE) },
  mb: { label: "Отступ снизу", options: range("mb", SPACE) },
  display: { label: "Показ", options: ["block", "flex", "grid", "inline-flex", "hidden"] },
  direction: { label: "Направление", icons: { "flex-row": [ArrowRight, "В ряд"], "flex-col": [ArrowDown, "В колонку"] } },
  cols: { label: "Колонок в сетке", options: range("grid-cols", ["1", "2", "3", "4", "5", "6"]) },
  items: {
    label: "Поперёк",
    icons: { "items-start": [AlignStartHorizontal, "К началу"], "items-center": [AlignCenterHorizontal, "По центру"], "items-end": [AlignEndHorizontal, "К концу"], "items-stretch": [StretchHorizontal, "Растянуть"] },
  },
  justify: {
    label: "Вдоль",
    icons: { "justify-start": [AlignHorizontalJustifyStart, "К началу"], "justify-center": [AlignHorizontalJustifyCenter, "По центру"], "justify-end": [AlignHorizontalJustifyEnd, "К концу"], "justify-between": [AlignHorizontalSpaceBetween, "Развести"] },
  },
  self: { label: "Положение", options: range("self", ["auto", "start", "center", "end", "stretch"]) },
  h: { label: "Высота", options: range("h", ["5", "6", "7", "8", "9", "10", "11", "12", "14", "16", "auto"]) },
  maxW: { label: "Не шире", options: range("max-w", ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "full", "none"]) },
  w: { label: "Ширина", options: range("w", ["auto", "fit", "full"]) },
}

const CONDITIONS: Record<string, string> = {
  hover: "при наведении", "[a&]:hover": "ссылка при наведении",
  sm: "от 640 px", md: "от 768 px", lg: "от 1024 px", xl: "от 1280 px", "2xl": "от 1536 px",
}

/** Conditions a new property can be added for. The base value is for phones and grows from there. */
export const ADDABLE = ["", "sm", "md", "lg", "xl", "hover"]

export const splitKey = (key: string) => {
  const cut = key.lastIndexOf("/")
  return { condition: key.slice(0, cut), property: key.slice(cut + 1) }
}
export const conditionLabel = (condition: string): string | null => (condition ? (CONDITIONS[condition] ?? null) : "")

export function describeKey(key: string) {
  const { condition, property } = splitKey(key)
  const when = conditionLabel(condition) ?? condition
  return (PROPERTIES[property]?.label ?? property) + (when && ` ${when}`)
}
