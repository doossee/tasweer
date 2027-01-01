// New blocks for an app on React Native. Words may stand only within a text there, and nothing comes to a text from the box around it: so they get the tag that the app
// shows its own words with, and the colour of those next to them.
import { quoteOf } from '../imports.js'
import { children, parseSource } from '../nodes.js'
import { reach, spotOf } from '../reach.js'
import { placesIn } from './places.js'
import { calledThere } from './tags.js'

const VIEW = { component: 'View', importPath: 'react-native' }
const TEXT = { component: 'Text', importPath: 'react-native' }
/** What makes a row or a column of a box: classes, and a style for an app without them. */
const BOXES = {
  row: ['flex-row gap-4', "{ flexDirection: 'row', gap: 16 }"],
  column: ['gap-4', '{ gap: 16 }'],
}
/** Tags of libraries that words may stand right in. A link is one too, but nobody takes that for plain words. */
const TEXTS = /^(\w*Text|H[1-6]|Heading|Paragraph|Title|Label|Typography)$/
const LINK = 'Link'
/** What the text of an app calls its heading, the best word first. That of a whole page is often too much. */
const HEADINGS = [/^h(eading)?[-_]?2$/i, /^heading/i, /^sub(title|heading)$/i, /title/i, /^(h(eading)?[-_]?\d$|head(er|line))/i]
/** What each text says for itself. */
const OWN = /^(color|fontFamily)$/

