// An app on React Native as the editor meets it: its own code, with all that Tasweer writes into it, drawn by as much of React and of react-native-web as can be seen from outside.
import { moduleRunnerTransform, transformWithOxc } from 'vite'
import { preview } from '../../tasweer/src/draft.js'
import { looksFor } from '../../tasweer/src/native/looks.js'
import { signLooks } from '../../tasweer/src/native/places.js'
import { aboutOf, cssOf } from '../../tasweer/src/native/styles.js'
import { appWith } from '../../tasweer/test/phone.js'
import './alias.js'
import { dom, pageOf } from './page.js'

const { lookAt, blockAt, domsIn } = await import('../src/lib/own.ts')
const { readTree } = await import('../src/lib/tree.ts')
const { writtenOn } = await import('../src/lib/written.ts')

const SIDES = ['top', 'right', 'bottom', 'left']
const ALL_BOXES = { 'border-style': 'solid', ...Object.fromEntries(SIDES.flatMap((side) => [[`padding-${side}`, '0px'], [`margin-${side}`, '0px'], [`border-${side}-width`, '0px'], [`border-${side}-style`, 'solid'], [`border-${side}-color`, 'rgb(0, 0, 0)'], [side, 'auto']])) }
/** What react-native-web says of every box and of every text, before any style. */
const USUAL = {
  ...ALL_BOXES, display: 'flex', position: 'relative', 'flex-direction': 'column', 'align-items': 'stretch', 'justify-content': 'flex-start', 'flex-wrap': 'nowrap', 'flex-grow': '0', 'flex-shrink': '0', 'flex-basis': 'auto', 'row-gap': 'normal', 'column-gap': 'normal',
  'align-self': 'auto', width: 'auto', height: 'auto', 'min-width': '0px', 'min-height': '0px', 'max-width': 'none', 'max-height': 'none', 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'box-shadow': 'none', opacity: '1', overflow: 'visible', 'z-index': '0',
  ...Object.fromEntries(['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => [`border-${corner}-radius`, '0px'])),
}
/** Families of icons that are letters, each by the font that it is in. */
const FAMILIES = { Ionicons: 'ionicons', MaterialIcons: 'material', FontAwesome: 'FontAwesome' }
const LETTERS = { color: 'rgb(0, 0, 0)', 'font-size': '14px', 'font-weight': '400', 'font-style': 'normal', 'font-family': 'System', 'line-height': 'normal', 'letter-spacing': 'normal', 'text-align': 'start', 'text-transform': 'none', 'text-decoration-line': 'none' }

/** All objects in a style, which may be a list with lists in it. */
const flat = (style) => (Array.isArray(style) ? style.flatMap(flat) : style && typeof style === 'object' ? [style] : [])
/** One object of them all: of two that are about the same the last one counts. */
const flatten = (style) => Object.assign({}, ...flat(style))
/** An older style says a shadow by four names. What is for the browser says it by one. */
const shadowed = ({ shadowColor, shadowOffset, shadowOpacity, shadowRadius, elevation, ...style }) =>
  shadowColor || shadowOffset || shadowOpacity || shadowRadius
    ? { ...style, boxShadow: `rgba(${[1, 2, 3].map((at) => Number.parseInt((shadowColor ?? '#000')[at].repeat(2), 16)).join(', ')}, ${shadowOpacity ?? 1}) ${shadowOffset?.width ?? 0}px ${shadowOffset?.height ?? 0}px ${shadowRadius ?? 0}px 0px` }
    : style
/** What says something of a line in such an object: the narrower name does, `paddingLeft` before `padding`. */
const linesOf = (style) => new Map(Object.keys(style).filter((key) => style[key] !== undefined && style[key] !== null).sort((a, b) => aboutOf(a).level - aboutOf(b).level).flatMap((key) => aboutOf(key).lines.map((line) => [line, cssOf(key, style[key], line)])))

/** Draws the code of an app: what it exports, as the elements of a page. The computer that shows it is a light or a dark one. */
function drawer(scheme) {
  const made = new WeakSet()
  const styles = new WeakMap()
  const Fragment = Symbol('Fragment')
  let owner = null
  const h = (type, props, ...children) => ({ type, props: { ...props, ...(children.length && { children: children.length > 1 ? children : children[0] }) }, owner })
  const React = { createElement: h, Fragment, cloneElement: (one, props) => ({ ...one, props: { ...one.props, ...props } }), Children: { only: (one) => one } }

  const box = (cls, localName = 'div') => ({ style, children, ...rest }) => h(localName, { cls, style: flat(style), ...rest }, children)
  const Text = ({ style, children }) => h('div', { cls: 'css-text-1', style: flat(style) }, children)
  const View = box('css-view-1')
  const native = {
    StyleSheet: { create: (sheet) => { for (const style of Object.values(sheet)) made.add(style); return sheet }, flatten, compose: (one, other) => (one && other ? [one, other] : one || other), hairlineWidth: 1, absoluteFill: {} },
    View, Text, Pressable: ({ style, ...rest }) => h(View, { ...rest, style: typeof style === 'function' ? style({ pressed: false }) : style }), ScrollView: ({ style, contentContainerStyle, children }) => h(View, { style }, h(View, { style: contentContainerStyle }, children)), TextInput: box('css-textinput-1', 'input'),
    Image: ({ style }) => h('div', { cls: 'css-view-1', style: flat(style) }, h('img', { cls: 'css-image-1', style: [] })),
    ImageBackground: ({ style, children }) => h(View, { style }, h('img', { cls: 'css-image-1', style: [] }), children),
    FlatList: ({ style, data, renderItem }) => h(View, { style }, h(View, {}, data.map((item, index) => renderItem({ item, index })))),
    Platform: { OS: 'web', select: (all) => all.web ?? all.default },
    useColorScheme: () => scheme,
  }
  /** An icon that is a letter of a font, and one that is a drawing. Both are told their looks by settings, and take a style as well. */
  const letterOf = (fontFamily) => ({ size = 12, color = 'black', style }) => h(Text, { style: [{ fontSize: size, color }, style, { fontFamily, fontWeight: 'normal', fontStyle: 'normal' }] }, '\ue000')
  const drawing = ({ size = 24, color = 'currentColor', style }) => h('svg', { cls: 'lucide', style: flat(style), width: size, height: size, stroke: color }, h('path', { cls: 'line', style: [], stroke: color }))
  const modules = {
    react: { ...React, default: React },
    'react-native': native,
    // It makes one style of all that it is told, and gives it on. What stands in its place lays its own over that.
    'expo-router': { Link: ({ style, asChild, children }) => (asChild ? { ...children, props: { ...children.props, style: { ...flatten(style), ...children.props.style } } } : h(Text, { style: flatten(style) }, children)) },
    // What moves gets a copy of each.
    'react-native-reanimated': { default: { View: ({ style, children }) => h(View, { style: flat(style).map((one) => ({ ...one })) }, children) } },
    ...Object.fromEntries(Object.entries(FAMILIES).map(([name, font]) => [`@expo/vector-icons/${name}`, { default: letterOf(font) }])),
    '@expo/vector-icons': Object.fromEntries(Object.entries(FAMILIES).map(([name, font]) => [name, letterOf(font)])),
    'lucide-react-native': { Home: drawing, Heart: drawing },
  }

  /** The fibers of what a tag has made, with the elements of the page in those that are some. */
  function grow(what, up) {
    if (Array.isArray(what)) return what.flatMap((one) => grow(one, up))
    if (what === null || what === undefined || typeof what === 'boolean') return []
    const fiber = { key: null, return: up, child: null, sibling: null, _debugOwner: null }
    if (typeof what !== 'object') return [Object.assign(fiber, { tag: 6, memoizedProps: String(what), stateNode: { nodeType: 3, nodeValue: String(what) } })]
    const { type, props } = what
    Object.assign(fiber, { tag: typeof type === 'string' ? 5 : type === Fragment ? 7 : 0, type, elementType: type, memoizedProps: props, stateNode: null, _debugOwner: what.owner })
    const before = owner
    owner = fiber
    const shown = fiber.tag ? props.children : type(props)
    owner = before
    const inside = grow(shown, fiber)
    fiber.child = inside[0] ?? null
    inside.forEach((one, i) => { one.sibling = inside[i + 1] ?? null })
    if (fiber.tag === 5) {
      const hosts = (all) => all.flatMap((one) => (one.tag === 5 ? [one.stateNode] : one.tag === 6 ? [] : hosts(childrenOf(one))))
      const one = dom(`${type}.${props.cls}`, hosts(inside))
      const nodes = (all) => all.flatMap((one) => (one.tag === 5 || one.tag === 6 ? [one.stateNode] : nodes(childrenOf(one))))
      one.style.fontFamily = flatten(props.style).fontFamily ?? ''
      Object.assign(one, { getAttribute: (name) => (name === 'class' ? one.className : props[name] === undefined ? null : String(props[name])), __reactFiber$1: fiber, childNodes: nodes(inside), childElementCount: one.children.length, firstElementChild: one.children[0] ?? null, textContent: inside.map(wordsIn).join('') })
      styles.set(one, props.style)
      fiber.stateNode = one
    }
    return [fiber]
  }
  const childrenOf = (fiber) => { const all = []; for (let one = fiber.child; one; one = one.sibling) all.push(one); return all }
  const wordsIn = (fiber) => (fiber.tag === 6 ? fiber.memoizedProps : childrenOf(fiber).map(wordsIn).join(''))

  /** All that is said of an element in the browser. It asks the styles from the last one to the first: a name that is known already is passed over, and then what stands in the tag goes before the classes of a sheet. */
  const inBrowser = (all) => {
    const known = new Set()
    const [classes, tag] = [{}, {}]
    for (const given of [...all].reverse()) {
      const style = shadowed(given)
      for (const key of Object.keys(style)) if (style[key] !== undefined && style[key] !== null && !known.has(key)) known.add(key), ((made.has(given) ? classes : tag)[key] = style[key])
    }
    return new Map([...linesOf(classes), ...linesOf(tag)])
  }
  const onPhone = (all) => linesOf(flatten(all))
  return { h, Fragment, modules, grow, saidOf: (one) => { const all = styles.get(one) ?? []; return { web: inBrowser(all), phone: onPhone(all) } } }
}

/** A browser tells `#3b5bdb` by its numbers. */
const inNumbers = (value) => (/^#[\da-f]{6}$/i.test(value) ? `rgb(${[1, 3, 5].map((at) => Number.parseInt(value.slice(at, at + 2), 16)).join(', ')})` : value)

/** The code of an app as it runs, by what stands in its files. */
const built = new Map()
async function build(file, text) {
  if (!built.has(text)) {
    const js = await transformWithOxc(text, file, { jsx: { runtime: 'classic', pragma: 'h', pragmaFrag: 'Fragment', development: false }, sourcemap: false })
    built.set(text, (await moduleRunnerTransform(js.code, null, file, js.code)).code)
  }
  return built.get(text)
}
const AsyncFunction = (async () => {}).constructor

/**
 * @param {Record<string, string>} files the code of an app, where "App.tsx" is the page
 * @returns what `appWith` has for it, and `draw`, which shows the page as it is after all edits, and `show`, which reads it as the editor does
 */
export function phoneWith(files, { width = 390, page = 'App.tsx' } = {}) {
  const app = appWith(files)
  const { project } = app
  async function draw(scheme = 'light') {
    const { h, Fragment, modules, grow, saidOf } = drawer(scheme)
    const [known, last] = [new WeakMap(), new Map()]
    const keep = (key, style) => { if (style && typeof style === 'object') known.set(style, key), last.set(key, style) }
    const sign = Object.assign((key, its, isTable) => { if (isTable) for (const entry of Object.keys(its)) keep(`${key}.${entry}`, its[entry]); else keep(key, its); return its }, { of: (style) => known.get(style), by: (key) => last.get(key) })
    globalThis.__tasweerLook = sign
    const { mods } = project.scan()
    const ran = new Map()
    const run = async (file) => {
      if (ran.has(file)) return ran.get(file)
      const shown = project.isModule(file) ? project.shown(mods.get(file)) : null
      const exports = {}
      ran.set(file, exports)
      const code = await build(file, shown ? preview(shown, null, (s) => signLooks(s, shown)).code : project.shownText(file))
      await new AsyncFunction('__vite_ssr_import__', '__vite_ssr_exportName__', 'h', 'Fragment', code)(async (source) => modules[source] ?? run(await project.resolveFile(source, file)), (name, get) => Object.defineProperty(exports, name, { get, enumerable: true }), h, Fragment)
      return exports
    }
    const { default: App } = await run(page)
    const root = { tag: 3, key: null, type: null, memoizedProps: null, return: null, sibling: null }
    root.stateNode = { current: root }
    ;[root.child] = grow(h(App, {}), root)
    const topsIn = (fiber) => { const tops = []; for (let one = fiber; one; one = one.sibling) tops.push(...(one.tag === 5 ? [one.stateNode] : topsIn(one.child))); return tops }
    const body = dom('body', topsIn(root.child))
    const doc = Object.assign(pageOf(body, {}, width), { __reactContainer$1: root, body, querySelector: (selector) => body.querySelector(selector), querySelectorAll: () => [] })
    const all = []
    const visit = (one) => { all.push(one); one.children.forEach(visit) }
    body.children.forEach(visit)
    const isText = (one) => Boolean(one?.className.includes('css-text'))
    /** What the browser has for a line of CSS. Words among others are as those are. */
    const valueOf = (one, name) => {
      const said = saidOf(one).web.get(name)
      if (said !== undefined) return said
      if (one.localName === 'svg' && /^(width|height)$/.test(name)) return `${one.getAttribute(name)}px`
      if (isText(one) && name === 'display') return isText(one.parentElement) ? 'inline' : 'block'
      return isText(one) && isText(one.parentElement) && name in LETTERS ? valueOf(one.parentElement, name) : (LETTERS[name] ?? USUAL[name] ?? '')
    }
    const { matchMedia } = doc.defaultView
    Object.assign(doc.defaultView, {
      __tasweerLook: sign,
      matchMedia: (query) => (query.includes('prefers-color-scheme') ? { matches: query.includes(scheme) } : matchMedia(query)),
      getComputedStyle: (one) => new Proxy({ getPropertyValue: (name) => inNumbers(valueOf(one, name)), direction: 'ltr' }, { get: (its, key) => its[key] ?? inNumbers(valueOf(one, String(key).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))) }),
    })
    return { doc, all, saidOf, valueOf }
  }
  async function show(scheme) {
    const shown = await draw(scheme)
    const model = await project.model()
    const written = writtenOn(shown.doc, { rules: [], library: null, native: await looksFor(project) })
    const tree = readTree(shown.doc, model)
    const blockOf = (id, nth = 0) => blockAt(model, tree, written, id, tree.byId.get(id)?.[nth]?.doms[0])
    /** The look of a block of the code, where `nth` of its copies on the page is the one that is looked at, or of several as one. */
    const look = (id, nth, together) => { const block = blockOf(id, nth); return block && lookAt(written, model, block, domsIn(tree), together?.map((id) => blockOf(id))) }
    return { ...shown, model, tree, written, look }
  }
  return { ...app, draw, show }
}
