// How the blocks of an app on React Native look: what the editor is told of that, and where another look of one goes.
import { attrNode } from '../attrs.js'
import { entryFor } from '../dubs.js'
import { nameOf } from '../looks.js'
import { settingsIn, toldIn } from '../parse.js'
import { iconTag, iconTags, isHanded, toldBy } from './iconlook.js'
import { numbersIn, placesIn } from './places.js'
import { sizesAt } from './sizes.js'
import { aboutOf } from './styles.js'
import { dressesOf, isLaidOver, isLost, isSafe } from './tags.js'
import { isSaid, saysOf } from './write.js'

const livesOf = (project) => new Map([...project.scan().mods].map(([file, mod]) => [file, project.showOriginal ? mod : project.live(mod)]))
/** The place where the tag of an icon says how it looks. */
const TAG = 'tag'
/** What a style goes by in an edit: `styles.card` of a file, or the n-th one in a tag. */
const addressOf = ({ key, id, prop }, file) => (id === undefined ? { file, of: key.slice(file.length + 1) } : { id, prop, nth: Number(key.slice(key.lastIndexOf('/') + 1)) })

/**
 * @typedef {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, says: Record<string, 0 | 1>, by: string[], isMade?: true, told?: Record<string, string>, paints?: Record<string, string>, plain?: Record<string, string>, themes?: string[] }} PlaceTold `says` has the names in a style, each with 0 where the
 *   code works the value out, and `by` the blocks that have this style. `isMade` where it is one of a sheet, `paints` are the colours that the app has names for, `plain` those that stand there by themselves although the app has names for others,
 *   and `themes` the names that change with its theme and can be said there. An icon is `told` its look by settings of its tag, here by the names that a style has for the same
 * @typedef {{ over?: string[], under?: string[], isLast?: true, isSwapped?: true }} OutsideTold what becomes of a style that comes from outside: `over` are those that go over it, and `under` those that it goes over. `isLast` where nothing at all
 *   goes over it, and with `isSwapped` nothing else is left once there is one: `style={styles.card} {...rest}`
 * @typedef {{ own: string[], maybe?: string[], of?: string[], isGiven?: true, isCode?: true, isSafe?: true, isOver?: true, isLost?: true, isFull?: true } & OutsideTold} DressTold what an attribute of a tag names: styles by their keys, `maybe` those that the code only puts on for a while, tables that it takes any one from, whether something
 *   comes from outside, and whether there is more that only the code knows. A tag that could have a style but has none names nothing. `isOver` is one that stands in the place of the tag around it, `<Link asChild>`, and lays its look over
 *   that of the other, and with `isLost` nothing comes of what it says itself. One that `isFull` takes no style besides what it has
 * `takes` are the components that put a style which they are given on their own outermost tag, `homes` the files with a table that new styles go to, and `themes` has for a component by its key what the colours that change with the theme
 * begin with in its tags, for tags outside of any component by the file.
 * @returns {Promise<{ places: Record<string, PlaceTold>, tags: Record<string, Record<string, DressTold>>, takes: Record<string, OutsideTold>, homes: string[], themes: Record<string, string[]> }>}
 */
