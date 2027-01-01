// Takes drafts over to a newer version of their file, one after another, the way they were made. An edit finds its
// place again even when the code around it is another one. It waits for the person only where both sides have changed the same thing.
import { createTwoFilesPatch } from 'diff'
import { changeClasses, tokens } from './classes.js'
import { picturesIn } from './dart/icons.js'
import { librariesNow } from './dart/module.js'
import { placesIn } from './dart/pictures.js'
import { fold, foldText, output, play } from './draft.js'
import { EditError } from './errors.js'
import { isLetters } from './iconnames.js'
import { calledIn, iconIn, saidIn, setsOf } from './icons.js'
import { listsIn, thingAt, thingOf } from './lists.js'
import { isAlike, outline, unitsOf } from './outline.js'
import { pairs } from './pairs.js'
import { paintAt } from './paints.js'
import { ownKeys, parseModule, parseSource } from './parse.js'
import { placeOf } from './prose.js'
import { rebase } from './rebase.js'
import { classesOf, sourceOf, unmarked } from './render.js'
import { isHarmless, settle } from './settle.js'

const places = new WeakMap()
/** Elements of a draft by where they stand in its code without the marks. */
export function placed(mod) {
  if (!places.has(mod)) {
    const code = unmarked(mod.code)
    const ids = [...mod.elements.keys()]
    places.set(mod, { tree: outline(mod.file, code), ids: new Map([...parseModule(mod.file, code).elements.values()].map((el, i) => [el.node.start, ids[i]])) })
  }
  return places.get(mod)
}
/** Which element of one draft is which of another. */
function addresses(old, now) {
  const [from, to] = [old, now].map(placed)
  const found = new Map()
  for (const [x, y] of pairs(from.tree, to.tree).to) if (from.ids.has(x.start) && to.ids.has(y.start)) found.set(from.ids.get(x.start), to.ids.get(y.start))
  return found
}

const patchOf = (file, before, after) => createTwoFilesPatch(file, file, before, after, '', '', { context: 3 })

/** Where a block may go: beside the one that it was put by, or beside those that stood next to that one, or into what holds them. */
function placesFor(place, old, ids) {
  const [[way, id], ...rest] = Object.entries(place)
  const goal = old.elements.get(id)
  const row = [...old.elements.values()].filter((el) => ids.has(el.id) && (place.into ? el.parent === id : goal?.list && el.list === goal.list))
  const [before, after] = place.into ? (place.first ? [null, row[0]] : [row.at(-1), null]) : [row.findLast((el) => el.unit < goal.unit), row.find((el) => el.unit > goal.unit)]
  const holder = ids.get(place.into ?? goal?.parent)
  return [
    ids.has(id) && Object.fromEntries([[way, ids.get(id)], ...rest]), before && { after: ids.get(before.id) }, after && { before: ids.get(after.id) }, holder && { into: holder }, holder && { into: holder, first: true },
  ].filter(Boolean)
}

/** An edit of a list for other code. The thing may stand elsewhere there and say something else, and where it goes to there may be more of them. */
function* listed(edit, file, old, now) {
  const { to: met } = pairs(outline(file, old), outline(file, now))
  const { lists } = listsIn(file, now)
  /** Where a thing of the old code stands in the new one. */
  const placeOf = (at) => {
    const { start } = thingAt(file, old, at).node
    const same = [...met].find(([x]) => x.kind === 'item' && x.start === start)?.[1]
    for (const { path, things } of lists) {
      const index = things.findIndex(({ node }) => node.start === same?.start)
      if (index >= 0) return { path, index, was: thingOf(now, things[index].node), things }
    }
  }
  const own = placeOf(edit)
  const into = edit.into && placeOf(edit.into)
  if (!own || (edit.into && !into)) return
  const at = ({ things: _, ...place }) => place
  const next = { ...edit, ...at(own), ...(into && { into: at(into) }) }
  yield next
  if (edit.act === 'move') for (const to of (into ?? own).things.keys()) yield { ...next, to }
}

/** An edit of a colour that goes by a name of the file. The others may have another one there by now. */
function* painted(edit, file, _, now) {
  const was = paintAt(file, now, parseSource(now, file), edit)
  if (was) yield { ...edit, was }
}

