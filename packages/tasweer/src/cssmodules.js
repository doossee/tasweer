// Stylesheets that code takes by a name, `import styles from './card.module.css'`. It asks for their classes by it, `styles.card`, and on the page each of them is called in another way.
// A component of Vue may have such ones in its own file: `<style module>`, and `$style.card`.
import { dialectOf, langOf } from './dialect.js'
import { EditError } from './errors.js'
import { itemsOf, JOINS } from './looks.js'
import { bare, children } from './nodes.js'
import { sheetsIn } from './sheets.js'

/** Whether the classes of a sheet are names in the code. */
export const isByName = (file) => /\.module\.(css|scss|sass|less)$/i.test(file.replace(/[?#].*$/s, ''))

/**
 * @typedef {{ local: string, imported: string, source: string }} Taken what the code calls such a sheet, or one class of it. `?$style` is the source of one that stands in the same file
 * @typedef {{ source: string, name: string | null, isMaybe?: true }} Ask a class that the code asks for. Null where only the running page knows which one: `styles[tone]`. With `isMaybe` it is
 *   not there at all times
 */

/** The names that a file has for such sheets. */
const takenBy = (mod) => new Map([...mod.imports.filter(({ source, typeOnly }) => !typeOnly && isByName(source)), ...(langOf(mod) === 'vue' ? ownOf(mod) : [])].map((one) => [one.local, one]))
/** Whether the script of a component of Vue takes a sheet by a name here: `const look = useCssModule()`. */
const isNaming = ({ type, init }) => type === 'VariableDeclarator' && Boolean(init) && bare(init).type === 'CallExpression' && bare(init).callee.name === 'useCssModule'
/** What a component of Vue calls those in its own file. Its script may have one more name for each of them, `const look = useCssModule()`, or names for single classes. */
function ownOf(mod) {
  const own = sheetsIn(mod.file, mod.code).flatMap(({ called }) => called ?? [])
  const found = own.map((called) => ({ local: called, imported: 'default', source: `?${called}` }))
  const visit = (node) => {
    if (isNaming(node)) {
      const called = bare(node.init).arguments[0]?.value ?? '$style'
      const names = node.id.type === 'Identifier' ? [[node.id, 'default']] : (node.id.properties ?? []).map(({ key, value }) => [value, key?.name ?? key?.value])
      if (own.includes(called)) for (const [id, imported] of names) if (id?.type === 'Identifier') found.push({ local: id.name, imported, source: `?${called}` })
    }
    for (const child of children(node)) visit(child)
  }
  if (own.length) visit(mod.ast.program)
  return found
}
/** What it calls each sheet as a whole. @returns {Taken[]} */
export const sheetsTaken = (mod) => [...takenBy(mod).values()].filter(isWhole)
const isWhole = ({ imported }) => /^(default|\*)$/.test(imported)
const isType = ({ type }) => /^TS/.test(type) && !/Expression$/.test(type)

/** Code that gives what is in it only in some cases: `isOn ? styles.on : ''`, and `{ [styles.on]: isOn }`. */
const CASES = /^((Conditional|Logical)Expression|ObjectProperty)$|Function/
const known = new WeakMap()
/**
 * Which classes of such sheets each block of a file asks for, and which stand in the rest of its code: what is in a table there may come to any of its blocks.
 * @returns {{ blocks: Map<string, Ask[]>, loose: Map<string | null, Ask[]> }} the loose ones go by the component that they stand in, or by null
 */
export function classesAsked(mod) {
  if (known.has(mod)) return known.get(mod)
  const by = takenBy(mod)
  const found = { blocks: new Map(), loose: new Map() }
  known.set(mod, found)
  if (!by.size) return found
  const isVue = langOf(mod) === 'vue'
  const ids = new Map([...mod.elements.values()].map(({ id, node }) => [node, id]))
  const names = new Map([...mod.components.values()].map(({ fn, name }) => [fn, name]))
  const visit = (node, at) => {
    if (node.type === 'ImportDeclaration' || isType(node) || isNaming(node)) return
    const here = { ...at, ...(names.has(node) && { owner: names.get(node) }), isMaybe: at.isMaybe || CASES.test(node.type) }
    const add = ({ source }, name) => {
      const [all, key] = here.block ? [found.blocks, here.block] : [found.loose, here.owner]
      if (!all.has(key)) all.set(key, [])
      const there = all.get(key).find((one) => one.source === source && one.name === name)
      if (!there) all.get(key).push({ source, name, ...(here.block && here.isMaybe && { isMaybe: true }) })
      else if (!here.isMaybe) delete there.isMaybe
    }
    if (node.type === 'JSXElement') {
      for (const attr of node.openingElement.attributes) visit(attr, { ...here, block: ids.get(node) ?? null, isMaybe: false })
      for (const child of node.children) visit(child, { ...here, block: null })
      return
    }
    if (node.type === 'Identifier') {
      const one = by.get(node.name)
      return void (one && add(one, isWhole(one) ? null : one.imported))
    }
    if (/MemberExpression$/.test(node.type)) {
      const { object, property, computed } = node
      const sheet = object.type === 'Identifier' ? by.get(object.name) : null
      if (sheet && isWhole(sheet)) add(sheet, computed ? (property.type === 'StringLiteral' ? property.value : null) : property.name)
      else visit(object, here)
      return void (computed && visit(property, here))
    }
    // `setup() { return { look } }` only hands a name on to the template.
    if (isVue && node.type === 'ReturnStatement' && node.argument?.type === 'ObjectExpression') return void node.argument.properties.forEach((one) => one.shorthand || visit(one, here))
    // A name before a colon is only a name.
    const label = /^Object(Property|Method)$/.test(node.type) && !node.computed ? node.key : null
    for (const child of children(node)) if (child !== label) visit(child, here)
  }
  visit(mod.ast.program, { block: null, owner: null, isMaybe: false })
  return found
}

const isIdentifier = (name) => /^[A-Za-z_$][\w$]*$/.test(name)
/** How the code asks for a class of a sheet that it calls so. */
export const askFor = (local, name, quote) => (isIdentifier(name) ? `${local}.${name}` : `${local}[${quote}${name}${quote}]`)
/** The quotes that a file has around its words. */
export const quoteOf = (code) => code.match(/\bfrom\s+(["'])/)?.[1] ?? '"'

/** The part of a template that is no code. */
const escaped = (text) => text.replace(/[`\\]|\$(?=\{)/g, '\\$&')
/** Whether a piece of code is words in any case, and never nothing. */
function isWords(node, by) {
  const e = bare(node)
  if (/^(StringLiteral|TemplateLiteral)$/.test(e.type)) return true
  if (e.type === 'ConditionalExpression') return isWords(e.consequent, by) && isWords(e.alternate, by)
  if (e.type === 'BinaryExpression') return e.operator === '+'
  if (e.type === 'CallExpression') return JOINS.has(e.callee.name)
  return (e.type === 'MemberExpression' && by.has(e.object.name)) || by.has(e.name)
}

/**
 * Puts one more class beside those that a tag of React has, however the code says them: `className={styles.card}` becomes ``className={`${styles.card} ${styles.title}`}``.
 * @param {import('magic-string').default} s
 * @param {{ value: import('@babel/types').Node }} attr
 * @param {{ text?: string, ask?: string, isSaid?: boolean }} word a class, or the code that asks for it. With `isSaid` the tag is known to have words in any case, `const box = 'box'`
 * @returns {boolean} false where the code gives a function, and there is no place for a word
 */
export function putWord(s, mod, { value }, { text, ask, isSaid }) {
  const { code } = mod
  const by = takenBy(mod)
  const quote = quoteOf(code)
  const [word, inTemplate] = ask ? [ask, `\${${ask}}`] : [quote + text + quote, escaped(text)]
  const e = bare(value.type === 'JSXExpressionContainer' ? value.expression : value)
  if (/Function/.test(e.type)) return false
  const put = (next) => s.overwrite(e.start, e.end, value === e ? `{${next}}` : next)
  if (e.type === 'StringLiteral') put(e.value.trim() ? `\`${escaped(e.value.trim())} ${inTemplate}\`` : word)
  else if (e.type === 'JSXEmptyExpression' || e.type === 'NullLiteral' || e.name === 'undefined') s.overwrite(value.start, value.end, `{${word}}`)
  else if (e.type === 'TemplateLiteral') s.appendLeft(e.end - 1, `${/(^`|\s)$/.test(code.slice(e.start, e.end - 1)) ? '' : ' '}${inTemplate}`)
  else {
    const items = e.type === 'CallExpression' ? (JOINS.has(e.callee.name) ? e.arguments : itemsOf(e)) : null
    const join = mod.imports.find(({ local, typeOnly }) => !typeOnly && JOINS.has(local))?.local
    if (items?.length) s.appendLeft(items.at(-1).end, `, ${word}`)
    else if (isSaid || isWords(e, by)) put(`\`\${${code.slice(e.start, e.end)}} ${inTemplate}\``)
    else put(join ? `${join}(${code.slice(e.start, e.end)}, ${word})` : `[${code.slice(e.start, e.end)}, ${word}].filter(Boolean).join(${quote} ${quote})`)
  }
  return true
}

/** The same in a tag of Vue, which takes a list: `:class="$style.card"` becomes `:class="[$style.card, $style.title]"`. Words that are there at all times stay in their own attribute. */
export function putAsked(s, mod, { node: { openingElement } }, local, name) {
  const { code } = mod
  const all = openingElement.attributes.filter((one) => one.type === 'JSXAttribute' && one.name.name === 'className')
  const bound = all.find(({ value }) => value?.type === 'JSXExpressionContainer')
  if (!bound) return void s.appendLeft(all.at(-1).end, ` ${dialectOf(mod).bound('className', askFor(local, name, "'"))}`)
  const quote = code[bound.end - 1]
  if (!/["']/.test(quote)) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить. Попросите Claude.')
  const ask = askFor(local, name, quote === "'" ? '"' : "'")
  const e = bare(bound.value.expression)
  const last = e.type === 'ArrayExpression' ? e.elements.at(-1) : null
  if (last) s.appendLeft(last.end, `, ${ask}`)
  else s.overwrite(e.start, e.end, e.type === 'ArrayExpression' ? `[${ask}]` : `[${code.slice(e.start, e.end)}, ${ask}]`)
}
