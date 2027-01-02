import { ALargeSmall, AlignCenter, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignHorizontalSpaceBetween, AlignLeft, AlignRight, AlignStartHorizontal, ArrowDown, ArrowRight, BetweenHorizontalStart, Columns3, FoldHorizontal, MoveHorizontal, Scaling, SquareDashed, SquareRoundCorner, StretchHorizontal, UnfoldHorizontal, UnfoldVertical, type LucideIcon } from "lucide-react"
import { changeClasses, colorName, countOf, inUnit, isShare, listed, propertyOf, sizeKind, sizesOf, splitClass, strongly, tokens, unitFor } from "tasweer/classes"

import type { Changes, Edit, Slot, Theme } from "@/lib/api"
import { gradientIn } from "@/lib/colors"
import { codeName, colorWords, typeWords } from "@/lib/names"

/** One thing that can be chosen for a property. */
export type Step = {
  /** The class that stands for it. */
  util: string
  /** What a person calls it: a size in pixels or a word. */
  name: string
  /** What the design system calls it, when that is something else. */
  code?: string
  /** So many pixels, or per cent for a share of the screen or of the letters. */
  px?: number
  /** What it is a share of. */
  of?: string
  /** The same in CSS, to show it on the page before it is chosen. */
  css?: string
  /** One size for each of several things in turn: a row of an app may have an empty box between two of its blocks, and another one between the next two. */
  each?: Step[]
}

export const GROUPS = { text: "Шрифт", inside: "Расположение внутри", space: "Отступы", size: "Размер", look: "Оформление", place: "Положение" }
export type Group = keyof typeof GROUPS

export type Property = {
  label: string
  group: Group
  /** What it changes in CSS. */
  css?: string[]
  /** Offer colour tokens with this class prefix. */
  color?: "bg" | "text" | "border"
  /** Show as icon buttons: class -> icon, name and what it says in CSS. */
  icons?: Record<string, [Icon: LucideIcon, name: string, css: string]>
  steps?(theme: Theme): Step[]
  /** Tells a bare number apart where there is no room for a label. */
  icon?: LucideIcon
  /** The steps are sizes: they can be typed, and one is larger than another. */
  sized?: boolean
  /** The steps are the nine places in a box, and are shown the way they lie in it. */
  isPad?: boolean
  /** Only some projects have it at all. */
  isIn?(theme: Theme): boolean
}

const round = (n: number) => String(Math.round(n * 100) / 100)
/** How many pixels one of a unit is, the page of the app says itself. */
const nameOfUnit = (unit: string) => `--tasweer-unit-${unit}`
const cssOf = (px: number, unit?: string) => (unit && px ? `calc(${px}px * var(${nameOfUnit(unit)}, 1))` : `${px}px`)
const sizes = (steps: Record<string, number | string> = {}) => Object.entries(steps).filter((s): s is [string, number] => typeof s[1] === "number").sort((a, b) => a[1] - b[1])
/** The spacing of the design system under one prefix, up to a size that makes sense for the property. */
const spacing = (prefix: string, most = Infinity, words: Step[] = []) => (theme: Theme): Step[] => [
  ...words,
  ...sizes(theme.spacing).filter(([, px]) => px <= most).map(([code, px]) => ({ util: `${prefix}-${code}`, name: round(px), code, px, css: cssOf(px, theme.units?.[code]) })),
]
/** Which part of a picture is seen in a frame that cuts it, and where something stands in a place that is larger than itself. */
const SPOTS: Record<string, [css: string, name: string]> = {
  center: ["50% 50%", "Середина"], top: ["50% 0%", "Верх"], bottom: ["50% 100%", "Низ"], left: ["0% 50%", "Левый край"], right: ["100% 50%", "Правый край"],
  "left-top": ["0% 0%", "Слева сверху"], "right-top": ["100% 0%", "Справа сверху"], "left-bottom": ["0% 100%", "Слева снизу"], "right-bottom": ["100% 100%", "Справа снизу"],
}
const spots = (prefix: string) => (): Step[] => Object.entries(SPOTS).map(([code, [css, name]]) => ({ util: `${prefix}-${code}`, name, css }))
const SPOTTED = { fitAt: "object", bgAt: "bg", innerAt: "place", selfAt: "stand" }
export const isSpotted = (property: string): property is keyof typeof SPOTTED => property in SPOTTED
/** Any other place: the shares of what is cut off, or of the free room, that are on the left and at the top. */
export function spotAt(property: keyof typeof SPOTTED, x: number, y: number): Step {
  const css = `${x}% ${y}%`
  const name = [x !== 50 && `${x}% слева`, y !== 50 && `${y}% сверху`].filter(Boolean).join(", ")
  const prefix = SPOTTED[property]
  return spots(prefix)().find((s) => s.css === css) ?? { util: `${prefix}-[${property === "bgAt" ? "position:" : ""}${x}%_${y}%]`, name, css }
}
/** So much of the free room is on the left and at the top, in per cent, for what a place is in CSS. */
export const sharesOf = (css = ""): [x: number, y: number] | null => {
  const [, x, y] = css.match(/^(-?[\d.]+)% (-?[\d.]+)%$/) ?? []
  return x ? [Number(x), Number(y)] : null
}
const words = (list: Record<string, string>, css: Record<string, string> = {}) => (): Step[] => Object.entries(list).map(([util, name]) => ({ util, name, css: css[util] }))
const auto = (prefix: string): Step => ({ util: `${prefix}-auto`, name: "авто", css: "auto" })
const full = (prefix: string): Step[] => [
  { util: `${prefix}-full`, name: "100%", css: "100%" },
  { util: `${prefix}-fit`, name: "по содержимому", css: "fit-content" },
]
const screen = (prefix: string): Step => ({ util: `${prefix}-screen`, name: "весь экран", css: "100vh" })
/** Parts of the room that the block around gives. */
const SHARES = [["1/4", "25%"], ["1/3", "33%"], ["1/2", "50%"], ["2/3", "67%"], ["3/4", "75%"]]
const shares = (prefix: string): Step[] => SHARES.map(([part, name]) => ({ util: `${prefix}-${part}`, name, css: `calc(100% * ${part})` }))
const PADDING = 128
const FAR = 256

const SCREEN: Record<string, string> = { vw: "ширины экрана", vh: "высоты экрана" }
/** How much of the screen a block takes as a rule, and how much the room around it does. */
const LARGE = [5, 10, 15, 20, 25, 30, 33.3, 40, 50, 60, 66.7, 70, 75, 80, 90, 100]
const LITTLE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50]
const isLarge = (property: string) => /^((min|max)?W|(min|max)?H|w|h)$/.test(property)
/** What the class of a size begins with: "p-" of "p-16". */
const prefixOf = (steps: Step[]) => {
  const named = steps.find((s) => s.px !== undefined && s.code && s.util.endsWith(`-${s.code}`))
  return named ? named.util.slice(0, -named.code!.length) : null
}
/** A share of the screen: "50%". */
const shareOf = (util: string, n: number, unit: string): Step => ({ util, name: `${round(n)}%`, px: n, of: SCREEN[unit], css: n < 0 ? `calc(-1 * ${cssOf(-n, unit)})` : cssOf(n, unit) })

