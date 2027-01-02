// Code of a fresh widget of a project, with all that it has to be told before it can stand on a page.
import { maker } from '../dart/madeup.js'
import { attempt } from '../dart/spell.js'
import { addressesOf, pictures } from './sampled.js'

/** A picture of somebody else that is there to be used like this, for a project that has none on the web itself. The guide of Flutter shows it too. */
const PICTURE = 'https://picsum.photos/400/300'
const ON_WEB = /(['"])(https?:\/\/[^'"$\s\\]+\.(?:png|jpe?g|webp|gif)(?:\?[^'"$\s\\]*)?)\1/
/** These say what something is, and words alone do not. */
const DATA = /^(int|double|num|DateTime|List|Iterable|Map|Set|Uri|Duration|Object|dynamic)$/

/**
 * @typedef {{ code: string, needs: { component: string, importPath: string, file: string | null }[], isMadeUp: boolean }} Fresh `needs` is what the code takes from elsewhere, beside what comes with Flutter. `file` is the one of the
 * project that has it. `isMadeUp` tells that the widget shows data, and that these are nobody's.
 */

/**
 * @param {import('./project.js').FlutterProject} project
 * @returns {(thing: import('../dart/libraries.js').Thing) => Fresh | null} null for a widget that needs something which only the code knows
 */
export function freshIn(project) {
  const { libraries } = project
  const addressOf = addressesOf(project)
  const files = () => [...project.cache.values()].filter((mod) => mod.unit).map((mod) => project.live(mod))
  let web
  const onWeb = () => (web ??= files().map(({ code }) => ON_WEB.exec(code)?.[2]).find(Boolean) ?? PICTURE)
  /** What the code names, each by the name that it has where it comes from. */
  const named = new Map()
  const nameOf = (thing) => {
    if (!thing.name || thing.name.startsWith('_') || (named.has(thing.name) && named.get(thing.name) !== thing)) return null
    named.set(thing.name, thing)
    return thing.name
  }
  const tool = maker(libraries, { nameOf, files, drawn: (name) => project.drawn(name), isSpare: true, picture: pictures(project, files, onWeb) })
  const isOwn = ({ unit }) => project.isInside(unit.path)
  const isData = ({ required, kind }, { unit }) => {
    if (!required || !kind || kind.makes) return false
    if (DATA.test(kind.name)) return kind.args[0]?.name !== 'Widget'
    const thing = libraries.find(unit, kind.name, kind.prefix)
    return thing?.sort === 'class' && isOwn(thing) && libraries.sortOf(thing) !== 'widget'
  }

  return (thing) => {
    if (thing.isAbstract || !thing.ways.has('')) return null
    named.clear()
    const before = tool.guessed()
    const told = libraries.toldBy(thing)
    // What holds others shows that.
    const held = told.filter(({ name, required }) => !required && /^(child|children)$/.test(name)).flatMap((t) => {
      const text = attempt(() => tool.make(t.kind && { ...t.kind, maybe: false }, thing.unit, { hint: '', owner: thing }))
      return text ? [[t.name, text]] : []
    })
    const code = attempt(() => tool.callOf(thing, '', new Map(held)))
    if (!code) return null
    const isIn = ({ sort, name, members = [] }) => (sort === 'extension' ? members.some((one) => new RegExp(`\\.${one}\\b`).test(code)) : new RegExp(`(?<![\\w$.])${name}\\b`).test(code))
    const needs = [...named.values()].filter((one) => one !== thing && isIn(one) && !project.isFlutters(one)).map((one) => ({ component: one.name, importPath: addressOf(one), file: isOwn(one) ? project.rel(one.unit.path) : null }))
    return needs.some(({ importPath }) => !importPath) ? null : { code, needs, isMadeUp: tool.guessed() > before && told.some((t) => isData(t, thing)) }
  }
}
