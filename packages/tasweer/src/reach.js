// What a block takes from the function around it, and whether another place has the same.
import { indentAt } from './layout.js'
import { freeNames, namesOf, topNames } from './names.js'
import { children } from './parse.js'
import { EditError } from './errors.js'

/** The functions around a node, the nearest first. */
function around(ast, node) {
  const found = []
  const visit = (n) => {
    if (/Function/.test(n.type)) found.unshift(n)
    for (const child of children(n)) if (child.start <= node.start && child.end >= node.end && child !== node) return visit(child)
  }
  visit(ast.program)
  return found
}

const statements = (fn) => (Array.isArray(fn.body.body) ? fn.body.body : [])
function bound(fn) {
  const names = new Set()
  for (const p of fn.params) namesOf(p, names)
  for (const s of statements(fn)) {
    for (const d of s.declarations ?? []) namesOf(d.id, names)
    if (s.id) names.add(s.id.name)
  }
  return names
}
/** The function that a name belongs to at this point of the code. Null when it is known to the whole file. */
const homeOf = (mod, name, node) => around(mod.ast, node).find((fn) => bound(fn).has(name)) ?? null

const LITERAL = /^(String|Numeric|Boolean|Null)Literal$/
const plain = (node) => LITERAL.test(node.type) || (node.type === 'ArrayExpression' && node.elements.every((n) => n && plain(n))) || (node.type === 'ObjectExpression' && node.properties.every((p) => p.type === 'ObjectProperty' && !p.computed && plain(p.value)))

/**
 * A name that a hook gives: `const { t } = useTranslation()`. Wherever else the same is written, it is the same thing.
 * @returns {{ name: string, key: string, call: string, uses: string[], simple: boolean } | null}
 */
function hooked(mod, name, fn) {
  if (!fn) return null
  for (const s of statements(fn)) {
    for (const { id, init } of s.declarations ?? []) {
      if (!namesOf(id).has(name)) continue
      const hook = init?.type === 'CallExpression' && init.callee.name
      const key = id.type === 'Identifier' ? '' : id.type === 'ObjectPattern' ? id.properties.find((p) => p.value?.name === name)?.key?.name : null
      if (!hook || !/^use[A-Z]/.test(hook) || typeof key !== 'string') return null
      return { name, key, call: mod.code.slice(init.start, init.end).replace(/\s+/g, ' '), uses: freeNames(init), simple: init.arguments.every(plain) }
    }
  }
  return null
}

/** A name of the file's own top, told apart from the same name in another file. */
const originOf = (mod, name) => {
  const i = mod.imports.find((x) => x.local === name)
  return i ? `${i.source.startsWith('.') ? new URL(i.source, `file:///${mod.file}`).pathname : i.source}#${i.imported}` : `${mod.file}#${name}`
}

/**
 * @param {object} from the module the block is in, or was in when it was copied
 * @param {object} node the block
 * @param {object} to the module of the other place
 * @param {object} goal an element there
 * @param {boolean} into the place is in that element, not next to it
 * @returns {{ name: string, line: string, uses: string[] }[]} hooks that the other component needs for it
 */
export function reach(from, node, to, goal, into) {
  const top = topNames(from.ast)
  const at = into ? goal.node : (goal.unitNode ?? goal.node)
  // The same file a little earlier: the other place is known there under the same id.
  const twin = from.file === to.file ? from.elements.get(goal.id) : null
  const before = twin && (into ? twin.node : (twin.unitNode ?? twin.node))
  const hooks = []
  const missing = []
  for (const name of freeNames(node)) {
    const home = homeOf(from, name, node)
    // No function has made it: the whole file knows it, or the whole browser.
    if (!home || (before && homeOf(from, name, before) === home)) continue
    const own = hooked(from, name, home)
    const theirs = homeOf(to, name, at)
    const there = hooked(to, name, theirs)
    const same = own?.uses.every((use) => top.has(use) && !homeOf(from, use, node))
    if (same && there && there.key === own.key && there.call === own.call && own.uses.every((use) => originOf(from, use) === originOf(to, use))) continue
    const body = to.components.get(goal.owner)?.fn.body
    if (same && own.simple && !theirs && !topNames(to.ast).has(name) && body?.type === 'BlockStatement')
      hooks.push({ name, line: `const ${own.key ? `{ ${own.key === name ? name : `${own.key}: ${name}`} }` : name} = ${own.call}`, uses: own.uses })
    else missing.push(name)
  }
  if (missing.length) throw new EditError(`Блок использует данные, которых в этом месте нет: ${missing.join(', ')}.`)
  return hooks
}

/** Gives a component the hooks that a block has come with, before all that it does itself. */
export function addHooks(s, mod, owner, hooks) {
  const body = mod.components.get(owner)?.fn.body
  if (!hooks?.length || body?.type !== 'BlockStatement') return
  const [first] = body.body
  const indent = first ? indentAt(mod.code, first.start) : `${indentAt(mod.code, body.start)}  `
  const end = /;\s*$/m.test(mod.code) ? ';' : ''
  s.appendLeft(body.start + 1, hooks.map(({ line }) => `\n${indent}${line}${end}`).join(''))
}
