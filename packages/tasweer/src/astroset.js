// Sets of icons for Astro come the way they were written too: as files of Astro, or as data that a function of theirs makes a component of.
// Only Astro itself can run them, and it would make modules of two thousand files for that. What they draw stands in them as it is, so it is read from there.
import fs from 'node:fs'
import path from 'node:path'
import { parse } from '@babel/parser'
import { byWords } from './iconnames.js'
import { own, partsOf } from './packages.js'

const ENDINGS = ['', '.ts', '.js', '.mjs', '.astro', '/index.ts', '/index.js', '/index.mjs']
const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false
const besides = (source, from) => (/^\.{1,2}\//.test(source) ? (ENDINGS.map((end) => path.resolve(path.dirname(from), source) + end).find(isFile) ?? null) : null)
const program = (code) => parse(code, { sourceType: 'module', plugins: ['typescript'] }).program

/** Whether a file hands something on that comes from another one. */
const PASSES = /\bexport\b[^;]*?\bfrom\s*["']/
/** The files behind the names that a file gives to others, on their way through as many files as it takes. */
function filesIn(file, textOf, seen = new Set()) {
  const found = new Map()
  if (!file || seen.has(file) || file.endsWith('.astro')) return found
  seen.add(file)
  const code = textOf(file)
  if (!PASSES.test(code)) return found
  for (const node of program(code).body) {
    const from = node.source && node.exportKind !== 'type' ? besides(node.source.value, file) : null
    if (from && node.type === 'ExportAllDeclaration') for (const [name, at] of filesIn(from, textOf, seen)) if (name !== 'default') found.set(name, at)
    if (!from || node.type !== 'ExportNamedDeclaration') continue
    for (const { type, local, exported } of node.specifiers) if (type === 'ExportSpecifier') found.set(exported.name ?? exported.value, filesIn(from, textOf).get(local.name ?? local.value) ?? from)
  }
  return found
}

const [WIDE, SOFT] = [{ xmlns: 'http://www.w3.org/2000/svg', width: 24, height: 24, viewBox: '0 0 24 24' }, { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]
/** How the tag of a drawing is told to look where only code says it. */
const LINES = { ...WIDE, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, ...SOFT }
const FILLED = { ...WIDE, fill: 'currentColor', stroke: 'none' }

const SHAPES = /<(?:path|circle|ellipse|line|rect|polyline|polygon)\b/
const DATA = /\[\s*["'](?:path|circle|ellipse|line|rect|polyline|polygon)["']\s*,\s*\{/
const TAG = /<([A-Za-z][\w.-]*)((?:\s+(?:[\w:@.-]+(?:=(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}))?|\{[^{}]*\}))*)\s*(\/?)>/
const given = (text) => Object.fromEntries([...text.matchAll(/(?<![\w:-])([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g)].filter(([, name]) => name in LINES).map(([, name, a, b]) => [name, a ?? b]))
/** The same where the code says it: `'viewBox': '0 0 24 24'`, `width: size ?? 24`. */
const said = (text) => Object.fromEntries([...text.matchAll(/(?<![\w-])["']?([\w-]+)["']?\s*:\s*(?:[\w.]+\s*(?:\?\?|\|\|)\s*)?(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?))/g)].filter(([, name]) => name in LINES).map(([, name, a, b, c]) => [name, a ?? b ?? c]))
const [KNOWS, LINED] = [/\bsize\b/, /stroke-?(?:width|linecap)/i]

/** One whose lines stand in the markup of its file, in a tag of its own or in one that others share. */
function drawnIn(file) {
  const text = fs.readFileSync(file, 'utf8')
  const [, code = '', markup] = text.match(/^\s*---\r?\n([^]*?)\n---([^]*)$/) ?? [null, '', text]
  const tag = markup.match(TAG)
  if (!tag || !SHAPES.test(markup)) return null
  const end = markup.lastIndexOf(`</${tag[1]}>`)
  const body = markup.slice(tag.index + tag[0].length, end < 0 ? undefined : end).replace(/<slot\b[^>]*?(?:\/>|>\s*<\/slot>)|<!--[^]*?-->|\{[^{}]*\}/g, '').trim()
  if (tag[1] === 'svg') return { attrs: { ...(/\sviewBox=["']/.test(tag[2]) ? {} : LINED.test(tag[2]) ? LINES : FILLED), ...given(tag[2]) }, body, isSized: KNOWS.test(code) }
  const [, source] = code.match(new RegExp(`import\\s+${tag[1]}\\s+from\\s*["']([^"']+)["']`)) ?? []
  const shared = source && besides(source, file)
  const about = shared ? fs.readFileSync(shared, 'utf8') : ''
  const around = about.match(TAG)
  const base = { ...said(about), ...(around?.[1] === 'svg' && given(around[2])) }
  return { attrs: { ...(base.viewBox ? base : LINED.test(about) ? LINES : FILLED), ...given(tag[2]) }, body, isSized: KNOWS.test(about) }
}

const valueOf = (node) => {
  if (node?.type === 'ObjectExpression') return Object.fromEntries(node.properties.map((p) => [p.key?.name ?? p.key?.value, valueOf(p.value)]))
  if (node?.type === 'ArrayExpression') return node.elements.map(valueOf)
  return node?.type === 'UnaryExpression' ? -valueOf(node.argument) : node?.value
}
const markupOf = (nodes) => nodes.map(([tag, attrs, inner]) => `<${tag}${Object.entries(attrs ?? {}).filter(([name]) => name !== 'key').map(([name, value]) => ` ${name}="${value}"`).join('')}>${Array.isArray(inner) ? markupOf(inner) : ''}</${tag}>`).join('')
/** One whose lines are data: `createLucideIcon('house', [['path', { d: 'M…' }]])`. */
function toldIn(file) {
  const code = fs.readFileSync(file, 'utf8')
  const { index } = code.match(DATA) ?? {}
  if (index === undefined) return null
  // Beside the data there is nothing to know, and to read all of a file takes ten times as long.
  const from = code.lastIndexOf('[', index - 1)
  const end = ends(code, from)
  const nodes = end && valueOf(program(`(${code.slice(from, end)})`).body[0].expression)
  return nodes ? { attrs: /["']filled["']/.test(code) ? FILLED : LINES, body: markupOf(nodes), isSized: true } : null
}
/** Where a list ends that begins here. */
function ends(code, from) {
  let depth = 0
  for (const { 0: sign, index } of code.slice(from).matchAll(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[[\]]/g)) {
    if (sign === '[') depth++
    if (sign === ']' && --depth === 0) return from + index + 1
  }
  return null
}

/** Settings that only say where a drawing stands. */
const ELSEWHERE = /^(class|className|style|title|name|children)$/
/** How a set hears of the same thing. */
const CALLED = { strokeWidth: 'stroke-width' }
function drawnAs({ attrs, body, isSized }, { size, color, stroke, ...rest }) {
  const now = { ...attrs }
  const isLines = now.stroke && now.stroke !== 'none'
  if (isSized && size !== undefined) now.width = now.height = size
  if (color !== undefined) now[isSized ? (isLines ? 'stroke' : 'fill') : 'color'] = color
  // How thick a line is is a number, and what it is painted with is a word. A drawing without lines has no use for either.
  if (stroke !== undefined && (isLines || !isSized)) now[isSized && !Number.isNaN(Number(stroke)) ? 'stroke-width' : 'stroke'] = stroke
  for (const [name, value] of Object.entries(rest)) if (!ELSEWHERE.test(name) && /^(string|number)$/.test(typeof value)) now[CALLED[name] ?? name] = value
  return `<svg${Object.entries(now).map(([name, value]) => ` ${name}="${String(value).replaceAll('"', '&quot;')}"`).join('')}>${body}</svg>`
}

/**
 * A set of icons as icondrawer.js wants it.
 * @param {string} from a file of the project: an import leads from there to the package
 */
export function openAstro(source, from) {
  const all = new Map()
  const texts = new Map()
  /** An icon goes by several names, and each of them leads to its file. */
  const textOf = (file) => {
    if (!texts.has(file)) texts.set(file, fs.readFileSync(file, 'utf8'))
    return texts.get(file)
  }
  const { dir, at } = own(path.dirname(from), source)
  try {
    for (const one of filesIn(at(), textOf)) all.set(...one)
  } catch {
    // It has no list of its icons, and each is taken from its file.
    for (const [part, file] of partsOf(dir, '.')) if (file.endsWith('.astro')) all.set(path.basename(part, '.astro'), file)
  }
  const [names, drawings] = [new Map(), new Map()]
  const drawing = (file) => {
    if (!drawings.has(file)) drawings.set(file, file.endsWith('.astro') ? drawnIn(file) : toldIn(file))
    return drawings.get(file)
  }
  for (const [name, file] of [...all].sort(([a], [b]) => a.length - b.length)) {
    if (!/^[A-Z]/.test(name)) continue
    if (!names.has(file) && !(file.endsWith('.astro') ? SHAPES : DATA).test(textOf(file))) continue
    names.set(file, [...(names.get(file) ?? []), name])
  }
  texts.clear()
  if (!names.size) throw new Error(`No icons in ${source}`)
  return { names, ...byWords(names), draw: (file, props) => drawnAs(drawing(file), props) }
}
