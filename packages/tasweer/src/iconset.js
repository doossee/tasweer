// Source of the module that knows a set of icons from the inside: which part of the page is which icon, and what each of them looks like.

/** @param {string} source the package that the icons come from */
export const iconsModule = (source) => `
import * as set from ${JSON.stringify(source)}
import * as React from 'react'
import { createRoot } from 'react-dom/client'

// One icon may go by several names: Home, HomeIcon, LucideHome. The plainest is the first.
const names = new Map()
for (const [name, one] of Object.entries(set).sort(([a], [b]) => a.length - b.length)) {
  if (/^[A-Z]/.test(name) && (typeof one === 'function' || /forward_ref|memo/.test(String(one?.$$typeof)))) names.set(one, [...(names.get(one) ?? []), name])
}

const h = React.createElement
// Some of what a set gives is no icon and fails on its own.
class Guard extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}
function Sheet({ list, props, onDone }) {
  const sheet = React.useRef(null)
  React.useLayoutEffect(() => onDone([...sheet.current.children].map((cell) => cell.querySelector('svg:not(:empty)')?.outerHTML ?? null)), [])
  return h('div', { ref: sheet }, list.map((name) => h('i', { key: name }, h(Guard, null, h(set[name], props)))))
}

;(window.tasweerIcons ??= {})[${JSON.stringify(source)}] = {
  /** The names of each icon. */
  all: [...names.values()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })),
  /** Those of a component of the page. */
  namesOf: (type) => names.get(type) ?? null,
  /** The markup of these icons, given such props. Null for what draws nothing. */
  draw: (list, props) => new Promise((done) => {
    const root = createRoot(document.createElement('div'))
    root.render(h(Sheet, { list, props, onDone: (drawn) => { done(drawn); setTimeout(() => root.unmount()) } }))
  }),
}
`
