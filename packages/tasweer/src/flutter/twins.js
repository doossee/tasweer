// One place of a widget gets a look of its own in an app: a copy of its class, which only this place shows. For sites ../twins.js does that.
import { blocksOf, freeName, isHeld, knownBy, openName } from '../dart/twin.js'
import { EditError } from '../errors.js'
import { bornId, missing } from '../ids.js'
import { newId } from '../project.js'
import { fileOf } from '../renames.js'
import { placeIn } from '../twins.js'

/** So many lines are still easy to have twice. */
const SHORT = 60
/** Whether a widget has work to do beside showing something: it remembers what has been pressed, or asks for data. */
const isBusy = ({ code, components }, name) => {
  const { states, start, end } = components.get(name)
  return states.length > 0 || code.slice(start, end).split('\n').length > SHORT
}

/** The widget that some places show, which has to be the same for all of them. */
function shownAt(project, lives, ids) {
  const shown = ids.map((id) => {
    const live = lives.get(fileOf(id))
    const el = live?.elements.get(id)
    if (!el) throw missing(id)
    return { id, live, el, key: project.keyOfThing(el.thing) }
  })
  const [{ key, el }] = shown
  const [file, name] = key?.split('#') ?? []
  const home = lives.get(file)
  if (!home?.components.has(name) || shown.some((one) => one.key !== key)) throw new EditError('Отдельного вида для этого места в коде не задать. Поручите это Claude.')
  return { shown, key, file, name, home, prefix: placeIn(openName(el.owner ?? '').replace(/Widget$/, ''), openName(name)) }
}

/** Says why a widget can have no copy for some places, if that is so. */
function whyOne(lives, { home, name, shown }) {
  const { isKnown, keys } = knownBy(lives.values(), home, name)
  if (isKnown) return `Остальной код узнаёт ${openName(name)} по его классу, и отдельная копия работала бы не так. Поручите это Claude.`
  return shown.some(({ el }) => isHeld(el, keys)) ? `К этому месту обращается другой код, и с отдельной копией ${openName(name)} он бы его не нашёл. Поручите это Claude.` : null
}

/**
 * Gives the places `ids`, all of which show the same widget, a copy of it. What is to be changed may come from another widget that it is made of, and `inside` leads on to that: each is a block in the code of the one before.
 * @param {import('./project.js').FlutterProject} project
 * @param {{ ids: string[], inside?: string[] }} input
 * @returns {Promise<{ files: string[], key: string, born: Record<string, string>, by?: string }>} `key` is the widget that these places show now, `born` says for each block of those that were copied which one it is in the copy, and `by` is a widget around them that goes on to be the same everywhere
 */
export async function detach(project, { ids, inside = [] }) {
  const livesNow = () => new Map([...project.scan().mods].map(([file, mod]) => [file, project.live(mod)]))
  const lives = livesNow()
  const all = [ids, ...inside.map((id) => [id])]
  const levels = all.map((places) => shownAt(project, lives, places))
  const why = whyOne(lives, levels.at(-1))
  if (why) throw new EditError(why)
  // What does more than show something stays one, and then the copy is for all the places where that stands.
  const isOne = (level) => {
    if (isBusy(level.home, level.name)) return true
    try {
      return !blocksOf(level.home, level.name).length || Boolean(whyOne(lives, level))
    } catch (error) {
      if (error instanceof EditError) return true
      throw error
    }
  }
  const at = levels.slice(0, -1).findLastIndex(isOne)
  const pair = newId()
  const files = new Set()
  const stage = async (edit) => (await project.stage({ ...edit, pair })).files.forEach((file) => files.add(file))
  const born = {}
  let [places, prefix, key] = [all[at + 1], null, null]
  for (const next of [...all.slice(at + 2).flat(), null]) {
    const mods = livesNow()
    const { shown, file, name, home, prefix: first } = shownAt(project, mods, places)
    prefix ??= first
    const isTaken = (one) => project.libraries.find(home.unit, one) || shown.some(({ live }) => project.libraries.find(live.unit, one)) || [...mods.values()].some(({ components }) => components.has(one))
    const own = openName(name)
    // What is a copy for this place already, or called after it, needs no second word for it.
    const as = freeName((name.startsWith('_') ? '_' : '') + (own.startsWith(prefix) ? own : prefix + own), isTaken)
    const order = blocksOf(home, name)
    // A page may be older than the code.
    if (next && !order.includes(next)) throw missing(next)
    await stage({ type: 'twin', file, name, as })
    const { uid } = project.edits.findLast((e) => e.type === 'twin' && e.file === file && e.as === as)
    key = `${file}#${as}`
    for (const { id, live } of shown) {
      // A file that is a part of the same library knows it already.
      const isKnown = project.libraries.find(project.live(project.read(live.file)).unit, as)
      await stage({ type: 'swap', id, name, component: as, importPath: isKnown ? null : project.uriOf(file), quiet: true })
    }
    order.forEach((id, n) => (born[id] = bornId(file, uid, n)))
    places = [born[next]]
  }
  return { files: [...files], key, born, ...(at >= 0 && { by: levels[at].key }) }
}
