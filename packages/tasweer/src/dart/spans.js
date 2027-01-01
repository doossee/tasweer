// A text may be made of several pieces, each with words and a look of its own: `Text.rich(TextSpan(text: 'Нет аккаунта? ', children: [TextSpan(text: 'Войти', style: …)]))`. None of them is a
// widget, and a person sees and picks them all the same. The outermost one is the text itself, where the code writes it right there: then it has no place of its own.
import { OF_FLUTTER } from './libraries.js'
import { standing } from './standing.js'
import { bare, placesOf } from './values.js'

/** Whether a class is the one that Flutter has for a piece of a text. A package may have another by this name. */
export const isSpan = (thing) => thing?.name === 'TextSpan' && OF_FLUTTER.test(thing.unit.path)
/** Widgets that show a text, and are told its pieces. */
const TEXT = /^(Text|SelectableText|AutoSizeText|RichText)$/
/** What they want to be told for that. */
const WANTED = /^(Inline|Text)Span$/

/** Whether an element is a piece of a text. */
export const isPiece = ({ thing }) => isSpan(thing)
/** The text that a piece belongs to, or null where only the code knows that. */
export function textAround(element) {
  let at = standing(element)
  while (at && isPiece(at)) at = standing(at.holds)
  return at ?? null
}

/**
 * The outermost piece of a text, where it is written right there.
 * @param {{ thing: import('./libraries.js').Thing, told: import('./libraries.js').Told[], node: object }} text
 * @param {(call: object) => object | null} spanOf
 * @returns {{ arg: object, call: object, spot: string | number } | null} `spot` is the name that the text is told it by, or its place
 */
export function outerSpan({ thing, told, node }, spanOf) {
  if (!TEXT.test(thing.name)) return null
  const places = placesOf(node)
  for (const [i, about] of [...told.filter((t) => !t.named), ...told.filter((t) => t.named)].entries()) {
    if (!WANTED.test(about.kind?.name ?? '')) continue
    const arg = about.named ? node.args.list.find(({ name }) => name === about.name) : places[i]
    const call = bare(arg?.value)
    if (call?.type === 'Call' && spanOf(call)) return { arg, call, spot: about.named ? about.name : i }
  }
  return null
}
