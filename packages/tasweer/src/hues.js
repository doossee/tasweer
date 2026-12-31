// Colours by the numbers behind them: whether two are the same, and what a new one is called in a palette.

/** `#1a2`, `#11aa22` and the same with what shines through, as four numbers from 0 to 255. Null for any other text. */
export function numbersOf(hex) {
  const [, digits] = hex.match(/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i) ?? []
  if (!digits) return null
  const pairs = digits.length < 6 ? [...digits].map((d) => d + d) : digits.match(/../g)
  return [...pairs, 'ff'].slice(0, 4).map((pair) => Number.parseInt(pair, 16))
}

/** Attributes that are a colour, and those that hold settings with a colour among them: `tick={{ fill: '#999' }}`. */
export const isPaint = (name) => /^(fill|stroke|color|background|bg)$|[cC]olor$/.test(name)
export const holdsPaint = (name) => /^(style|tick|tickLine|axisLine|cursor|label|labelLine|dot|activeDot|activeBar|\w+Style)$/.test(name)

export const sameColor = (a, b) => a === b || (String(numbersOf(a)) === String(numbersOf(b)) && numbersOf(a) !== null)

/**
 * Lightness from 0 to 1, how strong it is, and its hue in degrees, all as the eye sees them (OKLCH).
 * @param {number[]} rgb from 0 to 255
 */
export function seenAs([r, g, b]) {
  const [R, G, B] = [r, g, b].map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
  const [l, m, s] = [
    [0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005],
  ].map(([x, y, z]) => Math.cbrt(x * R + y * G + z * B))
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, strong: Math.hypot(a, c), hue: ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360 }
}

/** The hues of Tailwind's palette: where they stand on the circle, how light the middle step of each one is, and the darkest one of the greys. */
const HUES = {
  red: [23, 0.64], orange: [48, 0.7], amber: [70, 0.77], yellow: [88, 0.8], lime: [128, 0.77], green: [149, 0.72], emerald: [163, 0.7], teal: [182, 0.7], cyan: [212, 0.71],
  sky: [236, 0.68], blue: [260, 0.62], indigo: [277, 0.59], violet: [292, 0.61], purple: [304, 0.63], fuchsia: [322, 0.67], pink: [355, 0.66], rose: [11, 0.65], gray: [0, 0.55, 0.13],
}
/** The others begin and end with the same light, and their steps stand as far from the middle one as this. */
const [LIGHTEST, DARKEST] = [0.975, 0.27]
const STEPS = { 50: 0, 100: 0.1, 200: 0.25, 300: 0.47, 400: 0.74, 500: 1, 600: 0.8, 700: 0.6, 800: 0.42, 900: 0.28, 950: 0 }
const nearest = (names, far) => names.reduce((best, one) => (far(one) < far(best) ? one : best))

/** A name for a colour among the others of its palette, in the way that those are called: `blue-600`, or `blue600`. */
export function nameFor(hex, taken) {
  const { light, strong, hue } = seenAs(numbersOf(hex))
  const around = (name) => Math.min(Math.abs(HUES[name][0] - hue), 360 - Math.abs(HUES[name][0] - hue))
  // The lightest and the darkest of a hue have little of it.
  const kind = strong < (light > 0.85 ? 0.015 : 0.045) ? 'gray' : nearest(Object.keys(HUES).filter((name) => name !== 'gray'), around)
  const [, middle, darkest = DARKEST] = HUES[kind]
  const lightOf = (step) => (step > 500 ? darkest + (middle - darkest) * STEPS[step] : LIGHTEST - (LIGHTEST - middle) * STEPS[step])
  let step = nearest(Object.keys(STEPS).map(Number), (one) => Math.abs(lightOf(one) - light))
  const gap = taken.some((name) => /^[a-z]+\d{2,3}$/i.test(name)) ? '' : '-'
  while (taken.includes(`${kind}${gap}${step}`)) step += 10
  return `${kind}${gap}${step}`
}