const WEIGHTS: Record<string, string> = { thin: "Самый тонкий", extralight: "Очень тонкий", light: "Тонкий", normal: "Обычный", medium: "Средний", semibold: "Полужирный", bold: "Жирный", extrabold: "Очень жирный", black: "Самый жирный" }
const FONTS: Record<string, string> = { sans: "Без засечек", serif: "С засечками", mono: "Как в коде" }
const SHADOWS: Record<string, string> = { xs: "Едва заметная", sm: "Маленькая", md: "Средняя", lg: "Большая", xl: "Очень большая", "2xl": "Огромная" }
const SIDES = { t: ["сверху", "Top"], r: ["справа", "Right"], b: ["снизу", "Bottom"], l: ["слева", "Left"] } as const

const ROOM: Record<string, LucideIcon> = { "": SquareDashed, x: UnfoldHorizontal, y: UnfoldVertical }

const sides = (box: "p" | "m", label: string, css: string): Record<string, Property> => {
  const steps = (code: string) => spacing(box + code, PADDING, box === "m" ? [auto(box + code)] : [])
  const make = (code: string, name: string, on: string[]): [string, Property] => [box + code, { label: name, group: "space", icon: ROOM[code], css: on.map((side) => css + side), steps: steps(code), sized: true }]
  return Object.fromEntries([
    make("", label, ["Top", "Right", "Bottom", "Left"]),
    make("x", `${label} по бокам`, ["Left", "Right"]),
    make("y", `${label} по высоте`, ["Top", "Bottom"]),
    ...Object.entries(SIDES).map(([code, [name, side]]) => make(code, `${label} ${name}`, [side])),
  ])
}
const edges = Object.fromEntries(
  Object.entries(SIDES).map(([code, [name, side]]) => [`border${code.toUpperCase()}`, { label: `Линия ${name}`, group: "look", css: [`border${side}Width`], steps: words({ [`border-${code}`]: "1", [`border-${code}-2`]: "2", [`border-${code}-0`]: "нет" }, { [`border-${code}`]: "1px", [`border-${code}-2`]: "2px", [`border-${code}-0`]: "0px" }) } satisfies Property])
)
const offsets = Object.fromEntries(
  Object.values(SIDES).map(([name, side]) => {
    const code = side.toLowerCase()
    return [code, { label: `От края ${name}`, group: "place", css: [code], steps: spacing(code, FAR, [auto(code)]), sized: true } satisfies Property]
  })
)

