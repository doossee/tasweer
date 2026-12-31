// The page of the editor that is drawn by the Astro of the project: components on their own. Only its server can make a component of Astro, so they
// stand on a page of Astro that is written here. What the server has made of it goes into another page of the site, in the place of all that is in it:
// so the site is around the components with its styles, its fonts and its theme.
import fs from 'node:fs'
import path from 'node:path'
import { built } from './aside.js'
import { notePage } from './next/page.js'
import { shownIn } from './stage.js'

/** Stands before the components in the text of their page. */
const BEGIN = '<!--tasweer:components-->'
const CAPTION = 'font: 12px/16px system-ui; opacity: 0.65'
const NO_DATA = 'Не показать без данных'
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" /></svg>'
const NONE = '[]'

const isReact = (file) => /\.[jt]sx?$/.test(file)
/** Those that Astro calls by another name than their files, or that have files like those of React. */
const RELATIVES = { preact: 'preact', 'solid-js': 'solid-js' }
/** What Astro calls the framework that a component is written for. Null for its own. */
function hintOf(file, packages) {
  const kind = file.split('.').at(-1)
  if (kind === 'astro') return null
  return !isReact(file) ? kind : packages.react ? 'react' : (Object.keys(RELATIVES).find((name) => packages[name]) ?? 'react')
}

/** What is given to a page as code: there three strokes would end the head of it, wherever they stand. */
const asCode = (value) => JSON.stringify(value).replaceAll('---', '\\u002d--')

/**
 * A component around each of them. One that needs more than a sample has must not take the others down. What cannot do without a browser is made by the
 * browser.
 */
const GUARD = `---
const drawn = async (name) => {
  if (!Astro.slots.has(name)) return null
  try {
    return await Astro.slots.render(name)
  } catch {
    return null
  }
}
const html = (await drawn('default')) ?? (await drawn('later'))
---
{html === null ? <span style="${CAPTION}">${NO_DATA}</span> : <Fragment set:html={html} />}
`
/** One that the browser could not make either: nothing is in it, and it does not wait for its code any more. */
const EMPTY = `<style is:inline>[data-cell] > astro-island[client="only"]:not([ssr]):empty::after { content: '${NO_DATA}'; ${CAPTION} }</style>`

/**
 * Source of a page of Astro with these components and nothing else.
 * @param {{ key: string, file: string, exportedAs?: string }[]} components those that can be shown
 * @param {string} spec what is to stand there, as the editor has written it
 * @param {{ css: string, fileAt(file: string): string, packages: Record<string, unknown> }} about `css` is the style sheet of the site
 */
export function pageOf(components, spec, { css, fileAt, packages }) {
  const known = new Map(components.map((one) => [one.key, one]))
  const sections = JSON.parse(spec).map((section) => ({ ...section, cells: section.cells.filter(({ component }) => known.has(component)) }))
  const cells = sections.flatMap((section) => section.cells)
  const used = [...new Set(cells.map(({ component }) => known.get(component)))]
  const importOf = ({ file, exportedAs }, i) => `import ${isReact(file) && exportedAs !== 'default' ? `{ ${exportedAs} as C${i} }` : `C${i}`} from ${JSON.stringify(fileAt(file))}`
  const given = cells.map(({ component, id, label, children, props: { className, ...rest } }) => ({
    id, label, children,
    // The editor writes a class as React does.
    props: { ...rest, ...(className && { [isReact(known.get(component).file) ? 'className' : 'class']: className }) },
  }))
  const cellOf = (cell) => {
    const [at, i] = [`given[${cells.indexOf(cell)}]`, used.indexOf(known.get(cell.component))]
    const inner = cell.children === null ? '' : cell.icon ? ICON : `{${at}.children}`
    const tag = (more = '') => `<C${i} {...${at}.props}${more}>${inner}</C${i}>`
    const hint = hintOf(used[i].file, packages)
    return `<div data-cell={${at}.id} style="display: grid; gap: 8px; justify-items: start; padding: 12px; border-radius: 6px">
<Guard>${hint ? `${tag(' client:load')}${tag(` slot="later" client:only="${hint}"`)}` : tag()}</Guard>
${cell.label ? `<span style="${CAPTION}">{${at}.label}</span>` : ''}
</div>`
  }
  const sectionOf = ({ title, cells }, i) => `<section>
${title ? `<div style="${CAPTION}; font-weight: 600; padding: 0 12px 4px">{titles[${i}]}</div>` : ''}
<div style="display: flex; flex-wrap: wrap; align-items: end; gap: 4px">
${cells.map(cellOf).join('\n')}
</div>
</section>`
  return `---
import Guard from './guard.astro'
${css.endsWith('.css') ? `import ${JSON.stringify(css)}` : ''}
${used.map(importOf).join('\n')}
const spec = ${asCode(spec)}
const titles = ${asCode(sections.map(({ title }) => title))}
const given = ${asCode(given)}
---
<html>
<head></head>
<body>
${BEGIN}${EMPTY}<div data-scroll data-shown={spec} style="position: fixed; inset: 0; z-index: 2147483647; overflow: auto; text-align: start">
<div style="padding: 32px; display: grid; gap: 32px">
${sections.map(sectionOf).join('\n')}
</div>
</div>
</body>
</html>
`
}

