// How the blocks of an app on React Native look: what the editor is told of that, and where another look of one goes.
import { attrNode } from '../attrs.js'
import { entryFor } from '../dubs.js'
import { homeOf as ownerOf, wayFrom } from '../homes.js'
import { nameOf } from '../looks.js'
import { settingsIn, toldIn } from '../parse.js'
import { iconTag, iconTags, isHanded, toldBy } from './iconlook.js'
import { numbersIn, placesIn } from './places.js'
import { sizesAt } from './sizes.js'
import { aboutOf } from './styles.js'
import { dressesOf, isLaidOver, isLost, isSafe, isScroll, takesObject } from './tags.js'
import { isSaid, saysOf } from './write.js'

const livesOf = (project) => new Map([...project.scan().mods].map(([file, mod]) => [file, project.showOriginal ? mod : project.live(mod)]))
/** The place where the tag of an icon says how it looks. */
const TAG = 'tag'
/** What a style goes by in an edit: `styles.card` of a file, or the n-th one in a tag. */
const addressOf = ({ key, id, prop }, file) => (id === undefined ? { file, of: key.slice(file.length + 1) } : { id, prop, nth: Number(key.slice(key.lastIndexOf('/') + 1)) })

/**
 * @typedef {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, says: Record<string, 0 | 1>, by: string[], isMade?: true, told?: Record<string, string>, paints?: Record<string, string>, plain?: Record<string, string>, themes?: string[], isScroll?: true }} PlaceTold `says` has the names in a style, each with 0 where the
 *   code works the value out, and `by` the blocks that have this style. `isMade` where it is one of a sheet, `paints` are the colours that the app has names for, `plain` those that stand there by themselves although the app has names for others,
 *   and `themes` the names that change with its theme and can be said there. One with `isScroll` is put on something that scrolls, and must not say how the content of that is laid out. An icon is `told` its look by settings of its tag, here by the names that a style has for the same
 * @typedef {{ over?: string[], under?: string[], isLast?: true, isSwapped?: true, isScroll?: true, isObject?: true }} OutsideTold what becomes of a style that comes from outside: `over` are those that go over it, and `under` those that it goes over. `isLast` where nothing at all
 *   goes over it, and with `isSwapped` nothing else is left once there is one: `style={styles.card} {...rest}`. `isScroll` where it is for something that scrolls, and has a style of its own for what is in it. One that
 *   `isObject` takes only one object, and would lose all of a list
 * @typedef {{ own: string[], maybe?: string[], of?: string[], isGiven?: true, from?: string[], isCode?: true, isSafe?: true, isOver?: true, isLost?: true, isFull?: true, isScroll?: true } & OutsideTold} DressTold what an attribute of a tag names: styles by their keys, `maybe` those that the code only puts on for a while, tables that it takes any one from, whether something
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
  const met = new Map()
  /** What a name of another file stands for there. */
  const meantIn = async (file, source, name, entry) => {
    const from = await project.resolveFile(source, file)
    if (!from || !all.has(from)) return null
    return name === '*' ? project.exported(from, entry ?? '', lives, true) : ((await project.exported(from, name, lives, true)) ?? (name === 'default' ? `${from}#default` : null))
  }
  /** The same by its key. */
  const farKey = async (file, { source, name, entry }) => {
    const asked = [file, source, name, name === '*' ? entry : ''].join('\0')
    if (!met.has(asked)) met.set(asked, await meantIn(file, source, name, entry))
    const key = met.get(asked)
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
        else if (part.given) Object.assign(told, { isGiven: true, from: [...new Set([...(told.from ?? []), part.given])] })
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
  // One that is a part of another style, or that a component is told by some other name, goes along with every change of it.
  for (const [file, { uses }] of all)
    for (const use of uses) {
      const its = use.far ? await farKey(file, use.far) : null
      const key = its ? (its.entry ? `${its.key}.${its.entry}` : its.entry === undefined && its.key) : use.key
      const table = its?.entry === null ? its.key : use.any
      const meant = table ? [...(all.get(table.slice(0, table.indexOf('#')))?.places.values() ?? [])].flatMap((one) => (one.table === table ? [one.key] : [])) : [key]
      for (const one of meant) if (places[one] && !places[one].by.includes(use.id)) places[one].by.push(use.id)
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
  for (const mod of lives.values())
    for (const { id, tag } of mod.elements?.values() ?? []) {
      const its = tags[id]?.style
      if (!its || !(isScroll(mod, tag) || takes[await project.componentKey(tag, mod, lives)]?.isScroll)) continue
      its.isScroll = true
      for (const [key, place] of Object.entries(places)) if (its.own.includes(key) || its.of?.some((table) => key.startsWith(`${table}.`))) place.isScroll = true
    }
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
      const dress = handed ? undefined : dresses.find(({ id, prop, parts }) => prop === 'style' && isOuter(id) && parts.some(({ given }) => given === 'style'))
      const element = handed ?? mod.elements.get(dress?.id)
      if (!element) continue
      const { id, tag } = element
      const { over, under, isLast } = tags[id]?.style ?? {}
      const isKnown = dressesOf(mod, tag).length > 0
      const its = { ...(handed ? { isLast: true, ...(attrNode(handed, 'style') && { isSwapped: true }) } : { ...(over && { over }), ...(under && { under }), ...(isLast && { isLast }) }), ...(isScroll(mod, tag) && { isScroll: true }), ...(takesObject(mod, element, dress) && { isObject: true }) }
      const next = isKnown ? null : await project.componentKey(tag, mod, lives)
      // A component of a library gets it by its name, and what it does with all else nobody knows.
      if (isKnown || (!handed && !next)) takes.set(`${file}#${component.name}`, its)
      else if (next) handing.push({ key: `${file}#${component.name}`, next, its, isSame: Boolean(handed) && !its.isSwapped, isAsIs: takesObject(mod, element, dress, true) })
    }
  }
  // One may hand it on to another one that does the same.
  for (let size = -1; size !== takes.size; ) {
    size = takes.size
    for (const { key, next, its, isSame, isAsIs } of handing) {
      const far = takes.get(next)
      if (!far || takes.has(key)) continue
      const over = [...new Set([...(its.over ?? []), ...(far.over ?? [])])]
      const under = [...new Set([...(far.under ?? []), ...(its.under ?? [])])]
      takes.set(key, { ...(over.length && { over }), ...(under.length && { under }), ...(its.isLast && far.isLast && { isLast: true }), ...((its.isSwapped || (isSame && far.isSwapped)) && { isSwapped: true }), ...(far.isScroll && { isScroll: true }), ...((its.isObject || (far.isObject && isAsIs)) && { isObject: true }) })
    }
  }
  return Object.fromEntries(takes)
}

