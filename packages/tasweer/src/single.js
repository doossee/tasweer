// Some tags take exactly one block: `<Link asChild>` gives its place to it, and so does what only feels a touch in an app. Without that block, or with one more beside it, the page fails. So the two are one among other blocks.
import { attrNode } from './attrs.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { calledThere } from './native/tags.js'
import { bare } from './nodes.js'
import { ways } from './parse.js'

/** The same in libraries of React Native: all of these ask for the only one of their children. */
const TAKERS = [
  [/^react-native(-web)?$/, /^Touchable(Highlight|WithoutFeedback|NativeFeedback)$/],
  [/^react-native-gesture-handler$/, /^(Touchable(Highlight|WithoutFeedback|NativeFeedback)|GestureDetector|\w+GestureHandler)$/],
  [/^react-native-paper$/, /^(TouchableRipple|Tooltip)$/],
]
const isLiteral = (node, value) => node?.type === 'BooleanLiteral' && node.value === value

/** @param {ReturnType<typeof import('./parse.js').parseModule>} mod */
export function takesOne(mod, element) {
  if (!element?.node.openingElement || langOf(mod) !== 'jsx') return false
  const given = attrNode(element, 'asChild')
  if (given) return !isLiteral(bare(given.value?.expression ?? {}), false)
  const { from, name } = calledThere(mod, element.tag)
  return Boolean(from) && TAKERS.some(([source, names]) => source.test(from.source) && names.test(name))
}

/** What goes with a block to another place: itself, or what takes only this one. */
export function unitOf(mod, id) {
  const element = mod.elements.get(id)
  const around = mod.elements.get(element?.parent)
  return element?.listNode && element.listNode === around?.node && takesOne(mod, around) ? unitOf(mod, around.id) : id
}

const MOVED = /^(move|remove|duplicate|wrap)$/
/**
 * An edit that is about the place of a block, or about a place beside one, for all that has to go together there.
 * @template {{ type: string, id?: string, last?: string, place?: { into?: string, before?: string, after?: string } }} T
 * @param {T} edit
 * @returns {T}
 */
export function withAround(mod, edit) {
  const { place } = edit
  const all = { ...edit }
  if (MOVED.test(edit.type) && !edit.last && mod.elements.has(edit.id)) all.id = unitOf(mod, edit.id)
  if (edit.type === 'remove' && all.id !== edit.id) {
    const { node, whole } = mod.elements.get(edit.id)
    const shows = (e) => e !== node && !/^(Null|Boolean)Literal$/.test(e.type) && (!ways(e).length || ways(e).some(shows))
    if (whole?.expression && shows(whole.expression)) throw new EditError('Вокруг этого блока другой, который без него работать не может. Удалите его целиком или попросите Claude в чате.')
  }
  const beside = place?.before ?? place?.after
  if (beside && mod.elements.has(beside)) all.place = { ...place, [place.before ? 'before' : 'after']: unitOf(mod, beside) }
  const into = mod.elements.get(place?.into)
  if (into && takesOne(mod, into) && into.node.children.some((c) => c.type !== 'JSXText')) throw new EditError('Здесь может стоять только один блок, и он уже есть. Положите новый внутрь него или рядом.')
  return all
}