/** Every property offers steps of the design system only. A size that is not among them can be typed. */
export const PROPERTIES: Record<string, Property> = {
  typo: { label: "Стиль текста", group: "text", css: ["font"], isIn: (t) => Boolean(t.typo), steps: (t) => Object.entries(t.typo ?? {}).map(([code, size]) => ({ util: `textstyle-${code}`, name: typeWords(code), css: typeof size === "number" ? `var(--type-${code})` : size || undefined })) },
  fontSize: { label: "Размер", group: "text", icon: ALargeSmall, css: ["fontSize"], sized: true, steps: (t) => sizes(t.text).map(([code, px]) => ({ util: `text-${code}`, name: round(px), code, px, css: cssOf(px, t.units?.[code]) })) },
  weight: { label: "Жирность", group: "text", css: ["fontWeight"], steps: (t) => sizes(t.weight).map(([code, n]) => ({ util: `font-${code}`, name: WEIGHTS[code] ?? code, code: String(n), css: String(n) })) },
  color: { label: "Цвет", group: "text", color: "text", css: ["color"] },
  align: { label: "Выравнивание", group: "text", css: ["textAlign"], icons: { "text-left": [AlignLeft, "Слева", "left"], "text-center": [AlignCenter, "По центру", "center"], "text-right": [AlignRight, "Справа", "right"] } },
  leading: { label: "Высота строки", group: "text", css: ["lineHeight"], steps: leading },
  tracking: { label: "Между буквами", group: "text", css: ["letterSpacing"], steps: (t) => Object.entries(t.tracking).map(([code, value]) => ({ util: `tracking-${code}`, name: String(value).replace(/^(-?[\d.]+)em$/, (_, n) => `${round(n * 100)}%`), code, px: t.plain ? Number.parseFloat(String(value)) : undefined, css: String(value) })) },
  font: { label: "Вид шрифта", group: "text", steps: (t) => Object.keys(t.font).map((code) => ({ util: `font-${code}`, name: FONTS[code] ?? code, code })) },
  italic: { label: "Наклон", group: "text", css: ["fontStyle"], steps: words({ italic: "Курсив", "not-italic": "Прямой" }, { italic: "italic", "not-italic": "normal" }) },
  line: { label: "Черта", group: "text", css: ["textDecorationLine"], steps: words({ underline: "Подчёркнут", "line-through": "Зачёркнут", "no-underline": "Без черты" }, { underline: "underline", "line-through": "line-through", "no-underline": "none" }) },
  letters: { label: "Буквы", group: "text", css: ["textTransform"], steps: words({ uppercase: "ЗАГЛАВНЫЕ", lowercase: "строчные", capitalize: "С Заглавной", "normal-case": "Как написано" }, { uppercase: "uppercase", lowercase: "lowercase", capitalize: "capitalize", "normal-case": "none" }) },
  long: { label: "Длинный текст", group: "text", steps: words({ truncate: "Обрезать с точками", "line-clamp-2": "Не больше 2 строк", "line-clamp-3": "Не больше 3 строк", "whitespace-nowrap": "В одну строку", "whitespace-normal": "Переносить", "text-balance": "Ровные строки", "text-pretty": "Без слова в конце" }) },

  display: { label: "Показ", group: "inside", css: ["display"], steps: words({ block: "Блок", flex: "Ряд или колонка", grid: "Сетка", "inline-block": "Блок в строке", inline: "Как текст", "inline-flex": "Ряд в строке", hidden: "Скрыт" }, { block: "block", flex: "flex", grid: "grid", "inline-block": "inline-block", inline: "inline", "inline-flex": "inline-flex", hidden: "none" }) },
  direction: { label: "Направление", group: "inside", css: ["flexDirection"], icons: { "flex-row": [ArrowRight, "В ряд", "row"], "flex-col": [ArrowDown, "В колонку", "column"] } },
  cols: { label: "Колонок", group: "inside", icon: Columns3, steps: () => ["1", "2", "3", "4", "5", "6", "8", "10", "12"].map((n) => ({ util: `grid-cols-${n}`, name: n, css: `repeat(${n}, minmax(0, 1fr))` })), css: ["gridTemplateColumns"] },
  gap: { label: "Промежуток", group: "inside", icon: BetweenHorizontalStart, css: ["rowGap", "columnGap"], steps: spacing("gap", PADDING), sized: true },
  gapX: { label: "Промежуток в ряду", group: "inside", css: ["columnGap"], steps: spacing("gap-x", PADDING), sized: true },
  gapY: { label: "Промежуток между рядами", group: "inside", css: ["rowGap"], steps: spacing("gap-y", PADDING), sized: true },
  spaceX: { label: "Между блоками в ряду", group: "inside", steps: spacing("space-x", PADDING), sized: true },
  spaceY: { label: "Между блоками по высоте", group: "inside", steps: spacing("space-y", PADDING), sized: true },
  items: {
    label: "Поперёк", group: "inside", css: ["alignItems"],
    icons: { "items-start": [AlignStartHorizontal, "К началу", "flex-start"], "items-center": [AlignCenterHorizontal, "По центру", "center"], "items-end": [AlignEndHorizontal, "К концу", "flex-end"], "items-stretch": [StretchHorizontal, "Растянуть", "stretch"] },
  },
  justify: {
    label: "Вдоль", group: "inside", css: ["justifyContent"],
    icons: { "justify-start": [AlignHorizontalJustifyStart, "К началу", "flex-start"], "justify-center": [AlignHorizontalJustifyCenter, "По центру", "center"], "justify-end": [AlignHorizontalJustifyEnd, "К концу", "flex-end"], "justify-between": [AlignHorizontalSpaceBetween, "Развести", "space-between"] },
  },
  innerAt: { label: "Место содержимого", group: "inside", css: ["offsetAnchor"], isPad: true, steps: spots("place"), isIn: (t) => Boolean(t.plain) },
  wrap: { label: "Если не влезает", group: "inside", css: ["flexWrap"], steps: words({ "flex-wrap": "Переносить", "flex-nowrap": "В один ряд" }, { "flex-wrap": "wrap", "flex-nowrap": "nowrap" }) },

  ...sides("p", "Отступ внутри", "padding"),
  ...sides("m", "Отступ снаружи", "margin"),

  w: { label: "Ширина", group: "size", icon: MoveHorizontal, css: ["width"], steps: spacing("w", Infinity, [auto("w"), ...full("w"), ...shares("w")]), sized: true },
  h: { label: "Высота", group: "size", css: ["height"], steps: spacing("h", Infinity, [auto("h"), ...full("h"), screen("h")]), sized: true },
  size: { label: "Ширина и высота", group: "size", icon: Scaling, css: ["width", "height"], steps: spacing("size", FAR), sized: true },
  maxW: { label: "Не шире", group: "size", icon: FoldHorizontal, css: ["maxWidth"], steps: (t) => t.plain ? spacing("max-w")(t) : [{ util: "max-w-none", name: "без предела", css: "none" }, { util: "max-w-full", name: "100%", css: "100%" }, ...sizes(t.maxW).filter(([code]) => !(code in t.spacing)).map(([code, px]) => ({ util: `max-w-${code}`, name: round(px), code, px, css: `${px}px` }))], sized: true },
  minW: { label: "Не уже", group: "size", css: ["minWidth"], steps: spacing("min-w", FAR, [{ util: "min-w-full", name: "100%", css: "100%" }]), sized: true },
  maxH: { label: "Не выше", group: "size", css: ["maxHeight"], steps: spacing("max-h", Infinity, [{ util: "max-h-full", name: "100%", css: "100%" }, screen("max-h")]), sized: true },
  minH: { label: "Не ниже", group: "size", css: ["minHeight"], steps: spacing("min-h", Infinity, [{ util: "min-h-full", name: "100%", css: "100%" }, screen("min-h")]), sized: true },
  stretch: { label: "Доля места", group: "size", css: ["flex"], steps: words({ "flex-1": "Поровну с соседями", "flex-auto": "По содержимому и дальше", "flex-none": "Не меняется" }, { "flex-1": "1 1 0%", "flex-auto": "1 1 auto", "flex-none": "none" }) },
  grow: { label: "Если место есть", group: "size", css: ["flexGrow"], steps: words({ grow: "Растёт", "grow-0": "Не растёт" }, { grow: "1", "grow-0": "0" }) },
  shrink: { label: "Если места мало", group: "size", css: ["flexShrink"], steps: words({ shrink: "Сжимается", "shrink-0": "Не сжимается" }, { shrink: "1", "shrink-0": "0" }) },
  aspect: { label: "Пропорции", group: "size", css: ["aspectRatio"], steps: words({ "aspect-auto": "Свои", "aspect-square": "1:1", "aspect-video": "16:9" }, { "aspect-auto": "auto", "aspect-square": "1", "aspect-video": "16 / 9" }) },
  span: { label: "Занимает колонок", group: "size", css: ["gridColumn"], steps: () => [...["1", "2", "3", "4", "5", "6"].map((n) => ({ util: `col-span-${n}`, name: n, css: `span ${n} / span ${n}` })), { util: "col-span-full", name: "все", css: "1 / -1" }] },

  bg: { label: "Фон", group: "look", color: "bg", css: ["backgroundColor"] },
  bgAt: { label: "Видимая часть фона", group: "look", css: ["backgroundPosition"], steps: spots("bg") },
  radius: {
    label: "Скругление", group: "look", icon: SquareRoundCorner, css: ["borderRadius"], sized: true,
    steps: (t) => [
      ...sizes({ ...("none" in t.radius ? {} : { none: 0 }), ...t.radius }).filter(([code]) => code !== "full").map(([code, px]) => ({ util: code === "DEFAULT" ? "rounded" : `rounded-${code}`, name: round(px), code: code === "DEFAULT" ? "обычное" : code, px, css: cssOf(px, t.units?.[code]) })),
      { util: "rounded-full", name: "полное", css: "9999px" },
    ],
  },
  borderWidth: { label: "Рамка", group: "look", css: ["borderWidth"], steps: words({ border: "1", "border-2": "2", "border-4": "4", "border-0": "нет" }, { border: "1px", "border-2": "2px", "border-4": "4px", "border-0": "0px" }) },
  borderColor: { label: "Цвет рамки", group: "look", color: "border", css: ["borderColor"] },
  borderStyle: { label: "Вид рамки", group: "look", css: ["borderStyle"], steps: words({ "border-solid": "Сплошная", "border-dashed": "Штрихи", "border-dotted": "Точки" }, { "border-solid": "solid", "border-dashed": "dashed", "border-dotted": "dotted" }) },
  ...edges,
  shadow: { label: "Тень", group: "look", css: ["boxShadow"], steps: (t) => [{ util: "shadow-none", name: "нет", css: t.plain ? "none" : undefined }, ...Object.keys(t.shadow).filter((code) => !["none", "inner", "DEFAULT"].includes(code)).map((code) => ({ util: `shadow-${code}`, name: SHADOWS[code] ?? code, code, css: t.plain ? String(t.shadow[code]) : undefined }))] },
  opacity: { label: "Непрозрачность", group: "look", css: ["opacity"], steps: () => ["100", "90", "80", "70", "60", "50", "40", "30", "20", "10", "5", "0"].map((n) => ({ util: `opacity-${n}`, name: `${n}%`, css: String(Number(n) / 100) })) },
  overflow: { label: "Что выходит за край", group: "look", css: ["overflow"], steps: words({ "overflow-visible": "Видно", "overflow-hidden": "Обрезать", "overflow-auto": "Прокручивать" }, { "overflow-visible": "visible", "overflow-hidden": "hidden", "overflow-auto": "auto" }) },
  fit: { label: "Картинка в рамке", group: "look", css: ["objectFit"], steps: words({ "object-cover": "Заполнить", "object-contain": "Целиком", "object-fill": "Растянуть", "object-none": "Как есть" }, { "object-cover": "cover", "object-contain": "contain", "object-fill": "fill", "object-none": "none" }) },
  fitAt: { label: "Видимая часть", group: "look", css: ["objectPosition"], steps: spots("object") },

  selfAt: { label: "Место", group: "place", css: ["offsetPosition"], isPad: true, steps: spots("stand"), isIn: (t) => Boolean(t.plain) },
  self: { label: "Среди соседей", group: "place", css: ["alignSelf"], steps: words({ "self-auto": "Как у всех", "self-start": "К началу", "self-center": "По центру", "self-end": "К концу", "self-stretch": "Растянуть" }, { "self-auto": "auto", "self-start": "flex-start", "self-center": "center", "self-end": "flex-end", "self-stretch": "stretch" }) },
  position: { label: "Держится", group: "place", css: ["position"], steps: words({ static: "На своём месте", relative: "На месте, со сдвигом", absolute: "Поверх блока", fixed: "Поверх экрана", sticky: "Прилипает" }, { static: "static", relative: "relative", absolute: "absolute", fixed: "fixed", sticky: "sticky" }) },
  ...offsets,
  z: { label: "Слой", group: "place", css: ["zIndex"], steps: () => ["0", "10", "20", "30", "40", "50"].map((n) => ({ util: `z-${n}`, name: n, css: n })) },
}

