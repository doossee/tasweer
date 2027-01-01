// Lists of the code that belong together. Tabs and the pages under them stand in two of them, `TabBar(tabs: […])` and `TabBarView(children: […])`, with a number beside them that says how many
// there are, `length: 3`, and a row of buttons has a list of which of them are pressed. The app stops where these do not agree. So what an edit does with one list is done with the other as well.
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { copiesOf } from './along.js'
import { wayTo } from './names.js'
import { listAt, listOf, pickedIn, writtenOut } from './lone.js'
import { insert, noteOf, remove, rowOf, startOf } from './rows.js'
import { isPiece } from './spans.js'
import { standing } from './standing.js'
import { inSteps } from './steps.js'
import { argOf, bare, fixedBy, madeIn, placesOf, textOf } from './values.js'

const isBar = ({ tag }) => /^TabBar(\.|$)/.test(tag)
const isView = ({ tag }) => tag === 'TabBarView'
const isFoot = ({ tag }) => tag === 'NavigationBar'
const tabsIn = (mod, bar) => listOf(mod, bar, 'tabs')
const pagesIn = (mod, view) => listOf(mod, view, 'children')
const ITEM = 'Текст'
/** What stands for a text in a place that has a kind of its own for it: a tab, an item of the bar at the foot of the app, or one more piece of a text. */
export function itemFor(mod, { before, after }) {
  const goal = standing(mod.elements.get(before ?? after))
  if (goal && isPiece(goal)) return `${textOf(mod, goal.node.callee)}(text: '${ITEM}')`
  const { listNode } = goal ?? {}
  const bar = listNode && [...mod.elements.values()].find((one) => (isBar(one) && tabsIn(mod, one) === listNode) || (isFoot(one) && listOf(mod, one, 'destinations') === listNode))
  return !bar ? null : isBar(bar) ? `Tab(text: '${ITEM}')` : `NavigationDestination(icon: Icon(Icons.circle_outlined), label: '${ITEM}')`
}

/** The ids of what stands in a list. One that a loop makes has none here. */
const idsIn = (mod, list) => list.list.map((unit) => [...mod.elements.values()].map(standing).find((element) => element.unitNode === unit && element.whole === unit)?.id ?? null)
/** A number that the code writes out, or null. */
const numberIn = (mod, value) => (bare(value)?.type === 'Number' ? Number(textOf(mod, value)) : null)
const isNamed = (e, value) => bare(e)?.type === 'Name' && bare(value)?.type === 'Name' && bare(e).name === bare(value).name

/**
 * What an edit has done with the things of a list, by the places that they have there.
 * @typedef {{ gone: number[], come: { at: number, of: number | null }[], moved: { from: number, to: number } | null }} Turn `of` is the one that a new one is a copy of
 * @param {(string | null)[]} old their ids before
 * @param {(string | null)[]} fresh and after it
 * @returns {Turn | null} null when all of them are where they were
 */
function turnOf(old, fresh, edit) {
  const gone = old.flatMap((id, i) => (fresh.includes(id) ? [] : [i]))
  const come = fresh.flatMap((id, i) => (old.includes(id) ? [] : [i]))
  // One that stands in something else now is where it was.
  if (edit.type !== 'move' && old.length === fresh.length) return null
  const isSame = (one, other) => one.every((id, i) => id === other[i])
  // Copies stand right behind those that they are made of.
  if (gone.length || come.length) return { gone, come: come.map((at) => ({ at, of: edit.type === 'duplicate' ? at - come.length : null })), moved: null }
  const from = old.findIndex((_, i) => isSame(old.toSpliced(i, 1), fresh.filter((id) => id !== old[i])))
  return isSame(old, fresh) || from < 0 ? null : { gone, come, moved: { from, to: fresh.indexOf(old[from]) } }
}

/**
 * The steps that do the same with another list.
 * @param {(mod: object) => object} listNow finds that list in the file as it is by then
 * @param {string} empty what stands there for one that is no copy
 */
function alike(now, listNow, { gone, come, moved }, empty) {
  const steps = []
  if (gone.length) steps.push((s, mod) => remove(s, mod, rowOf(listNow(mod)), ...gone.map((nth) => listNow(mod).list[nth])))
  for (const { at, of } of come) {
    steps.push((s, mod) => {
      const list = listNow(mod)
      if (of === null) return insert(s, mod, rowOf(list), at, empty)
      const unit = list.list[of]
      const copies = copiesOf(mod, [unit])
      copies.write(s)
      insert(s, mod, rowOf(list), at, copies.words(unit), noteOf(mod, rowOf(list), unit))
    })
  }
  if (moved) {
    const list = listNow(now)
    const unit = list.list[moved.from]
    const [text, note] = [now.code.slice(startOf(now, unit), unit.end), noteOf(now, rowOf(list), unit)]
    steps.push((s, mod) => remove(s, mod, rowOf(listNow(mod)), listNow(mod).list[moved.from]), (s, mod) => insert(s, mod, rowOf(listNow(mod)), moved.to, text, note))
  }
  return steps
}

