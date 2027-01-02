// Runs in the page of a Flutter app that is open in Tasweer. The app tells a box of the page for each widget of the project, and here they become what a person sees: what only keeps others apart is the gap of
// a row, a copy of a component looks like what in it wears the look, and a block that is several widgets in the code is one. Nothing here knows of the page itself: see mirror.js for that.
(() => {
  /**
   * @typedef {object} Widget what the project knows of one, see `Place` in ../shadow.js
   * @typedef {{ test: RegExp, keys: number[], as?: [string, string], isNew?: boolean }} Lent something of a look that is tried on at a box, and the boxes that wear it. `as` turns the name of it into the one
   *   that they have for it. Of something that `isNew` the code knows nothing yet, and a box around that one is going to say it
   */
  /**
   * @typedef {object} Box
   * @property {number} key
   * @property {number} parent the key of the box around it, or 0
   * @property {number} x @property {number} y @property {number} width @property {number} height
   * @property {string} css its look, as `name:value;name:value`
   * @property {string | null} text
   * @property {number[] | null} margin top, right, bottom, left
   * @property {number} fixed 1 when something around it says how wide it is, and 2 more for how high
   * @property {Widget[]} widgets those that are this box, from the outside in
   * @property {Lent[]} [lends]
   * @property {[name: string, said: string][]} [also] what it has of the look from those that wear it
   * @property {[property: string, copy: Widget][]} [lent] the last of its widgets that each of those properties is a matter of
   */

  /**
   * What the project knows of the widget that its code makes at a place.
   * @param {Map<number, Record<string, Map<string, Widget>>>} versions the numbers of the code, and what was where in its files then
   * @param {{ file: string, place: string, name: string }} made
   * @param {number} version the code that has made it
   * @param {number} [newest] the code that runs. What is made once for the whole app, `const Text('…')`, is the very same thing again where that code has it at the same place, and only says which one was the
   *   first to have it. But the block that it is a part of may be made of other widgets by now
   * @returns {Widget | null}
   */
  function madeAt(versions, made, version, newest = version) {
    // What has not changed for that long is still at the place where it was.
    const found = (versions.get(version) ?? versions.values().next().value)?.[made.file]?.get(made.place)
    // Something that was kept from an older code may point at another widget by now.
    if (!found || found.tag.split('.')[0] !== made.name.replace(/<.*/, '')) return null
    const now = newest !== version && versions.has(newest) ? madeAt(versions, made, newest) : null
    return now?.sum === found.sum ? now : { ...found, file: made.file, from: version }
  }

  /** So little may two sizes differ and still be one. */
  const HAIR = 0.5
  /** An empty box between others. One that has come from a package, `16.verticalSpace`, has no widget of the project, and the app knows it by itself. */
  const isRoom = ({ widgets, css }) => (widgets.length ? Boolean(widgets.at(-1).gap) : css.includes('--tasweer-room'))
  const isFill = ({ widgets }) => Boolean(widgets.at(-1)?.row)
  /**
   * What keeps the widgets of a row apart may be widgets as well: the code puts one between all of them, or there are empty boxes in it. The first is no element here, but only the gap of that row.
   * The others are elements too, for a hand to find each of them, and they are the gap of their row where they are all as large.
   * @returns what is left without the first, each row with the `spaces` in it: what stands between two of its blocks each time
   */
  function spaced(boxes) {
    const held = new Map()
    for (const box of boxes) held.has(box.parent) ? held.get(box.parent).push(box) : held.set(box.parent, [box])
    for (const row of boxes) {
      const kids = held.get(row.key) ?? []
      const isFilled = kids.some(isFill)
      if (!isFilled && !row.widgets.some(({ apart }) => apart)) continue
      const ends = []
      const strips = []
      let last = null
      let open = []
      for (const box of kids) {
        box.isRoom = isRoom(box)
        if (isFilled ? isFill(box) : box.isRoom) open.push(box)
        else {
          if (last) strips.push({ last, box, open })
          else ends.push(...open)
          ;[last, open] = [box, []]
        }
      }
      ends.push(...open)
      const [first] = strips
      row.isAcross = row.css.includes('flex-direction:') ? row.css.includes('flex-direction:row') : Boolean(first && first.box.y < first.last.y + first.last.height - 1 && first.last.y < first.box.y + first.box.height - 1)
      // Those that the code puts between all things are as large everywhere.
      const all = strips.flatMap(({ open }) => (isFilled ? open.map((box) => [box]) : open.length ? [open] : []))
      const sizes = all.map((open) => open.reduce((sum, { width, height }) => sum + (row.isAcross ? width : height), 0))
      if (sizes.length && Math.max(...sizes) - Math.min(...sizes) < HAIR) row.gap = sizes[0]
      // What a loop has behind the last of its blocks is one of those that stand between them.
      const what = ({ widgets }) => widgets.map(({ id }) => id).join(' ')
      const between = new Set(all.flat().map(what))
      row.spaces = [...all, ...ends.flatMap((box) => (what(box) && between.has(what(box)) ? [[box]] : []))].map((open) => open.map(({ key }) => key))
    }
    return boxes.filter((box) => !isFill(box))
  }

  /** What each property of a look is in a style, the way that the app tells it and the way that the editor tries it on. */
  const BORDER = 'border(-(top|right|bottom|left))?(-(width|color|style))?'
  const CORNER = 'border-(\\w+-\\w+-)?radius'
  const STYLE = Object.fromEntries(Object.entries({
    bg: 'background-color', bgAt: 'background-position', color: 'color', radius: CORNER, borderWidth: BORDER, borderColor: BORDER, shadow: 'box-shadow', opacity: 'opacity',
    p: 'padding(-\\w+)?|--taken', m: 'margin(-\\w+)?', w: 'width', h: 'height', size: 'width|height', minW: 'min-width', maxW: 'max-width', minH: 'min-height', maxH: 'max-height', aspect: 'aspect-ratio',
    typo: 'font-(family|size|weight|style)|line-height|letter-spacing', fontSize: 'font-size|line-height', weight: 'font-weight', leading: 'line-height', tracking: 'letter-spacing', italic: 'font-style', line: 'text-decoration-line', align: 'text-align',
    gap: '(row|column)-gap', direction: 'flex-direction', justify: 'justify-content', items: 'align-items', fit: 'object-fit', fitAt: 'object-position', innerAt: 'offset-anchor', selfAt: 'offset-position',
    stretch: 'flex(-(grow|shrink|basis))?', top: 'top', right: 'right', bottom: 'bottom', left: 'left',
  }).map(([property, names]) => [property, new RegExp(`^(${names})$`)]))
  /** The same for all that a box around a widget may say, by the kinds of it that `lacks` names. Where a block has a part of them, the others stand there by their own names. */
  const MADE = Object.fromEntries(Object.entries({
    paint: `background-color|box-shadow|${BORDER}`, radius: CORNER, clip: CORNER, p: 'padding(-\\w+)?', m: 'margin(-\\w+)?', size: '((min|max)-)?(width|height)', opacity: 'opacity', at: 'offset-anchor',
  }).map(([kind, names]) => [kind, new RegExp(`^(${names})$`)]))
  /** `color:red;background-image:url("a;b")` → each name with all that is said of it */
  const saidIn = (css) => (css.match(/(?:[^;"]|"(?:[^"\\]|\\.)*")+/g) ?? []).map((one) => [one.slice(0, one.indexOf(':')), one])
  /** Which boxes wear what is tried on at one. */
  const wearersOf = (box, test) => box.lends.find((lent) => lent.test === test)?.keys ?? [box.key]
  /**
   * A copy of a widget of the project is told its look in one, and what wears that may stand in it: a button is a box, a button in that, and words. So the copy says of itself what those look like, and hands on
   * to them what is tried on. A widget that shares the box and only holds them all has no such look.
   * @param {Record<string, Record<string, Record<string, string[]>>>} wears by the files of such widgets, see `wearsOf` in ../shadow.js
   */
  function lend(boxes, wears) {
    const depths = new Map()
    for (const box of boxes) depths.set(box.key, (box.depth = (depths.get(box.parent) ?? 0) + 1))
    // The inner ones go first: one that wears something may be a copy itself.
    for (let at = boxes.length - 1; at >= 0; at--) {
      const box = boxes[at]
      const lends = new Map()
      const last = new Map()
      const root = box.widgets.at(-1)?.id
      const inside = (id) => {
        const found = []
        for (let i = at + 1, skip = Infinity; boxes[i]?.depth > box.depth; i++) {
          if (boxes[i].depth > skip) continue
          const ids = boxes[i].widgets.map((widget) => widget.id)
          // Another copy of the same widget has its own look.
          skip = ids.includes(root) ? boxes[i].depth : Infinity
          if (skip === Infinity && ids.includes(id)) found.push(boxes[i])
        }
        return found
      }
      for (const copy of [...box.widgets].reverse()) {
        const { of } = copy
        for (const [id, properties] of Object.entries((of && wears[of.slice(4, of.indexOf(' '))]?.[of]) ?? {})) {
          const wearers = box.widgets.some((widget) => widget.id === id) ? [] : inside(id)
          if (wearers.length) for (const property of properties) lends.set(property, [...new Set([...(lends.get(property) ?? []), ...wearers])]), last.has(property) || last.set(property, copy)
        }
      }
      // What it has from them is kept apart: its own look may go elsewhere, see `fold`.
      box.also = []
      box.lends = [...lends].flatMap(([property, [first, ...others]]) => {
        const test = STYLE[property]
        if (!test) return []
        const own = new Set([...saidIn(box.css), ...box.also].map(([name]) => name))
        const lent = [...saidIn(first.css), ...first.also].filter(([name]) => test.test(name) && !own.has(name))
        box.also.push(...lent)
        if (!lent.length) last.delete(property)
        return [{ test, keys: [first, ...others].flatMap((one) => wearersOf(one, test)) }]
      })
      box.lent = [...last]
    }
    return boxes
  }

  // --- One element for several widgets ----------------------------------------------------------------------------------------------

  /** What of a box that gives way to another is said there, by what its widget is to the block. One that is a box of the block itself says all. */
  const SAYS = { room: /^(flex|--tasweer-place)$/, self: /^(flex|--tasweer-place|offset-position)$/, clear: /^(flex|--tasweer-place|opacity|cursor|overflow)$/ }
  /** How a block stands among others is said by the outermost of its widgets. */
  const STANDS = /^(flex|--tasweer-place)$/
  /** The room that a padding gives to a whole block is a margin of that, and the place of what stands in the middle of something is that of the block itself. */
  const AS = { room: ['margin', 'padding'], self: ['offset-position', 'offset-anchor'] }
  const roleIn = ({ widgets }) => widgets.at(-1)?.role
  /** Each thing that a box says itself, with the last word on it. A frame around a block comes with a padding of nothing. */
  const ownOf = (box) => [...new Map(saidIn(box.css))].filter(([name, said]) => name !== 'padding' || /[1-9]/.test(said))
  /** All of that in the words for the block that it gives way to. */
  function wordsOf(box) {
    const role = roleIn(box)
    const [is, was] = AS[role] ?? []
    const own = ownOf(box).map(([name, said]) => (name === was ? [is, said.replace(was, is)] : [name, said]))
    return [...(SAYS[role] ? own.filter(([name]) => SAYS[role].test(name)) : own), ...box.also]
  }
  /** How far a box keeps the block in it from everything else. @returns {number[] | null} top, right, bottom, left */
  function roomOf(box) {
    const [, said] = roleIn(box) === 'room' ? (ownOf(box).find(([name]) => name === 'padding') ?? []) : []
    return said ? said.match(/-?[\d.]+(?=px)/g).map(Number) : box.margin
  }
  /** All that an element says: what is around it has the first word on how it stands among others, and the last one on everything else. */
  function lookOf(box, around, within) {
    if (!around.length && !within.length) return [box.css, ...box.also.map(([, said]) => said)].filter(Boolean)
    const css = new Map()
    for (const [name, said] of [...around.flat().filter(([name]) => STANDS.test(name)), ...ownOf(box), ...box.also, ...within.flat(), ...around.toReversed().flat()]) if (!css.has(name)) css.set(name, said)
    return [...css.values()]
  }
  const idOf = ({ id, block = id }) => block

  /** @typedef {{ id: string, parts: { box: Box, widget: Widget }[] }} Chain the widgets of one block, from the outside in, each with the box that it is */
  /** All blocks of several widgets that the page shows. What is out of sight is missing in them. @returns {Chain[]} */
  function chainsIn(boxes) {
    const all = []
    /** Those that go on in what is in a box, by its key. */
    const open = new Map()
    for (const box of boxes) {
      let going = open.get(box.parent) ?? []
      for (const widget of box.widgets) {
        if (!widget.block) continue
        let chain = going.findLast(({ id }) => id === widget.block)
        if (!chain) {
          chain = { id: widget.block, parts: [] }
          all.push(chain)
          going = [...going, chain]
        }
        chain.parts.push({ box, widget })
        if (widget.id === chain.id) going = going.filter((one) => one !== chain)
      }
      open.set(box.key, going)
    }
    return all
  }
  /** What no widget of a box says yet. Corners that are going to be cut off have a name of their own. @returns {Lent[]} */
  const lacksOf = ({ key, widgets }) => widgets.flatMap(({ lacks }) => (lacks ?? '').split(' ').filter(Boolean).map((kind) => ({ test: MADE[kind] ?? STYLE[kind], keys: [key], isNew: true, ...(kind === 'clip' ? { as: ['border', 'clip'] } : {}) })))
  /** What is tried on at the element of a block goes to those of its widgets that say it. @returns {Lent[]} */
  const lendsOf = ({ parts }, goal) => parts.filter(({ box }) => box !== goal).flatMap(({ box, widget }) => (widget.owns ?? []).flatMap((property) => {
    const [test, as] = [STYLE[property], AS[widget.role]]
    if (!test) return []
    return as && test.test(as[0]) ? [{ test, keys: [box.key], as }] : [{ test, keys: wearersOf(box, test) }]
  }))

  /**
   * In Flutter a block is often several widgets, one around another, and the editor knows it as one. So it has one element in the page as well, that of its face, and this says all that the others say of the look.
   * What stands around the face gives way to it: nobody takes the room around a block, or the page that it is in the middle of, for a part of it. Nor does anybody see two boxes where one lies right in the other.
   * Only the words in a box keep an element of their own there, for somebody to write in it.
   * @typedef {object} Folded
   * @property {string[]} ids the blocks that the element is, from the outside in
   * @property {Widget[]} whole all widgets of these
   * @property {Box[]} joined the boxes that it is made of, from the outside in
   * @property {number} [into] the box has no element of its own any more, and what is in it goes into that of this one
   * @property {Box} drawn the one that has the gaps between the blocks in it
   * @param {Box[]} boxes as `lend` has left them
   * @returns {(Box & Folded)[]}
   */
  function fold(boxes) {
    const chains = chainsIn(boxes).map((chain) => ({ ...chain, face: chain.parts.findIndex(({ widget }) => widget.isFace) }))
    /** The boxes that give way to one in them, and widgets that are only a part of one around them. The others in the same box may be something else. */
    const outer = new Map()
    const inner = new Map()
    for (const { parts, face } of chains) {
      const goal = parts[face]?.box ?? null
      for (const [i, { box, widget }] of parts.entries()) if (!goal) inner.set(widget, null)
      else if (box !== goal) i < face ? outer.set(box, goal) : inner.set(widget, goal)
    }
    // A copy of a component may give way to the root of that, and the room around the copy with it.
    const goalOf = (box) => (outer.has(box) ? goalOf(outer.get(box)) : box)
    const around = new Map()
    const within = new Map()
    const blocks = new Map()
    const add = (map, goal, what) => map.set(goal, [...(map.get(goal) ?? []), what])
    for (const box of outer.keys()) add(around, goalOf(box), box)
    for (const chain of chains) if (chain.face >= 0) add(blocks, goalOf(chain.parts[chain.face].box), chain)
    for (const box of boxes) for (const goal of new Set(box.widgets.map((widget) => inner.get(widget)))) if (goal) add(within, goal, box)
    const isPart = (widget) => inner.has(widget)
    return boxes.map((box) => {
      const own = { ...box, ids: [], whole: box.widgets, joined: [box], drawn: box }
      if (outer.has(box)) return { ...own, into: box.parent }
      // What a person writes in, or sees as a picture, stays what it is.
      if (box.widgets.length && box.widgets.every(isPart) && box.text === null && !box.glyph && !box.picture) return { ...own, into: inner.get(box.widgets.at(-1))?.key ?? box.parent }
      const [out, held, mine] = [around, within, blocks].map((map) => map.get(box) ?? [])
      const ids = [...new Set([...out, box].flatMap(({ widgets }) => widgets.filter((widget) => !isPart(widget)).map(idOf)))]
      const rooms = out.map(roomOf).filter(Boolean)
      // What wears the look of a copy may be this element as well, and then it is a matter of that block too.
      const here = new Map([...out, box, ...held].map((one) => [one.key, one.widgets.at(-1)]))
      const lent = [...out, box].flatMap((one) => one.lent.map(([property, copy]) => [property, ...[copy, ...wearersOf(one, STYLE[property]).flatMap((key) => here.get(key) ?? [])].map(idOf)]))
      // The room around a copy of a component is not one around the root of that.
      if (rooms.length && !box.margin?.some(Boolean)) lent.push(['m', mine.findLast(({ parts }) => parts.some((part) => out.includes(part.box) && roomOf(part.box)))?.id])
      const last = lent.map(([property, ...of]) => [property, Math.max(...of.map((id) => ids.indexOf(id)))]).filter(([, n]) => n >= 0 && n < ids.length - 1)
      // One that is something else too has a look of its own.
      const parts = held.filter(({ widgets }) => isPart(widgets.at(-1)))
      return {
        ...own, ids, whole: [...[...out, box].flatMap(({ widgets }) => widgets), ...held.flatMap(({ widgets }) => widgets.filter((widget) => inner.get(widget) === box))], joined: [...out, box, ...held], drawn: box.spaces ? box : (parts.find(({ spaces }) => spaces) ?? box),
        css: [...lookOf(box, out.map(wordsOf), parts.map(wordsOf)), ...(last.length ? [`--lent:${last.map((one) => one.join('/')).join(' ')}`] : [])].join(';'),
        margin: [...rooms, ...(box.margin ? [box.margin] : [])].reduce((sum, sides) => sum?.map((side, i) => side + sides[i]) ?? sides, null),
        // Whether a size can be had is a matter of where that is said.
        fixed: (mine[0]?.parts.find(({ widget }) => /^(box|core)$/.test(widget.role))?.box ?? box).fixed,
        lends: [...mine.flatMap((chain) => lendsOf(chain, box)), ...out.flatMap(({ lends }) => lends), ...box.lends, ...[...out, box, ...held].flatMap(lacksOf)],
      }
    })
  }

  window.tasweerBoxes = { madeAt, spaced, lend, fold }
})()
