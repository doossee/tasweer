// A block the way the page shows it now. Such a copy of it can stand where nobody knows its data: what it says and how it looks is written right into its code.
import { EditError } from './errors.js'
import { askedOfThis } from './homes.js'
import { quoteOf } from './imports.js'
import { indentAt, step } from './layout.js'
import { freeNames } from './names.js'
import { parseModule, tagName } from './parse.js'
import { homeIn } from './reach.js'
import { relativeImport } from './renames.js'

/**
 * What the page tells of a value: plain ones are themselves, `act` is a function, `read` one that only takes something out of a thing, and nothing can be said of `other`.
 * @typedef {string | number | boolean | null | Told[] | { is: 'thing', of: Record<string, Told> } | { is: 'date' | 'file' | 'words', of: string } | { is: 'read', of: string, isWords?: boolean } | { is: 'act' | 'other' } | Seen} Told
 */
/**
 * An element as it is drawn. `kids` is what stands between its tags: a list when the code has several things there. `id` is null for a fragment.
 * @typedef {{ is: 'block', id: string | null, told: Record<string, Told>, kids?: Told }} Seen
 */

export const LACKS = 'Этот блок показывает данные, которых здесь нет.'
/** Code that is longer is no block any more but a list of data. */
const LONG = 12000
/** A value that is wider goes on in the next lines. */
const WIDE = 88

const refuse = () => {
  throw new EditError(LACKS)
}
const isAct = (name) => /^(on|set|handle)[A-Z]/.test(name)
const isPlainName = (name) => /^[A-Za-z_$][\w$]*$/.test(name)
/** What React counts among the children: neither notes nor the breaks of lines between tags. */
const counts = (child) => (child.type === 'JSXText' ? child.value.trim() !== '' || !/^$|\n/.test(child.value) : child.expression?.type !== 'JSXEmptyExpression')
const rootOf = (name) => tagName(name).split('.')[0]

