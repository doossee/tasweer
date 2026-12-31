// Components of Angular on their own. They stand on a page that begins like all others of the site, but where the site would show itself it shows
// them: so they get all that the site gives to its components, and nothing of the site itself is run.
import path from 'node:path'
import { keyOf } from '../selectors.js'
import { shownIn } from '../stage.js'

/** Files that only the page has. The first one is for every page, and the other one comes when somebody wants to see components. */
export const [STAGE, PARTS] = ['tasweer-stage.ts', 'tasweer-parts.ts']
/** A site that never gets to showing itself, say without a sign-in, gives way to a stage without it. */
const [PATIENCE, PAUSE] = [5000, 150]
const UNCHECKED = '// @ts-nocheck\n'

/** Goes with the file that starts the site. The page says whether it is to be a stage: "inside" the site, or "plain". */
const STARTED = `${UNCHECKED}import { ApplicationRef } from '@angular/core'

const how = globalThis.tasweerStaged
if (how) {
  let isShown = false
  const parts = () => ((isShown = true), import('./${PARTS.replace('.ts', '')}'))
  // Whatever way a site starts, this is how it puts itself on the page in the end.
  ApplicationRef.prototype.bootstrap = function () {
    if (!isShown) parts().then(({ show }) => show(this))
  }
  if (how === 'plain') {
    parts().then(({ alone }) => alone())
    // The rest of the file that this one came with is not to run.
    throw Object.assign(new Error('Tasweer: компоненты без сайта'), { isTasweer: true })
  }
  setTimeout(() => isShown || location.replace('?plain'), ${PATIENCE})
}
`

/** @param {{ key: string, name: string, way: string, isComponent: boolean, tag: string, attrs: [string, string][], classes: string[] }[]} components */
function partsCode(components, packages) {
  const ways = [...new Set(components.map(({ way }) => way))]
  const hasRouter = Boolean(packages['@angular/router'])
  return `${UNCHECKED}import { Component, createComponent, inputBinding, NgZone } from '@angular/core'
import { provideHttpClient } from '@angular/common/http'
import { createApplication } from '@angular/platform-browser'
${hasRouter ? "import { provideRouter } from '@angular/router'\n" : ''}${ways.map((way, i) => `import * as m${i} from ${JSON.stringify(way)}`).join('\n')}

const components = {
${components.map(({ key, name, way, tag, attrs, classes }) => `  ${JSON.stringify(key)}: { type: m${ways.indexOf(way)}[${JSON.stringify(name)}], tag: ${JSON.stringify(tag)}, attrs: ${JSON.stringify([...attrs, ...(classes.length ? [['class', classes.join(' ')]] : [])])} },`).join('\n')}
}
const CAPTION = 'font: 12px/16px system-ui; opacity: 0.65'

/** What a directive stands on. */
@Component({ selector: 'tasweer-plain', template: '' })
class Plain {}

const made = (tag, attrs, ...inner) => {
  const el = /^(svg|path)$/.test(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag)
  for (const [name, value] of attrs) el.setAttribute(name, value)
  el.append(...inner.filter(Boolean))
  return el
}
const styled = (style, ...inner) => made('div', [['style', style]], ...inner)
const icon = () => made('svg', Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }), made('path', [['d', 'M12 5v14M5 12h14']]))

/** Makes a component as the editor describes it. */
function make(app, { component, props: { className = '', ...props }, children, icon: hasIcon }) {
  const { type, tag, attrs } = components[component]
  const about = type.ɵcmp ?? type.ɵdir
  const inner = children === null ? [] : [hasIcon ? icon() : document.createTextNode(children)]
  // The editor writes a class as React does. A component may want to lay it over its own look by itself.
  const given = { ...props, ...(className && 'class' in about.inputs && { class: className }) }
  const own = Object.entries(given).filter(([name]) => name in about.inputs)
  const hostElement = made(tag, attrs)
  let ref
  if (type.ɵcmp) {
    const places = about.ngContentSelectors ?? []
    ref = createComponent(type, { environmentInjector: app.injector, hostElement, projectableNodes: places.map((place) => (place === '*' ? inner : [])) })
    for (const [name, value] of own) ref.setInput(name, value)
  } else {
    about.standalone = true
    ref = createComponent(Plain, { environmentInjector: app.injector, hostElement, directives: [{ type, bindings: own.map(([name, value]) => inputBinding(name, () => value)) }] })
    hostElement.append(...inner)
  }
  try {
    for (const [name, value] of Object.entries(given)) if (!(name in about.inputs) && value !== false) hostElement.setAttribute(name, value === true ? '' : value)
    if (className && !('class' in about.inputs)) hostElement.classList.add(...className.split(/\\s+/))
    ref.changeDetectorRef.detectChanges()
    app.attachView(ref.hostView)
  } catch (error) {
    ref.destroy()
    throw error
  }
  return { el: hostElement, gone: () => ref.destroy() }
}
/** One that needs more than a sample has must not take the others down. */
function tried(app, cell) {
  try {
    return make(app, cell)
  } catch {
    return { el: made('span', [['style', CAPTION]], 'Не показать без данных'), gone() {} }
  }
}

export function show(app) {
  const store = (window.tasweerStage ??= {})
  // What the page has shown while the site was coming would lie over them.
  for (const el of document.body.children) if (el.style) el.style.display = 'none'
  const box = made('div', [['data-scroll', ''], ['style', 'position: fixed; inset: 0; overflow: auto; text-align: start']])
  document.body.append(box)
  let shown = new Map()
  const zone = app.injector.get(NgZone)
  store.components = components
  store.render = (spec) => zone.run(() => {
    const was = shown
    shown = new Map()
    const cellOf = (cell) => {
      const key = JSON.stringify(cell)
      const one = was.get(key) ?? tried(app, cell)
      was.delete(key)
      shown.set(key, one)
      one.cell ??= made('div', [['data-cell', cell.id], ['style', 'display: grid; gap: 8px; justify-items: start; padding: 12px; border-radius: 6px']], one.el, cell.label && made('span', [['style', CAPTION]], cell.label))
      return one.cell
    }
    const sections = spec.sections.map(({ title, cells }) =>
      made('section', [], title && styled(CAPTION + '; font-weight: 600; padding: 0 12px 4px', title), styled('display: flex; flex-wrap: wrap; align-items: end; gap: 4px', ...cells.filter(({ component }) => component in components).map(cellOf))))
    box.replaceChildren(styled('padding: 32px; display: grid; gap: 32px', ...sections))
    for (const { gone } of was.values()) gone()
  })
  store.ready = true
}

/** The same where the site does not come to it. */
export const alone = () => createApplication({ providers: [provideHttpClient()${hasRouter ? ', provideRouter([])' : ''}] }).then(show)
`
}