/** A page for a tab that comes without one. */
const emptyIn = (mod, pages) => `${fixedBy(wayTo(mod.ast, pages)) ? '' : 'const '}Center(child: Text('${ITEM}'))`

// --- Tabs ---------------------------------------------------------------------------------------------------------------------------

/** All that count pages, by the name that the code has for each of them: `_tabs = TabController(length: 3, …)`. */
function countersIn(mod) {
  const found = []
  const visit = (node, name) => {
    const made = node.type === 'Call' ? madeIn(node) : null
    if (/^(Default)?TabController$/.test(made?.name)) found.push({ name: made.name === 'TabController' ? name : null, node, length: argOf(node, 'length')?.value ?? null })
    const inner = node.type === 'Made' ? node.name : node.type === 'Assign' ? (node.left.name ?? null) : null
    for (const child of children(node)) visit(child, inner)
  }
  visit(mod.ast, null)
  return found
}
/** What counts the pages for a bar or a view: the one that it is told, or the nearest around it. */
function counterOf(element, counters) {
  const told = argOf(element.node, 'controller')?.value
  if (told) return counters.find(({ name }) => name && name === bare(told).name) ?? null
  for (let up = standing(element).holds; up; up = standing(up).holds) if (up.tag === 'DefaultTabController') return counters.find((one) => one.node === up.node) ?? null
  const near = counters.filter(({ name }) => !name)
  return near.length === 1 ? near[0] : null
}
/** What belongs together in a file: a bar, the pages under it and what counts them. Of another kind there may be none, or more than one. */
function groupOf(mod, bar) {
  const counters = countersIn(mod)
  const counter = counterOf(bar, counters)
  const all = [...mod.elements.values()].filter((one) => (isBar(one) || isView(one)) && counterOf(one, counters) === counter)
  const [bars, views] = [all.filter(isBar), all.filter(isView)]
  return { counter, view: bars.length === 1 && views.length === 1 ? views[0] : null }
}

const apart = () => new EditError('Вкладок, страниц под ними и числа вкладок в коде должно быть поровну, а здесь они записаны в разных местах. Попросите Claude.')
const tied = () => new EditError('Вкладка связана со своей страницей, отдельно её не унести. Её можно переставить, скопировать или убрать вместе со страницей.')

/** The number of the thing that is open first stays with that thing, or goes to one that is there. */
function renumber(s, mod, value, { old, fresh }) {
  const nth = numberIn(mod, value)
  if (nth === null) return
  const at = fresh.indexOf(old[nth])
  s.overwrite(value.start, value.end, String(at < 0 ? Math.max(0, Math.min(nth, fresh.length - 1)) : at))
}

/** What an edit of the tabs in a bar does with the pages. */
function withPages(now, bar, turn, { old, fresh }, edit) {
  if (turn.gone.length && (edit.type !== 'remove' || edit.to)) throw tied()
  const { counter, view } = groupOf(now, bar)
  const pages = view && pagesIn(now, view)
  if (!pages || old.includes(null) || pages.list.length !== old.length || idsIn(now, pages).includes(null)) throw apart()
  // The code may count one of the lists itself, `length: _pages.length`.
  const length = bare(counter?.length)
  const isSelf = length?.type === 'Member' && length.name === 'length' && [argOf(bar.node, 'tabs'), argOf(view.node, 'children')].some((arg) => isNamed(length.value, arg.value))
  if (old.length !== fresh.length && !isSelf && numberIn(now, length) !== old.length) throw apart()

  return inSteps(now, ...alike(now, (mod) => pagesIn(mod, mod.elements.get(view.id)), turn, emptyIn(now, pages)), (s, mod) => {
    const { node, length } = groupOf(mod, mod.elements.get(bar.id)).counter ?? {}
    if (numberIn(mod, length) === old.length) s.overwrite(length.start, length.end, String(fresh.length))
    renumber(s, mod, node && argOf(node, 'initialIndex')?.value, { old, fresh })
  })
}

// --- Buttons that stay pressed --------------------------------------------------------------------------------------------------------

