// A page as far as a stylesheet needs one: elements with tags, classes and places, and sheets with the rules that a browser would make of them.

const NAME = String.raw`(?:\\.|[\w-])+`
const WITHIN = String.raw`(?:[^()]|\([^()]*\))*`
const PART = new RegExp(String.raw`\.(?<cls>${NAME})|\[(?<mark>[\w-]+)\]|:where\((?<where>${WITHIN})\)|:not\((?<not>${WITHIN})\)|:(?<state>[\w-]+)|(?<tag>\*|${NAME})`, 'g')

/** Whether one element fits a selector without spaces in it. */
const isOne = (dom, selector) =>
  [...selector.matchAll(PART)].every(({ groups: { cls, mark, where, not, state, tag } }) => {
    if (cls) return dom.classList.contains(cls.replace(/\\(.)/g, '$1'))
    if (mark) return dom.hasAttribute(mark)
    if (where !== undefined) return where.split(',').some((one) => dom.matches(one.trim()))
    if (not !== undefined) return !dom.matches(not)
    if (state) return state === 'first-child' ? dom.parentElement?.children[0] === dom : state === 'last-child' ? dom.parentElement?.children.at(-1) === dom : state === 'root' && !dom.parentElement
    return tag === '*' || tag === dom.localName
  })
function fits(dom, selector) {
  const parts = selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+(?![^(]*\))/)
  const find = (at, i) => {
    if (!at || !isOne(at, parts[i])) return false
    if (i === 0) return true
    if (parts[i - 1] === '>') return find(at.parentElement, i - 2)
    for (let up = at.parentElement; up; up = up.parentElement) if (find(up, i - 1)) return true
    return false
  }
  return find(dom, parts.length - 1)
}

/** A line like `padding: 4px 8px !important` as the browser keeps it. */
const styleOf = (text, parentRule) => {
  const read = (text) => new Map(text.split(';').filter((line) => line.trim()).map((line) => {
    const at = line.indexOf(':')
    const value = line.slice(at + 1).trim()
    return [line.slice(0, at).trim(), { value: value.replace(/\s*!important$/, ''), priority: value.endsWith('!important') ? 'important' : '' }]
  }))
  let lines = read(text)
  return {
    parentRule,
    get length() { return lines.size },
    get cssText() { return [...lines].map(([name, { value, priority }]) => `${name}: ${value}${priority && ' !important'};`).join(' ') },
    set cssText(text) { lines = read(text) },
    // What is said of all is the answer to everything, whatever it is called.
    getPropertyValue: (name) => (lines.get(name) ?? lines.get('all'))?.value ?? '',
    getPropertyPriority: (name) => lines.get(name)?.priority ?? '',
    setProperty: (name, value, priority = '') => void (value ? lines.set(name, { value, priority }) : lines.delete(name)),
    removeProperty: (name) => void lines.delete(name),
    [Symbol.iterator]: () => lines.keys(),
  }
}

/** What an element says itself, by the names that scripts have for it: `{ marginTop: '4px' }`. */
const keyOf = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
export const inline = (says) => new Proxy({
  ...says,
  important: new Set(),
  getPropertyPriority(name) { return this.important.has(keyOf(name)) ? 'important' : '' },
  setProperty(name, value, priority) {
    const key = keyOf(name)
    this[key] = value
    if (value && priority === 'important') this.important.add(key)
  },
}, {
  // `style.color = 'red'` is no important one any more, whatever it was.
  set(style, key, value) {
    style.important.delete(key)
    style[key] = value
    return true
  },
})

class CSSStyleRule {
  constructor(selectorText, text, sheet) {
    Object.assign(this, { selectorText, parentStyleSheet: sheet })
    this.style = styleOf(text, this)
  }
}
class CSSMediaRule { constructor(conditionText, cssRules) { Object.assign(this, { conditionText, cssRules }) } }
class CSSLayerBlockRule { constructor(name, cssRules) { Object.assign(this, { name, cssRules }) } }

/** Reads `.a { … } @media (…) { … } @layer base { … }`. */
function rulesIn(text, sheet) {
  const rules = []
  for (let i = 0; i < text.length; ) {
    const open = text.indexOf('{', i)
    if (open < 0) break
    let end = open + 1
    for (let depth = 1; depth; end++) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0
    const [head, body] = [text.slice(i, open).trim(), text.slice(open + 1, end - 1)]
    const [, media] = head.match(/^@media (.*)$/) ?? []
    const [, layer] = head.match(/^@layer (.*)$/) ?? []
    rules.push(media ? new CSSMediaRule(media, rulesIn(body, sheet)) : layer ? new CSSLayerBlockRule(layer, rulesIn(body, sheet)) : new CSSStyleRule(head, body.trim(), sheet))
    i = end
  }
  return rules
}

