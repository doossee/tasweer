// Tells the editor what a dispute is about: which block of the page it is, and what each side has made of it.
import { typeOf } from './assets.js'
import { placed } from './carry.js'
import { iconOf } from './icons.js'
import { indentAt } from './layout.js'
import { wordsIn } from './lists.js'
import { holdersOf, unitsOf } from './outline.js'
import { pairs } from './pairs.js'
import { headingOver, isText, saidIn } from './prose.js'
import { CODE } from './renames.js'
import { moduleOf } from './settle.js'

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

/** The icon of a set that a version has in this place: its tag, or a value like `{ icon: Cart }`. */
function iconIn(d, side) {
  const [unit] = listOf(d[side])
  if (!unit || !['tag', 'value'].includes(d.kind) || !CODE.test(d.file)) return null
  const value = unit.node.value?.expression ?? unit.node.value
  const name = unit.tag ?? (value?.type === 'MemberExpression' ? `${value.object.name}.${value.property.name}` : value?.type === 'Identifier' ? value.name : null)
  const icon = name && iconOf(moduleOf(d.file, d.texts[side]), name)
  return icon && { source: icon.source, name: icon.name }
}

/** A block by its tag and its first words, for when it is not on the page. A thing of a list has only words, or a name in the code. */
const blockOf = (unit, say) => {
  const inside = [...unitsOf(unit)]
  const element = unit.kind === 'item' ? null : inside.find((u) => u.kind === 'element')
  if (!element && unit.kind !== 'item') return null
  const { said, ids } = wordsIn((element ?? unit).node)
  return { tag: element?.tag ?? '', text: said.map(say).find(Boolean) ?? inside.find((u) => u.kind === 'text')?.own ?? (element ? '' : (ids[0] ?? '')) }
}

/** What a thing of a list is called that this is a part of. */
const thingBy = (unit, say) => {
  const item = [...holdersOf(unit)].find((u) => u.kind === 'item')
  return (item && wordsIn(item.node).said.map(say).find(Boolean)) ?? null
}

const nameOf = ({ kind, key }) => (['attribute', 'property'].includes(kind) ? key : null)
/** Names on the way to a property from the top of its file. */
const wayTo = (unit) => [unit, ...holdersOf(unit)].map(nameOf).filter((name) => name !== null).reverse()

/** One version of the thing: `said` in words or as a value, `blocks` that it is made of, or only its code. */
function version(d, side, say) {
  const text = d.texts[side]
  if (typeof d.theirs === 'string') {
    if (d[side] === null) return null
    // Where only the marks of a long text are other ones, its words tell nothing.
    const isSaid = isText(d.file) && saidIn(d.mine) !== saidIn(d.theirs)
    return { ...(isSaid && { said: saidIn(d[side]).slice(0, LONG) }), code: bare(d[side]) }
  }
  const units = listOf(d[side])
  if (!units.length) return null
  if (d.kind === 'order') return { blocks: units.map((unit) => blockOf(unit, say) ?? { tag: '', text: say(unit.own) ?? codeOf(text, unit).slice(0, 40) }), code: '' }
  const [unit] = units
  const said = unit.kind === 'text' ? unit.own : ['attribute', 'property'].includes(unit.kind) ? plainValue(unit.node.value) : undefined
  const blocks = units.map((one) => blockOf(one, say)).filter(Boolean)
  const icon = iconIn(d, side)
  return { ...(said !== undefined && { said }), ...(['gone', 'added', 'tag', 'code'].includes(d.kind) && blocks.length && { blocks }), ...(icon && { icon }), code: codeOf(text, d[side]) }
}

/**
 * @param {(import('./settle.js').Dispute & { file: string, texts: Record<'base' | 'mine' | 'theirs', string | null> })[]} disputes
 * @param {(file: string) => { live: object | null, words: ((way: string[]) => { key: string, locale: string } | null) | null }} at what the page has made of a file: its module with the drafts, and its phrases when it holds translations
 * @param {Map<string, { name: string | null, at: string, title: string | null }>} authors who has made the other version, by the keys of the disputes
 * @param {(dispute: { file: string, side: string | null }) => boolean} isUnseen whether the page cannot show what is chosen
 * @param {(text: string) => string | null} say what a string of the code says to a person, if it says anything
 */
export function plainDisputes(disputes, at, authors, isUnseen, say) {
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
    const [first] = [d.mine, d.base, d.theirs].flatMap(listOf)
    if (!tree || !first?.rows) return {}
    // An order is that of a whole block.
    const unit = d.kind === 'order' ? first.row.holder : first
    const root = [...holdersOf(unit)].at(-1) ?? unit
    if (!met.has(root)) met.set(root, pairs(root, tree).to)
    const around = [unit, ...holdersOf(unit)].filter((u) => u.kind === 'element').map((u) => ids.get(met.get(root).get(u)?.start))
    const near = around.find(Boolean)
    return around[0] ? { id: around[0] } : near ? { near } : {}
  }
  return sorted.map((d) => {
    const [unit] = [d.mine, d.theirs, d.base].flatMap(listOf)
    const way = unit?.rows ? wayTo(unit) : []
    // It is called so while nobody has called it anything else.
    const thing = way.length ? thingBy([d.base, d.mine, d.theirs].flatMap(listOf)[0], say) : isText(d.file) && d.line ? headingOver(d.texts.mine, d.line) : null
    const phrase = way.length ? pageOf(d.file).words?.(way) : null
    const line = d.line ?? (unit?.rows && d.texts.mine !== null && listOf(d.mine).length ? d.texts.mine.slice(0, listOf(d.mine)[0].start).split('\n').length : null)
    return {
      key: d.key, kind: d.kind, file: d.file, side: d.side, line,
      ...(d.by && { by: d.by }),
      ...(isUnseen(d) && { unseen: true }),
      id: null,
      ...placeOn(d),
      ...(way.length > 0 && { way }),
      ...(thing && { thing }),
      ...(d.kind === 'file' && typeOf(d.file) && { picture: true }),
      ...(phrase && { phrase }),
      ...(d.changes && { changes: d.changes }),
      ...Object.fromEntries(SIDES.map((side) => [side, d.kind === 'file' ? null : version(d, side, say)])),
      who: authors.get(d.key) ?? null,
    }
  })
}
