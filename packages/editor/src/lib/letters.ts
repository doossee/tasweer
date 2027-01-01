// Icons of apps on React Native are often letters of a font. On the page each of them stands in a tag as words do, and nobody can read it.

/** What is tried in the place of an icon stands inside of it. */
export const DRAWN = "data-tasweer-drawn"
const own = (dom: Element) => [...dom.childNodes].filter((node) => !(node.nodeType === 1 && (node as Element).hasAttribute(DRAWN)))

/** Signs that no language has. Some fonts have a few of their icons in the place of ordinary ones. */
const [SIGN, KNOWN] = [/^\p{Co}$/u, /^"?(FontAwesome|fa-)/i]
/** Whether this is one. Words have such a class there, and what makes icons says right in the tag which font the letter is from. */
export function isLetter(dom: Element | null | undefined): boolean {
  const font = (dom as HTMLElement | null)?.style?.fontFamily
  if (!dom || !font || !/\bcss-text/.test(dom.getAttribute("class") ?? "")) return false
  const [only, ...more] = own(dom)
  if (only?.nodeType !== 3 || more.length) return false
  const sign = only.nodeValue!
  return SIGN.test(sign) || (KNOWN.test(font) && [...sign].length === 1)
}
/** Those that are somewhere in a block. */
export const lettersIn = (dom: Element) => [...dom.querySelectorAll('[class*="css-text"]')].filter(isLetter)
/** A text without them. */
export const readable = (text: string | null) => (text ?? "").replace(/\p{Co}/gu, "")