/**
 * The table of a file that new styles go to: the one that its tags have the most of theirs from.
 * @param {object} [element] the tag that asks for the new one: there the name of the table may mean something else, or the table may not be made yet when the tag is
 */
function homeOf(mod, element) {
  const { tables, dresses } = placesIn(mod)
  const count = ({ key }) => dresses.reduce((sum, { parts }) => sum + parts.filter((part) => part.key?.startsWith(`${key}.`) || part.any === key).length, 0)
  const way = element ? wayFrom(mod.ast.program, element.node) : []
  const isThere = ({ name, whole }) => !element || (!ownerOf(way, name) && (whole.end < element.node.start || way.some(({ type }) => /Function|Method|^Class/.test(type))))
  return [...tables.values()].filter((table) => table.isOpen && isThere(table)).toSorted((a, b) => count(b) - count(a))[0] ?? null
}

/** What tells an edit of a style from others: the style that it is about. */
export const targetOf = ({ file, of, id, prop, nth, born }) => `${file} ${of ?? (born?.entry ? `${born.table}.${born.entry}` : `${id}/${prop}/${nth}`)}`

/**
 * An edit for a place that the editor has found: a style of the code, or a new one for a block.
 * @param {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, isLast?: boolean, isInTag?: boolean, exact?: string[], hidden?: string[], taken?: string[] }} way without a number it is a new one for the block `id`. With `isLast` it has to stand behind all that the code puts on for a while,
 *   and with `isInTag` in the tag itself, where it wins over more on the web
 * @param {Record<string, string | null>} css
 * @param {object[]} [planned] edits that are made together with this one
 * @param {string} [color] the name that the app has for the colour in these lines
 */
