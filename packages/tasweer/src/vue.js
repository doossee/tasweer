// Pages of the editor that are drawn by the Vue of the project: components on their own, and the icons of a set.
import { shownIn } from './stage.js'

/** An app that never starts gives way to the bare stage. */
const PATIENCE = 5000

/** Source of the page with system components. `inside` is set when the app itself is on it too: they get its plugins, its styles and its global components. */
export function stageOfVue(model, { css, inside, fileAt = (file) => `/${file}` }) {
  const components = shownIn(model)
  return `
import { h, onErrorCaptured, ref, render, shallowRef } from 'vue'
${css.endsWith('.css') ? `import ${JSON.stringify(css)}` : ''}
${components.map((c, i) => `import * as m${i} from ${JSON.stringify(fileAt(c.file))}`).join('\n')}

const store = (window.tasweerStage ??= {})
const components = {
${components.map((c, i) => `  ${JSON.stringify(c.key)}: m${i}.default,`).join('\n')}
}
const caption = { font: '12px/16px system-ui', opacity: 0.65 }
const icon = () => h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }, h('path', { d: 'M12 5v14M5 12h14' }))
// The editor writes a class as React does.
const given = ({ className, ...rest }) => ({ ...rest, ...(className && { class: className }) })

// A component that needs more props than a sample has must not take the other samples down.
const Guard = {
  setup(_, { slots }) {
    const failed = ref(false)
    onErrorCaptured(() => ((failed.value = true), false))
    return () => (failed.value ? h('span', { style: caption }, 'Не показать без данных') : slots.default())
  },
}
const cellOf = (cell) => {
  const Component = components[cell.component]
  if (!Component) return null
  const inner = cell.children === null ? null : { default: () => (cell.icon ? icon() : cell.children) }
  return h('div', { key: cell.id, 'data-cell': cell.id, style: { display: 'grid', gap: '8px', justifyItems: 'start', padding: '12px', borderRadius: '6px' } }, [
    h(Guard, { key: JSON.stringify(cell.props) }, { default: () => h(Component, given(cell.props), inner) }),
    cell.label && h('span', { style: caption }, cell.label),
  ])
}
const spec = (store.spec ??= shallowRef({ sections: [] }))
const Stage = () => h('div', { 'data-scroll': '', style: { position: 'fixed', inset: 0, zIndex: 2147483647, overflow: 'auto', textAlign: 'start', background: 'Canvas' }, class: 'bg-background' },
  h('div', { style: { padding: '32px', display: 'grid', gap: '32px' } }, spec.value.sections.map((s) =>
    h('section', { key: s.title }, [
      s.title && h('div', { style: { ...caption, fontWeight: 600, padding: '0 12px 4px' } }, s.title),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '4px' } }, s.cells.map(cellOf)),
    ]))))

const show = (context) => {
  store.box ??= document.getElementById('stage') ?? document.body.appendChild(document.createElement('div'))
  const node = h({ render: Stage })
  node.appContext = context
  render(null, store.box)
  render(node, store.box)
  store.ready = true
}
store.render = (next) => void (spec.value = next)
${inside ? `const since = Date.now()
const look = () => {
  // One that was there before its script has no mark of its own.
  const app = [...document.querySelectorAll('[data-v-app], body > *')].find((el) => el.__vue_app__)?.__vue_app__
  if (app) show(app._context)
  else if (Date.now() - since > ${PATIENCE}) location.replace('?plain')
  else setTimeout(look, 30)
}
look()` : 'show(null)'}
import.meta.hot?.accept()
`
}

/** Source of the module that knows a set of icons from the inside: which part of the page is which icon, and what each of them looks like. */
export const iconsOfVue = (source) => `
import * as set from ${JSON.stringify(source)}
import { h, onErrorCaptured, ref, render } from 'vue'

// One icon may go by several names: Home, HomeIcon, LucideHome. The plainest is the first.
const names = new Map()
for (const [name, one] of Object.entries(set).sort(([a], [b]) => a.length - b.length)) {
  if (/^[A-Z]/.test(name) && (typeof one === 'function' || typeof (one?.render ?? one?.setup) === 'function')) names.set(one, [...(names.get(one) ?? []), name])
}
// Some of what a set gives is no icon and fails on its own.
const Guard = {
  setup(_, { slots }) {
    const failed = ref(false)
    onErrorCaptured(() => ((failed.value = true), false))
    return () => (failed.value ? null : slots.default())
  },
}

;(window.tasweerIcons ??= {})[${JSON.stringify(source)}] = {
  /** The names of each icon. */
  all: [...names.values()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })),
  /** Those of a component of the page. */
  namesOf: (type) => names.get(type) ?? null,
  /** The markup of these icons, given such props. Null for what draws nothing. */
  draw: async (list, props) => {
    const box = document.createElement('div')
    render(h('div', list.map((name) => h('i', { key: name }, h(Guard, null, { default: () => h(set[name], props) })))), box)
    const drawn = [...box.firstElementChild.children].map((cell) => cell.querySelector('svg:not(:empty)')?.outerHTML ?? null)
    render(null, box)
    return drawn
  },
}
`
