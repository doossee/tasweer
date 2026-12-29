// Phrases that have their forms inside, the way ICU writes them: `{count, plural, one{{count} товар} other{{count} товаров}}`.

/**
 * @typedef {{ name: string, start: number, end: number, kind?: string, ways?: { when: string, start: number, end: number, parts: (string | Slot)[] }[] }} Slot a part that the code puts in. `ways` are what is said by its value, and `start` and `end` of one are those of its words
 */

/**
 * What a phrase is made of.
 * @returns {(string | Slot)[] | null} null for one that cannot be read
 */
export function messageOf(text) {
  let at = 0
  const eat = (pattern) => {
    pattern.lastIndex = at
    const found = pattern.exec(text)
    if (found) at = pattern.lastIndex
    return found?.[0].trim() || null
  }
  const fail = () => {
    throw new SyntaxError('ICU')
  }
  const message = (isInside) => {
    const parts = []
    while (at < text.length && !(isInside && text[at] === '}')) {
      const words = /[^{}]+/y
      words.lastIndex = at
      const [said] = words.exec(text) ?? []
      if (said) [at] = [words.lastIndex, parts.push(said)]
      else if (text[at] === '{') parts.push(slot())
      else fail()
    }
    return parts
  }
  const slot = () => {
    const start = at++
    const name = eat(/\s*\w+\s*/y) ?? fail()
    const found = { name, start }
    if (eat(/,/y)) {
      found.kind = eat(/\s*\w+\s*/y) ?? fail()
      if (/^(plural|select|selectordinal)$/.test(found.kind)) {
        found.ways = []
        eat(/,/y) ?? fail()
        for (let when; (when = eat(/\s*(?:=\d+|\w+)\s*(?=\{)/y)); eat(/\s+/y)) {
          const from = ++at
          const parts = message(true)
          if (text[at] !== '}') fail()
          found.ways.push({ when, start: from, end: at++, parts })
        }
      } else eat(/[^{}]*/y)
    }
    if (text[at++] !== '}') fail()
    return { ...found, end: at }
  }
  try {
    return message(false)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return null
  }
}

/** The names of all that the code puts into a phrase. */
export const slotsOf = (text) => {
  const visit = (parts) => parts.flatMap((part) => (typeof part === 'string' ? [] : [part.name, ...(part.ways ?? []).flatMap((way) => visit(way.parts))]))
  return [...new Set(visit(messageOf(text) ?? []))]
}

const FORMS = { '=0': 'zero', '=1': 'one', '=2': 'two' }
const formOf = ({ when }) => FORMS[when] ?? when
/**
 * What a phrase says with one number and with many, or null for one that says the same with any.
 * @returns {{ form: string, value: string }[] | null}
 */
export function formsIn(text) {
  const found = pluralOf(text)
  return found && found.ways.map((way) => ({ form: formOf(way), value: text.slice(0, found.start) + text.slice(way.start, way.end) + text.slice(found.end) }))
}
function pluralOf(text) {
  if (!/,\s*plural\s*,/.test(text)) return null
  const all = messageOf(text)?.filter((part) => part.ways) ?? []
  const [one] = all
  const isPlain = all.length === 1 && one.kind === 'plural' && one.ways.every((way) => /^(zero|one|two|few|many|other)$/.test(formOf(way)))
  // `=1` and `one` may both be there, and then they are two forms with one name.
  return isPlain && new Set(one.ways.map(formOf)).size === one.ways.length ? one : null
}
/** The same phrase with other words in one of its forms, or null for one without forms. */
export function withForm(text, form, value) {
  const found = pluralOf(text)
  if (!found) return null
  const own = found.ways.find((way) => formOf(way) === form)
  if (!own) {
    // What goes for all other numbers stands last.
    const last = found.ways.find(({ when }) => when === 'other')
    const at = last ? text.lastIndexOf('other', last.start) : found.end - 1
    return `${text.slice(0, at)}${last ? '' : ' '}${form}{${bareIn(text, found, value) ?? value}}${last ? ' ' : ''}${text.slice(at)}`
  }
  const inner = bareIn(text, found, value)
  if (inner !== null) return text.slice(0, own.start) + inner + text.slice(own.end)
  const [before, after] = [text.slice(0, found.start), text.slice(found.end)]
  // Other words around the forms are those of this one only, so each of them gets its own.
  const ways = found.ways.map((way) => `${way.when}{${way === own ? value : before + text.slice(way.start, way.end) + after}}`)
  return `${text.slice(found.start, found.ways[0].start).replace(/\s*(=\d+|\w+)\s*\{$/, '')} ${ways.join(' ')}}`
}
/** Words without those that stand around all forms, or null when they are others there. */
function bareIn(text, { start, end }, value) {
  const [before, after] = [text.slice(0, start), text.slice(end)]
  return value.length >= before.length + after.length && value.startsWith(before) && value.endsWith(after) ? value.slice(before.length, value.length - after.length) : null
}
/** The first form of a new phrase. `like` is the one that it is a copy of. */
export const firstForm = (like, form, value) => `{${pluralOf(like ?? '')?.name ?? slotsOf(value)[0] ?? 'count'}, plural, ${form}{${value}}}`
