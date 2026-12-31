// Names that a block of a template of Angular gives to all that stands around it: `#field` on a tag, and `@let total`.
import { EditError } from './errors.js'
import { wayFrom } from './homes.js'
import { madeBy, references } from './names.js'
import { children, readMarkup } from './nodes.js'
import { spotOf, wayAt } from './reach.js'

const NAMED = /(^|\s)(#|ref-)[\w$]|@let\s/
const partOf = (way) => way.findLast((n) => n.called)
/** The part of a template that a block stands in. One with a star has a part of its own. */
const partAround = (mod, node) => partOf(wayFrom(mod.ast.program, node).slice(0, -1))
/** What a piece of a template shows. */
const shownIn = (text) => readMarkup(text, 'angular').program.body.at(-1).body.body.at(-1).argument
/** Every place where a part of a template names something, be it by a name that it has made itself. */
const askedIn = (part) => references({ ...part })
const has = (code, name) => new RegExp(`(?<![\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`).test(code)
/** Whether a name stands in code that only Angular can read. */
const isHidden = (node, name) => (node.type === 'OpaqueExpression' && !node.values && has(node.raw ?? '', name)) || [...children(node)].some((child) => isHidden(child, name))

/**
 * What the names stand for in the part of a template where a block is to come.
 * @param {object[]} gone blocks that leave their places, and take their names along
 */
function namesThere(mod, place, gone = []) {
  const way = wayAt(mod, place)
  const part = partOf(way)
  const stays = ({ start, end }) => !gone.some((node) => start >= node.start && end <= node.end)
  // `@for (row of rows)` and `<ng-template let-row>` give their names to the very part that they show.
  const given = new Set([part, ...way.filter((n) => n.body === part)].flatMap((n) => (n.params ?? []).map(({ name }) => name)))
  const asked = new Set(askedIn(part).filter(stays).map(({ name }) => name))
  return {
    part,
    /** The tag or the line that goes by a name. Of two tags Angular means the first one. */
    called: (name) => part.called.find((one) => one.name === name && stays(one)),
    isGiven: (name) => given.has(name),
    isAsked: (name) => asked.has(name),
    isFree: (name) => !has(mod.code, name) && !way.some((n) => madeBy(n).has(name)),
  }
}

/** Another name: `total2`, or `total3` when that is taken as well. */
function another(name, isFree) {
  const [, stem, count] = name.match(/^(.*?)(\d*)$/)
  for (let i = Number(count || 1) + 1; ; i++) if (isFree(stem + i)) return stem + i
}

/**
 * A piece of a template with other names for what goes by them in it.
 * @param {Map<string, string>} names
 */
export function calledAs(text, names) {
  if (!names.size) return text
  const shown = shownIn(text)
  const hidden = [...names.keys()].find((name) => isHidden(shown, name))
  if (hidden) throw new EditError(`Имя ${hidden} в этом месте уже занято, и блоку нужно другое, а отсюда его везде не поменять. Попросите Claude в чате.`)
  const places = new Map([...shown.called.map(({ name, at }) => ({ name, start: at })), ...askedIn(shown)].map((one) => [one.start, one]))
  let out = text
  for (const { name, start, short } of [...places.values()].sort((a, b) => b.start - a.start)) {
    const next = names.get(name)
    if (next) out = `${out.slice(0, start)}${short ? `${name}: ` : ''}${next}${out.slice(start + name.length)}`
  }
  return out
}

/**
 * A block may bring names to a part of a template where they are taken. By the name of two tags Angular means the first one, and a page with two things of one name does
 * not even start when one of them is a `@let`. So the block goes by other names there, and what stands around it means the same as before.
 * @param {object} mod the file of the place, before the block is there
 * @param {string} text the block
 * @param {object} [gone] what it was until now, when it has moved
 * @param {Iterable<string>} [along] names that other blocks know it by, which come there together with it
 */
export function withOwnNames(mod, place, text, gone, along = []) {
  if (!NAMED.test(text)) return text
  const shown = shownIn(text)
  if (!shown.called.length) return text
  const { part, called, isGiven, isAsked, isFree } = namesThere(mod, place, gone && [gone])
  if (gone && partAround(mod, gone) === part) return text
  const own = new Set(askedIn(shown).filter(({ start }) => !shown.called.some(({ at }) => at === start)).map(({ name }) => name))
  const isTaken = ({ name, isLet }) => {
    if ([...along].includes(name)) return false
    const theirs = called(name)
    if (isLet || theirs?.isLet) return Boolean(theirs) || isGiven(name) || isAsked(name)
    if (!theirs && !isGiven(name)) return isAsked(name)
    return own.has(name) || Boolean(theirs && isAsked(name) && spotOf(mod, place) <= theirs.start)
  }
  return calledAs(text, new Map(shown.called.filter(isTaken).map(({ name }) => [name, another(name, (one) => isFree(one) && !has(text, one))])))
}

/**
 * Other names for those that several blocks know each other by, where these are taken at the place that all of them come to: a button with `(click)="field.focus()"` belongs to
 * the `<input #field>` that comes with it, and not to the one that is there.
 * @param {Iterable<string>} names
 * @param {object[]} [gone] what the blocks were until now, when they have moved
 */
export function namesTogether(mod, place, names, gone = []) {
  const { part, called, isGiven, isAsked, isFree } = namesThere(mod, place, gone)
  if (gone.some((node) => partAround(mod, node) === part)) return new Map()
  return new Map([...names].filter((name) => called(name) || isGiven(name) || isAsked(name)).map((name) => [name, another(name, isFree)]))
}
