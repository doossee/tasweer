// What other programs leave in the clipboard: Figma, and sites of icons, give a drawing as its code.
import type { Photo } from "@/lib/api"

export const SVG = "image/svg+xml"

/** All of the text is one drawing. Before its first tag it may say how it is written, and what has made it. */
const WHOLE = /^\s*(?:(?:<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)\s*)*(<svg[\s>][\s\S]*<\/svg>)\s*;?\s*$/i
/** Nobody copies more than that by hand. */
const MOST = 5 << 20

/** Code for React, which many sites of icons offer first: `<svg strokeWidth={1.5} className="size-6">`. */
const isReact = (code: string) => /\s[\w-]+=\{|\s\{\s*\.\.\.|\sclassName=|\s(stroke|fill|clip|stop)[A-Z]\w*=/.test(code)
/** What React writes in one word and a drawing with a dash. The other names with a capital are the drawing's own: `viewBox`. */
const DASHED = /^(fill|stroke|stop|flood|lighting|color|font|text(?!Length)|shape|image|vector|paint|dominant|alignment|baseline|pointer|letter|word|clip(?!PathUnits)|marker(?=Start|Mid|End))[A-Z]/
const dashed = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
/** Settings of a component that a drawing is one without, and others that it takes from the words around it then. */
const [SPARE, PAINT] = [/^\s(width|height|strokeWidth|style|role|id|focusable|aria-[\w-]+|data-[\w-]+)$/, /^\s(fill|stroke|color|stopColor)$/]
/** The same drawing as a file has it. */
function fromReact(code: string) {
  return code
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}|\s\{\s*\.\.\.[^{}]*\}|\s(?:className|class|key|ref|on[A-Z]\w*)=(?:"[^"]*"|'[^']*'|\{[^{}]*\})/g, "")
    .replace(/(\s[\w:-]+)=\{\s*(?:"([^"]*)"|'([^']*)'|(-?[\d.]+|true|false)|[^{}]*)\s*\}/g, (whole, name: string, ...said: (string | undefined)[]) => {
      const value = said.slice(0, 3).find((one) => one !== undefined)
      return value !== undefined ? `${name}="${value}"` : PAINT.test(name) ? `${name}="currentColor"` : SPARE.test(name) ? "" : whole
    })
    .replace(/\s([a-z]+[A-Z]\w*)=/g, (whole, name: string) => (DASHED.test(name) ? ` ${dashed(name)}=` : name === "xlinkHref" ? " href=" : whole))
}

/** A page may do without these names, and a file cannot be opened then. */
const NAMES = { xmlns: "http://www.w3.org/2000/svg", "xmlns:xlink": "http://www.w3.org/1999/xlink" }
function named(code: string) {
  const [tag] = code.match(/^<svg[^>]*>/i)!
  const missing = Object.entries(NAMES).filter(([name]) => !new RegExp(`\\s${name}\\s*=`).test(tag) && (name === "xmlns" || /\sxlink:/.test(code)))
  return `<svg${missing.map(([name, value]) => ` ${name}="${value}"`).join("")}${code.slice(4)}`
}

/** What its site or its author calls it: `lucide lucide-coffee`, `<title>Coffee</title>`. Everything else gets a name that says nothing. */
function calledIn(code: string) {
  const [tag] = code.match(/^<svg[^>]*>/i)!
  const classes = tag.match(/\sclass(?:Name)?=["']([^"']*)["']/)?.[1].trim().split(/\s+/) ?? []
  // The set goes before its icon, and may have several names of its own: `icon icon-tabler icon-tabler-coffee`.
  const own = classes.map((name) => name.slice(1 + Math.max(...classes.map((set) => (name.startsWith(`${set}-`) ? set.length : -1))))).findLast((name) => !classes.includes(name))
  const said = tag.match(/\sdata-icon=["']([\w-]+)["']/)?.[1] ?? own ?? code.match(/<title[^>]*>([^<]{1,60})<\/title>/i)?.[1]
  return said?.replace(/[\\/:*?"<>|\s]+/g, " ").trim() || "рисунок"
}

/** A drawing that the text is. Null for any other text. */
export function svgIn(text: string): { code: string; name: string } | null {
  const code = text.length > MOST ? undefined : text.match(WHOLE)?.[1]
  if (!code) return null
  const plain = isReact(code) ? fromReact(code) : code
  // Something in it is worked out by the code: a chart, or a row of a list.
  if (plain.replace(/<(style|metadata|desc|title|text)\b[\s\S]*?<\/\1>/gi, "").includes("{")) return null
  return { code: named(plain), name: `${calledIn(code)}.svg` }
}

const written = new WeakSet<File>()
/** Whether the person has it as code, and not as a file. */
export const isWritten = (file: File): Photo["written"] => written.has(file) || undefined
/** A drawing of the clipboard as a file. */
export function drawingIn(text: string): File | null {
  const drawing = svgIn(text)
  if (!drawing) return null
  const file = new File([drawing.code], drawing.name, { type: SVG })
  written.add(file)
  return file
}

const isPicture = ({ type }: { type: string }) => type.startsWith("image/")
/** Pictures that have been pasted. One copied from a page comes with its address as text, and the picture is what was meant. */
export function picturesIn(data: DataTransfer): File[] {
  const drawing = drawingIn(data.getData("text/plain"))
  return drawing ? [drawing] : [...data.files].filter(isPicture)
}
/** For a panel where a picture is chosen: one that is pasted there is the choice, also when its field of search has the focus. */
export const takesPasted = (take: (file: File) => void) => (e: { clipboardData: DataTransfer; preventDefault(): void }) => {
  const [file] = picturesIn(e.clipboardData)
  if (!file) return
  e.preventDefault()
  take(file)
}

/** Whether the browser tells what is in the clipboard without a paste, and whether it does so without asking the person first. */
export const canAsk = () => Boolean(navigator.clipboard?.read)
export const isOpen = () => navigator.permissions.query({ name: "clipboard-read" as PermissionName }).then(({ state }) => state === "granted", () => false)
/** The picture that the clipboard has, for a menu or a button. */
export async function askClipboard(): Promise<File | null> {
  const items = await navigator.clipboard.read().catch(() => {
    throw new Error("Браузер не показал, что в буфере. Вставьте картинку клавишами")
  })
  const read = async (type: string) => (await items.find((item) => item.types.includes(type))?.getType(type))?.text() ?? ""
  const drawing = drawingIn(await read("text/plain"))
  if (drawing) return drawing
  for (const item of items) {
    const type = item.types.find((type) => isPicture({ type }))
    if (type) return new File([await item.getType(type)], `картинка.${type.slice(6).replace("+xml", "")}`, { type })
  }
  if (isOfFigma(await read("text/html"))) throw new Error(FROM_FIGMA)
  return null
}

/** Figma copies its layers in a way that only it can read, unless it is asked for something else. */
export const isOfFigma = (html: string) => /\sdata-(metadata|buffer)="(<|&lt;)!--\(fig/.test(html)
export const FROM_FIGMA = "Figma скопировала слой так, что открыть его может только она сама. Нажмите на него в Figma правой кнопкой, выберите «Copy/Paste as», «Copy as SVG» и вставьте ещё раз"
