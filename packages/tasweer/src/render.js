// Applies one edit to a module. Drafts are a list of edits applied one after another (draft.js).
import MagicString from 'magic-string'
import { keyIn, writtenAs } from './angularfile.js'
import { become, rename } from './become.js'
import { changeClasses, classKey, layoutClasses, tokens } from './classes.js'
import { askFor, classesAsked, putWord, quoteOf, sheetsTaken } from './cssmodules.js'
import { applyDart } from './dart/change.js'
import { markOf } from './dart/lex.js'
import { dialectOf, isInCode, langOf } from './dialect.js'
import { changeDrawing } from './drawings.js'
import { changeIcon } from './icons.js'
import { missing, placeOf, sourceOf, unmarked } from './ids.js'
import { addImports, tidied } from './imports.js'
import { putInTag } from './inline.js'
import { around, beside, brackets, cut, inside, pair, remove, startOf, stepped } from './layout.js'
import { EditError } from './errors.js'
import { libraryPuts } from './library.js'
import { changeList } from './lists.js'
import { classesNow, everyClass, inQuotes, redress } from './looks.js'
import { namesOf, renamed } from './names.js'
import { readMarkup } from './nodes.js'
import { withOwnNames } from './ownnames.js'
import { changePaint } from './paints.js'
import { children, looksIn, MARK, namedIn, oneMore, ownKeys, tagName, VOID, ways } from './parse.js'
import { outOfQuotes, penFor } from './pen.js'
import { addHooks, checkGuards, reach } from './reach.js'
import { putsFor } from './sheets.js'
import { changeOf } from './skin.js'
import { plainName, said } from './selectors.js'
import { placesOf } from './sources.js'
import { giveUses } from './uses.js'

export { EditError, missing, sourceOf, unmarked }

const attrNode = (element, name) =>
  element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

const nameEnd = ({ node: { openingElement: open } }) => (open.typeArguments ?? open.typeParameters ?? open.name).end
/** Adds the id every element carries while it is a draft. Before spreads, so the page's instance wins. The tag that a component of Angular stands in has its id in the settings of that. */
export function mark(s, element, id, name = MARK) {
  const { node, thing } = element
  if (thing) s.appendLeft((node.types ?? node.args).start, markOf(id))
  else if (node.isHost) s.appendLeft(node.markAt, ` /* ${name}="${id}" */`)
  else s.appendLeft(nameEnd(element), ` ${name}="${id}"`)
}

/** What a component of Angular says of the tag that it stands in: `host: { class: 'block' }`. */
function setHost(s, mod, { node }, name, value) {
  const { code } = mod
  const { settings, by } = node
  const existing = attrNode({ node }, name)
  if (existing) throw new EditError('Это свойство задано в настройках компонента, здесь его не изменить. Попросите Claude.')
  if (value === null) return
  const object = settings && said(settings, 'host')
  if (!settings || (object && object.type !== 'ObjectExpression')) throw new EditError(`Настройки ${by} собираются в коде, здесь их не изменить. Попросите Claude.`)
  const text = `${name === 'className' ? 'class' : JSON.stringify(name)}: '${String(value).replace(/[\\']/g, '\\$&')}'`
  const [first] = object?.properties ?? []
  if (first) return void s.appendLeft(first.start, `${text}, `)
  if (object) return void s.overwrite(object.start, object.end, `{ ${text} }`)
  const last = settings.properties.at(-1)
  if (!last) return void s.appendLeft(settings.start + 1, ` host: { ${text} } `)
  const start = code.lastIndexOf('\n', last.start) + 1
  s.appendLeft(last.end, `,${code.slice(start, last.start).trim() ? ' ' : `\n${code.slice(start, last.start)}`}host: { ${text} }`)
}

/** Where the attributes end that a component of Angular is known by: `<button appButton`. All others stand after them. */
const ownEnd = ({ node, mark: own }) => {
  const [first] = node.openingElement.attributes.filter((a) => a !== own)
  return node.known?.includes(first?.name?.name) ? first.end : null
}