export async function looksFor(project) {
  const lives = livesOf(project)
  const [places, tags] = [{}, {}]
  const all = new Map([...lives].map(([file, mod]) => [file, placesIn(mod)]))
  for (const [file, { places: own, tables }] of all)
    for (const place of own.values()) if (place.node) places[place.key] = { ...addressOf(place, file), says: saysOf(lives.get(file), place.node), by: [], ...(tables.get(place.table)?.isMade && { isMade: true }) }
  const tableIn = (key) => all.get(key.slice(0, key.indexOf('#')))?.tables.get(key)
  /** What a name of another file stands for, by its key there. */
  const farKey = async (file, { source, name, entry }) => {
    const from = await project.resolveFile(source, file)
    if (!from || !all.has(from)) return null
    const key = name === '*' ? await project.exported(from, entry ?? '', lives, true) : ((await project.exported(from, name, lives, true)) ?? (name === 'default' ? `${from}#default` : null))
    return key && { key, entry: name === '*' ? undefined : entry }
  }
  for (const [file, { dresses }] of all)
    for (const { id, prop, parts } of dresses) {
      if (isLost(lives.get(file), lives.get(file).elements.get(id), prop)) continue
      const [own, of, always, over, under] = [new Set(), new Set(), new Set(), new Set(), new Set()]
      const told = { own: [] }
      const outside = parts.findLastIndex(({ given }) => given)
      for (const [at, part] of parts.entries()) {
        const take = (key) => {
          if (!places[key]) return void (told.isCode = true)
          own.add(key)
          if (!part.isMaybe) always.add(key)
          if (at > outside && outside >= 0) over.add(key)
          else if (at < outside) under.add(key)
        }
        if (part.key) take(part.key)
        else if (part.any) of.add(part.any)
        else if (part.given) told.isGiven = true
        else if (part.far) {
          const far = await farKey(file, part.far)
          if (!far) told.isCode = true
          else if (far.entry === null) of.add(far.key)
          else take(far.entry === undefined ? far.key : `${far.key}.${far.entry}`)
        } else told.isCode = true
      }
      for (const key of [...own, ...[...of].flatMap((table) => [...(all.get(table.slice(0, table.indexOf('#')))?.places.values() ?? [])].flatMap((one) => (one.table === table && places[one.key] ? [one.key] : [])))]) if (!places[key].by.includes(id)) places[key].by.push(id)
      told.own = [...own]
      if (always.size < own.size) told.maybe = told.own.filter((key) => !always.has(key))
      if (of.size) told.of = [...of].filter(tableIn)
      if (over.size) told.over = [...over]
      if (under.size) told.under = [...under]
      if (outside >= 0 && outside === parts.length - 1) told.isLast = true
      ;(tags[id] ??= {})[prop] = told
    }
  for (const mod of lives.values()) {
    for (const element of mod.elements?.values() ?? []) {
      const { id, tag } = element
      for (const prop of dressesOf(mod, tag)) (tags[id] ??= {})[prop] ??= { own: [], ...(isLost(mod, element, prop) && { isLost: true }) }
      if (isSafe(mod, tag)) tags[id].style.isSafe = true
      if (tags[id]?.style && isLaidOver(mod, element)) tags[id].style.isOver = true
    }
    for (const component of mod.components?.values() ?? []) for (const id of [component.hands, ...component.passes]) if (tags[id]?.style && isSwapped(component, mod.elements.get(id))) tags[id].style.isSwapped = true
  }
  await project.meetPaints(lives)
  const takes = await takersIn(project, lives, all, tags)
  await tellIcons(project, lives, places, tags, takes)
  const themes = project.paints ? await tellColors(project.paints, lives, all, places) : {}
  return { places, tags, takes, homes: [...lives].flatMap(([file, mod]) => (homeOf(mod) ? [file] : [])), themes }
}

const isShown = (color) => !/^(transparent|inherit|currentColor)$/i.test(color)
/** What the tags of icons say of their look. Any style that they have goes over that, and some take none at all. */
async function tellIcons(project, lives, places, tags, takes) {
  const icons = await iconTags(project, lives)
  for (const [file, mod] of lives)
    for (const element of mod.elements?.values() ?? []) {
      const { id, tag } = element
      const told = icons.get(id)
      if (!told) continue
      const place = { id, prop: TAG, nth: 0, told, says: {}, by: [id] }
      for (const [line, value] of toldBy(element, told)) {
        const isColor = /color$/i.test(line) && project.paints
        const name = value && isColor ? await project.paints.nameAt(file, mod, value) : null
        place.says[line] = name || (value && isSaid(mod, value) && !isHanded(mod, value)) ? 1 : 0
        if (name) place.paints = { [line]: name }
        else if (isColor && project.paints.offered.length && value?.type === 'StringLiteral' && isShown(value.value)) place.plain = { [line]: value.value }
      }
      places[`${id}/${TAG}/0`] = place
      ;(tags[id] ??= {}).style ??= { own: [], ...(!takes[await project.componentKey(tag, mod, lives)] && { isFull: true }) }
    }
}

