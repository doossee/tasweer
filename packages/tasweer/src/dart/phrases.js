// What Dart code asks of the translation files: `l10n.title` of the class that Flutter has made from them, `'home.title'.tr()`, or `translate('title')`.
import { children } from '../nodes.js'
import { said } from './lex.js'
import { bare } from './values.js'

/** Classes that have the words of an app in the language of the person. */
const CLASS = /(Locali[sz]ations?|Translations?|Strings|L10n|I18n|Messages|Lang(uage)?s?|Intl)$|^S$/
/** What such a thing is mostly called. */
const NAME = /^_?(l10n|loc|appLoc|(l|appL)ocali[sz]ations?|i18n|intl|strings|translations?)$/
/** What is asked with the key in a string. */
const ASKS = /^_?(t|tr|trans|translate|translated|localize|getString|get(Translated|Translation|Text)|plural|trPlural|trParams|trArgs|trCount)$/

const isOfClass = (node) => CLASS.test(bare(node)?.name ?? '')
/** Whether a value is the thing that has the words. `names` are those that the file has for it. */
function speaks(node, names) {
  const e = bare(node)
  if (e?.type === 'Name') return names.has(e.name) || NAME.test(e.name)
  if (e?.type === 'Member') return names.has(e.name) || NAME.test(e.name) || (/^(current|instance|I)$/.test(e.name) && isOfClass(e.value))
  return e?.type === 'Call' && e.callee.type === 'Member' && /^(of|maybeOf)$/.test(e.callee.name) && isOfClass(e.callee.value)
}

/** The names that a file has for it: `final words = AppLocalizations.of(context)`, or `AppLocalizations words` in what a function takes. */
export function speakersIn(tree) {
  const names = new Set()
  const visit = (node) => {
    const isOne = CLASS.test(node.of?.name ?? node.returns?.name ?? '')
    if (node.type === 'Making' || node.type === 'Field') for (const { name, value } of node.list) if (name && (isOne || (value && speaks(value, names)))) names.add(name)
    if (node.type === 'Param' && isOne) names.add(node.name)
    if (node.type === 'Getter' && (isOne || (node.body?.type === 'Gives' && speaks(node.body.value, names)))) names.add(node.name)
    for (const child of children(node)) visit(child)
  }
  visit(tree)
  return names
}

/** A key that is written out, and `status.*` where a part of it comes from the code. */
function keyOf(code, node) {
  const parts = node.pieces.flatMap((piece) => piece.parts.map((part) => (part.type === 'Text' ? said(code, { s: part.start, e: part.end }, piece) : '*')))
  const key = parts.join('')
  return parts.includes('*') && !/\w{3}/.test(key) ? null : key
}

/**
 * The keys that a piece of code asks for, in order.
 * @param {string} code
 * @param {object} node
 * @param {{ names: Set<string>, constant?(home: string, name: string): string | null, skip?(node: object): boolean }} how `names` are those of `speakersIn`, `constant` tells the key that a name such as `LocaleKeys.title` stands for, and what is to `skip` is asked about apart
 * @returns {{ value: string, start?: number, end?: number, isName?: true }[]} `start` and `end` where the key can be changed: that of a name, or of a whole string
 */
export function askedIn(code, node, { names, constant = () => null, skip = () => false }) {
  const found = []
  const written = (node) => {
    const e = bare(node)
    const value = e?.type === 'String' ? keyOf(code, e) : e?.type === 'Member' && e.value.type === 'Name' ? constant(e.value.name, e.name) : null
    if (value) found.push({ value, ...(e.type === 'String' && !value.includes('*') && { start: e.start, end: e.end }) })
    return Boolean(value)
  }
  const visit = (e) => {
    if (skip(e)) return
    const { type, callee, args } = e
    if (type === 'Member' && ASKS.test(e.name) && written(e.value)) return
    if (type === 'Member' && !ASKS.test(e.name) && speaks(e.value, names)) found.push({ value: e.name, start: e.at.start, end: e.at.end, isName: true })
    // The words of a phrase may take others in, `l10n.hello(l10n.friend)`, and a key alone is no more than that.
    const asked = type === 'Call' && ASKS.test(callee.type === 'Typed' ? callee.value.name : callee.name) && args.list.find((a) => !a.name && bare(a.value)?.type !== 'Name' && written(a.value))
    for (const child of children(e)) {
      if (child !== args) visit(child)
      else for (const arg of args.list) if (arg !== asked) visit(arg)
    }
  }
  visit(node)
  return found
}