const homeOf = (key, mods) => {
  const [file, name] = key.split('#')
  const mod = mods.get(file)
  return { mod, component: mod?.components.get(name) }
}
/** The tags of a component that what is put between its own gets into. */
function holdersIn(component, mod) {
  const byNode = new Map([...mod.elements.values()].map((el) => [el.node, el]))
  const found = new Set()
  const visit = (node, holder) => {
    if (node.type === 'Identifier' && node.name === 'children' && holder) found.add(byNode.get(holder))
    const next = node.type === 'JSXElement' ? node : node.type === 'JSXAttribute' ? null : holder
    for (const child of children(node)) visit(child, next)
  }
  visit(component.fn.body, null)
  return [...found, !found.size && mod.elements.get(component.hands)].filter(Boolean)
}
/** Whether words may stand right between the tags of a component. */
async function holdsWords(project, key, mods, above = []) {
  const { mod, component } = homeOf(key, mods)
  if (!component || above.includes(key)) return false
  for (const { tag } of holdersIn(component, mod)) {
    const own = await project.componentKey(tag, mod, mods)
    const { from, name } = calledThere(mod, tag)
    if (own ? await holdsWords(project, own, mods, [...above, key]) : from ? TEXTS.test(name) || name === LINK : /^[a-z]/.test(tag)) return true
  }
  return false
}
/** What a tag is, if it is there to show words: a component of the app, or the name of one in its library. Null for any other. */
async function textKey(project, tag, mod, mods, above = []) {
  const key = await project.componentKey(tag, mod, mods)
  if (key) {
    const { mod: home, component } = homeOf(key, mods)
    const root = component?.takesChildren && !above.includes(key) ? home.elements.get(component.root) : null
    return root && (await textKey(project, root.tag, home, mods, [...above, key])) ? key : null
  }
  const { from, name } = calledThere(mod, tag)
  return from && !/^[.@~#]\//.test(from.source) && (above.length || !tag.includes('.')) && TEXTS.test(name) ? `${from.source}#${name}` : null
}
/** All such tags of a file, with how many there are of each. What a text of the app is made of itself does not count. */
async function textsIn(project, mod, mods) {
  const uses = new Map()
  const texts = new Set()
  for (const { name, root, takesChildren } of mod.components?.values() ?? []) if (takesChildren && mod.elements.has(root) && (await textKey(project, mod.elements.get(root).tag, mod, mods))) texts.add(name)
  for (const { tag, owner } of mod.elements?.values() ?? []) if (!texts.has(owner)) uses.set(tag, (uses.get(tag) ?? 0) + 1)
  const found = []
  for (const [tag, count] of uses) {
    const key = await textKey(project, tag, mod, mods)
    if (key) found.push({ tag, key, count })
  }
  return found
}

/**
 * How words are shown in a place: with the tag that its file has the most of, or else the whole app.
 * @returns {Promise<{ need: object, isOwn: boolean, takesStyle: boolean, heading: string | null, tags: string[] }>} `heading` is what makes one of it, and `tags` are all for words that the file has
 */
async function textFor(project, live, mods, place) {
  const owner = live.elements.get(place.into ?? place.before ?? place.after)?.owner
  const here = await textsIn(project, live, mods)
  const all = async () => (await Promise.all([...mods.values()].filter((mod) => mod.file !== live.file).map((mod) => textsIn(project, mod, mods)))).flat()
  const best = async (some) => {
    const sums = new Map()
    for (const { key, count } of some) sums.set(key, (sums.get(key) ?? 0) + count)
    for (const [key] of [...sums].sort((a, b) => b[1] - a[1])) {
      const { component } = homeOf(key, mods)
      const [source, name] = key.split('#')
      if (!component) return { need: { component: name, importPath: source }, isOwn: false, takesStyle: true, heading: null }
      // It cannot stand in itself, and one that asks for more than words is no plain text.
      if (component.needs.length || (await project.checkEnd([key], `${live.file}#${owner}`, mods).then(() => false, () => true))) continue
      const ways = component.props.flatMap(({ name, kind, values = [] }) => (kind === 'choice' ? values.map((value) => [name, value]) : []))
      const [way] = HEADINGS.flatMap((word) => ways.filter(([, value]) => typeof value === 'string' && word.test(value)))
      return { need: await project.wanted(key, live, mods), isOwn: true, takesStyle: Boolean(component.hands) || component.takes?.includes('style'), heading: way ? `${way[0]}="${way[1]}"` : null }
    }
    return null
  }
  return { ...((await best(here)) ?? (await best(await all())) ?? { need: TEXT, isOwn: false, takesStyle: true, heading: null }), tags: here.map(({ tag }) => tag) }
}

/** What the words next to a place say of themselves, as far as it is known there as well. @returns {[string, string][]} names of a style with their code */
function likeNear(mod, place, tags) {
  const beside = mod.elements.get(place.into ?? place.before ?? place.after)
  if (!beside) return []
  const at = spotOf(mod, place)
  const far = ({ node }) => Math.abs((node.start < at ? node.end : node.start) - at)
  let near
  for (let box = place.into ? beside : mod.elements.get(beside.parent); box && !near; box = mod.elements.get(box.parent)) [near] = [...mod.elements.values()].filter((el) => el.parent === box.id && tags.includes(el.tag)).sort((a, b) => far(a) - far(b))
  const { places, dresses } = placesIn(mod)
  const said = new Map()
  for (const { parts } of dresses.filter(({ id, prop }) => id === near?.id && prop === 'style'))
    for (const { key, isMaybe } of parts)
      for (const one of (!isMaybe && places.get(key)?.node?.properties) || []) if (one.type === 'ObjectProperty' && !one.computed && OWN.test(one.key.name)) said.set(one.key.name, one.value)
  return [...said].flatMap(([name, value]) => {
    const lost = new Set()
    const { hooks } = reach(mod, value, mod, place, { lost })
    return lost.size || hooks.length ? [] : [[name, mod.code.slice(value.start, value.end)]]
  })
}

/** How words are written in a place. */
export async function wordsFor(project, live, mods, place) {
  const text = await textFor(project, live, mods, place)
  const { mute } = project.theme()
  const quote = quoteOf(live)
  const own = text.isOwn ? [] : likeNear(live, place, text.tags).map(([name, code]) => `${name}: ${code}`)
  const tag = (words, isHeading = false) => {
    const { component } = text.need
    const big = isHeading && !text.heading && text.takesStyle
    const style = [...(big && mute ? ['fontSize: 24', `fontWeight: ${quote}600${quote}`] : []), ...own]
    const attrs = [isHeading && text.heading, big && !mute && 'className="text-2xl font-semibold"', style.length && `style={{ ${style.join(', ')} }}`].filter(Boolean)
    return `<${[component, ...attrs].join(' ')}>${words}</${component}>`
  }
  return { need: text.need, tag }
}

/** What dresses a box as a row or a column, and what the code needs for that. */
export function boxFor(project, direction, live) {
  if (!Object.hasOwn(BOXES, direction)) return null
  const [classes, style] = BOXES[direction]
  return { needs: [VIEW], ...(project.theme().mute ? { style: style.replaceAll("'", quoteOf(live)) } : { classes }) }
}

/**
 * A plain block for a place: `heading`, `text`, `row` or `column`.
 * @returns {Promise<{ code: string, needs: object[] } | null>}
 */
export async function plainBlock(project, block, live, mods, place) {
  const box = boxFor(project, block, live)
  if (!box && !/^(heading|text)$/.test(block)) return null
  const { need, tag } = await wordsFor(project, live, mods, place)
  if (!box) return { code: tag(block === 'heading' ? 'Заголовок' : 'Текст', block === 'heading'), needs: [need] }
  return { code: `<View ${box.style ? `style={${box.style}}` : `className="${box.classes}"`}>\n  ${tag('Текст')}\n</View>`, needs: [...box.needs, need] }
}

/**
 * Words that a new component would have right in a box get a text around them: without that the app fails on a phone.
 * @param {Map<string, string>} called which component a name in this code is
 * @returns {Promise<{ code: string, needs: object[] }>} what the code needs because of that
 */
export async function wordsInTexts(project, code, called, live, mods, place) {
  const bare = []
  const look = async (node) => {
    if (node.type === 'JSXElement') {
      const { name } = node.openingElement.name
      const isParagraph = name === 'p'
      const key = called.get(name)
      if (isParagraph) bare.push({ node, words: code.slice(node.openingElement.end - 1, node.closingElement.start - 1) })
      else if (key && !(await holdsWords(project, key, mods))) for (const child of node.children) if (child.type === 'JSXText' && child.value.trim()) bare.push({ node: child, words: child.value.trim() })
      if (isParagraph) return
    }
    for (const child of children(node)) await look(child)
  }
  await look(parseSource(`(${code})`).program)
  if (!bare.length) return { code, needs: [] }
  const { need, tag } = await wordsFor(project, live, mods, place)
  let out = code
  for (const { node: { start, end }, words } of bare.toReversed()) {
    const [lead, tail] = [/^\s*/, /\s*$/].map((gap) => code.slice(start - 1, end - 1).match(gap)[0])
    out = out.slice(0, start - 1) + lead + tag(words) + tail + out.slice(end - 1)
  }
  return { code: out, needs: [need] }
}
