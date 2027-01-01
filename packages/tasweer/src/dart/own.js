// What a thing is told from others by: an item to choose from by its value, and a card that can be carried off by its key. Where two of them have the same, or the one that is chosen is
// not there any more, the app stops. So a copy gets one of its own, and where the chosen item has gone another one is chosen.
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { listOf } from './lone.js'
import { librariesNow } from './module.js'
import { Pen } from './pen.js'
import { insert, rowOf } from './rows.js'
import { standing } from './standing.js'
import { inSteps, isKeyed } from './steps.js'
import { argOf, bare, chosenIn, fixedBy, madeIn, placesOf, textOf, unfix } from './values.js'

/** What stands in a string, without what the code puts into it. Null for one that has more than words. */
function wordsIn(mod, { pieces }) {
  const [piece, more] = pieces
  return !more && piece.parts.every(({ type }) => type === 'Text') ? piece.parts.map((part) => textOf(mod, part)).join('') : null
}
/** A value that can be compared with others: `'price`, `#2`, `.courier` or `key 'milk`. Null for one that only the app knows. */
function wordOf(mod, node) {
  const e = bare(node)
  if (e?.type === 'Number') return `#${Number(textOf(mod, e).replace(/_/g, ''))}`
  if (e?.type === 'String') return wordsIn(mod, e) === null ? null : `'${wordsIn(mod, e)}`
  const made = madeIn(e)
  const places = made ? placesOf(made.call) : []
  const inner = /^(Value|Object|PageStorage)?Key$/.test(made?.name) && places.length === 1 ? wordOf(mod, places[0].value) : null
  if (inner) return `key ${inner}`
  return chosenIn(e) ? `.${chosenIn(e)}` : null
}
/** Another value of the same kind that nobody has yet, `'price2'` after `'price'`. Null where only the project can say what there may be. */
function another(mod, node, taken) {
  const e = bare(node)
  const [word, code] = [wordOf(mod, e), textOf(mod, e)]
  if (!word) return null
  if (e.type === 'Number') return String(Math.floor(Math.max(...[word, ...taken].filter((one) => one.startsWith('#')).map((one) => Number(one.slice(1))))) + 1)
  if (e.type === 'String') {
    const [, base, n] = /^([^]*?)(\d*)$/.exec(word.slice(1))
    let next = n ? Number(n) + 1 : 2
    while (taken.has(`'${base}${next}`)) next++
    const end = code.length - e.pieces[0].quote.length
    return code.slice(0, end - word.length + 1) + base + next + code.slice(end)
  }
  if (madeIn(e)) {
    const [{ value }] = placesOf(e)
    const inner = another(mod, value, new Set([...taken].map((one) => one.replace(/^key /, ''))))
    return inner && code.slice(0, value.start - e.start) + inner + code.slice(value.end - e.start)
  }
  // One of a list that the project has written down: the first that is free.
  const home = e.type === 'Member' && bare(e.value).type === 'Name' ? librariesNow().libraries.find(mod.unit, bare(e.value).name) : null
  const free = home?.sort === 'enum' && home.values.find((one) => !taken.has(`.${one}`))
  return free ? code.slice(0, code.length - e.name.length) + free : null
}

/** Whether two values are of one kind: two texts, two numbers, or two of the same list. */
function isAlike(mod, one, other) {
  const [a, b] = [one, other].map((node) => wordOf(mod, node))
  const home = (node) => textOf(mod, bare(node)).replace(/\w+$/, '')
  return !a || !b || (a[0] === b[0] && (a[0] !== '.' || home(one) === home(other)))
}

const isItem = ({ tag }) => tag === 'DropdownMenuItem'
const isRadio = ({ tag }) => /^(Radio|RadioListTile|CupertinoRadio)$/.test(tag)
/** Those that a widget has to be told from. */
function besideIn(mod, element) {
  const all = [...mod.elements.values()].filter((one) => one !== element)
  const { listNode } = standing(element)
  if (!isRadio(element)) return all.filter((one) => listNode && standing(one).listNode === listNode)
  const group = (one) => (argOf(one.node, 'groupValue') ? textOf(mod, argOf(one.node, 'groupValue').value) : null)
  return all.filter((one) => isRadio(one) && one.owner === element.owner && group(one) === group(element))
}

