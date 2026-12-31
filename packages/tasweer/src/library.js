// The theme of a library of components, where the project says how all the buttons and tabs of that library look: antd takes
// an object with `token` for everything at once, and with `components` for each kind by itself.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { EditError } from './errors.js'
import { bare, children, parseSource } from './nodes.js'

/**
 * @typedef {{ start: number, end: number, text: string }} Put
 * @typedef {import('@babel/types').ObjectExpression} Obj
 * @typedef {{ node: Obj, tokens: Obj | null, components: Obj | null }} Theme
 * @typedef {{ component: string, token: string, text: string, color?: string, px?: number }} Written `color` is the name of a colour of the site, where the code goes by those
 */

const nameOf = ({ computed, key }) => (computed ? null : (key?.name ?? (key?.value === undefined ? null : String(key.value))))
const lineOf = (object, name) => object?.properties.findLast((one) => one.type === 'ObjectProperty' && nameOf(one) === name) ?? null
const objectAt = (object, name) => {
  const value = bare(lineOf(object, name)?.value)
  return value?.type === 'ObjectExpression' ? value : null
}

/** What the library itself says of its names: `global` ones that all of its components share, and those of each component. */
const books = new Map()
function bookOf(root) {
  if (!books.has(root)) {
    let book = null
    try {
      const folder = path.dirname(createRequire(path.join(root, 'package.json')).resolve('antd/package.json'))
      const { global, components } = JSON.parse(fs.readFileSync(path.join(folder, 'es/version/token-meta.json'), 'utf8'))
      book = { global: Object.keys(global), components: Object.fromEntries(Object.entries(components).map(([name, all]) => [name, all.map(({ token }) => token)])) }
    } catch {} // There is no antd here, or one that tells nothing of itself.
    books.set(root, book)
  }
  return books.get(root)
}