/** `dom('div.card[data-v-1]', [ … ], 'color: red')`: an element with its classes, the marks that a framework puts on it, what is in it, and its own style. */
export function dom(what, children = [], style = '') {
  const marks = [...what.matchAll(/\[([\w-]+)\]/g)].map(([, mark]) => mark)
  const [localName, ...classes] = what.replace(/\[[\w-]+\]/g, '').split('.')
  const one = {
    localName, marks, children, childNodes: children, parentElement: null, dataset: {}, isConnected: true,
    className: classes.join(' '),
    classList: Object.assign([...classes], { contains: (name) => classes.includes(name) }),
    style: styleOf(style),
    attributes: marks.map((name) => ({ name, value: '' })),
    getAttribute: (name) => (name === 'class' ? one.className : null),
    hasAttribute: (name) => (name === 'class' ? classes.length > 0 : marks.includes(name)),
    matches: (selector) => selector.split(/,(?![^(]*\))/).some((part) => fits(one, part)),
    closest: (selector) => { for (let at = one; at; at = at.parentElement) if (at.matches(selector)) return at; return null },
    querySelectorAll: (selector) => children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]),
    querySelector: (selector) => one.querySelectorAll(selector)[0] ?? null,
    contains: (other) => { for (let at = other; at; at = at.parentElement) if (at === one) return true; return false },
  }
  for (const child of children) child.parentElement = one
  return one
}

const MEETS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b }
/** Whether a window of some width meets a condition, `(min-width: 600px) and (width < 900px)`. It is a light one and no paper, and all else that is no width is met. */
const isMetBy = (query, width) =>
  !/\bprint\b|prefers-color-scheme: dark/.test(query) && [...query.matchAll(/\(([^()]*)\)/g)].every(([, said]) => {
    const [, side, limit] = said.match(/^(min|max)-width: ([\d.]+)px$/) ?? []
    const [, sign, n] = said.match(/^width ([<>]=?) ([\d.]+)px$/) ?? []
    return side ? MEETS[side === 'min' ? '>=' : '<='](width, Number(limit)) : !sign || MEETS[sign](width, Number(n))
  })

/** The page with these sheets, each with the file that it comes from. */
export function pageOf(root, sheets, width = 1200) {
  const defaultView = { innerWidth: width, matchMedia: (query) => ({ matches: isMetBy(query, width) }), CSS: { supports: () => true }, getComputedStyle: () => ({ direction: 'ltr' }) }
  const styleSheets = Object.entries(sheets).map(([file, text]) => {
    const sheet = { disabled: false, media: { mediaText: '' }, ownerNode: { getAttribute: () => file } }
    return Object.assign(sheet, { cssRules: rulesIn(text, sheet) })
  })
  const doc = { defaultView, styleSheets, adoptedStyleSheets: [], querySelectorAll: (selector) => root.querySelectorAll(selector), createElement: (name) => dom(name) }
  const visit = (one) => { one.ownerDocument = doc; one.children.forEach(visit) }
  visit(root)
  doc.documentElement = Object.assign(dom('html'), { ownerDocument: doc })
  return doc
}

// The parts of a browser that a selector is asked with.
globalThis.CSSStyleSheet = class {
  insertRule(text) { this.cssRules = [{ selectorText: text.replace(/\s*\{\}$/, '') }] }
  deleteRule() {}
}
globalThis.CSS = { escape: (name) => name.replace(/[^\w-]/g, '\\$&') }
/** A canvas that knows `#142878`, `rgb(20, 40, 120)` and some colours by their names, and paints nothing for the rest. */
const PAINTS = { black: '#000000', gray: '#808080', white: '#ffffff', red: '#ff0000', blue: '#0000ff' }
const brush = {
  clearRect() {}, fillRect() {},
  getImageData() {
    const numbers = brush.fillStyle.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
    if (numbers) return { data: [...numbers.slice(1).map(Number), 255] }
    const parts = (PAINTS[brush.fillStyle] ?? brush.fillStyle).match(/^#(..)(..)(..)$/)
    return { data: parts ? [...parts.slice(1).map((two) => Number.parseInt(two, 16)), 255] : [0, 0, 0, 0] }
  },
}
globalThis.document ??= { documentElement: { dataset: {} }, createElement: () => ({ getContext: () => brush }) }