/** Writes values into code as this file would have them. `blockOf` gives the code of an element among them, and `textOf` that of a text around what stands between its tags. */
export function writer(mod, blockOf = refuse, textOf = refuse) {
  const unit = step(mod.code)
  const quote = quoteOf(mod)
  const last = /,\n\s*[\]})]/.test(mod.code) ? ',' : ''
  const quoted = (words) => {
    const said = JSON.stringify(words)
    return quote === '"' ? said : `'${said.slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`
  }
  /** @param {((indent: string) => string)[]} parts */
  const list = (parts, [open, close], indent, space = '') => {
    if (!parts.length) return open + close
    const line = `${open}${space}${parts.map((part) => part(indent)).join(', ')}${space}${close}`
    if (line.length <= WIDE && !line.includes('\n')) return line
    const inner = indent + unit
    return `${open}\n${parts.map((part) => inner + part(inner)).join(',\n')}${last}\n${indent}${close}`
  }
  const between = (said) => (/[{}<>&\n]/.test(said) || said !== said.trim() ? `{${quoted(said)}}` : said)
  /** What is to be done is left to those who write the site. */
  const value = (told, indent, name = '') => {
    if (typeof told === 'string') return quoted(told)
    if (told === null || typeof told !== 'object') return String(told)
    if (Array.isArray(told)) return list(told.map((one) => (deeper) => value(one, deeper)), '[]', indent)
    if (told.is === 'act' && isAct(name)) return '() => {}'
    if (told.is === 'read' && isPlainName(told.of)) return `(row) => ${told.isWords ? textOf(`{row.${told.of}}`) : `row.${told.of}`}`
    if (told.is === 'thing') return list(Object.entries(told.of).map(([name, one]) => (deeper) => `${isPlainName(name) ? name : quoted(name)}: ${value(one, deeper, name)}`), '{}', indent, ' ')
    if (told.is === 'date') return `new Date(${quoted(told.of)})`
    if (told.is === 'file') return `require(${quoted(relativeImport(mod.file, told.of))})`
    if (told.is === 'words') return textOf(between(told.of))
    if (told.is === 'block') return blockOf(told, indent)
    return refuse()
  }
  return {
    attribute(name, told, indent) {
      if (told === true) return name
      if (typeof told === 'string' && !/["&\\\n]/.test(told)) return `${name}="${told}"`
      return `${name}={${value(told, indent, name)}}`
    },
    /** Between tags. */
    words: between,
  }
}

/**
 * A component that is told all this, as a new block of a file.
 * @param {Record<string, Told>} told
 * @param {string} [inside] words between its tags
 * @param {(between: string) => string} [textOf] the code of a text with this between its tags
 */
export function tagTold(mod, name, told, inside, textOf) {
  const { attribute, words } = writer(mod, undefined, textOf)
  const unit = step(mod.code)
  const all = (indent) => Object.entries(told).map(([name, one]) => attribute(name, one, indent))
  const [line, end] = [[name, ...all('')].join(' '), inside ? `</${name}>` : '']
  if (line.length <= WIDE && !line.includes('\n')) return `<${line}${inside ? `>${words(inside)}` : ' />'}${end}`
  return `<${name}\n${all(unit).map((one) => unit + one).join('\n')}\n${inside ? `>\n${unit}${words(inside)}\n${end}` : '/>'}`
}

/**
 * @param {ReturnType<typeof parseModule>} mod
 * @param {string} id
 * @param {Seen} seen
 * @param {Set<string>} lost names that nobody knows in the other place, and what a class asks of itself: `this.props.rows`
 * @param {Set<string>} known those that the block uses and that are known there
 * @returns {{ live: ReturnType<typeof parseModule>, id: string }} the file with the block as it is seen, and the block in it
 */
export function asSeen(mod, id, seen, lost, known) {
  const { code } = mod
  const { node } = mod.elements.get(id)
  /** What is made in a loop around a block, and only there, is unknown outside of it too. */
  const isLost = (piece) => freeNames(piece).some((name) => lost.has(name) || (!known.has(name) && homeIn(mod, piece, name))) || askedOfThis(mod, piece).some((words) => lost.has(words))
  const write = writer(mod, (told, indent) => blockOf(told, indent))
  /** The code of a block that is told of by its id, or of several things in one, to stand in a line with this indent. */
  const blockOf = (told, indent) => {
    if (told.id) return mod.elements.has(told.id) ? textOf(mod.elements.get(told.id).node, told, indent) : refuse()
    const inner = indent + step(code)
    const text = between(told.kids, inner)
    return text.includes('\n') ? `<>\n${inner}${text}\n${indent}</>` : `<>${text}</>`
  }

  const between = (told, indent) => {
    if (told === undefined || told === null || typeof told === 'boolean') return ''
    if (typeof told !== 'object') return write.words(String(told))
    if (!Array.isArray(told)) return told.is !== 'block' ? refuse() : told.id ? blockOf(told, indent) : between(told.kids, indent)
    // Words that stand side by side are one phrase.
    const isSaid = (one) => typeof one === 'string' || typeof one === 'number'
    const all = told.reduce((all, one) => (isSaid(one) && isSaid(all.at(-1)) ? [...all.slice(0, -1), `${all.at(-1)}${one}`] : [...all, one]), [])
    const parts = all.map((one) => between(one, indent)).filter(Boolean)
    return parts.join(parts.some((part) => part.startsWith('<')) ? `\n${indent}` : '')
  }

  function textOf(node, seen, indent) {
    if (seen?.is !== 'block') return refuse()
    const changes = []
    const put = (from, to, text) => changes.push({ from, to, text })
    const { attributes = [], name } = node.openingElement ?? {}
    if (name && isLost(name)) return refuse()
    const named = new Set(attributes.flatMap((attr) => (attr.type === 'JSXAttribute' ? tagName(attr.name) : [])))
    let before = name?.end ?? 0
    for (const attr of attributes) {
      const at = attr.start
      if (isLost(attr)) {
        const margin = indentAt(code, at)
        const isTag = /^[a-z]/.test(tagName(name))
        const all = attr.type === 'JSXAttribute' ? [tagName(attr.name)] : Object.keys(seen.told).filter((one) => !named.has(one) && !['act', 'other'].includes(seen.told[one]?.is))
        // A tag of the page looks the same without what it does.
        const said = all.filter((one) => !/^(key|ref)$/.test(one) && seen.told[one] !== undefined && !(isTag && seen.told[one]?.is === 'act'))
        const held = attr.value?.expression ?? attr.value
        if (said.length && /^JSX(Element|Fragment)$/.test(held?.type)) put(held.start, held.end, textOf(held, seen.told[said[0]], indentAt(code, held.start)))
        else put(said.length ? at : before, attr.end, said.map((one) => write.attribute(one, seen.told[one], margin)).join(' '))
      }
      before = attr.end
    }
    const kids = node.children.filter(counts)
    kids.forEach((child, i) => {
      if (child.type === 'JSXText' || !isLost(child)) return
      const told = kids.length > 1 ? seen.kids?.[i] : seen.kids
      const margin = indentAt(code, child.start)
      const text = child.type === 'JSXExpressionContainer' ? between(told, margin) : textOf(child, told, margin)
      // What shows nothing now leaves no empty line behind.
      const [, rest] = (!text && code.slice(child.end).match(/^([ \t]*\r?\n)/)) || []
      const isAlone = rest && !code.slice(code.lastIndexOf('\n', child.start - 1) + 1, child.start).trim()
      if (isAlone) put(child.start - margin.length, child.end + rest.length, '')
      else put(child.start, child.end, text)
    })
    let text = ''
    let from = node.start
    for (const change of changes) {
      text += code.slice(from, change.from) + change.text
      from = change.to
    }
    text += code.slice(from, node.end)
    const own = indentAt(code, node.start)
    if (text.length > LONG) return refuse()
    return own === indent ? text : text.split('\n').map((line, i) => (i && line.startsWith(own) ? indent + line.slice(own.length) : line)).join('\n')
  }

  const text = textOf(node, seen, indentAt(code, node.start))
  const live = parseModule(mod.file, code.slice(0, node.start) + text + code.slice(node.end))
  const found = [...live.elements.values()].find((one) => one.node.start === node.start)
  return found ? { live, id: found.id } : refuse()
}
