// What a project calls its sizes: `Spacing.four`. Where the code has one of them, another size of the same kind is written by its name too.
import { called } from '../looks.js'
import { bare, thawed } from '../nodes.js'
import { placesIn } from './places.js'
import { aboutOf } from './styles.js'

/** Things whose sizes are of one kind. */
const KINDS = [[/^(padding|margin)|gap$|^(top|right|bottom|left)$/, 'room'], [/radius$/, 'corner'], [/^font-size$/, 'letter'], [/^line-height$/, 'line'], [/^letter-spacing$/, 'between'], [/width$|height$/, 'size']]
const kindOf = (line = '') => KINDS.find(([test]) => test.test(line))?.[1] ?? null
const WORD = /^[A-Za-z_$][\w$]*$/
/** What a name says itself of what it is a size of: `h3`, `radius`, `bodyLineHeight`. */
const SAYS = [[/line/i, 'line'], [/radi(us|i)|corner|round/i, 'corner'], [/^\W*h[1-6]\b|font|text|title|heading|body|caption|label|letter/i, 'letter'], [/pad|margin|gap|spac|gutter|inset/i, 'room'], [/width|height|icon|avatar|button|input|screen/i, 'size']]
const saidBy = (name) => SAYS.find(([test]) => test.test(name))?.[1] ?? null

/** What a size is one of: `Spacing` for `Spacing.four`. Null for anything else. */
function baseOf(value) {
  const e = bare(value)
  return e.type === 'MemberExpression' && (!e.computed || /^(Numeric|String)Literal$/.test(e.property.type)) ? bare(e.object) : null
}
const sizeIn = (node) => { const e = bare(node); const own = e.type === 'UnaryExpression' && e.operator === '-' ? bare(e.argument) : e; return own.type === 'NumericLiteral' ? (own === e ? 1 : -1) * own.value : null }

/** The object that a name or a part of it stands for, in whatever file that is. */
async function objectAt(project, mod, node) {
  const e = bare(node)
  if (e.type === 'MemberExpression') {
    const found = await objectAt(project, mod, e.object)
    const name = e.computed ? e.property.value : e.property.name
    const line = found?.properties?.findLast((p) => p.type === 'ObjectProperty' && !p.computed && (p.key.name ?? p.key.value) === name)
    return line ? thawed(line.value) : null
  }
  if (e.type !== 'Identifier') return null
  const own = called(e.name, { code: mod.code, way: [mod.ast.program] })
  if (own) return thawed(own.node)
  const from = mod.imports.find(({ local }) => local === e.name)
  const file = from && (await project.resolveFile(from.source, mod.file))
  if (!file) return null
  const mods = { get: (one) => (project.isModule(one) && project.exists(one) ? project.readOrNull(one) : null) ?? undefined, has: (one) => project.isModule(one) && project.exists(one) }
  const key = await project.exported(file, from.imported, mods, true)
  if (!key) return null
  const [home, name] = [key.slice(0, key.indexOf('#')), key.slice(key.indexOf('#') + 1)]
  const ast = project.treeOf(home, mods)
  const there = ast && called(name, { code: '', way: [exportsOf(ast.program)] })
  return there ? thawed(there.node) : null
}
/** A file with what it gives away among its own lines. */
const exportsOf = (program) => ({ type: 'Program', body: program.body.map((line) => (line.type === 'ExportNamedDeclaration' && line.declaration) || line) })

/** The sizes of an object or a list, each as the code would write it. */
function sizesIn(object, base) {
  if (object?.type === 'ArrayExpression') return object.elements.flatMap((one, i) => { const size = one && sizeIn(one); return size === null || !one ? [] : [[`${base}[${i}]`, size]] })
  if (object?.type !== 'ObjectExpression') return []
  return object.properties.flatMap((p) => {
    const size = p.type === 'ObjectProperty' && !p.computed ? sizeIn(p.value) : null
    if (size === null) return []
    const name = p.key.name ?? p.key.value
    return [[typeof name === 'string' && WORD.test(name) ? `${base}.${name}` : `${base}[${typeof name === 'string' ? `'${name}'` : name}]`, size]]
  })
}

/**
 * What the project calls the sizes that could stand in a style for some lines. None where it writes them as numbers.
 * @param {import('@babel/types').ObjectExpression | null} node the style, or null for a new one
 * @param {string[]} lines
 * @returns {Promise<[string, number][]>}
 */
export async function sizesAt(project, mod, node, lines) {
  const kinds = new Set(lines.map(kindOf).filter(Boolean))
  if (!kinds.size) return []
  const bases = (object, isMeant) => object.properties.flatMap((p) => {
    const about = p.type === 'ObjectProperty' && !p.computed ? aboutOf(p.key.name ?? p.key.value).lines : []
    const base = about.some(isMeant) ? baseOf(p.value) : null
    return base ? [{ base, text: mod.code.slice(base.start, base.end), whole: mod.code.slice(base.start, bare(p.value).end) }] : about.some(isMeant) && sizeIn(p.value) ? [null] : []
  })
  const ofKind = (line) => kinds.has(kindOf(line))
  const own = node ? bases(node, (line) => lines.includes(line)) : []
  const around = [...placesIn(mod).places.values()].flatMap((place) => (place.node ? bases(place.node, ofKind) : []))
  /** One that says it now goes first. Otherwise it is what the file does most of the time. */
  const named = own.filter(Boolean)[0] ?? (own.length ? null : mostOf(around))
  if (!named) return []
  const all = sizesIn(await objectAt(project, mod, named.base), named.text)
  // One object may have sizes of everything in it. That two of them are equal by chance makes the letters of a heading no room around a card.
  const nameOf = ([text]) => text.slice(named.text.length)
  const used = new Set([...own, ...around].flatMap((one) => one?.whole ?? []))
  return all.some((one) => saidBy(nameOf(one))) ? all.filter((one) => used.has(one[0]) || kinds.has(saidBy(nameOf(one)))) : all
}
function mostOf(all) {
  const counts = new Map()
  for (const one of all) counts.set(one?.text ?? null, { one, n: (counts.get(one?.text ?? null)?.n ?? 0) + 1 })
  return [...counts.values()].toSorted((a, b) => b.n - a.n)[0]?.one ?? null
}