/** What a person calls these properties in the middle of a sentence. The sides of a box go by one name, and so do those of a frame that is told as a whole. */
export function listOf(properties: string[], { can, busy = [] }: Pick<Slot, "can" | "busy">): string {
  // What has a colour but no letters is a drawing.
  const hasLetters = !can || [...can, ...busy].includes("fontSize")
  const called = (property: string) => (property === "color" && hasLetters ? "цвет текста" : property === "fontSize" ? "размер текста" : (PROPERTIES[/^[pm][xytrbl]$/.test(property) ? property[0] : property]?.label ?? property).toLowerCase())
  return [...new Set(properties.filter((property) => !/^border[TRBL]$/.test(property) || !properties.includes("borderWidth")).map(called))].join(", ")
}

function leading(theme: Theme): Step[] {
  const rows = sizes(theme.leading)
  const share: Step[] = rows.filter(([, n]) => n < 4).map(([code, n]) => ({ util: `leading-${code}`, name: `${round(n * 100)}%`, code, px: theme.plain ? n * 100 : undefined, css: String(n) }))
  if (!share.some((s) => s.util === "leading-none")) share.unshift({ util: "leading-none", name: "100%", code: "none", css: "1" })
  // Without words of CSS a height of a line is always a share of its letters.
  if (theme.plain) return share
  const fixed = theme.any ? sizes(theme.spacing).filter(([, px]) => px >= 12 && px <= 48) : rows.filter(([, n]) => n >= 4)
  return [...share, ...fixed.map(([code, px]) => ({ util: `leading-${code}`, name: `${round(px)} px`, code, css: `${px}px` }))]
}

/** What this project has properties for, in the order that they are shown in. */
export const propertiesOf = (theme: Theme) => Object.keys(PROPERTIES).filter((property) => PROPERTIES[property].isIn?.(theme) ?? true)

/** Words of CSS that mean nothing where a look is only told in numbers: Flutter has no share of the block around there, and nothing that is `auto`. */
const WEBBY = /^(?!aspect-(square|video)$)(.*-(auto|fit|screen|\d\/\d)|(min|max)-[wh]-(none|full)|leading-none|flex-none|text-(balance|pretty)|whitespace-normal)$/
const LOOSE = "flex-auto"

/** The share of the room in a row is something else in Flutter: nobody grows from their own size there. */
const PLAIN: Record<string, string> = { "flex-1": "Всё свободное место", [LOOSE]: "Не больше свободного места" }

/** Themes with sizes in a unit, for each theme: what is known of one stays with it. */
const scaled = new WeakMap<Theme, Map<string, Theme>>()
/**
 * The theme as one property of one element has it: an app may count in something that grows with the screen, and a new size goes on with that.
 * @param now the class that says the size now
 */
export function themeFor(theme: Theme, property: string, now: string | null | undefined, { units, classes }: Pick<Slot, "units" | "classes">): Theme {
  const kind = theme.plain ? sizeKind(property, classes) : null
  if (!kind) return theme
  const [unit, usual, share] = [unitFor(property, now, units, classes), units?.[kind], kind === "along" ? ("vh" as const) : ("vw" as const)]
  if (!scaled.has(theme)) scaled.set(theme, new Map())
  const kept = scaled.get(theme)!
  const key = [unit, usual, share].join()
  if (!kept.has(key)) kept.set(key, { ...theme, unit, usual, share })
  return kept.get(key)!
}
/** How many pixels of the page one of the sizes of a theme is, where an element with this look stands. */
export const unitIn = (theme: Theme, style: CSSStyleDeclaration | null) => (theme.unit && Number.parseFloat(style?.getPropertyValue(nameOfUnit(theme.unit)) ?? "")) || 1

/** A plain step is counted in the unit. One that has a name says itself what it is. */
const counted = (step: Step, unit: string): Step => (step.px && step.code === String(step.px) ? { ...step, util: inUnit(step.util, unit), code: `${step.code}.${unit}`, css: cssOf(step.px, unit) } : step)

/** An app has shares of the screen instead of those of the block around: all of them where a size is one already, and where it is not some for blocks. */
function sharesFor(property: string, given: Step[], { unit, share }: Theme): Step[] {
  const prefix = share && PROPERTIES[property].sized ? prefixOf(given) : null
  if (!prefix) return []
  if (isShare(unit!)) return (isLarge(property) ? LARGE : LITTLE).map((n) => shareOf(`${prefix}${n}.${unit}`, n, unit!))
  return isLarge(property) ? [25, 33.3, 50, 66.7, 75].map((n) => ({ ...shareOf(`${prefix}${n}.${share}`, n, share!), px: undefined })) : []
}

const known = new WeakMap<Theme, Map<string, { all: Step[]; list: Step[] }>>()
function read(property: string, theme: Theme) {
  let kept = known.get(theme)
  if (!kept) known.set(theme, (kept = new Map()))
  let steps = kept.get(property)
  if (!steps) {
    const given = PROPERTIES[property].steps?.(theme) ?? []
    const own = theme.plain ? given.filter((s) => s.util === LOOSE || !WEBBY.test(s.util)).map((s) => ({ ...(theme.unit ? counted(s, theme.unit) : s), name: PLAIN[s.util] ?? s.name })) : given
    const shares = theme.plain ? sharesFor(property, given, theme) : []
    const at = own.findIndex((s) => s.px !== undefined)
    const all = !shares.length ? own : own.flatMap((s, i) => [...(i === at ? shares : []), ...(s.px === undefined || !isShare(theme.unit ?? "") ? [s] : [])])
    kept.set(property, (steps = { all, list: all.filter((s, i) => all.findIndex((o) => isSame(o, s)) === i) }))
  }
  return steps
}
/** What there is to choose from. Two names of one size would be two equal lines. */
export const stepsOf = (property: string, theme: Theme) => read(property, theme).list
export const isSame = (a: Step | null, b: Step | null) => a?.util === b?.util || (a?.px !== undefined && a.px === b?.px && a.of === b.of)
/** Of what was chosen one after another, that which the code does not have yet when it says `now`. Nothing, when that has not been chosen here at all. */
export function toCome(chosen: (Step | null)[], now: Step | null) {
  const at = chosen.findIndex((one) => isSame(one, now))
  return at < 0 ? [] : chosen.slice(at + 1)
}
/** What is chosen now has its place in the list, even when the design system does not know it. */
export const stepsWith = (steps: Step[], now: Step | null) => (!now || steps.some((s) => isSame(s, now)) ? steps : steps.toSpliced(steps.findLastIndex((s) => s.px !== undefined && s.px < (now.px ?? -1)) + 1, 0, now))