const GLOBAL = /^(color[A-Z]\w*|(borderRadius|fontSize|controlHeight|lineHeight|fontFamily|size|boxShadow|motion)\w*|lineWidth|wireframe)$/
/** @returns {Theme[]} */
function themesIn(file, code) {
  if (!/\b(token|components)\b["']?\s*:/.test(code)) return []
  const found = []
  const visit = (node) => {
    if (node.type === 'ObjectExpression') {
      const [tokens, components] = [objectAt(node, 'token'), objectAt(node, 'components')]
      const isTheme = tokens?.properties.some((one) => GLOBAL.test(nameOf(one))) || components?.properties.some((one) => /^[A-Z]/.test(nameOf(one)) && bare(one.value)?.type === 'ObjectExpression')
      if (isTheme) return void found.push({ node, tokens, components })
    }
    for (const child of children(node)) visit(child)
  }
  try {
    visit(parseSource(code, file).program)
  } catch {} // Somebody may be in the middle of changing it.
  return found
}

const plain = (name) => name.replace(/[^\p{L}\d]/gu, '').toLowerCase()
/**
 * The way a value names something of a table: `color("card")`, `radii.card`, `colors["card"]` or `var(--card)`. `say` writes another name the same way.
 * @returns {{ name: string, by: string, say(name: string): string } | null}
 */
function namedBy(value, code) {
  const node = bare(value)
  const text = (one) => code.slice(one.start, one.end)
  if (node.type === 'CallExpression' && node.arguments.length === 1 && node.arguments[0].type === 'StringLiteral') {
    const [said] = node.arguments
    const quote = code[said.start]
    return { name: said.value, by: text(node.callee), say: (name) => `${text(node.callee)}(${quote}${name}${quote})` }
  }
  if (node.type === 'MemberExpression') {
    const by = text(node.object)
    const name = node.computed ? (node.property.type === 'StringLiteral' ? node.property.value : null) : node.property.name
    return name === null ? null : { name, by, say: (next) => (/^[a-z_$][\w$]*$/i.test(next) ? `${by}.${next}` : `${by}["${next}"]`) }
  }
  const [all, before, name, after] = (node.type === 'StringLiteral' && node.value.match(/^(.*var\(--)([\w-]+)(\).*)$/)) || []
  const quote = code[node.start]
  return all ? { name, by: before, say: (next) => `${quote}${before}${next}${after}${quote}` } : null
}
/** What a value says by itself. */
const literalOf = (value) => {
  const node = bare(value)
  return node.type === 'NumericLiteral' || node.type === 'StringLiteral' ? node.value : node.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'NumericLiteral' ? -node.argument.value : null
}

/** Objects of the code that give names to values, by what they hold: those of the theme's own file, and of the files that it takes something from. */
function tablesFor(project, { file: own, code }) {
  const asked = new Set([...code.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map(([, from]) => path.basename(from).replace(/\.[cm]?[jt]sx?$/, '')))
  const called = (file) => path.basename(file).replace(/\.\w+$/, '')
  const tables = []
  for (const file of project.filesLike(/\.[cm]?[jt]sx?$/)) {
    if (file !== own && !asked.has(called(file)) && !(called(file) === 'index' && asked.has(path.basename(path.dirname(file))))) continue
    const code = project.disk(file)
    const visit = (node) => {
      if (node.type === 'ObjectExpression' && node.properties.length > 1) tables.push(new Map(node.properties.flatMap((one) => (one.type === 'ObjectProperty' && nameOf(one) !== null ? [[nameOf(one), literalOf(one.value)]] : []))))
      for (const child of children(node)) visit(child)
    }
    try {
      visit(parseSource(code, file).program)
    } catch {}
  }
  return tables
}

/** Every value of a theme with the place where it stands. */
function* linesOf({ tokens, components }) {
  for (const [component, object] of [['', tokens], ...(components?.properties ?? []).map((one) => [nameOf(one), bare(one.value)])]) {
    if (object?.type === 'ObjectExpression') for (const line of object.properties) if (line.type === 'ObjectProperty' && nameOf(line) !== null) yield { component, token: nameOf(line), line }
  }
}

/**
 * The one that says how the library looks all over the site. One part of it may have a small theme of its own, and what is only made from another one is none.
 * With two that say as much, nobody can tell which one a page has.
 * @template {{ theme: Theme }} T
 * @param {T[]} themes
 * @returns {T | null}
 */
function mainOf(themes) {
  const [main, next] = themes
    .filter(({ theme }) => theme.node.properties[0]?.type !== 'SpreadElement')
    .map((one) => ({ one, size: [...linesOf(one.theme)].length }))
    .sort((a, b) => b.size - a.size)
  return main && (!next || main.size > 2 * next.size) ? main.one : null
}

function homeOf(project) {
  const book = bookOf(project.root)
  if (!book) return null
  const homes = project.filesLike(/\.[cm]?[jt]sx?$/).flatMap((file) => {
    if (!project.isCode(file) || !/\bantd\b|ConfigProvider|ThemeConfig/.test(project.disk(file))) return []
    return themesIn(file, project.current(file)).map((theme) => ({ file, theme }))
  })
  const home = mainOf(homes)
  return { book, home: home && { ...home, code: project.current(home.file) } }
}

/** The colour of the site that a name of the code means. */
const colorCalled = (project, name) => Object.keys(project.colors()).find((color) => plain(color) === plain(name)) ?? null

/**
 * What the library is called, the names that it has for parts of a look, and what the project says of them.
 * @param {import('./project.js').Project} project
 * @returns {{ name: string, global: string[], components: Record<string, string[]>, file: string | null, said: Written[] } | null}
 */
export function libraryOf(project) {
  const { book, home } = homeOf(project) ?? {}
  if (!book) return null
  const said = home && [...linesOf(home.theme)].map(({ component, token, line }) => {
    const text = home.code.slice(line.value.start, line.value.end)
    const named = namedBy(line.value, home.code)
    const color = named && colorCalled(project, named.name)
    const px = literalOf(line.value)
    return { component, token, text, ...(color && { color }), ...(typeof px === 'number' && { px }) }
  })
  return { name: 'antd', ...book, file: home?.file ?? null, said: said ?? [] }
}

/**
 * How the code of this theme says a value: the way the values around it are said. Null for one that it has no words for.
 * @param {{ token?: string, color?: string, px?: number, text?: string | number }} wanted `token` is a colour of the site, `color` any other one
 */
function wordsFor(project, home, { token, color, px, text }) {
  const { theme, code } = home
  const names = [...linesOf(theme)].flatMap(({ line }) => namedBy(line.value, code) ?? [])
  if (token !== undefined) {
    const own = names.filter(({ name }) => colorCalled(project, name))
    const tables = own.length ? tablesFor(project, home) : []
    for (const [by, one] of new Map(own.map((one) => [one.by, one]))) {
      const used = new Set(own.filter((other) => other.by === by).map(({ name }) => name))
      const table = tables.filter((names) => [...used].every((name) => names.has(name))).find((names) => [...names.keys()].some((name) => plain(name) === plain(token)))
      if (table) return one.say([...table.keys()].find((name) => plain(name) === plain(token)))
    }
    return null
  }
  if (color !== undefined) return JSON.stringify(color)
  if (px !== undefined) {
    // `radii.card`, where such a size has a name of its own among those that the theme goes by.
    const sizes = names.filter(({ name }) => !colorCalled(project, name))
    const tables = sizes.length ? tablesFor(project, home) : []
    for (const one of sizes) {
      const [name] = tables.filter((names) => typeof names.get(one.name) === 'number').flatMap((names) => [...names].filter(([, value]) => value === px).map(([name]) => name))
      if (name) return one.say(name)
    }
    return String(px)
  }
  return typeof text === 'number' ? String(text) : JSON.stringify(text)
}

/** One more line in an object of the code, set in as those that are there. */
function added(code, object, name, text) {
  const last = object.properties.at(-1)
  const word = /^[a-z_$][\w$]*$/i.test(name) ? name : JSON.stringify(name)
  if (!last) return { start: object.start + 1, end: object.end - 1, text: ` ${word}: ${text} ` }
  const [gap] = code.slice(0, last.start).match(/\r?\n[ \t]*$/) ?? [' ']
  // A remark at the end of the line stays with what it is about.
  const [rest, comma] = code.slice(last.end).match(/^(,?)[ \t]*(?:\/\/[^\r\n]*)?(?=\r?\n)/) ?? code.slice(last.end).match(/^(,?)/)
  return { start: last.end, end: last.end + rest.length, text: `${comma ? rest : `,${rest}`}${gap}${word}: ${text}${comma ? ',' : ''}` }
}
const indentAt = (code, { start }) => code.slice(0, start).match(/[ \t]*$/)[0]

/**
 * What to write where for another value of one name.
 * @param {{ component: string, token: string, value: string | null }} edit `value` is code, and null to say nothing of it any more
 * @returns {Put[]}
 */
export function libraryPuts(file, code, { component, token, value }) {
  const theme = mainOf(themesIn(file, code).map((theme) => ({ theme })))?.theme
  if (!theme) throw new EditError('Темы библиотеки здесь больше нет.')
  const object = component ? objectAt(theme.components, component) : theme.tokens
  const line = lineOf(object, token)
  if (value === null) {
    if (!line) return []
    const start = code.lastIndexOf('\n', line.start - 1) + 1
    const end = line.end + (code.slice(line.end).match(/^,?[ \t]*(?:\r?\n)?/)?.[0].length ?? 0)
    return [code.slice(start, line.start).trim() ? { start: line.start, end, text: '' } : { start, end, text: '' }]
  }
  if (line) return [{ start: line.value.start, end: line.value.end, text: value }]
  if (object) return [added(code, object, token, value)]
  const [name, within] = component ? [component, theme.components] : ['token', null]
  const holder = within ?? theme.node
  const [one] = holder.properties
  const lead = one ? indentAt(code, one) : ''
  const isFlat = !one || !/\n[ \t]*$/.test(code.slice(0, one.start))
  const unit = lead.startsWith('\t') ? '\t' : '  '
  const nest = (names, by) => names.reduceRight((text, name, i) => {
    const gap = `\n${lead}${unit.repeat(by + i)}`
    return isFlat ? `{ ${name}: ${text} }` : `{${gap}${unit}${name}: ${text},${gap}}`
  }, value)
  return [within || !component ? added(code, holder, name, nest([token], 0)) : added(code, holder, 'components', nest([component, token], 0))]
}

/** The edit as it is kept: it says in words of the code what the theme gets, and does not have to know the site any more. */
export function libraryEdit(project, { component, token, value }) {
  const { book, home } = homeOf(project) ?? {}
  if (!home || !(component ? book.components[component] : book.global)) return null
  const text = value === null ? null : wordsFor(project, home, value)
  if (text === null && value !== null) return null
  const was = lineOf(component ? objectAt(home.theme.components, component) : home.theme.tokens, token)
  return { file: home.file, component, token, value: text, was: was ? home.code.slice(was.value.start, was.value.end) : null }
}
