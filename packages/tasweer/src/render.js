// Applies one edit to a module. Drafts are a list of edits applied one after another (draft.js).
import MagicString from 'magic-string'
import { changeClasses, classKey, layoutClasses, tokens } from './classes.js'
import { applyDart } from './dart/change.js'
import { markOf } from './dart/lex.js'
import { dialectOf, isInCode, langOf } from './dialect.js'
import { changeDrawing } from './drawings.js'
import { changeIcon } from './icons.js'
import { missing, placeOf, sourceOf, unmarked } from './ids.js'
import { addImports } from './imports.js'
import { around, beside, brackets, cut, inside, pair, remove, startOf } from './layout.js'
import { EditError } from './errors.js'
import { libraryPuts } from './library.js'
import { changeList } from './lists.js'
import { classesNow, redress } from './looks.js'
import { namesOf, renamed } from './names.js'
import { readMarkup } from './nodes.js'
import { children, MARK, ownKeys, tagName, VOID, ways } from './parse.js'
import { changePaint } from './paints.js'
import { addHooks, checkGuards, reach } from './reach.js'
import { putsFor } from './sheets.js'
import { changeOf } from './skin.js'
import { placesOf } from './sources.js'

export { EditError, missing, sourceOf, unmarked }

const attrNode = (element, name) =>
  element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

const nameEnd = ({ node: { openingElement: open } }) => (open.typeArguments ?? open.typeParameters ?? open.name).end
/** Adds the id every element carries while it is a draft. Before spreads, so the page's instance wins. */
export const mark = (s, element, id, name = MARK) => (element.thing ? s.appendLeft((element.node.types ?? element.node.args).start, markOf(id)) : s.appendLeft(nameEnd(element), ` ${name}="${id}"`))

/** @param {import('./dialect.js').Kind} [kind] what the tag is, where that is known better than from its file alone */
function setAttr(s, mod, element, name, value, kind = element.node.isComponent) {
  const existing = attrNode(element, name)
  const text = () => dialectOf(mod).attr(name, value, kind)
  // Vue may have `class` and `:class` in one tag, and what is written here takes the place of both.
  if (mod.sfc && existing) for (const other of element.node.openingElement.attributes) if (other !== existing && other.type === 'JSXAttribute' && other.name.name === name) s.remove(other.start - mod.code.slice(0, other.start).match(/\s*$/)[0].length, other.end)
  if (existing && value === null) {
    let start = existing.start
    while (/\s/.test(mod.code[start - 1])) start--
    s.remove(start, existing.end)
  } else if (existing) s.overwrite(existing.start, existing.end, text())
  else if (value !== null) {
    // One attribute per line stays one attribute per line.
    const start = element.mark?.end ?? nameEnd(element)
    const first = element.node.openingElement.attributes.find((a) => a !== element.mark)
    const gap = first ? mod.code.slice(start, first.start).match(/\s*$/)[0] : ''
    s.appendLeft(start, `${gap.includes('\n') ? gap : ' '}${text()}`)
  }
}

function need(map, id) {
  const found = map.get(id)
  if (!found) throw missing(id)
  return found
}

function rename(s, element, name) {
  const { openingElement, closingElement } = element.node
  s.overwrite(openingElement.name.start, openingElement.name.end, name)
  if (closingElement) s.overwrite(closingElement.name.start, closingElement.name.end, name)
}

const slots = (cva) => [cva.base, ...Object.values(cva.groups).flatMap(Object.values)].filter(Boolean)
/** The classes that an edit of classes changes. `picked` are the ways of the look that the page shows. */
export function classesOf(mod, { target, picked }) {
  const look = mod.elements.get(target)?.className
  return look ? classesNow(look, picked) : ([...mod.cvas.values()].flatMap(slots).find((x) => x.target === target)?.classes ?? '')
}