/** One size after another, "8, 16, 8". Where all of them are the same, that is one size again. */
export function severalOf(each: Step[]): Step {
  const util = listed(each.map((one) => one.util))
  return util === each[0].util ? each[0] : { util, name: each.map((one) => one.name).join(", "), each }
}
/** Every size of a step goes on by itself. Of several none comes to nothing, and what is nothing already stays that: it could not find back to where it was. */
export const goOn = (step: Step | null, way: (one: Step | null) => Step | undefined): Step | undefined =>
  step?.each ? severalOf(step.each.map((one) => [one.px ? way(one) : undefined].find((to) => to?.px) ?? one)) : way(step)
/** What has been typed for each of several. A comma with one digit behind it is a part of a number: "8,5". */
function severalIn(typed: string) {
  const text = typed.replace(/(?<=\d)\s+(?=%|px|пикс)/gi, "").trim()
  return /^\d*,\d\D*$/.test(text) ? [text] : text.split(/[\s,;]+/).filter(Boolean)
}

/** What goes by the size of the letters: a height of a line is a share of them, and so is the room between them. Each may also be so many pixels. Null for what is none of that. */
function ofLetters(property: string, said: string): { name: string; css: string } | null {
  const [, count, unit = ""] = said.trim().toLowerCase().replace(",", ".").match(/^(-?\d*\.?\d+)\s*(px|em|%|)$/) ?? []
  const isLine = property === "leading"
  const n = Number(count)
  if (count === undefined || (isLine && n <= 0)) return null
  const share = unit === "%" ? n / 100 : unit === "em" || (isLine && !unit && n <= 4) ? n : null
  const css = share === null ? `${round(n)}px` : `${Math.round(share * 1e4) / 1e4}${isLine ? "" : "em"}`
  return { css, name: share === null ? `${round(n)} px` : `${round(share * 100)}%` }
}
/** The steps that something stands in a row with: those in pixels, or in the same words, `125%` by `150%`. And where in that row it is. */
function rowOf(steps: Step[], now: Step | null, shown: string): { row: Step[]; at(step: Step): number; from: number } {
  if (steps.some((s) => s.px !== undefined)) return { row: steps.filter((s) => s.px !== undefined), at: (s) => s.px!, from: now?.px ?? (Number.parseFloat(shown) || 0) }
  const counted = (said: string) => said.match(/^(-?\d*[.,]?\d+)\s*(%|px)$/)
  const [, count, unit] = counted(now?.name ?? shown) ?? []
  const at = (s: Step) => Number.parseFloat(s.name.replace(",", "."))
  return { row: unit ? steps.filter((s) => counted(s.name)?.[2] === unit).toSorted((a, b) => at(a) - at(b)) : [], at, from: Number.parseFloat(count?.replace(",", ".") ?? "0") }
}
/** On which side the lines of a text stand. Where it goes from the right to the left, they begin on the right. */
export const alignIn = (textAlign: string, direction: string) => (/^(start|end)$/.test(textAlign) ? ((textAlign === "start") === (direction === "rtl") ? "right" : "left") : textAlign)

/** The one so many steps further, or the last one in that direction. None of them further is the one that it stands at. */
export function nextTo(steps: Step[], now: Step | null, shown: string, by: number): Step | undefined {
  const { row, at, from } = rowOf(steps, now, shown)
  if (!by) return row.findLast((s) => at(s) <= from + 0.01) ?? row[0]
  const way = row.filter((s) => (by > 0 ? at(s) > from + 0.01 : at(s) < from - 0.01))
  return way.at(by > 0 ? Math.min(by, way.length) - 1 : Math.max(by, -way.length))
}
export const isOfLetters = (property: string) => property === "leading" || property === "tracking"
/** The step for such a one as somebody typed it or the code says it, or one of its own: `1.45`, `145%`, `26px`. */
export function letterStep(property: string, said: string, theme: Theme): Step | null {
  const its = ofLetters(property, said)
  if (!its) return null
  const isIt = ({ css }: Step) => css === its.css || (Number.parseFloat(css ?? "") === 0 && Number.parseFloat(its.css) === 0)
  return stepsOf(property, theme).find(isIt) ?? { util: `${property}-[${its.css}]`, ...its }
}

/** What stands behind the name of a class that is no step, `[4/3]` or `55`, as people would say it and as CSS does. Nobody has words for a shadow of some other kind. */
function valueIn(property: string, tail: string): { name: string; css: string } | null {
  const inside = tail.match(/^\[(.+)\]$/)?.[1].replace(/(?<!\\)_/g, " ").replaceAll("\\_", "_")
  const isEdge = /^border([TRBL]|Width)$/.test(property)
  if (inside === undefined && !(isEdge || /^(opacity|z|aspect|stretch)$/.test(property))) return null
  const css = inside ?? (isEdge ? `${tail}px` : property === "opacity" ? String(Number(tail) / 100) : tail.replace("/", " / "))
  const share = property === "opacity" ? css.match(/^(\d*\.?\d+)(%?)$/) : null
  const name = property === "shadow" ? "Своя" : property === "cols" && /auto-fi(t|ll)/.test(css) ? "сколько влезет" : share ? `${round(Number(share[1]) * (share[2] ? 1 : 100))}%` : property === "aspect" ? css.replace(/\s*\/\s*/, ":") : isEdge ? css.replace(/px$/, "") : css
  return { name, css }
}
/** What a class sets, in the words of its property. One that is not among the steps is named by its size, or as it is written. */
export function stepBy(property: string, util: string, theme: Theme): Step | null {
  if (!util) return null
  const step = read(property, theme).all.find((s) => s.util === util)
  if (step) return step
  const each = theme.plain ? sizesOf(util) : null
  if (each) return severalOf(each.map((one) => stepBy(property, one, theme)!))
  // Two in one: `text-sm/6` is a size and the height of its lines, and that one has a field of its own.
  const letters = property === "fontSize" ? util.match(/^(text-(?:\[[^\]]+\]|[^/[]+))\/./)?.[1] : null
  if (letters) return { ...stepBy(property, letters, theme), util } as Step
  if (isSpotted(property)) {
    const [, x, y] = util.match(/\[(?:position:)?(-?[\d.]+)%_(-?[\d.]+)%\]$/) ?? []
    // Newer sites name a corner the other way round.
    const corner = SPOTS[util.replace(/^.*-(top|bottom)-(left|right)$/, "$2-$1")]
    return { ...(x ? spotAt(property, Number(x), Number(y)) : { name: corner?.[1] ?? util, css: corner?.[0] }), util }
  }
  const [, sign, tail] = util.match(/^(-?)[a-z]+(?:-[a-z]+)*?-(\[.+\]|\d.*)$/) ?? []
  if (theme.plain && property === "leading" && Number(tail)) return { util, name: `${round(Number(tail) * 100)}%`, code: tail, px: Number(tail) * 100, css: tail }
  const apart = theme.plain && property === "tracking" && tail?.match(/^\[((-?[\d.]+)px)\]$/)
  if (apart) return { util, name: apart[1], code: tail, px: Number(apart[2]), css: apart[1] }
  const its = isOfLetters(property) && !sign && tail?.startsWith("[") ? ofLetters(property, tail.slice(1, -1)) : null
  if (its) return { util, ...its }
  if (theme.plain && property === "stretch" && tail) return { util, name: `Свободное место, долей: ${tail}` }
  const count = theme.plain && (PROPERTIES[property].sized || property.startsWith("border")) ? countOf(util) : null
  if (count && isShare(count.unit)) return shareOf(util, sign ? -count.n : count.n, count.unit)
  if (count) return { util, name: sign + round(count.n), code: tail, px: sign ? -count.n : count.n, css: sign ? `calc(-1 * ${cssOf(count.n, count.unit)})` : cssOf(count.n, count.unit) }
  const [, size, unit] = tail?.match(/^\[(-?[\d.]+)(px|rem)\]$/) ?? []
  const named = tail && theme.spacing[tail]
  const px = size ? Number(size) * (unit === "rem" ? 16 : 1) : typeof named === "number" ? named : theme.any && tail && /^[\d.]+$/.test(tail) ? Number(tail) * Number(theme.spacing["1"]) : null
  if (px === null || !PROPERTIES[property].sized) return { util, name: util, ...(tail && !theme.plain && valueIn(property, sign + tail)) }
  return { util, name: sign + round(px), code: size ? undefined : tail, px: sign ? -px : px, css: `${sign}${px}px` }
}

