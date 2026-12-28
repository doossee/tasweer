// Applies one edit to a module. Drafts are a list of edits applied one after another (draft.js).
import MagicString from 'magic-string'
import { changeClasses, layoutClasses, tokens } from './classes.js'
import { addImports } from './imports.js'
import { around, beside, cut, inside, pair, remove, startOf } from './layout.js'
import { EditError } from './errors.js'
import { freeNames } from './names.js'
import { children, MARK, ownKeys, tagName, VOID, ways } from './parse.js'
import { addHooks, reach } from './reach.js'

export { EditError }

const jsxText = (value) => (/[{}<>&]/.test(value) || value !== value.trim() ? `{${JSON.stringify(value)}}` : value)

const attrText = (name, value) => {
  if (value === true) return name
  if (typeof value !== 'string') return `${name}={${JSON.stringify(value)}}`
  return /["&\\\n]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`
}

const attrNode = (element, name) =>
  element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

const nameEnd = ({ node: { openingElement: open } }) => (open.typeArguments ?? open.typeParameters ?? open.name).end
/** Adds the id every element carries while it is a draft. Before spreads, so the page's instance wins. */
export const mark = (s, element, id) => s.appendLeft(nameEnd(element), ` ${MARK}="${id}"`)
export const unmarked = (code) => code.replace(new RegExp(` ${MARK}="[^"]*"`, 'g'), '')

function setAttr(s, mod, element, name, value) {
  const existing = attrNode(element, name)
  if (existing && value === null) {
    let start = existing.start
    while (/\s/.test(mod.code[start - 1])) start--
    s.remove(start, existing.end)
  } else if (existing) s.overwrite(existing.start, existing.end, attrText(name, value))
  else if (value !== null) {
    // One attribute per line stays one attribute per line.
    const start = element.mark?.end ?? nameEnd(element)
    const first = element.node.openingElement.attributes.find((a) => a !== element.mark)
    const gap = first ? mod.code.slice(start, first.start) : ''
    s.appendLeft(start, `${gap.includes('\n') ? gap : ' '}${attrText(name, value)}`)
  }
}

function need(map, id) {
  const found = map.get(id)
  if (!found) throw new EditError('Элемент не найден: файл изменился. Обновите страницу редактора.')
  return found
}

function rename(s, element, name) {
  const { openingElement, closingElement } = element.node
  s.overwrite(openingElement.name.start, openingElement.name.end, name)
  if (closingElement) s.overwrite(closingElement.name.start, closingElement.name.end, name)
}

const slots = (cva) => [cva.base, ...Object.values(cva.groups).flatMap(Object.values)].filter(Boolean)
/** The classes that an edit of classes changes. */
export const classesOf = (mod, target) => (target.includes('#') ? [...mod.cvas.values()].flatMap(slots).find((x) => x.target === target) : mod.elements.get(target)?.className)?.classes ?? ''

/** The part of the code that holds a place: a box, or what the place is next to stands in. */
export const spotOf = (goal, place) => (place.into ? goal.node : (goal.listNode ?? goal.slot?.attr))

/** The block has a place of its own among other blocks. */
function movable(mod, id) {
  const element = need(mod.elements, id)
  if (!element.list) throw new EditError('Это основа страницы или компонента, отдельно её не взять.')
  if (!element.whole) throw new EditError(element.loop ? 'Этот блок повторяется из списка в коде.' : 'Этот блок собирается в коде, отдельно его не взять.')
  return element
}

const NOTHING = /^(Null|Boolean)Literal$/
/** Whether a condition still has something to show when this block is gone. */
const shows = (e, node) => e !== node && !NOTHING.test(e.type) && e.name !== 'undefined' && (!ways(e).length || ways(e).some((way) => shows(way, node)))

/** Neighbours from the first to the last, with all that stands between them, as one piece of markup. */
function run(mod, first, last) {
  if (first === last) return first.whole
  const list = first.listNode
  if (!list || list !== last.listNode || first.unitNode.start > last.unitNode.start) throw new EditError('Вместе это можно сделать только с соседними блоками.')
  const [from, to] = [first, last].map(({ unitNode }) => list.children.indexOf(unitNode))
  return { type: 'JSXFragment', start: first.unitNode.start, end: last.unitNode.end, loc: { start: first.unitNode.loc.start, end: last.unitNode.loc.end }, children: list.children.slice(from, to + 1) }
}

/** `{user && <Card>{user.name}</Card>}`: outside of that condition there may be no user to read from. */
export function checkGuards(mod, node, target) {
  const inside = (outer, inner) => outer.start <= inner.start && inner.end <= outer.end
  const code = mod.code.slice(node.start, node.end)
  const visit = (n) => {
    const branches = n.type === 'ConditionalExpression' ? [n.consequent, n.alternate] : n.type === 'LogicalExpression' && n.operator === '&&' ? [n.right] : []
    const branch = branches.find((b) => inside(b, node))
    if (branch && !(target && inside(branch, target))) {
      const name = freeNames(n.test ?? n.left).find((x) => new RegExp(`(^|[^.\\w$])${x.replace(/\$/g, '\\$')}\\s*[.[]`).test(code))
      if (name) throw new EditError(`Блок показывается, только когда есть ${name}, и берёт из него данные. Там, куда вы его несёте, этого условия нет.`)
    }
    for (const child of children(n)) if (inside(child, node)) visit(child)
  }
  visit(mod.ast.program)
}

const putBeside = (s, mod, element, side, text) =>
  element.listNode ? beside(s, mod, element.listNode, element.unitNode, side, text) : pair(s, mod, element, side, text)

function put(s, mod, place, text) {
  if (place.into) {
    const { node, tag } = need(mod.elements, place.into)
    if (VOID.has(tag)) throw new EditError('Внутрь этого элемента ничего не положить.')
    return inside(s, mod, node, place.first ? 'first' : 'last', text)
  }
  const goal = need(mod.elements, place.before ?? place.after)
  if (!goal.list) throw new EditError('Рядом с основой страницы или компонента ничего не поставить. Выберите место внутри неё.')
  putBeside(s, mod, goal, place.before ? 'before' : 'after', text)
}

/** Leaves its place in the code. An attribute that showed nothing else goes with it. */
function takeOut(s, mod, { whole, listNode, slot }) {
  if (listNode) remove(s, mod, listNode, whole)
  else setAttr(s, mod, slot.holder, tagName(slot.attr.name), null)
}

const change = {
  text(s, mod, edit) {
    const child = need(mod.elements, edit.id).node.children[edit.index]
    if (child?.type !== 'JSXText') throw new EditError('Этот текст приходит из данных, а не из разметки.')
    const raw = mod.code.slice(child.start, child.end)
    const lead = raw.length - raw.trimStart().length
    const tail = raw.length - raw.trimEnd().length
    s.overwrite(child.start + lead, child.end - tail, jsxText(edit.value))
  },
  /** The element asks for another phrase. */
  phrase(s, mod, edit) {
    const keys = ownKeys(need(mod.elements, edit.id)).filter((n) => n.value === edit.was)
    if (!keys.length) throw new EditError('Этот текст в коде уже другой.')
    for (const { start, end } of keys) s.overwrite(start + 1, end - 1, edit.value)
  },
  prop(s, mod, edit) {
    setAttr(s, mod, need(mod.elements, edit.id), edit.name, edit.value)
  },
  class(s, mod, edit) {
    const rewrite = (slot, classes) => {
      const quote = mod.code[slot.node.start]
      s.overwrite(slot.node.start, slot.node.end, quote + classes + quote)
    }
    if (edit.target.includes('#')) {
      const cva = [...mod.cvas.values()].find((c) => edit.target.startsWith(`${c.id}/`))
      const slot = cva && slots(cva).find((x) => x.target === edit.target)
      if (!slot) throw new EditError('Вариант не найден.')
      rewrite(slot, changeClasses(slot.classes, edit.changes))
      if (slot === cva.base) for (const [repeat, classes] of repeats(cva, edit.changes)) rewrite(repeat, classes)
      return
    }
    const element = need(mod.elements, edit.target)
    if (element.className) return rewrite(element.className, changeClasses(element.className.classes, edit.changes))
    if (element.hasClassName) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить.')
    const classes = changeClasses('', edit.changes)
    if (classes) setAttr(s, mod, element, 'className', classes)
  },
  move(s, mod, edit) {
    const element = movable(mod, edit.id)
    const goal = need(mod.elements, edit.place.into ?? edit.place.before ?? edit.place.after)
    const target = edit.place.into ? goal.node : goal.unitNode
    const { whole, listNode } = element
    if (goal === element && !edit.place.into) return
    if (target && target.start >= whole.start && target.end <= whole.end) {
      if (target === whole && !edit.place.into) return
      throw new EditError('Блок нельзя положить внутрь него самого.')
    }
    addHooks(s, mod, goal.owner, reach(mod, whole, mod, goal, Boolean(edit.place.into)))
    checkGuards(mod, whole, spotOf(goal, edit.place))
    const text = cut(mod, whole, startOf(mod, listNode, whole))
    takeOut(s, mod, element)
    put(s, mod, edit.place, text)
  },
  remove(s, mod, edit) {
    const element = movable(mod, edit.id)
    const { node, whole } = element
    // One that goes to another file takes all of the condition along.
    if (edit.to || whole === node || !shows(whole.expression, node)) return takeOut(s, mod, element)
    const { parenthesized, parenStart } = node.extra ?? {}
    s.overwrite(parenthesized ? parenStart : node.start, parenthesized ? mod.code.indexOf(')', node.end) + 1 : node.end, 'null')
  },
  duplicate(s, mod, edit) {
    const first = movable(mod, edit.id)
    const last = edit.last ? movable(mod, edit.last) : first
    putBeside(s, mod, last, 'after', unmarked(cut(mod, run(mod, first, last))))
  },
  wrap(s, mod, edit) {
    const element = need(mod.elements, edit.id)
    if (attrNode(element, 'key')) throw new EditError('Этот блок повторяется из списка в коде.')
    const node = edit.last ? run(mod, element, need(mod.elements, edit.last)) : element.node
    around(s, mod, node, `<div className="${edit.classes}">`, '</div>')
  },
  insert(s, mod, edit) {
    let text = edit.code
    for (const [name, local] of addImports(s, mod, edit.needs)) {
      if (local !== name) text = text.replace(new RegExp(`(</?)${name}\\b`, 'g'), `$1${local}`)
    }
    // Another edit may have brought the same hook in the meantime.
    const owner = mod.elements.get(edit.place.into ?? edit.place.before ?? edit.place.after)?.owner
    const body = mod.components.get(owner)?.fn.body
    addHooks(s, mod, owner, edit.hooks?.filter(({ line }) => !mod.code.slice(body?.start, body?.end).includes(line)))
    put(s, mod, edit.place, text)
  },
  replace(s, mod, edit) {
    const element = need(mod.elements, edit.id)
    const local = addImports(s, mod, [edit]).get(edit.component)
    const keep = element.className ? layoutClasses(element.className.classes) : ''
    setAttr(s, mod, element, 'className', keep || null)
    const props = Object.entries(edit.props).filter(([, v]) => v !== null)
    if (edit.wrap) {
      const attrs = [...props.map(([k, v]) => ` ${attrText(k, v)}`), ' asChild'].join('')
      s.prependRight(element.node.start, `<${local}${attrs}>`)
      s.appendLeft(element.node.end, `</${local}>`)
    } else {
      rename(s, element, local)
      // A real button is focusable by itself: drop the props that imitated one.
      if (edit.component === 'Button' && element.tag !== 'button') for (const p of ['role', 'tabIndex']) if (attrNode(element, p)) setAttr(s, mod, element, p, null)
      for (const [k, v] of props) setAttr(s, mod, element, k, v)
    }
  },
  variant(s, mod, edit) {
    const cva = [...mod.cvas.values()].find((c) => c.id === edit.cva)
    const group = cva?.node.properties
      .find((p) => (p.key.name ?? p.key.value) === 'variants')
      ?.value.properties.find((p) => (p.key.name ?? p.key.value) === edit.group)?.value
    const last = group?.properties.at(-1)
    if (!last) throw new EditError('В компоненте нет группы вариантов.')
    const lineStart = mod.code.lastIndexOf('\n', last.start) + 1
    const indent = mod.code.slice(lineStart).match(/^\s*/)[0]
    const key = /^[A-Za-z_$][\w$]*$/.test(edit.name) ? edit.name : JSON.stringify(edit.name)
    s.appendLeft(last.end, `,\n${indent}${key}: "${edit.classes}"`)
  },
}

/** A size or variant that merely repeats the old base value must follow the base. */
function repeats(cva, changes) {
  const base = tokens(cva.base.classes)
  return Object.values(cva.groups).flatMap(Object.values).flatMap((slot) => {
    const next = tokens(slot.classes).map((cls) => {
      for (const [key, value] of Object.entries(changes)) {
        const old = base.findLast((b) => changeClasses(b, { [key]: null }) === '')
        if (value && old && cls === old) return value
      }
      return cls
    }).join(' ')
    return next === tokens(slot.classes).join(' ') ? [] : [[slot, next]]
  })
}

/** Source of the module after one edit. */
export function apply(mod, edit) {
  const s = new MagicString(mod.code)
  if (!Object.hasOwn(change, edit.type)) throw new EditError('Неизвестный тип правки.')
  change[edit.type](s, mod, edit)
  return s.toString()
}
