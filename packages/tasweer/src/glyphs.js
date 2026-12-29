// An icon of a Flutter app is a letter of a font that has nothing else. The editor draws it with the same font, and has that under a name of its own:
// what an app calls its fonts is not to get in the way of those of the editor.

/** @typedef {{ code: number, family: string }} Letter */

/** @param {string} family as Flutter names it: `packages/lucide_icons/Lucide` */
export const fontOf = (family) => `tasweer ${family.replace(/["'<>&\\]/g, '')}`

/** How the page says which letter an icon is: `59470 MaterialIcons`. @param {Letter} letter */
export const letterOf = ({ code, family }) => `${code} ${family}`
/** @param {string | null | undefined} said @returns {Letter | null} */
export function letterIn(said) {
  const [, code, family] = said?.match(/^(\d+) (.+)$/) ?? []
  return code ? { code: Number(code), family } : null
}

/** So large is the drawing in its own measure. */
const SIDE = 24
const written = ({ code, family }, more = '') => `<text x="${SIDE / 2}" y="${SIDE / 2}" font-size="${SIDE}" text-anchor="middle" dominant-baseline="central" font-family="'${fontOf(family)}'"${more}>&#${code};</text>`
/**
 * The markup of an icon, in the colour of the words around it.
 * @param {Letter & { under?: Letter }} icon `under` is painted below it, and only faintly
 * @param {number} [size]
 */
export function drawnAs({ under, ...letter }, size = SIDE) {
  const said = letterOf(letter).replace(/["'<>&]/g, '')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${SIDE} ${SIDE}" fill="currentColor" overflow="visible" data-glyph="${said}">${under ? written(under, ' opacity="0.2"') : ''}${written(letter)}</svg>`
}