/** A share of the screen of an app as it is typed: "50%", or "50" where there is one already. What is typed in pixels there is meant so. */
function ofScreen(property: string, typed: string, theme: Theme): Step | null {
  const [, amount, sign] = (theme.share && PROPERTIES[property].sized && typed.replace(",", ".").match(/^(-?\d*\.?\d+)\s*(%|px|пикс\S*)?$/)) || []
  const isOne = isShare(theme.unit ?? "")
  const prefix = amount && (isOne || sign === "%") ? prefixOf(PROPERTIES[property].steps!(theme)) : null
  if (!prefix) return null
  if (sign && sign !== "%") {
    const step = stepFor(property, amount, { ...theme, unit: theme.usual })
    // A bare number would go on with what stands there now.
    return step && { ...step, util: step.util.replace(/-(\d[\d.]*)$/, "-[$1px]") }
  }
  const named = isOne ? null : stepsOf(property, theme).find((s) => s.name === typed.replace(/\s/g, ""))
  const n = Math.max(BACK.test(property) ? -Infinity : 0, Math.round(Number(amount) * 10) / 10)
  return named ?? stepBy(property, n ? `${n < 0 ? "-" : ""}${prefix}${Math.abs(n)}.${isOne ? theme.unit : theme.share}` : `${prefix}0`, theme)
}
/** These may go below nothing. */
const BACK = /^(m[xytrbl]?|top|right|bottom|left)$/
/** An app says how high its lines are and how far its letters stand apart in numbers of its own, and a design has any: these may be typed there too. */
const isLettered = (property: string, theme: Theme) => Boolean(theme.plain) && isOfLetters(property)
/** Whether it may be typed. Otherwise there is only the list. */
export const isTyped = (property: string, theme: Theme) => Boolean(PROPERTIES[property].sized) || isLettered(property, theme)
/** The way a design tells of it: "130%", "1.3" or "21 px" for lines of 16, and "-2%" or "0.4" for the room between letters. */
function letteredFor(property: string, typed: string, theme: Theme, letters = 0): Step | null {
  const [, amount, sign] = typed.replace(",", ".").match(/^(-?\d*\.?\d+)\s*(%|px|пикс\S*)?$/) ?? []
  const n = Number(amount)
  const by = (size: number) => Math.round(size * 1000) / 1000
  if (!amount || (!letters && (property === "leading" ? sign && sign !== "%" : sign === "%"))) return null
  if (property === "tracking") return stepBy(property, `tracking-[${by(sign === "%" ? (n / 100) * letters : n)}px]`, theme)
  // A bare number is what it can only mean: a share, per cent, or else pixels.
  const share = sign === "%" || (!sign && n >= 100) ? n / 100 : !sign && n < 5 ? n : n / letters
  return share > 0 && Number.isFinite(share) ? stepBy(property, `leading-${by(share)}`, theme) : null
}
/** A share of the room around, of the window or of the letters: `42%`, `60vh`, `70ch`. Null where a size cannot be one. */
function shareFor(property: string, typed: string, theme: Theme): Step | null {
  const [, count, unit] = typed.replace(",", ".").match(/^(\d*\.?\d+)\s*(%|[sd]?v[wh]|ch)$/) ?? []
  const named = stepsOf(property, theme).find((s) => s.util.endsWith(`-${s.code}`))
  if (!count || !named || theme.plain || property === "fontSize" || (property === "radius" && unit !== "%")) return null
  return stepBy(property, `${named.util.slice(0, -named.code!.length)}[${Number(count)}${unit}]`, theme)
}
/**
 * The step that was asked for by its name, or a size exactly as it was typed: a step of the design system where there is one. The blocks of a row in an app may have a gap each, "8, 16, 8", and one that is said as it is now stays what it is.
 * @param letters how large the letters are that it is about
 */
export function stepFor(property: string, typed: string, theme: Theme, now?: Step | null, letters?: number): Step | null {
  if (isLettered(property, theme)) return stepsOf(property, theme).find((s) => s.name === typed.trim()) ?? letteredFor(property, typed.trim().toLowerCase(), theme, letters)
  const several = theme.plain && property === "gap" ? severalIn(typed) : []
  if (several.length > 1) {
    const was = now?.each?.length === several.length ? now.each : []
    const each = several.map((one) => stepFor(property, one, theme)).map((step, i) => (step && step.name === was[i]?.name ? was[i] : step))
    return each.every((one) => one !== null) ? severalOf(each) : null
  }
  const share = ofScreen(property, typed.trim().toLowerCase(), theme)
  if (share) return share
  const steps = stepsOf(property, theme)
  const text = typed.trim().toLowerCase()
  const size = /\d/.test(text) ? Number(text.replace(",", ".").replace(/\s*(px|пикс\S*|rem)$/, "")) * (text.endsWith("rem") ? (theme.rem ?? 16) : 1) : Number.NaN
  if (!Number.isFinite(size)) return steps.find((s) => text && [s.name, s.code, s.util, s.css].some((one) => one && codeName(one).toLowerCase() === text)) ?? shareFor(property, text, theme)
  // Letters of no size are not to be seen, and nobody could press them any more.
  if (property === "fontSize" && size <= 0) return null
  const sign = size < 0 && BACK.test(property) ? "-" : ""
  const px = sign ? -size : Math.max(0, size)
  const step = steps.find((s) => s.px === px)
  const named = steps.find((s) => s.util.endsWith(`-${s.code}`))
  if (!named || (step && !sign)) return step ?? null
  // The list does not go as far as the design system does, and Tailwind 4 makes a step out of every quarter of its unit.
  const spaced = property !== "fontSize" && property !== "radius"
  const unit = theme.any && spaced ? Number(theme.spacing["1"]) : 0
  const known = spaced ? sizes(theme.spacing).find(([, size]) => size === px) : undefined
  const code = step?.code ?? known?.[0] ?? (theme.unit ? px : unit && Number.isInteger((px / unit) * 4) ? px / unit : `[${px}px]`)
  return stepBy(property, inUnit(sign + named.util.slice(0, -named.code!.length) + code, theme.unit ?? ""), theme)
}
/** The closest step to a size that the design system does not have. None where every step is far from it. */
export function nearestTo(property: string, step: Step | null, theme: Theme): Step | null {
  if (!PROPERTIES[property].sized || !step?.util.includes("[") || step.px === undefined) return null
  const size = Math.abs(step.px)
  const near = stepsOf(property, theme).reduce<Step | null>((best, s) => (s.px === undefined || (best && Math.abs(best.px! - size) <= Math.abs(s.px - size)) ? best : s), null)
  const far = Math.abs((near?.px ?? 0) - size)
  // The same size may be only written in another way.
  if (!far || far > size / 2) return null
  return step.px < 0 ? stepBy(property, `-${near!.util}`, theme) : near
}

