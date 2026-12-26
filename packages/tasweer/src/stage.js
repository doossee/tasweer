// Source of the page that renders system components on their own, with the app's React and CSS.
export function stageModule(model, base, cssPath, wrap = []) {
  const files = [...new Set(Object.values(model.components).filter((c) => c.system).map((c) => c.file))]
  const components = Object.values(model.components).filter((c) => c.system && c.exported)
  return `
import * as React from 'react'
import { createRoot } from 'react-dom/client'
${cssPath.endsWith('.css') ? `import ${JSON.stringify(cssPath)}` : ''}
${files.map((file, i) => `import * as m${i} from ${JSON.stringify(`/${file}`)}`).join('\n')}

${wrap.map((w, i) => `import { ${w.split('#')[1]} as Wrap${i} } from ${JSON.stringify(`/${w.split('#')[0]}`)}`).join('\n')}

const wrappers = [${wrap.map((_, i) => `Wrap${i}`).join(', ')}]
const components = {
${components.map((c) => `  ${JSON.stringify(c.key)}: m${files.indexOf(c.file)}[${JSON.stringify(c.name)}],`).join('\n')}
}
const h = React.createElement
const caption = { font: '12px/16px system-ui', opacity: 0.65 }
const icon = h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }, h('path', { d: 'M12 5v14M5 12h14' }))

// A component that needs more props than a sample has must not take the other samples down.
class Guard extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? h('span', { style: caption }, 'Не показать без данных') : this.props.children }
}

function Cell({ cell }) {
  const Component = components[cell.component]
  if (!Component) return null
  return h('div', { 'data-cell': cell.id, style: { display: 'grid', gap: 8, justifyItems: 'start', padding: 12, borderRadius: 6 } },
    h(Guard, null, h(Component, cell.props, ...(cell.children === null ? [] : [cell.icon ? icon : cell.children]))),
    cell.label && h('span', { style: caption }, cell.label))
}

function Stage({ spec }) {
  return h('div', { style: { padding: 32, display: 'grid', gap: 32 } }, spec.sections.map((s) =>
    h('section', { key: s.title }, s.title && h('div', { style: { ...caption, fontWeight: 600, padding: '0 12px 4px' } }, s.title),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 4 } }, s.cells.map((c) => h(Cell, { key: c.id, cell: c }))))))
}

const store = (window.tasweerStage ??= { spec: { sections: [] }, root: createRoot(document.getElementById('stage')) })
store.render = (spec) => {
  store.spec = spec
  store.root.render(wrappers.reduceRight((inner, W) => h(W, null, inner), h(Stage, { spec })))
}
store.render(store.spec)
store.ready = true
import.meta.hot?.accept()
`
}