/** The same edit where another icon stands by now, maybe one of another set. */
const overIcon = ({ from, ...edit }, icon) => ({ ...edit, was: icon?.name ?? null, ...(icon && icon.source !== edit.source && { from: icon.source }) })
/** The way to one of several that go by the same names is counted: `Tab/icon#1`. */
const bareWay = (way) => way.replace(/#\d+$/, '')
/** What an edit puts another one in the place of, by its kind: where a version has such things, which of them the edit is about, and the same edit over another one. */
const PICTURED = {
  icon: {
    in: (mod, { source, way, was } = {}) => {
      if (mod.dart) return picturesIn(mod)
      // Any word may stand there by now, and only its place tells that it is for an icon.
      if (isLetters(source)) return calledIn(mod).filter((place) => bareWay(place.way) === bareWay(way)).sort((a, b) => (b.was === was) - (a.was === was)).map((place) => ({ ...place, source }))
      return setsOf([mod]).flatMap((source) => (isLetters(source) ? [] : saidIn(mod, source).map((place) => ({ ...place, source }))))
    },
    isIt: (edit, { source, was }) => source === (edit.from ?? edit.source) && was === edit.was,
    over: (edit, { source, was, way }) => ({ ...overIcon(edit, { source, name: was }), way }),
  },
  picture: {
    in: (mod) => placesIn(mod, librariesNow().libraries).filter(({ value }) => value !== null),
    isIt: (edit, { value, behind }) => value === edit.was && Boolean(behind) === Boolean(edit.behind),
    over: ({ behind: _, ...edit }, { value, behind, way }) => ({ ...edit, was: value, way, ...(behind && { behind: true }) }),
  },
}
/** A widget may be told several of them, and which one is meant its name or its place there says. */
const overOneOf = (edit, mod) =>
  PICTURED[edit.type].in(mod)
    .filter(({ holder }) => holder?.id === edit.id)
    .sort((a, b) => (b.way === edit.way) - (a.way === edit.way))
    .map((place) => PICTURED[edit.type].over(edit, place))

/** An edit of an icon or a picture in the data, `{ '/orders': Cart }`. The thing that it belongs to may stand elsewhere, and have another one. */
function* pictured(edit, file, old, now) {
  const kind = PICTURED[edit.type]
  const [before, after] = [old, now].map((code) => kind.in(parseModule(file, code), edit).filter(({ holder }) => !holder))
  const all = before.filter((place) => kind.isIt(edit, place))
  const { start, end } = all.find(({ way }) => way === edit.way) ?? all[0] ?? {}
  const { to } = pairs(outline(file, old), outline(file, now))
  const there = to.get([...unitsOf(outline(file, old))].findLast((u) => to.has(u) && u.start <= start && u.end >= end))
  if (there) for (const place of after) if (place.start >= there.start && place.end <= there.end) yield kind.over(edit, place)
}

/** What an edit brings along may be there already, and be taken from another address: `@/ui/card` instead of `./card`. */
function met(edit, now) {
  const known = (one) => {
    const there = one.importPath && now.imports.find((i) => i.local === one.component && i.imported === one.imported)
    return there ? { ...one, resolved: [...(one.resolved ?? []), there.source] } : one
  }
  return { ...known(edit), ...(edit.needs && { needs: edit.needs.map(known) }) }
}

/** Which of the ways that a look has are the same ones there. The code may have got others besides them. */
function sameWays(old, now, picked) {
  const [was, is] = [old, now].map((look) => (look?.parts ?? []).flatMap(({ ways }) => (ways ? [ways.map((way) => way?.classes)] : [])))
  return picked.map((at, i) => {
    const there = at === null ? -1 : (is[i]?.indexOf(was[i]?.[at]) ?? -1)
    return there < 0 ? at : there
  })
}

/** The same edit for another draft: the first of these that gives what is wanted is the one. */
function* forms(edit, old, now, disputes) {
  for (const form of placesOf(edit, old, now, disputes)) {
    yield form
    if (form.needs?.length || form.importPath) yield met(form, now)
  }
}

function* placesOf(edit, old, now, disputes) {
  const ids = addresses(old, now)
  // A phrase has its own way to its place. The block that shows it may be in another file.
  if (edit.type === 'locale') return yield edit
  // It only is seen at that block.
  if (edit.type === 'list') return yield* listed({ ...edit, ...(ids.has(edit.id) && { id: ids.get(edit.id) }) }, old.file, unmarked(old.code), unmarked(now.code))
  if (edit.type === 'paint' && !edit.id) return yield* painted(edit, old.file, now.code, now.code)
  if (PICTURED[edit.type] && !edit.id) return yield* pictured(edit, old.file, unmarked(old.code), unmarked(now.code))
  const next = { ...edit }
  for (const key of ['id', 'last', 'target']) {
    if (!edit[key] || (key === 'target' && edit.target.includes('#'))) continue
    next[key] = ids.get(edit[key])
    if (!next[key]) return
  }
  const element = now.elements.get(next.id)
  if (edit.type === 'text') {
    const { texts } = element
    // Another text may have come to stand beside it.
    for (const { index, value } of [...texts.filter((t) => t.value === edit.was), ...texts.filter((t) => t.value !== edit.was)]) yield { ...next, index, was: value }
  } else if (edit.type === 'class') {
    if (edit.picked) next.picked = sameWays(old.elements.get(edit.target)?.className, now.elements.get(next.target)?.className, edit.picked)
    const was = classesOf(now, next)
    const given = new Set(disputes.flatMap((d) => (d.kind === 'class' && d.side !== 'mine' ? Object.keys(d.changes.mine) : [])))
    const changes = Object.fromEntries(Object.entries(edit.changes).filter(([key, value]) => !given.has(key) && changeClasses(was, { [key]: value }) !== tokens(was).join(' ')))
    if (Object.keys(changes).length) yield { ...next, was, changes }
    yield { ...next, was }
  } else if (edit.type === 'phrase') for (const { value } of ownKeys(element)) yield { ...next, was: value }
  else if (now.dart && PICTURED[edit.type]) yield* overOneOf(next, now)
  else if (edit.type === 'paint') yield { ...next, was: paintAt(now.file, now.code, now.ast, next, now.elements) ?? edit.was }
  else if (edit.type === 'icon') yield overIcon(next, iconIn(now, element, edit.way))
  else if (edit.type === 'remove' && edit.was !== undefined) yield { ...next, was: element.whole ? sourceOf(now, element.whole) : edit.was }
  else if (edit.place) for (const place of placesFor(edit.place, old, ids)) yield { ...next, place }
  else yield next
}

/** Words of an edit are known by which of the same ones in the file they are, and the others may have written more of them. */
function told(edit, file, before, after) {
  if (!edit.literal) return edit
  const { literal, ...rest } = edit
  const place = placeOf(file, before, after, literal)
  return { ...rest, ...(place ? { literal: place } : { like: { type: 'literal', file, value: literal.value } }) }
}

/** What stands for an edit that has no place of its own any more. `like` is the edit that the person has made. */
export function rewritten(edit, file, before, after) {
  const { uid, pair, page, v, name = '', id, like, literal, joint, picture, quiet, takes, brings } = edit
  const next = {
    type: 'patch', uid, file, name, ...(pair && { pair }), ...(page && { page }), ...(v && { v }), ...(edit.created && { created: true }), ...(picture && { picture }), ...(quiet && { quiet }), ...(takes && { takes }), ...(brings && { brings }),
    patch: patchOf(file, before, after),
    ...(edit.type === 'patch' ? { ...(id && { id }), ...(like && { like }), ...(literal && { literal }), ...(joint && { joint }) } : { like: edit }),
  }
  return told(next, file, before, after)
}

/**
 * @param {object[]} edits those that stand on `before`, in the order they were made
 * @param {{ file: string, before: string, after: string, onto?: object[], under?: object[] }} at the old version of the file and the new one. `onto` are edits that stand on the new one already,
 *   and `under` those that it has in its code: they have been sent and have come back
 * @param {{ isModule: boolean, rev: string, parse(code: string): object, pick(key: string): string | undefined, isLook?: boolean }} how `isLook` asks only for the disputes and the text, and not for what has become of the edits
 * @returns {{ next: Map<object, object | null>, moot: Set<object>, refused: Set<object>, disputes: import('./settle.js').Dispute[], texts: { base: string, mine: string, theirs: string }, text: string, rest?: { from: string, to: string } }}
 *   `next`: what has become of each edit, null when nothing is left of it. Those `moot` change nothing any more, and of those `refused` are because the person has chosen so.
 *   An edit that is not there waits for the person. `rest` is what the edits together do not reach of the chosen text
 */
export function carry(edits, { file, before, after, onto = [], under = [] }, { isModule, rev, parse, pick, isLook = false }) {
  const [was, is] = isModule ? [before, after].map(parse) : [{ code: before }, { code: after }]
  const kit = isModule
    ? { start: fold, play, text: output }
    : {
        start(mod, list) {
          const { code, codes, failed } = foldText(file, mod.code, list)
          return { draft: { code }, drafts: codes.map((code) => ({ code })), failed }
        },
        play(draft, edit) {
          const { code, failed } = foldText(file, draft.code, [edit])
          if (failed.size) throw new EditError('Для этой правки нет места.')
          return { code }
        },
        text: (_, draft) => draft.code,
      }
  /** The code of a draft, as it is in the file. */
  const codeOf = (draft) => (isModule ? unmarked(draft.code) : draft.code)
  const { draft: mine, drafts, failed } = kit.start(was, [...under, ...edits])
  /** The old version with all edits up to this one. */
  const upTo = new Map(edits.map((e, i) => [e, drafts[under.length + i]]))
  const live = edits.filter((e) => !failed.has(e))
  let old = kit.start(was, under).draft
  let now = kit.start(is, onto).draft
  const texts = { base: kit.text(was, old), mine: kit.text(was, mine), theirs: kit.text(is, now) }
  const whole = settle(file, texts, pick)
  const sides = new Map(whole.disputes.map((d) => [d.key, isHarmless(d) ? (d.side ?? 'both') : d.side]))
  const done = { next: new Map(), moot: new Set(), refused: new Set(), disputes: whole.disputes, texts, text: whole.text }
  if (isLook) return done

  const orders = whole.disputes.filter((d) => d.kind === 'order')
  const order = orders.length === 1 ? orders[0] : null
  /** An edit that finds its place on its own, or waits for the person. */
  const alone = (edit) => {
    const step = { base: kit.text(was, old), mine: kit.text(was, upTo.get(edit)), theirs: kit.text(is, now) }
    // What is asked here and not about all of the edits together does not matter in the end. An order is made in several steps.
    const { text, disputes } = settle(file, step, (key, kind) => (sides.has(key) ? (sides.get(key) ?? undefined) : kind === 'order' && order ? (order.side ?? undefined) : 'theirs'))
    const before = old
    old = upTo.get(edit)
    if (disputes.some((d) => !d.side)) return
    const isMoot = isAlike(file, text, step.theirs)
    if (isMoot) done.moot.add(edit)
    if (isMoot && disputes.length) done.refused.add(edit)
    let next = null
    const found = { list: listed, icon: pictured, picture: pictured, paint: painted }[edit.type]
    const tried = edit.type === 'patch' ? [edit] : isModule ? forms(edit, before, now, disputes) : !found ? [edit] : [before, now].every(({ code }) => outline(file, code)) ? found(edit, file, before.code, now.code) : []
    for (const form of tried) {
      try {
        const draft = kit.play(now, { ...form, rev })
        if (!isAlike(file, kit.text(is, draft), text)) continue
        next = { edit: { ...told(form, file, codeOf(now), codeOf(draft)), rev }, draft }
        break
      } catch (error) {
        if (!(error instanceof EditError)) throw error
      }
    }
    if (!next && !isMoot) {
      const form = { ...rewritten(edit, file, codeOf(now), text), rev }
      next = { edit: form, draft: kit.play(now, form) }
    }
    done.next.set(edit, next?.edit ?? null)
    if (next) now = next.draft
  }

  // Nearly always only the lines have moved, at least where nobody argues.
  const moved = new Map((isModule ? rebase(live, was, is) : live).map((e, i) => [live[i], e && (isModule ? { ...e, rev } : e)]))
  /** Edits in a row that have nothing to do with what the others have done go over at once: a long page is not read again for each of them. */
  const together = (list, known = null) => {
    const next = list.map((e) => moved.get(e))
    if (next.includes(null)) return false
    const goal = upTo.get(list.at(-1)) ?? old
    const { text, disputes } = known ?? settle(file, { base: kit.text(was, old), mine: kit.text(was, goal), theirs: kit.text(is, now) })
    if (disputes.length) return false
    const drafts = [now]
    try {
      for (const edit of next) drafts.push(kit.play(drafts.at(-1), edit))
    } catch (error) {
      if (!(error instanceof EditError)) throw error
      return false
    }
    if (!isAlike(file, kit.text(is, drafts.at(-1)), text)) return false
    list.forEach((e, i) => {
      const [from, to] = [drafts[i], drafts[i + 1]]
      if (from.code === to.code) done.moot.add(e)
      done.next.set(e, e.literal && from.code !== to.code ? told(next[i], file, codeOf(from), codeOf(to)) : next[i])
    })
    old = goal
    now = drafts.at(-1)
    return true
  }
  const each = (list) => {
    if (list.length < 2) return list.forEach(alone)
    if (together(list)) return
    const half = list.length >> 1
    each(list.slice(0, half))
    each(list.slice(half))
  }
  if (!together(live, whole)) {
    let row = []
    for (const edit of live) {
      if (moved.get(edit)) {
        row.push(edit)
        continue
      }
      each(row)
      alone(edit)
      row = []
    }
    each(row)
  }
  const left = kit.text(is, now)
  // Whatever happens on the way, the person gets what they have chosen.
  if (!whole.disputes.some((d) => sides.get(d.key) === null) && !isAlike(file, left, whole.text)) done.rest = { from: codeOf(now), to: whole.text }
  return done
}
