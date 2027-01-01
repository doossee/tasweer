// The thread that iconbook.js asks: it has the sets of icons, and the framework that draws them.
import fs from 'node:fs'
import Module, { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMainThread, parentPort } from 'node:worker_threads'
import { byWords, folderOf, isFiles, nameOfFile } from './iconnames.js'
import { filesIn, own } from './packages.js'

/** What tells one drawing from another. How large it is, how thick its lines are and its colours do not. */
const TELLS = /^(d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform)$/
/** Where the lines of a drawing go, the same for one of the page and for one that is drawn here. */
export const shapeOf = (markup) =>
  [...markup.matchAll(/<([a-z][\w-]*)((?:\s+[^\s=/>]+(?:="[^"]*")?)*)\s*\/?>/gi)].slice(1).flatMap(([, tag, attributes]) => {
    const told = [...attributes.matchAll(/([^\s=]+)="([^"]*)"/g)].filter(([, name]) => TELLS.test(name)).map(([, name, value]) => `${name}=${value}`).sort()
    return told.length ? [[tag, ...told].join(' ')] : []
  }).join('\n')

/** Some sets draw each of their icons in several ways, and the page may say in one place for all which one it is. */
const WAYS = [
  [/iconsax/, 'variant', ['Linear', 'Outline', 'Broken', 'Bold', 'Bulk', 'TwoTone']],
  [/phosphor/, 'weight', ['regular', 'thin', 'light', 'bold', 'fill', 'duotone']],
]
/** What an icon may have been told: that which is known, and then the rest. */
function looksLike(source, look) {
  const [, setting, values] = WAYS.find(([set]) => set.test(source) && !isFiles(source)) ?? []
  return setting && !(setting in look) ? [look, ...values.map((value) => ({ ...look, [setting]: value }))] : [look]
}

/** What a component calls itself. The names that a set gives it are others. */
export const callsItself = (one) => [...new Set([one, one?.render, one?.type, one?.type?.render].flatMap((o) => (o && /^(object|function)$/.test(typeof o) ? [o.displayName, o.name] : [])).filter((name) => typeof name === 'string' && name))]

/** Most packages have something for `require`, and with some of them only an import works out. */
async function read(source, from) {
  try {
    return createRequire(from)(source)
  } catch {
    return import(import.meta.resolve(source, pathToFileURL(from)))
  }
}

/** What a set gives that is a component. One icon may go by several names: Home, HomeIcon, LucideHome. The plainest is the first. */
function componentsOf(set, isComponent) {
  const names = new Map()
  for (const [name, one] of Object.entries(set).sort(([a], [b]) => a.length - b.length)) if (/^[A-Z]/.test(name) && isComponent(one)) names.set(one, [...(names.get(one) ?? []), name])
  const called = new Map()
  for (const one of names.keys()) for (const name of callsItself(one)) called.set(name, [...(called.get(name) ?? []), one])
  return { names, called }
}

/** What a drawing of an app on React Native is made of: a package has them that is there for phones. Here they are the tags that any drawing has. */
const PARTS = ['Svg', 'Circle', 'ClipPath', 'Defs', 'Ellipse', 'ForeignObject', 'G', 'Image', 'Line', 'LinearGradient', 'Marker', 'Mask', 'Path', 'Pattern', 'Polygon', 'Polyline', 'RadialGradient', 'Rect', 'Stop', 'Symbol', 'Text', 'TextPath', 'TSpan', 'Use']
const OF_PHONES = /^(style|testID|accessib.+|on[A-Z].*)$/
let isStoodIn = false
/** Nothing of a phone runs here, so its packages are never read. React Native has a twin for browsers, which the project shows its app with. */
function standIn(from) {
  if (isStoodIn) return
  const need = createRequire(from)
  const { createElement } = need('react')
  const plain = (props) => Object.fromEntries(Object.entries(props).filter(([name, value]) => !OF_PHONES.test(name) && /^(string|number|boolean)$/.test(typeof value)))
  const parts = Object.fromEntries(PARTS.map((name) => { const tag = name === 'TSpan' ? 'tspan' : name[0].toLowerCase() + name.slice(1); return [name, ({ children, ...props }) => createElement(tag, plain(props), children)] }))
  const load = Module._load
  Module._load = (name, ...rest) => (name === 'react-native-svg' ? { __esModule: true, ...parts, default: parts.Svg } : load(name === 'react-native' ? need.resolve('react-native-web') : name, ...rest))
  isStoodIn = true
}

/** A set for React, drawn by the React of the project. */
async function openReact(source, from) {
  const set = await read(source, from)
  const need = createRequire(from)
  const { createElement } = need('react')
  const { renderToStaticMarkup } = need('react-dom/server')
  const { names, called } = componentsOf(set, (one) => typeof one === 'function' || /forward_ref|memo/.test(String(one?.$$typeof)))
  return { names, calledSo: (all) => [...new Set(all.flatMap((name) => called.get(name) ?? []))], toldBy: () => [], draw: (one, props) => renderToStaticMarkup(createElement(one, props)) }
}

/** The same for Vue. */
async function openVue(source, from) {
  const set = await read(source, from)
  const need = createRequire(from)
  const { createSSRApp, h } = need('vue')
  const { renderToString } = need('vue/server-renderer')
  const { names } = componentsOf(set, (one) => typeof one === 'function' || Boolean(one?.render ?? one?.setup))
  return {
    names,
    ...byWords(names),
    draw: async (one, props) => (await renderToString(createSSRApp({ render: () => h(one, props) }))).replace(/<!--[^]*?-->/g, ''),
  }
}

const written = (name, attributes, inner = '') => `<${name}${Object.entries(attributes).map(([key, value]) => ` ${key}="${String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join('')}>${inner}</${name}>`
const drawn = ([name, { key: _, ...attributes }, inner = []]) => written(name, attributes, inner.map(drawn).join(''))
/** An icon of a set for Angular has its drawing beside it, `static icon = { name, size, node }`, and nobody has to run it. */
async function openAngular(source, from) {
  // Components of a package are put together when it is read, by a compiler that the project may have for its builds only.
  globalThis.ng ??= { ɵcompilerFacade: new Proxy({}, { get: () => () => ({}) }) }
  const { names } = componentsOf(await read(source, from), (one) => Array.isArray(one?.icon?.node))
  if (!names.size) throw new Error(`${source} has no icons that are components`)
  const draw = ({ icon: { name, size: side = 24, node } }, { size = side, width = size, height = size, color = 'currentColor', strokeWidth = 2, absoluteStrokeWidth = false }) =>
    written('svg', {
      xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `0 0 ${side} ${side}`, fill: 'none', stroke: color,
      'stroke-width': absoluteStrokeWidth ? (Number(strokeWidth) * side) / Number(size) : strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: `lucide lucide-${name}`,
    }, node.map(drawn).join(''))
  return { names, ...byWords(new Map([...names].map(([one, all]) => [one, [...all, one.icon.name]]))), draw }
}

/** Files that are drawings already. What their tag is told goes into it as it is. */
function openFiles(source, from) {
  const [owner, folder] = folderOf(source)
  const names = new Map([...filesIn(own(path.dirname(from), owner).dir, folder, '.svg')].map(([name, file]) => [file, [nameOfFile(name)]]))
  const draw = (file, look) => {
    const text = fs.readFileSync(file, 'utf8')
    return text.slice(text.indexOf('<svg')).replace(/^<svg\b[^>]*>/, (tag) => Object.entries(look).reduce((all, [name, value]) => all.replace(new RegExp(`\\s${name}="[^"]*"`), '').replace('<svg', () => `<svg ${name}="${String(value).replaceAll('"', '&quot;')}"`), tag))
  }
  return { names, ...byWords(names), draw }
}

/** A site of Astro may have components of all kinds on one page, and each kind has sets of its own. */
async function openOne(source, from, lang) {
  if (isFiles(source)) return openFiles(source, from)
  if (lang === 'angular') return openAngular(source, from)
  const kind = lang === 'astro' ? (source.match(/astro|svelte|vue/i)?.[0].toLowerCase() ?? 'jsx') : lang
  if (kind === 'native') standIn(from)
  if (kind === 'astro') return (await import('./astroset.js')).openAstro(source, from)
  if (kind === 'svelte') return (await import('./svelteset.js')).openSvelte(source, from)
  return kind === 'vue' ? openVue(source, from) : openReact(source, from)
}

/** Icons called alike. With more of them the names say nothing. */
const FEW = 5

export async function openSet(source, from, lang = 'jsx') {
  const { names, calledSo, toldBy, draw } = await openOne(source, from, lang)
  /** Some of what a set gives is no icon and fails on its own. */
  const markupOf = async (one, look) => {
    try {
      return (await draw(one, look)).match(/<svg\b[^>]*>(?!<\/svg>)[\s\S]*<\/svg>/)?.[0] ?? null
    } catch {
      return null
    }
  }
  const byName = new Map([...names].flatMap(([one, all]) => all.map((name) => [name, one])))
  const shapes = new Map()
  return {
    source,
    all: [...names.values()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })),
    draw: async (name, look) => (byName.has(name) ? markupOf(byName.get(name), look) : null),
    toldBy,
    /** Those that a component may be, by what it calls itself. */
    calledSo(all) {
      const found = calledSo(all)
      return found.length > FEW ? [] : found.map((one) => ({ names: names.get(one), draw: (look) => markupOf(one, look) }))
    },
    /** The names of the icon that has this shape. */
    async shapedSo(shape, look) {
      const key = JSON.stringify(look)
      if (!shapes.has(key)) shapes.set(key, Promise.all([...names].map(async ([one, names]) => [shapeOf((await markupOf(one, look)) ?? ''), names])).then((all) => new Map(all)))
      return (await shapes.get(key)).get(shape) ?? null
    },
  }
}

