// The code of Astro and of React is given what leaves marks around the components on a page. What does that is in `drawn.js`.
import MagicString from 'magic-string'

/** What leaves the marks, and the same for the components of React. */
export const [DRAWN, BORDERED] = ['virtual:tasweer-drawn', 'virtual:tasweer-bordered']
export const borderedModule = `import * as given from 'react'\nimport { bordered } from '${DRAWN}'\nexport const tsvBordered = bordered(given.default ?? given)\n`

/** What the compiler of Astro takes from its own code: `import { …, renderComponent as $$renderComponent, … } from "astro/…"`. */
const TAKEN = /import\s*\{[^{}]*?\b(renderComponent as \$\$renderComponent)\b[^{}]*\}\s*from\s*(?:"[^"\n]*"|'[^'\n]*');?/

/** Has all components that a compiled file of Astro shows leave their marks. */
export function leaveMarks(code) {
  const found = code.match(TAKEN)
  if (!found) return null
  const s = new MagicString(code)
  const at = found.index + found[0].indexOf(found[1])
  s.update(at, at + found[1].length, 'renderComponent as $$tsvComponent, render as $$tsvRender')
  s.appendLeft(found.index + found[0].length, `\nimport { marked as $$tsvMarked } from "${DRAWN}";\nconst $$renderComponent = $$tsvMarked($$tsvComponent, $$tsvRender);`)
  return s
}

/** The same for the components that stand in those of React, in a module that a page is made with on the server. */
export function leaveBorders(s, { ast, components }) {
  const own = new Set(ast.program.body.flatMap((line) => [line, line.declaration]))
  const all = [...components.values()]
  // A function has its name from the beginning, so whoever takes it later takes the one with the borders.
  const named = all.filter(({ fn }) => fn.type === 'FunctionDeclaration' && own.has(fn))
  for (const { fn } of all) if (/^(Arrow)?FunctionExpression$/.test(fn.type)) s.appendRight(fn.start, 'tsvBordered(').appendLeft(fn.end, ')')
  if (all.length) s.prepend(`import { tsvBordered } from '${BORDERED}';${named.map(({ name }) => `${name} = tsvBordered(${name});`).join('')}`)
}