/** Tells by which names the code says the colours of each style, and where those that change with the theme can be said: the answer is about the tags of components. */
async function tellColors(colors, lives, all, places) {
  const themes = {}
  for (const [file, { places: own }] of all) {
    const live = lives.get(file)
    for (const { key, node, id } of own.values()) {
      if (!places[key]) continue
      const [paints, plain] = [{}, {}]
      for (const line of node.properties) {
        if (line.type !== 'ObjectProperty' || !/color$/.test(aboutOf(String(nameOf(line))).lines[0])) continue
        const name = await colors.nameAt(file, live, line.value)
        if (name) paints[nameOf(line)] = name
        else if (colors.offered.length && line.value.type === 'StringLiteral' && isShown(line.value.value)) plain[nameOf(line)] = line.value.value
      }
      for (const [what, its] of Object.entries({ paints, plain })) if (Object.keys(its).length) places[key][what] = its
      const there = id === undefined ? await colors.themesAt(live, node) : []
      if (there.length) places[key].themes = there
    }
    for (const { owner, node } of colors.groups.length ? (live.elements?.values() ?? []) : []) themes[owner ? `${file}#${owner}` : file] ??= await colors.themesAt(live, node)
  }
  return Object.fromEntries(Object.entries(themes).filter(([, names]) => names.length))
}

/** Whether a style that a component is given takes the place of the one that its tag has: it comes with all else that is handed on, behind that. */
function isSwapped(component, { node }) {
  const { names, takes } = toldIn(component)
  const last = (test) => node.openingElement.attributes.findLastIndex(test)
  return !takes.includes('style') && last(({ type, argument }) => type === 'JSXSpreadAttribute' && names.has(argument.name)) > last(({ name }) => name?.name === 'style')
}

/** Components whose outermost tag gets the style that they are given: by its name, or together with all else that they are told. */
async function takersIn(project, lives, all, tags) {
  const takes = new Map()
  const handing = []
  for (const [file, { dresses }] of all) {
    const mod = lives.get(file)
    for (const component of mod.components.values()) {
      // Where its type says all that it can be told, a style is among that or is none.
      if (settingsIn(mod, component)?.has('style') === false) continue
      const isOuter = (id) => { const element = mod.elements.get(id); return (component.shown?.some((el) => el.id === id) ?? component.root === id) || Boolean(element && isLaidOver(mod, element) && isOuter(element.parent)) }
      // `{...props}` and then a style of its own: that one is all that is left.
      const handed = [mod.elements.get(component.hands)].find((one) => one && isSwapped(component, one))
      const id = handed?.id ?? dresses.find(({ id, prop, parts }) => prop === 'style' && isOuter(id) && parts.some(({ given }) => given === 'style'))?.id
      if (!id) continue
      const { tag } = mod.elements.get(id)
      const { over, under, isLast } = tags[id]?.style ?? {}
      const its = handed ? { isLast: true, ...(attrNode(handed, 'style') && { isSwapped: true }) } : { ...(over && { over }), ...(under && { under }), ...(isLast && { isLast }) }
      const isKnown = dressesOf(mod, tag).length > 0
      const next = isKnown ? null : await project.componentKey(tag, mod, lives)
      // A component of a library gets it by its name, and what it does with all else nobody knows.
      if (isKnown || (!handed && !next)) takes.set(`${file}#${component.name}`, its)
      else if (next) handing.push({ key: `${file}#${component.name}`, next, its, isSame: Boolean(handed) && !its.isSwapped })
    }
  }
  // One may hand it on to another one that does the same.
  for (let size = -1; size !== takes.size; ) {
    size = takes.size
    for (const { key, next, its, isSame } of handing) {
      const far = takes.get(next)
      if (!far || takes.has(key)) continue
      const over = [...new Set([...(its.over ?? []), ...(far.over ?? [])])]
      const under = [...new Set([...(far.under ?? []), ...(its.under ?? [])])]
      takes.set(key, { ...(over.length && { over }), ...(under.length && { under }), ...(its.isLast && far.isLast && { isLast: true }), ...((its.isSwapped || (isSame && far.isSwapped)) && { isSwapped: true }) })
    }
  }
  return Object.fromEntries(takes)
}

/** The table of a file that new styles go to: the one that its tags have the most of theirs from. */
function homeOf(mod) {
  const { tables, dresses } = placesIn(mod)
  const count = ({ key }) => dresses.reduce((sum, { parts }) => sum + parts.filter((part) => part.key?.startsWith(`${key}.`) || part.any === key).length, 0)
  return [...tables.values()].filter(({ isMade, isInside }) => isMade && !isInside).toSorted((a, b) => count(b) - count(a))[0] ?? null
}

