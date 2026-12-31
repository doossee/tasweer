// Source of the page that renders system components on their own: inside the app, in the place of its pages, or,
// where that place is not known, bare with the app's React and CSS.

/** An app that never gets to its pages, say without a sign-in, gives way to the bare stage. */
const PATIENCE = 5000

/** The components of the design system. */
export const shownIn = (model) => Object.values(model.components).filter((c) => c.system && c.exported)
/** Those that others are put together of in the project only show what they are told, and may stand among what a page has. */
const madeOn = (model) => [...shownIn(model), ...Object.values(model.components).filter((c) => c.still)]
const importsOf = (files, fileAt) => files.map((file, i) => `import * as m${i} from ${JSON.stringify(fileAt(file))}`).join('\n')
const wrapsOf = (wrap, fileAt) => wrap.map((w, i) => `import { ${w.split('#')[1]} as Wrap${i} } from ${JSON.stringify(fileAt(w.split('#')[0]))}`).join('\n')

/** What stands on the stage. The editor tells it through the window. */
const pieces = (components, files, wrappers) => `
const wrappers = [${wrappers.join(', ')}]
const store = typeof window === 'undefined' ? { spec: { sections: [] }, listeners: new Set() } : (window.tasweerStage ??= { spec: { sections: [] }, listeners: new Set() })
store.components = {
${components.map((c) => `  ${JSON.stringify(c.key)}: m${files.indexOf(c.file)}[${JSON.stringify(c.exportedAs)}],`).join('\n')}
}
const h = React.createElement
const caption = { font: '12px/16px system-ui', opacity: 0.65 }
const icon = h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }, h('path', { d: 'M12 5v14M5 12h14' }))

// A component that needs more props than a sample has must not take the other samples down.
class Guard extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.instead : this.props.children }
}

function Cell({ cell }) {
  const Component = store.components[cell.component]
  if (!Component) return null
  const inside = cell.icon ? icon : cell.children
  const tries = [cell.more, {}].flatMap((more) => [...new Set([inside, null])].map((inside) => h(Component, { ...more, ...cell.props }, ...(inside === null ? [] : [inside]))))
  return h('div', { 'data-cell': cell.id, style: { display: 'grid', gap: 8, justifyItems: 'start', padding: 12, borderRadius: 6 } },
    tries.reduceRight((instead, one) => h(Guard, { instead }, one), h('span', { style: caption }, 'Не показать без данных')),
    cell.label && h('span', { style: caption }, cell.label))
}

const listen = (f) => (store.listeners.add(f), () => store.listeners.delete(f))
const specNow = () => store.spec
function Stage() {
  const spec = React.useSyncExternalStore(listen, specNow, specNow)
  React.useEffect(() => void (store.ready = true), [])
  // Over whatever the app lays out for its pages, with a scroll of its own.
  return h('div', { 'data-scroll': '', style: { position: 'fixed', inset: 0, overflow: 'auto', textAlign: 'start' } }, h('div', { style: { padding: 32, display: 'grid', gap: 32 } }, spec.sections.map((s) =>
    h('section', { key: s.title }, s.title && h('div', { style: { ...caption, fontWeight: 600, padding: '0 12px 4px' } }, s.title),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 4 } }, s.cells.map((c) => h(Cell, { key: c.id, cell: c })))))))
}
const Inside = () => wrappers.reduceRight((inner, W) => h(W, null, inner), h(Stage))

store.render = (spec) => {
  store.spec = spec
  for (const f of store.listeners) f()
}`

export function stageModule(model, { css, wrap = [], gate, fileAt = (file) => `/${file}` }) {
  const components = shownIn(model)
  const files = [...new Set(components.map((c) => c.file))]
  return `
import * as React from 'react'
import { createRoot } from 'react-dom/client'
${css ? `import ${JSON.stringify(css)}` : ''}
${importsOf(files, fileAt)}
${gate?.router ? `import { MemoryRouter } from ${JSON.stringify(gate.router)}` : ''}
${wrapsOf(wrap, fileAt)}
${pieces(components, files, [...(gate?.router ? ['MemoryRouter'] : []), ...wrap.map((_, i) => `Wrap${i}`)])}
${gate ? `globalThis.tasweerInside = Inside
setTimeout(() => store.ready || location.replace('?plain'), ${PATIENCE})` : `store.root ??= createRoot(document.getElementById('stage'))
store.root.render(h(Inside))`}
import.meta.hot?.accept()
`
}

/**
 * What a page of the site makes samples with by itself: its own React, and the components, each of them read when it is asked for.
 * @param {{ fileAt?(file: string): string, uses?(name: string): boolean }} [how] `uses` tells whether the project has asked for a package
 */
export function samplesModule(model, { fileAt = (file) => `/${file}`, uses = () => false } = {}) {
  return `
import * as React from 'react'
import { createRoot } from 'react-dom/client'
window.tasweerSamples = {
  React, createRoot,${uses('react-i18next') ? `
  phrases: () => import('react-i18next').then((m) => m.getI18n() ?? null),` : ''}
  components: {
${madeOn(model).map((c) => `    ${JSON.stringify(c.key)}: () => import(${JSON.stringify(fileAt(c.file))}).then((m) => m[${JSON.stringify(c.exportedAs)}]),`).join('\n')}
  },
}
import.meta.hot?.accept()
`
}

/**
 * The same as a component, for a framework that builds the page around it by itself.
 * @param {{ wrap?: string[], fileAt(file: string): string, isFit(component: { key: string, file: string, name: string }): boolean }} how `isFit` tells whether the browser can take this one
 * @returns {{ code: string, files: string[] }}
 */
export function stagePart(model, { wrap = [], fileAt, isFit }) {
  const components = shownIn(model).filter(isFit)
  const files = [...new Set(components.map((c) => c.file))]
  const code = `'use client'
import * as React from 'react'
${importsOf(files, fileAt)}
${wrapsOf(wrap, fileAt)}
${pieces(components, files, wrap.map((_, i) => `Wrap${i}`))}

export default function TasweerStage() {
  const at = React.useRef(null)
  React.useEffect(() => {
    // The menus of the site would lie over it, and are nothing that it shows.
    for (let el = at.current; el && el !== document.body; el = el.parentElement) for (const other of el.parentElement.children) if (other !== el && other.style) other.style.display = 'none'
  }, [])
  return h('div', { ref: at, 'data-tasweer-stage': '' }, h(Inside))
}
`
  return { code, files }
}