/** Keeps the components ready to be seen on a page of the site. */
export class Stage {
  /** Set from the time that somebody has asked for it: until then no page has anything of it. */
  isOn = false
  /** The files that it is made of, with their names from the project. */
  codes = new Map()
  /** The files of the components that are in it. */
  files = []
  /** Files of components that the site cannot be built with. */
  left = new Set()
  opening = null
  timer = null

  /**
   * @param {object} site
   * @param {() => import('../project.js').Project} site.project
   * @param {() => { main: string, packages: Record<string, unknown> }} site.about `main` is the file that starts the site
   * @param {() => Promise<string | null>} site.lay puts the files of the page beside the site, and tells what is wrong once it has been built with them
   */
  constructor(site) {
    this.site = site
  }

  /** Makes it of the components that there are now. */
  async draw() {
    const project = this.site.project()
    const { main, packages } = this.site.about()
    const home = path.posix.dirname(main)
    const { selectors } = project
    const components = shownIn(await project.model()).flatMap(({ key, name, file, exportedAs }) => {
      const made = selectors.classOf(file, name)
      const written = made && selectors.written(keyOf(made))
      if (!written || this.left.has(made.file)) return []
      return [{ key, name: exportedAs, file: made.file, way: path.posix.relative(home, made.file).replace(/^(?!\.\.?\/)/, './').replace(/\.[cm]?ts$/, ''), ...written }]
    })
    this.files = [...new Set(components.map(({ file }) => file))]
    this.codes = new Map([[STAGE, STARTED], [PARTS, partsCode(components, packages)]].map(([name, code]) => [path.posix.join(home, name), code]))
  }

  /** What the file that starts the site has to say besides. */
  get added() {
    return `\nimport './${STAGE.replace('.ts', '')}'\n`
  }

  /** A file of the site has come, gone or changed. Several of them at once are one change. */
  renew(file, lay) {
    if (!this.isOn) return
    // It may be right by now.
    this.left.delete(file)
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.draw().then(lay).catch(() => {}), PAUSE)
  }

  /** Has it there for whoever asks next. Null when it is, and else why it cannot be. */
  open() {
    return (this.opening ??= this.prepare().finally(() => (this.opening = null)))
  }

  async prepare() {
    this.isOn = true
    for (;;) {
      await this.draw()
      const why = await this.site.lay()
      if (!why) return null
      const culprits = this.files.filter((file) => why.includes(file))
      if (!culprits.length) {
        this.isOn = false
        await this.site.lay()
        return why
      }
      for (const file of culprits) this.left.add(file)
    }
  }
}
