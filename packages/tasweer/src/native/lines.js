// Lines of a component that give it something, where any other component may have the same ones: `const scheme = useColorScheme()`, and after that `const colors = Colors[scheme ?? 'light']`.
import { EditError } from '../errors.js'
import { homeOf, wayFrom } from '../homes.js'
import { unmarked } from '../ids.js'
import { indentAt } from '../layout.js'
import { namesOf, references, topNames } from '../names.js'
import { children } from '../nodes.js'

/** What makes a line something else in another component, or does something there. */
const OWN = /^(Function|JSX|Await|Yield|Assignment|Update|This|New|TaggedTemplate|BlockStatement)/
const isOwn = (node) => OWN.test(node.type) || [...children(node)].some(isOwn)
const [LONG, DEEP] = [200, 4]

/** @typedef {{ name: string, line: string }} Line */

/** Where a component makes a name: the line, and the part of it that is about this name. */
function madeIn(home, name) {
  for (const line of home?.type === 'BlockStatement' ? home.body : []) {
    const made = line.type === 'VariableDeclaration' && line.kind === 'const' ? line.declarations.find(({ id }) => namesOf(id).has(name)) : null
    if (made) return { line, made }
  }
  return null
}
/** The same the way another component would write it: `const { colors } = useTheme()`. */
function wordsOf(code, { id, init }, name) {
  const key = id.type === 'Identifier' ? '' : id.type === 'ObjectPattern' ? id.properties.find((p) => p.value?.name === name && !p.computed)?.key.name : null
  return init && typeof key === 'string' ? `const ${key ? `{ ${key === name ? name : `${key}: ${name}`} }` : name} = ${unmarked(code.slice(init.start, init.end)).replace(/\s+/g, ' ')}` : null
}

/**
 * The lines that a name of a component needs, those first that others go by. Null where some of it is there for this component alone.
 * @param {{ ast: object, code: string }} source
 * @param {object} home the body of the component
 * @returns {{ lines: Line[], asks: string[] } | null} `asks` are the names of the whole file in them
 */
export function linesFor(source, home, name, deep = 0) {
  const { made } = madeIn(home, name) ?? {}
  const line = made?.init && !isOwn(made.init) ? wordsOf(source.code, made, name) : null
  if (!line || line.length > LONG || deep > DEEP) return null
  const way = wayFrom(source.ast.program, made.init)
  const [lines, asks] = [new Map(), new Set()]
  for (const { name: other } of references(made.init)) {
    const its = homeOf(way, other)
    if (!its) {
      if (topNames(source.ast).has(other)) asks.add(other)
      continue
    }
    const more = its === home ? linesFor(source, home, other, deep + 1) : null
    if (!more) return null
    for (const one of more.lines) lines.set(one.name, one)
    for (const one of more.asks) asks.add(one)
  }
  return { lines: [...lines.values(), { name, line }], asks: [...asks] }
}

/** Whether a component has such a line. Null where its name is something else there. */
export function hasLine({ code }, home, { name, line }) {
  const { made } = madeIn(home, name) ?? {}
  return made ? (wordsOf(code, made, name) === line ? true : null) : false
}

/**
 * Gives a component those of the lines that it does not have yet: behind the ones that they go by, or before all that it does itself.
 * @param {string} into the block that it starts with
 * @param {Line[]} lines
 */
export function addLines(s, mod, into, lines) {
  const { body } = mod.components.get(mod.elements.get(into)?.owner)?.fn ?? {}
  if (body?.type !== 'BlockStatement') throw new EditError('Этот блок в коде уже другой.')
  const there = lines.map((line) => hasLine(mod, body, line))
  const strange = lines.find((_, i) => there[i] === null)
  if (strange) throw new EditError(`Здесь именем ${strange.name} названо другое, и блок показал бы не то.`)
  const missing = lines.filter((_, i) => !there[i])
  // What is told to those that build the app, `'use no memo'`, stays above all.
  const last = Math.max(body.directives.at(-1)?.end ?? body.start + 1, ...lines.flatMap(({ name }, i) => (there[i] ? [madeIn(body, name).line.end] : [])))
  const [first] = body.body
  const isOneLine = first && !mod.code.slice(body.start, first.start).includes('\n')
  const indent = first ? indentAt(mod.code, first.start) : `${indentAt(mod.code, body.start)}  `
  const end = /;\s*$/m.test(mod.code) ? ';' : ''
  if (missing.length) s.appendLeft(last, missing.map(({ line }) => (isOneLine ? ` ${line};` : `\n${indent}${line}${end}`)).join(''))
}
