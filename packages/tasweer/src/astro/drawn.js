// Runs where Astro makes its pages, as a module of its own there, so it may import nothing of the editor. The tag of a component is not on the
// page, and nothing tells of what it has drawn: so two comments are left around that, with the id of the tag.

// A page may also be made in another place than Node, and that need not have this.
const { AsyncLocalStorage } = await import('node:async_hooks').catch(() => ({}))
/** Whether what is drawn right now stays as it is. A component that comes to life in the browser has to find there the very same that it draws itself. */
const still = AsyncLocalStorage && new AsyncLocalStorage()

const said = (id, name) => `tsv:${encodeURIComponent(id)} ${name.replace(/[^\w.$]/g, '')}`
/** React writes no comments, so a text stands for each until the page is put together. */
const [OPEN, CLOSE] = ['\u0001', '\u0002']
const asComments = (text) => text.replace(new RegExp(`(?:<!-- -->)?${OPEN}([^${CLOSE}]*)${CLOSE}(?:<!-- -->)?`, 'g'), '<!--$1-->')

/** What a component of React has drawn, with marks around it. */
function around(React, id, name, drawn) {
  if (typeof drawn?.then === 'function') return drawn.then((node) => around(React, id, name, node))
  if (!React.isValidElement(drawn) && !Array.isArray(drawn)) return drawn
  return React.createElement(React.Fragment, null, `${OPEN}${said(id, name)}${CLOSE}`, drawn, `${OPEN}/tsv${CLOSE}`)
}

/** Has the components of React that stand in others tell what they have drawn. The id is for that, and no part of the page. */
export const bordered = (React) => (Component) => {
  if (typeof Component !== 'function') return Component
  const own = function (props, ...rest) {
    const id = props?.['data-tsv']
    if (typeof id !== 'string' || !still?.getStore()) return Component.call(this, props, ...rest)
    const { 'data-tsv': _, ...given } = props
    return around(React, id, own.displayName ?? own.name, Component.call(this, given, ...rest))
  }
  return Object.defineProperties(own, Object.getOwnPropertyDescriptors(Component))
}

/** @param {Function} draw what Astro shows a component with, and `render` what it makes a piece of a page with */
export const marked = (draw, render) => (result, name, Component, props, slots) => {
  const id = props?.['data-tsv']
  // `const Tag = 'h2'` is an element of the page, and has its id as any other.
  if (typeof id !== 'string' || typeof Component === 'string') return draw(result, name, Component, props, slots)
  const { 'data-tsv': _, ...given } = props
  const isStill = !Object.keys(given).some((key) => key.startsWith('client:'))
  const show = async () => {
    const drawn = await draw(result, name, Component, given, slots)
    const put = (to) => (chunk) => to.write(typeof chunk === 'string' ? asComments(chunk) : chunk instanceof String && String(chunk).includes(OPEN) ? new chunk.constructor(asComments(String(chunk))) : chunk)
    return { render: (to) => drawn.render({ write: put(to) }) }
  }
  // Its own components Astro draws right here, piece by piece.
  const isOfAstro = Component?.isAstroComponentFactory || Component?.then
  return render([`<!--${said(id, name)}-->`, '<!--/tsv-->'], isOfAstro || !still ? draw(result, name, Component, given, slots) : still.run(isStill, isStill ? show : () => draw(result, name, Component, given, slots)))
}
