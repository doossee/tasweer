// Charts that a library draws: what their parts are called, and what those can be told. No type of the project says it.
import type { ElementInfo, Model, Prop } from "@/lib/api"

const NAMES: Record<string, string> = {
  PieChart: "Круговая диаграмма", Bar: "Столбцы", Line: "Линия", Area: "Область", Pie: "Круг", Radar: "Фигура", RadialBar: "Дуги", Scatter: "Точки", Funnel: "Воронка",
  CartesianGrid: "Сетка графика", PolarGrid: "Сетка графика", XAxis: "Ось снизу", YAxis: "Ось сбоку", Tooltip: "Подсказка", Legend: "Подписи цветов", LabelList: "Подписи", Label: "Подпись", ReferenceLine: "Линия", ReferenceDot: "Точка", ReferenceArea: "Область",
}
/** One of them, when each has a tag of its own. */
const ONES: Record<string, string> = { Bar: "Столбец", Pie: "Доля круга", Scatter: "Точка", Funnel: "Ступень" }
/** `Recharts.Bar` is a `Bar` too. */
const partOf = (tag = "") => tag.split(".").at(-1)!

export function chartName(model: Model, el: ElementInfo): string {
  const part = partOf(el.tag)
  return (part === "Cell" && ONES[partOf(model.elements[el.parent ?? ""]?.tag)]) || (NAMES[part] ?? (el.chart === "whole" ? "График" : "Часть графика"))
}

/** The whole chart that a part of one belongs to, or the block itself. For the blocks around it is one thing: they stand beside it, and not among its parts. */
export function wholeChart(model: Model, el: ElementInfo): ElementInfo {
  const around = el.chart && model.elements[el.parent ?? ""]
  return around && around.chart ? wholeChart(model, around) : el
}
/** Only the chart itself knows what to do with it there. */
export const isInChart = (model: Model, el: ElementInfo) => el.chart === "part" || wholeChart(model, el) !== el

const flag = (name: string, label: string, usual = true): Prop => ({ name, label, kind: "flag", optional: true, fallback: usual })
const size = (name: string, label: string): Prop => ({ name, label, kind: "number", optional: true, fallback: null })
const share = (name: string, label: string): Prop => ({ ...size(name, label), kind: "text", numbers: true })
const choice = (name: string, label: string, words: Record<string, string>, usual: string | null): Prop => ({ name, label, kind: "choice", values: Object.keys(words), words, optional: true, fallback: usual })

const BEND = choice("type", "Форма линии", { linear: "Прямая", monotone: "Плавная", step: "Ступеньками" }, "linear")
const THICK = size("strokeWidth", "Толщина линии")
const DASHES = choice("strokeDasharray", "Штрихи", { "3 3": "Короткие", "8 4": "Длинные" }, null)
const AXIS = [flag("tick", "Подписи"), flag("axisLine", "Линия оси"), flag("tickLine", "Чёрточки")]
const SETTINGS: Record<string, Prop[]> = {
  Bar: [size("barSize", "Ширина столбца"), size("radius", "Скругление")],
  Line: [BEND, THICK, DASHES, flag("dot", "Точки на линии")],
  Area: [BEND, THICK, DASHES, flag("dot", "Точки на линии", false)],
  CartesianGrid: [flag("horizontal", "Горизонтальные линии"), flag("vertical", "Вертикальные линии"), DASHES],
  XAxis: AXIS,
  YAxis: [...AXIS, size("width", "Место под подписи")],
  Pie: [share("innerRadius", "Отверстие в середине"), share("outerRadius", "Размер круга"), size("paddingAngle", "Промежуток между долями"), size("cornerRadius", "Скругление долей")],
  Legend: [choice("verticalAlign", "По высоте", { top: "Сверху", middle: "Посередине", bottom: "Снизу" }, "bottom"), choice("align", "По ширине", { left: "Слева", center: "По центру", right: "Справа" }, "center"), choice("iconType", "Значок", { circle: "Круг", square: "Квадрат", rect: "Прямоугольник", line: "Линия", plainline: "Черта" }, null)],
  BarChart: [size("barGap", "Промежуток между столбцами"), size("barCategoryGap", "Промежуток между группами")],
}
/** Who is told more than a colour: one of several bars gets it together with the others, from their `Bar`. */
export const toldFor = (model: Model, el: ElementInfo): ElementInfo => (el.chart && partOf(el.tag) === "Cell" && model.elements[el.parent ?? ""]) || el
/** What a part of a chart can be told. A value of its own that is none of the usual ones stands among them. */
export const settingsOfPart = ({ tag, props }: Pick<ElementInfo, "tag" | "props">): Prop[] =>
  (SETTINGS[partOf(tag)] ?? []).map((one) => {
    const own = one.kind === "choice" && one.name in props && String(props[one.name])
    return own && !one.values!.includes(own) ? { ...one, values: [...one.values!, own] } : one
  })
