// How round the corners of a whole app are: of its cards, its buttons and its fields, as the theme says it or as Flutter has it, and of what its code has names for, each with the places where that is written.
import { wayTo } from './paths.js'
import { endsIn, isForm, roundOf, WHOLE } from './rounds.js'
import { isTheme, takes } from './styles.js'
import { argOf, bare } from './values.js'

/** So many names may lead from one to another. */
const DEEP = 24
/**
 * What the theme of an app has a form for. `on` are the widgets that have it from there and `isIn` the code that opens one, `usual` is how round Flutter makes them: with Material 3, and before that. What has no such size is there only when the theme says something of it.
 * @type {Record<string, { on: RegExp, isIn?: RegExp, usual?: [now: string, before: string] }>}
 */
const KINDS = {
  cardTheme: { on: /^Card\b/, usual: ['12', '4'] },
  chipTheme: { on: /^(Action|Choice|Filter|Input|Raw)?Chip\b/, usual: ['8', WHOLE] },
  dialogTheme: { on: /^(Alert|Simple)?Dialog\b/, usual: ['28', '4'] },
  bottomSheetTheme: { on: /^BottomSheet\b/, isIn: /\bshow(Modal)?BottomSheet\b/, usual: ['28', '0'] },
  floatingActionButtonTheme: { on: /^FloatingActionButton\b/, usual: ['16', WHOLE] },
  popupMenuTheme: { on: /^PopupMenuButton\b/, usual: ['4', '2'] },
  listTileTheme: { on: /^(Checkbox|Radio|Switch)?ListTile\b/ },
  snackBarTheme: { on: /^SnackBar\b/ },
  checkboxTheme: { on: /^Checkbox\b/ },
}
/** A card with a line around it has that line in its form, so a theme that says another one would take the line away. */
const LINED = 'Card.outlined'
/** Buttons of Material have a theme for each kind of them. For a person they are one thing. */
const BUTTONS = ['filled', 'elevated', 'outlined', 'text']
const ofButton = (kind) => new RegExp(`^${kind}Button\\b`, 'i')
const ROUND = [WHOLE, '4']
const FIELD = /^(Text(Form)?Field|DropdownButtonFormField)\b/
/** The states of a field that a theme has a form for, the one that a page shows first. */
const STATES = ['enabledBorder', 'border', 'focusedBorder', 'errorBorder', 'focusedErrorBorder', 'disabledBorder']

/**
 * A place where it is written how round something is. `said` is null where only the app knows, and `of` is the name of the constant that has it there.
 * @typedef {{ spot: import('./eye.js').Spot, said: string | null, of?: string }} Corner
 * @typedef {{ classes: string, can: string[], busy: string[], of?: string, usual?: string, isMade?: boolean, isMixed?: boolean, at: { file: string, way: string[], of?: string }[] }} Value one that `isMade` nobody has said anything of, and it is as round as `usual`. One that `isMixed` has places that say different things
 */

/**
 * `tags` are the widgets of the project that go by it, unless they say something else themselves. What is one thing for a person and several in the code has those as its `parts`.
 * @typedef {{ name: string, tags?: string[], isConst?: boolean, values: Partial<Record<import('./eye.js').Mode, Value>>, parts?: Shape[] }} Shape
 */

/**
 * @param {import('./eye.js').Eye} eye
 * @param {ReturnType<import('./eye.js').Eye['ground']>} ground
 * @param {Iterable<string>} names the constants of the project that say with a number how round something is
 * @returns {Shape[]}
 */
