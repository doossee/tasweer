// How the blocks of an app on React Native look: what the editor is told of that, and where another look of one goes.
import { entryFor } from '../dubs.js'
import { placesIn } from './places.js'
import { sizesAt } from './sizes.js'
import { saysOf } from './write.js'

const livesOf = (project) => new Map([...project.scan().mods].map(([file, mod]) => [file, project.showOriginal ? mod : project.live(mod)]))
/** What a style goes by in an edit: `styles.card` of a file, or the n-th one in a tag. */
const addressOf = ({ key, id, prop }, file) => (id === undefined ? { file, of: key.slice(file.length + 1) } : { id, prop, nth: Number(key.slice(key.lastIndexOf('/') + 1)) })

/**
 * @typedef {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, says: Record<string, 0 | 1>, by: string[], isMade?: true }} PlaceTold `says` has the names in a style, each with 0 where the code works the value out, and `by` the blocks that
 *   have this style. `isMade` where it is one of a sheet
 * @typedef {{ own: string[], of?: string[], isGiven?: true, isCode?: true }} DressTold what an attribute of a tag names: styles by their keys, tables that it takes any one from, whether something comes from outside, and whether there is more that only the code knows
 * @returns {Promise<{ places: Record<string, PlaceTold>, tags: Record<string, Record<string, DressTold>> }>}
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
      const [own, of] = [new Set(), new Set()]
      const told = { own: [] }
      const take = (key) => (places[key] ? own.add(key) : (told.isCode = true))
      for (const part of parts) {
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
      if (of.size) told.of = [...of].filter(tableIn)
      ;(tags[id] ??= {})[prop] = told
    }
  return { places, tags }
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
 * @param {{ file?: string, of?: string, id?: string, prop?: string, nth?: number, isLast?: boolean, exact?: string[] }} way without a number it is a new one for the block `id`. With `isLast` it has to stand behind all that the code puts on for a while
 * @param {Record<string, string | null>} css
 */
export async function lookEdit(project, { file, of, id, prop = 'style', nth, isLast, exact }, css) {
  const { live, element } = of === undefined ? project.find(id) : { live: project.isModule(file) ? project.live(project.read(file)) : null }
  if (!live || (of === undefined && !element)) return null
  const { places, dresses } = placesIn(live)
  const sizes = async (node) => { const names = await sizesAt(project, live, node, Object.entries(css).flatMap(([line, value]) => (value === null ? [] : [line]))); return { ...(names.length && { names }), ...(exact?.length && { exact }) } }
  if (of !== undefined || nth !== undefined) {
    const place = places.get(of === undefined ? `${id}/${prop}/${nth}` : `${live.file}#${of}`)
    return place?.node ? { file: live.file, ...(of === undefined ? { id, prop, nth } : { of }), ...(await sizes(place.node)) } : null
  }
  const home = homeOf(live)
  const last = isLast && { isLast }
  if (!home) return { file: live.file, id, prop, nth: dresses.find((one) => one.id === id && one.prop === prop)?.parts.filter((part) => part.key?.startsWith(`${id}/${prop}/`)).length ?? 0, born: { ...last }, ...(await sizes(null)) }
  const names = new Map()
  for (const one of dresses) for (const { key } of one.parts) { const place = places.get(key); if (place?.entry) names.set(one.id, [...(names.get(one.id) ?? []), place.entry]) }
  const taken = new Set(home.node.properties.flatMap((p) => p.key?.name ?? p.key?.value ?? []))
  return { file: live.file, id, prop, born: { table: home.name, entry: entryFor(live, element, taken, ({ id }) => names.get(id) ?? []), ...last }, ...(await sizes(null)) }
}
