// Where the pages of an app begin: its router, or the first markup under the providers. The stage of a component is the
// app itself with that component in this place, so themes, languages and data are around it just as they are on the site.
import path from 'node:path'
import { children, tagName, unitsOf } from './parse.js'

const ROUTERS = /^(react-router(-dom)?|@tanstack\/react-router|wouter|@remix-run\/react)$/
const PAGES = /^(Routes|Switch|Route|Outlet)$/
const FAR = 24

const isJsx = (node) => node?.type === 'JSXElement' || node?.type === 'JSXFragment'
/** Markup that an expression may give: of a condition, either side. */
const jsxOf = (node) =>
  isJsx(node) ? [node]
  : node?.type === 'ConditionalExpression' ? [...jsxOf(node.consequent), ...jsxOf(node.alternate)]
  : node?.type === 'LogicalExpression' ? jsxOf(node.right)
  : []

/** The module that a page of the project starts, and where its name stands in the page. */
export function entryOf(html) {
  for (const [tag] of html.replace(/<!--[\s\S]*?-->/g, (c) => ' '.repeat(c.length)).matchAll(/<script\b[^>]*>/gi)) {
    const src = /\btype\s*=\s*["']?module/i.test(tag) && tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]
    if (src && !/^(https?:)?\/\//.test(src)) return { tag, file: path.posix.normalize(src.replace(/[?#].*$/, '')).replace(/^\//, '') }
  }
  return null
}

/** What the entry hands over to React. */
function rendered(ast) {
  let found = null
  const visit = (node) => {
    if (found) return
    if (node.type === 'CallExpression') {
      const name = node.callee.name ?? node.callee.property?.name
      const given = name === 'render' ? node.arguments[0] : name === 'hydrateRoot' ? node.arguments[1] : null
      if (isJsx(given)) return void (found = given)
    }
    for (const child of children(node)) visit(child)
  }
  visit(ast.program)
  return found
}

/** All that a component may return, in the order it is written. */
function returned(fn) {
  if (fn.body.type !== 'BlockStatement') return jsxOf(fn.body)
  const out = []
  const visit = (node) => {
    if (/Function/.test(node.type)) return
    if (node.type === 'ReturnStatement') out.push(...jsxOf(node.argument))
    else for (const child of children(node)) visit(child)
  }
  visit(fn.body)
  return out
}

/** Whether a component shows what it is given and nothing next to it, unlike a frame with a menu and a header. */
function passes(mod, fn) {
  const given = (node) => /\bchildren\b/.test(mod.code.slice(node.start, node.end))
  const alone = (node) => {
    const units = unitsOf(node)
    return units.length === 1 && (isJsx(units[0]) ? alone(units[0]) : given(units[0]))
  }
  const around = returned(fn).filter(given)
  return !around.length || around.some(alone)
}

/**
 * @param {string} entry
 * @param {{ get(file: string): object | undefined }} mods
 * @param {(tag: string, mod: object) => Promise<string | null>} keyOf the component of the project behind a tag
 * @returns {Promise<{ file: string, id: string, content?: boolean, router?: string } | null>} an element, or all that is in it; `router` is where to take one from, when links there would miss it
 */
export async function findGate(entry, mods, keyOf) {
  let mod = mods.get(entry)
  let node = mod && rendered(mod.ast)
  let routed = false
  /** The component that brought us here: markup without an element of its own is reached through it. */
  let last = null
  for (let step = 0; node && step < FAR; step++) {
    const id = [...mod.elements.values()].find((el) => el.node === node)?.id
    const here = id ? { file: mod.file, id } : last
    const tag = node.type === 'JSXElement' ? tagName(node.openingElement.name) : ''
    if (/^[a-z]/.test(tag) && !tag.includes('.')) return here
    const from = mod.imports.find((i) => i.local === tag.split('.')[0])
    const router = !!from && ROUTERS.test(from.source)
    const units = unitsOf(node)
    const inside = units.filter(isJsx)
    if (router && PAGES.test(from.imported)) return here
    if (router && !units.length) return { ...here, ...(!routed && from.source.startsWith('react-router') && { router: from.source }) }
    routed ||= router

    const key = tag && !router && (await keyOf(tag, mod))
    const [file, name] = key ? key.split('#') : []
    const own = key && mods.get(file)?.components.get(name)
    if (!units.length) {
      const next = own && returned(own.fn).at(-1)
      if (!next) return here
      last = here
      mod = mods.get(file)
      node = next
      continue
    }
    if (own && !passes(mods.get(file), own.fn)) return here
    if (!inside.length) return id ? { ...here, content: true } : here
    if (units.length === 1) {
      node = inside[0]
      continue
    }
    // Next to the pages there may be things like messages and tools. Several pieces of a page are taken together.
    const known = await Promise.all(inside.map(async (n) => {
      const t = n.type === 'JSXElement' ? tagName(n.openingElement.name) : ''
      const source = mod.imports.find((i) => i.local === t.split('.')[0])?.source
      return { n, router: ROUTERS.test(source ?? ''), page: !t || /^[a-z]/.test(t) || !!(await keyOf(t, mod)) || unitsOf(n).length > 0 }
    }))
    const main = known.find((k) => k.router) ?? (known.filter((k) => k.page).length === 1 ? known.find((k) => k.page) : null)
    if (!main) return id ? { ...here, content: true } : here
    node = main.n
  }
  return null
}

const INSIDE = 'globalThis.tasweerInside'
/** Lets a component take the place of the pages. On the site itself nothing changes: there is none. */
export function openGate(s, mod, gate) {
  const el = gate && mod.elements.get(gate.id)
  if (!el) return
  const { node } = el
  const open = `${INSIDE} ? <${INSIDE} /> : `
  if (gate.content && node.children.length) {
    s.appendLeft(node.children[0].start, `{${open}<>`)
    s.prependRight(node.children.at(-1).end, '</>}')
  } else {
    const [from, to] = el.direct && el.listNode ? ['{', '}'] : ['(', ')']
    s.appendLeft(node.start, from + open)
    s.prependRight(node.end, to)
  }
}