const IS_PRESSED = 'isSelected'
/** What an edit of such buttons does with what says of each of them whether it is pressed. */
function withMarks(now, buttons, turn, { old, fresh }) {
  const listNow = (mod) => listOf(mod, mod.elements.get(buttons.id), IS_PRESSED)
  if (listNow(now)?.list.length === old.length) return inSteps(now, ...alike(now, listNow, { ...turn, come: turn.come.map(({ at }) => ({ at, of: null })) }, 'false'))
  // The code may make all of them at once: `List.filled(3, false)`.
  const made = madeIn(writtenOut(now, argOf(buttons.node, IS_PRESSED)?.value, buttons.way))
  const count = made?.name === 'List' && /^(filled|generate)$/.test(made.way) ? placesOf(made.call)[0]?.value : null
  if (numberIn(now, count) !== old.length) throw new EditError('Для каждой из этих кнопок в коде записано, нажата ли она, и записано это в другом месте. Попросите Claude.')
  return old.length === fresh.length ? now : inSteps(now, (s) => s.overwrite(count.start, count.end, String(fresh.length)))
}

// --- The bar at the foot of the app -----------------------------------------------------------------------------------------------------

const NUMBER = 'selectedIndex'
/** The class that a widget is made in. */
const classOf = ({ way }) => way.findLast(({ type }) => type === 'Class')
/**
 * The lists that the code takes one thing out of by the number that a bar has chosen: the pages, `_pages[_index]`, and what else belongs to them, `_titles[_index]`.
 * @returns {object[] | null} null when one of them is written somewhere else, or when there are none here
 */
function listsBy(mod, bar) {
  const [home, number] = [classOf(bar), bare(argOf(bar.node, NUMBER)?.value)]
  if (!home || !number || number.type === 'Number') return null
  const found = new Set()
  const visit = (node, way) => {
    const picked = pickedIn(node)
    if (picked && textOf(mod, bare(picked.at)) === textOf(mod, number)) found.add(listAt(mod, picked.list, way))
    for (const child of children(node)) visit(child, [...way, child])
  }
  visit(home, [mod.ast, home])
  // Pages that are pushed aside with a finger have no number in the code.
  const slides = [...mod.elements.values()].filter((one) => one.tag === 'PageView' && classOf(one) === home)
  if (slides.length === 1) found.add(listOf(mod, slides[0], 'children'))
  return found.size && !found.has(null) ? [...found] : null
}
/** What an edit of such a bar does with the pages that it opens. */
function withScreens(now, bar, turn, all) {
  const { old, fresh } = all
  // One that only shows how it looks opens nothing.
  if (!argOf(bar.node, 'onDestinationSelected')) return inSteps(now, (s, mod) => renumber(s, mod, argOf(bar.node, NUMBER)?.value, all))
  const lists = listsBy(now, bar)
  if (!lists || old.includes(null) || lists.some(({ list }) => list.length !== old.length)) throw new EditError('Пункты этой панели открывают страницы по их номеру, а страницы записаны в другом месте. Попросите Claude.')
  const steps = lists.flatMap((list, nth) => {
    const [first] = list.list
    const empty = [...now.elements.values()].some((one) => standing(one).listNode === list) ? emptyIn(now, list) : bare(first).type === 'String' ? `'${ITEM}'` : textOf(now, first)
    return alike(now, (mod) => listsBy(mod, mod.elements.get(bar.id))[nth], turn, empty)
  })
  return inSteps(now, ...steps, (s, mod) => {
    const { name } = bare(argOf(mod.elements.get(bar.id).node, NUMBER).value)
    const first = classOf(mod.elements.get(bar.id)).list.flatMap((line) => (line.type === 'Field' ? line.list : [])).find((made) => made.name === name)
    renumber(s, mod, first?.value, { old, fresh })
  })
}

/** What has a list that something else follows, by which name, and how. */
const LEADS = [
  { is: isBar, name: 'tabs', follow: withPages },
  { is: ({ tag }) => tag === 'ToggleButtons', name: 'children', follow: withMarks },
  { is: isFoot, name: 'destinations', follow: withScreens },
]
/** Whether the things of a list are followed by something else, so that each of them has to stay one of them. */
export const isLed = (mod, { listNode }) => Boolean(listNode) && [...mod.elements.values()].some((one) => LEADS.some(({ is, name }) => is(one) && listOf(mod, one, name) === listNode))
/**
 * Lets all that belongs together follow an edit of one of its lists.
 * @param {object} before the file as it was
 * @param {object} now the file with the edit
 * @returns {object} the file with all of it that belongs to the edit
 */
export function withPairs(before, now, edit) {
  let mod = now
  for (const { id } of now.elements.values()) {
    const [was, is] = [before.elements.get(id), mod.elements.get(id)]
    const lead = was && is && LEADS.find((one) => one.is(is))
    const lists = lead ? [listOf(before, was, lead.name), listOf(mod, is, lead.name)] : []
    if (!lists[0] || !lists[1]) continue
    const all = { old: idsIn(before, lists[0]), fresh: idsIn(mod, lists[1]) }
    const turn = turnOf(all.old, all.fresh, edit)
    if (turn) mod = lead.follow(mod, is, turn, all, edit)
  }
  return mod
}
