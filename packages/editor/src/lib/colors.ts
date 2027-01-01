// Colours as numbers: read the way the browser does, chosen in a picker, and written the way the code has them.
import { seenAs } from "tasweer/hues"

import { split } from "@/lib/cascade"

/** Whether nothing is seen of a colour, the way the browser writes it: `rgba(0, 0, 0, 0)`, `oklch(0.5 0 0 / 0)`. Black and yellow end in a nought as well. */
export const isClear = (color: string) => /^transparent$|^rgba\(.*, 0\)$|\/ 0\)$/.test(color)
export const SIDES = ["Top", "Right", "Bottom", "Left"] as const
export const hasLine = (style: CSSStyleDeclaration) => SIDES.some((side) => Number.parseFloat(style[`border${side}Width`]) > 0 && !isClear(style[`border${side}Color`]))
/** As large as what it is the background of, or larger. */
const WHOLE = /^(auto|cover|[1-9]\d{2,}(\.\d+)?%)( (auto|[1-9]\d{2,}(\.\d+)?%))?$/
/** The gradient that all of a background is, as the browser writes it: no colour is seen beneath that. Null where one is, where a picture lies there too, and where it only fills the letters or draws a line on one side. */
export function gradientIn({ backgroundImage, backgroundSize, backgroundRepeat, backgroundClip }: CSSStyleDeclaration): string | null {
  if (!/gradient\(/.test(backgroundImage) || backgroundClip.includes("text")) return null
  const [images, sizes, repeats] = [backgroundImage, backgroundSize, backgroundRepeat].map((value) => split(value).map((one) => one.trim()))
  const isSolid = (one: string) => !/\btransparent\b|rgba\(|\/\s*[\d.]+%?\s*\)/.test(one)
  const isAlone = images.every((one) => /^[a-z-]*gradient\(/.test(one))
  return isAlone && images.some((one, i) => isSolid(one) && (repeats[i % repeats.length] === "repeat" || WHOLE.test(sizes[i % sizes.length]))) ? backgroundImage : null
}
/** Whether a box is seen by itself, and not only what stands in it. */
export const hasFrame = (style: CSSStyleDeclaration) => !isClear(style.backgroundColor) || style.backgroundImage !== "none" || style.boxShadow !== "none" || hasLine(style)

/** Red, green and blue from 0 to 255, and how much of it is seen, from 0 to 1. */
export type Rgb = [red: number, green: number, blue: number, seen: number]
/** The same for a picker: the hue in degrees, how strong it is and how light, from 0 to 1. */
export type Hsv = { hue: number; strong: number; light: number }

let brush: CanvasRenderingContext2D | null = null
const painted = new Map<string, string>()
/** Any way of writing a colour as the numbers behind it, so that two of them can be compared. */
export function paint(color: string): string {
  let found = painted.get(color)
  if (found === undefined) {
    brush ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!
    brush.clearRect(0, 0, 1, 1)
    brush.fillStyle = "transparent"
    brush.fillStyle = color
    brush.fillRect(0, 0, 1, 1)
    painted.set(color, (found = String(brush.getImageData(0, 0, 1, 1).data)))
  }
  return found
}
export function rgbOf(color: string): Rgb {
  const [red, green, blue, seen] = paint(color).split(",").map(Number)
  return [red, green, blue, seen / 255]
}

export function hsvOf([red, green, blue]: Rgb): Hsv {
  const [most, least] = [Math.max(red, green, blue), Math.min(red, green, blue)]
  const way = most - least
  const hue = !way ? 0 : most === red ? ((green - blue) / way) % 6 : most === green ? (blue - red) / way + 2 : (red - green) / way + 4
  return { hue: (hue * 60 + 360) % 360, strong: most ? way / most : 0, light: most / 255 }
}
export function rgbFrom({ hue, strong, light }: Hsv, seen = 1): Rgb {
  const part = (n: number) => {
    const at = (n + hue / 60) % 6
    return Math.round((light - light * strong * Math.max(0, Math.min(at, 4 - at, 1))) * 255)
  }
  return [part(5), part(3), part(1), seen]
}

/** With no more digits than it needs. */
const short = (n: number, digits: number) => String(Number(n.toFixed(digits)))
export const hexOf = ([red, green, blue, seen]: Rgb) => `#${[red, green, blue, ...(seen < 1 ? [seen * 255] : [])].map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`

/** The three numbers of a colour in one of the ways to tell it. Null for a way that is not known here. */
function numbersOf(kind: string, rgb: Rgb, like: string): string[] | null {
  if (kind === "rgb") return rgb.slice(0, 3).map(String)
  if (kind === "hsl") {
    const { hue, strong, light } = hsvOf(rgb)
    const middle = light * (1 - strong / 2)
    const share = middle && middle < 1 ? (light - middle) / Math.min(middle, 1 - middle) : 0
    return [short(hue, 1), `${short(share * 100, 1)}%`, `${short(middle * 100, 1)}%`]
  }
  if (kind !== "oklch") return null
  const { light, strong, hue } = seenAs(rgb)
  const isGrey = strong < 0.0005
  return [/^\D*[\d.]+%/.test(like) ? `${short(light * 100, 1)}%` : short(light, 3), isGrey ? "0" : short(strong, 3), isGrey ? "0" : short(hue, 1)]
}

/** A colour the way another one is written: `#1e293b`, `hsl(217 33% 17%)`, or nothing but its numbers. `within` is the function that takes those. */
export function writtenLike(rgb: Rgb, like: string, within: string | null = null): string {
  const call = like.match(/^\s*([a-z]+)\(/i)?.[1] ?? null
  const isNumbers = !call && /^\s*-?[\d.]+(deg|%)?[\s,]/.test(like)
  const kind = (call ?? (isNumbers ? (within ?? (like.includes("%") ? "hsl" : "rgb")) : "")).toLowerCase().replace(/a$/, "")
  const numbers = numbersOf(kind, rgb, like)
  if (!numbers) return like === like.toUpperCase() && /[A-F]/.test(like) ? hexOf(rgb).toUpperCase() : hexOf(rgb)
  const seen = rgb[3] < 1 ? short(rgb[3], 2) : null
  const text = like.includes(",") ? [...numbers, ...(seen ? [seen] : [])].join(", ") : numbers.join(" ") + (seen ? ` / ${seen}` : "")
  return call ? `${call}(${text})` : text
}

const brightness = ([red, green, blue]: Rgb) => {
  const [r, g, b] = [red, green, blue].map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** How well one is read on the other: from 1, which is not at all, to 21. Words need 4.5. */
export function contrastOf(one: Rgb, other: Rgb): number {
  const [more, less] = [brightness(one), brightness(other)].sort((a, b) => b - a)
  return (more + 0.05) / (less + 0.05)
}