export async function lookEdit(project, { file, of, id, prop = 'style', nth, isLast, isInTag, exact, hidden, taken }, css, planned = [], color = undefined) {
  const { live, element } = of === undefined ? project.find(id) : { live: project.isModule(file) ? project.live(project.read(file)) : null }
  if (!live || (of === undefined && !element)) return null
  const { places, dresses } = placesIn(live)
  const told = prop === TAG && of === undefined ? await iconTag(project, live, element, () => livesOf(project)) : null
  if (prop === TAG && !(told && Object.keys(css).every((line) => Object.keys(told).some((key) => aboutOf(key).lines[0] === line)))) return null
  // What scrolls throws an error when its own style lays out the content: that is for the style of its inner box.
  if (prop === 'style' && Object.entries(css).some(([line, value]) => value !== null && /^(align-items|justify-content)$/.test(line)) && (await isOfScroll(project, { live, element, ...(of !== undefined && { key: `${live.file}#${of}` }) }))) return null
  /** What the code calls the values there. Null where it has no words for a colour that changes with the theme. */
  const words = async (node, at) => {
    const names = told ? [] : await sizesAt(project, live, node, Object.entries(css).flatMap(([line, value]) => (value === null ? [] : [line])))
    const said = project.paints?.tokens.has(color) ? await project.paints.say(live, at, color) : undefined
    if (said === null) return null
    const { text, ...more } = said ?? {}
    for (const [line, value] of text === undefined ? [] : Object.entries(css)) if (/color$/.test(line) && value !== null) names.push([text, value])
    return { ...(names.length && { names }), ...(exact?.length && { exact }), ...(hidden?.length && { hidden }), ...(taken?.length && { taken }), ...more }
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
  const home = homeOf(live, element)
  const isObject = prop === 'style' && Boolean(attrNode(element, prop)) && Boolean((await looksFor(project)).takes[await project.componentKey(element.tag, live, livesOf(project))]?.isObject)
  const last = { ...(isLast && { isLast }), ...(isObject && { isObject }) }
  if (!home || isInTag) {
    // One that has gone from the tag leaves its number free, and the drafts still know it by that.
    const taken = [...numbersIn(live, id, prop).keys(), ...project.edits.flatMap((e) => (e.type === 'look' && e.id === id && e.prop === prop && e.nth !== undefined ? [e.nth] : []))]
    const its = await words(null, element.node)
    return its && { file: live.file, id, prop, nth: 1 + Math.max(-1, ...taken), born: { ...last }, ...its }
  }
  const names = new Map()
  for (const one of dresses) for (const { key } of one.parts) { const place = places.get(key); if (place?.entry) names.set(one.id, [...(names.get(one.id) ?? []), place.entry]) }
  /** The drafts know a style by its name as well, and one that has gone may be had again only by the tag that was the only one to have it. */
  const isOwn = (entry) => { const all = placesIn(project.read(live.file)).dresses.filter(({ parts }) => parts.some(({ key }) => key === `${home.key}.${entry}`)); return all.length === 1 && all[0].id === id && all[0].prop === prop }
  const draftOf = (e) => {
    if (e.type !== 'look' || e.file !== live.file) return []
    if (e.born?.entry) return e.born.table === home.name && !(e.id === id && e.prop === prop) ? [e.born.entry] : []
    const entry = e.of?.startsWith(`${home.name}.`) ? e.of.slice(home.name.length + 1) : null
    return entry && !isOwn(entry) ? [entry] : []
  }
  const busy = new Set([...home.node.properties.flatMap((p) => p.key?.name ?? p.key?.value ?? []), ...[...project.edits, ...planned].flatMap(draftOf)])
  const its = await words(null, home.node)
  return its && { file: live.file, id, prop, born: { table: home.name, entry: entryFor(live, element, busy, ({ id }) => names.get(id) ?? []), ...last }, ...its }
}

/** What the own style of a tag says, line by line. Where an app has classes as well, those do not count on a phone then, whatever the browser shows. */
export function linesTold(mod, { id }) {
  const { places, dresses } = placesIn(mod)
  const parts = dresses.flatMap((dress) => (dress.id === id && dress.prop === 'style' ? dress.parts : []))
  const names = parts.flatMap(({ key }) => Object.keys((places.get(key)?.node && saysOf(mod, places.get(key).node)) ?? {}))
  return [...new Set(names.flatMap((name) => aboutOf(name).lines))]
}

/** Whether a style is that of something that scrolls: of a tag, or of a component that hands it on to one. */
async function isOfScroll(project, { live, element, key }) {
  const { tags, takes, places } = await looksFor(project)
  return key === undefined ? Boolean(tags[element.id]?.style?.isScroll || isScroll(live, element.tag) || takes[await project.componentKey(element.tag, live, livesOf(project))]?.isScroll) : Boolean(places[key]?.isScroll)
}