/** The block has a place of its own among other blocks. */
function movable(mod, id) {
  const element = need(mod.elements, id)
  if (!element.list) throw new EditError('Это основа страницы или компонента, отдельно её не взять.')
  if (!element.whole) throw new EditError(element.loop ? 'Этот блок повторяется из списка в коде.' : 'Этот блок собирается в коде, отдельно его не взять.')
  return element
}
/** What a component of Vue shows in one of its places is told by `<template #name>`, and only there. */
function standing(mod, id) {
  const element = movable(mod, id)
  if (element.node.slot) throw new EditError('Это место для содержимого компонента, отдельно его не взять.')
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

/** Where a component of Svelte has what is put into it: right between its tags, or in `{#snippet children()}`. */
const childrenOf = ({ node }) => node.children.find((c) => c.expression?.type === 'SnippetExpression' && c.expression.name === 'children')?.expression.body ?? node.children.find((c) => c.slot === 'default') ?? node

/** The outermost elements of a piece of code. */
const outermost = (node) => (node.type === 'JSXElement' ? [node] : [...children(node)].flatMap(outermost))
/**
 * In Astro a block says itself for which place of the component around it it is: `slot="actions"`. Beside another block it is for the same place
 * as that one, and anywhere else for none.
 * @param {string | null} seat the attribute as it is written
 */
function seated(text, seat) {
  if (!seat && !/\sslot\b/.test(text)) return text
  const s = new MagicString(text)
  for (const element of outermost(readMarkup(text, 'astro').program)) {
    const { seat: own, openingElement: open } = element
    const end = attrNode({ node: element }, MARK)?.end ?? open.name.end
    if (own && seat) s.overwrite(own.start, own.end, seat)
    else if (own) s.remove(own.start - text.slice(0, own.start).match(/\s*$/)[0].length, own.end)
    else if (seat) s.appendLeft(end, ` ${seat}`)
  }
  return s.toString()
}

/** Vue shows only one block in these. */
const ONE = /^(Base)?Transition$|^KeepAlive$/
function putBeside(s, mod, element, side, text) {
  const { listNode } = element
  if (mod.sfc && listNode?.openingElement && ONE.test(tagName(listNode.openingElement.name))) throw new EditError('Здесь может стоять только один блок: он появляется и исчезает с анимацией.')
  return listNode ? beside(s, mod, listNode, element.unitNode, side, text) : pair(s, mod, element, side, text)
}

function put(s, mod, place, text) {
  if (langOf(mod) === 'astro') text = seated(text, mod.elements.get(place.before ?? place.after)?.node.seat?.raw ?? null)
  if (place.into) {
    const holder = need(mod.elements, place.into)
    const { openingElement: open, closingElement: close, isRaw } = holder.node
    if (VOID.has(holder.tag) || isRaw || (!close && !open.selfClosing)) throw new EditError('Внутрь этого элемента ничего не положить.')
    return inside(s, mod, childrenOf(holder), place.first ? 'first' : 'last', text)
  }
  const goal = need(mod.elements, place.before ?? place.after)
  if (goal.node.slot) throw new EditError('Рядом с местом для содержимого компонента ничего не поставить. Выберите блок внутри него.')
  if (!goal.list) throw new EditError('Рядом с основой страницы или компонента ничего не поставить. Выберите место внутри неё.')
  putBeside(s, mod, goal, place.before ? 'before' : 'after', text)
}

/** Leaves its place in the code. An attribute that showed nothing else goes with it, and what the code makes for some other place is nothing then. */
function takeOut(s, mod, { whole, listNode, slot }) {
  if (listNode) remove(s, mod, listNode, whole)
  else if (slot.attr) setAttr(s, mod, slot.holder, tagName(slot.attr.name), null)
  else s.overwrite(...brackets(mod.code, slot.seat), 'null')
}

/** One way of `v-if` and `v-else` goes. When it is the first one, the next takes over. */
function takeBranch(s, mod, { node, listNode }) {
  if (langOf(mod) === 'svelte') return takePart(s, node.branch)
  const { by, next, parts, whole, node: own } = node.branch
  if (!listNode) throw new EditError('Это основа страницы или компонента, отдельно её не взять.')
  remove(s, mod, { ...listNode, openingElement: listNode.openingElement, children: listNode.children.flatMap((c) => (c === whole ? parts : c)) }, own)
  if (by.name === 'if' && next) s.overwrite(next.start, next.end, next.name === 'else' ? `v-if="!(${by.exp})"` : `v-if=${mod.code.slice(next.start, next.end).replace(/^[^=]*=\s*/, '')}`)
}

/** The same for `{#if}` of Svelte: a part goes with the tag that it begins with. */
function takePart(s, { start, end, first, test, next }) {
  if (first && next) s.overwrite(start, next.end, `{#if ${next.test ?? `!(${test})`}}`)
  else s.remove(start, end)
}

/** @param {{ start: number, end: number, text: string }} one */
function write(s, { start, end, text }) {
  if (start === end) s.appendLeft(start, text)
  else if (text) s.overwrite(start, end, text)
  else s.remove(start, end)
}

const change = {
  text(s, mod, edit) {
    const { node, texts } = need(mod.elements, edit.id)
    const child = node.children[placeOf(texts, edit)]
    if (child?.type !== 'JSXText') throw new EditError(edit.was === undefined ? 'Этот текст приходит из данных, а не из разметки.' : 'Этого текста здесь уже нет: код изменился.')
    const raw = mod.code.slice(child.start, child.end)
    const [lead, tail] = [/^(\s|&(nbsp|ensp|emsp|thinsp|#160|#xa0);)*/i, /(\s|&(nbsp|ensp|emsp|thinsp|#160|#xa0);)*$/i].map((blank) => raw.match(blank)[0].length)
    s.overwrite(child.start + lead, child.end - tail, dialectOf(mod).words(edit.value))
  },
  /** The element asks for another phrase. */
  phrase(s, mod, edit) {
    const keys = ownKeys(need(mod.elements, edit.id)).filter((n) => n.value === edit.was)
    if (!keys.length) throw new EditError('Этот текст в коде уже другой.')
    for (const { start, end } of keys) s.overwrite(start + 1, end - 1, edit.value)
  },
  list: (s, mod, edit) => changeList(s, mod.file, mod.code, mod.ast, edit),
  icon: changeIcon,
  /** Another colour of the whole site, or how round its corners are. */
  token(s, mod, edit) {
    write(s, changeOf(mod.file, mod.code, edit))
  },
  /** Another look for what a stylesheet dresses, or a library of components: both may stand in the file of a component. */
  rule: (s, mod, edit) => putsFor(mod.file, mod.code, edit).forEach((one) => write(s, one)),
  library: (s, mod, edit) => libraryPuts(mod.file, mod.code, edit).forEach((one) => write(s, one)),
  paint: (s, mod, edit) => changePaint(s, mod.file, mod.code, mod.ast, edit, mod),
  prop(s, mod, edit) {
    setAttr(s, mod, need(mod.elements, edit.id), edit.name, edit.value)
  },
  /** An attribute shows another picture. Whatever else named the old one, for other screens or in other kinds, goes. */
  picture(s, mod, edit) {
    if (edit.drawn) return changeDrawing(s, mod, edit)
    const element = need(mod.elements, edit.id)
    const { value } = attrNode(element, edit.name) ?? {}
    const node = placesOf(value)[edit.at]?.node
    if (!node || sourceOf(mod, node) !== edit.was) throw new EditError('Картинка в коде уже другая.')
    const code = renamed(edit.code, addImports(s, mod, edit.needs, { after: edit.id }))
    const dialect = dialectOf(mod)
    // Only code needs the braces of `{photo}`, and in Vue the colon of `:src`.
    if (mod.sfc && (node === value || node === value.expression)) {
      const { start, end } = attrNode(element, edit.name)
      s.overwrite(start, end, /^(["'])[^"'&\\]*\1$/.test(code) ? dialect.attr(edit.name, code.slice(1, -1), element.node.isComponent) : dialect.bound(edit.name, code, element.node.isComponent))
    } else if (mod.sfc) s.overwrite(node.start, node.end, dialect.code(code))
    else if (node === value.expression && /^(["'])[^"'&\\]*\1$/.test(code)) s.overwrite(value.start, value.end, `"${code.slice(1, -1)}"`)
    else s.overwrite(node.start, node.end, node === value && !/^["']/.test(code) ? `{${code}}` : code)
    for (const name of ['srcSet', 'srcset', 'sizes']) if (name !== edit.name && attrNode(element, name)) setAttr(s, mod, element, name, null)
    const frame = mod.elements.get(element.parent)
    if (frame?.tag === 'picture') for (const one of frame.node.children) if (one.type === 'JSXElement' && tagName(one.openingElement.name) === 'source') remove(s, mod, frame.node, one)
    // The size in the tag holds the place of the picture until it comes, so it has its proportions.
    const { width, height } = element.props
    if (edit.size && Number(width) > 0 && Number(height) > 0 && !/(^|[\s:])object-/.test(element.className?.classes ?? '')) {
      const next = Math.round((Number(width) * edit.size[1]) / edit.size[0])
      if (next !== Number(height)) setAttr(s, mod, element, 'height', typeof height === 'string' ? String(next) : next)
    }
  },
  class(s, mod, edit) {
    if (edit.target.includes('#')) {
      const cva = [...mod.cvas.values()].find((c) => edit.target.startsWith(`${c.id}/`))
      const slot = cva && slots(cva).find((x) => x.target === edit.target)
      if (!slot) throw new EditError('Вариант не найден.')
      redress(s, slot, { changes: edit.changes })
      if (slot === cva.base) for (const [repeat, changes] of repeats(cva, edit.changes)) redress(s, repeat, { changes })
      return
    }
    const element = need(mod.elements, edit.target)
    if (element.className) return redress(s, element.className, edit)
    if (element.hasClassName) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить.')
    const classes = changeClasses('', edit.changes)
    if (classes) setAttr(s, mod, element, 'className', classes, edit.kind)
  },
  move(s, mod, edit) {
    const element = standing(mod, edit.id)
    const goal = need(mod.elements, edit.place.into ?? edit.place.before ?? edit.place.after)
    const target = edit.place.into ? goal.node : goal.unitNode
    const { whole, listNode } = element
    if (goal === element && !edit.place.into) return
    if (target && target.start >= whole.start && target.end <= whole.end) {
      if (target === whole && !edit.place.into) return
      throw new EditError('Блок нельзя положить внутрь него самого.')
    }
    checkGuards(mod, element, mod, edit.place)
    addHooks(s, mod, edit.place, reach(mod, whole, mod, edit.place).hooks)
    const text = cut(mod, whole, startOf(mod, listNode, whole))
    takeOut(s, mod, element)
    put(s, mod, edit.place, text)
  },
  remove(s, mod, edit) {
    const element = movable(mod, edit.id)
    const { node, whole } = element
    if (edit.was !== undefined && sourceOf(mod, whole) !== edit.was) throw new EditError('Блок в коде уже другой.')
    // One that goes to another file takes all of the condition along.
    if (edit.to || whole === node || !shows(whole.expression, node)) return takeOut(s, mod, element)
    if (!isInCode(mod)) return takeBranch(s, mod, element)
    s.overwrite(...brackets(mod.code, node), 'null')
  },
  duplicate(s, mod, edit) {
    const first = standing(mod, edit.id)
    const last = edit.last ? standing(mod, edit.last) : first
    putBeside(s, mod, last, 'after', unmarked(cut(mod, run(mod, first, last))))
  },
  wrap(s, mod, edit) {
    const element = need(mod.elements, edit.id)
    if (element.node.slot) standing(mod, edit.id)
    // `animate:flip` works only right in the list that it moves things of.
    if (attrNode(element, 'key') || element.node.openingElement.attributes.some((a) => /^animate:/.test(a.raw))) throw new EditError('Этот блок повторяется из списка в коде.')
    // In Vue `v-else` has to stand right after its `v-if`, so they are wrapped together.
    const { branch } = element.node
    const node = edit.last ? run(mod, element, need(mod.elements, edit.last)) : branch?.by && !branch.single ? branch.whole : element.node
    const seat = langOf(mod) === 'astro' ? (element.node.seat?.raw ?? null) : null
    around(s, mod, node, `<div ${dialectOf(mod).classWord}="${edit.classes}"${seat ? ` ${seat}` : ''}>`, '</div>', (text) => (seat ? seated(text, null) : text))
  },
  insert(s, mod, edit) {
    const locals = addImports(s, mod, edit.needs, edit.place)
    addHooks(s, mod, edit.place, edit.hooks?.map((hook) => ({ ...hook, line: renamed(hook.line, locals) })))
    put(s, mod, edit.place, renamed(edit.code, locals, langOf(mod)))
  },
  /** What a block of another file needs from here is made known to all files. Another one may have asked for the same before. */
  share(s, mod, edit) {
    const given = new Set(mod.exports.values())
    const asked = edit.names.filter((name) => !given.has(name))
    const isAsked = (line) => [line.id, ...(line.declarations ?? []).map((one) => one.id)].some((id) => id && [...namesOf(id)].some((name) => asked.includes(name)))
    const lines = mod.ast.program.body.filter(isAsked)
    if (asked.length && !lines.length) throw missing(mod.file)
    for (const line of lines) s.appendRight(line.start, 'export ')
  },
  replace(s, mod, edit) {
    const element = need(mod.elements, edit.id)
    const local = addImports(s, mod, [edit], { after: edit.id }).get(edit.component)
    const keep = element.className ? layoutClasses(element.className.classes) : ''
    setAttr(s, mod, element, 'className', keep || null, edit.kind)
    const props = Object.entries(edit.props).filter(([, v]) => v !== null)
    if (edit.wrap) {
      const attrs = [...props, ['asChild', true]].map(([name, value]) => ` ${dialectOf(mod).attr(name, value, true)}`).join('')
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
    const group = cva?.node?.properties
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
  const was = new Map(Object.keys(changes).map((key) => [key, tokens(cva.base.classes).findLast((cls) => classKey(cls) === key)]))
  return slots(cva).filter((slot) => slot !== cva.base).flatMap((slot) => {
    const same = Object.entries(changes).filter(([key, value]) => value && was.get(key) && tokens(slot.classes).includes(was.get(key)))
    return same.length ? [[slot, Object.fromEntries(same)]] : []
  })
}

/** Source of the module after one edit. */
export function apply(mod, edit) {
  if (mod.dart) return applyDart(mod, edit).code
  const s = new MagicString(mod.code)
  if (!Object.hasOwn(change, edit.type)) throw new EditError('Неизвестный тип правки.')
  if (edit.typed && mod.sfc) mod.sfc.typed = true
  change[edit.type](s, mod, edit)
  return s.toString()
}