/** Several sets may have the same drawing by the same name, and then only the code tells which is meant. */
export async function findIn(sets, { svg, makers }) {
  const shape = shapeOf(svg)
  if (!shape) return []
  const inEach = async (find) => (await Promise.all(sets.map(async (set) => ({ source: set.source, ...(await find(set)) })))).filter((made) => made.names)
  const isIt = async (one, look) => shapeOf((await one.draw(look)) ?? '') === shape
  for (const { called, look } of makers) {
    const found = await inEach(async (set) => {
      for (const one of set.calledSo(called)) for (const told of looksLike(set.source, look)) if (await isIt(one, told)) return { names: one.names, look: told }
    })
    if (found.length) return found
  }
  // Some have no names of their own, and some are not known to the page by any.
  const look = makers.at(-1)?.look ?? {}
  const told = await inEach(async (set) => {
    for (const one of set.calledSo(set.toldBy(svg))) if (await isIt(one, look)) return { names: one.names, look }
  })
  if (told.length) return told
  return inEach(async (set) => {
    for (const told of looksLike(set.source, {})) {
      const names = await set.shapedSo(shape, told)
      if (names) return { names, look: { ...told, ...look } }
    }
  })
}

if (!isMainThread) {
  const sets = new Map()
  /** Null for one that is not installed, or is made for browsers only. */
  const setOf = ({ source, from, lang }) => {
    if (!sets.has(source)) sets.set(source, openSet(source, from, lang).catch(() => null))
    return sets.get(source)
  }
  const answer = async ({ all, draw, find, names, look, ...about }) => {
    if (all) return (await setOf(all))?.all ?? null
    if (find) return findIn((await Promise.all(find.map(setOf))).filter(Boolean), about)
    const set = await setOf(draw)
    return Promise.all(names.map((name) => set?.draw(name, look) ?? null))
  }
  parentPort.on('message', async ({ id, ...asked }) => parentPort.postMessage({ id, answer: await answer(asked) }))
}
