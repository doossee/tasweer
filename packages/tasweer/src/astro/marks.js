// The tag of a component is not on the page, and Astro tells nothing of what it has drawn. So two comments are left around that, with the id of the tag.
import MagicString from 'magic-string'

export const MARKS = 'virtual:tasweer-marks'
/** What the compiler of Astro takes from its own code: `import { …, renderComponent as $$renderComponent, … } from "astro/…"`. */
const TAKEN = /import\s*\{[^{}]*?\b(renderComponent as \$\$renderComponent)\b[^{}]*\}\s*from\s*(?:"[^"\n]*"|'[^'\n]*');?/

/** Has all components that a compiled file of Astro shows leave their marks. */
export function leaveMarks(code) {
  const found = code.match(TAKEN)
  if (!found) return null
  const s = new MagicString(code)
  const at = found.index + found[0].indexOf(found[1])
  s.overwrite(at, at + found[1].length, `renderComponent as $$tsvComponent, render as $$tsvRender`.replaceAll('$$', () => '$$'))
  s.appendLeft(found.index + found[0].length, `\nimport { marked as $$tsvMarked } from "${MARKS}";\nconst $$renderComponent = $$tsvMarked($$tsvComponent, $$tsvRender);`)
  return s
}

/** Runs where the pages are made, so it may use nothing from this file. */
const marked = (its, render) => (result, name, Component, props, slots) => {
  const id = props?.['data-tsv']
  // `const Tag = 'h2'` is an element of the page, and has its id as any other.
  if (typeof id !== 'string' || typeof Component === 'string') return its(result, name, Component, props, slots)
  const { 'data-tsv': _, ...given } = props
  return render([`<!--tsv:${encodeURIComponent(id)} ${name}-->`, '<!--/tsv-->'], its(result, name, Component, given, slots))
}
export const marksModule = `export const marked = ${marked}`