const CONDITIONS: Record<string, string> = {
  hover: "при наведении", "[a&]:hover": "ссылка при наведении", active: "при нажатии", focus: "в фокусе", "focus-visible": "в фокусе с клавиатуры",
  disabled: "когда недоступно", "group-hover": "при наведении на блок", dark: "в тёмной теме",
}

/** Conditions a new property can be added for. The base value is for phones and grows from there. */
export const addable = (theme: Theme) => ["", ...sizes(theme.screens).map(([name]) => name), "hover", "active", "focus-visible", "disabled", "dark"]

/** Widths of the window where the look of a site may change. */
export const turnsOf = (theme: Theme) => [...new Set(sizes(theme.screens).map(([, width]) => width))]

export const splitKey = (key: string) => {
  const cut = key.lastIndexOf("/")
  return { condition: key.slice(0, cut), property: key.slice(cut + 1) }
}
/** The widths a condition is about, `sm:max-lg` is from 640 to 1024, or null for one that is about something else. */
function widthsOf(condition: string, theme: Theme): { from: number; to: number } | null {
  let from = 0
  let to = Infinity
  for (const part of condition ? condition.split(":") : []) {
    const at = theme.screens[part.replace(/^max-/, "")]
    if (typeof at !== "number") return null
    if (part.startsWith("max-")) to = Math.min(to, at)
    else from = Math.max(from, at)
  }
  return { from, to }
}
export function worksOn(condition: string, width: number, theme: Theme) {
  const at = widthsOf(condition, theme)
  return at !== null && at.from <= width && width < at.to
}
/** Nothing for a class that always works, and null for a condition that has no name here. */
export function conditionLabel(condition: string, theme: Theme): string | null {
  if (!condition) return ""
  const at = widthsOf(condition, theme)
  return at ? [at.from && `от ${at.from}`, at.to < Infinity && `до ${Math.round(at.to)}`].filter(Boolean).join(" ") + " px" : (CONDITIONS[condition] ?? null)
}

