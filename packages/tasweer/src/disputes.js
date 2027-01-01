// Tells the editor what a dispute is about: which block of the page it is, and what each side has made of it.
import { typeOf } from './assets.js'
import { placed } from './carry.js'
import { picturesIn } from './dart/icons.js'
import { isDart } from './dart/module.js'
import { wordsOf } from './dart/outline.js'
import { iconIn, iconOf } from './icons.js'
import { indentAt } from './layout.js'
import { wordsIn } from './lists.js'
import { holdersOf, outline, unitsOf } from './outline.js'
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

/** The icon that a version of Dart has in this place, where all versions have one and differ in nothing else. */
function pictureIn(d, side) {
  const all = SIDES.filter((one) => d[one]).map((one) => {
    const text = d.texts[one]
    const [{ start, end }] = listOf(d[one])
    const [icon, ...others] = picturesIn(outline(d.file, text).mod).filter((place) => place.source && place.start >= start && place.end <= end)
    return { one, icon, rest: icon && !others.length ? text.slice(start, icon.start) + text.slice(icon.end, end) : null }
  })
  const { icon } = all.find(({ one }) => one === side)
  return icon && all.every(({ rest }) => rest !== null && rest === all[0].rest) ? { source: icon.source, name: icon.was } : null
}
/** The icon of a set that a version has in this place: its tag, or a value like `{ icon: Cart }`. */
function iconAt(d, side) {
  if (isDart(d.file)) return ['value', 'code'].includes(d.kind) && listOf(d[side]).length ? pictureIn(d, side) : null
  const [unit] = listOf(d[side])
  if (!unit || !['tag', 'value'].includes(d.kind) || !CODE.test(d.file)) return null
  const value = unit.node.value?.expression ?? unit.node.value
  const name = unit.tag ?? (value?.type === 'MemberExpression' ? `${value.object.name}.${value.property.name}` : value?.type === 'Identifier' ? value.name : null)
  const mod = name && moduleOf(d.file, d.texts[side])
  const icon = mod && (unit.tag ? iconIn(mod, unit) : iconOf(mod, name))
  return icon?.name ? { source: icon.source, name: icon.name } : null
}

/** What a piece of a version says, and by which names only the code knows it. */
const wordsAt = ({ file, texts }, side, unit) => (isDart(file) ? { said: wordsOf(unit, texts[side]), ids: unit.key ? [unit.key.replace(/^\w+=/, '')] : [] } : wordsIn(unit.node))
/** A thing of a list, and not a block that is there only sometimes: `if (isNew) Badge()`. */
const isThing = ({ kind, isShell }) => kind === 'item' && !isShell

/** A block by its tag and its first words, for when it is not on the page. A thing of a list has only words, or a name in the code. */
const blockOf = (d, side, unit, say) => {
  const inside = [...unitsOf(unit)]
  const element = isThing(unit) || unit.isRaw ? null : inside.find((u) => u.kind === 'element')
  if (!element && unit.kind !== 'item') return null
  const { said, ids } = wordsAt(d, side, element ?? unit)
  const written = inside.find((u) => u.kind === 'text')?.own ?? inside.find((u) => u.isWords && u.said)?.said
  return {
    tag: element?.tag ?? '', text: said.map(say).find(Boolean) ?? written ?? (element ? '' : (ids[0] ?? '')),
    // Some widgets go by another name when there is nothing in them.
    ...(element && isDart(d.file) && { hasElements: inside.some((u) => u.kind === 'element' && u !== element) }),
  }
}

/** What a thing of a list is called that this is a part of. */
const thingBy = (d, say) => {
  for (const side of SIDES) {
    const [unit] = listOf(d[side])
    if (!unit) continue
    const item = [...holdersOf(unit)].find(isThing)
    return (item && wordsAt(d, side, item).said.map(say).find(Boolean)) ?? null
  }
}

/** The name of a property. In Dart some go only by their places, and `children` says nothing about what is in them. */
const nameOf = ({ kind, key, isNameless, isContent }) => (['attribute', 'property'].includes(kind) && !isNameless && !isContent ? key : null)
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
  if (d.kind === 'order') return { blocks: units.map((unit) => blockOf(d, side, unit, say) ?? { tag: '', text: say(unit.own) ?? codeOf(text, unit).slice(0, 40) }), code: '' }
  const [unit] = units
  const said = unit.kind === 'text' ? unit.own : ['attribute', 'property'].includes(unit.kind) ? (isDart(d.file) ? unit.said : plainValue(unit.node.value)) : undefined
  const blocks = units.map((one) => blockOf(d, side, one, say)).filter(Boolean)
  const icon = iconAt(d, side)
  return { ...(said !== undefined && { said }), ...(['gone', 'added', 'tag', 'code'].includes(d.kind) && blocks.length && { blocks }), ...(icon && { icon }), code: codeOf(text, d.kind === 'class' && isDart(d.file) ? lookIn(d, side) : d[side]) }
}

/** What a widget is told about its look, where the versions differ in it: all of the widget would say too much. */
function lookIn(d, side) {
  const toldTo = (unit) => unit.rows[0].units.filter((arg) => !arg.isContent)
  const all = SIDES.flatMap((one) => (d[one] ? [toldTo(d[one])] : []))
  return toldTo(d[side]).filter((arg) => !all.every((args) => args.some((one) => one.key === arg.key && one.sum === arg.sum)))
}

/**
 * @param {(import('./settle.js').Dispute & { file: string, texts: Record<'base' | 'mine' | 'theirs', string | null> })[]} disputes
 * @param {(file: string) => { live: object | null, words: ((way: string[]) => { key: string, locale: string } | null) | null }} at what the page has made of a file: its module with the drafts, and its phrases when it holds translations
 * @param {Map<string, { name: string | null, at: string, title: string | null }>} authors who has made the other version, by the keys of the disputes
 * @param {(dispute: { file: string, side: string | null }) => boolean} isUnseen whether the page cannot show what is chosen
 * @param {(text: string) => string | null} say what a string of the code says to a person, if it says anything
 */
export function plainDisputes(disputes, at, authors, isUnseen, say) {
  // In the order they stand in their files. Lines stand among the rest where styles are a part of a component.
  const placeOf = (d) => (d.line ? (d.texts.mine ?? '').split('\n').slice(0, d.line - 1).join('\n').length : ([d.mine, d.theirs].flatMap(listOf)[0]?.start ?? 0))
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
    const thing = way.length ? thingBy(d, say) : isText(d.file) && d.line ? headingOver(d.texts.mine, d.line) : null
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