/**
 * @param {string | number | boolean | { code: string } | null} value
 * @param {import('./dialect.js').Kind} [kind] what the tag is, where that is known better than from its file alone
 */
function setAttr(s, mod, element, name, value, kind = element.node.isComponent) {
  if (element.node.isHost) return setHost(s, mod, element, name, value)
  const existing = attrNode(element, name)
  const text = () => (value.code ? dialectOf(mod).bound(name, value.code, kind) : typeof value === 'string' ? s.typed(element.node.start, dialectOf(mod).attr(name, value, kind)) : dialectOf(mod).attr(name, value, kind))
  // Vue may have `class` and `:class` in one tag, and what is written here takes the place of both.
  if (mod.sfc && existing) for (const other of element.node.openingElement.attributes) if (other !== existing && other.type === 'JSXAttribute' && other.name.name === name) s.remove(other.start - mod.code.slice(0, other.start).match(/\s*$/)[0].length, other.end)
  if (existing && value === null) {
    let start = existing.start
    while (/\s/.test(mod.code[start - 1])) start--
    s.remove(start, existing.end)
  } else if (existing) s.overwrite(existing.start, existing.end, text())
  else if (value !== null) {
    // One attribute per line stays one attribute per line.
    const start = ownEnd(element) ?? element.mark?.end ?? nameEnd(element)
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


const slots = (cva) => [cva.base, ...Object.values(cva.groups).flatMap(Object.values)].filter(Boolean)
/** The classes that an edit of classes changes. `picked` are the ways of the look that the page shows. */
export function classesOf(mod, { target, picked }) {
  const look = mod.elements.get(target)?.className
  return look ? classesNow(look, picked) : (looksIn(mod).flatMap(slots).find((x) => x.target === target)?.classes ?? '')
}

const isBase = () => new EditError('Это основа страницы или компонента, отдельно её не взять.')
/** An element that stands in this file: the own tag of a component of Angular stands where the component is used. */
export function present(mod, id) {
  const element = need(mod.elements, id)
  if (element.node.isHost) throw isBase()
  return element
}
/** The block has a place of its own among other blocks. */
export function movable(mod, id) {
  const element = need(mod.elements, id)
  if (!element.list) throw isBase()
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

/** A browser ends a paragraph where a block begins, and Angular and Svelte take that for a mistake. */
function isInParagraph(mod, { parent }) {
  const around = mod.elements.get(parent)
  return Boolean(around) && ((around.node.said ?? around.tag) === 'p' || isInParagraph(mod, around))
}

/** What a browser leaves in the parts of a table. It takes all else out of there, and shows none of them anywhere else. */
const IN_TABLE = { table: /^(caption|colgroup|thead|tbody|tfoot|tr)$/, thead: /^tr$/, tbody: /^tr$/, tfoot: /^tr$/, tr: /^t[dh]$/, colgroup: /^col$/ }
const PART = /^(caption|col|colgroup|thead|tbody|tfoot|tr|td|th)$/
/** A tag of HTML itself. What a component shows, or a tag that only the code knows, nobody can tell from here. */
const PLAIN = /^(?!(template|slot|script|style|component)$)[a-z][a-z0-9]*$/
const isStray = (tag, parent) => PLAIN.test(tag) && PLAIN.test(parent) && !(IN_TABLE[parent] ?? { test: (one) => !PART.test(one) }).test(tag)
const tagIn = ({ node, tag }) => node.said ?? tag

/** What a drawing is made of, and what a page is made of. A browser shows none of the one in the other. */
const DRAWN = /^(animate(Motion|Transform)?|circle|clipPath|defs|desc|ellipse|fe[A-Z]\w+|filter|foreignObject|g|image|line(arGradient)?|marker|mask|mpath|path|pattern|poly(gon|line)|radialGradient|rect|stop|symbol|text(Path)?|tspan|use)$/
const SHOWN = /^(abbr|address|article|aside|audio|b|bdi|bdo|blockquote|br|button|canvas|cite|code|data|datalist|dd|del|details|dfn|dialog|div|dl|dt|em|embed|fieldset|figcaption|figure|footer|form|h[1-6]|header|hgroup|hr|i|iframe|img|input|ins|kbd|label|legend|li|main|map|mark|menu|meter|nav|object|ol|optgroup|option|output|p|picture|pre|progress|q|ruby|s|samp|search|section|select|small|span|strong|sub|summary|sup|table|t[dh]|textarea|time|u|ul|var|video|wbr|[a-z]\w*-[\w-]*)$/
/** These are nowhere but in a drawing, also when the drawing itself is in another file. */
const SURELY = /^(circle|ellipse|g|path|poly(gon|line)|rect|tspan)$/
/** Whether a block is a drawing, or something in one. */
const isDrawing = (mod, element) => {
  const tag = element && tagIn(element)
  return Boolean(tag) && tag !== 'foreignObject' && (tag === 'svg' || isDrawn(mod, element))
}
/** Whether it is a part of one. */
const isDrawn = (mod, element) => SURELY.test(tagIn(element)) || isDrawing(mod, mod.elements.get(element.parent))

/**
 * Refuses a place where a browser has no room for these blocks.
 * @param {object} [parent] what they come into
 * @param {object} [beside] what is there already. Of a place in a component, or in none at all, this one tells what it is for.
 */
function checkRoom(mod, parent, text, beside) {
  const own = parent ? tagIn(parent) : ''
  const next = beside && !PLAIN.test(own) ? tagIn(beside) : ''
  const isInDrawing = isDrawing(mod, parent) || SURELY.test(next)
  const isTable = own in IN_TABLE || PART.test(next)
  if (!isInDrawing && !isTable && ![...text.matchAll(/<([a-z]\w*)/gi)].some(([, tag]) => PART.test(tag) || DRAWN.test(tag))) return
  const tags = outermost(readMarkup(text, langOf(mod)).program).map((node) => node.said ?? tagName(node.openingElement.name))
  const isElsewhere = (tag) => isStray(tag, own) || (PLAIN.test(tag) && PLAIN.test(next) && PART.test(tag) !== PART.test(next))
  if (tags.some(isElsewhere)) throw new EditError(isTable ? 'Между строками и ячейками таблицы другому блоку места нет: браузер его оттуда уберёт. Положите его в ячейку.' : 'Строка и ячейка живут только в таблице: в другом месте браузер их не покажет.')
  if (isInDrawing && tags.some((tag) => SHOWN.test(tag))) throw new EditError('Внутрь рисунка другой блок не положить: браузер его там не покажет.')
  if (!isInDrawing && (own === 'a' || SHOWN.test(own) || SHOWN.test(next)) && tags.some((tag) => DRAWN.test(tag))) throw new EditError('Это часть рисунка, и живёт она только в нём: в другом месте браузер её не покажет.')
}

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
  if (listNode?.isAlone) throw new EditError('Здесь может стоять только один блок: страница ждёт, пока до него дойдут или его тронут, и тогда показывает остальное.')
  return listNode ? beside(s, mod, listNode, element.unitNode, side, text) : pair(s, mod, element, side, text)
}

function put(s, mod, place, text) {
  if (langOf(mod) === 'astro') text = seated(text, mod.elements.get(place.before ?? place.after)?.node.seat?.raw ?? null)
  const around = place.into ? mod.elements.get(place.into)?.node : mod.elements.get(place.before ?? place.after)?.listNode
  if (around?.isAsItIs && /\{\{|@\w|\s[[(*#]|<\w+-/.test(text)) throw new EditError('Здесь Angular показывает код как есть, и такой блок на этом месте работать не будет.')
  if (place.into) {
    const holder = need(mod.elements, place.into)
    const { openingElement: open, closingElement: close, isRaw } = holder.node
    if (holder.takes === false) throw new EditError('Внутрь этого блока ничего не положить: его текст целиком приходит из кода.')
    checkRoom(mod, holder, text, [...mod.elements.values()].find((one) => one.parent === holder.id))
    if (VOID.has(holder.tag) || isRaw || (!close && !open.selfClosing)) throw new EditError('Внутрь этого элемента ничего не положить.')
    return inside(s, mod, childrenOf(holder), place.first ? 'first' : 'last', text)
  }
  const goal = need(mod.elements, place.before ?? place.after)
  if (goal.node.slot) throw new EditError('Рядом с местом для содержимого компонента ничего не поставить. Выберите блок внутри него.')
  if (!goal.list) throw new EditError('Рядом с основой страницы или компонента ничего не поставить. Выберите место внутри неё.')
  if (goal.listNode) checkRoom(mod, mod.elements.get(goal.parent), text, goal)
  putBeside(s, mod, goal, place.before ? 'before' : 'after', text)
}

/** In a template of Angular a block may have names that are taken where it comes to. */
const named = (mod, place, text, ...more) => (langOf(mod) === 'angular' ? withOwnNames(mod, place, text, ...more) : text)

/** Leaves its place in the code. An attribute that showed nothing else goes with it, and what the code makes for some other place is nothing then. */
function takeOut(s, mod, { whole, listNode, slot }) {
  if (listNode?.isAlone) throw new EditError('Без этого блока остальное не покажется: страница ждёт, пока до него дойдут или его тронут. Попросите Claude в чате.')
  if (listNode) remove(s, mod, listNode, whole)
  else if (slot.attr) setAttr(s, mod, slot.holder, tagName(slot.attr.name), null)
  else s.overwrite(...brackets(mod.code, slot.seat), 'null')
}

/** One way of `v-if` and `v-else` goes. When it is the first one, the next takes over. */
function takeBranch(s, mod, { node, listNode }) {
  if (langOf(mod) === 'svelte') return takePart(s, node.branch)
  if (langOf(mod) === 'angular') return takeBlock(s, mod, node.branch)
  const { by, next, parts, whole, node: own } = node.branch
  if (!listNode) throw isBase()
  remove(s, mod, { ...listNode, openingElement: listNode.openingElement, children: listNode.children.flatMap((c) => (c === whole ? parts : c)) }, own)
  if (by.name === 'if' && next) s.overwrite(next.start, next.end, next.name === 'else' ? `v-if="!(${by.exp})"` : `v-if=${mod.code.slice(next.start, next.end).replace(/^[^=]*=\s*/, '')}`)
}

/** The same for `{#if}` of Svelte: a part goes with the tag that it begins with. */
function takePart(s, { start, end, first, test, next }) {
  if (first && next) s.overwrite(start, next.end, `{#if ${next.test ?? `!(${test})`}}`)
  else s.remove(start, end)
}

/** The same for `@if (isOpen) {` of Angular. Each part of it ends by itself. */
function takeBlock(s, { code }, { start, end, first, isSwitch, test, next }) {
  if (first && next && !isSwitch) s.overwrite(start, next.end, `@if (${next.test ?? `!(${test})`}) {`)
  else s.remove(start - code.slice(0, start).match(/\s*$/)[0].length, end)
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
    const [lead, tail] = [/^(\s|&(nbsp|ngsp|ensp|emsp|thinsp|#160|#xa0);)*/i, /(\s|&(nbsp|ngsp|ensp|emsp|thinsp|#160|#xa0);)*$/i].map((blank) => raw.match(blank)[0].length)
    s.overwrite(child.start + lead, child.end - tail, s.typed(child.start, dialectOf(mod).words(edit.value)))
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
  /** Another look in the tag of the block itself: `style={{ gap: 8 }}`. */
  inline(s, mod, { id, changes }) {
    putInTag(s, mod, need(mod.elements, id), Object.assign({}, ...Object.values(changes).map(({ css }) => css)))
  },
  prop(s, mod, edit) {
    const element = need(mod.elements, edit.id)
    // Without what it is known by, `<button appButton>`, it would be no component any more.
    const own = edit.value === null && langOf(mod) === 'angular' && element.node.isComponent && writtenAs(keyIn(mod, element.tag), element.node.said)?.attrs.find(([name]) => name === edit.name)
    const attr = own && !own[1] && attrNode(element, edit.name)
    if (attr) s.overwrite(attr.start, attr.end, edit.name)
    else setAttr(s, mod, element, edit.name, own ? own[1] : edit.value)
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
    const [, quote] = (node === value && edit.was.match(/^\\?(["'])/)) || []
    // Words stay words: `class="bg-[url('/tea.png')]"` is another one between the same quotes.
    if (quote && code.length > 1 && code.indexOf(quote) === 0 && code.indexOf(quote, 1) === code.length - 1) s.overwrite(node.start, node.end, code)
    // Only code needs the braces of `{photo}`, and in Vue the colon of `:src`.
    else if (mod.sfc && (node === value || node === value.expression)) {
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
      const looks = looksIn(mod).find((one) => edit.target.startsWith(`${one.id}/`))
      const slot = looks && slots(looks).find((x) => x.target === edit.target)
      if (!slot) throw new EditError('Вариант не найден.')
      redress(s, slot, { changes: edit.changes })
      if (slot === looks.base) for (const [repeat, changes] of repeats(looks, edit.changes)) redress(s, repeat, { changes })
      return
    }
    const element = need(mod.elements, edit.target)
    if (element.className) return redress(s, element.className, edit)
    if (element.hasClassName) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить.')
    const classes = changeClasses('', edit.changes)
    if (classes) setAttr(s, mod, element, 'className', classes, edit.kind)
  },
  /** A class beside those that a block has, for a rule that is to be about it alone. With `from` it is one of a sheet that the file calls by a name of its own. */
  wear(s, mod, { id, name, from }) {
    const element = need(mod.elements, id)
    const { className: look, hasClassName } = element
    const sheet = from === undefined ? null : sheetsTaken(mod).find(({ source }) => source === from)
    if (sheet === undefined) throw new EditError('Этот файл больше не берёт свой вид из того файла стилей.')
    if (sheet ? classesAsked(mod).blocks.get(id)?.some((ask) => ask.source === from && ask.name === name) : everyClass(look).includes(name)) return
    if (!hasClassName) return setAttr(s, mod, element, 'className', sheet ? { code: askFor(sheet.local, name, quoteOf(mod.code)) } : name)
    // Words that are always there take one more, and so do all of those that the code picks from.
    const isOpen = look && (mod.sfc || look.spare || look.parts.some((part) => !part.ways) || look.parts.find(({ ways }) => ways.some(Boolean)).ways.every(Boolean))
    if (!sheet && isOpen) return redress(s, look, { changes: { [name]: name } })
    const attr = attrNode(element, 'className')
    if (mod.sfc || !attr?.value || !putWord(s, mod, attr, sheet ? { ask: askFor(sheet.local, name, quoteOf(mod.code)) } : { text: name })) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить.')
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
    addHooks(s, mod, edit.place, reach(mod, whole, mod, edit.place, { along: new Set(edit.along) }).hooks)
    const text = cut(mod, whole, startOf(mod, listNode, whole))
    takeOut(s, mod, element)
    put(s, mod, edit.place, named(mod, edit.place, text, whole, edit.along))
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
    putBeside(s, mod, last, 'after', named(mod, { after: last.id }, unmarked(cut(mod, run(mod, first, last)))))
  },
  wrap(s, mod, edit) {
    const element = present(mod, edit.id)
    if (element.node.slot) standing(mod, edit.id)
    // `animate:flip` works only right in the list that it moves things of.
    if (attrNode(element, 'key') || element.node.openingElement.attributes.some((a) => /^animate:/.test(a.raw))) throw new EditError('Этот блок повторяется из списка в коде.')
    // In Vue `v-else` has to stand right after its `v-if`, so they are wrapped together.
    const { branch } = element.node
    const node = edit.last ? run(mod, element, need(mod.elements, edit.last)) : branch?.by && !branch.single ? branch.whole : element.node
    const seat = langOf(mod) === 'astro' ? (element.node.seat?.raw ?? null) : null
    const tag = isInParagraph(mod, element) ? 'span' : 'div'
    const holder = mod.elements.get(element.parent)
    if (isDrawn(mod, element)) throw new EditError('Часть рисунка в ряд или колонку не обернуть: браузер её там не покажет.')
    if (isStray(tagIn(element), tag) || (holder && isStray(tag, tagIn(holder)))) throw new EditError('Части таблицы в ряд или колонку не обернуть: в таблице место только для её строк и ячеек.')
    const { classWord, bound } = dialectOf(mod)
    around(s, mod, node, `<${tag} ${edit.style ? bound('style', edit.style) : `${classWord}="${edit.classes}"`}${seat ? ` ${seat}` : ''}>`, `</${tag}>`, (text) => (seat ? seated(text, null) : text))
  },
  insert(s, mod, edit) {
    const locals = addImports(s, mod, edit.needs, edit.place)
    addHooks(s, mod, edit.place, edit.hooks?.map((hook) => ({ ...hook, line: renamed(hook.line, locals) })))
    const at = mod.elements.get(edit.place.into ?? edit.place.before ?? edit.place.after)?.node.start ?? 0
    const code = stepped(renamed(edit.code, locals, langOf(mod)), mod.code, langOf(mod))
    put(s, mod, edit.place, s.typed(at, named(mod, edit.place, code, undefined, edit.along)))
  },
  /** What a template has come to use, or does no longer, for the class of it in another file. */
  uses(s, mod, edit) {
    giveUses(s, mod, edit.asks)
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
    const element = present(mod, edit.id)
    if (isDrawn(mod, element)) throw new EditError('Часть рисунка на компонент не заменить.')
    const local = addImports(s, mod, [edit], { after: edit.id }).get(edit.component)
    const keep = element.className ? layoutClasses(element.className.classes) : ''
    setAttr(s, mod, element, 'className', keep || null, edit.kind)
    const props = Object.entries(edit.props).filter(([, v]) => v !== null)
    if (edit.wrap) {
      const attrs = [...props, ['asChild', true]].map(([name, value]) => ` ${dialectOf(mod).attr(name, value, true)}`).join('')
      s.prependRight(element.node.start, `<${local}${attrs}>`)
      s.appendLeft(element.node.end, `</${local}>`)
    } else {
      if (langOf(mod) === 'angular') become(s, mod, element, edit.componentKey ?? edit.component, props.map(([name]) => name))
      else rename(s, element, local)
      // A real button is focusable by itself: drop the props that imitated one.
      if ((langOf(mod) === 'angular' ? plainName(edit.component) : edit.component) === 'Button' && element.tag !== 'button') for (const p of ['role', 'tabIndex']) if (attrNode(element, p)) setAttr(s, mod, element, p, null)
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
    const { code } = mod
    const indent = code.slice(code.lastIndexOf('\n', last.start) + 1).match(/^\s*/)[0]
    const quote = code.slice(last.start, last.end).match(/["']/)?.[0] ?? '"'
    const key = /^[A-Za-z_$][\w$]*$/.test(edit.name) ? edit.name : quote + edit.name + quote
    s.appendLeft(last.end, `,${code.slice(group.start, last.start).includes('\n') ? `\n${indent}` : ' '}${key}: ${inQuotes(edit.classes, quote, last.end, { code })}`)
    // `tone?: 'sm' | 'md'` is asked for each value that a tag gives.
    for (const all of namedIn(mod, cva, edit.group)) {
      const { at, text } = oneMore(code, all, edit.name)
      s.appendLeft(at, text)
    }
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
  if (mod.dart) return applyDart(mod, edit)
  const s = penFor(mod)
  if (!Object.hasOwn(change, edit.type)) throw new EditError('Неизвестный тип правки.')
  if (edit.typed && mod.sfc) mod.sfc.typed = true
  change[edit.type](s, mod, edit)
  return edit.type === 'uses' ? tidied(mod, s.toString()) : s.toString()
}
