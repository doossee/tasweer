// Svelte draws a component anew when its code has changed, and all that it had in it is gone: a window that was open, a form that was
// half filled in, the place that a list was scrolled to. So the new one is given what the old one had, as long as its script is the same.
import { createHash } from 'node:crypto'
import { bare, children } from './nodes.js'

export const KEEP = 'virtual:tasweer-keep'

const isRune = (node, name) => node?.type === 'CallExpression' && (node.callee.name === name || (node.callee.type === 'MemberExpression' && node.callee.object.name === name && node.callee.property.name === 'raw'))
const RUNE = /^\$(state|derived|props|effect|bindable|inspect|host)$/
/** Whether a component is written with `$state`, or the way it was before: then any `let` of its script is what it holds. */
function hasRunes(lines) {
  const visit = (node) => (node.type === 'Identifier' && RUNE.test(node.name)) || [...children(node)].some(visit)
  return lines.some(visit)
}
/** Whether something is always the same to begin with, whatever the component is told. */
const isPlain = (node) => !node || (!/^(Identifier|CallExpression|NewExpression|ThisExpression|FunctionExpression|ArrowFunctionExpression)$/.test(node.type) && [...children(node)].every((one) => (one.type === 'ObjectProperty' ? isPlain(one.value) : isPlain(one))))

/**
 * The names of the script that hold what one of its components has in it now. `isOpen` tells whether they may be given something else, and
 * `isTold` whether what they begin with may come from outside.
 */
function heldBy(lines) {
  const runes = hasRunes(lines)
  return lines.flatMap((line) => {
    const isGiven = line.type === 'ExportNamedDeclaration'
    const { declarations = [], kind } = isGiven ? (line.declaration ?? {}) : line
    return declarations.flatMap(({ id, init: given }) => {
      const init = bare(given)
      if (isRune(init, '$props') && id.type === 'ObjectPattern' && kind === 'let') {
        return id.properties.flatMap(({ value }) => (value?.type === 'AssignmentPattern' && isRune(bare(value.right), '$bindable') && value.left.type === 'Identifier' ? [{ name: value.left.name, isOpen: true, isTold: true }] : []))
      }
      if (id.type !== 'Identifier' || !(runes ? isRune(init, '$state') : kind === 'let')) return []
      return [{ name: id.name, isOpen: kind === 'let', isTold: isGiven || !isPlain(runes ? init.arguments[0] : init) }]
    })
  })
}

/** Has every one of these components tell what it holds. */
export function keepState(s, { file, code, sfc, components }) {
  const { setup, plain, name } = sfc
  const lines = components.get(name)?.fn.body.body.filter(({ type }) => type !== 'ReturnStatement') ?? []
  const held = setup ? heldBy(lines) : []
  if (!held.length) return
  const script = createHash('sha1').update([plain, setup].map((block) => (block ? code.slice(block.start, block.end) : '')).join('\0')).digest('hex').slice(0, 12)
  const told = held.map(({ name, isOpen, isTold }) => `${name}: [() => ${name}, ${isOpen ? `(tsvNext) => (${name} = tsvNext)` : null}, ${isTold}]`)
  s.prependRight(setup.start, `import { keep as tsvKeep } from '${KEEP}';`)
  s.appendLeft(setup.end, `;tsvKeep(${JSON.stringify(file)}, '${script}', { ${told.join(', ')} });`)
}

/** Runs in the page, so it may use nothing from this file. */
export function pageKeep({ onDestroy, flushSync }, hot) {
  /** What those that have just gone had in them, by their files, the first one first. */
  const left = new Map()
  let isChanging = false

  const isPage = (value) => typeof Node !== 'undefined' && value instanceof Node
  /** What something says, to be compared with what is said in its place later. */
  const saidBy = (value) => {
    let count = 2000
    try {
      return JSON.stringify(value, (_, one) => {
        if (!count--) throw new Error('It is a large one.')
        return one
      }) ?? typeof value
    } catch {
      return typeof value
    }
  }
  /** Puts what one list or object had into another, which stays the same one. */
  const into = (now, was) => {
    if (Array.isArray(now) && Array.isArray(was)) now.splice(0, now.length, ...was)
    else if (now && was && typeof now === 'object' && typeof was === 'object') {
      for (const name of Object.keys(now)) if (!(name in was)) delete now[name]
      for (const name of Object.keys(was)) now[name] = was[name]
    }
  }

  // What the browser itself knows of an element, and no code does.
  const TYPED = /^(text|search|email|url|tel|password|number|date|time|month|week|color|range|textarea)$/
  const own = (dom) => ({
    ...((dom.scrollTop || dom.scrollLeft) && { scrollTop: dom.scrollTop, scrollLeft: dom.scrollLeft }),
    ...(TYPED.test(dom.type) && dom.value !== dom.defaultValue && { value: dom.value }),
    ...(/^(checkbox|radio)$/.test(dom.type) && dom.checked !== dom.defaultChecked && { checked: dom.checked }),
    ...(dom.localName === 'details' && { open: dom.open }),
  })
  const placed = () => {
    const count = new Map()
    return [...document.querySelectorAll('[data-tsv]')].map((dom) => {
      const id = dom.getAttribute('data-tsv')
      count.set(id, (count.get(id) ?? 0) + 1)
      return [`${id} ${count.get(id)}`, dom]
    })
  }
  let seen = []
  let moving = []
  let scrolled = [0, 0]
  hot?.on('vite:beforeUpdate', () => {
    isChanging = true
    scrolled = [scrollX, scrollY]
    moving = document.getAnimations()
    seen = placed().flatMap(([at, dom]) => {
      const had = own(dom)
      return Object.keys(had).length ? [[at, dom, had]] : []
    })
  })
  hot?.on('vite:afterUpdate', () => {
    flushSync()
    const now = seen.length ? new Map(placed()) : null
    for (const [at, was, had] of seen) {
      const dom = now.get(at)
      if (!dom || dom === was) continue
      for (const [name, value] of Object.entries(had)) if (dom[name] !== value) dom[name] = value
    }
    if (scrollX !== scrolled[0] || scrollY !== scrolled[1]) scrollTo({ left: scrolled[0], top: scrolled[1], behavior: 'instant' })
    // Nothing has come to the page just now, so nothing is to look like it.
    for (const one of document.getAnimations()) if (!moving.includes(one) && one.effect?.getComputedTiming().endTime !== Infinity) one.finish()
    seen = moving = []
    // Something may go a moment later: what stands elsewhere on the page, or waits for the end of a movement.
    setTimeout(() => {
      isChanging = false
      left.clear()
    }, 50)
  })

  return (file, script, held) => {
    const names = Object.keys(held)
    const first = Object.fromEntries(names.filter((name) => held[name][2]).map((name) => [name, saidBy(held[name][0]())]))
    const last = left.get(file)?.shift()
    if (last?.script === script) {
      for (const [name, was] of Object.entries(last.had)) {
        const [read, write] = held[name]
        // It is told something else now. And an element of the page that has gone is none of the new one.
        if (first[name] !== last.first[name] || isPage(was) || Object.is(read(), was)) continue
        if (write) write(was)
        else into(read(), was)
      }
    }
    onDestroy(() => {
      if (!isChanging) return
      const had = {}
      for (const name of names) {
        try {
          had[name] = held[name][0]()
        } catch {} // It hung on something that has gone already.
      }
      left.set(file, [...(left.get(file) ?? []), { script, first, had }])
    })
  }
}

export const keepModule = `import { flushSync, onDestroy } from 'svelte'
export const keep = (${pageKeep})({ onDestroy, flushSync }, import.meta.hot)
`
