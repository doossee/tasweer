// Tells the editor what a dispute is about: which block of the page it is, and what each side has made of it.
import { typeOf } from './assets.js'
import { placed } from './carry.js'
import { indentAt } from './layout.js'
import { holdersOf, unitsOf } from './outline.js'
import { pairs } from './pairs.js'

const SIDES = ['base', 'mine', 'theirs']
/** Nobody reads more than that to choose. */
const LONG = 6000

const listOf = (units) => (units ? [units].flat() : [])
/** Lines without the margin that all of them have. */
const bare = (text) => {
  const lines = text.replace(/\n$/, '').split('\n')
  const margin = Math.min(...lines.filter((line) => line.trim()).map((line) => line.match(/^\s*/)[0].length))
  return lines.map((line) => line.slice(margin)).join('\n').slice(0, LONG)
}
const codeOf = (text, units) =>
  listOf(units)
    .map(({ start, end }) => {
      const indent = indentAt(text, start)
      return text.slice(start, end).split('\n').map((line, i) => (i && line.startsWith(indent) ? line.slice(indent.length) : line)).join('\n')
    })
    .join('\n')
    .slice(0, LONG)

/** What a value says when it is written out, and nothing when the code makes it. */
function plainValue(node) {
  if (node === null) return true
  if (node.type === 'JSXExpressionContainer') return plainValue(node.expression)
  if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral'].includes(node.type)) return node.value
  return undefined
}

/** A block by its tag and its first words, for when it is not on the page. */
const blockOf = (unit) => {
  const inside = [...unitsOf(unit)]
  const element = inside.find((u) => u.kind === 'element')
  return element ? { tag: element.tag, text: inside.find((u) => u.kind === 'text')?.own ?? '' } : null
}

const nameOf = ({ kind, key }) => (['attribute', 'property'].includes(kind) ? key : null)
/** Names on the way to a property from the top of its file. */
const wayTo = (unit) => [unit, ...holdersOf(unit)].map(nameOf).filter((name) => name !== null).reverse()

/** One version of the thing: `said` in words or as a value, `blocks` that it is made of, or only its code. */
function version(d, side) {
  const text = d.texts[side]
  if (d.kind === 'lines') return { code: bare(d[side]) }
  const units = listOf(d[side])
  if (!units.length) return null
  const [unit] = units
  const said = unit.kind === 'text' ? unit.own : ['attribute', 'property'].includes(unit.kind) ? plainValue(unit.node.value) : undefined
  const blocks = units.map(blockOf).filter(Boolean)
  return { ...(said !== undefined && { said }), ...(['gone', 'added', 'tag', 'code'].includes(d.kind) && blocks.length && { blocks }), code: codeOf(text, d[side]) }
}

/**
 * @param {(import('./settle.js').Dispute & { file: string, texts: Record<'base' | 'mine' | 'theirs', string | null> })[]} disputes
 * @param {(file: string) => { live: object | null, words: ((way: string[]) => { key: string, locale: string } | null) | null }} at what the page has made of a file: its module with the drafts, and its phrases when it holds translations
 * @param {Map<string, { name: string | null, at: string }>} authors who has made the other version of a file
 * @param {(dispute: { file: string, side: string | null }) => boolean} isUnseen whether the page cannot show what is chosen
 */
export function plainDisputes(disputes, at, authors, isUnseen) {
  // In the order they stand in their files.
  const placeOf = (d) => d.line ?? [d.mine, d.theirs].flatMap(listOf)[0]?.start ?? 0
  const files = [...new Set(disputes.map((d) => d.file))]
  const sorted = disputes.toSorted((a, b) => files.indexOf(a.file) - files.indexOf(b.file) || placeOf(a) - placeOf(b))
  const seen = new Map()
  const pageOf = (file) => {
    if (!seen.has(file)) {
      const { live, words } = at(file)
      seen.set(file, { words, met: new Map(), ...(live ? placed(live) : { tree: null }) })
    }
    return seen.get(file)
  }
  /** The block on the page, or `near`, the closest one around it, while it is not there itself. */
  const placeOn = (d) => {
    const { tree, ids, met } = pageOf(d.file)
    const [unit] = [d.mine, d.base, d.theirs].flatMap(listOf)
    if (!tree || !unit?.rows) return {}
    const root = [...holdersOf(unit)].at(-1) ?? unit
    if (!met.has(root)) met.set(root, pairs(root, tree).to)
    const around = [unit, ...holdersOf(unit)].filter((u) => u.kind === 'element').map((u) => ids.get(met.get(root).get(u)?.start))
    const near = around.find(Boolean)
    return around[0] ? { id: around[0] } : near ? { near } : {}
  }
  return sorted.map((d) => {
    const [unit] = [d.mine, d.theirs, d.base].flatMap(listOf)
    const way = unit?.rows ? wayTo(unit) : []
    const phrase = way.length ? pageOf(d.file).words?.(way) : null
    const line = d.line ?? (unit?.rows && d.texts.mine !== null && listOf(d.mine).length ? d.texts.mine.slice(0, listOf(d.mine)[0].start).split('\n').length : null)
    return {
      key: d.key, kind: d.kind, file: d.file, side: d.side, line,
      ...(d.by && { by: d.by }),
      ...(isUnseen(d) && { unseen: true }),
      id: null,
      ...placeOn(d),
      ...(way.length > 0 && { way }),
      ...(d.kind === 'file' && typeOf(d.file) && { picture: true }),
      ...(phrase && { phrase }),
      ...(d.changes && { changes: d.changes }),
      ...Object.fromEntries(SIDES.map((side) => [side, d.kind === 'file' ? null : version(d, side)])),
      who: authors.get(d.file) ?? null,
    }
  })
}
