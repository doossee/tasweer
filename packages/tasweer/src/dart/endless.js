// A block that is shown within itself has no end, and the app stops. Code gets there in roundabout ways: a block with `_list()` in it is put into something that this very function gives, or a page into a card that the page shows.
import { EditError } from '../errors.js'
import { bornId } from '../ids.js'
import { children } from '../nodes.js'
import { doesShow } from './along.js'
import { asksFor, usesOf } from './context.js'
import { librariesNow } from './module.js'
import { homeOf } from './names.js'
import { copiesIn } from './room.js'
import { standing } from './standing.js'
import { madeIn } from './values.js'

const isFunction = ({ type }) => /^(Method|NamedFunction|Getter)$/.test(type)
/** What waits for somebody to touch something shows nothing where it is written. */
const isHandler = ({ type, name }) => type === 'Arg' && /^on[A-Z]/.test(name ?? '')

/** The ways to all that asks by its name for something at the end of a way, as far as its own file tells. */
function askersOf(way, name, unit) {
  const home = way.at(-2)
  const isOurs = (use) => use.at(-1).type === 'Name' && homeOf(use, name) === home
  if (isFunction(way.at(-1)) && /^(File|Class)$/.test(home.type)) return usesOf(way, { way, scope: unit, libraries: librariesNow().libraries }) ?? asksFor(name, way[0]).filter(isOurs)
  const found = []
  const visit = (at) => {
    if (at.at(-1).name === name && isOurs(at)) found.push(at)
    for (const child of children(at.at(-1))) visit([...at, child])
  }
  visit(way.slice(0, -1))
  return found
}

/**
 * Whether one meets a block again on the way out from it, through all that shows what it stands in.
 * @param {object[]} way
 * @param {{ node: object, unit: object, now: object, seen: Set<object> }} at `unit` is the file of the way, `now` the one with the block
 */
function meets(way, at) {
  const { node, unit, now, seen } = at
  for (let i = way.length - 1; i > 0; i--) {
    const one = way[i]
    if (one === node) return true
    if (isHandler(one)) return false
    // A list of pages may be kept by the class: `late final _pages = [Home(), Search()];`.
    const isKept = one.type === 'Made' && way[i - 2]?.type === 'Class'
    if (!isFunction(one) && !isKept) continue
    if (seen.has(one) || (isFunction(one) && !doesShow({ unit }, one))) return false
    seen.add(one)
    const home = way[i - (isKept ? 2 : 1)]
    const uses = askersOf([...way.slice(0, way.indexOf(home) + 1), one], one.name, unit)
    if (uses.some((use) => meets(use, at))) return true
    // Nobody in the code asks for `build`: that is shown where the widget is.
    return home.type === 'Class' && copiesIn(home, unit, now).copies.some((copy) => meets(copy.way, { ...at, unit: copy.unit }))
  }
  return false
}
/** Whether a block is shown within itself. */
function isEndless(mod, element) {
  const { way, whole, top } = standing(element)
  const node = whole ?? top
  return meets(way.slice(0, way.indexOf(node)), { node, unit: mod.unit, now: mod.unit, seen: new Set() })
}

/**
 * Refuses an edit that puts a block into itself.
 * @param {object} before the file as it was
 * @param {object} now the file with the edit
 */
export function checkEnds(before, now, { type, id, uid }) {
  const was = type === 'move' ? before.elements.get(id) : null
  const element = now.elements.get(type === 'move' ? id : bornId(now.file, uid))
  if (!element || !isEndless(now, element) || (was && isEndless(before, was))) return
  const { libraries } = librariesNow()
  const made = madeIn(standing(element).whole)
  const thing = made?.name ? libraries.find(now.unit, made.name, made.prefix) : null
  throw new EditError(`${thing && !libraries.host.isFixed(thing.unit.path) ? made.name : 'Блок'} нельзя положить внутрь него самого.`)
}