/** What tells an edit of a style from others: the style that it is about. */
export const targetOf = ({ file, of, id, prop, nth, born }) => `${file} ${of ?? (born?.entry ? `${born.table}.${born.entry}` : `${id}/${prop}/${nth}`)}`

/**
 * An edit for a place that the editor has found: a style of the code, or a new one for a block.
 * @param {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, isLast?: boolean, isInTag?: boolean, exact?: string[], hidden?: string[] }} way without a number it is a new one for the block `id`. With `isLast` it has to stand behind all that the code puts on for a while,
 *   and with `isInTag` in the tag itself, where it wins over more on the web
 * @param {Record<string, string | null>} css
 * @param {object[]} [planned] edits that are made together with this one
 * @param {string} [color] the name that the app has for the colour in these lines
 */
export async function lookEdit(project, { file, of, id, prop = 'style', nth, isLast, isInTag, exact, hidden }, css, planned = [], color = undefined) {
  const { live, element } = of === undefined ? project.find(id) : { live: project.isModule(file) ? project.live(project.read(file)) : null }
  if (!live || (of === undefined && !element)) return null
  const { places, dresses } = placesIn(live)
  const told = prop === TAG && of === undefined ? await iconTag(project, live, element, () => livesOf(project)) : null
  if (prop === TAG && !(told && Object.keys(css).every((line) => Object.keys(told).some((key) => aboutOf(key).lines[0] === line)))) return null
  // What scrolls throws an error when its own style lays out the content: that is for the style of its inner box.
  const isOfScroll = (id) => dressesOf(live, live.elements.get(id)?.tag ?? '').length > 1
  const isRefused = Object.entries(css).some(([line, value]) => value !== null && /^(align-items|justify-content)$/.test(line))
  const wearsIt = (key) => dresses.some((one) => one.prop === 'style' && one.parts.some((part) => part.key === key) && isOfScroll(one.id))
  if (isRefused && (of === undefined ? prop === 'style' && isOfScroll(id) : wearsIt(`${live.file}#${of}`))) return null
  /** What the code calls the values there. Null where it has no words for a colour that changes with the theme. */
  const words = async (node, at) => {
    const names = told ? [] : await sizesAt(project, live, node, Object.entries(css).flatMap(([line, value]) => (value === null ? [] : [line])))
    const said = project.paints?.tokens.has(color) ? await project.paints.say(live, at, color) : undefined
    if (said === null) return null
    const { text, ...more } = said ?? {}
    for (const [line, value] of text === undefined ? [] : Object.entries(css)) if (/color$/.test(line) && value !== null) names.push([text, value])
    return { ...(names.length && { names }), ...(exact?.length && { exact }), ...(hidden?.length && { hidden }), ...more }
  }
  if (told) {
    const its = await words(null, element.node)
    return its && { file: live.file, id, prop, nth, told, ...its }
  }
  if (of !== undefined || nth !== undefined) {
    const place = places.get(of === undefined ? `${id}/${prop}/${nth}` : `${live.file}#${of}`)
    const its = place?.node ? await words(place.node, place.node) : null
    return its && { file: live.file, ...(of === undefined ? { id, prop, nth } : { of }), ...its }
  }
  const home = homeOf(live)
  const last = isLast && { isLast }
  if (!home || isInTag) {
    // One that has gone from the tag leaves its number free, and the drafts still know it by that.
    const taken = [...numbersIn(live, id, prop).keys(), ...project.edits.flatMap((e) => (e.type === 'look' && e.id === id && e.prop === prop && e.nth !== undefined ? [e.nth] : []))]
    const its = await words(null, element.node)
    return its && { file: live.file, id, prop, nth: 1 + Math.max(-1, ...taken), born: { ...last }, ...its }
  }
  const names = new Map()
  for (const one of dresses) for (const { key } of one.parts) { const place = places.get(key); if (place?.entry) names.set(one.id, [...(names.get(one.id) ?? []), place.entry]) }
  const isOther = (e) => e.born?.entry && e.file === live.file && e.born.table === home.name && !(e.id === id && e.prop === prop)
  const taken = new Set([...home.node.properties.flatMap((p) => p.key?.name ?? p.key?.value ?? []), ...planned.filter(isOther).map(({ born }) => born.entry)])
  const its = await words(null, home.node)
  return its && { file: live.file, id, prop, born: { table: home.name, entry: entryFor(live, element, taken, ({ id }) => names.get(id) ?? []), ...last }, ...its }
}