/** The tag that begins the body of a page. What looks like one may stand in a comment, in a script and in words. */
function bodyIn(html) {
  for (const found of html.matchAll(/<!--[^]*?-->|<(script|style|title|textarea|template|noscript)\b[^]*?<\/\1\s*>|<body(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?>/gi)) if (/^<body/i.test(found[0])) return found
  return null
}
/** What stands in a head: whole scripts and styles, and tags on their own. */
const piecesOf = (head) => head.match(/<!--[^]*?-->|<(script|style|title|template|noscript)\b[^]*?<\/\1\s*>|<(?:meta|link|base)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? []
const valueOf = (piece, name) => piece.match(new RegExp(`^<[^>]*?\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((value) => value !== undefined) ?? ''
const sheetOf = (piece) => valueOf(piece, 'data-vite-dev-id')
/** A page may lead to another one by itself. And what one of its components runs would look for that component. */
const isLeft = (piece) => (/^<meta\b/i.test(piece) && /^refresh$/i.test(valueOf(piece, 'http-equiv'))) || (/^<script\b/i.test(piece) && /[?&](amp;|#38;)?type=script\b/.test(valueOf(piece, 'src')))

/**
 * One page out of two: the head of a page of the site, and the components from the page that was written for them.
 * @param {string | null} site the text of a page of the site, if there is one that can be had
 * @param {string} components the text of the page with the components
 */
export function composed(site, components) {
  const body = site && bodyIn(site)
  if (!body) return components
  const head = site.slice(0, body.index)
  const pieces = piecesOf(head)
  const sheets = new Set(pieces.map(sheetOf))
  const added = piecesOf(components.slice(0, components.indexOf(BEGIN))).filter((piece) => !pieces.includes(piece) && !(sheetOf(piece) && sheets.has(sheetOf(piece))))
  const kept = pieces.filter(isLeft).reduce((text, piece) => text.replace(piece, ''), head)
  return `${kept}${added.join('')}${body[0]}${components.slice(components.indexOf(BEGIN) + BEGIN.length)}`
}

/** Source of the module that the page starts with. `patch` is the module that has a page take over what is new, and `specs` the address that takes what is to stand there. */
export const stageOfAstro = (model, { patch, specs }) => `
import { update } from ${JSON.stringify(patch)}
const store = (window.tasweerStage ??= {})
store.components = ${JSON.stringify(Object.fromEntries(shownIn(model).map((c) => [c.key, true])))}
let turn = 0
store.render = async ({ sections }) => {
  const mine = ++turn
  const answer = await fetch(${JSON.stringify(specs)}, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sections) })
  const number = await answer.text()
  if (mine !== turn) return
  history.replaceState(history.state, '', '?spec=' + number)
  update()
}
// An error may have come in the place of the components.
const box = document.querySelector('[data-shown]')
store.shown = box?.dataset.shown
store.ready = Boolean(box)
`

/**
 * @typedef {{ status: number, text: string }} Answer
 * @param {string} root
 * @param {object} site
 * @param {() => string} site.address of the page with the components
 * @param {(address: string, req: import('node:http').IncomingMessage) => Promise<Answer>} site.ask gives a page as the site makes it for whoever has sent this request
 * @param {(file: string) => void} site.renew has the server read a file anew
 * @param {() => string} site.home the first page of the site
 */
export function stageIn(root, { address, ask, renew, home }) {
  const dir = built(root, 'stage')
  const [page, guard] = ['page.astro', 'guard.astro'].map((name) => path.join(dir, name))
  const posix = (file) => file.split(path.sep).join('/')
  const fileAt = (file) => posix(path.join(root, file))
  /** What stands in the file of the page. */
  let laid = null
  /** Made once for all who ask before the next change. */
  const until = (make) => {
    let [key, made] = [null, null]
    return (now, ...given) => {
      if (key !== now) [key, made] = [now, make(...given)]
      return made
    }
  }
  const shown = until(async (project) => shownIn(await project.model()))
  /** The page that was opened last gives its looks. */
  let seen = null
  const around = until((address, req) => ask(address, req).then(({ status, text }) => (status === 200 ? text : null), () => null))
  /** All of it goes through one page, so one waits for the other. */
  let going = Promise.resolve()
  const draw = (spec, req, { project, turn, packages }) => {
    const work = async () => {
      const text = pageOf(await shown(turn, project), spec, { css: posix(project.cssFile() ?? ''), fileAt, packages })
      if (text !== laid) {
        fs.writeFileSync(page, (laid = text))
        renew(page)
      }
      return ask(address(), req)
    }
    return (going = going.then(work, work))
  }
  return {
    page,
    /** Puts the files there, with nothing on the page yet. */
    lay() {
      fs.writeFileSync(guard, GUARD)
      fs.writeFileSync(page, (laid = pageOf([], NONE, { css: '', fileAt, packages: {} })))
    },
    seen: (address) => void (seen = address),
    /**
     * The text of the page with these components.
     * @param {string | undefined} spec
     * @param {{ project: import('./project.js').Project, turn: number, packages: Record<string, unknown> }} about
     * @returns {Promise<Answer>}
     */
    async draw(spec = NONE, req, about) {
      const from = seen ?? home()
      const [site, { status, text }] = await Promise.all([around(`${about.turn} ${from}`, from, req), draw(spec, req, about)])
      if (text.includes(BEGIN)) return { status: 200, text: composed(site, text) }
      if (status >= 400) return { status, text }
      return { status: 200, text: notePage('Компоненты здесь отдельно не показать', 'Сайт отправляет с этой страницы на другую: возможно, сначала нужно войти.') }
    },
  }
}