/** Gives one widget that has come to its place a value or a key of its own. @returns {((s: import('magic-string').default) => void) | null} null when it needs none */
function owning(mod, element) {
  const name = isItem(element) || isRadio(element) ? 'value' : isKeyed(standing(element)) ? 'key' : null
  if (!name) return null
  const arg = argOf(element.node, name)
  const others = besideIn(mod, element).flatMap((one) => argOf(one.node, name)?.value ?? [])
  const taken = new Set(others.map((one) => wordOf(mod, one)).filter(Boolean))
  if (name === 'value') {
    // One that comes from another list may have a value that nothing here can have.
    const stranger = arg && isItem(element) && others.every((one) => !isAlike(mod, one, arg.value)) ? others[0] : null
    if (!arg || !(stranger || taken.has(wordOf(mod, arg.value)) || others.some((one) => textOf(mod, one) === textOf(mod, arg.value)))) return null
    const next = another(mod, stranger ?? arg.value, taken)
    if (!next && isItem(element)) throw new EditError('У каждого пункта этого списка в коде своё значение, и придумать новое здесь нельзя. Попросите Claude добавить пункт.')
    return next && ((s) => s.overwrite(arg.value.start, arg.value.end, next))
  }
  const isFixed = Boolean(fixedBy(element.way))
  const like = others.find((one) => wordOf(mod, one))
  if (arg) {
    if (!others.some((one) => textOf(mod, one) === textOf(mod, arg.value)) && !taken.has(wordOf(mod, arg.value))) return null
    const next = another(mod, arg.value, taken)
    return (s) => {
      if (!next) unfix(s, mod, [...element.way, element.node.args, arg, arg.value])
      s.overwrite(arg.value.start, arg.value.end, next ?? 'UniqueKey()')
    }
  }
  const next = like && another(mod, like, taken)
  const key = next ?? (others.length ? 'UniqueKey()' : `${isFixed ? '' : 'const '}ValueKey('item')`)
  if (!element.told.some((one) => one.name === 'key')) return (s) => new Pen(s, mod, element.way, element.look ?? { needs: new Set(), at: null }).wrap(element.cover, 'KeyedSubtree', `key: ${key}, `, false)
  return (s) => {
    // A key that is made on the spot is another one with every widget, so what has it cannot be made once for the whole app.
    if (!next && others.length) unfix(s, mod, [...element.way, { type: 'New' }])
    insert(s, mod, rowOf(element.node.args), placesOf(element.node).length, `key: ${key}`)
  }
}

/** What a list to choose from has chosen before anybody has touched it, where the code writes that out: right there, or as the first value of a name, `String _sort = 'price'`. */
function chosenFirst(mod, element) {
  const value = (argOf(element.node, 'value') ?? argOf(element.node, 'initialValue'))?.value
  if (!value || wordOf(mod, value)) return value ?? null
  const e = bare(value)
  const home = e.type === 'Name' ? element.way.findLast(({ type }) => type === 'Class') : null
  const made = []
  const visit = (node) => {
    if (node.type === 'Made' && node.name === e.name && node.value) made.push(node.value)
    for (const child of children(node)) visit(child)
  }
  if (home) visit(home)
  return made.length === 1 && wordOf(mod, made[0]) ? made[0] : null
}
/** The values of the items in such a list. */
const valuesIn = (mod, element) => {
  const list = listOf(mod, element, 'items')
  return list ? [...mod.elements.values()].filter((one) => standing(one).listNode === list && isItem(one)).flatMap((one) => argOf(one.node, 'value')?.value ?? []) : []
}
/** Chooses another item where the chosen one has gone with an edit. */
function choosing(before, mod, element) {
  const was = /^DropdownButton(FormField)?$/.test(element.tag) ? before.elements.get(element.id) : null
  const chosen = was && chosenFirst(mod, element)
  const word = chosen && wordOf(mod, chosen)
  if (!word || !valuesIn(before, was).some((one) => wordOf(before, one) === word)) return null
  const left = valuesIn(mod, element)
  return left.length && !left.some((one) => wordOf(mod, one) === word) ? (s) => s.overwrite(chosen.start, chosen.end, textOf(mod, left[0])) : null
}

/**
 * Lets everything have what tells it from others after an edit.
 * @param {object} before the file as it was
 * @param {object} now the file with the edit
 * @returns {object} the file with all of it that belongs to the edit
 */
export function withOwn(before, now) {
  /** What stands with others where it did not stand before. */
  const isNewThere = (element) => !before.elements.has(element.id) || standing(before.elements.get(element.id)).holds?.id !== standing(element).holds?.id
  const next = (mod) => {
    for (const element of mod.elements.values()) {
      const change = (isNewThere(element) && owning(mod, element)) || choosing(before, mod, element)
      if (change) return change
    }
    return null
  }
  let mod = now
  for (let n = 0, change; n < 100 && (change = next(mod)); n++) mod = inSteps(mod, change)
  return mod
}
