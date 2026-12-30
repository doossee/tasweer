// What the code puts into a phrase: `{{name}}` and `{name}`, `{}` for the next one, `%s` and `%1$d`, or `@name`.

const SLOT = /(\{\{?[^}]*\}\}?|%(?:\d+\$)?[-+0]?\d*(?:\.\d+)?[sdif]\b|(?<![\w.@])@[a-zA-Z]\w*)/

/**
 * A phrase in pieces: words at the even places, and between them what the code puts in. `@name` may also be somebody's address in the net, and only the page can tell.
 * @param {string} phrase
 * @returns {string[]}
 */
export const piecesOf = (phrase) => phrase.split(SLOT)
/** What the code puts into a phrase, as it is written there. */
export const slotsOf = (phrase) => piecesOf(phrase).filter((_, i) => i % 2)
/** The same for all phrases that say the same around that: `Привет, @name` and `Привет, %s` look alike on a page. */
export const shapeOf = (phrase) => piecesOf(phrase).map((piece, i) => (i % 2 ? '{}' : piece)).join('')
/** Whether there are words enough between those to know a phrase by, when it comes in `pieces`. */
export const isTelling = (pieces) => pieces.filter((_, i) => i % 2 === 0).join('').trim().length > 2
