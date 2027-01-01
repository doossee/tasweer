// How the icons of an app on React Native look. Their tags say that by settings and not by a style: `<Ionicons name="home" size={24} color="black" />`.
import { attrNode } from '../attrs.js'
import { homeOf, wayFrom } from '../homes.js'
import { isLetters } from '../iconnames.js'
import { iconOf } from '../icons.js'
import { namesOf } from '../names.js'
import { bare } from '../nodes.js'
import { patternOf, settingsIn, toldIn } from '../parse.js'

/** By which settings such a tag says what a style would say by these names. A letter is as large as it is written. */
const LETTER = { fontSize: 'size', color: 'color' }
const DRAWING = { width: 'size', height: 'size', color: 'color' }
/** Some sets have no word for both sides at once. */
const SIDES = { width: 'width', height: 'height', color: 'color' }
function ownOf(mod, tag) {
  const { source } = iconOf(mod, tag) ?? {}
  return !source ? null : isLetters(source) ? LETTER : /^iconoir/.test(source) ? SIDES : DRAWING
}

const isSpread = ({ type }) => type === 'JSXSpreadAttribute'
const isMember = ({ type }) => /^(Optional)?MemberExpression$/.test(type)
const rootOf = (node) => { let root = bare(node); while (isMember(root)) root = bare(root.object); return root }
export const valueOf = ({ value }) => (value?.type === 'JSXExpressionContainer' ? value.expression : value)

/** What a component calls its settings, by its own names for them. */
function namesIn(component) {
  const all = new Map()
  const take = (pattern) => {
    for (const { type, key, value } of pattern?.type === 'ObjectPattern' ? pattern.properties : []) {
      const own = value?.type === 'AssignmentPattern' ? value.left : value
      if (type === 'ObjectProperty' && own.type === 'Identifier') all.set(own.name, String(key.name ?? key.value))
    }
  }
  take(patternOf(component))
  const { names } = toldIn(component)
  for (const { declarations = [] } of component.fn.body.body ?? []) for (const { id, init } of declarations) if (names.has(init?.name)) take(id)
  return all
}
/** What of its look a component leaves to whoever uses it, where it is nothing but an icon: `<MaterialIcons size={size} color={color} />`. */
function handedBy(mod, component, { node }, told) {
  const own = namesIn(component)
  const all = settingsIn(mod, component)
  const { names, takes } = toldIn(component)
  const { attributes } = node.openingElement
  const spread = attributes.findLastIndex((one) => isSpread(one) && names.has(one.argument.name))
  const settingOf = (setting) => {
    const at = attributes.findLastIndex(({ name }) => name?.name === setting)
    // With all else that it is told comes this one too, and goes over what stands before it.
    if (at < spread) return takes.includes(setting) || (all && !all.has(setting)) ? null : setting
    const e = at < 0 ? null : bare(valueOf(attributes[at]))
    return !e ? null : e.type === 'Identifier' ? (own.get(e.name) ?? null) : isMember(e) && !e.computed && names.has(bare(e.object).name) ? e.property.name : null
  }
  return Object.fromEntries(Object.entries(told).flatMap(([line, setting]) => { const its = settingOf(setting); return its === null ? [] : [[line, its]] }))
}

/**
 * All tags that are an icon and nothing else, each with the settings that say how it looks: those of a set, and components of the app that hand on what they are told.
 * @param {Map<string, ReturnType<typeof import('../parse.js').parseModule>>} lives
 * @returns {Promise<Map<string, Record<string, string>>>} by the ids of the tags
 */
export async function iconTags(project, lives) {
  const all = new Map()
  const others = []
  for (const mod of lives.values()) for (const { id, tag } of mod.elements?.values() ?? []) { const own = ownOf(mod, tag); own ? all.set(id, own) : /^[A-Z]/.test(tag) && others.push({ id, tag, mod }) }
  const icons = new Map()
  for (let size = -1; size !== icons.size; ) {
    size = icons.size
    for (const [file, mod] of lives)
      for (const component of mod.components?.values() ?? []) {
        const key = `${file}#${component.name}`
        const told = component.shown?.length === 1 && !icons.has(key) ? all.get(component.shown[0].id) : null
        const handed = told ? handedBy(mod, component, component.shown[0], told) : {}
        if (Object.keys(handed).length) icons.set(key, handed)
      }
    if (icons.size > size) for (const { id, tag, mod } of others) { const handed = icons.get(await project.componentKey(tag, mod, lives)); if (handed) all.set(id, handed) }
  }
  return all
}
/** The same for one tag. */
export const iconTag = async (project, live, { id, tag }, lives) => ownOf(live, tag) ?? (await iconTags(project, lives())).get(id) ?? null

/** Whether a value comes from outside: a setting of the component, or what a list or a library hands over. What is said there instead would be said for all. */
export function isHanded(mod, value) {
  const root = rootOf(value)
  const home = root.type === 'Identifier' ? homeOf(wayFrom(mod.ast.program, root), root.name) : null
  return Boolean(home?.params?.some((one) => namesOf(one).has(root.name)))
}

/** What the tag of an icon says of its look, line by line. Nothing where it is silent, and null for what only the code around knows. */
export function toldBy(element, told) {
  const { attributes } = element.node.openingElement
  return new Map(Object.entries(told).flatMap(([line, setting]) => {
    const attr = attrNode(element, setting)
    const value = attr && valueOf(attr)
    return attr ? [[line, value ?? null]] : attributes.some(isSpread) ? [[line, null]] : []
  }))
}