/** What a property is called, and for which screens or states: "Скругление от 768 px". */
export function propertyLabel(key: string, theme: Theme) {
  const { condition, property } = splitKey(key)
  const when = conditionLabel(condition, theme) ?? condition
  return `${PROPERTIES[property]?.label ?? property}${when && ` ${when}`}`
}
/** Words go on in small letters, and a name that only the code has stays the way it is written there. */
const inside = (words: string) => (/[а-яё#]/i.test(words) ? words.toLowerCase() : words)
/** What a class sets there: "12", "карточка". */
export function classLabel(key: string, value: string | null, theme: Theme) {
  const { property } = splitKey(key)
  const { util } = splitClass(value ?? "")
  const def = PROPERTIES[property]
  return !value ? "убрано" : def?.icons?.[util] ? def.icons[util][1].toLowerCase() : def?.color ? inside(colorWords(util.replace(/^[a-z]+-/, ""))) : def ? stepBy(property, util, theme)!.name : value
}
/** The colour of the site that a class sets, by its name. */
export const colorOf = (key: string, value: string) => (PROPERTIES[splitKey(key).property]?.color ? colorName(splitClass(value).util.replace(/^[a-z]+-/, "")) : null)
/** An edit of classes in words: "Скругление: 12". */
export const describeChange = (key: string, value: string | null, theme: Theme) => `${propertyLabel(key, theme)}: ${classLabel(key, value, theme)}`

/** Where a row begins and ends goes by several names, and newer browsers answer with one more, `flow-start`. */
export const endIn = (value: string) => value.replace(/^(?:flow-)?(start|end)$/, "flex-$1")
/** What a thing is painted with now: a colour, or the gradient that is all of its background. A line may be drawn on some of the sides alone. */
export function paintNow(property: string, style: CSSStyleDeclaration): string {
  const edge = property === "borderColor" && Object.values(SIDES).find(([, edge]) => Number.parseFloat(style[`border${edge}Width`]) > 0)?.[1]
  return (property === "bg" && gradientIn(style)) || style[(edge ? `border${edge}Color` : PROPERTIES[property].css![0]) as "color"]
}
/** What the page has for a property that has no class of its own, in the same words: "14" or "Обычная". */
export function shownNow(property: string, style: CSSStyleDeclaration | null, theme: Theme): string {
  const { css, sized } = PROPERTIES[property]
  if (style && isLettered(property, theme)) return letteredNow(property, style)
  // An icon of an app may stand in a box that is larger than itself.
  const value = (property === "size" && style?.getPropertyValue("--tasweer-icon")) || (css && style?.[css[0] as "color"]) || ""
  const step = value && stepsOf(property, theme).find((s) => s.css === (property === "self" ? endIn(value) : value))
  if (step) return step.name
  const size = value.match(/^(-?[\d.]+)px$/)
  return size && sized ? round(Math.round(Number(size[1]) / unitIn(theme, style))) : ""
}
const ICONS: Record<string, (style: CSSStyleDeclaration) => string> = {
  align: (s) => ({ left: "text-left", center: "text-center", right: "text-right" })[alignIn(s.textAlign, s.direction)] ?? "",
  direction: (s) => (s.flexDirection.startsWith("column") ? "flex-col" : "flex-row"),
  items: (s) => ({ normal: "items-stretch", stretch: "items-stretch", "flex-start": "items-start", center: "items-center", "flex-end": "items-end" })[endIn(s.alignItems)] ?? "",
  justify: (s) => ({ normal: "justify-start", "flex-start": "justify-start", center: "justify-center", "flex-end": "justify-end", "space-between": "justify-between" })[endIn(s.justifyContent)] ?? "",
}
/** The same for one that is chosen by icons: the class of the one that fits. */
export const iconNow = (property: string, style: CSSStyleDeclaration | null) => (style ? ICONS[property]?.(style) : undefined)
/** Whether blocks differ in something that no class of theirs sets. */
export function variesNow(property: string, styles: CSSStyleDeclaration[], theme: Theme): boolean {
  const [name] = PROPERTIES[property].css ?? []
  // The height of lines goes by the size of the text.
  const plain = (style: CSSStyleDeclaration) => (property === "leading" ? String(round(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize))) : PROPERTIES[property].color ? paintNow(property, style) : name ? style[name as "color"] : "")
  return new Set(styles.map((style) => iconNow(property, style) ?? (shownNow(property, style, theme) || plain(style)))).size > 1
}

/** The same of the lines and letters of an app. Its page says a height in pixels, and its theme as a share. */
function letteredNow(property: string, { lineHeight, fontSize, letterSpacing }: Pick<CSSStyleDeclaration, "lineHeight" | "fontSize" | "letterSpacing">): string {
  if (property === "tracking") return letterSpacing === "normal" ? "0px" : letterSpacing
  const share = Number(lineHeight) || Number.parseFloat(lineHeight) / Number.parseFloat(fontSize)
  return share ? `${Math.round(share * 100)}%` : "Обычная"
}

export type Acting = { condition: string; property: string; util: string }

/** The class that decides how a property looks on a screen of this width. Of several properties the later ones win over the former. */
export function acting(classes: string, properties: string[], width: number, theme: Theme): Acting | null {
  let found: (Acting & { at: number[] }) | null = null
  for (const cls of tokens(classes) as string[]) {
    const { mod, util, strong } = splitClass(cls)
    const property = propertyOf(util) as string | null
    const rank = properties.indexOf(property ?? "")
    if (rank < 0 || !worksOn(mod, width, theme)) continue
    // The way Tailwind orders its rules: from wider screens on, then up to narrower ones, then the property. Strong ones win over all others.
    const { from, to } = widthsOf(mod, theme)!
    const at = [Number(strong), from, -to, rank]
    const i = at.findIndex((n, i) => n !== found?.at[i])
    if (!found || i < 0 || at[i] > found.at[i]) found = { condition: mod, property: property!, util, at }
  }
  return found && { condition: found.condition, property: found.property, util: found.util }
}

/** The look on a computer is the base, and what is changed on a narrower screen stays on such screens: up to this width, where the look may change next. */
export const COMPUTER = 1024
export const limitOf = (width: number, theme: Theme) => (theme.max && width < COMPUTER && sizes(theme.screens).find(([, from]) => from > width)) || null

/** The condition that a change made on a screen of this width is written for. */
export function conditionFor(classes: string, properties: string[], width: number, theme: Theme): string {
  const now = acting(classes, properties, width, theme)
  const [name, to] = limitOf(width, theme) ?? []
  const next = to ? acting(classes, properties, to, theme) : null
  // Wider screens have a class of their own already.
  if (!name || next?.condition !== now?.condition || next?.util !== now?.util) return now?.condition ?? ""
  return [...(now?.condition.split(":") ?? []).filter((part) => part && !part.startsWith("max-")), `max-${name}`].join(":")
}

/** The class that is there for one condition only. */
export function given(classes: string, properties: string[], condition: string): Acting | null {
  let found: (Acting & { rank: number }) | null = null
  for (const cls of tokens(classes) as string[]) {
    const { mod, util, strong } = splitClass(cls)
    const property = propertyOf(util) as string | null
    const at = properties.indexOf(property ?? "")
    const rank = strong ? at + properties.length : at
    if (mod === condition && at >= 0 && (!found || rank >= found.rank)) found = { condition, property: property!, util, rank }
  }
  return found && { condition, property: found.property, util: found.util }
}

/** What only counts in a row or a column, and what it is for a block that nobody has told anything. */
const IN_ROW = { flexDirection: "row", flexWrap: "nowrap", alignItems: "normal", justifyContent: "normal", columnGap: "normal", rowGap: "normal" }
/**
 * How a hidden block lays out what is in it once it is seen again, where that stood in the place that says now that it is hidden.
 * The drafts tell it if only they have hidden the block, and later on what else is said of it still tells of a row or a grid.
 */
export function laidAgain(edits: Edit[], of: { target: string } | { id: string }, condition: string, style: Partial<CSSStyleDeclaration> | null): string | null {
  for (const e of edits) {
    if (e.type !== "class" && e.type !== "rule") continue
    const isIts = e.type === "class" ? "target" in of && e.target === of.target : "id" in of && e.id === of.id
    if (!isIts || !e.changes[`${condition}/display`]) continue
    return (e.type === "class" ? given(e.was ?? "", ["display"], condition)?.util : e.had?.match(/(?:^|; )display: ([\w-]+)/)?.[1]) ?? null
  }
  if (condition || !style) return null
  const isSaid = (name: keyof typeof IN_ROW) => (style[name] || IN_ROW[name]) !== IN_ROW[name]
  return (style.gridTemplateColumns || "none") !== "none" ? "grid" : (Object.keys(IN_ROW) as (keyof typeof IN_ROW)[]).some(isSaid) ? "flex" : null
}

/** The same classes, so that they win over whatever else dresses the element. */
export const stronger = (changes: Changes, { signLast }: Theme): Changes => Object.fromEntries(Object.entries(changes).map(([key, cls]) => [key, cls && strongly(cls, signLast)]))

const WHOLE: Record<string, string[]> = { gap: ["gapX", "gapY"], size: ["w", "h"], borderWidth: ["borderT", "borderR", "borderB", "borderL"] }
/** Properties that set the same thing, the farthest first: for the left side `p`, `px` and `pl`. */
export function chainTo(property: string): string[] {
  const [, box, side] = property.match(/^([pm])([xytrbl])$/) ?? []
  const whole = Object.keys(WHOLE).find((name) => WHOLE[name].includes(property))
  return [...(box ? (/[xy]/.test(side) ? [box] : [box, box + (/[lr]/.test(side) ? "x" : "y")]) : whole ? [whole] : []), property]
}
/** The smallest things that a property sets: `px` sets `pl` and `pr`. */
export const endsOf = (property: string) => {
  const [, box, side = ""] = property.match(/^([pm])([xy])?$/) ?? []
  return box ? [...(side === "x" ? "lr" : side === "y" ? "tb" : "trbl")].map((one) => box + one) : (WHOLE[property] ?? [property])
}

/** What an edit of classes has really changed, property by property, and what puts each of them back. */
export function changedBy(was: string, changes: Changes, theme: Theme): { key: string; value: string | null; back: Changes }[] {
  const now = changeClasses(was, changes)
  const look = (classes: string, end: string, condition: string) => {
    const at = given(classes, chainTo(end), condition)
    const step = at && stepBy(at.property, at.util, theme)
    return step && (step.px ?? step.css ?? step.util)
  }
  return Object.entries(changes).flatMap(([key, value]) => {
    const { condition, property } = splitKey(key)
    const differs = (classes: string, end: string) => look(classes, end, condition) !== look(was, end, condition)
    const ends = endsOf(property)
    // What has given way to other sides of the same edit is told by them.
    if (!ends.some((end) => differs(now, end) && (value || !given(now, chainTo(end), condition)))) return []
    const under = (at: string) => {
      const other = splitKey(at)
      return other.condition === condition ? other.property : ""
    }
    const own = (name: string) => {
      const util = given(was, [name], condition)?.util
      return util ? (condition ? `${condition}:${util}` : util) : null
    }
    const back: Changes = Object.fromEntries(Object.keys(changes).filter((at) => under(at) && endsOf(under(at)).every((end) => ends.includes(end))).map((at) => [at, own(under(at))]))
    // One class for all sides was there, and other sides keep what they have now.
    const wide = given(was, chainTo(property).slice(0, -1), condition)
    const step = wide && !given(now, [wide.property], condition) && stepBy(wide.property, wide.util, theme)
    const same = step && (stepsOf(property, theme).find((s) => s.name === step.name) ?? stepFor(property, step.name, theme))
    if (same && !back[key]) back[key] = condition ? `${condition}:${same.util}` : same.util
    const next = changeClasses(now, back)
    const kin = Object.keys(changes).filter((at) => under(at) && chainTo(endsOf(under(at))[0])[0] === chainTo(ends[0])[0])
    if (!kin.some((at) => endsOf(under(at)).some((end) => differs(next, end)))) for (const at of kin) back[at] = own(under(at))
    return [{ key, value, back }]
  })
}
