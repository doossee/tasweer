// How the blocks of an app on React Native look: what the editor is told of that, and where another look of one goes.
import { entryFor } from '../dubs.js'
import { placesIn } from './places.js'
import { sizesAt } from './sizes.js'
import { dressesOf, isLaidOver, isLost, isSafe } from './tags.js'
import { saysOf } from './write.js'

const livesOf = (project) => new Map([...project.scan().mods].map(([file, mod]) => [file, project.showOriginal ? mod : project.live(mod)]))
/** What a style goes by in an edit: `styles.card` of a file, or the n-th one in a tag. */
const addressOf = ({ key, id, prop }, file) => (id === undefined ? { file, of: key.slice(file.length + 1) } : { id, prop, nth: Number(key.slice(key.lastIndexOf('/') + 1)) })

/**
 * @typedef {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, says: Record<string, 0 | 1>, by: string[], isMade?: true }} PlaceTold `says` has the names in a style, each with 0 where the code works the value out, and `by` the blocks that
 *   have this style. `isMade` where it is one of a sheet
 * @typedef {{ own: string[], maybe?: string[], of?: string[], isGiven?: true, isCode?: true, isSafe?: true, isOver?: true, isLost?: true }} DressTold what an attribute of a tag names: styles by their keys, `maybe` those that the code only puts on for a while, tables that it takes any one from, whether something comes from
 *   outside, and whether there is more that only the code knows. A tag that could have a style but has none names nothing. `isOver` is one that stands in the place of the tag around it, `<Link asChild>`, and lays its look over
 *   that of the other, and with `isLost` nothing comes of what it says itself
 * `takes` are the components that put a style which they are given on their own outermost tag.
 * @returns {Promise<{ places: Record<string, PlaceTold>, tags: Record<string, Record<string, DressTold>>, takes: string[] }>}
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
      const [own, of, always] = [new Set(), new Set(), new Set()]
      const told = { own: [] }
      for (const part of parts) {
        const take = (key) => { if (!places[key]) told.isCode = true; else if (own.add(key) && !part.isMaybe) always.add(key) }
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
      ;(tags[id] ??= {})[prop] = told
    }
  for (const mod of lives.values())
    for (const element of mod.elements?.values() ?? []) {
      const { id, tag } = element
      for (const prop of dressesOf(mod, tag)) (tags[id] ??= {})[prop] ??= { own: [], ...(isLost(mod, element, prop) && { isLost: true }) }
      if (isSafe(mod, tag)) tags[id].style.isSafe = true
      if (tags[id]?.style && isLaidOver(mod, element)) tags[id].style.isOver = true
    }
  return { places, tags, takes: await takersIn(project, lives, all) }
}

/** Components whose outermost tag gets the style that they are given: by its name, or together with all else that they are told. */
async function takersIn(project, lives, all) {
  const takes = new Set()
  const handing = []
  for (const [file, { dresses }] of all) {
    const mod = lives.get(file)
    for (const component of mod.components.values()) {
      const key = `${file}#${component.name}`
      const isOuter = (id) => { const element = mod.elements.get(id); return (component.shown?.some((el) => el.id === id) ?? component.root === id) || Boolean(element && isLaidOver(mod, element) && isOuter(element.parent)) }
      if (dresses.some(({ id, prop, parts }) => prop === 'style' && isOuter(id) && parts.some(({ given }) => given === 'style'))) takes.add(key)
      const outer = component.hands && !component.takes.includes('style') ? mod.elements.get(component.hands) : null
      // `{...props}` and then a style of its own: that one is all that is left.
      if (outer && !outer.node.openingElement.attributes.slice(outer.node.openingElement.attributes.findIndex(({ type }) => type === 'JSXSpreadAttribute')).some(({ name }) => name?.name === 'style')) handing.push({ key, mod, tag: outer.tag })
    }
  }
  const to = new Map()
  for (const { key, mod, tag } of handing) {
    if (dressesOf(mod, tag).length) takes.add(key)
    else to.set(key, await project.componentKey(tag, mod, lives))
  }
  // One may hand it on to another one that does the same.
  for (let size = -1; size !== takes.size; ) {
    size = takes.size
    for (const [key, next] of to) if (takes.has(next)) takes.add(key)
  }
  return [...takes]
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
 * @param {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, isLast?: boolean, isInTag?: boolean, exact?: string[] }} way without a number it is a new one for the block `id`. With `isLast` it has to stand behind all that the code puts on for a while,
 *   and with `isInTag` in the tag itself, where it wins over more on the web
 * @param {Record<string, string | null>} css
 */
export async function lookEdit(project, { file, of, id, prop = 'style', nth, isLast, isInTag, exact }, css) {
  const { live, element } = of === undefined ? project.find(id) : { live: project.isModule(file) ? project.live(project.read(file)) : null }
  if (!live || (of === undefined && !element)) return null
  const { places, dresses } = placesIn(live)
  // What scrolls throws an error when its own style lays out the content: that is for the style of its inner box.
  const isOfScroll = (id) => dressesOf(live, live.elements.get(id)?.tag ?? '').length > 1
  const isRefused = Object.entries(css).some(([line, value]) => value !== null && /^(align-items|justify-content)$/.test(line))
  const wearsIt = (key) => dresses.some((one) => one.prop === 'style' && one.parts.some((part) => part.key === key) && isOfScroll(one.id))
  if (isRefused && (of === undefined ? prop === 'style' && isOfScroll(id) : wearsIt(`${live.file}#${of}`))) return null
  const sizes = async (node) => { const names = await sizesAt(project, live, node, Object.entries(css).flatMap(([line, value]) => (value === null ? [] : [line]))); return { ...(names.length && { names }), ...(exact?.length && { exact }) } }
  if (of !== undefined || nth !== undefined) {
    const place = places.get(of === undefined ? `${id}/${prop}/${nth}` : `${live.file}#${of}`)
    return place?.node ? { file: live.file, ...(of === undefined ? { id, prop, nth } : { of }), ...(await sizes(place.node)) } : null
  }
  const home = homeOf(live)
  const last = isLast && { isLast }
  if (!home || isInTag) return { file: live.file, id, prop, nth: dresses.find((one) => one.id === id && one.prop === prop)?.parts.filter((part) => part.key?.startsWith(`${id}/${prop}/`)).length ?? 0, born: { ...last }, ...(await sizes(null)) }
  const names = new Map()
  for (const one of dresses) for (const { key } of one.parts) { const place = places.get(key); if (place?.entry) names.set(one.id, [...(names.get(one.id) ?? []), place.entry]) }
  const taken = new Set(home.node.properties.flatMap((p) => p.key?.name ?? p.key?.value ?? []))
  return { file: live.file, id, prop, born: { table: home.name, entry: entryFor(live, element, taken, ({ id }) => names.get(id) ?? []), ...last }, ...(await sizes(null)) }
}