export function shapesIn(eye, { tables, bareApps }, names) {
  const { libraries } = eye
  const rounds = new Set(names)
  const placeOf = ({ mod, node }, ...more) => ({ file: mod.file, way: [...wayTo(mod.ast, node), ...more] })

  /** What the theme says by a name. */
  const line = (mode, name, all = tables[mode]) => all.flatMap(({ kind, lines }) => (kind === 'theme' ? lines.filter(([key, { node }]) => key === name && bare(node).type !== 'Null') : []))[0]?.[1] ?? null
  /** What a piece of code leads on to, where that is one thing. */
  const next = (at, mode) => {
    const all = eye.leads(at, mode)
    if (all) return all.length === 1 ? all[0] : null
    // That of a theme which the project makes: `base.cardTheme`.
    return at.node.type === 'Member' ? line(mode, at.node.name, eye.tables(eye.part(at, at.node.value), mode, 'theme')) : null
  }
  const sizeAt = (spot) => roundOf(spot.node, eye.placeOf(spot))
  /** A number for anything may be a constant too, `Dimens.twelve`, and nobody wants another one there when a button gets rounder. */
  const isMeant = (name, spot) => rounds.has(name) || isForm(spot.node) || sizeAt(spot) === null
  /** @returns {Corner[]} */
  const cornersAt = (spot, mode, deep = 0) => {
    const at = { ...spot, node: bare(spot.node) }
    return endsIn(at.node).flatMap(({ node, said }) => {
      if (said) return [{ spot: at, said }]
      const inner = { ...eye.part(at, node), node: bare(node) }
      const to = deep < DEEP ? next(inner, mode) : null
      const name = to && eye.byNode.get(bare(to.node))?.name
      if (!to || (name && !isMeant(name, to))) return [{ spot: at, said: sizeAt(to ?? inner) }]
      return cornersAt(to, mode, deep + 1).map((one) => ({ ...one, of: one.of ?? name }))
    })
  }
  /**
   * Where a thing is told something, `CardThemeData(shape: …)`, or the call that would be told it. What is made of another one, `base.copyWith(…)`, says the last word.
   * @returns {{ said: import('./eye.js').Spot } | { free: import('./eye.js').Spot } | null} null where only the app knows
   */
  const toldIn = (spot, name, mode, deep = 0) => {
    const at = { ...spot, node: bare(spot.node) }
    const e = at.node
    if (!e || deep > DEEP) return null
    if (e.type === 'Call') {
      const arg = argOf(e, name)
      if (arg) return { said: eye.part(at, arg.value) }
      if (e.callee.type === 'Member' && e.callee.name === 'copyWith') {
        const under = toldIn(eye.part(at, e.callee.value), name, mode, deep + 1)
        return under?.said ? under : { free: at }
      }
      if (/^[A-Z.]/.test(at.mod.code[e.callee.start]) && !eye.asked(at, mode).length) return { free: at }
    }
    const to = next(at, mode)
    return to && toldIn(to, name, mode, deep + 1)
  }
  /** Where the theme would be told something that it says nothing of. */
  const freeFor = (mode, name) => {
    const spots = tables[mode].filter(({ kind }) => kind === 'theme').map(({ spot }) => spot)
    const home = spots.findLast(({ node }) => isTheme(node)) ?? spots.findLast(({ node, mod }) => takes(node, mod, name, libraries)) ?? spots.findLast(({ node }) => node.callee.name === 'copyWith')
    if (home) return placeOf(home, name)
    const app = tables[mode].length ? null : bareApps[mode]
    return app?.kind === 'theme' ? placeOf(app.spot, 'theme', name) : null
  }
  /** What the theme says of one kind of widgets: the corners, or where they would be said. Null where neither is known. */
  const ofKind = (mode, name, way) => {
    let spot = line(mode, name)
    if (!spot) {
      const free = freeFor(mode, name)
      return free && { free: { ...free, way: [...free.way, ...way] } }
    }
    for (const [i, key] of way.entries()) {
      const told = toldIn(spot, key, mode)
      if (!told?.said) return told ? { free: placeOf(told.free, ...way.slice(i)) } : { corners: [{ spot, said: null }] }
      spot = told.said
    }
    return { corners: cornersAt(spot, mode) }
  }

  /** One place may say it for several corners. */
  const unique = (places) => [...new Map(places.map((one) => [`${one.file} ${one.way}`, one])).values()]
  const placesIn = (corners) => unique(corners.map(({ spot, of }) => ({ ...placeOf(spot), ...(of && { of }) })))
  /** @param {Corner[]} corners @returns {Value} */
  const valueOf = (corners) => {
    const known = corners.filter(({ said }) => said !== null)
    if (!known.length) return { classes: '', can: [], busy: ['radius'], at: placesIn(corners) }
    const [sizes, homes] = [known.map(({ said }) => said), known.map(({ of }) => of)].map((all) => [...new Set(all)])
    return { classes: sizes.length === 1 ? `rounded-${sizes[0]}` : '', can: ['radius'], busy: [], ...(sizes.length > 1 && { isMixed: true }), ...(homes.length === 1 && homes[0] && { of: homes[0] }), at: placesIn(known) }
  }
  const isOld = (mode) => {
    const told = line(mode, 'useMaterial3')
    return told !== null && eye.isSo(told, mode) === false
  }
  /** @param {(object | null)[]} free @returns {Value | null} */
  const made = (mode, [now, before], free) => {
    const at = unique(free.filter(Boolean))
    return at.length ? { classes: '', can: ['radius'], busy: [], isMade: true, usual: isOld(mode) ? before : now, at } : null
  }

  const elements = eye.mods.flatMap((mod) => [...mod.elements.values()])
  const like = (on) => [...new Set(elements.map(({ tag }) => tag).filter((tag) => on.test(tag)))]
  const isOwn = ({ className }) => Boolean(className?.busy?.includes('radius') || /(^|\s)rounded-/.test(className?.classes ?? ''))
  /** Whether some of these are as round as the theme says, and not as they say themselves. */
  const isWorn = (on) => elements.some((one) => on.test(one.tag) && !isOwn(one))
  const valuesBy = (find) => Object.fromEntries(['light', 'dark'].map((mode) => [mode, find(mode)]).filter(([, value]) => value))

  const ofTheme = Object.entries(KINDS).map(([name, { on, isIn, usual }]) => {
    const tags = like(on)
    const isUsed = usual && !tags.includes(LINED) && (isWorn(on) || (isIn && eye.mods.some(({ code }) => isIn.test(code))))
    return {
      name,
      tags,
      values: valuesBy((mode) => {
        const found = ofKind(mode, name, ['shape'])
        return found?.corners ? valueOf(found.corners) : isUsed && found ? made(mode, usual, [found.free]) : null
      }),
    }
  })
  /** What several kinds come to for a person, for whom they are one thing. @param {Value[]} values */
  const together = (values) => {
    const known = values.filter(({ busy }) => !busy.length)
    if (!known.length) return values[0] ?? null
    const at = unique(known.flatMap((value) => value.at))
    if (known.every((value) => value.isMade)) return { ...known[0], at }
    const sizes = new Set(known.map(({ classes, usual, isMixed }) => (isMixed ? '' : classes || `rounded-${usual}`)))
    const [size] = sizes
    const of = known.every((value) => value.of === known[0].of) && known[0].of
    return { classes: sizes.size > 1 ? '' : size, can: ['radius'], busy: [], ...((sizes.size > 1 || !size) && { isMixed: true }), ...(of && { of }), at }
  }
  const kinds = BUTTONS.flatMap((kind) => {
    const [name, on] = [`${kind}ButtonTheme`, ofButton(kind)]
    const told = valuesBy((mode) => ofKind(mode, name, ['style', 'shape']))
    // The corners of one that is only a text are seen while it is pressed.
    const isMeant = Object.values(told).some(({ corners }) => corners) || (kind !== 'text' && isWorn(on))
    return isMeant ? [{ name, tags: like(on), values: valuesBy((mode) => (told[mode]?.corners ? valueOf(told[mode].corners) : made(mode, ROUND, [told[mode]?.free]))) }] : []
  })
  const buttons = {
    name: 'buttons',
    tags: kinds.flatMap(({ tags }) => tags),
    values: valuesBy((mode) => together(kinds.flatMap(({ values }) => values[mode] ?? []))),
    ...(kinds.length > 1 && { parts: kinds }),
  }
  const fields = {
    name: 'inputDecorationTheme',
    tags: like(FIELD),
    values: valuesBy((mode) => {
      const spot = line(mode, 'inputDecorationTheme')
      const states = spot ? STATES.map((state) => toldIn(spot, state, mode)?.said).map((said) => (said ? cornersAt(said, mode).filter((one) => one.said !== null) : [])) : []
      const [shown] = states.slice(0, 2).filter((corners) => corners.length)
      if (!shown) return null
      // The other states are as round as the one that is seen, unless somebody has meant them to be otherwise.
      const gist = (corners) => String([...new Set(corners.map(({ said }) => said))])
      return valueOf(states.filter((corners) => gist(corners) === gist(shown)).flat())
    }),
  }
  const constants = [...eye.constants.values()].flatMap(({ name, spot }) => {
    if (!(rounds.has(name) || isForm(spot.node))) return []
    const corners = cornersAt(spot, 'light')
    // What goes by the name of another one is changed there.
    if (corners.some(({ of, said }) => of || said === null)) return []
    const value = valueOf(corners)
    return [{ name, isConst: true, values: { light: value, dark: value } }]
  })
  const [card, ...others] = ofTheme
  return [card, buttons, fields, ...others, ...constants].filter(({ values }) => Object.keys(values).length)
}
